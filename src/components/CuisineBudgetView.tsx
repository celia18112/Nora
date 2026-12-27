"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Archive,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Euro,
  Flame,
  Lock,
  Minus,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Store,
  Trash2,
  Upload,
  Utensils,
  Wallet,
  X,
} from "lucide-react";
import type {
  AiExecutionMode,
  BudgetCategory,
  BudgetEntry,
  DetectedGroceryItem,
  GroceryPlanResult,
  PantryCategory,
  PantryItem,
  PantryStatus,
  WeeklyMeal,
} from "@/lib/types";
import { compressImageToDataUrl } from "@/lib/imageCompress";
import {
  runDemoGroceryPhotoPlan,
  runDemoReverseMealPlan,
} from "@/lib/aiDemo";
import { formatFileSize } from "./DocumentViewerModal";

type CuisineSubTab = "photo" | "reverse" | "pantry" | "budget";

interface CuisineBudgetViewProps {
  todayKey: string;
  pantryItems: PantryItem[];
  mealPlans: GroceryPlanResult[];
  budgetEntries: BudgetEntry[];
  monthlyBudgetGoalEur: number;
  onSavePantryItem: (item: PantryItem) => void;
  onSavePantryItemsBatch: (items: PantryItem[]) => void;
  onDeletePantryItem: (id: string) => void;
  onSaveMealPlan: (plan: GroceryPlanResult) => void;
  onSaveBudgetEntry: (entry: BudgetEntry) => void;
  onDeleteBudgetEntry: (id: string) => void;
  onChangeBudgetGoal: (amountEur: number) => void;
  onNotify: (text: string, tone?: "success" | "info" | "error") => void;
}

const PANTRY_CATEGORIES: PantryCategory[] = [
  "Frais",
  "Épicerie",
  "Légumes & Fruits",
  "Surgelés",
  "Boissons",
];

const BUDGET_CATEGORIES: Array<{
  id: BudgetCategory;
  label: string;
  color: string;
}> = [
  { id: "loyer", label: "Loyer", color: "#5856D6" },
  { id: "courses", label: "Courses (auto)", color: "#34C759" },
  { id: "transports", label: "Transports", color: "#007AFF" },
  { id: "sorties", label: "Sorties", color: "#FF2D55" },
  { id: "autres", label: "Autres", color: "#FF9500" },
];

const STORE_PRESETS = [
  "Lidl",
  "Aldi",
  "Carrefour City",
  "Intermarché",
  "Auchan",
];

const CRAVING_CHIPS = [
  "Rapide 15 min",
  "Riche en protéines",
  "Végétarien",
  "Batch cooking",
];

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatEur(value: number): string {
  return `${value.toFixed(2).replace(".", ",")} €`;
}

function shiftMonth(yyyyMm: string, delta: number): string {
  const [y, m] = yyyyMm.split("-").map(Number);
  const d = new Date(y || 2026, (m || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(yyyyMm: string): string {
  const [y, m] = yyyyMm.split("-").map(Number);
  const d = new Date(y || 2026, (m || 1) - 1, 1);
  const str = new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
  }).format(d);
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function deriveStatus(qty: number): PantryStatus {
  if (qty <= 0) return "epuise";
  if (qty <= 2 || (qty >= 50 && qty <= 150)) return "bas";
  return "plein";
}

export function CuisineBudgetView({
  todayKey,
  pantryItems,
  mealPlans,
  budgetEntries,
  monthlyBudgetGoalEur,
  onSavePantryItem,
  onSavePantryItemsBatch,
  onDeletePantryItem,
  onSaveMealPlan,
  onSaveBudgetEntry,
  onDeleteBudgetEntry,
  onChangeBudgetGoal,
  onNotify,
}: CuisineBudgetViewProps) {
  const [subTab, setSubTab] = useState<CuisineSubTab>("photo");
  const [serverMode, setServerMode] = useState<AiExecutionMode>("demo");

  // --- Photo de courses state ---
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [compressedDataUrl, setCompressedDataUrl] = useState<string | null>(
    null
  );
  const [photoFileName, setPhotoFileName] = useState("");
  const [compressionStats, setCompressionStats] = useState<{
    originalBytes: number;
    compressedBytes: number;
    width: number;
    height: number;
  } | null>(null);
  const [photoHint, setPhotoHint] = useState("");
  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [groceryAmountInput, setGroceryAmountInput] = useState<string>("");
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // --- Mode inversé state ---
  const [revBudget, setRevBudget] = useState<number>(30);
  const [revStore, setRevStore] = useState<string>("Lidl");
  const [revCravings, setRevCravings] = useState<string>("Rapide 15 min, équilibré");
  const [generatingReverse, setGeneratingReverse] = useState(false);

  // --- Placard vivant state ---
  const [pantryFilter, setPantryFilter] = useState<"all" | "low" | "available">(
    "all"
  );
  const [newItemName, setNewItemName] = useState("");
  const [newItemQty, setNewItemQty] = useState("1");
  const [newItemUnit, setNewItemUnit] = useState("pièce");
  const [newItemCat, setNewItemCat] = useState<PantryCategory>("Frais");

  // --- Budget mensuel state ---
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    todayKey.slice(0, 7)
  );
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expLabel, setExpLabel] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expCategory, setExpCategory] = useState<BudgetCategory>("sorties");
  const [expDate, setExpDate] = useState(todayKey);

  // Latest active plans
  const activePhotoPlan = useMemo(
    () => mealPlans.find((p) => p.sourceMode === "photo") ?? mealPlans[0] ?? null,
    [mealPlans]
  );
  const activeReversePlan = useMemo(
    () => mealPlans.find((p) => p.sourceMode === "reverse") ?? null,
    [mealPlans]
  );

  // Safe check server capability
  useEffect(() => {
    let active = true;
    fetch("/api/ai")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        setServerMode(d.configured ? "live" : "demo");
      })
      .catch(() => {
        if (active) setServerMode("offline");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (activePhotoPlan && !groceryAmountInput) {
      const raf = window.requestAnimationFrame(() => {
        setGroceryAmountInput(activePhotoPlan.detectedTotalCostEur.toFixed(2));
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [activePhotoPlan, groceryAmountInput]);

  const callAiRoute = async <T,>(
    payload: Record<string, unknown>,
    offlineFallback: () => T
  ): Promise<T> => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return offlineFallback();
    }
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return offlineFallback();
      return (await res.json()) as T;
    } catch {
      return offlineFallback();
    }
  };

  // --- Photo compression + submission ---
  const handleSelectGroceryPhoto = async (file: File | null) => {
    if (!file) return;
    setCompressing(true);
    try {
      const compressed = await compressImageToDataUrl(file, {
        maxDim: 1280,
        quality: 0.72,
      });
      setPhotoPreviewUrl(compressed.dataUrl);
      setCompressedDataUrl(compressed.dataUrl);
      setPhotoFileName(file.name);
      setCompressionStats({
        originalBytes: compressed.originalBytes,
        compressedBytes: compressed.compressedBytes,
        width: compressed.width,
        height: compressed.height,
      });
      onNotify(
        `Photo compressée (${formatFileSize(compressed.originalBytes)} → ${formatFileSize(
          compressed.compressedBytes
        )})`,
        "info"
      );
    } catch {
      onNotify("Impossible de lire ou compresser cette image.", "error");
    } finally {
      setCompressing(false);
    }
  };

  const handleAnalyzeGroceryPhoto = async () => {
    if (!compressedDataUrl || analyzingPhoto) return;
    setAnalyzingPhoto(true);
    try {
      const plan = await callAiRoute<GroceryPlanResult>(
        {
          action: "grocery-photo",
          fileName: photoFileName,
          hint: photoHint,
          imageDataUrl: compressedDataUrl,
          pantryItems,
        },
        () =>
          runDemoGroceryPhotoPlan({
            fileName: photoFileName,
            hint: photoHint,
            pantryItems,
            mode: "offline",
          })
      );
      onSaveMealPlan(plan);
      setGroceryAmountInput(plan.detectedTotalCostEur.toFixed(2));
      onNotify("Menus de la semaine générés !");
    } finally {
      setAnalyzingPhoto(false);
    }
  };

  const handleAddDetectedToPantry = (items: DetectedGroceryItem[]) => {
    const nowIso = new Date().toISOString();
    const toSave: PantryItem[] = items.map((det) => {
      const existing = pantryItems.find(
        (p) => p.name.toLowerCase() === det.name.toLowerCase()
      );
      const nextQty = existing ? existing.quantity + det.quantity : det.quantity;
      return {
        id: existing?.id ?? makeId("pan"),
        name: det.name,
        category: det.category,
        quantity: nextQty,
        unit: det.unit,
        status: "plein",
        updatedAt: nowIso,
      };
    });
    onSavePantryItemsBatch(toSave);
    onNotify(`${toSave.length} article(s) ajouté(s) au Placard vivant`);
  };

  const handleRecordGroceryToBudget = (amountEur: number, label: string) => {
    if (!Number.isFinite(amountEur) || amountEur <= 0) return;
    const entry: BudgetEntry = {
      id: makeId("bud"),
      month: todayKey.slice(0, 7),
      label,
      amountEur: Number(amountEur.toFixed(2)),
      category: "courses",
      date: todayKey,
      autoFromGrocery: true,
      createdAt: new Date().toISOString(),
    };
    onSaveBudgetEntry(entry);
    onNotify(`${formatEur(entry.amountEur)} ajoutés au budget Courses`);
  };

  // --- Mode inversé handlers ---
  const handleGenerateReversePlan = async (e: FormEvent) => {
    e.preventDefault();
    if (generatingReverse) return;
    setGeneratingReverse(true);
    try {
      const plan = await callAiRoute<GroceryPlanResult>(
        {
          action: "reverse-meal-plan",
          budgetEur: revBudget,
          store: revStore,
          cravings: revCravings,
          pantryItems,
        },
        () =>
          runDemoReverseMealPlan({
            budgetEur: revBudget,
            store: revStore,
            cravings: revCravings,
            pantryItems,
            mode: "offline",
          })
      );
      onSaveMealPlan(plan);
      onNotify("Liste de courses & menus générés !");
    } finally {
      setGeneratingReverse(false);
    }
  };

  const handleToggleShoppingItem = (plan: GroceryPlanResult, itemId: string) => {
    if (!plan.shoppingList) return;
    const nextPlan: GroceryPlanResult = {
      ...plan,
      shoppingList: plan.shoppingList.map((it) =>
        it.id === itemId ? { ...it, checked: !it.checked } : it
      ),
    };
    onSaveMealPlan(nextPlan);
  };

  const handleImportCheckedToPantry = (plan: GroceryPlanResult) => {
    const list = plan.shoppingList ?? [];
    const checked = list.filter((i) => i.checked);
    const target = checked.length > 0 ? checked : list;
    if (target.length === 0) return;

    const nowIso = new Date().toISOString();
    const toSave: PantryItem[] = target.map((it) => {
      const existing = pantryItems.find(
        (p) => p.name.toLowerCase() === it.name.toLowerCase()
      );
      return {
        id: existing?.id ?? makeId("pan"),
        name: it.name,
        category: it.category,
        quantity: existing ? existing.quantity + 1 : 1,
        unit: it.quantityLabel,
        status: "plein",
        updatedAt: nowIso,
      };
    });
    onSavePantryItemsBatch(toSave);
    onNotify(`${toSave.length} produit(s) rangé(s) dans le Placard vivant`);
  };

  // --- Cook a meal -> marks cooked & decrements matching pantry items ---
  const handleCookMeal = (plan: GroceryPlanResult, meal: WeeklyMeal) => {
    const updatedPlan: GroceryPlanResult = {
      ...plan,
      meals: plan.meals.map((m) =>
        m.id === meal.id ? { ...m, cooked: !m.cooked } : m
      ),
    };
    onSaveMealPlan(updatedPlan);

    if (!meal.cooked) {
      const nowIso = new Date().toISOString();
      const updatedItems: PantryItem[] = [];
      for (const ing of meal.ingredients) {
        const lowerIng = ing.toLowerCase();
        const match = pantryItems.find(
          (p) =>
            lowerIng.includes(p.name.toLowerCase()) ||
            p.name.toLowerCase().includes(lowerIng)
        );
        if (match && match.quantity > 0) {
          const step = match.quantity >= 100 ? 100 : 1;
          const nextQty = Math.max(0, match.quantity - step);
          updatedItems.push({
            ...match,
            quantity: nextQty,
            status: deriveStatus(nextQty),
            updatedAt: nowIso,
          });
        }
      }
      if (updatedItems.length > 0) {
        onSavePantryItemsBatch(updatedItems);
        onNotify(
          `Repas préparé · ${updatedItems.length} ingrédient(s) mis à jour au placard`
        );
        return;
      }
    }
    onNotify(meal.cooked ? "Repas remis à prévoir" : "Repas marqué cuisiné !");
  };

  // --- Placard vivant handlers ---
  const handleQuickAddPantry = (e: FormEvent) => {
    e.preventDefault();
    const name = newItemName.trim();
    if (!name) return;
    const qty = Math.max(0, Number(newItemQty) || 1);
    const item: PantryItem = {
      id: makeId("pan"),
      name,
      category: newItemCat,
      quantity: qty,
      unit: newItemUnit.trim() || "pièce",
      status: deriveStatus(qty),
      updatedAt: new Date().toISOString(),
    };
    onSavePantryItem(item);
    setNewItemName("");
    setNewItemQty("1");
    onNotify(`${item.name} ajouté au placard`);
  };

  const handleAdjustPantryQty = (item: PantryItem, direction: -1 | 1) => {
    const step = item.quantity >= 100 || item.unit === "g" ? 50 : 1;
    const nextQty = Math.max(0, item.quantity + direction * step);
    onSavePantryItem({
      ...item,
      quantity: nextQty,
      status: deriveStatus(nextQty),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSetPantryStatus = (item: PantryItem, status: PantryStatus) => {
    onSavePantryItem({
      ...item,
      status,
      quantity: status === "epuise" ? 0 : Math.max(1, item.quantity),
      updatedAt: new Date().toISOString(),
    });
  };

  const filteredPantry = useMemo(() => {
    return [...pantryItems]
      .filter((p) => {
        if (pantryFilter === "low") return p.status === "bas" || p.status === "epuise";
        if (pantryFilter === "available") return p.status !== "epuise";
        return true;
      })
      .sort((a, b) => {
        const order: Record<PantryStatus, number> = {
          epuise: 0,
          bas: 1,
          plein: 2,
        };
        if (order[a.status] !== order[b.status]) {
          return order[a.status] - order[b.status];
        }
        return a.name.localeCompare(b.name);
      });
  }, [pantryItems, pantryFilter]);

  const lowStockCount = useMemo(
    () =>
      pantryItems.filter((p) => p.status === "bas" || p.status === "epuise")
        .length,
    [pantryItems]
  );

  // --- Budget mensuel calculations ---
  const monthEntries = useMemo(
    () =>
      budgetEntries
        .filter((e) => e.month === selectedMonth)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [budgetEntries, selectedMonth]
  );

  const categoryTotals = useMemo(() => {
    const totals: Record<BudgetCategory, number> = {
      loyer: 0,
      courses: 0,
      transports: 0,
      sorties: 0,
      autres: 0,
    };
    for (const e of monthEntries) {
      totals[e.category] += e.amountEur;
    }
    return totals;
  }, [monthEntries]);

  const monthTotalSpent = useMemo(
    () => monthEntries.reduce((s, e) => s + e.amountEur, 0),
    [monthEntries]
  );

  const budgetRatio =
    monthlyBudgetGoalEur > 0 ? monthTotalSpent / monthlyBudgetGoalEur : 0;
  const budgetBarColor =
    budgetRatio >= 0.95
      ? "#FF3B30"
      : budgetRatio >= 0.72
        ? "#FF9500"
        : "#34C759";

  const handleSubmitExpense = (e: FormEvent) => {
    e.preventDefault();
    const amount = Number(expAmount.replace(",", "."));
    if (!expLabel.trim() || !Number.isFinite(amount) || amount <= 0) return;

    const dateKey = expDate || todayKey;
    onSaveBudgetEntry({
      id: makeId("bud"),
      month: dateKey.slice(0, 7),
      label: expLabel.trim(),
      amountEur: Number(amount.toFixed(2)),
      category: expCategory,
      date: dateKey,
      autoFromGrocery: expCategory === "courses",
      createdAt: new Date().toISOString(),
    });
    setExpLabel("");
    setExpAmount("");
    setExpenseModalOpen(false);
    onNotify("Dépense enregistrée");
  };

  const renderMealsGrid = (plan: GroceryPlanResult) => {
    const totalWeekCalories = plan.meals.reduce((s, m) => s + m.calories, 0);
    const avgCalories =
      plan.meals.length > 0
        ? Math.round(totalWeekCalories / plan.meals.length)
        : 0;
    const totalMealsCost = plan.meals.reduce((s, m) => s + m.estimatedCostEur, 0);

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div>
            <h3 className="text-[16px] font-bold text-[var(--text-primary)]">
              Repas proposés de la semaine
            </h3>
            <p className="text-[12px] text-[var(--text-secondary)]">
              Moyenne ~{avgCalories} kcal / repas · Total estimé{" "}
              <strong className="text-[var(--text-primary)]">
                {formatEur(totalMealsCost)}
              </strong>
            </p>
          </div>
          <span className="rounded-full bg-[var(--bg-surface-secondary)] px-3 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">
            {plan.mode === "live"
              ? "IA serveur"
              : plan.mode === "offline"
                ? "Hors-ligne"
                : "Mode Démo"}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {plan.meals.map((meal) => (
            <article
              key={meal.id}
              className={`ios-card flex flex-col justify-between gap-3 p-4 transition-opacity ${
                meal.cooked ? "opacity-70" : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-[#FF2D55]/12 px-2.5 py-0.5 text-[11px] font-bold text-[#D91642] dark:text-[#FF6482]">
                    {meal.dayLabel}
                  </span>
                  <div className="flex items-center gap-2 text-[11.5px] font-semibold text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {meal.prepMinutes} min
                    </span>
                    <span className="rounded-full bg-[#34C759]/14 px-2 py-0.5 text-[#1E8E3E] dark:text-[#5BE37D] tabular-nums">
                      {formatEur(meal.estimatedCostEur)}
                    </span>
                  </div>
                </div>

                <h4
                  className={`mt-2 text-[15px] font-bold leading-snug text-[var(--text-primary)] ${
                    meal.cooked ? "line-through" : ""
                  }`}
                >
                  {meal.title}
                </h4>

                {/* Calories & Macros */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FF9500]/14 px-2.5 py-0.5 text-[#C26D00] dark:text-[#FFB340]">
                    <Flame className="h-3 w-3" />
                    {meal.calories} kcal
                  </span>
                  <span className="rounded-full bg-[var(--bg-surface-secondary)] px-2 py-0.5 text-[var(--text-secondary)]">
                    P {meal.macros.proteinG}g
                  </span>
                  <span className="rounded-full bg-[var(--bg-surface-secondary)] px-2 py-0.5 text-[var(--text-secondary)]">
                    G {meal.macros.carbsG}g
                  </span>
                  <span className="rounded-full bg-[var(--bg-surface-secondary)] px-2 py-0.5 text-[var(--text-secondary)]">
                    L {meal.macros.fatG}g
                  </span>
                </div>

                {meal.ingredients.length > 0 && (
                  <p className="mt-2 text-[12px] text-[var(--text-secondary)]">
                    {meal.ingredients.join(" · ")}
                  </p>
                )}
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-2.5">
                <button
                  type="button"
                  onClick={() => handleCookMeal(plan, meal)}
                  className={`ios-press inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-[12.5px] font-semibold ${
                    meal.cooked
                      ? "bg-[#34C759]/15 text-[#1E8E3E] dark:text-[#5BE37D]"
                      : "bg-[var(--bg-surface-secondary)] text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                  }`}
                >
                  {meal.cooked ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Cuisiné (placard mis à jour)</span>
                    </>
                  ) : (
                    <>
                      <Utensils className="h-3.5 w-3.5" />
                      <span>Cuisiner &amp; déduire du placard</span>
                    </>
                  )}
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="text-[30px] font-bold tracking-tight text-[var(--text-primary)] sm:text-[34px]">
            Cuisine &amp; Budget
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] font-medium text-[var(--text-secondary)]">
            <span>
              Courses auto :{" "}
              <strong className="text-[var(--text-primary)] tabular-nums">
                {formatEur(categoryTotals.courses)}
              </strong>{" "}
              ce mois · {lowStockCount} article{lowStockCount > 1 ? "s" : ""} bas au placard
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                serverMode === "live"
                  ? "bg-[#34C759]/14 text-[#1E8E3E] dark:text-[#5BE37D]"
                  : "bg-[#FF2D55]/12 text-[#D91642] dark:text-[#FF6482]"
              }`}
            >
              <Lock className="h-3 w-3" />
              {serverMode === "live"
                ? "IA Connectée"
                : serverMode === "offline"
                  ? "Hors-ligne"
                  : "Mode Démo"}
            </span>
          </p>
        </div>
      </header>

      {/* Segmented Navigation */}
      <div className="ios-card p-1.5">
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
          {(
            [
              { id: "photo", label: "Photo courses", icon: Camera },
              { id: "reverse", label: "Mode inversé", icon: ShoppingBag },
              { id: "pantry", label: "Placard vivant", icon: Archive },
              { id: "budget", label: "Budget mensuel", icon: Wallet },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`ios-press flex items-center justify-center gap-2 rounded-2xl px-3 py-2.5 text-[13px] font-semibold transition-all ${
                  active
                    ? "bg-[var(--accent)] text-white shadow-sm"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{t.label}</span>
                {t.id === "pantry" && lowStockCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                      active
                        ? "bg-white/25 text-white"
                        : "bg-[#FF9500] text-white"
                    }`}
                  >
                    {lowStockCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. MODE PHOTO DE COURSES */}
      {subTab === "photo" && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Upload & compression */}
            <section className="ios-card p-5 lg:col-span-5 space-y-4">
              <div>
                <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
                  Photo de courses / frigo
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
                  L&apos;image est <strong>compressée localement</strong> avant envoi à{" "}
                  <code className="rounded bg-[var(--bg-surface-secondary)] px-1">/api/ai</code>{" "}
                  pour proposer les repas de la semaine.
                </p>
              </div>

              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) =>
                  void handleSelectGroceryPhoto(e.target.files?.[0] ?? null)
                }
              />

              <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-secondary)]/70 p-4 text-center">
                {photoPreviewUrl ? (
                  <div className="w-full space-y-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoPreviewUrl}
                      alt="Courses compressées"
                      className="mx-auto max-h-48 rounded-2xl object-contain shadow-sm"
                    />
                    {compressionStats && (
                      <div className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full bg-[#34C759]/14 px-3 py-1 text-[11px] font-bold text-[#1E8E3E] dark:text-[#5BE37D]">
                        <span>
                          Compressée : {formatFileSize(compressionStats.originalBytes)} →{" "}
                          {formatFileSize(compressionStats.compressedBytes)}
                        </span>
                        <span>
                          ({compressionStats.width}×{compressionStats.height})
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="py-4">
                    <Camera className="mx-auto mb-2 h-7 w-7 text-[#FF2D55]" />
                    <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                      Photographier le ticket, le sac ou le frigo
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-[var(--text-secondary)]">
                      Compression auto max 1280 px · JPEG 72 %
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  disabled={compressing}
                  onClick={() => photoInputRef.current?.click()}
                  className="ios-press mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-4 py-2 text-[12.5px] font-semibold text-[var(--accent)] border border-[var(--border-subtle)] shadow-sm"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>
                    {compressing
                      ? "Compression…"
                      : photoPreviewUrl
                        ? "Changer la photo"
                        : "Choisir une photo"}
                  </span>
                </button>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Précision ou envie (optionnel)
                </label>
                <input
                  type="text"
                  value={photoHint}
                  onChange={(e) => setPhotoHint(e.target.value)}
                  placeholder="Ex. Lidl, plutôt végétarien, repas rapides…"
                  className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3.5 text-[13.5px] text-[var(--text-primary)] focus:outline-none"
                />
              </div>

              <button
                type="button"
                disabled={!compressedDataUrl || analyzingPhoto}
                onClick={handleAnalyzeGroceryPhoto}
                className="ios-press inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-3 text-[14px] font-semibold text-white shadow-sm disabled:opacity-45"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {analyzingPhoto
                    ? "Création des menus…"
                    : "Proposer les repas de la semaine"}
                </span>
              </button>
            </section>

            {/* Summary & Budget sync card */}
            <section className="ios-card p-5 lg:col-span-7 flex flex-col justify-between gap-4">
              {activePhotoPlan ? (
                <>
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[11.5px] font-bold uppercase tracking-wide text-[var(--text-tertiary)]">
                          Analyse courses
                        </span>
                        <h3 className="text-[19px] font-bold text-[var(--text-primary)]">
                          {activePhotoPlan.storeLabel || "Courses de la semaine"}
                        </h3>
                      </div>
                      <span className="rounded-full bg-[#34C759]/14 px-3 py-1 text-[14px] font-bold tabular-nums text-[#1E8E3E] dark:text-[#5BE37D]">
                        Coût estimé :{" "}
                        {formatEur(activePhotoPlan.detectedTotalCostEur)}
                      </span>
                    </div>

                    {activePhotoPlan.detectedItems &&
                      activePhotoPlan.detectedItems.length > 0 && (
                        <div>
                          <div className="mb-2 flex items-center justify-between">
                            <p className="text-[12.5px] font-semibold text-[var(--text-secondary)]">
                              Produits détectés
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                handleAddDetectedToPantry(
                                  activePhotoPlan.detectedItems!
                                )
                              }
                              className="ios-press inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[12px] font-semibold text-[var(--accent)]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Tout ajouter au Placard</span>
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {activePhotoPlan.detectedItems.map((it) => (
                              <span
                                key={it.name}
                                className="rounded-full bg-[var(--bg-surface-secondary)] px-3 py-1 text-[12px] font-medium text-[var(--text-primary)]"
                              >
                                {it.name} ({it.quantity} {it.unit})
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                  </div>

                  {/* Quick save grocery amount to monthly budget */}
                  <div className="rounded-2xl bg-[var(--bg-surface-secondary)] p-3.5">
                    <p className="text-[12px] font-semibold text-[var(--text-secondary)]">
                      Enregistrer le ticket dans le suivi Budget (catégorie Courses auto)
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <div className="relative w-32">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={groceryAmountInput}
                          onChange={(e) => setGroceryAmountInput(e.target.value)}
                          className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-3 pr-7 text-[14px] font-bold tabular-nums text-[var(--text-primary)] focus:outline-none"
                          aria-label="Montant des courses en euros"
                        />
                        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[13px] font-bold text-[var(--text-tertiary)]">
                          €
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleRecordGroceryToBudget(
                            Number(groceryAmountInput.replace(",", ".")),
                            activePhotoPlan.storeLabel || "Courses semaine"
                          )
                        }
                        className="ios-press inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#34C759] px-4 text-[13px] font-bold text-white"
                      >
                        <Wallet className="h-4 w-4" />
                        <span>Ajouter au Budget mensuel</span>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex h-full flex-col items-center justify-center py-8 text-center">
                  <Utensils className="mb-2 h-7 w-7 text-[var(--text-tertiary)]" />
                  <p className="text-[15px] font-semibold text-[var(--text-primary)]">
                    Importe une photo pour générer tes menus
                  </p>
                </div>
              )}
            </section>
          </div>

          {activePhotoPlan && renderMealsGrid(activePhotoPlan)}
        </div>
      )}

      {/* 2. MODE INVERSÉ (Budget + Magasin + Envies -> Liste & Menus) */}
      {subTab === "reverse" && (
        <div className="space-y-5">
          <form
            onSubmit={handleGenerateReversePlan}
            className="ios-card p-5 space-y-4"
          >
            <div>
              <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
                Mode inversé : Budget + Magasin + Envies
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
                Indique ton budget et ton enseigne : l&apos;IA génère une liste de courses optimisée et tes menus nutritionnels de la semaine.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Budget courses (€)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={10}
                    max={250}
                    step={5}
                    value={revBudget}
                    onChange={(e) => setRevBudget(Number(e.target.value))}
                    className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] pl-3.5 pr-8 text-[15px] font-bold tabular-nums text-[var(--text-primary)] focus:outline-none"
                  />
                  <Euro className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Magasin
                </label>
                <div className="relative">
                  <Store className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                  <input
                    type="text"
                    value={revStore}
                    onChange={(e) => setRevStore(e.target.value)}
                    placeholder="Lidl, Aldi, Carrefour…"
                    className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] pl-9 pr-3 text-[14px] font-medium text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Envies / contraintes
                </label>
                <input
                  type="text"
                  value={revCravings}
                  onChange={(e) => setRevCravings(e.target.value)}
                  placeholder="Ex. rapide, végé, protéiné…"
                  className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3.5 text-[14px] text-[var(--text-primary)] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {STORE_PRESETS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setRevStore(st)}
                    className={`rounded-full px-3 py-1 text-[11.5px] font-semibold ${
                      revStore === st
                        ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                        : "bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {st}
                  </button>
                ))}
                {CRAVING_CHIPS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setRevCravings(c)}
                    className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[11.5px] font-semibold text-[var(--accent)]"
                  >
                    + {c}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={generatingReverse}
                className="ios-press inline-flex h-11 items-center gap-2 rounded-2xl bg-[var(--accent)] px-5 text-[14px] font-semibold text-white shadow-sm disabled:opacity-55"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {generatingReverse
                    ? "Création…"
                    : "Générer liste & menus"}
                </span>
              </button>
            </div>
          </form>

          {activeReversePlan && (
            <>
              {/* Generated Shopping List */}
              <section className="ios-card p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[17px] font-bold text-[var(--text-primary)]">
                      Liste de courses — {activeReversePlan.storeLabel}
                    </h3>
                    <p className="text-[12.5px] text-[var(--text-secondary)]">
                      Total estimé :{" "}
                      <strong className="text-[#1E8E3E] dark:text-[#5BE37D]">
                        {formatEur(activeReversePlan.detectedTotalCostEur)}
                      </strong>{" "}
                      (budget cible {formatEur(activeReversePlan.budgetTargetEur ?? revBudget)})
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleImportCheckedToPantry(activeReversePlan)}
                      className="ios-press inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--accent)]"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span>Ajouter au Placard</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleRecordGroceryToBudget(
                          activeReversePlan.detectedTotalCostEur,
                          `Courses ${activeReversePlan.storeLabel || "semaine"}`
                        )
                      }
                      className="ios-press inline-flex items-center gap-1.5 rounded-full bg-[#34C759] px-3.5 py-1.5 text-[12.5px] font-semibold text-white"
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      <span>
                        Enregistrer ({formatEur(activeReversePlan.detectedTotalCostEur)})
                      </span>
                    </button>
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {(activeReversePlan.shoppingList ?? []).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        handleToggleShoppingItem(activeReversePlan, item.id)
                      }
                      className={`ios-press flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                        item.checked
                          ? "border-[#34C759]/30 bg-[#34C759]/10"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                            item.checked
                              ? "border-[#34C759] bg-[#34C759] text-white"
                              : "border-[var(--border-strong)] bg-[var(--bg-surface)]"
                          }`}
                        >
                          {item.checked && <Check className="h-3 w-3" strokeWidth={3} />}
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`truncate text-[13.5px] font-semibold ${
                              item.checked
                                ? "text-[var(--text-secondary)] line-through"
                                : "text-[var(--text-primary)]"
                            }`}
                          >
                            {item.name}
                          </p>
                          <p className="text-[11px] text-[var(--text-tertiary)]">
                            {item.quantityLabel} · {item.category}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-[13px] font-bold tabular-nums text-[var(--text-primary)]">
                        {formatEur(item.estimatedPriceEur)}
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              {renderMealsGrid(activeReversePlan)}
            </>
          )}
        </div>
      )}

      {/* 3. PLACARD VIVANT */}
      {subTab === "pantry" && (
        <div className="space-y-4">
          {/* Quick add to pantry */}
          <form
            onSubmit={handleQuickAddPantry}
            className="ios-card p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="Ajouter un aliment au placard (ex. Yaourts, Thon, Oignons…)"
                className="h-10 min-w-[200px] flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3.5 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none"
              />
              <input
                type="number"
                min={0}
                step="1"
                value={newItemQty}
                onChange={(e) => setNewItemQty(e.target.value)}
                className="h-10 w-20 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-2.5 text-center text-[14px] font-bold tabular-nums text-[var(--text-primary)]"
                aria-label="Quantité"
              />
              <input
                type="text"
                value={newItemUnit}
                onChange={(e) => setNewItemUnit(e.target.value)}
                placeholder="g / L / pcs"
                className="h-10 w-24 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-2.5 text-center text-[13px] text-[var(--text-primary)]"
                aria-label="Unité"
              />
              <select
                value={newItemCat}
                onChange={(e) => setNewItemCat(e.target.value as PantryCategory)}
                className="h-10 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[13px] font-semibold text-[var(--text-primary)]"
                aria-label="Catégorie"
              >
                {PANTRY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!newItemName.trim()}
                className="ios-press inline-flex h-10 items-center gap-1.5 rounded-2xl bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-white disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                <span>Ajouter</span>
              </button>
            </div>
          </form>

          {/* Filter pills */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-2xl bg-black/[0.06] p-1 dark:bg-white/[0.09]">
              {(
                [
                  { id: "all", label: `Tout (${pantryItems.length})` },
                  { id: "available", label: "Disponible" },
                  { id: "low", label: `Bas / Épuisé (${lowStockCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPantryFilter(f.id)}
                  className={`ios-press rounded-xl px-3.5 py-1.5 text-[12.5px] font-semibold ${
                    pantryFilter === f.id
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Pantry items grid */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            {filteredPantry.map((item) => {
              const statusBadge =
                item.status === "epuise"
                  ? {
                      label: "Épuisé",
                      cls: "bg-[#FF3B30]/14 text-[#D92D20] dark:text-[#FF6961]",
                    }
                  : item.status === "bas"
                    ? {
                        label: "Presque fini",
                        cls: "bg-[#FF9500]/15 text-[#C26D00] dark:text-[#FFB340]",
                      }
                    : {
                        label: "En stock",
                        cls: "bg-[#34C759]/14 text-[#1E8E3E] dark:text-[#5BE37D]",
                      };

              return (
                <div
                  key={item.id}
                  className="ios-card flex items-center justify-between gap-3 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[14.5px] font-bold text-[var(--text-primary)]">
                        {item.name}
                      </p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${statusBadge.cls}`}
                      >
                        {statusBadge.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                      {item.category} ·{" "}
                      <strong className="tabular-nums text-[var(--text-primary)]">
                        {item.quantity} {item.unit}
                      </strong>
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleAdjustPantryQty(item, -1)}
                      className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-primary)]"
                      aria-label={`Diminuer ${item.name}`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustPantryQty(item, 1)}
                      className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-primary)]"
                      aria-label={`Augmenter ${item.name}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    {item.status !== "epuise" ? (
                      <button
                        type="button"
                        onClick={() => handleSetPantryStatus(item, "epuise")}
                        className="ios-press rounded-full bg-[var(--bg-surface-secondary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[#FF3B30]"
                        title="Marquer épuisé"
                      >
                        Fini
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSetPantryStatus(item, "plein")}
                        className="ios-press rounded-full bg-[#34C759]/14 px-2.5 py-1 text-[11px] font-semibold text-[#1E8E3E] dark:text-[#5BE37D]"
                      >
                        Racheté
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeletePantryItem(item.id)}
                      className="ios-press flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-tertiary)] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30]"
                      aria-label={`Supprimer ${item.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. MINI-SUIVI DE BUDGET MENSUEL */}
      {subTab === "budget" && (
        <div className="space-y-5">
          {/* Month bar & overview gauge */}
          <section className="ios-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
                  className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-primary)]"
                  aria-label="Mois précédent"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <h2 className="min-w-[140px] text-center text-[17px] font-bold text-[var(--text-primary)]">
                  {formatMonthLabel(selectedMonth)}
                </h2>
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
                  className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-primary)]"
                  aria-label="Mois suivant"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-full bg-[var(--bg-surface-secondary)] px-2.5 py-1">
                  <span className="text-[11.5px] font-semibold text-[var(--text-secondary)]">
                    Plafond
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeBudgetGoal(Math.max(200, monthlyBudgetGoalEur - 50))
                    }
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    aria-label="Baisser le budget"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="text-[12.5px] font-bold tabular-nums text-[var(--text-primary)]">
                    {monthlyBudgetGoalEur} €
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeBudgetGoal(Math.min(2500, monthlyBudgetGoalEur + 50))
                    }
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    aria-label="Augmenter le budget"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setExpDate(todayKey);
                    setExpenseModalOpen(true);
                  }}
                  className="ios-press inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 text-[13px] font-semibold text-white"
                >
                  <Plus className="h-4 w-4" />
                  <span>Dépense</span>
                </button>
              </div>
            </div>

            {/* Total spent vs remaining */}
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[28px] font-bold tabular-nums text-[var(--text-primary)]">
                  {formatEur(monthTotalSpent)}
                </span>
                <span className="text-[13px] font-semibold text-[var(--text-secondary)]">
                  Reste :{" "}
                  <strong
                    style={{
                      color:
                        monthlyBudgetGoalEur - monthTotalSpent < 0
                          ? "#FF3B30"
                          : "#34C759",
                    }}
                  >
                    {formatEur(monthlyBudgetGoalEur - monthTotalSpent)}
                  </strong>{" "}
                  / {monthlyBudgetGoalEur} €
                </span>
              </div>

              <div className="mt-2.5 h-3 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.1]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(100, Math.round(budgetRatio * 100))}%`,
                    backgroundColor: budgetBarColor,
                  }}
                />
              </div>
            </div>

            {/* Category Cards */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {BUDGET_CATEGORIES.map((cat) => (
                <div
                  key={cat.id}
                  className="rounded-2xl bg-[var(--bg-surface-secondary)] p-3"
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="truncate text-[11.5px] font-semibold text-[var(--text-secondary)]">
                      {cat.label}
                    </span>
                  </div>
                  <p className="mt-1 text-[16px] font-bold tabular-nums text-[var(--text-primary)]">
                    {formatEur(categoryTotals[cat.id])}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Entries list */}
          <section className="ios-card p-5 space-y-3">
            <h3 className="text-[16px] font-bold text-[var(--text-primary)]">
              Dépenses du mois ({monthEntries.length})
            </h3>
            {monthEntries.length === 0 ? (
              <p className="rounded-2xl bg-[var(--bg-surface-secondary)] p-4 text-[13px] text-[var(--text-secondary)]">
                Aucune dépense enregistrée pour {formatMonthLabel(selectedMonth)}.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] rounded-2xl bg-[var(--bg-surface-secondary)]/70 overflow-hidden">
                {monthEntries.map((entry) => {
                  const cat = BUDGET_CATEGORIES.find(
                    (c) => c.id === entry.category
                  );
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                          style={{
                            backgroundColor: `${cat?.color ?? "#8E8E93"}1A`,
                            color: cat?.color ?? "#8E8E93",
                          }}
                        >
                          {entry.category === "courses" ? (
                            <ShoppingCart className="h-4 w-4" />
                          ) : (
                            <Wallet className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                              {entry.label}
                            </p>
                            {entry.autoFromGrocery && (
                              <span className="rounded-full bg-[#34C759]/14 px-2 py-0.5 text-[10px] font-bold text-[#1E8E3E] dark:text-[#5BE37D]">
                                Auto · Courses
                              </span>
                            )}
                          </div>
                          <p className="text-[11.5px] text-[var(--text-secondary)]">
                            {cat?.label} · {entry.date}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-[14.5px] font-bold tabular-nums text-[var(--text-primary)]">
                          {formatEur(entry.amountEur)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteBudgetEntry(entry.id)}
                          className="ios-press flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-tertiary)] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30]"
                          aria-label={`Supprimer ${entry.label}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Add Expense Modal */}
      {expenseModalOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/35 p-0 backdrop-blur-[3px] sm:items-center sm:p-4 animate-fade-in"
          onClick={() => setExpenseModalOpen(false)}
        >
          <div
            className="animate-sheet-up w-full rounded-t-[28px] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-elevated)] sm:max-w-md sm:rounded-[28px] sm:p-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[19px] font-bold text-[var(--text-primary)]">
                Nouvelle dépense
              </h3>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitExpense} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Libellé
                </label>
                <input
                  type="text"
                  required
                  value={expLabel}
                  onChange={(e) => setExpLabel(e.target.value)}
                  placeholder="Ex. Abonnement TCL, Resto U, Loyer…"
                  className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3.5 text-[14px] text-[var(--text-primary)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                    Montant (€)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="25.00"
                    className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3.5 text-[14px] font-bold tabular-nums text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[13.5px] text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Catégorie
                </label>
                <select
                  value={expCategory}
                  onChange={(e) =>
                    setExpCategory(e.target.value as BudgetCategory)
                  }
                  className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] font-medium text-[var(--text-primary)] focus:outline-none"
                >
                  <option value="loyer">Loyer</option>
                  <option value="transports">Transports</option>
                  <option value="sorties">Sorties</option>
                  <option value="courses">Courses</option>
                  <option value="autres">Autres</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  className="ios-press rounded-2xl bg-[var(--bg-surface-secondary)] px-4 py-2 text-[13.5px] font-semibold text-[var(--text-secondary)]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="ios-press rounded-2xl bg-[var(--accent)] px-5 py-2 text-[13.5px] font-semibold text-white"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

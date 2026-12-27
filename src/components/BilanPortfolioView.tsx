"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  Award,
  Briefcase,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Flame,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import type {
  BudgetEntry,
  GroceryPlanResult,
  HseCompetencyId,
  PortfolioCategory,
  PortfolioEntry,
  ResourceDocument,
  Semester,
  Subject,
  Task,
} from "@/lib/types";
import {
  formatDurationShort,
  formatLongDateFr,
  getWeekDateKeys,
} from "@/lib/date";
import { SEMESTERS } from "@/lib/resourcesSeed";
import { HSE_COMPETENCIES } from "@/lib/portfolioSeed";

interface BilanPortfolioViewProps {
  todayKey: string;
  subjects: Subject[];
  tasks: Task[];
  mealPlans: GroceryPlanResult[];
  budgetEntries: BudgetEntry[];
  documents: ResourceDocument[];
  portfolioEntries: PortfolioEntry[];
  onSavePortfolioEntry: (entry: PortfolioEntry) => void;
  onDeletePortfolioEntry: (id: string) => void;
  onNotify: (text: string, tone?: "success" | "info" | "error") => void;
}

const ENTRY_CATEGORIES: PortfolioCategory[] = ["SAÉ", "Projet", "Stage"];

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatEur(val: number): string {
  return `${val.toFixed(2).replace(".", ",")} €`;
}

export function BilanPortfolioView({
  todayKey,
  subjects,
  tasks,
  mealPlans,
  budgetEntries,
  documents,
  portfolioEntries,
  onSavePortfolioEntry,
  onDeletePortfolioEntry,
  onNotify,
}: BilanPortfolioViewProps) {
  const [catFilter, setCatFilter] = useState<PortfolioCategory | "all">("all");
  const [compFilter, setCompFilter] = useState<HseCompetencyId | "all">("all");
  const [search, setSearch] = useState("");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<PortfolioEntry | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<PortfolioCategory>("SAÉ");
  const [semester, setSemester] = useState<Semester>("S1");
  const [date, setDate] = useState(todayKey);
  const [competencies, setCompetencies] = useState<HseCompetencyId[]>(["C1"]);
  const [situation, setSituation] = useState("");
  const [actions, setActions] = useState("");
  const [results, setResults] = useState("");
  const [proofDocName, setProofDocName] = useState("");

  const weekKeys = useMemo(() => new Set(getWeekDateKeys(todayKey)), [todayKey]);
  const monthKey = todayKey.slice(0, 7);

  // --- Weekly Summary Metrics ---
  const weeklyMetrics = useMemo(() => {
    const totalTrackedSeconds = tasks.reduce(
      (sum, t) => sum + t.timeSpentSeconds,
      0
    );
    const completedThisWeek = tasks.filter(
      (t) =>
        t.completed &&
        ((t.completedAt && weekKeys.has(t.completedAt.slice(0, 10))) ||
          weekKeys.has(t.dueDate))
    ).length;
    const totalCompleted = tasks.filter((t) => t.completed).length;
    const pendingCount = tasks.filter((t) => !t.completed).length;

    // Time breakdown by subject
    const bySubject = new Map<string, number>();
    for (const t of tasks) {
      if (t.timeSpentSeconds > 0) {
        bySubject.set(
          t.subjectId,
          (bySubject.get(t.subjectId) ?? 0) + t.timeSpentSeconds
        );
      }
    }

    // Meals & Calories from latest active meal plan
    const latestPlan = mealPlans[0] ?? null;
    const mealsCount = latestPlan?.meals.length ?? 0;
    const cookedMeals = latestPlan?.meals.filter((m) => m.cooked).length ?? 0;
    const avgCalories =
      mealsCount > 0
        ? Math.round(
            latestPlan!.meals.reduce((s, m) => s + m.calories, 0) / mealsCount
          )
        : 0;
    const totalWeekCalories =
      latestPlan?.meals.reduce((s, m) => s + m.calories, 0) ?? 0;

    // Expenses this week & this month
    const weekSpentEur = budgetEntries
      .filter((e) => weekKeys.has(e.date))
      .reduce((s, e) => s + e.amountEur, 0);
    const monthSpentEur = budgetEntries
      .filter((e) => e.month === monthKey)
      .reduce((s, e) => s + e.amountEur, 0);
    const monthGroceriesEur = budgetEntries
      .filter((e) => e.month === monthKey && e.category === "courses")
      .reduce((s, e) => s + e.amountEur, 0);

    return {
      totalTrackedMinutes: Math.round(totalTrackedSeconds / 60),
      completedThisWeek,
      totalCompleted,
      pendingCount,
      bySubject,
      mealsCount,
      cookedMeals,
      avgCalories,
      totalWeekCalories,
      weekSpentEur,
      monthSpentEur,
      monthGroceriesEur,
    };
  }, [tasks, weekKeys, mealPlans, budgetEntries, monthKey]);

  const subjectTimeBars = useMemo(() => {
    const list = subjects
      .map((s) => ({
        subject: s,
        seconds: weeklyMetrics.bySubject.get(s.id) ?? 0,
      }))
      .filter((x) => x.seconds > 0)
      .sort((a, b) => b.seconds - a.seconds);
    const maxSec = Math.max(1, list[0]?.seconds ?? 1);
    return list.map((item) => ({
      ...item,
      pct: Math.round((item.seconds / maxSec) * 100),
    }));
  }, [subjects, weeklyMetrics.bySubject]);

  // --- Portfolio Competency Counts ---
  const competencyCounts = useMemo(() => {
    const counts: Record<HseCompetencyId, number> = {
      C1: 0,
      C2: 0,
      C3: 0,
      C4: 0,
      C5: 0,
    };
    for (const entry of portfolioEntries) {
      for (const c of entry.competencies) {
        counts[c]++;
      }
    }
    return counts;
  }, [portfolioEntries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...portfolioEntries]
      .filter((e) => {
        if (catFilter !== "all" && e.category !== catFilter) return false;
        if (compFilter !== "all" && !e.competencies.includes(compFilter)) {
          return false;
        }
        if (q) {
          const hay = `${e.title} ${e.situation} ${e.actions} ${e.results} ${
            e.proofDocName ?? ""
          }`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [portfolioEntries, catFilter, compFilter, search]);

  const openCreateModal = () => {
    setEditingEntry(null);
    setTitle("");
    setCategory("SAÉ");
    setSemester("S1");
    setDate(todayKey);
    setCompetencies(["C1"]);
    setSituation("");
    setActions("");
    setResults("");
    setProofDocName("");
    setModalOpen(true);
  };

  const openEditModal = (entry: PortfolioEntry) => {
    setEditingEntry(entry);
    setTitle(entry.title);
    setCategory(entry.category);
    setSemester(entry.semester);
    setDate(entry.date);
    setCompetencies(entry.competencies);
    setSituation(entry.situation);
    setActions(entry.actions);
    setResults(entry.results);
    setProofDocName(entry.proofDocName ?? "");
    setModalOpen(true);
  };

  const toggleFormCompetency = (id: HseCompetencyId) => {
    setCompetencies((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((c) => c !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const handleSubmitEntry = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const iso = new Date().toISOString();
    const entry: PortfolioEntry = {
      id: editingEntry?.id ?? makeId("port"),
      title: title.trim(),
      category,
      semester,
      date: date || todayKey,
      competencies,
      situation: situation.trim(),
      actions: actions.trim(),
      results: results.trim(),
      proofDocName: proofDocName.trim() || undefined,
      createdAt: editingEntry?.createdAt ?? iso,
      updatedAt: iso,
    };
    onSavePortfolioEntry(entry);
    setModalOpen(false);
    onNotify(editingEntry ? "Entrée mise à jour" : "Entrée ajoutée au portfolio");
  };

  const handleExportPortfolioMarkdown = () => {
    const lines: string[] = [
      `# Bilan & Portfolio BUT HSE — Université Lyon 2`,
      `Généré le ${formatLongDateFr(todayKey)}`,
      "",
      `## Récapitulatif d'activité`,
      `- **Temps travaillé chronométré** : ${formatDurationShort(
        weeklyMetrics.totalTrackedMinutes
      )}`,
      `- **Tâches terminées** : ${weeklyMetrics.totalCompleted} (${weeklyMetrics.pendingCount} en cours)`,
      `- **Repas & nutrition** : ${weeklyMetrics.mealsCount} repas planifiés (~${weeklyMetrics.avgCalories} kcal/repas)`,
      `- **Dépenses du mois** : ${formatEur(
        weeklyMetrics.monthSpentEur
      )} (dont Courses : ${formatEur(weeklyMetrics.monthGroceriesEur)})`,
      "",
      `## Journal de bord Projets / SAÉ / Stage`,
      "",
    ];

    for (const entry of portfolioEntries) {
      lines.push(`### ${entry.title}`);
      lines.push(
        `- **Type** : ${entry.category} · **Semestre** : ${entry.semester} · **Date** : ${entry.date}`
      );
      lines.push(`- **Compétences BUT HSE** : ${entry.competencies.join(", ")}`);
      if (entry.proofDocName) {
        lines.push(`- **Preuve associée** : \`${entry.proofDocName}\``);
      }
      if (entry.situation) lines.push(`- **Situation** : ${entry.situation}`);
      if (entry.actions) lines.push(`- **Actions** : ${entry.actions}`);
      if (entry.results) lines.push(`- **Résultats** : ${entry.results}`);
      lines.push("");
    }

    const blob = new Blob([lines.join("\n")], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `portfolio-but-hse-${todayKey}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify("Portfolio exporté en Markdown");
  };

  return (
    <div className="space-y-6 pb-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="text-[30px] font-bold tracking-tight text-[var(--text-primary)] sm:text-[34px]">
            Bilan &amp; Portfolio
          </h1>
          <p className="mt-0.5 text-[13.5px] font-medium text-[var(--text-secondary)]">
            Récapitulatif hebdo &amp; journal de compétences BUT HSE Lyon 2
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportPortfolioMarkdown}
            className="ios-press inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-primary)] shadow-[var(--shadow-card)]"
          >
            <Download className="h-4 w-4 text-[var(--accent)]" />
            <span>Exporter</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="ios-press inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2.5 text-[14px] font-semibold text-white shadow-sm"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            <span>Journal</span>
          </button>
        </div>
      </header>

      {/* 1. RÉCAPITULATIF DE LA SEMAINE */}
      <section className="space-y-3">
        <h2 className="px-1 text-[15px] font-bold text-[var(--text-primary)]">
          Récapitulatif de la semaine
        </h2>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="ios-card p-4">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Temps travaillé
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#007AFF]/12 text-[#007AFF]">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-[24px] font-bold tabular-nums text-[var(--text-primary)]">
              {formatDurationShort(weeklyMetrics.totalTrackedMinutes)}
            </p>
            <p className="mt-0.5 text-[11.5px] text-[var(--text-tertiary)]">
              Chronométré sur les tâches
            </p>
          </div>

          <div className="ios-card p-4">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Tâches faites
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#34C759]/14 text-[#34C759]">
                <CheckCircle2 className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-[24px] font-bold tabular-nums text-[var(--text-primary)]">
              {weeklyMetrics.totalCompleted}
              <span className="text-[14px] font-semibold text-[var(--text-tertiary)]">
                /{weeklyMetrics.totalCompleted + weeklyMetrics.pendingCount}
              </span>
            </p>
            <p className="mt-0.5 text-[11.5px] text-[var(--text-tertiary)]">
              {weeklyMetrics.completedThisWeek} validée(s) cette semaine
            </p>
          </div>

          <div className="ios-card p-4">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Repas &amp; calories
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FF9500]/14 text-[#FF9500]">
                <Flame className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-[24px] font-bold tabular-nums text-[var(--text-primary)]">
              {weeklyMetrics.avgCalories}
              <span className="text-[13px] font-semibold text-[var(--text-tertiary)]">
                {" "}
                kcal
              </span>
            </p>
            <p className="mt-0.5 text-[11.5px] text-[var(--text-tertiary)]">
              {weeklyMetrics.cookedMeals}/{weeklyMetrics.mealsCount} repas cuisinés ·{" "}
              {weeklyMetrics.totalWeekCalories} kcal/sem
            </p>
          </div>

          <div className="ios-card p-4">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Dépenses
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FF2D55]/14 text-[#FF2D55]">
                <Wallet className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-[24px] font-bold tabular-nums text-[var(--text-primary)]">
              {formatEur(weeklyMetrics.monthSpentEur)}
            </p>
            <p className="mt-0.5 text-[11.5px] text-[var(--text-tertiary)]">
              Semaine : {formatEur(weeklyMetrics.weekSpentEur)} · Courses :{" "}
              {formatEur(weeklyMetrics.monthGroceriesEur)}
            </p>
          </div>
        </div>

        {/* Time breakdown per HSE subject */}
        {subjectTimeBars.length > 0 && (
          <div className="ios-card p-4 sm:p-5">
            <p className="mb-3 text-[13.5px] font-bold text-[var(--text-primary)]">
              Répartition du temps chronométré par matière
            </p>
            <div className="space-y-2.5">
              {subjectTimeBars.map(({ subject, seconds, pct }) => (
                <div key={subject.id} className="space-y-1">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {subject.code} · {subject.shortName}
                    </span>
                    <span className="font-bold tabular-nums text-[var(--text-secondary)]">
                      {formatDurationShort(seconds / 60)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.09]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: subject.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 2. JOURNAL DE BORD PROJETS / SAÉ / STAGE */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-[#5856D6]" />
            <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
              Journal de bord Portfolio (BUT HSE)
            </h2>
          </div>
          <span className="text-[12px] font-semibold text-[var(--text-tertiary)]">
            {portfolioEntries.length} preuve{portfolioEntries.length > 1 ? "s" : ""}
          </span>
        </div>

        {/* Competency coverage pills */}
        <div className="grid gap-2 sm:grid-cols-5">
          {HSE_COMPETENCIES.map((comp) => {
            const active = compFilter === comp.id;
            const count = competencyCounts[comp.id];
            return (
              <button
                key={comp.id}
                type="button"
                onClick={() =>
                  setCompFilter((prev) => (prev === comp.id ? "all" : comp.id))
                }
                className={`ios-card ios-press flex flex-col justify-between p-3 text-left transition-all ${
                  active ? "ring-2 ring-[var(--accent)]" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="rounded-full px-2 py-0.5 text-[11px] font-bold text-white"
                    style={{ backgroundColor: comp.color }}
                  >
                    {comp.id}
                  </span>
                  <span className="text-[12px] font-bold tabular-nums text-[var(--text-secondary)]">
                    {count}
                  </span>
                </div>
                <p className="mt-2 line-clamp-2 text-[12px] font-semibold leading-snug text-[var(--text-primary)]">
                  {comp.shortLabel.replace(`${comp.id} · `, "")}
                </p>
              </button>
            );
          })}
        </div>

        {/* Search & Category filters */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un projet, SAÉ, stage ou preuve…"
              className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-10 pr-8 text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] shadow-[var(--shadow-card)] focus:outline-none"
            />
          </div>

          <div className="inline-flex rounded-2xl bg-black/[0.06] p-1 dark:bg-white/[0.09] self-start">
            {(["all", ...ENTRY_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`ios-press rounded-xl px-3.5 py-1.5 text-[12.5px] font-semibold ${
                  catFilter === cat
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {cat === "all" ? "Tout" : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Entries list */}
        {filteredEntries.length === 0 ? (
          <div className="ios-card flex flex-col items-center justify-center px-6 py-10 text-center">
            <Briefcase className="mb-2 h-7 w-7 text-[var(--text-tertiary)]" />
            <p className="text-[15px] font-semibold text-[var(--text-primary)]">
              Aucune entrée de journal correspondante
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="ios-press mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-[13px] font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>Ajouter une expérience</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredEntries.map((entry) => (
              <article key={entry.id} className="ios-card p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      <span className="rounded-full bg-[#5856D6]/14 px-2.5 py-0.5 text-[#5856D6] dark:text-[#9E9CFF]">
                        {entry.category}
                      </span>
                      <span className="rounded-full bg-[var(--bg-surface-secondary)] px-2.5 py-0.5 text-[var(--text-secondary)]">
                        {entry.semester}
                      </span>
                      <span className="text-[var(--text-tertiary)] font-medium">
                        {entry.date}
                      </span>
                    </div>

                    <h3 className="mt-1.5 text-[16px] font-bold leading-snug text-[var(--text-primary)]">
                      {entry.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(entry)}
                      className="ios-press flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-secondary)] hover:text-[var(--text-primary)]"
                      aria-label="Modifier"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePortfolioEntry(entry.id)}
                      className="ios-press flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-tertiary)] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30]"
                      aria-label="Supprimer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* STAR summary */}
                <div className="grid gap-2 text-[13px] leading-relaxed text-[var(--text-secondary)] sm:grid-cols-3">
                  {entry.situation && (
                    <div className="rounded-2xl bg-[var(--bg-surface-secondary)] p-3">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-tertiary)]">
                        Situation
                      </p>
                      <p className="mt-1 text-[var(--text-primary)]">
                        {entry.situation}
                      </p>
                    </div>
                  )}
                  {entry.actions && (
                    <div className="rounded-2xl bg-[var(--bg-surface-secondary)] p-3">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-tertiary)]">
                        Actions menées
                      </p>
                      <p className="mt-1 text-[var(--text-primary)]">
                        {entry.actions}
                      </p>
                    </div>
                  )}
                  {entry.results && (
                    <div className="rounded-2xl bg-[var(--bg-surface-secondary)] p-3">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-tertiary)]">
                        Résultats &amp; acquis
                      </p>
                      <p className="mt-1 text-[var(--text-primary)]">
                        {entry.results}
                      </p>
                    </div>
                  )}
                </div>

                {/* Competency tags + Proof document */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    {entry.competencies.map((cId) => {
                      const comp = HSE_COMPETENCIES.find((x) => x.id === cId);
                      return (
                        <span
                          key={cId}
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                          style={{
                            backgroundColor: `${comp?.color ?? "#007AFF"}1A`,
                            color: comp?.color ?? "#007AFF",
                          }}
                        >
                          {comp?.shortLabel ?? cId}
                        </span>
                      );
                    })}
                  </div>

                  {entry.proofDocName && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface-secondary)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--text-secondary)]">
                      <FileText className="h-3 w-3 text-[var(--accent)]" />
                      <span>{entry.proofDocName}</span>
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Create / Edit Portfolio Entry Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/35 p-0 backdrop-blur-[3px] sm:items-center sm:p-4 animate-fade-in"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="animate-sheet-up max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-elevated)] sm:max-w-lg sm:rounded-[28px] sm:p-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[19px] font-bold text-[var(--text-primary)]">
                {editingEntry
                  ? "Modifier l'entrée"
                  : "Nouvelle entrée Portfolio"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitEntry} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Titre du projet / SAÉ / stage
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex. Stage découverte — Audit affichage sécurité"
                  className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3.5 text-[14px] text-[var(--text-primary)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                    Type
                  </label>
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as PortfolioCategory)
                    }
                    className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-2.5 text-[13.5px] font-semibold text-[var(--text-primary)]"
                  >
                    {ENTRY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                    Semestre
                  </label>
                  <select
                    value={semester}
                    onChange={(e) => setSemester(e.target.value as Semester)}
                    className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-2.5 text-[13.5px] font-semibold text-[var(--text-primary)]"
                  >
                    {SEMESTERS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                    Date
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-2.5 text-[12.5px] text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Compétences BUT HSE mobilisées
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {HSE_COMPETENCIES.map((c) => {
                    const selected = competencies.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleFormCompetency(c.id)}
                        className={`ios-press rounded-full px-3 py-1 text-[12px] font-bold transition-all ${
                          selected
                            ? "text-white shadow-sm"
                            : "bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]"
                        }`}
                        style={selected ? { backgroundColor: c.color } : undefined}
                      >
                        {c.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Situation / contexte
                </label>
                <textarea
                  rows={2}
                  value={situation}
                  onChange={(e) => setSituation(e.target.value)}
                  placeholder="Contexte de la mission, entreprise ou cours…"
                  className="w-full resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] p-2.5 text-[13px] text-[var(--text-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Actions réalisées
                </label>
                <textarea
                  rows={2}
                  value={actions}
                  onChange={(e) => setActions(e.target.value)}
                  placeholder="Démarche, outils utilisés, réglementation…"
                  className="w-full resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] p-2.5 text-[13px] text-[var(--text-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Résultats &amp; apprentissages
                </label>
                <textarea
                  rows={2}
                  value={results}
                  onChange={(e) => setResults(e.target.value)}
                  placeholder="Ce qui a été livré, amélioré ou retenu…"
                  className="w-full resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] p-2.5 text-[13px] text-[var(--text-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Preuve liée (fichier de Ressources, optionnel)
                </label>
                <select
                  value={proofDocName}
                  onChange={(e) => setProofDocName(e.target.value)}
                  className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[13px] text-[var(--text-primary)]"
                >
                  <option value="">Aucune preuve liée</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.fileName}>
                      {d.semester} · {d.fileName} ({d.title})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="ios-press rounded-2xl bg-[var(--bg-surface-secondary)] px-4 py-2 text-[13.5px] font-semibold text-[var(--text-secondary)]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="ios-press rounded-2xl bg-[var(--accent)] px-5 py-2 text-[13.5px] font-semibold text-white"
                >
                  {editingEntry ? "Enregistrer" : "Ajouter"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

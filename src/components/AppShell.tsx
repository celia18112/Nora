"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award,
  BookOpen,
  Calendar,
  CheckSquare,
  Home,
  Moon,
  MoreHorizontal,
  Pause,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  UtensilsCrossed,
  X,
  type LucideIcon,
} from "lucide-react";
import type {
  ActiveTimer,
  AiChatMessage,
  BudgetEntry,
  CalendarEvent,
  ExamAttempt,
  Flashcard,
  GroceryPlanResult,
  ImportSummary,
  MindMap,
  PantryItem,
  ResourceDocType,
  ResourceDocument,
  ResourceFolder,
  Semester,
  Subject,
  TabId,
  Task,
  TaskPriority,
} from "@/lib/types";
import {
  clearChatMessages,
  clearImportedEvents,
  deleteBudgetEntry,
  deleteEvent,
  deleteFlashcard,
  deleteMindMap,
  deletePantryItem,
  deleteResourceDocument,
  deleteResourceFolder,
  deleteTask,
  initializeAndLoadData,
  resetDemoData,
  saveBudgetEntry,
  saveChatMessage,
  saveExamAttempt,
  saveFlashcard,
  saveFlashcardsBatch,
  saveMealPlan,
  saveMindMap,
  savePantryItem,
  savePantryItemsBatch,
  saveResourceDocument,
  saveResourceFolder,
  saveTask,
  setActiveTimer as persistActiveTimer,
  setLastIcsImport,
  setMonthlyBudgetGoalEur,
  setWeeklyCapacityHours,
  upsertEventsBatch,
} from "@/lib/db";
import { formatStopwatch, toLocalDateKey } from "@/lib/date";
import {
  computeWeeklyWorkload,
  getNextEvent,
  getUrgentTasks,
} from "@/lib/workload";
import { useTheme } from "./ThemeProvider";
import { InstallAppButton, OfflineBadge, usePwaStatus } from "./PwaManager";
import { Toast, type ToastMessage } from "./Toast";
import { HomeView } from "./HomeView";
import { TasksView } from "./TasksView";
import { CalendarView } from "./CalendarView";
import { ResourcesView } from "./ResourcesView";
import { AiStudyView, type AiSubTab } from "./AiStudyView";
import { CuisineBudgetView } from "./CuisineBudgetView";
import { ComingSoonView } from "./ComingSoonView";

interface NavItem {
  id: TabId;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  color: string;
  subtitle?: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: "accueil",
    label: "Accueil",
    shortLabel: "Accueil",
    icon: Home,
    color: "#007AFF",
  },
  {
    id: "calendrier",
    label: "Calendrier",
    shortLabel: "Calendrier",
    icon: Calendar,
    color: "#FF3B30",
  },
  {
    id: "taches",
    label: "Tâches",
    shortLabel: "Tâches",
    icon: CheckSquare,
    color: "#FF9500",
  },
  {
    id: "ressources",
    label: "Ressources",
    shortLabel: "Ressources",
    icon: BookOpen,
    color: "#34C759",
    subtitle: "Fiches INRS, cours & normes HSE",
  },
  {
    id: "ia",
    label: "IA & Révisions",
    shortLabel: "IA",
    icon: Sparkles,
    color: "#AF52DE",
    subtitle: "Fiches actives, quiz & flashcards",
  },
  {
    id: "cuisine",
    label: "Cuisine & Budget",
    shortLabel: "Budget",
    icon: UtensilsCrossed,
    color: "#FF2D55",
    subtitle: "Repas étudiants & suivi dépenses",
  },
  {
    id: "bilan",
    label: "Bilan & Portfolio",
    shortLabel: "Bilan",
    icon: Award,
    color: "#5856D6",
    subtitle: "Compétences BUT HSE & preuves SAÉ",
  },
];

const MOBILE_PRIMARY_IDS: TabId[] = ["accueil", "calendrier", "taches", "ressources"];
const MOBILE_MORE_IDS: TabId[] = ["ia", "cuisine", "bilan"];

function generateId(prefix: string): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function AppShell() {
  const { theme, toggleTheme } = useTheme();
  const { canInstall, isOffline, promptInstall } = usePwaStatus();

  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>("accueil");
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [activeTimer, setActiveTimerState] = useState<ActiveTimer | null>(null);
  const [weeklyCapacityHours, setWeeklyCapacityState] = useState<number>(16);
  const [lastIcsImport, setLastIcsImportState] = useState<ImportSummary | null>(
    null
  );
  const [resourceFolders, setResourceFolders] = useState<ResourceFolder[]>([]);
  const [documents, setDocuments] = useState<ResourceDocument[]>([]);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [mindMaps, setMindMaps] = useState<MindMap[]>([]);
  const [chatMessages, setChatMessages] = useState<AiChatMessage[]>([]);
  const [examAttempts, setExamAttempts] = useState<ExamAttempt[]>([]);
  const [pantryItems, setPantryItems] = useState<PantryItem[]>([]);
  const [mealPlans, setMealPlans] = useState<GroceryPlanResult[]>([]);
  const [budgetEntries, setBudgetEntries] = useState<BudgetEntry[]>([]);
  const [monthlyBudgetGoalEur, setMonthlyBudgetGoalState] = useState<number>(700);

  const [now, setNow] = useState<Date | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [openDocId, setOpenDocId] = useState<string | null>(null);
  const [aiSubTabIntent, setAiSubTabIntent] = useState<AiSubTab | null>(null);
  const [aiMindMapDocIntent, setAiMindMapDocIntent] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback(
    (text: string, tone: ToastMessage["tone"] = "success") => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToast({ id, text, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 2800);
    },
    []
  );

  // Hydrate from IndexedDB on client mount
  useEffect(() => {
    let cancelled = false;

    initializeAndLoadData()
      .then((data) => {
        if (cancelled) return;
        const initialNow = new Date();
        setNow(initialNow);
        setSelectedDate(toLocalDateKey(initialNow));

        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const tabParam = params.get("tab") as TabId | null;
          if (tabParam && NAV_ITEMS.some((i) => i.id === tabParam)) {
            setActiveTab(tabParam);
          }
        }

        setSubjects(data.subjects);
        setTasks(data.tasks);
        setEvents(data.events);
        setActiveTimerState(data.activeTimer);
        setWeeklyCapacityState(data.weeklyCapacityHours);
        setLastIcsImportState(data.lastIcsImport);
        setResourceFolders(data.resourceFolders);
        setDocuments(data.documents);
        setFlashcards(data.flashcards);
        setMindMaps(data.mindMaps);
        setChatMessages(data.aiChatMessages);
        setExamAttempts(data.examAttempts);
        setPantryItems(data.pantryItems);
        setMealPlans(data.mealPlans);
        setBudgetEntries(data.budgetEntries);
        setMonthlyBudgetGoalState(data.monthlyBudgetGoalEur);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          const initialNow = new Date();
          setNow(initialNow);
          setSelectedDate(toLocalDateKey(initialNow));
          setReady(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Tick every second when timer is active, otherwise every 30s to keep next-class countdown fresh
  useEffect(() => {
    const interval = window.setInterval(
      () => setNow(new Date()),
      activeTimer ? 1000 : 30000
    );
    return () => window.clearInterval(interval);
  }, [activeTimer]);

  const currentNow = useMemo(() => now ?? new Date(0), [now]);
  const todayKey = useMemo(
    () => (now ? toLocalDateKey(now) : ""),
    [now]
  );

  const elapsedSeconds = useMemo(() => {
    if (!activeTimer || !now) return 0;
    const delta = Math.max(0, Math.floor((now.getTime() - activeTimer.startedAt) / 1000));
    return activeTimer.baseSeconds + delta;
  }, [activeTimer, now]);

  const nextEventInfo = useMemo(
    () => (now ? getNextEvent(events, now) : null),
    [events, now]
  );

  const urgentTasks = useMemo(
    () => (todayKey ? getUrgentTasks(tasks, todayKey, 3) : []),
    [tasks, todayKey]
  );

  const workload = useMemo(
    () =>
      computeWeeklyWorkload(
        tasks,
        events,
        todayKey || "2026-01-01",
        weeklyCapacityHours
      ),
    [tasks, events, todayKey, weeklyCapacityHours]
  );

  const handleNavigateTab = useCallback(
    (tab: TabId, options?: { calendarDate?: string; openTaskId?: string }) => {
      setActiveTab(tab);
      setMoreSheetOpen(false);
      if (options?.calendarDate) {
        setSelectedDate(options.calendarDate);
      }
      if (options?.openTaskId) {
        setOpenTaskId(options.openTaskId);
      }
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    []
  );

  // Stop & commit running timer into the corresponding task
  const commitRunningTimer = useCallback(async (): Promise<Task[] | null> => {
    if (!activeTimer) return null;
    const elapsed = Math.max(
      0,
      Math.floor((Date.now() - activeTimer.startedAt) / 1000)
    );
    const totalSeconds = activeTimer.baseSeconds + elapsed;

    let updatedTask: Task | undefined;
    const nextTasks = tasks.map((t) => {
      if (t.id !== activeTimer.taskId) return t;
      updatedTask = {
        ...t,
        timeSpentSeconds: totalSeconds,
        updatedAt: new Date().toISOString(),
      };
      return updatedTask;
    });

    setTasks(nextTasks);
    setActiveTimerState(null);
    if (updatedTask) {
      await saveTask(updatedTask);
    }
    await persistActiveTimer(null);
    return nextTasks;
  }, [activeTimer, tasks]);

  const handleToggleTimer = useCallback(
    async (taskId: string) => {
      // If clicking the running task -> pause & save
      if (activeTimer?.taskId === taskId) {
        await commitRunningTimer();
        showToast("Chronomètre enregistré en local", "info");
        return;
      }

      // Otherwise stop any other running timer first
      let currentList = tasks;
      if (activeTimer) {
        const flushed = await commitRunningTimer();
        if (flushed) currentList = flushed;
      }

      const target = currentList.find((t) => t.id === taskId);
      if (!target) return;

      const newTimer: ActiveTimer = {
        taskId,
        startedAt: Date.now(),
        baseSeconds: target.timeSpentSeconds,
      };
      setNow(new Date());
      setActiveTimerState(newTimer);
      await persistActiveTimer(newTimer);
    },
    [activeTimer, tasks, commitRunningTimer, showToast]
  );

  const handleResetTaskTimer = useCallback(
    async (taskId: string) => {
      const target = tasks.find((t) => t.id === taskId);
      if (!target) return;
      const updated: Task = {
        ...target,
        timeSpentSeconds: 0,
        updatedAt: new Date().toISOString(),
      };
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      if (activeTimer?.taskId === taskId) {
        setActiveTimerState(null);
        await persistActiveTimer(null);
      }
      await saveTask(updated);
      showToast("Chronomètre remis à zéro", "info");
    },
    [tasks, activeTimer, showToast]
  );

  const handleQuickAddTask = useCallback(
    async (payload: { title: string; subjectId: string; dueDate: string }) => {
      const iso = new Date().toISOString();
      const newTask: Task = {
        id: generateId("task"),
        title: payload.title,
        subjectId: payload.subjectId,
        dueDate: payload.dueDate,
        priority: "medium",
        estimatedMinutes: 45,
        timeSpentSeconds: 0,
        completed: false,
        createdAt: iso,
        updatedAt: iso,
      };
      setTasks((prev) => [newTask, ...prev]);
      await saveTask(newTask);
      showToast("Tâche ajoutée");
    },
    [showToast]
  );

  const handleSaveTask = useCallback(
    async (payload: {
      id?: string;
      title: string;
      subjectId: string;
      dueDate: string;
      priority: TaskPriority;
      estimatedMinutes: number;
      notes?: string;
    }) => {
      const iso = new Date().toISOString();
      if (payload.id) {
        const existing = tasks.find((t) => t.id === payload.id);
        if (!existing) return;
        const updated: Task = {
          ...existing,
          title: payload.title,
          subjectId: payload.subjectId,
          dueDate: payload.dueDate,
          priority: payload.priority,
          estimatedMinutes: payload.estimatedMinutes,
          notes: payload.notes,
          updatedAt: iso,
        };
        setTasks((prev) =>
          prev.map((t) => (t.id === updated.id ? updated : t))
        );
        await saveTask(updated);
        showToast("Tâche mise à jour");
      } else {
        const created: Task = {
          id: generateId("task"),
          title: payload.title,
          subjectId: payload.subjectId,
          dueDate: payload.dueDate,
          priority: payload.priority,
          estimatedMinutes: payload.estimatedMinutes,
          timeSpentSeconds: 0,
          completed: false,
          notes: payload.notes,
          createdAt: iso,
          updatedAt: iso,
        };
        setTasks((prev) => [created, ...prev]);
        await saveTask(created);
        showToast("Nouvelle tâche créée");
      }
    },
    [tasks, showToast]
  );

  const handleToggleTask = useCallback(
    async (taskId: string) => {
      const target = tasks.find((t) => t.id === taskId);
      if (!target) return;

      let timeSpent = target.timeSpentSeconds;
      if (!target.completed && activeTimer?.taskId === taskId) {
        const delta = Math.max(
          0,
          Math.floor((Date.now() - activeTimer.startedAt) / 1000)
        );
        timeSpent = activeTimer.baseSeconds + delta;
        setActiveTimerState(null);
        await persistActiveTimer(null);
      }

      const nextCompleted = !target.completed;
      const updated: Task = {
        ...target,
        completed: nextCompleted,
        completedAt: nextCompleted ? new Date().toISOString() : undefined,
        timeSpentSeconds: timeSpent,
        updatedAt: new Date().toISOString(),
      };
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      await saveTask(updated);
      showToast(
        nextCompleted ? "Tâche terminée !" : "Tâche remise à faire",
        nextCompleted ? "success" : "info"
      );
    },
    [tasks, activeTimer, showToast]
  );

  const handleDeleteTask = useCallback(
    async (taskId: string) => {
      if (activeTimer?.taskId === taskId) {
        setActiveTimerState(null);
        await persistActiveTimer(null);
      }
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      await deleteTask(taskId);
      showToast("Tâche supprimée", "info");
    },
    [activeTimer, showToast]
  );

  const handleChangeCapacity = useCallback(async (hours: number) => {
    setWeeklyCapacityState(hours);
    await setWeeklyCapacityHours(hours);
  }, []);

  const handleImportEvents = useCallback(
    async (
      incoming: CalendarEvent[],
      meta: { fileName: string; skipped: number }
    ): Promise<ImportSummary> => {
      const result = await upsertEventsBatch(incoming);
      setEvents(result.events);

      const firstDate = [...incoming]
        .map((e) => e.date)
        .sort()[0];

      const summary: ImportSummary = {
        added: result.added,
        updated: result.updated,
        skipped: meta.skipped,
        firstDate,
        fileName: meta.fileName,
        importedAt: new Date().toISOString(),
      };
      setLastIcsImportState(summary);
      await setLastIcsImport(summary);
      showToast(`${result.added} cours importé${result.added > 1 ? "s" : ""}`);
      return summary;
    },
    [showToast]
  );

  const handleDeleteEvent = useCallback(
    async (id: string) => {
      setEvents((prev) => prev.filter((e) => e.id !== id));
      await deleteEvent(id);
      showToast("Cours retiré du calendrier", "info");
    },
    [showToast]
  );

  const handleClearImportedEvents = useCallback(async () => {
    const remaining = await clearImportedEvents();
    setEvents(remaining);
    showToast("Cours importés supprimés", "info");
  }, [showToast]);

  const handleCreateTaskFromEvent = useCallback(
    async (event: CalendarEvent) => {
      const iso = new Date().toISOString();
      const created: Task = {
        id: generateId("task"),
        title: `Réviser : ${event.title}`,
        subjectId: event.subjectId ?? subjects[0]?.id ?? "droit",
        dueDate: event.date,
        priority: event.type === "Examen" ? "high" : "medium",
        estimatedMinutes: event.type === "Examen" ? 120 : 60,
        timeSpentSeconds: 0,
        completed: false,
        notes: event.location ? `Suite au cours (${event.location})` : undefined,
        createdAt: iso,
        updatedAt: iso,
      };
      setTasks((prev) => [created, ...prev]);
      await saveTask(created);
      showToast("Tâche de révision ajoutée !");
    },
    [subjects, showToast]
  );

  const handleCreateResourceFolder = useCallback(
    async (payload: {
      semester: Semester;
      code: string;
      name: string;
      color: string;
      kind: "ressource" | "sae";
    }): Promise<ResourceFolder> => {
      const folder: ResourceFolder = {
        id: generateId("res"),
        semester: payload.semester,
        code: payload.code,
        name: payload.name,
        color: payload.color,
        kind: payload.kind,
        createdAt: new Date().toISOString(),
      };
      setResourceFolders((prev) => [...prev, folder]);
      await saveResourceFolder(folder);
      showToast(`Dossier ${folder.code} créé`);
      return folder;
    },
    [showToast]
  );

  const handleDeleteResourceFolder = useCallback(
    async (folderId: string) => {
      setResourceFolders((prev) => prev.filter((f) => f.id !== folderId));
      setDocuments((prev) => prev.filter((d) => d.folderId !== folderId));
      await deleteResourceFolder(folderId);
      showToast("Dossier supprimé", "info");
    },
    [showToast]
  );

  const handleImportDocument = useCallback(
    async (payload: {
      file: File;
      title: string;
      semester: Semester;
      folderId: string;
      docType: ResourceDocType;
      keywords: string[];
      notes?: string;
    }) => {
      const iso = new Date().toISOString();
      const lowerMime = payload.file.type.toLowerCase();
      const isPdf =
        lowerMime === "application/pdf" ||
        payload.file.name.toLowerCase().endsWith(".pdf");

      const mimeType =
        payload.file.type ||
        (isPdf ? "application/pdf" : "image/jpeg");

      const doc: ResourceDocument = {
        id: generateId("doc"),
        title: payload.title,
        semester: payload.semester,
        folderId: payload.folderId,
        docType: payload.docType,
        fileName: payload.file.name,
        mimeType,
        kind: isPdf ? "pdf" : "image",
        sizeBytes: payload.file.size,
        keywords: payload.keywords,
        notes: payload.notes,
        createdAt: iso,
        updatedAt: iso,
      };

      const blob = new Blob([await payload.file.arrayBuffer()], {
        type: mimeType,
      });

      setDocuments((prev) => [doc, ...prev]);
      await saveResourceDocument(doc, blob);
      showToast("Document enregistré hors-ligne");
    },
    [showToast]
  );

  const handleUpdateDocumentMeta = useCallback(
    async (payload: {
      id: string;
      title: string;
      semester: Semester;
      folderId: string;
      docType: ResourceDocType;
      keywords: string[];
      notes?: string;
    }) => {
      const existing = documents.find((d) => d.id === payload.id);
      if (!existing) return;
      const updated: ResourceDocument = {
        ...existing,
        title: payload.title,
        semester: payload.semester,
        folderId: payload.folderId,
        docType: payload.docType,
        keywords: payload.keywords,
        notes: payload.notes,
        updatedAt: new Date().toISOString(),
      };
      setDocuments((prev) =>
        prev.map((d) => (d.id === updated.id ? updated : d))
      );
      await saveResourceDocument(updated);
      showToast("Informations mises à jour");
    },
    [documents, showToast]
  );

  const handleDeleteDocument = useCallback(
    async (docId: string) => {
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      await deleteResourceDocument(docId);
      showToast("Document supprimé", "info");
    },
    [showToast]
  );

  // --- Étape 3 : IA & Révisions callbacks ---
  const handleAppendChatMessage = useCallback(async (msg: AiChatMessage) => {
    setChatMessages((prev) => [...prev, msg]);
    await saveChatMessage(msg);
  }, []);

  const handleClearChat = useCallback(async () => {
    const welcome = await clearChatMessages();
    setChatMessages(welcome);
    showToast("Nouvelle discussion démarrée", "info");
  }, [showToast]);

  const handleSaveMindMap = useCallback(async (map: MindMap) => {
    setMindMaps((prev) => {
      const exists = prev.some((m) => m.id === map.id);
      return exists ? prev.map((m) => (m.id === map.id ? map : m)) : [map, ...prev];
    });
    await saveMindMap(map);
  }, []);

  const handleDeleteMindMap = useCallback(
    async (id: string) => {
      setMindMaps((prev) => prev.filter((m) => m.id !== id));
      await deleteMindMap(id);
      showToast("Carte mentale supprimée", "info");
    },
    [showToast]
  );

  const handleSaveFlashcard = useCallback(async (card: Flashcard) => {
    setFlashcards((prev) => {
      const exists = prev.some((c) => c.id === card.id);
      return exists ? prev.map((c) => (c.id === card.id ? card : c)) : [card, ...prev];
    });
    await saveFlashcard(card);
  }, []);

  const handleSaveFlashcardsBatch = useCallback(async (cards: Flashcard[]) => {
    setFlashcards((prev) => [...cards, ...prev]);
    await saveFlashcardsBatch(cards);
  }, []);

  const handleDeleteFlashcard = useCallback(
    async (id: string) => {
      setFlashcards((prev) => prev.filter((c) => c.id !== id));
      await deleteFlashcard(id);
      showToast("Flashcard supprimée", "info");
    },
    [showToast]
  );

  const handleSaveExamAttempt = useCallback(async (attempt: ExamAttempt) => {
    setExamAttempts((prev) => [attempt, ...prev]);
    await saveExamAttempt(attempt);
  }, []);

  const handleSaveStructuredSheetToResources = useCallback(
    async (payload: {
      blob: Blob;
      fileName: string;
      title: string;
      semester: Semester;
      folderId: string;
      docType: ResourceDocType;
      keywords: string[];
      notes: string;
    }) => {
      const iso = new Date().toISOString();
      const doc: ResourceDocument = {
        id: generateId("doc"),
        title: payload.title,
        semester: payload.semester,
        folderId: payload.folderId,
        docType: payload.docType,
        fileName: payload.fileName,
        mimeType: "application/pdf",
        kind: "pdf",
        sizeBytes: payload.blob.size,
        keywords: payload.keywords,
        notes: payload.notes,
        createdAt: iso,
        updatedAt: iso,
      };
      setDocuments((prev) => [doc, ...prev]);
      await saveResourceDocument(doc, payload.blob);
      showToast("Fiche PDF rangée dans Ressources !");
    },
    [showToast]
  );

  const handleOpenResourcesDoc = useCallback(
    (docId?: string) => {
      if (docId) setOpenDocId(docId);
      handleNavigateTab("ressources");
    },
    [handleNavigateTab]
  );

  const handleCreateMindMapFromResourceDoc = useCallback(
    (doc: ResourceDocument) => {
      setAiSubTabIntent("mindmap");
      setAiMindMapDocIntent(doc.id);
      handleNavigateTab("ia");
    },
    [handleNavigateTab]
  );

  // --- Étape 4 : Cuisine & Budget callbacks ---
  const handleSavePantryItem = useCallback(async (item: PantryItem) => {
    setPantryItems((prev) => {
      const exists = prev.some((p) => p.id === item.id);
      return exists ? prev.map((p) => (p.id === item.id ? item : p)) : [item, ...prev];
    });
    await savePantryItem(item);
  }, []);

  const handleSavePantryItemsBatch = useCallback(async (items: PantryItem[]) => {
    setPantryItems((prev) => {
      const map = new Map(prev.map((p) => [p.id, p]));
      for (const it of items) map.set(it.id, it);
      return Array.from(map.values());
    });
    await savePantryItemsBatch(items);
  }, []);

  const handleDeletePantryItem = useCallback(
    async (id: string) => {
      setPantryItems((prev) => prev.filter((p) => p.id !== id));
      await deletePantryItem(id);
      showToast("Article retiré du placard", "info");
    },
    [showToast]
  );

  const handleSaveMealPlan = useCallback(async (plan: GroceryPlanResult) => {
    setMealPlans((prev) => {
      const exists = prev.some((m) => m.id === plan.id);
      return exists ? prev.map((m) => (m.id === plan.id ? plan : m)) : [plan, ...prev];
    });
    await saveMealPlan(plan);
  }, []);

  const handleSaveBudgetEntry = useCallback(async (entry: BudgetEntry) => {
    setBudgetEntries((prev) => [entry, ...prev]);
    await saveBudgetEntry(entry);
  }, []);

  const handleDeleteBudgetEntry = useCallback(
    async (id: string) => {
      setBudgetEntries((prev) => prev.filter((b) => b.id !== id));
      await deleteBudgetEntry(id);
      showToast("Dépense supprimée", "info");
    },
    [showToast]
  );

  const handleChangeBudgetGoal = useCallback(async (amountEur: number) => {
    setMonthlyBudgetGoalState(amountEur);
    await setMonthlyBudgetGoalEur(amountEur);
  }, []);

  const handleResetDemo = useCallback(async () => {
    const fresh = await resetDemoData();
    setSubjects(fresh.subjects);
    setTasks(fresh.tasks);
    setEvents(fresh.events);
    setActiveTimerState(null);
    setWeeklyCapacityState(fresh.weeklyCapacityHours);
    setLastIcsImportState(null);
    setResourceFolders(fresh.resourceFolders);
    setDocuments(fresh.documents);
    setFlashcards(fresh.flashcards);
    setMindMaps(fresh.mindMaps);
    setChatMessages(fresh.aiChatMessages);
    setExamAttempts(fresh.examAttempts);
    setPantryItems(fresh.pantryItems);
    setMealPlans(fresh.mealPlans);
    setBudgetEntries(fresh.budgetEntries);
    setMonthlyBudgetGoalState(fresh.monthlyBudgetGoalEur);
    setSelectedDate(toLocalDateKey(new Date()));
    showToast("Données d'exemple réinitialisées", "info");
  }, [showToast]);

  const handleInstallClick = useCallback(async () => {
    const ok = await promptInstall();
    if (ok) {
      showToast("Application installée !");
    }
  }, [promptInstall, showToast]);

  const runningTask = activeTimer
    ? tasks.find((t) => t.id === activeTimer.taskId) ?? null
    : null;

  const isMoreActive = MOBILE_MORE_IDS.includes(activeTab);

  if (!ready || !now || !todayKey) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-canvas)] px-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-gradient-to-br from-[#0A84FF] to-[#34C759] text-white shadow-md">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <p className="text-[14px] font-semibold text-[var(--text-secondary)]">
            Chargement de tes données locales…
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Toast toast={toast} />

      {/* Desktop Sidebar */}
      <aside className="ios-sidebar-glass fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col border-r border-[var(--border-subtle)] px-4 py-5 md:flex">
        {/* Brand */}
        <div className="mb-6 flex items-center gap-3 px-2">
          <img
            src="/icons/icon-192.png"
            alt="HSE Lyon 2"
            className="h-10 w-10 rounded-[12px] shadow-sm"
          />
          <div className="min-w-0">
            <p className="truncate text-[16px] font-bold tracking-tight text-[var(--text-primary)]">
              HSE Lyon 2
            </p>
            <p className="truncate text-[11.5px] font-medium text-[var(--text-secondary)]">
              BUT HSE · Hors-ligne
            </p>
          </div>
        </div>

        {/* 7 Tabs Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto pr-0.5" aria-label="Navigation principale">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const isComingSoon = item.id === "bilan";
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigateTab(item.id)}
                className={`ios-press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[14px] font-semibold transition-all ${
                  active
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-card)] border border-[var(--border-subtle)]"
                    : "text-[var(--text-secondary)] hover:bg-black/[0.04] hover:text-[var(--text-primary)] dark:hover:bg-white/[0.06]"
                }`}
              >
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors"
                  style={{
                    backgroundColor: active ? item.color : `${item.color}16`,
                    color: active ? "#FFFFFF" : item.color,
                  }}
                >
                  <Icon className="h-4.5 w-4.5" strokeWidth={2} />
                </span>
                <span className="truncate flex-1">{item.label}</span>
                {isComingSoon && (
                  <span className="rounded-full bg-[var(--bg-surface-secondary)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-tertiary)]">
                    Bientôt
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Running Timer Mini-card */}
        {runningTask && (
          <div className="mt-3 rounded-2xl border border-[#FF3B30]/25 bg-[#FF3B30]/[0.08] p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#FF3B30] animate-pulse-dot" />
                <span className="truncate text-[12px] font-semibold text-[var(--text-primary)]">
                  {runningTask.title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleToggleTimer(runningTask.id)}
                className="ios-press flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FF3B30] text-white"
                aria-label="Mettre en pause"
              >
                <Pause className="h-3 w-3 fill-current" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => handleNavigateTab("taches")}
              className="mt-1 text-[16px] font-bold tabular-nums text-[#FF3B30] dark:text-[#FF6961]"
            >
              {formatStopwatch(elapsedSeconds)}
            </button>
          </div>
        )}

        {/* Footer controls */}
        <div className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-4">
          <OfflineBadge isOffline={isOffline} />
          <InstallAppButton
            canInstall={canInstall}
            onInstall={handleInstallClick}
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="ios-press flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--bg-surface)] px-3 py-2 text-[12.5px] font-semibold text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-[var(--shadow-card)]"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-4 w-4 text-[#FF9F0A]" />
                  <span>Clair</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-[#5856D6]" />
                  <span>Sombre</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleResetDemo}
              className="ios-press flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-surface)] text-[var(--text-tertiary)] border border-[var(--border-subtle)] shadow-[var(--shadow-card)] hover:text-[var(--text-primary)]"
              title="Réinitialiser les données d'exemple"
              aria-label="Réinitialiser les données d'exemple"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="ios-glass sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5 pt-safe md:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/icons/icon-192.png"
            alt="HSE Lyon 2"
            className="h-8 w-8 rounded-[10px] shadow-sm"
          />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold leading-tight text-[var(--text-primary)]">
              HSE Lyon 2
            </p>
            <p className="truncate text-[10.5px] font-medium text-[var(--text-secondary)]">
              BUT HSE
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <OfflineBadge isOffline={isOffline} />
          <InstallAppButton
            canInstall={canInstall}
            onInstall={handleInstallClick}
            compact
          />
          <button
            type="button"
            onClick={toggleTheme}
            className="ios-press flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] shadow-sm"
            aria-label="Changer le thème clair/sombre"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-[#FF9F0A]" />
            ) : (
              <Moon className="h-4 w-4 text-[#5856D6]" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="md:pl-[264px]">
        <div className="mx-auto max-w-5xl px-4 pb-28 pt-4 sm:px-6 md:pb-12 md:pt-7 lg:px-10">
          {activeTab === "accueil" && (
            <HomeView
              now={currentNow}
              todayKey={todayKey}
              subjects={subjects}
              nextEventInfo={nextEventInfo}
              urgentTasks={urgentTasks}
              workload={workload}
              activeTimer={activeTimer}
              elapsedSeconds={elapsedSeconds}
              onQuickAddTask={handleQuickAddTask}
              onToggleTask={handleToggleTask}
              onToggleTimer={handleToggleTimer}
              onNavigateTab={handleNavigateTab}
              onChangeCapacity={handleChangeCapacity}
            />
          )}

          {activeTab === "calendrier" && (
            <CalendarView
              now={currentNow}
              todayKey={todayKey}
              selectedDate={selectedDate || todayKey}
              onSelectDate={setSelectedDate}
              subjects={subjects}
              events={events}
              lastIcsImport={lastIcsImport}
              onImportEvents={handleImportEvents}
              onDeleteEvent={handleDeleteEvent}
              onClearImportedEvents={handleClearImportedEvents}
              onCreateTaskFromEvent={handleCreateTaskFromEvent}
            />
          )}

          {activeTab === "taches" && (
            <TasksView
              todayKey={todayKey}
              subjects={subjects}
              tasks={tasks}
              activeTimer={activeTimer}
              elapsedSeconds={elapsedSeconds}
              initialEditTaskId={openTaskId}
              onClearInitialEdit={() => setOpenTaskId(null)}
              onSaveTask={handleSaveTask}
              onDeleteTask={handleDeleteTask}
              onToggleTask={handleToggleTask}
              onToggleTimer={handleToggleTimer}
              onResetTaskTimer={handleResetTaskTimer}
            />
          )}

          {activeTab === "ressources" && (
            <ResourcesView
              folders={resourceFolders}
              documents={documents}
              initialOpenDocId={openDocId}
              onClearInitialDoc={() => setOpenDocId(null)}
              onCreateMindMapFromDoc={handleCreateMindMapFromResourceDoc}
              onCreateFolder={handleCreateResourceFolder}
              onDeleteFolder={handleDeleteResourceFolder}
              onImportDocument={handleImportDocument}
              onUpdateDocumentMeta={handleUpdateDocumentMeta}
              onDeleteDocument={handleDeleteDocument}
            />
          )}

          {activeTab === "ia" && (
            <AiStudyView
              todayKey={todayKey}
              subjects={subjects}
              tasks={tasks}
              folders={resourceFolders}
              documents={documents}
              chatMessages={chatMessages}
              mindMaps={mindMaps}
              flashcards={flashcards}
              examAttempts={examAttempts}
              requestedSubTab={aiSubTabIntent}
              requestedMindMapDocId={aiMindMapDocIntent}
              onClearAiIntent={() => {
                setAiSubTabIntent(null);
                setAiMindMapDocIntent(null);
              }}
              onAppendChatMessage={handleAppendChatMessage}
              onClearChat={handleClearChat}
              onSaveMindMap={handleSaveMindMap}
              onDeleteMindMap={handleDeleteMindMap}
              onSaveFlashcard={handleSaveFlashcard}
              onSaveFlashcardsBatch={handleSaveFlashcardsBatch}
              onDeleteFlashcard={handleDeleteFlashcard}
              onSaveExamAttempt={handleSaveExamAttempt}
              onSaveStructuredSheetToResources={handleSaveStructuredSheetToResources}
              onOpenResourcesDoc={handleOpenResourcesDoc}
              onNotify={showToast}
            />
          )}

          {activeTab === "cuisine" && (
            <CuisineBudgetView
              todayKey={todayKey}
              pantryItems={pantryItems}
              mealPlans={mealPlans}
              budgetEntries={budgetEntries}
              monthlyBudgetGoalEur={monthlyBudgetGoalEur}
              onSavePantryItem={handleSavePantryItem}
              onSavePantryItemsBatch={handleSavePantryItemsBatch}
              onDeletePantryItem={handleDeletePantryItem}
              onSaveMealPlan={handleSaveMealPlan}
              onSaveBudgetEntry={handleSaveBudgetEntry}
              onDeleteBudgetEntry={handleDeleteBudgetEntry}
              onChangeBudgetGoal={handleChangeBudgetGoal}
              onNotify={showToast}
            />
          )}

          {activeTab === "bilan" && (
            <ComingSoonView
              title="Bilan & Portfolio"
              subtitle="Progression BUT HSE & preuves SAÉ"
              description="Suis ton temps de travail réel par matière, tes objectifs semestriels et rassemble les preuves de tes compétences pour ton portfolio."
              icon={Award}
              color="#5856D6"
              features={[
                "Temps chronométré par matière & par semaine",
                "Suivi des compétences du référentiel BUT HSE",
                "Archive de livrables SAÉ et soutenances",
              ]}
            />
          )}
        </div>
      </main>

      {/* Mobile Floating Timer Pill (when running and not on Tâches) */}
      {runningTask && activeTab !== "taches" && (
        <div className="fixed inset-x-4 bottom-[84px] z-30 flex justify-center md:hidden">
          <button
            type="button"
            onClick={() => handleNavigateTab("taches")}
            className="ios-glass animate-sheet-up flex max-w-sm items-center gap-3 rounded-full border border-[#FF3B30]/30 px-4 py-2 shadow-[var(--shadow-elevated)]"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-[#FF3B30] animate-pulse-dot" />
            <span className="max-w-[160px] truncate text-[12.5px] font-semibold text-[var(--text-primary)]">
              {runningTask.title}
            </span>
            <span className="text-[13px] font-bold tabular-nums text-[#FF3B30] dark:text-[#FF6961]">
              {formatStopwatch(elapsedSeconds)}
            </span>
          </button>
        </div>
      )}

      {/* Mobile Frosted-Glass Bottom Tab Bar */}
      <nav
        aria-label="Navigation mobile"
        className="ios-glass fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-subtle)] px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-center">
          {MOBILE_PRIMARY_IDS.map((id) => {
            const item = NAV_ITEMS.find((n) => n.id === id)!;
            const Icon = item.icon;
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigateTab(id)}
                className="ios-press flex flex-col items-center gap-1 py-1"
              >
                <Icon
                  className="h-[22px] w-[22px] transition-colors"
                  strokeWidth={active ? 2.4 : 1.9}
                  style={{
                    color: active ? "var(--accent)" : "var(--text-tertiary)",
                  }}
                />
                <span
                  className={`text-[10.5px] leading-none transition-colors ${
                    active
                      ? "font-semibold text-[var(--accent)]"
                      : "font-medium text-[var(--text-tertiary)]"
                  }`}
                >
                  {item.shortLabel}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreSheetOpen(true)}
            className="ios-press relative flex flex-col items-center gap-1 py-1"
          >
            <MoreHorizontal
              className="h-[22px] w-[22px] transition-colors"
              strokeWidth={isMoreActive ? 2.4 : 1.9}
              style={{
                color: isMoreActive ? "var(--accent)" : "var(--text-tertiary)",
              }}
            />
            <span
              className={`text-[10.5px] leading-none transition-colors ${
                isMoreActive
                  ? "font-semibold text-[var(--accent)]"
                  : "font-medium text-[var(--text-tertiary)]"
              }`}
            >
              Plus
            </span>
            {isMoreActive && (
              <span className="absolute right-[28%] top-0.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
            )}
          </button>
        </div>
      </nav>

      {/* Mobile "Plus" Bottom Sheet for the 3 additional tabs */}
      {moreSheetOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/35 backdrop-blur-[3px] md:hidden animate-fade-in"
          onClick={() => setMoreSheetOpen(false)}
        >
          <div
            className="animate-sheet-up w-full rounded-t-[28px] bg-[var(--bg-surface)] px-5 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] shadow-[var(--shadow-elevated)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-black/15 dark:bg-white/20" />
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
                Autres onglets
              </h2>
              <button
                type="button"
                onClick={() => setMoreSheetOpen(false)}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              {MOBILE_MORE_IDS.map((id) => {
                const item = NAV_ITEMS.find((n) => n.id === id)!;
                const Icon = item.icon;
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleNavigateTab(id)}
                    className={`ios-press flex w-full items-center gap-3.5 rounded-2xl p-3.5 text-left transition-colors ${
                      active
                        ? "bg-[var(--accent-soft)]"
                        : "bg-[var(--bg-surface-secondary)]"
                    }`}
                  >
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: item.color }}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold text-[var(--text-primary)]">
                        {item.label}
                      </p>
                      <p className="truncate text-[12px] text-[var(--text-secondary)]">
                        {item.subtitle}
                      </p>
                    </div>
                    {id === "bilan" && (
                      <span className="rounded-full bg-[var(--bg-surface)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--text-tertiary)]">
                        À venir
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

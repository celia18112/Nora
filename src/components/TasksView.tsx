"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { ActiveTimer, Subject, Task, TaskPriority } from "@/lib/types";
import {
  formatDurationShort,
  formatStopwatch,
  getRelativeDueLabel,
} from "@/lib/date";

interface TasksViewProps {
  todayKey: string;
  subjects: Subject[];
  tasks: Task[];
  activeTimer: ActiveTimer | null;
  elapsedSeconds: number;
  initialEditTaskId?: string | null;
  onClearInitialEdit?: () => void;
  onSaveTask: (task: {
    id?: string;
    title: string;
    subjectId: string;
    dueDate: string;
    priority: TaskPriority;
    estimatedMinutes: number;
    notes?: string;
  }) => void;
  onDeleteTask: (taskId: string) => void;
  onToggleTask: (taskId: string) => void;
  onToggleTimer: (taskId: string) => void;
  onResetTaskTimer: (taskId: string) => void;
}

type StatusFilter = "pending" | "completed" | "all";

const ESTIMATE_PRESETS = [30, 45, 60, 90, 120, 180];

const PRIORITY_META: Record<
  TaskPriority,
  { label: string; badgeClass: string }
> = {
  high: {
    label: "Haute",
    badgeClass:
      "bg-[#FF3B30]/13 text-[#D92D20] dark:bg-[#FF453A]/20 dark:text-[#FF6961]",
  },
  medium: {
    label: "Moyenne",
    badgeClass:
      "bg-[#FF9500]/14 text-[#C26D00] dark:bg-[#FF9F0A]/20 dark:text-[#FFB340]",
  },
  low: {
    label: "Basse",
    badgeClass:
      "bg-[#34C759]/14 text-[#1E8E3E] dark:bg-[#30D158]/20 dark:text-[#5BE37D]",
  },
};

export function TasksView({
  todayKey,
  subjects,
  tasks,
  activeTimer,
  elapsedSeconds,
  initialEditTaskId,
  onClearInitialEdit,
  onSaveTask,
  onDeleteTask,
  onToggleTask,
  onToggleTimer,
  onResetTaskTimer,
}: TasksViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form fields
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "chimie");
  const [dueDate, setDueDate] = useState(todayKey);
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [estimatedMinutes, setEstimatedMinutes] = useState(60);
  const [notes, setNotes] = useState("");

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const openCreateModal = () => {
    setEditingTask(null);
    setTitle("");
    setSubjectId(subjects[0]?.id ?? "chimie");
    setDueDate(todayKey);
    setPriority("medium");
    setEstimatedMinutes(60);
    setNotes("");
    setModalOpen(true);
  };

  const openEditModal = (task: Task) => {
    setEditingTask(task);
    setTitle(task.title);
    setSubjectId(task.subjectId);
    setDueDate(task.dueDate);
    setPriority(task.priority);
    setEstimatedMinutes(task.estimatedMinutes);
    setNotes(task.notes ?? "");
    setModalOpen(true);
  };

  useEffect(() => {
    if (!initialEditTaskId) return;
    const found = tasks.find((t) => t.id === initialEditTaskId);
    const id = window.requestAnimationFrame(() => {
      if (found) {
        openEditModal(found);
      }
      onClearInitialEdit?.();
    });
    return () => window.cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEditTaskId]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    onSaveTask({
      id: editingTask?.id,
      title: trimmed,
      subjectId,
      dueDate: dueDate || todayKey,
      priority,
      estimatedMinutes: Math.max(5, Math.min(600, Number(estimatedMinutes) || 30)),
      notes: notes.trim() || undefined,
    });
    setModalOpen(false);
  };

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...tasks]
      .filter((t) => {
        if (statusFilter === "pending" && t.completed) return false;
        if (statusFilter === "completed" && !t.completed) return false;
        if (subjectFilter !== "all" && t.subjectId !== subjectFilter) return false;
        if (q) {
          const sub = subjectMap.get(t.subjectId);
          const hay = `${t.title} ${t.notes ?? ""} ${sub?.name ?? ""} ${
            sub?.shortName ?? ""
          }`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        const w = { high: 3, medium: 2, low: 1 };
        return w[b.priority] - w[a.priority];
      });
  }, [tasks, statusFilter, subjectFilter, search, subjectMap]);

  const pendingCount = tasks.filter((t) => !t.completed).length;
  const completedCount = tasks.filter((t) => t.completed).length;
  const totalTrackedSeconds = tasks.reduce(
    (sum, t) =>
      sum + (activeTimer?.taskId === t.id ? elapsedSeconds : t.timeSpentSeconds),
    0
  );

  const runningTask = activeTimer
    ? tasks.find((t) => t.id === activeTimer.taskId) ?? null
    : null;

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="text-[30px] font-bold tracking-tight text-[var(--text-primary)] sm:text-[34px]">
            Tâches
          </h1>
          <p className="mt-0.5 text-[13.5px] font-medium text-[var(--text-secondary)]">
            {pendingCount} à faire · {completedCount} terminée
            {completedCount > 1 ? "s" : ""} ·{" "}
            <span className="tabular-nums">
              {formatDurationShort(totalTrackedSeconds / 60)} chronométré
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="ios-press inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2.5 text-[14px] font-semibold text-white shadow-sm"
        >
          <Plus className="h-4.5 w-4.5" strokeWidth={2.5} />
          <span>Nouvelle tâche</span>
        </button>
      </header>

      {/* Active Stopwatch Hero Banner */}
      {runningTask && (
        <section className="ios-card animate-sheet-up relative overflow-hidden border-[#FF3B30]/25 p-4 sm:p-5">
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#FF3B30]/[0.07] via-transparent to-[#007AFF]/[0.06]" />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-2 text-[12px] font-bold uppercase tracking-wide text-[#FF3B30] dark:text-[#FF6961]">
                <span className="h-2 w-2 rounded-full bg-[#FF3B30] animate-pulse-dot" />
                <span>Chronomètre en cours</span>
              </div>
              <p className="mt-1 truncate text-[16px] font-bold text-[var(--text-primary)]">
                {runningTask.title}
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="rounded-2xl bg-[var(--bg-surface-secondary)] px-4 py-2 text-[22px] font-bold tabular-nums tracking-tight text-[var(--text-primary)]">
                {formatStopwatch(elapsedSeconds)}
              </span>
              <button
                type="button"
                onClick={() => onToggleTimer(runningTask.id)}
                className="ios-press inline-flex h-11 items-center gap-1.5 rounded-2xl bg-[#FF3B30] px-4 text-[13.5px] font-semibold text-white shadow-sm"
              >
                <Pause className="h-4 w-4 fill-current" />
                <span>Pause</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleTask(runningTask.id)}
                className="ios-press inline-flex h-11 items-center gap-1.5 rounded-2xl bg-[#34C759] px-3.5 text-[13.5px] font-semibold text-white shadow-sm"
                title="Valider et sauvegarder le temps"
              >
                <Check className="h-4 w-4" strokeWidth={2.6} />
                <span className="hidden sm:inline">Terminer</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Search + Segmented Status Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher une tâche ou matière…"
            className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-10 pr-9 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] shadow-[var(--shadow-card)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]"
              aria-label="Effacer la recherche"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="inline-flex rounded-2xl bg-black/[0.06] p-1 dark:bg-white/[0.09] self-start sm:self-auto">
          {(
            [
              { id: "pending", label: "À faire" },
              { id: "completed", label: "Terminées" },
              { id: "all", label: "Toutes" },
            ] as const
          ).map((item) => {
            const active = statusFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setStatusFilter(item.id)}
                className={`ios-press rounded-xl px-3.5 py-1.5 text-[12.5px] font-semibold transition-all ${
                  active
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Subject Filter Chips */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSubjectFilter("all")}
          className={`ios-press shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${
            subjectFilter === "all"
              ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
              : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]"
          }`}
        >
          Toutes les matières
        </button>
        {subjects.map((sub) => {
          const active = subjectFilter === sub.id;
          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSubjectFilter(sub.id)}
              className={`ios-press inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${
                active
                  ? "text-white shadow-sm"
                  : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]"
              }`}
              style={active ? { backgroundColor: sub.color } : undefined}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: active ? "#FFFFFF" : sub.color }}
              />
              <span>{sub.shortName}</span>
            </button>
          );
        })}
      </div>

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <div className="ios-card flex flex-col items-center justify-center px-6 py-12 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-surface-secondary)] text-[var(--text-tertiary)]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="text-[16px] font-semibold text-[var(--text-primary)]">
            Aucune tâche trouvée
          </p>
          <p className="mt-1 max-w-xs text-[13px] text-[var(--text-secondary)]">
            Crée une nouvelle tâche ou ajuste tes filtres pour afficher tes révisions.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="ios-press mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-[13px] font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>Ajouter une tâche</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredTasks.map((task) => {
            const subject = subjectMap.get(task.subjectId);
            const due = getRelativeDueLabel(task.dueDate, todayKey);
            const priorityMeta = PRIORITY_META[task.priority];
            const isRunning = activeTimer?.taskId === task.id;
            const liveSeconds = isRunning
              ? elapsedSeconds
              : task.timeSpentSeconds;
            const estSeconds = Math.max(60, task.estimatedMinutes * 60);
            const progressPct = Math.min(
              100,
              Math.round((liveSeconds / estSeconds) * 100)
            );

            const dueClass = task.completed
              ? "bg-[var(--bg-surface-secondary)] text-[var(--text-tertiary)]"
              : due.tone === "overdue"
                ? "bg-[#FF3B30]/14 text-[#D92D20] dark:text-[#FF6961]"
                : due.tone === "today"
                  ? "bg-[#FF9500]/16 text-[#C26D00] dark:text-[#FFB340]"
                  : due.tone === "soon"
                    ? "bg-[#007AFF]/12 text-[#0066D6] dark:text-[#64D2FF]"
                    : "bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]";

            return (
              <article
                key={task.id}
                className={`ios-card p-4 transition-all ${
                  isRunning ? "ring-2 ring-[#FF3B30]/40" : ""
                } ${task.completed ? "opacity-75" : ""}`}
              >
                <div className="flex items-start gap-3">
                  {/* Complete toggle */}
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className={`ios-press mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                      task.completed
                        ? "border-[#34C759] bg-[#34C759] text-white"
                        : "border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent)]"
                    }`}
                    aria-label={
                      task.completed
                        ? `Rouvrir "${task.title}"`
                        : `Terminer "${task.title}"`
                    }
                  >
                    {task.completed && (
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    )}
                  </button>

                  {/* Body */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3
                        className={`text-[15.5px] font-semibold leading-snug ${
                          task.completed
                            ? "text-[var(--text-secondary)] line-through"
                            : "text-[var(--text-primary)]"
                        }`}
                      >
                        {task.title}
                      </h3>

                      {/* Desktop actions */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(task)}
                          className="ios-press flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-secondary)] hover:text-[var(--text-primary)]"
                          aria-label="Modifier la tâche"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(task.id)}
                          className="ios-press flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-tertiary)] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30]"
                          aria-label="Supprimer la tâche"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {task.notes && (
                      <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                        {task.notes}
                      </p>
                    )}

                    {/* Meta pills */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11.5px] font-semibold">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5"
                        style={{
                          backgroundColor: `${subject?.color ?? "#8E8E93"}18`,
                          color: subject?.color ?? "#8E8E93",
                        }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: subject?.color ?? "#8E8E93" }}
                        />
                        {subject?.shortName ?? "Matière"}
                      </span>

                      <span className={`rounded-full px-2.5 py-0.5 ${dueClass}`}>
                        {due.label}
                      </span>

                      {!task.completed && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 ${priorityMeta.badgeClass}`}
                        >
                          {priorityMeta.label}
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 text-[var(--text-tertiary)]">
                        <Clock className="h-3 w-3" />
                        <span>Est. {formatDurationShort(task.estimatedMinutes)}</span>
                      </span>
                    </div>

                    {/* Stopwatch bar */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                      <div className="flex min-w-[140px] flex-1 items-center gap-2.5">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.1]">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${progressPct}%`,
                              backgroundColor: isRunning
                                ? "#FF3B30"
                                : subject?.color ?? "#007AFF",
                            }}
                          />
                        </div>
                        <span
                          className={`text-[12.5px] font-bold tabular-nums ${
                            isRunning
                              ? "text-[#FF3B30] dark:text-[#FF6961]"
                              : liveSeconds > 0
                                ? "text-[var(--text-primary)]"
                                : "text-[var(--text-tertiary)]"
                          }`}
                        >
                          {formatStopwatch(liveSeconds)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {liveSeconds > 0 && !isRunning && (
                          <button
                            type="button"
                            onClick={() => onResetTaskTimer(task.id)}
                            className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                            title="Remettre le chrono à zéro"
                            aria-label="Remettre le chronomètre à zéro"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {!task.completed && (
                          <button
                            type="button"
                            onClick={() => onToggleTimer(task.id)}
                            className={`ios-press inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold ${
                              isRunning
                                ? "bg-[#FF3B30] text-white shadow-sm"
                                : "bg-[var(--accent-soft)] text-[var(--accent)]"
                            }`}
                          >
                            {isRunning ? (
                              <>
                                <Pause className="h-3 w-3 fill-current" />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <Play className="h-3 w-3 fill-current" />
                                <span>{liveSeconds > 0 ? "Reprendre" : "Démarrer"}</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Task Sheet Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/35 p-0 backdrop-blur-[3px] sm:items-center sm:p-4 animate-fade-in"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="animate-sheet-up max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-elevated)] sm:max-w-lg sm:rounded-[28px] sm:p-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-[20px] font-bold tracking-tight text-[var(--text-primary)]">
                {editingTask ? "Modifier la tâche" : "Nouvelle tâche"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  Intitulé
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex. Préparer la fiche de synthèse CLP"
                  className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                    Matière
                  </label>
                  <select
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value)}
                    className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                  >
                    {subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.code} — {sub.shortName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                    Date limite
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  Priorité
                </label>
                <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[var(--bg-surface-secondary)] p-1">
                  {(["low", "medium", "high"] as TaskPriority[]).map((p) => {
                    const active = priority === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p)}
                        className={`ios-press rounded-xl py-2 text-[13px] font-semibold transition-all ${
                          active
                            ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                            : "text-[var(--text-secondary)]"
                        }`}
                      >
                        {PRIORITY_META[p].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-[12.5px] font-semibold text-[var(--text-secondary)]">
                    Durée estimée (minutes)
                  </label>
                  <span className="text-[12px] font-bold text-[var(--accent)]">
                    {formatDurationShort(estimatedMinutes)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ESTIMATE_PRESETS.map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() => setEstimatedMinutes(min)}
                      className={`ios-press rounded-full px-3 py-1 text-[12px] font-semibold ${
                        estimatedMinutes === min
                          ? "bg-[var(--accent)] text-white"
                          : "bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {formatDurationShort(min)}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={5}
                    max={600}
                    step={5}
                    value={estimatedMinutes}
                    onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                    className="h-7 w-20 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-2.5 text-center text-[12px] font-semibold tabular-nums text-[var(--text-primary)] focus:outline-none"
                    aria-label="Durée estimée personnalisée"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  Notes (optionnel)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Consignes, références INRS, chapitres à revoir…"
                  className="w-full resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] p-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="ios-press rounded-2xl bg-[var(--bg-surface-secondary)] px-4 py-2.5 text-[14px] font-semibold text-[var(--text-secondary)]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="ios-press rounded-2xl bg-[var(--accent)] px-5 py-2.5 text-[14px] font-semibold text-white shadow-sm"
                >
                  {editingTask ? "Enregistrer" : "Créer la tâche"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {confirmDeleteId && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/35 p-4 backdrop-blur-[3px] animate-fade-in"
          onClick={() => setConfirmDeleteId(null)}
        >
          <div
            className="animate-sheet-up w-full max-w-xs rounded-[26px] bg-[var(--bg-surface)] p-5 text-center shadow-[var(--shadow-elevated)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FF3B30]/12 text-[#FF3B30]">
              <Trash2 className="h-5 w-5" />
            </div>
            <h3 className="text-[17px] font-bold text-[var(--text-primary)]">
              Supprimer cette tâche ?
            </h3>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
              Cette action supprimera aussi le temps chronométré associé.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="ios-press rounded-2xl bg-[var(--bg-surface-secondary)] py-2.5 text-[14px] font-semibold text-[var(--text-primary)]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteTask(confirmDeleteId);
                  setConfirmDeleteId(null);
                }}
                className="ios-press rounded-2xl bg-[#FF3B30] py-2.5 text-[14px] font-semibold text-white"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

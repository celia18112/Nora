"use client";

import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  CalendarClock,
  Check,
  Clock,
  Flame,
  MapPin,
  Minus,
  Pause,
  Play,
  Plus,
  Sparkles,
  User,
} from "lucide-react";
import type {
  ActiveTimer,
  CalendarEvent,
  Subject,
  TabId,
  Task,
  WorkloadSummary,
} from "@/lib/types";
import {
  addDays,
  formatCountdownFr,
  formatDurationShort,
  formatHoursDecimal,
  formatLongDateFr,
  formatStopwatch,
  getIsoWeekNumber,
  getRelativeDueLabel,
} from "@/lib/date";

interface HomeViewProps {
  now: Date;
  todayKey: string;
  subjects: Subject[];
  nextEventInfo: {
    event: CalendarEvent;
    state: "ongoing" | "upcoming";
    minutesDelta: number;
  } | null;
  urgentTasks: Task[];
  workload: WorkloadSummary;
  activeTimer: ActiveTimer | null;
  elapsedSeconds: number;
  onQuickAddTask: (payload: {
    title: string;
    subjectId: string;
    dueDate: string;
  }) => void;
  onToggleTask: (taskId: string) => void;
  onToggleTimer: (taskId: string) => void;
  onNavigateTab: (tab: TabId, options?: { calendarDate?: string; openTaskId?: string }) => void;
  onChangeCapacity: (hours: number) => void;
}

const QUICK_DUE_OPTIONS = [
  { key: 0, label: "Aujourd'hui" },
  { key: 1, label: "Demain" },
  { key: 3, label: "+3 j" },
] as const;

export function HomeView({
  now,
  todayKey,
  subjects,
  nextEventInfo,
  urgentTasks,
  workload,
  activeTimer,
  elapsedSeconds,
  onQuickAddTask,
  onToggleTask,
  onToggleTimer,
  onNavigateTab,
  onChangeCapacity,
}: HomeViewProps) {
  const [quickTitle, setQuickTitle] = useState("");
  const [quickSubjectId, setQuickSubjectId] = useState(
    subjects[0]?.id ?? "chimie"
  );
  const [quickDueOffset, setQuickDueOffset] = useState<number>(0);
  const [editingCapacity, setEditingCapacity] = useState(false);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const weekNumber = getIsoWeekNumber(now);
  const hour = now.getHours();
  const greeting =
    hour < 12 ? "Bonjour" : hour < 18 ? "Bon après-midi" : "Bonsoir";

  const handleSubmitQuick = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    onQuickAddTask({
      title: trimmed,
      subjectId: quickSubjectId,
      dueDate: addDays(todayKey, quickDueOffset),
    });
    setQuickTitle("");
  };

  // Semi-circular SVG arc calculations for weekly workload gauge
  const radius = 84;
  const circumference = Math.PI * radius;
  const clampedRatio = Math.max(0, Math.min(1, workload.ratio));
  const dashOffset = circumference * (1 - clampedRatio);

  const gaugeColor =
    workload.level === "red"
      ? "#FF3B30"
      : workload.level === "orange"
        ? "#FF9500"
        : "#34C759";

  const gaugeBgClass =
    workload.level === "red"
      ? "bg-[#FF3B30]/12 text-[#D92D20] dark:text-[#FF6961]"
      : workload.level === "orange"
        ? "bg-[#FF9500]/14 text-[#C26D00] dark:text-[#FFB340]"
        : "bg-[#34C759]/14 text-[#1E8E3E] dark:text-[#5BE37D]";

  return (
    <div className="space-y-5 pb-6">
      {/* Greeting Header */}
      <header className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div>
          <p className="text-[13px] font-semibold text-[var(--text-secondary)]">
            {formatLongDateFr(todayKey)}
          </p>
          <h1 className="mt-0.5 text-[30px] font-bold tracking-tight text-[var(--text-primary)] sm:text-[34px]">
            {greeting}
          </h1>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full bg-[var(--bg-surface)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-secondary)] shadow-[var(--shadow-card)] border border-[var(--border-subtle)]">
          <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
          <span>Semaine {weekNumber} · BUT HSE Lyon 2</span>
        </div>
      </header>

      {/* Quick Task Add Bar */}
      <form
        onSubmit={handleSubmitQuick}
        className="ios-card p-3 sm:p-3.5"
        aria-label="Ajout rapide d'une tâche"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Plus className="h-5 w-5" strokeWidth={2.4} />
          </div>
          <input
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Ajouter une tâche rapide (ex. Lire FDS acétone)…"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!quickTitle.trim()}
            className="ios-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-2xl bg-[var(--accent)] px-4 text-[14px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>Ajouter</span>
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-2.5 pl-0 sm:pl-12">
          <div className="relative flex items-center">
            <span
              className="pointer-events-none absolute left-2.5 h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor:
                  subjectMap.get(quickSubjectId)?.color ?? "#007AFF",
              }}
            />
            <select
              aria-label="Matière de la tâche rapide"
              value={quickSubjectId}
              onChange={(e) => setQuickSubjectId(e.target.value)}
              className="h-8 cursor-pointer appearance-none rounded-full bg-[var(--bg-surface-secondary)] pl-6 pr-6 text-[12px] font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.shortName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 rounded-full bg-[var(--bg-surface-secondary)] p-0.5">
            {QUICK_DUE_OPTIONS.map((opt) => {
              const active = quickDueOffset === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setQuickDueOffset(opt.key)}
                  className={`ios-press rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </form>

      {/* Main Grid: Next Class + Weekly Workload Gauge */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Next Class Card */}
        <section className="ios-card relative overflow-hidden p-5 sm:p-6 lg:col-span-7 flex flex-col justify-between">
          {nextEventInfo ? (
            <>
              <div
                className="pointer-events-none absolute inset-y-0 left-0 w-1.5"
                style={{ backgroundColor: nextEventInfo.event.color }}
              />
              <div
                className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full opacity-[0.09] blur-2xl"
                style={{ backgroundColor: nextEventInfo.event.color }}
              />

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface-secondary)] px-3 py-1 text-[12px] font-semibold text-[var(--text-secondary)]">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        nextEventInfo.state === "ongoing" ? "animate-pulse-dot" : ""
                      }`}
                      style={{
                        backgroundColor:
                          nextEventInfo.state === "ongoing"
                            ? "#34C759"
                            : nextEventInfo.event.color,
                      }}
                    />
                    <span>
                      {nextEventInfo.state === "ongoing"
                        ? `En cours · fin dans ${nextEventInfo.minutesDelta} min`
                        : `Prochain cours · ${formatCountdownFr(
                            nextEventInfo.minutesDelta
                          )}`}
                    </span>
                  </div>

                  <span
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide"
                    style={{
                      backgroundColor: `${nextEventInfo.event.color}1C`,
                      color: nextEventInfo.event.color,
                    }}
                  >
                    {nextEventInfo.event.type}
                  </span>
                </div>

                <h2 className="mt-4 text-[21px] font-bold leading-snug tracking-tight text-[var(--text-primary)] sm:text-[23px]">
                  {nextEventInfo.event.title}
                </h2>

                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2.5 text-[13.5px] font-medium text-[var(--text-secondary)]">
                  <div className="inline-flex items-center gap-2 text-[var(--text-primary)]">
                    <Clock
                      className="h-4 w-4 shrink-0"
                      style={{ color: nextEventInfo.event.color }}
                    />
                    <span className="tabular-nums font-semibold">
                      {nextEventInfo.event.startTime} –{" "}
                      {nextEventInfo.event.endTime}
                    </span>
                    {nextEventInfo.event.date !== todayKey && (
                      <span className="text-[var(--text-secondary)]">
                        · {getRelativeDueLabel(nextEventInfo.event.date, todayKey).label}
                      </span>
                    )}
                  </div>

                  {nextEventInfo.event.location && (
                    <div className="inline-flex items-center gap-2">
                      <MapPin className="h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
                      <span>{nextEventInfo.event.location}</span>
                    </div>
                  )}

                  {nextEventInfo.event.teacher && (
                    <div className="inline-flex items-center gap-2">
                      <User className="h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
                      <span>{nextEventInfo.event.teacher}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
                <span className="text-[12px] font-medium text-[var(--text-tertiary)]">
                  {nextEventInfo.event.subjectId
                    ? `${subjectMap.get(nextEventInfo.event.subjectId)?.code ?? ""} · ${
                        subjectMap.get(nextEventInfo.event.subjectId)?.name ?? ""
                      }`
                    : "Emploi du temps"}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onNavigateTab("calendrier", {
                      calendarDate: nextEventInfo.event.date,
                    })
                  }
                  className="ios-press inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface-secondary)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--accent)]"
                >
                  <span>Voir la journée</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center py-6 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <CalendarClock className="h-6 w-6" />
              </div>
              <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
                Aucun cours à venir
              </h2>
              <p className="mt-1 max-w-xs text-[13px] text-[var(--text-secondary)]">
                Importe ton fichier .ics ADE Lyon 2 dans l&apos;onglet Calendrier pour afficher tes prochains cours.
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab("calendrier")}
                className="ios-press mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-[13px] font-semibold text-white"
              >
                <span>Ouvrir le calendrier</span>
              </button>
            </div>
          )}
        </section>

        {/* Weekly Workload Gauge Card */}
        <section className="ios-card p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-bold text-[var(--text-primary)]">
                Charge de la semaine
              </h2>
              <p className="text-[12px] text-[var(--text-secondary)]">
                Objectif max : {formatHoursDecimal(workload.capacityHours)} h de travail perso
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingCapacity((v) => !v)}
              className="ios-press rounded-full bg-[var(--bg-surface-secondary)] px-3 py-1 text-[11.5px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {editingCapacity ? "OK" : "Ajuster"}
            </button>
          </div>

          {editingCapacity && (
            <div className="mt-3 flex items-center justify-between rounded-2xl bg-[var(--bg-surface-secondary)] px-3.5 py-2 animate-fade-in">
              <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                Capacité hebdo
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onChangeCapacity(Math.max(4, workload.capacityHours - 2))
                  }
                  className="ios-press flex h-7 w-7 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                  aria-label="Réduire la capacité"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-12 text-center text-[13px] font-bold tabular-nums text-[var(--text-primary)]">
                  {workload.capacityHours} h
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeCapacity(Math.min(40, workload.capacityHours + 2))
                  }
                  className="ios-press flex h-7 w-7 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                  aria-label="Augmenter la capacité"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Semi-circle SVG Gauge */}
          <div className="relative mx-auto mt-3 flex w-full max-w-[230px] flex-col items-center">
            <svg viewBox="0 0 210 120" className="w-full overflow-visible">
              {/* Background track */}
              <path
                d="M 21 105 A 84 84 0 0 1 189 105"
                fill="none"
                stroke="currentColor"
                className="text-black/[0.07] dark:text-white/[0.11]"
                strokeWidth="16"
                strokeLinecap="round"
              />
              {/* Active progress arc */}
              <path
                d="M 21 105 A 84 84 0 0 1 189 105"
                fill="none"
                stroke={gaugeColor}
                strokeWidth="16"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={{
                  transition: "stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1), stroke 0.3s ease",
                }}
              />
            </svg>

            <div className="pointer-events-none absolute bottom-1.5 flex flex-col items-center text-center">
              <span className="text-[32px] font-bold leading-none tracking-tight tabular-nums text-[var(--text-primary)]">
                {workload.percent}%
              </span>
              <span className="mt-1 text-[12px] font-semibold tabular-nums text-[var(--text-secondary)]">
                {formatHoursDecimal(workload.plannedMinutes / 60)} h /{" "}
                {formatHoursDecimal(workload.capacityHours)} h
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-col items-center gap-2 text-center">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold ${gaugeBgClass}`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: gaugeColor }}
              />
              {workload.label}
            </span>
            <p className="text-[12.5px] leading-snug text-[var(--text-secondary)]">
              {workload.advice}
            </p>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3.5 text-center">
            <div className="rounded-2xl bg-[var(--bg-surface-secondary)] px-3 py-2">
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                Tâches semaine
              </p>
              <p className="text-[15px] font-bold tabular-nums text-[var(--text-primary)]">
                {workload.pendingCountThisWeek} à faire
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--bg-surface-secondary)] px-3 py-2">
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                Cours semaine
              </p>
              <p className="text-[15px] font-bold tabular-nums text-[var(--text-primary)]">
                {formatDurationShort(workload.classMinutesThisWeek)}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* 3 Urgent Tasks Section */}
      <section className="ios-card p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FF3B30]/12 text-[#FF3B30] dark:text-[#FF453A]">
              <Flame className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-[17px] font-bold text-[var(--text-primary)]">
                3 tâches urgentes
              </h2>
              <p className="text-[12px] text-[var(--text-secondary)]">
                Classées selon la date limite et la priorité
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("taches")}
            className="ios-press inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface-secondary)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--accent)]"
          >
            <span>Tout voir</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {urgentTasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl bg-[var(--bg-surface-secondary)] px-4 py-8 text-center">
            <Sparkles className="mb-2 h-6 w-6 text-[#34C759]" />
            <p className="text-[14px] font-semibold text-[var(--text-primary)]">
              Tout est à jour !
            </p>
            <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
              Aucune tâche urgente en attente. Profite de ta pause !
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] rounded-2xl bg-[var(--bg-surface-secondary)]/70 overflow-hidden">
            {urgentTasks.map((task) => {
              const subject = subjectMap.get(task.subjectId);
              const due = getRelativeDueLabel(task.dueDate, todayKey);
              const isTimerRunning = activeTimer?.taskId === task.id;
              const liveSeconds = isTimerRunning
                ? elapsedSeconds
                : task.timeSpentSeconds;

              const dueClass =
                due.tone === "overdue"
                  ? "bg-[#FF3B30]/14 text-[#D92D20] dark:text-[#FF6961]"
                  : due.tone === "today"
                    ? "bg-[#FF9500]/16 text-[#C26D00] dark:text-[#FFB340]"
                    : due.tone === "soon"
                      ? "bg-[#007AFF]/12 text-[#0066D6] dark:text-[#64D2FF]"
                      : "bg-black/[0.05] text-[var(--text-secondary)] dark:bg-white/[0.08]";

              return (
                <div
                  key={task.id}
                  className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--bg-surface)]/70"
                >
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className="ios-press flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent)]"
                    aria-label={`Marquer "${task.title}" comme terminée`}
                  >
                    {task.completed && <Check className="h-3.5 w-3.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onNavigateTab("taches", { openTaskId: task.id })
                    }
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-[14.5px] font-semibold text-[var(--text-primary)]">
                      {task.title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: subject?.color ?? "#8E8E93" }}
                        />
                        {subject?.shortName ?? "Matière"}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${dueClass}`}
                      >
                        {due.label}
                      </span>
                      {liveSeconds > 0 && (
                        <span className="tabular-nums font-semibold text-[var(--text-tertiary)]">
                          {formatStopwatch(liveSeconds)}
                        </span>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleTimer(task.id)}
                    className={`ios-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold ${
                      isTimerRunning
                        ? "bg-[#FF3B30] text-white shadow-sm"
                        : "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--accent)]/40"
                    }`}
                    aria-label={
                      isTimerRunning
                        ? `Mettre en pause le chronomètre pour ${task.title}`
                        : `Démarrer le chronomètre pour ${task.title}`
                    }
                  >
                    {isTimerRunning ? (
                      <>
                        <Pause className="h-3.5 w-3.5 fill-current" />
                        <span className="tabular-nums hidden sm:inline">
                          {formatStopwatch(elapsedSeconds)}
                        </span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current text-[var(--accent)]" />
                        <span className="hidden sm:inline">Chrono</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

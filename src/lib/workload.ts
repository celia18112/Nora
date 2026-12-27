import type { CalendarEvent, Task, WorkloadLevel, WorkloadSummary } from "./types";
import { diffDays, getWeekDateKeys, timeToMinutes } from "./date";

const PRIORITY_WEIGHT = {
  high: 3,
  medium: 2,
  low: 1,
} as const;

export function getUrgentTasks(
  tasks: Task[],
  todayKey: string,
  limit = 3
): Task[] {
  return [...tasks]
    .filter((t) => !t.completed)
    .sort((a, b) => {
      const da = diffDays(todayKey, a.dueDate);
      const db = diffDays(todayKey, b.dueDate);

      // Overdue items always bubble to the very top
      const aOverdue = da < 0;
      const bOverdue = db < 0;
      if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;

      // Within urgent horizon (overdue/today/tomorrow), prioritize high priority then earliest due date
      if (da <= 2 && db <= 2) {
        if (PRIORITY_WEIGHT[b.priority] !== PRIORITY_WEIGHT[a.priority]) {
          return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
        }
        return da - db;
      }

      if (da !== db) return da - db;
      return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
    })
    .slice(0, limit);
}

export function computeWeeklyWorkload(
  tasks: Task[],
  events: CalendarEvent[],
  todayKey: string,
  capacityHours = 16
): WorkloadSummary {
  const weekSet = new Set(getWeekDateKeys(todayKey));
  let plannedMinutes = 0;
  let completedMinutesThisWeek = 0;
  let pendingCountThisWeek = 0;

  for (const task of tasks) {
    const isDueThisWeekOrOverdue =
      weekSet.has(task.dueDate) || (!task.completed && diffDays(todayKey, task.dueDate) < 0);
    if (!isDueThisWeekOrOverdue) continue;

    if (task.completed) {
      completedMinutesThisWeek += task.estimatedMinutes;
    } else {
      pendingCountThisWeek++;
      // Remaining effort subtracts logged stopwatch minutes
      const spentMinutes = Math.floor(task.timeSpentSeconds / 60);
      const remaining = Math.max(15, task.estimatedMinutes - spentMinutes);
      plannedMinutes += remaining;
    }
  }

  let classMinutesThisWeek = 0;
  for (const ev of events) {
    if (!weekSet.has(ev.date)) continue;
    const dur = Math.max(0, timeToMinutes(ev.endTime) - timeToMinutes(ev.startTime));
    classMinutesThisWeek += dur;
  }

  const safeCapacityMinutes = Math.max(60, capacityHours * 60);
  const ratio = plannedMinutes / safeCapacityMinutes;
  const percent = Math.round(ratio * 100);

  let level: WorkloadLevel = "green";
  let label = "Charge légère";
  let advice = "Semaine fluide : bon rythme pour prendre de l'avance.";

  if (percent >= 80) {
    level = "red";
    label = "Charge élevée";
    advice = "Pense à prioriser les 3 tâches urgentes et à bloquer des créneaux calmes.";
  } else if (percent >= 50) {
    level = "orange";
    label = "Charge modérée";
    advice = "Rythme soutenu : avance régulièrement avec le chronomètre.";
  }

  return {
    plannedMinutes,
    completedMinutesThisWeek,
    classMinutesThisWeek,
    capacityHours,
    ratio,
    percent,
    level,
    label,
    advice,
    pendingCountThisWeek,
  };
}

export function getNextEvent(
  events: CalendarEvent[],
  now: Date
): { event: CalendarEvent; state: "ongoing" | "upcoming"; minutesDelta: number } | null {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;

  const sorted = [...events].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
  });

  for (const ev of sorted) {
    if (ev.date < todayKey) continue;
    if (ev.date === todayKey) {
      const start = timeToMinutes(ev.startTime);
      const end = timeToMinutes(ev.endTime);
      if (nowMinutes >= start && nowMinutes < end) {
        return { event: ev, state: "ongoing", minutesDelta: end - nowMinutes };
      }
      if (start > nowMinutes) {
        return { event: ev, state: "upcoming", minutesDelta: start - nowMinutes };
      }
      continue;
    }
    const dayGap = diffDays(todayKey, ev.date);
    const delta = dayGap * 1440 + (timeToMinutes(ev.startTime) - nowMinutes);
    return { event: ev, state: "upcoming", minutesDelta: delta };
  }

  return null;
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(
    date.getDate()
  )}`;
}

export function parseLocalDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDays(dateKey: string, delta: number): string {
  const d = parseLocalDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return toLocalDateKey(d);
}

export function getStartOfWeekKey(dateKey: string): string {
  const d = parseLocalDateKey(dateKey);
  const day = d.getDay(); // 0 = Sun, 1 = Mon...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toLocalDateKey(d);
}

export function getWeekDateKeys(dateKey: string): string[] {
  const start = getStartOfWeekKey(dateKey);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function getIsoWeekNumber(date: Date): number {
  const d = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  );
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function diffDays(fromKey: string, toKey: string): number {
  const a = parseLocalDateKey(fromKey);
  const b = parseLocalDateKey(toKey);
  a.setHours(0, 0, 0, 0);
  b.setHours(0, 0, 0, 0);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}

export function formatStopwatch(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  }
  return `${pad2(m)}:${pad2(s)}`;
}

export function formatDurationShort(totalMinutes: number): string {
  const rounded = Math.round(totalMinutes);
  if (rounded <= 0) return "0 min";
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h}h${pad2(m)}`;
}

export function formatHoursDecimal(hours: number): string {
  return hours.toFixed(1).replace(".", ",").replace(",0", "");
}

export function capitalize(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function formatLongDateFr(dateKey: string): string {
  const d = parseLocalDateKey(dateKey);
  return capitalize(
    new Intl.DateTimeFormat("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(d)
  );
}

export function formatDayMonthFr(dateKey: string): string {
  const d = parseLocalDateKey(dateKey);
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
  }).format(d);
}

export function formatShortWeekdayFr(dateKey: string): string {
  const d = parseLocalDateKey(dateKey);
  return capitalize(
    new Intl.DateTimeFormat("fr-FR", { weekday: "short" })
      .format(d)
      .replace(".", "")
      .slice(0, 3)
  );
}

export function getRelativeDueLabel(
  dueDateKey: string,
  todayKey: string
): { label: string; tone: "overdue" | "today" | "soon" | "normal" } {
  const delta = diffDays(todayKey, dueDateKey);
  if (delta < 0) {
    const abs = Math.abs(delta);
    return {
      label: abs === 1 ? "En retard · 1 j" : `En retard · ${abs} j`,
      tone: "overdue",
    };
  }
  if (delta === 0) return { label: "Aujourd'hui", tone: "today" };
  if (delta === 1) return { label: "Demain", tone: "soon" };
  if (delta <= 3) return { label: `Dans ${delta} j`, tone: "soon" };
  return { label: formatDayMonthFr(dueDateKey), tone: "normal" };
}

export function formatCountdownFr(minutesDelta: number): string {
  if (minutesDelta <= 0) return "Maintenant";
  if (minutesDelta < 60) return `Dans ${Math.round(minutesDelta)} min`;
  const h = Math.floor(minutesDelta / 60);
  const m = Math.round(minutesDelta % 60);
  if (h >= 24) {
    const days = Math.floor(h / 24);
    return days === 1 ? "Demain" : `Dans ${days} j`;
  }
  return m === 0 ? `Dans ${h} h` : `Dans ${h}h${pad2(m)}`;
}

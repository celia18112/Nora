"use client";

import { useMemo, useRef, useState, type DragEvent } from "react";
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileUp,
  MapPin,
  Plus,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import type { CalendarEvent, ImportSummary, Subject } from "@/lib/types";
import {
  addDays,
  formatDurationShort,
  formatLongDateFr,
  formatShortWeekdayFr,
  getWeekDateKeys,
  timeToMinutes,
} from "@/lib/date";
import { generateSampleIcsContent, parseIcsContent } from "@/lib/ics";

interface CalendarViewProps {
  now: Date;
  todayKey: string;
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
  subjects: Subject[];
  events: CalendarEvent[];
  lastIcsImport: ImportSummary | null;
  onImportEvents: (
    events: CalendarEvent[],
    meta: { fileName: string; skipped: number }
  ) => Promise<ImportSummary>;
  onDeleteEvent: (id: string) => void;
  onClearImportedEvents: () => void;
  onCreateTaskFromEvent: (event: CalendarEvent) => void;
}

interface PositionedEvent {
  event: CalendarEvent;
  startMin: number;
  endMin: number;
  col: number;
  totalCols: number;
}

function layoutDayEvents(dayEvents: CalendarEvent[]): PositionedEvent[] {
  const sorted = [...dayEvents]
    .map((event) => {
      const startMin = timeToMinutes(event.startTime);
      const endMin = Math.max(startMin + 25, timeToMinutes(event.endTime));
      return { event, startMin, endMin };
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const positioned: PositionedEvent[] = [];
  let cluster: Array<{ event: CalendarEvent; startMin: number; endMin: number; col: number }> = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const totalCols = Math.max(...cluster.map((c) => c.col)) + 1;
    for (const item of cluster) {
      positioned.push({ ...item, totalCols });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const item of sorted) {
    if (cluster.length > 0 && item.startMin >= clusterEnd) {
      flushCluster();
    }
    // Find first available column
    const usedCols = new Set(
      cluster.filter((c) => c.endMin > item.startMin).map((c) => c.col)
    );
    let col = 0;
    while (usedCols.has(col)) col++;
    cluster.push({ ...item, col });
    clusterEnd = Math.max(clusterEnd, item.endMin);
  }
  flushCluster();
  return positioned;
}

const HOUR_HEIGHT = 68; // px per hour

export function CalendarView({
  now,
  todayKey,
  selectedDate,
  onSelectDate,
  subjects,
  events,
  lastIcsImport,
  onImportEvents,
  onDeleteEvent,
  onClearImportedEvents,
  onCreateTaskFromEvent,
}: CalendarViewProps) {
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [recentSummary, setRecentSummary] = useState<ImportSummary | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const weekKeys = useMemo(() => getWeekDateKeys(selectedDate), [selectedDate]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of events) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [events]);

  const dayEvents = useMemo(
    () => eventsByDate.get(selectedDate) ?? [],
    [eventsByDate, selectedDate]
  );

  const positionedEvents = useMemo(() => layoutDayEvents(dayEvents), [dayEvents]);

  const importedCount = useMemo(
    () => events.filter((e) => e.source === "ics").length,
    [events]
  );

  // Dynamic timeline bounds so early/late imported events stay visible
  const { startHour, endHour } = useMemo(() => {
    let minH = 7;
    let maxH = 21;
    for (const ev of dayEvents) {
      minH = Math.min(minH, Math.floor(timeToMinutes(ev.startTime) / 60));
      maxH = Math.max(maxH, Math.ceil(timeToMinutes(ev.endTime) / 60) + 1);
    }
    return { startHour: Math.max(0, minH), endHour: Math.min(24, maxH) };
  }, [dayEvents]);

  const hours = useMemo(
    () => Array.from({ length: endHour - startHour }, (_, i) => startHour + i),
    [startHour, endHour]
  );

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const showNowLine =
    selectedDate === todayKey &&
    currentMinutes >= startHour * 60 &&
    currentMinutes <= endHour * 60;
  const nowOffsetPx = ((currentMinutes - startHour * 60) / 60) * HOUR_HEIGHT;

  const processIcsFile = async (file: File) => {
    setImportError(null);
    setRecentSummary(null);
    setImporting(true);
    try {
      const text = await file.text();
      if (!text.includes("BEGIN:VCALENDAR") && !text.includes("BEGIN:VEVENT")) {
        setImportError(
          "Ce fichier ne semble pas être un calendrier .ics valide (format iCalendar / ADE)."
        );
        return;
      }
      const parsed = parseIcsContent(text, subjects);
      if (parsed.events.length === 0) {
        setImportError(
          "Aucun cours (VEVENT) n'a été trouvé dans ce fichier .ics."
        );
        return;
      }
      const summary = await onImportEvents(parsed.events, {
        fileName: file.name,
        skipped: parsed.skipped,
      });
      setRecentSummary(summary);
    } catch {
      setImportError("Impossible de lire ce fichier. Vérifie qu'il s'agit bien d'un .ics.");
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processIcsFile(file);
    }
  };

  const handleDownloadSampleIcs = () => {
    const content = generateSampleIcsContent(now);
    const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "edt-but-hse-lyon2-exemple.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const totalDayMinutes = dayEvents.reduce(
    (sum, ev) =>
      sum + Math.max(0, timeToMinutes(ev.endTime) - timeToMinutes(ev.startTime)),
    0
  );

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="text-[30px] font-bold tracking-tight text-[var(--text-primary)] sm:text-[34px]">
            Calendrier
          </h1>
          <p className="mt-0.5 text-[13.5px] font-medium text-[var(--text-secondary)]">
            {formatLongDateFr(selectedDate)}
            {dayEvents.length > 0 && (
              <>
                {" "}
                · {dayEvents.length} cours ({formatDurationShort(totalDayMinutes)})
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setImportError(null);
            setRecentSummary(null);
            setImportModalOpen(true);
          }}
          className="ios-press inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2.5 text-[14px] font-semibold text-white shadow-sm"
        >
          <Upload className="h-4 w-4" strokeWidth={2.4} />
          <span>Importer .ics</span>
        </button>
      </header>

      {/* Week Strip Card */}
      <section className="ios-card p-3 sm:p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectDate(addDays(selectedDate, -1))}
              className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-primary)]"
              aria-label="Jour précédent"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onSelectDate(todayKey)}
              className={`ios-press h-8 rounded-full px-3 text-[12.5px] font-semibold ${
                selectedDate === todayKey
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "bg-[var(--bg-surface-secondary)] text-[var(--text-primary)]"
              }`}
            >
              Aujourd&apos;hui
            </button>
            <button
              type="button"
              onClick={() => onSelectDate(addDays(selectedDate, 1))}
              className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-primary)]"
              aria-label="Jour suivant"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {importedCount > 0 && (
              <span className="hidden rounded-full bg-[#34C759]/12 px-2.5 py-1 text-[11px] font-semibold text-[#1E8E3E] dark:text-[#5BE37D] sm:inline-flex">
                {importedCount} cours .ics
              </span>
            )}
            <button
              type="button"
              onClick={() => onSelectDate(addDays(selectedDate, -7))}
              className="ios-press hidden rounded-full bg-[var(--bg-surface-secondary)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--text-secondary)] sm:inline-flex"
            >
              Sem. -1
            </button>
            <button
              type="button"
              onClick={() => onSelectDate(addDays(selectedDate, 7))}
              className="ios-press hidden rounded-full bg-[var(--bg-surface-secondary)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--text-secondary)] sm:inline-flex"
            >
              Sem. +1
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {weekKeys.map((dk) => {
            const isSelected = dk === selectedDate;
            const isToday = dk === todayKey;
            const dayNum = Number(dk.split("-")[2]);
            const dots = (eventsByDate.get(dk) ?? []).slice(0, 3);

            return (
              <button
                key={dk}
                type="button"
                onClick={() => onSelectDate(dk)}
                className={`ios-press flex flex-col items-center gap-1 rounded-2xl py-2 transition-colors ${
                  isSelected
                    ? "bg-[var(--accent)] text-white shadow-sm"
                    : isToday
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "hover:bg-[var(--bg-surface-secondary)] text-[var(--text-primary)]"
                }`}
              >
                <span
                  className={`text-[10.5px] font-semibold uppercase ${
                    isSelected
                      ? "text-white/85"
                      : isToday
                        ? "text-[var(--accent)]"
                        : "text-[var(--text-tertiary)]"
                  }`}
                >
                  {formatShortWeekdayFr(dk)}
                </span>
                <span className="text-[16px] font-bold tabular-nums leading-none">
                  {dayNum}
                </span>
                <div className="flex h-1.5 items-center gap-0.5">
                  {dots.map((ev) => (
                    <span
                      key={ev.id}
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: isSelected ? "#FFFFFF" : ev.color,
                      }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Hour-by-hour Colored Day View */}
      <section className="ios-card overflow-hidden p-3 sm:p-5">
        {dayEvents.length === 0 && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--bg-surface-secondary)] px-4 py-3 text-[13px] text-[var(--text-secondary)]">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-[var(--text-tertiary)]" />
              <span>Journée libre — aucun cours prévu ce jour.</span>
            </div>
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="text-[12.5px] font-semibold text-[var(--accent)] hover:underline"
            >
              Importer un .ics
            </button>
          </div>
        )}

        <div className="relative overflow-x-auto">
          <div
            className="relative min-w-[290px]"
            style={{ height: `${hours.length * HOUR_HEIGHT}px` }}
          >
            {/* Hour grid lines */}
            {hours.map((h, idx) => (
              <div
                key={h}
                className="pointer-events-none absolute inset-x-0 flex items-start"
                style={{ top: `${idx * HOUR_HEIGHT}px`, height: `${HOUR_HEIGHT}px` }}
              >
                <span className="w-12 shrink-0 -translate-y-2 pr-2 text-right text-[11.5px] font-semibold tabular-nums text-[var(--text-tertiary)] sm:w-14">
                  {String(h).padStart(2, "0")}:00
                </span>
                <div className="relative h-full flex-1 border-t border-[var(--border-subtle)]">
                  <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[var(--border-subtle)] opacity-60" />
                </div>
              </div>
            ))}

            {/* Closing bottom border */}
            <div
              className="pointer-events-none absolute right-0 border-t border-[var(--border-subtle)] left-12 sm:left-14"
              style={{ top: `${hours.length * HOUR_HEIGHT}px` }}
            />

            {/* Events Layer */}
            <div className="absolute inset-y-0 right-0 left-12 sm:left-14">
              {positionedEvents.map(({ event, startMin, endMin, col, totalCols }) => {
                const topPx =
                  ((startMin - startHour * 60) / 60) * HOUR_HEIGHT + 2;
                const heightPx = Math.max(
                  34,
                  ((endMin - startMin) / 60) * HOUR_HEIGHT - 4
                );
                const widthPct = 100 / totalCols;
                const leftPct = col * widthPct;
                const isCompact = heightPx < 58;

                return (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => setSelectedEvent(event)}
                    className="ios-press group absolute overflow-hidden rounded-2xl text-left shadow-sm border transition-all hover:z-20 hover:shadow-md"
                    style={{
                      top: `${topPx}px`,
                      height: `${heightPx}px`,
                      left: `calc(${leftPct}% + 2px)`,
                      width: `calc(${widthPct}% - 4px)`,
                      backgroundColor: `${event.color}1C`,
                      borderColor: `${event.color}42`,
                    }}
                  >
                    {/* Left colored stripe */}
                    <span
                      className="absolute inset-y-0 left-0 w-[4.5px]"
                      style={{ backgroundColor: event.color }}
                    />
                    <div
                      className={`flex h-full flex-col justify-between pl-3 pr-2.5 ${
                        isCompact ? "py-1.5" : "py-2"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-[11px] font-bold tabular-nums"
                            style={{ color: event.color }}
                          >
                            {event.startTime} – {event.endTime}
                          </span>
                          <span
                            className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none"
                            style={{
                              backgroundColor: `${event.color}24`,
                              color: event.color,
                            }}
                          >
                            {event.type}
                          </span>
                        </div>
                        <p
                          className={`font-bold leading-snug text-[var(--text-primary)] ${
                            isCompact
                              ? "truncate text-[12.5px]"
                              : "mt-0.5 line-clamp-2 text-[13.5px]"
                          }`}
                        >
                          {event.title}
                        </p>
                      </div>

                      {!isCompact && (event.location || event.teacher) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                          {event.location && (
                            <span className="inline-flex min-w-0 items-center gap-1 truncate">
                              <MapPin className="h-3 w-3 shrink-0 opacity-70" />
                              <span className="truncate">{event.location}</span>
                            </span>
                          )}
                          {heightPx >= 95 && event.teacher && (
                            <span className="inline-flex min-w-0 items-center gap-1 truncate">
                              <User className="h-3 w-3 shrink-0 opacity-70" />
                              <span className="truncate">{event.teacher}</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}

              {/* Current time red indicator line (iOS Calendar style) */}
              {showNowLine && (
                <div
                  className="pointer-events-none absolute inset-x-0 z-30 flex items-center"
                  style={{ top: `${nowOffsetPx}px` }}
                >
                  <span className="-ml-1.5 h-3 w-3 rounded-full bg-[#FF3B30] shadow-sm" />
                  <div className="h-[2px] flex-1 bg-[#FF3B30]" />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Event Detail Modal */}
      {selectedEvent && (
        <div
          className="fixed inset-0 z-[75] flex items-end justify-center bg-black/35 p-0 backdrop-blur-[3px] sm:items-center sm:p-4 animate-fade-in"
          onClick={() => setSelectedEvent(null)}
        >
          <div
            className="animate-sheet-up w-full rounded-t-[28px] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-elevated)] sm:max-w-md sm:rounded-[28px] sm:p-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  style={{
                    backgroundColor: `${selectedEvent.color}1E`,
                    color: selectedEvent.color,
                  }}
                >
                  {selectedEvent.type}
                </span>
                <span className="rounded-full bg-[var(--bg-surface-secondary)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                  {selectedEvent.source === "ics" ? "Importé .ics" : "Exemple HSE"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h2 className="mt-3 text-[20px] font-bold leading-snug text-[var(--text-primary)]">
              {selectedEvent.title}
            </h2>

            {selectedEvent.subjectId && subjectMap.has(selectedEvent.subjectId) && (
              <p className="mt-1 text-[13px] font-medium text-[var(--text-secondary)]">
                {subjectMap.get(selectedEvent.subjectId)?.code} ·{" "}
                {subjectMap.get(selectedEvent.subjectId)?.name}
              </p>
            )}

            <div className="mt-4 space-y-2.5 rounded-2xl bg-[var(--bg-surface-secondary)] p-4 text-[13.5px]">
              <div className="flex items-center gap-2.5 font-semibold text-[var(--text-primary)]">
                <Clock
                  className="h-4 w-4 shrink-0"
                  style={{ color: selectedEvent.color }}
                />
                <span className="tabular-nums">
                  {formatLongDateFr(selectedEvent.date)} · {selectedEvent.startTime} –{" "}
                  {selectedEvent.endTime}
                </span>
              </div>

              {selectedEvent.location && (
                <div className="flex items-center gap-2.5 text-[var(--text-secondary)]">
                  <MapPin className="h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
                  <span>{selectedEvent.location}</span>
                </div>
              )}

              {selectedEvent.teacher && (
                <div className="flex items-center gap-2.5 text-[var(--text-secondary)]">
                  <User className="h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
                  <span>{selectedEvent.teacher}</span>
                </div>
              )}

              {selectedEvent.description && (
                <p className="whitespace-pre-line border-t border-[var(--border-subtle)] pt-2.5 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                  {selectedEvent.description}
                </p>
              )}
            </div>

            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onCreateTaskFromEvent(selectedEvent);
                  setSelectedEvent(null);
                }}
                className="ios-press inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-2.5 text-[13.5px] font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>Créer une tâche liée</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteEvent(selectedEvent.id);
                  setSelectedEvent(null);
                }}
                className="ios-press flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FF3B30]/12 text-[#FF3B30]"
                aria-label="Supprimer cet événement"
                title="Supprimer ce cours"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* .ics Import Modal */}
      {importModalOpen && (
        <div
          className="fixed inset-0 z-[75] flex items-end justify-center bg-black/35 p-0 backdrop-blur-[3px] sm:items-center sm:p-4 animate-fade-in"
          onClick={() => setImportModalOpen(false)}
        >
          <div
            className="animate-sheet-up max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-elevated)] sm:max-w-lg sm:rounded-[28px] sm:p-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-[20px] font-bold tracking-tight text-[var(--text-primary)]">
                  Importer un emploi du temps (.ics)
                </h2>
                <p className="text-[12.5px] text-[var(--text-secondary)]">
                  Compatible ADE Campus Université Lyon 2, Hyperplanning & Google Calendar
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="ios-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Drop zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center rounded-3xl border-2 border-dashed p-7 text-center transition-colors ${
                dragActive
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : "border-[var(--border-strong)] bg-[var(--bg-surface-secondary)]/70"
              }`}
            >
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <FileUp className="h-6 w-6" />
              </div>
              <p className="text-[14.5px] font-semibold text-[var(--text-primary)]">
                Dépose ton fichier .ics ici
              </p>
              <p className="mt-1 max-w-xs text-[12.5px] text-[var(--text-secondary)]">
                Les cours sont ajoutés hors-ligne dans IndexedDB et automatiquement colorés par matière HSE.
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".ics,text/calendar"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void processIcsFile(file);
                }}
              />
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="ios-press mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 text-[13.5px] font-semibold text-white shadow-sm disabled:opacity-60"
              >
                <Upload className="h-4 w-4" />
                <span>
                  {importing ? "Import en cours…" : "Choisir un fichier .ics"}
                </span>
              </button>
            </div>

            {importError && (
              <div className="mt-3 rounded-2xl bg-[#FF3B30]/12 px-4 py-3 text-[13px] font-medium text-[#D92D20] dark:text-[#FF6961]">
                {importError}
              </div>
            )}

            {recentSummary && (
              <div className="mt-3 rounded-2xl bg-[#34C759]/14 px-4 py-3 text-[13px] text-[#1E8E3E] dark:text-[#5BE37D]">
                <div className="flex items-center gap-2 font-bold">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Import réussi ({recentSummary.fileName})</span>
                </div>
                <p className="mt-1 text-[12.5px]">
                  {recentSummary.added} ajouté{recentSummary.added > 1 ? "s" : ""} ·{" "}
                  {recentSummary.updated} mis à jour
                  {recentSummary.skipped > 0
                    ? ` · ${recentSummary.skipped} ignoré(s)`
                    : ""}
                </p>
                {recentSummary.firstDate && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDate(recentSummary.firstDate!);
                      setImportModalOpen(false);
                    }}
                    className="ios-press mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#34C759] px-3 py-1 text-[12px] font-semibold text-white"
                  >
                    Voir le {formatLongDateFr(recentSummary.firstDate)}
                  </button>
                )}
              </div>
            )}

            {/* Utility row */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4">
              <button
                type="button"
                onClick={handleDownloadSampleIcs}
                className="ios-press inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface-secondary)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--text-primary)]"
              >
                <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>Télécharger un .ics d&apos;exemple</span>
              </button>

              {importedCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClearImportedEvents();
                    setRecentSummary(null);
                  }}
                  className="ios-press inline-flex items-center gap-1.5 rounded-full bg-[#FF3B30]/10 px-3.5 py-2 text-[12.5px] font-semibold text-[#D92D20] dark:text-[#FF6961]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Effacer les imports ({importedCount})</span>
                </button>
              )}
            </div>

            {lastIcsImport && !recentSummary && (
              <p className="mt-3 text-[11.5px] text-[var(--text-tertiary)]">
                Dernier import : {lastIcsImport.fileName} ({lastIcsImport.added} ajoutés,{" "}
                {lastIcsImport.updated} mis à jour)
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

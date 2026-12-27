import type { CalendarEvent, EventType, Subject } from "./types";
import { addDays, pad2, toLocalDateKey } from "./date";

const PALETTE = [
  "#007AFF",
  "#30B0C7",
  "#34C759",
  "#FF9500",
  "#AF52DE",
  "#5856D6",
  "#FF3B30",
  "#FF2D55",
  "#00C7BE",
];

function unfoldIcsLines(raw: string): string[] {
  const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rawLines = normalized.split("\n");
  const lines: string[] = [];
  for (const line of rawLines) {
    if ((line.startsWith(" ") || line.startsWith("\t")) && lines.length > 0) {
      lines[lines.length - 1] += line.slice(1);
    } else {
      lines.push(line);
    }
  }
  return lines;
}

function unescapeIcsText(value: string): string {
  return value
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

function parseIcsDateTime(
  rawValue: string,
  params: string
): { date: string; time: string; isAllDay: boolean } | null {
  const val = rawValue.trim();

  // All-day event: YYYYMMDD
  if (params.includes("VALUE=DATE") || /^\d{8}$/.test(val)) {
    const m = val.match(/^(\d{4})(\d{2})(\d{2})/);
    if (!m) return null;
    return {
      date: `${m[1]}-${m[2]}-${m[3]}`,
      time: "08:00",
      isAllDay: true,
    };
  }

  // Date-time: YYYYMMDDTHHMMSS(Z)?
  const m = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i);
  if (!m) return null;

  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const isUtc = Boolean(m[7]);

  if (isUtc) {
    const utcDate = new Date(Date.UTC(year, month, day, hour, minute, 0));
    return {
      date: toLocalDateKey(utcDate),
      time: `${pad2(utcDate.getHours())}:${pad2(utcDate.getMinutes())}`,
      isAllDay: false,
    };
  }

  return {
    date: `${pad2(year)}-${pad2(month + 1)}-${pad2(day)}`,
    time: `${pad2(hour)}:${pad2(minute)}`,
    isAllDay: false,
  };
}

function detectEventType(title: string, description: string): EventType {
  const hay = `${title} ${description}`.toLowerCase();
  if (/\b(examen|partiel|contrôle|controle|ds|éval|eval|soutenance|qcm)\b/.test(hay)) {
    return "Examen";
  }
  if (/\btp\b|travaux pratiques|atelier|labo/.test(hay)) {
    return "TP";
  }
  if (/\btd\b|travaux dirigés|travaux diriges/.test(hay)) {
    return "TD";
  }
  if (/\bcm\b|cours magistral|amphi/.test(hay)) {
    return "CM";
  }
  return "Autre";
}

function extractTeacherFromDescription(description: string): string | undefined {
  if (!description) return undefined;
  const lines = description
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    if (
      /^(M\.|Mme|Mr|Dr|Pr|Cne)\b/i.test(line) ||
      /^[A-ZÉÈÊÀÂÎÏÔÛÇ-]{2,}\s+[A-ZÉÈÊÀÂÎÏÔÛÇa-zéèêàâîïôûç-]+$/.test(line)
    ) {
      if (!/(export|ade|groupe|but|hse|lyon)/i.test(line)) {
        return line.slice(0, 60);
      }
    }
  }
  return undefined;
}

function matchSubjectAndColor(
  title: string,
  subjects: Subject[]
): { subjectId?: string; color: string } {
  const hay = title.toLowerCase();
  const keywordMap: Record<string, string[]> = {
    chimie: ["chimie", "toxico", "fds", "clp", "labo", "risque chimique"],
    droit: ["droit", "réglementation", "reglementation", "code du travail", "sst", "cse", "juridique"],
    incendie: ["incendie", "feu", "secours", "extincteur", "évacuation", "evacuation"],
    ergonomie: ["ergo", "tms", "poste", "manutention"],
    env: ["env", "écologie", "ecologie", "déchet", "dechet", "iso 14001", "eau", "air", "bilan carbone"],
    physique: ["physique", "bruit", "acoustique", "rayonnement", "thermique", "électrique", "electrique"],
    sae: ["saé", "sae", "duerp", "évaluation des risques", "evaluation des risques", "projet"],
  };

  for (const subject of subjects) {
    const words = keywordMap[subject.id] || [subject.shortName.toLowerCase(), subject.code.toLowerCase()];
    if (words.some((w) => w && hay.includes(w))) {
      return { subjectId: subject.id, color: subject.color };
    }
  }

  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  }
  return { color: PALETTE[hash % PALETTE.length] };
}

export interface ParsedIcsResult {
  events: CalendarEvent[];
  skipped: number;
}

export function parseIcsContent(
  rawIcs: string,
  subjects: Subject[]
): ParsedIcsResult {
  const lines = unfoldIcsLines(rawIcs);
  const events: CalendarEvent[] = [];
  let skipped = 0;
  let current: Record<string, { value: string; params: string }> | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === "BEGIN:VEVENT") {
      current = {};
      continue;
    }
    if (trimmed === "END:VEVENT") {
      if (current) {
        const dtStart = current["DTSTART"];
        const dtEnd = current["DTEND"];
        const summary = current["SUMMARY"]
          ? unescapeIcsText(current["SUMMARY"].value)
          : "Cours sans titre";
        const location = current["LOCATION"]
          ? unescapeIcsText(current["LOCATION"].value)
          : undefined;
        const description = current["DESCRIPTION"]
          ? unescapeIcsText(current["DESCRIPTION"].value)
          : undefined;
        const uid = current["UID"] ? unescapeIcsText(current["UID"].value) : undefined;

        const startParsed = dtStart
          ? parseIcsDateTime(dtStart.value, dtStart.params)
          : null;
        if (!startParsed) {
          skipped++;
        } else {
          const endParsed = dtEnd
            ? parseIcsDateTime(dtEnd.value, dtEnd.params)
            : null;
          let endTime = endParsed?.time ?? startParsed.time;
          if (startParsed.isAllDay) {
            endTime = "18:00";
          } else if (endTime <= startParsed.time) {
            // Ensure minimum 1h slot for malformed events
            const [h, m] = startParsed.time.split(":").map(Number);
            endTime = `${pad2(Math.min(23, (h || 8) + 1))}:${pad2(m || 0)}`;
          }

          const { subjectId, color } = matchSubjectAndColor(summary, subjects);
          const type = detectEventType(summary, description || "");
          const teacher = extractTeacherFromDescription(description || "");

          const id =
            uid ||
            `ics-${startParsed.date}-${startParsed.time}-${summary.slice(0, 16).replace(/\s+/g, "-")}-${events.length}`;

          events.push({
            id,
            uid,
            title: summary,
            subjectId,
            date: startParsed.date,
            startTime: startParsed.time,
            endTime,
            location: location || undefined,
            teacher,
            description: description || undefined,
            type,
            color,
            source: "ics",
          });
        }
      }
      current = null;
      continue;
    }

    if (!current || !line) continue;
    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;
    const left = line.slice(0, colonIdx);
    const value = line.slice(colonIdx + 1);
    const semiIdx = left.indexOf(";");
    const key = (semiIdx === -1 ? left : left.slice(0, semiIdx)).toUpperCase();
    const params = semiIdx === -1 ? "" : left.slice(semiIdx + 1).toUpperCase();
    current[key] = { value, params };
  }

  return { events, skipped };
}

export function generateSampleIcsContent(baseDate: Date = new Date()): string {
  const today = toLocalDateKey(baseDate);
  const d1 = addDays(today, 1).replace(/-/g, "");
  const d2 = addDays(today, 2).replace(/-/g, "");
  const d3 = addDays(today, 4).replace(/-/g, "");
  const stamp = `${today.replace(/-/g, "")}T080000Z`;

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Universite Lyon 2//ADE Campus BUT HSE//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:EDT BUT HSE Lyon 2",
    "BEGIN:VEVENT",
    `UID:lyon2-hse-demo-1-${d1}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Europe/Paris:${d1}T160000`,
    `DTEND;TZID=Europe/Paris:${d1}T173000`,
    "SUMMARY:TD Risque Chimique — Étiquetage CLP & FDS",
    "LOCATION:Salle C206 · Campus Porte des Alpes",
    "DESCRIPTION:BUT1 HSE G2\\nM. Julien Lefèvre\\n(Importé depuis ADE)",
    "END:VEVENT",
    "BEGIN:VEVENT",
    `UID:lyon2-hse-demo-2-${d2}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Europe/Paris:${d2}T160000`,
    `DTEND;TZID=Europe/Paris:${d2}T173000`,
    "SUMMARY:CM Ergonomie — Postures et TMS",
    "LOCATION:Amphi Benveniste · PDA",
    "DESCRIPTION:BUT1 HSE\\nMme Nadia Benali\\nPrévention des troubles musculosquelettiques",
    "END:VEVENT",
    "BEGIN:VEVENT",
    `UID:lyon2-hse-demo-3-${d3}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Europe/Paris:${d3}T100000`,
    `DTEND;TZID=Europe/Paris:${d3}T120000`,
    "SUMMARY:Examen Environnement — ISO 14001 & Déchets",
    "LOCATION:Salle H104 · Bâtiment Clio",
    "DESCRIPTION:BUT1 HSE\\nMme Camille Laurent\\nContrôle continu 2h",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

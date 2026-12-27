import type { CalendarEvent, Subject, Task } from "./types";
import { addDays, minutesToTime, pad2, toLocalDateKey } from "./date";

export const DEFAULT_SUBJECTS: Subject[] = [
  {
    id: "chimie",
    code: "R1.04",
    name: "Risque chimique & Toxicologie",
    shortName: "Chimie & Tox.",
    color: "#30B0C7",
  },
  {
    id: "droit",
    code: "R1.01",
    name: "Droit & Réglementation SST",
    shortName: "Droit SST",
    color: "#007AFF",
  },
  {
    id: "incendie",
    code: "R1.07",
    name: "Sécurité incendie & Secours",
    shortName: "Incendie",
    color: "#FF3B30",
  },
  {
    id: "ergonomie",
    code: "R1.08",
    name: "Ergonomie & Prévention TMS",
    shortName: "Ergonomie",
    color: "#AF52DE",
  },
  {
    id: "env",
    code: "R1.05",
    name: "Environnement & ISO 14001",
    shortName: "Environnement",
    color: "#34C759",
  },
  {
    id: "physique",
    code: "R1.03",
    name: "Physique & Risques physiques",
    shortName: "Physique",
    color: "#FF9500",
  },
  {
    id: "sae",
    code: "SAÉ 1.01",
    name: "Évaluation des risques (DUERP)",
    shortName: "SAÉ DUERP",
    color: "#5856D6",
  },
];

export function createSampleTasks(now: Date = new Date()): Task[] {
  const today = toLocalDateKey(now);
  const isoNow = now.toISOString();

  return [
    {
      id: "task-fds-hcl",
      title: "Analyser la FDS de l'acide chlorhydrique (HCl 37 %)",
      subjectId: "chimie",
      dueDate: today,
      priority: "high",
      estimatedMinutes: 90,
      timeSpentSeconds: 2245, // 37m 25s already tracked
      completed: false,
      notes: "Relever les mentions H/P, VLEP, EPI adaptés et incompatibilités de stockage.",
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: "task-duerp-sae",
      title: "Finaliser la grille d'évaluation DUERP — Atelier maintenance",
      subjectId: "sae",
      dueDate: addDays(today, 1),
      priority: "high",
      estimatedMinutes: 150,
      timeSpentSeconds: 3780, // 1h 03m
      completed: false,
      notes: "Cotation Gravité × Fréquence, hiérarchisation et 3 actions de prévention (art. L4121-2).",
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: "task-droit-qcm",
      title: "Réviser le Code du travail (obligations employeur & CSE)",
      subjectId: "droit",
      dueDate: addDays(today, 1),
      priority: "medium",
      estimatedMinutes: 75,
      timeSpentSeconds: 900,
      completed: false,
      notes: "Articles L4121-1 à L4121-5, document unique et droit de retrait.",
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: "task-incendie-plan",
      title: "Schéma des classes de feu & agents extincteurs",
      subjectId: "incendie",
      dueDate: addDays(today, 2),
      priority: "medium",
      estimatedMinutes: 60,
      timeSpentSeconds: 0,
      completed: false,
      notes: "Classes A, B, C, D, F + triangle du feu et procédures d'évacuation.",
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: "task-ergo-td",
      title: "Compte-rendu d'observation poste écran (TD Ergonomie)",
      subjectId: "ergonomie",
      dueDate: addDays(today, 3),
      priority: "medium",
      estimatedMinutes: 120,
      timeSpentSeconds: 1520,
      completed: false,
      notes: "Recommandations hauteur écran, appuis lombaires et pauses actives.",
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: "task-env-bilan",
      title: "Synthèse filières de tri des déchets dangereux (DID)",
      subjectId: "env",
      dueDate: addDays(today, 4),
      priority: "low",
      estimatedMinutes: 90,
      timeSpentSeconds: 0,
      completed: false,
      notes: "Bordereau Trackdéchets, stockage sur rétention et norme ISO 14001.",
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: "task-physique-bruit",
      title: "Exercices niveau sonore dB(A) & seuils réglementaires",
      subjectId: "physique",
      dueDate: addDays(today, 5),
      priority: "low",
      estimatedMinutes: 80,
      timeSpentSeconds: 600,
      completed: false,
      notes: "Addition de niveaux sonores, Lex,8h et valeurs d'exposition 80 / 85 / 87 dB(A).",
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: "task-droit-fiche",
      title: "Lire la fiche INRS ED 6090 (accueil des nouveaux arrivants)",
      subjectId: "droit",
      dueDate: addDays(today, -1),
      priority: "low",
      estimatedMinutes: 40,
      timeSpentSeconds: 2100,
      completed: true,
      completedAt: isoNow,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
  ];
}

export function createSampleEvents(now: Date = new Date()): CalendarEvent[] {
  const today = toLocalDateKey(now);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  // Ensure there is always a realistic upcoming class today if before 18:00
  const nextSlotStart =
    currentMinutes < 8 * 60
      ? 8 * 60 + 30
      : currentMinutes < 17 * 60 + 30
        ? Math.ceil((currentMinutes + 25) / 15) * 15
        : null;

  const events: CalendarEvent[] = [];

  if (nextSlotStart !== null) {
    // Earlier morning class (if there's room before the next slot)
    if (nextSlotStart >= 10 * 60 + 30) {
      events.push({
        id: "ev-today-am",
        title: "Droit & Réglementation SST — Obligations générales",
        subjectId: "droit",
        date: today,
        startTime: "08:30",
        endTime: "10:00",
        location: "Amphi Benveniste · Campus PDA",
        teacher: "Mme Claire Moreau",
        description: "Introduction au Code du travail (L4121-1), responsabilité pénale et rôle du CSE.",
        type: "CM",
        color: "#007AFF",
        source: "sample",
      });
    }

    // Guaranteed next class!
    const nextEnd = Math.min(20 * 60 + 30, nextSlotStart + 90);
    events.push({
      id: "ev-today-next",
      title: "Risque chimique & Lecture de FDS",
      subjectId: "chimie",
      date: today,
      startTime: minutesToTime(nextSlotStart),
      endTime: minutesToTime(nextEnd),
      location: "Labo Chimie C204 · Porte des Alpes",
      teacher: "M. Julien Lefèvre",
      description: "TP en binôme : analyse des pictogrammes CLP, mentions H/P et stockage compatible.",
      type: "TP",
      color: "#30B0C7",
      source: "sample",
    });

    // Afternoon class after next class if time permits
    const afterStart = nextEnd + 30;
    if (afterStart + 90 <= 19 * 60 + 30) {
      events.push({
        id: "ev-today-pm",
        title: "SAÉ 1.01 · Atelier DUERP",
        subjectId: "sae",
        date: today,
        startTime: minutesToTime(afterStart),
        endTime: minutesToTime(afterStart + 90),
        location: "Salle H108 · Bâtiment Clio",
        teacher: "Mme Sophie Bernard",
        description: "Avancement par groupe sur la cartographie des unités de travail et la cotation des risques.",
        type: "TD",
        color: "#5856D6",
        source: "sample",
      });
    }

    if (afterStart + 180 <= 20 * 60) {
      events.push({
        id: "ev-today-late",
        title: "Prévention incendie & Moyens d'extinction",
        subjectId: "incendie",
        date: today,
        startTime: minutesToTime(afterStart + 105),
        endTime: minutesToTime(afterStart + 180),
        location: "Salle B012 · IUT Lyon 2",
        teacher: "Cne Marc Dubois",
        description: "Étude des classes de feu et démonstration des extincteurs.",
        type: "CM",
        color: "#FF3B30",
        source: "sample",
      });
    }
  } else {
    events.push(
      {
        id: "ev-today-am",
        title: "Droit & Réglementation SST",
        subjectId: "droit",
        date: today,
        startTime: "08:30",
        endTime: "10:00",
        location: "Amphi Benveniste · Campus PDA",
        teacher: "Mme Claire Moreau",
        type: "CM",
        color: "#007AFF",
        source: "sample",
      },
      {
        id: "ev-today-pm",
        title: "TP Chimie — Analyse de FDS",
        subjectId: "chimie",
        date: today,
        startTime: "13:30",
        endTime: "15:30",
        location: "Labo Chimie C204",
        teacher: "M. Julien Lefèvre",
        type: "TP",
        color: "#30B0C7",
        source: "sample",
      }
    );
  }

  // Surrounding days for a rich week view
  const tomorrow = addDays(today, 1);
  const plus2 = addDays(today, 2);
  const plus3 = addDays(today, 3);
  const minus1 = addDays(today, -1);

  events.push(
    {
      id: "ev-m1-1",
      title: "Physique — Acoustique & Mesures dB(A)",
      subjectId: "physique",
      date: minus1,
      startTime: "09:00",
      endTime: "11:00",
      location: "Salle K112 · Campus PDA",
      teacher: "M. Thomas Girard",
      description: "Calculs de niveau d'exposition sonore quotidien Lex,8h.",
      type: "TD",
      color: "#FF9500",
      source: "sample",
    },
    {
      id: "ev-m1-2",
      title: "Environnement & Management ISO 14001",
      subjectId: "env",
      date: minus1,
      startTime: "14:00",
      endTime: "16:00",
      location: "Amphi Lumière",
      teacher: "Mme Camille Laurent",
      description: "Cycle PDCA, analyse environnementale et gestion des déchets.",
      type: "CM",
      color: "#34C759",
      source: "sample",
    },
    {
      id: "ev-p1-1",
      title: "Ergonomie & Prévention des TMS",
      subjectId: "ergonomie",
      date: tomorrow,
      startTime: "09:30",
      endTime: "11:30",
      location: "Salle H204 · Bâtiment Clio",
      teacher: "Mme Nadia Benali",
      description: "Étude de poste informatisé et manutention manuelle (norme NF X35-109).",
      type: "TD",
      color: "#AF52DE",
      source: "sample",
    },
    {
      id: "ev-p1-2",
      title: "Contrôle continu — Droit SST",
      subjectId: "droit",
      date: tomorrow,
      startTime: "14:00",
      endTime: "15:15",
      location: "Salle G102 · Campus PDA",
      teacher: "Mme Claire Moreau",
      description: "QCM et cas pratique sur les obligations de prévention de l'employeur.",
      type: "Examen",
      color: "#007AFF",
      source: "sample",
    },
    {
      id: "ev-p2-1",
      title: "TP Secourisme — SST & Incendie",
      subjectId: "incendie",
      date: plus2,
      startTime: "08:30",
      endTime: "11:30",
      location: "Hall Technique · IUT Lyon 2",
      teacher: "Cne Marc Dubois",
      description: "Mises en situation évacuation, alerte et manipulation extincteurs CO2 / eau.",
      type: "TP",
      color: "#FF3B30",
      source: "sample",
    },
    {
      id: "ev-p2-2",
      title: "Environnement — Tri des déchets industriels",
      subjectId: "env",
      date: plus2,
      startTime: "13:30",
      endTime: "15:30",
      location: "Salle H104 · Bâtiment Clio",
      teacher: "Mme Camille Laurent",
      type: "TD",
      color: "#34C759",
      source: "sample",
    },
    {
      id: "ev-p3-1",
      title: "SAÉ 1.01 · Soutenance intermédiaire DUERP",
      subjectId: "sae",
      date: plus3,
      startTime: "10:00",
      endTime: "12:00",
      location: "Salle H108 · Bâtiment Clio",
      teacher: "Mme Sophie Bernard",
      type: "TD",
      color: "#5856D6",
      source: "sample",
    }
  );

  // Format check helper unused guard
  void pad2;
  return events;
}

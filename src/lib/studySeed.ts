import type {
  AiChatMessage,
  ExamQuestion,
  Flashcard,
  MindMap,
  MindMapNode,
} from "./types";
import { addDays, toLocalDateKey } from "./date";

export const SPACED_INTERVALS = [1, 3, 7, 30] as const;
export const SPACED_LABELS = ["J+1", "J+3", "J+7", "J+30"] as const;

export function createSampleFlashcards(now: Date = new Date()): Flashcard[] {
  const today = toLocalDateKey(now);
  const isoNow = now.toISOString();

  return [
    {
      id: "fc-hse-l4121",
      front:
        "Que définit l'article L4121-1 du Code du travail pour l'employeur ?",
      back: "L'obligation générale de sécurité : prendre les mesures nécessaires pour assurer la sécurité et protéger la santé physique et mentale des travailleurs (prévention, information, formation, organisation adaptée).",
      subjectId: "droit",
      sourceDocName: "annales-droit-sst-s1.pdf",
      intervalIndex: 0,
      nextReviewDate: today,
      repetitions: 1,
      createdAt: isoNow,
    },
    {
      id: "fc-hse-fds-rubriques",
      front:
        "Quelles rubriques d'une FDS concernent les dangers (CLP), le stockage et les EPI / VLEP ?",
      back: "Rubrique 2 : Identification des dangers (pictogrammes SGH/CLP, mentions H) · Rubrique 7 : Manipulation & stockage · Rubrique 8 : Contrôles de l'exposition (VLEP) & EPI · Rubrique 11 : Toxicologie.",
      subjectId: "chimie",
      sourceDocName: "memo-fds-clp-hcl.pdf",
      intervalIndex: 0,
      nextReviewDate: today,
      repetitions: 0,
      createdAt: isoNow,
    },
    {
      id: "fc-hse-hcl-diluer",
      front:
        "Quelle règle impérative de sécurité s'applique lors de la dilution de l'acide chlorhydrique (HCl 37 %) ?",
      back: "Toujours verser l'acide dans l'eau (et jamais l'eau dans l'acide) pour éviter une réaction exothermique et des projections corrosives. Travailler sous sorbonne avec gants nitrile et lunettes étanches.",
      subjectId: "chimie",
      sourceDocName: "memo-fds-clp-hcl.pdf",
      intervalIndex: 1,
      nextReviewDate: today,
      repetitions: 2,
      createdAt: isoNow,
    },
    {
      id: "fc-hse-feu-classe-f",
      front:
        "Quel agent extincteur utiliser sur un feu de classe F (huiles/graisses de cuisson) et que faut-il proscrire ?",
      back: "Utiliser un extincteur adapté classe ABF ou une couverture anti-feu. Ne JAMAIS verser d'eau (risque d'explosion de vapeur et projection d'huile enflammée).",
      subjectId: "incendie",
      sourceDocName: "classes-de-feu-extincteurs.svg",
      intervalIndex: 0,
      nextReviewDate: today,
      repetitions: 1,
      createdAt: isoNow,
    },
    {
      id: "fc-hse-duerp-archives",
      front:
        "À partir de quel effectif le DUERP est-il obligatoire et combien de temps faut-il conserver ses versions antérieures ?",
      back: "Obligatoire dès le 1er salarié (art. R4121-1). Les versions successives du DUERP doivent être conservées pendant au moins 40 ans.",
      subjectId: "sae",
      sourceDocName: "annales-droit-sst-s1.pdf",
      intervalIndex: 2,
      nextReviewDate: addDays(today, 2),
      repetitions: 3,
      createdAt: isoNow,
    },
    {
      id: "fc-hse-bruit-seuils",
      front:
        "Quels sont les 3 seuils réglementaires d'exposition quotidienne au bruit Lex,8h ?",
      back: "80 dB(A) : seuil d'action inférieur (mise à disposition EPI) · 85 dB(A) : seuil d'action supérieur (port EPI obligatoire + signalisation) · 87 dB(A) : valeur limite d'exposition à ne jamais dépasser.",
      subjectId: "physique",
      intervalIndex: 3,
      nextReviewDate: addDays(today, 5),
      repetitions: 4,
      createdAt: isoNow,
    },
  ];
}

export function createSampleMindMap(now: Date = new Date()): MindMap {
  const iso = now.toISOString();

  const root: MindMapNode = {
    id: "mm-root",
    label: "FDS & Risque Chimique (HCl 37 %)",
    color: "#30B0C7",
    x: 420,
    y: 260,
    note: "Source : memo-fds-clp-hcl.pdf",
    children: [
      {
        id: "mm-b1",
        label: "Rubrique 2 · Dangers CLP",
        color: "#FF3B30",
        x: 150,
        y: 120,
        children: [
          {
            id: "mm-b1-1",
            label: "SGH05 Corrosif · H314",
            color: "#FF3B30",
            x: 35,
            y: 45,
            children: [],
          },
          {
            id: "mm-b1-2",
            label: "SGH07 Irritant · H335",
            color: "#FF3B30",
            x: 35,
            y: 145,
            children: [],
          },
        ],
      },
      {
        id: "mm-b2",
        label: "Rubrique 7 · Stockage",
        color: "#FF9500",
        x: 690,
        y: 120,
        children: [
          {
            id: "mm-b2-1",
            label: "Armoire acides ventilée",
            color: "#FF9500",
            x: 790,
            y: 55,
            children: [],
          },
          {
            id: "mm-b2-2",
            label: "Bac de rétention (séparé bases)",
            color: "#FF9500",
            x: 790,
            y: 155,
            children: [],
          },
        ],
      },
      {
        id: "mm-b3",
        label: "Rubrique 8 · VLEP & EPI",
        color: "#007AFF",
        x: 690,
        y: 400,
        children: [
          {
            id: "mm-b3-1",
            label: "P280 : gants nitrile + lunettes",
            color: "#007AFF",
            x: 790,
            y: 355,
            children: [],
          },
          {
            id: "mm-b3-2",
            label: "Sorbonne aspirée obligatoire",
            color: "#007AFF",
            x: 790,
            y: 450,
            children: [],
          },
        ],
      },
      {
        id: "mm-b4",
        label: "Réflexes Labo & Urgence",
        color: "#34C759",
        x: 150,
        y: 400,
        children: [
          {
            id: "mm-b4-1",
            label: "Acide dans l'eau (jamais inverse)",
            color: "#34C759",
            x: 35,
            y: 355,
            children: [],
          },
          {
            id: "mm-b4-2",
            label: "P305+P351+P338 : rinçage immédiat",
            color: "#34C759",
            x: 35,
            y: 450,
            children: [],
          },
        ],
      },
    ],
  };

  return {
    id: "mindmap-sample-fds",
    title: "Risque chimique — FDS HCl 37 %",
    sourceLabel: "Cours · memo-fds-clp-hcl.pdf",
    root,
    createdAt: iso,
    updatedAt: iso,
  };
}

export function createSampleChatMessages(now: Date = new Date()): AiChatMessage[] {
  return [
    {
      id: "chat-welcome",
      role: "assistant",
      content:
        "Bonjour ! Je suis ton assistant de révision BUT HSE Lyon 2. Je consulte en priorité tes **documents de l'onglet Ressources** et tes **tâches en cours**, et j'indique clairement quand une info vient de l'extérieur.\n\nPose-moi une question sur un cours, tes tâches urgentes, ou demande-moi de créer une carte mentale.",
      citations: [
        {
          fileName: "memo-fds-clp-hcl.pdf",
          title: "Mémo FDS & Pictogrammes CLP (HCl 37 %)",
          docId: "doc-sample-fds-hcl",
          folderCode: "R1.04",
        },
        {
          fileName: "annales-droit-sst-s1.pdf",
          title: "Annales corrigées — Obligations employeur & DUERP",
          docId: "doc-sample-annales-droit",
          folderCode: "R1.01",
        },
      ],
      hasExternalInfo: false,
      mode: "demo",
      createdAt: now.toISOString(),
    },
  ];
}

export const SAMPLE_EXAM_QUESTIONS: ExamQuestion[] = [
  {
    id: "eq-1",
    question:
      "Dans une Fiche de Données de Sécurité (FDS), quelle rubrique regroupe les valeurs limites d'exposition (VLEP) et les EPI recommandés ?",
    options: [
      "Rubrique 2 — Identification des dangers",
      "Rubrique 7 — Manipulation et stockage",
      "Rubrique 8 — Contrôles de l'exposition / protection individuelle",
      "Rubrique 11 — Informations toxicologiques",
    ],
    correctIndex: 2,
    explanation:
      "La rubrique 8 précise les paramètres de contrôle (VLEP 8h / VLCT) et les équipements de protection individuelle adaptés.",
    subjectId: "chimie",
    sourceDocName: "memo-fds-clp-hcl.pdf",
  },
  {
    id: "eq-2",
    question:
      "Combien de temps l'employeur doit-il conserver les versions successives du DUERP ?",
    options: ["5 ans", "10 ans", "20 ans", "40 ans"],
    correctIndex: 3,
    explanation:
      "Depuis la loi Santé au travail (art. R4121-4), le DUERP et ses mises à jour doivent être conservés au moins 40 ans.",
    subjectId: "droit",
    sourceDocName: "annales-droit-sst-s1.pdf",
  },
  {
    id: "eq-3",
    question:
      "Quel comportement adopter face à un feu de classe F (huile de friture en feu) ?",
    options: [
      "Utiliser un jet d'eau pulvérisée",
      "Couvrir avec une couverture anti-feu ou un extincteur ABF",
      "Souffler avec un extincteur à eau simple",
      "Projeter de la sciure humide",
    ],
    correctIndex: 1,
    explanation:
      "L'eau provoque une projection violente d'huile enflammée ; il faut étouffer avec une couverture anti-feu ou un agent ABF.",
    subjectId: "incendie",
    sourceDocName: "classes-de-feu-extincteurs.svg",
  },
  {
    id: "eq-4",
    question:
      "Quel est le tout premier principe général de prévention selon l'article L4121-2 du Code du travail ?",
    options: [
      "Fournir des EPI à tous les postes",
      "Éviter les risques",
      "Former les nouveaux arrivants",
      "Remplacer ce qui est dangereux par ce qui l'est moins",
    ],
    correctIndex: 1,
    explanation:
      "L'article L4121-2 place « Éviter les risques » en 1er principe, avant même l'évaluation et le remplacement.",
    subjectId: "droit",
    sourceDocName: "annales-droit-sst-s1.pdf",
  },
  {
    id: "eq-5",
    question:
      "Quel pictogramme CLP correspond à la mention de danger H314 (brûlures graves de la peau et des yeux) sur le HCl 37 % ?",
    options: [
      "SGH02 (Flamme)",
      "SGH05 (Corrosif)",
      "SGH06 (Tête de mort)",
      "SGH09 (Danger pour le milieu aquatique)",
    ],
    correctIndex: 1,
    explanation:
      "H314 désigne la corrosion cutanée/oculaire grave, associée au pictogramme SGH05 (Corrosif).",
    subjectId: "chimie",
    sourceDocName: "memo-fds-clp-hcl.pdf",
  },
  {
    id: "eq-6",
    question:
      "Quel type d'agent extincteur est adapté aux feux de métaux (classe D : sodium, magnésium) ?",
    options: [
      "Eau + additif AFFF",
      "CO2 haute pression",
      "Poudre spéciale classe D ou sable sec",
      "Mousse bas foisonnement",
    ],
    correctIndex: 2,
    explanation:
      "L'eau réagit violemment avec les métaux alcalins (dégagement d'hydrogène) ; seule une poudre spéciale D ou du sable sec convient.",
    subjectId: "incendie",
    sourceDocName: "classes-de-feu-extincteurs.svg",
  },
  {
    id: "eq-7",
    question:
      "En bruit au travail, à partir de quel niveau d'exposition quotidienne Lex,8h le port des protecteurs individuels (PICB) devient-il obligatoire ?",
    options: ["75 dB(A)", "80 dB(A)", "85 dB(A)", "90 dB(A)"],
    correctIndex: 2,
    explanation:
      "À 80 dB(A), l'employeur met les EPI à disposition ; à 85 dB(A) (seuil d'action supérieur), le port et la signalisation sont obligatoires.",
    subjectId: "physique",
    isExternalKnowledge: true,
  },
  {
    id: "eq-8",
    question:
      "Dans le cycle PDCA de la norme ISO 14001, à quoi correspond l'étape « Check » ?",
    options: [
      "Définir la politique environnementale",
      "Surveiller, mesurer, analyser et réaliser les audits internes",
      "Former le personnel au tri des déchets",
      "Rédiger la fiche de données de sécurité",
    ],
    correctIndex: 1,
    explanation:
      "Check regroupe la surveillance, la mesure de performance environnementale, l'évaluation de conformité et l'audit interne.",
    subjectId: "env",
    isExternalKnowledge: true,
  },
];

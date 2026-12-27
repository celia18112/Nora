import type {
  ResourceDocument,
  ResourceFolder,
  Semester,
} from "./types";
import { buildSimplePdfBlob } from "./pdf";

export const SEMESTERS: Semester[] = ["S1", "S2", "S3", "S4", "S5", "S6"];

export const DOC_TYPES = ["CM", "TD", "TP", "Annales"] as const;

export const FOLDER_COLORS = [
  "#007AFF",
  "#30B0C7",
  "#34C759",
  "#FF9500",
  "#FF3B30",
  "#AF52DE",
  "#5856D6",
  "#FF2D55",
];

export function createDefaultResourceFolders(
  nowIso: string = new Date().toISOString()
): ResourceFolder[] {
  return [
    // S1 — BUT 1
    {
      id: "res-s1-r101",
      semester: "S1",
      code: "R1.01",
      name: "Droit & Réglementation SST",
      color: "#007AFF",
      kind: "ressource",
      createdAt: nowIso,
    },
    {
      id: "res-s1-r103",
      semester: "S1",
      code: "R1.03",
      name: "Physique & Risques physiques",
      color: "#FF9500",
      kind: "ressource",
      createdAt: nowIso,
    },
    {
      id: "res-s1-r104",
      semester: "S1",
      code: "R1.04",
      name: "Risque chimique & Toxicologie",
      color: "#30B0C7",
      kind: "ressource",
      createdAt: nowIso,
    },
    {
      id: "res-s1-r105",
      semester: "S1",
      code: "R1.05",
      name: "Environnement & ISO 14001",
      color: "#34C759",
      kind: "ressource",
      createdAt: nowIso,
    },
    {
      id: "res-s1-r107",
      semester: "S1",
      code: "R1.07",
      name: "Sécurité incendie & Secours",
      color: "#FF3B30",
      kind: "ressource",
      createdAt: nowIso,
    },
    {
      id: "res-s1-r108",
      semester: "S1",
      code: "R1.08",
      name: "Ergonomie & Prévention TMS",
      color: "#AF52DE",
      kind: "ressource",
      createdAt: nowIso,
    },
    {
      id: "res-s1-sae101",
      semester: "S1",
      code: "SAÉ 1.01",
      name: "Évaluation des risques (DUERP)",
      color: "#5856D6",
      kind: "sae",
      createdAt: nowIso,
    },

    // S2 — BUT 1
    {
      id: "res-s2-r201",
      semester: "S2",
      code: "R2.01",
      name: "Cadre juridique & Responsabilités",
      color: "#007AFF",
      kind: "ressource",
      createdAt: nowIso,
    },
    {
      id: "res-s2-r204",
      semester: "S2",
      code: "R2.04",
      name: "Chimie appliquée & Prélèvements",
      color: "#30B0C7",
      kind: "ressource",
      createdAt: nowIso,
    },
    {
      id: "res-s2-sae201",
      semester: "S2",
      code: "SAÉ 2.01",
      name: "Diagnostic environnemental",
      color: "#34C759",
      kind: "sae",
      createdAt: nowIso,
    },

    // S3 — BUT 2
    {
      id: "res-s3-r302",
      semester: "S3",
      code: "R3.02",
      name: "Risques électriques & Habilitations",
      color: "#FF9500",
      kind: "ressource",
      createdAt: nowIso,
    },
    {
      id: "res-s3-sae301",
      semester: "S3",
      code: "SAÉ 3.01",
      name: "Plan de prévention & Coactivité",
      color: "#5856D6",
      kind: "sae",
      createdAt: nowIso,
    },

    // S4 — BUT 2
    {
      id: "res-s4-r401",
      semester: "S4",
      code: "R4.01",
      name: "Management QHSE & Audit interne",
      color: "#007AFF",
      kind: "ressource",
      createdAt: nowIso,
    },
    {
      id: "res-s4-sae401",
      semester: "S4",
      code: "SAÉ 4.01",
      name: "Gestion de crise & POI",
      color: "#FF3B30",
      kind: "sae",
      createdAt: nowIso,
    },

    // S5 — BUT 3
    {
      id: "res-s5-r501",
      semester: "S5",
      code: "R5.01",
      name: "ICPE & Risques technologiques",
      color: "#34C759",
      kind: "ressource",
      createdAt: nowIso,
    },
    {
      id: "res-s5-sae501",
      semester: "S5",
      code: "SAÉ 5.01",
      name: "Étude de dangers & Maîtrise des risques",
      color: "#5856D6",
      kind: "sae",
      createdAt: nowIso,
    },

    // S6 — BUT 3
    {
      id: "res-s6-r601",
      semester: "S6",
      code: "R6.01",
      name: "Veille réglementaire & RSE",
      color: "#AF52DE",
      kind: "ressource",
      createdAt: nowIso,
    },
    {
      id: "res-s6-sae601",
      semester: "S6",
      code: "SAÉ 6.01",
      name: "Stage & Mémoire professionnel",
      color: "#30B0C7",
      kind: "sae",
      createdAt: nowIso,
    },
  ];
}

function buildFireClassesSvgBlob(): Blob {
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 920 620" width="920" height="620">
  <rect width="920" height="620" rx="28" fill="#F2F2F7"/>
  <rect x="28" y="28" width="864" height="92" rx="22" fill="#FF3B30"/>
  <text x="60" y="70" font-family="Helvetica, Arial, sans-serif" font-size="29" font-weight="700" fill="#FFFFFF">Classes de feu &amp; agents extincteurs</text>
  <text x="60" y="99" font-family="Helvetica, Arial, sans-serif" font-size="16" fill="#FFE5E3">BUT HSE - Universite Lyon 2 · Memo R1.07 Securite incendie</text>

  <!-- Row 1 -->
  <g transform="translate(28,144)">
    <rect width="276" height="210" rx="20" fill="#FFFFFF"/>
    <circle cx="48" cy="48" r="24" fill="#34C759"/>
    <text x="48" y="56" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="24" font-weight="700" fill="#FFFFFF">A</text>
    <text x="86" y="46" font-family="Helvetica, Arial, sans-serif" font-size="18" font-weight="700" fill="#111113">Feux secs</text>
    <text x="86" y="67" font-family="Helvetica, Arial, sans-serif" font-size="13" fill="#636369">Solides avec braises</text>
    <text x="24" y="112" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="#333">Ex : bois, papier, carton,</text>
    <text x="24" y="132" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="#333">textile, plastiques durs.</text>
    <rect x="24" y="154" width="228" height="36" rx="12" fill="#E8F8ED"/>
    <text x="138" y="177" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="13" font-weight="700" fill="#1E8E3E">Eau + additif · Poudre ABC</text>
  </g>

  <g transform="translate(322,144)">
    <rect width="276" height="210" rx="20" fill="#FFFFFF"/>
    <circle cx="48" cy="48" r="24" fill="#007AFF"/>
    <text x="48" y="56" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="24" font-weight="700" fill="#FFFFFF">B</text>
    <text x="86" y="46" font-family="Helvetica, Arial, sans-serif" font-size="18" font-weight="700" fill="#111113">Feux gras</text>
    <text x="86" y="67" font-family="Helvetica, Arial, sans-serif" font-size="13" fill="#636369">Liquides inflammables</text>
    <text x="24" y="112" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="#333">Ex : hydrocarbures, solvants,</text>
    <text x="24" y="132" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="#333">alcools, peintures, huiles.</text>
    <rect x="24" y="154" width="228" height="36" rx="12" fill="#E8F2FF"/>
    <text x="138" y="177" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="13" font-weight="700" fill="#0066D6">Mousse · CO2 · Poudre ABC</text>
  </g>

  <g transform="translate(616,144)">
    <rect width="276" height="210" rx="20" fill="#FFFFFF"/>
    <circle cx="48" cy="48" r="24" fill="#FF9500"/>
    <text x="48" y="56" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="24" font-weight="700" fill="#FFFFFF">C</text>
    <text x="86" y="46" font-family="Helvetica, Arial, sans-serif" font-size="18" font-weight="700" fill="#111113">Feux de gaz</text>
    <text x="86" y="67" font-family="Helvetica, Arial, sans-serif" font-size="13" fill="#636369">Gaz combustibles</text>
    <text x="24" y="112" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="#333">Ex : propane, butane,</text>
    <text x="24" y="132" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="#333">methane, acetylene.</text>
    <rect x="24" y="154" width="228" height="36" rx="12" fill="#FFF3E0"/>
    <text x="138" y="177" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="13" font-weight="700" fill="#C26D00">Fermer vanne · Poudre ABC</text>
  </g>

  <!-- Row 2 -->
  <g transform="translate(28,376)">
    <rect width="424" height="184" rx="20" fill="#FFFFFF"/>
    <circle cx="48" cy="48" r="24" fill="#AF52DE"/>
    <text x="48" y="56" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="24" font-weight="700" fill="#FFFFFF">D</text>
    <text x="86" y="46" font-family="Helvetica, Arial, sans-serif" font-size="18" font-weight="700" fill="#111113">Feux de metaux</text>
    <text x="86" y="67" font-family="Helvetica, Arial, sans-serif" font-size="13" fill="#636369">Sodium, magnesium, aluminium, titane</text>
    <text x="24" y="110" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="#333">Ne jamais utiliser d'eau (reaction violente / H2).</text>
    <rect x="24" y="130" width="376" height="34" rx="12" fill="#F5EBFF"/>
    <text x="212" y="152" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="13" font-weight="700" fill="#8934B8">Poudres speciales classe D ou sable sec</text>
  </g>

  <g transform="translate(468,376)">
    <rect width="424" height="184" rx="20" fill="#FFFFFF"/>
    <circle cx="48" cy="48" r="24" fill="#FF2D55"/>
    <text x="48" y="56" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="24" font-weight="700" fill="#FFFFFF">F</text>
    <text x="86" y="46" font-family="Helvetica, Arial, sans-serif" font-size="18" font-weight="700" fill="#111113">Auxiliaires de cuisson</text>
    <text x="86" y="67" font-family="Helvetica, Arial, sans-serif" font-size="13" fill="#636369">Huiles et graisses vegetales / animales</text>
    <text x="24" y="110" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="#333">Ne jamais verser d'eau (projection enflammee).</text>
    <rect x="24" y="130" width="376" height="34" rx="12" fill="#FFE8EE"/>
    <text x="212" y="152" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="13" font-weight="700" fill="#C91843">Extincteur ABF · Couverture anti-feu</text>
  </g>

  <text x="460" y="594" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="12.5" fill="#8E8E93">Rappel : Triangle du feu = Combustible + Comburant + Energie d'activation · Stockage local hors-ligne</text>
</svg>`;
  return new Blob([svg], { type: "image/svg+xml" });
}

export interface SeededResourceBundle {
  folders: ResourceFolder[];
  documents: ResourceDocument[];
  blobs: Array<{ id: string; blob: Blob }>;
}

export function createSeededResources(
  nowIso: string = new Date().toISOString()
): SeededResourceBundle {
  const folders = createDefaultResourceFolders(nowIso);

  const fdsPdf = buildSimplePdfBlob(
    "Memo FDS & Pictogrammes CLP",
    "R1.04 - Risque chimique & Toxicologie · Semestre 1 · Exemple HCl 37%",
    [
      "## 1. Les 16 rubriques d'une Fiche de Donnees de Securite (FDS)",
      "- Rubrique 2 : Identification des dangers (pictogrammes SGH/CLP, mentions H).",
      "- Rubrique 7 : Manipulation et stockage (incompatibilites, retention).",
      "- Rubrique 8 : Controles de l'exposition (VLEP 8h / VLCT) et EPI adaptes.",
      "- Rubrique 11 : Informations toxicologiques (aigue, chronique, CMR).",
      "",
      "## 2. Etude de cas : Acide chlorhydrique (HCl 37 %)",
      "- Pictogrammes : SGH05 (Corrosif) et SGH07 (Irritant / Toxicite cible).",
      "- Mentions de danger : H314 (brulures graves peau/yeux), H335 (irritation resp.).",
      "- Conseils de prudence : P280 (gants nitrile, lunettes etanches, blouse),",
      "  P305+P351+P338 (rincer abondamment a l'eau pendant plusieurs minutes).",
      "- Stockage : armoire acides ventilee, bac de retention, separe des bases.",
      "",
      "## 3. Regles de prevention au laboratoire",
      "- Toujours verser l'acide dans l'eau (jamais l'inverse).",
      "- Travailler sous sorbonne aspiree et verifier le lave-oeil.",
      "- Trier les residus acides dans le bidon de dechets dangereux identifie.",
    ]
  );

  const droitAnnalesPdf = buildSimplePdfBlob(
    "Annales - Droit & Reglementation SST",
    "R1.01 - Controle continu Semestre 1 · BUT HSE Lyon 2 (Exemple)",
    [
      "## Sujet type (45 minutes - sans document)",
      "Q1. Citer l'article fondamental du Code du travail definissant l'obligation",
      "    generale de securite de l'employeur.",
      "    -> Reponse attendue : Article L4121-1 (actions de prevention, formation,",
      "       information, organisation et moyens adaptes).",
      "",
      "Q2. Rappeler les 3 premiers principes generaux de prevention (L4121-2) :",
      "    1) Eviter les risques.",
      "    2) Evaluer les risques qui ne peuvent pas etre evites.",
      "    3) Combattre les risques a la source.",
      "",
      "Q3. Cas pratique : Un salarie constate une fuite de solvant sans ventilation.",
      "    Quel droit peut-il exercer et a quelle condition ?",
      "    -> Droit de retrait (art. L4131-1) en cas de danger grave et imminent,",
      "       avec alerte immediate de l'employeur (devoir d'alerte).",
      "",
      "## Points cles DUERP",
      "- Obligatoire des le 1er salarie (art. R4121-1).",
      "- Mise a jour annuelle (>= 11 salaries) ou lors d'un amenagement important.",
      "- Conservation des versions anterieures pendant 40 ans.",
    ]
  );

  const fireImg = buildFireClassesSvgBlob();

  const documents: ResourceDocument[] = [
    {
      id: "doc-sample-fds-hcl",
      title: "Mémo FDS & Pictogrammes CLP (HCl 37 %)",
      semester: "S1",
      folderId: "res-s1-r104",
      docType: "CM",
      fileName: "memo-fds-clp-hcl.pdf",
      mimeType: "application/pdf",
      kind: "pdf",
      sizeBytes: fdsPdf.size,
      keywords: ["FDS", "CLP", "HCl", "VLEP", "chimie", "pictogrammes"],
      notes: "Synthèse des rubriques 2, 7, 8 et 11 pour le TP d'analyse de FDS.",
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "doc-sample-classes-feu",
      title: "Schéma des classes de feu (A, B, C, D, F)",
      semester: "S1",
      folderId: "res-s1-r107",
      docType: "TD",
      fileName: "classes-de-feu-extincteurs.svg",
      mimeType: "image/svg+xml",
      kind: "image",
      sizeBytes: fireImg.size,
      keywords: ["incendie", "feu", "extincteur", "triangle du feu", "ABF"],
      notes: "Fiche visuelle récapitulative des agents extincteurs par classe de feu.",
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "doc-sample-annales-droit",
      title: "Annales corrigées — Obligations employeur & DUERP",
      semester: "S1",
      folderId: "res-s1-r101",
      docType: "Annales",
      fileName: "annales-droit-sst-s1.pdf",
      mimeType: "application/pdf",
      kind: "pdf",
      sizeBytes: droitAnnalesPdf.size,
      keywords: ["droit", "L4121-1", "DUERP", "retrait", "CSE", "partiel"],
      notes: "Entraînement contrôle continu sur le Code du travail et le droit de retrait.",
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  return {
    folders,
    documents,
    blobs: [
      { id: "doc-sample-fds-hcl", blob: fdsPdf },
      { id: "doc-sample-classes-feu", blob: fireImg },
      { id: "doc-sample-annales-droit", blob: droitAnnalesPdf },
    ],
  };
}

import type {
  AiCitation,
  AiExecutionMode,
  DetectedGroceryItem,
  ExamQuestion,
  Flashcard,
  GroceryPlanResult,
  MindMapNode,
  PantryItem,
  ResourceDocType,
  ResourceDocument,
  ResourceFolder,
  Semester,
  ShoppingListItem,
  StructuredNoteSheet,
  Subject,
  Task,
  WeeklyMeal,
} from "./types";

export interface AiContextPayload {
  tasks: Array<{
    id: string;
    title: string;
    subjectId: string;
    dueDate: string;
    priority: string;
    completed: boolean;
    notes?: string;
  }>;
  documents: Array<{
    id: string;
    title: string;
    semester: Semester;
    folderId: string;
    docType: ResourceDocType;
    fileName: string;
    keywords: string[];
    notes?: string;
  }>;
  folders: Array<{
    id: string;
    semester: Semester;
    code: string;
    name: string;
  }>;
  subjects: Array<{
    id: string;
    code: string;
    name: string;
    shortName: string;
  }>;
}

export function buildAiContextPayload(
  tasks: Task[],
  documents: ResourceDocument[],
  folders: ResourceFolder[],
  subjects: Subject[]
): AiContextPayload {
  return {
    tasks: tasks.slice(0, 30).map((t) => ({
      id: t.id,
      title: t.title,
      subjectId: t.subjectId,
      dueDate: t.dueDate,
      priority: t.priority,
      completed: t.completed,
      notes: t.notes,
    })),
    documents: documents.slice(0, 40).map((d) => ({
      id: d.id,
      title: d.title,
      semester: d.semester,
      folderId: d.folderId,
      docType: d.docType,
      fileName: d.fileName,
      keywords: d.keywords,
      notes: d.notes,
    })),
    folders: folders.map((f) => ({
      id: f.id,
      semester: f.semester,
      code: f.code,
      name: f.name,
    })),
    subjects: subjects.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      shortName: s.shortName,
    })),
  };
}

function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function runDemoChat(
  message: string,
  context: AiContextPayload,
  mode: AiExecutionMode = "demo"
): {
  content: string;
  citations: AiCitation[];
  hasExternalInfo: boolean;
  externalNote?: string;
  mode: AiExecutionMode;
} {
  const q = norm(message);
  const folderMap = new Map(context.folders.map((f) => [f.id, f]));
  const subjectMap = new Map(context.subjects.map((s) => [s.id, s]));

  // Score matching documents in Ressources
  const tokens = q
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);

  const scoredDocs = context.documents
    .map((doc) => {
      const folder = folderMap.get(doc.folderId);
      const hay = norm(
        `${doc.title} ${doc.fileName} ${doc.keywords.join(" ")} ${
          doc.notes ?? ""
        } ${folder?.code ?? ""} ${folder?.name ?? ""} ${doc.semester} ${
          doc.docType
        }`
      );
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 2;
      }
      if (q.includes(norm(doc.title))) score += 4;
      return { doc, folder, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const matchedDocs = scoredDocs.slice(0, 3);
  const citations: AiCitation[] = matchedDocs.map(({ doc, folder }) => ({
    fileName: doc.fileName,
    title: doc.title,
    docId: doc.id,
    folderCode: folder?.code,
  }));

  // Check matching tasks
  const pendingTasks = context.tasks.filter((t) => !t.completed);
  const matchedTasks = pendingTasks
    .filter((t) => {
      const sub = subjectMap.get(t.subjectId);
      const hay = norm(
        `${t.title} ${t.notes ?? ""} ${sub?.name ?? ""} ${sub?.shortName ?? ""}`
      );
      return tokens.some((tok) => hay.includes(tok));
    })
    .slice(0, 3);

  // Tasks-oriented question
  if (
    /\b(tache|urgent|faire|planning|retard|priorit|travail|semaine|reviser)\b/.test(
      q
    ) &&
    matchedDocs.length === 0
  ) {
    const top = [...pendingTasks]
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 4);

    if (top.length === 0) {
      return {
        content:
          "Toutes tes tâches enregistrées sont terminées ! Tu peux profiter de ce créneau pour réviser tes flashcards J+1 ou importer un nouveau support dans **Ressources**.",
        citations: [],
        hasExternalInfo: false,
        mode,
      };
    }

    const lines = top.map((t) => {
      const sub = subjectMap.get(t.subjectId);
      return `• **${t.title}** (${sub?.shortName ?? "HSE"} · échéance \`${
        t.dueDate
      }\`, priorité ${t.priority === "high" ? "haute" : t.priority === "medium" ? "moyenne" : "basse"})`;
    });

    return {
      content: `Voici tes priorités issues de ton onglet **Tâches** (${pendingTasks.length} à faire au total) :\n\n${lines.join(
        "\n"
      )}\n\n💡 Conseil : lance le chronomètre sur la première tâche puis utilise **Flashcards** pour ancrer les points clés.`,
      citations: [],
      hasExternalInfo: false,
      mode,
    };
  }

  // Knowledge matches in Ressources
  if (matchedDocs.length > 0) {
    const parts: string[] = [];
    parts.push("D'après tes documents dans **Ressources** :");

    for (const { doc, folder } of matchedDocs) {
      const tag = folder ? `${doc.semester} · ${folder.code}` : doc.semester;
      parts.push(
        `\n📄 **${doc.title}** (\`${doc.fileName}\` — ${tag} · ${doc.docType})\n${
          doc.notes
            ? `• Résumé enregistré : ${doc.notes}`
            : "• Document présent dans ta bibliothèque hors-ligne."
        }${
          doc.keywords.length > 0
            ? `\n• Mots-clés : ${doc.keywords.map((k) => `#${k}`).join(" ")}`
            : ""
        }`
      );
    }

    if (matchedTasks.length > 0) {
      parts.push(
        `\n\n📌 **Tâches liées en attente** :\n${matchedTasks
          .map((t) => `• ${t.title} (pour le ${t.dueDate})`)
          .join("\n")}`
      );
    }

    let hasExternalInfo = false;
    let externalNote: string | undefined;

    if (/\b(fds|clp|hcl|acide|chimie|vlep|epi)\b/.test(q)) {
      hasExternalInfo = true;
      externalNote =
        "Rappel complémentaire hors de tes fiches : en laboratoire HSE, la VLEP-8h réglementaire en France du chlorure d'hydrogène (HCl) est fixée à 5 ppm (VLCT 15 min : 7,6 mg/m³, art. R4412-149 du Code du travail).";
      parts.push(`\n\n🌐 **Complément extérieur (hors de tes cours)** :\n${externalNote}`);
    } else if (/\b(droit|duerp|l4121|retrait|cse|employeur)\b/.test(q)) {
      hasExternalInfo = true;
      externalNote =
        "Complément extérieur : la mise à jour annuelle du DUERP n'est obligatoire que dans les entreprises d'au moins 11 salariés (art. R4121-2), mais reste exigée dès toute modification importante des conditions de travail.";
      parts.push(`\n\n🌐 **Complément extérieur (hors de tes cours)** :\n${externalNote}`);
    } else if (/\b(feu|incendie|extincteur|classe)\b/.test(q)) {
      hasExternalInfo = true;
      externalNote =
        "Complément extérieur : le Code du travail (art. R4227-29) impose au minimum 1 extincteur portatif à eau pulvérisée de 6 L pour 200 m² de plancher (au moins 1 par niveau).";
      parts.push(`\n\n🌐 **Complément extérieur (hors de tes cours)** :\n${externalNote}`);
    }

    return {
      content: parts.join("\n"),
      citations,
      hasExternalInfo,
      externalNote,
      mode,
    };
  }

  // No matching file in Ressources -> clearly state it comes from external knowledge
  const externalAnswer = /\b(bruit|db|acoustique|lex)\b/.test(q)
    ? "En acoustique au travail (Code du travail art. R4431-2) : seuil d'action inférieur = **80 dB(A)** (EPI à disposition), seuil supérieur = **85 dB(A)** (port obligatoire + signalisation), valeur limite d'exposition = **87 dB(A)** (avec atténuation EPI)."
    : /\b(iso|14001|pdca|environnement)\b/.test(q)
      ? "La norme **ISO 14001** repose sur le cycle **PDCA** (Plan-Do-Check-Act) pour le Système de Management Environnemental : identifier les aspects environnementaux significatifs (AES), maîtriser les impacts et assurer la veille réglementaire."
      : "Je n'ai trouvé aucun document correspondant dans ton onglet **Ressources**. En connaissance générale BUT HSE : pense à relier chaque risque identifié à une mesure de prévention primaire (suppression/substitution), collective (captage, carter), organisationnelle (formation, procédure) puis individuelle (EPI).";

  return {
    content: `ℹ️ Aucun fichier de ton onglet **Ressources** ne traite directement de cette question.\n\n🌐 **Réponse issue de connaissances extérieures (hors de tes cours)** :\n${externalAnswer}\n\n💡 Tu peux importer un PDF ou une photo de cours sur ce sujet dans **Ressources** pour que je le cite la prochaine fois.`,
    citations: [],
    hasExternalInfo: true,
    externalNote:
      "Réponse générée hors de tes documents locaux (aucun fichier source trouvé dans Ressources).",
    mode,
  };
}

export function runDemoTranscribeNotes(payload: {
  fileName: string;
  hint?: string;
  targetSemester: Semester;
  folders: ResourceFolder[];
  mode?: AiExecutionMode;
}): StructuredNoteSheet {
  const hay = norm(`${payload.fileName} ${payload.hint ?? ""}`);
  const semFolders = payload.folders.filter(
    (f) => f.semester === payload.targetSemester
  );

  let matchedFolder =
    semFolders.find((f) =>
      hay.includes(norm(f.code)) ||
      norm(f.name)
        .split(/\s+/)
        .some((w) => w.length >= 4 && hay.includes(w))
    ) ??
    semFolders[0] ??
    payload.folders[0];

  // Keyword override for realistic BUT HSE demo matching
  const pickByKeyword = (kw: string[]) =>
    payload.folders.find(
      (f) =>
        f.semester === payload.targetSemester &&
        kw.some((k) => norm(`${f.code} ${f.name}`).includes(k))
    );

  if (/chim|fds|clp|hcl|vlep|solvant|ac/.test(hay)) {
    matchedFolder = pickByKeyword(["chim", "toxico"]) ?? matchedFolder;
    return {
      suggestedTitle: "Fiche structurée — Risque chimique & VLEP",
      suggestedSemester: matchedFolder?.semester ?? payload.targetSemester,
      suggestedFolderId: matchedFolder?.id ?? "",
      suggestedDocType: "CM",
      keywords: ["chimie", "FDS", "VLEP", "CLP", "EPI"],
      summary:
        "Notes manuscrites remises au propre sur l'identification des dangers chimiques, le calcul d'exposition et la hiérarchie des moyens de prévention.",
      mode: payload.mode ?? "demo",
      sections: [
        {
          id: "sec-1",
          heading: "1. Identification du danger chimique",
          items: [
            {
              id: "i-1",
              text: "Relever les pictogrammes CLP (ex. SGH05 corrosif, SGH07 irritant, SGH08 CMR) et les mentions de danger H sur l'étiquette et la rubrique 2 de la FDS.",
              status: "verifie",
            },
            {
              id: "i-2",
              text: "Précision réglementaire : le règlement CLP (CE n° 1272/2008) impose également les mentions d'avertissement « Danger » ou « Attention » selon la catégorie.",
              status: "complete",
            },
          ],
        },
        {
          id: "sec-2",
          heading: "2. Évaluation de l'exposition (VLEP)",
          items: [
            {
              id: "i-3",
              text: "Comparer la concentration mesurée au poste à la VLEP-8h (exposition chronique) et à la VLCT-15 min (pics d'exposition).",
              status: "verifie",
            },
            {
              id: "i-4",
              text: "Formule complétée : indice d'exposition I = C_mesurée / VLEP ; la situation est jugée conforme si I < 1 (objectif < 0,1 pour marge de sécurité).",
              status: "complete",
            },
          ],
        },
        {
          id: "sec-3",
          heading: "3. Prévention technique & EPI",
          items: [
            {
              id: "i-5",
              text: "Prioriser la substitution (agent CMR) puis le captage à la source (sorbonne, aspiration localisée) avant les EPI.",
              status: "verifie",
            },
            {
              id: "i-6",
              text: "Stockage sur bac de rétention (capacité ≥ 100 % du plus grand contenant ou 50 % du volume total stocké) en séparant acides et bases.",
              status: "complete",
            },
          ],
        },
      ],
    };
  }

  if (/feu|incendi|extinct|secour|evac/.test(hay)) {
    matchedFolder = pickByKeyword(["incendi", "secours"]) ?? matchedFolder;
    return {
      suggestedTitle: "Fiche structurée — Prévention incendie & évacuation",
      suggestedSemester: matchedFolder?.semester ?? payload.targetSemester,
      suggestedFolderId: matchedFolder?.id ?? "",
      suggestedDocType: "TD",
      keywords: ["incendie", "triangle du feu", "extincteurs", "évacuation"],
      summary:
        "Notes remises au propre sur le mécanisme de combustion, le choix des extincteurs et l'organisation de l'évacuation.",
      mode: payload.mode ?? "demo",
      sections: [
        {
          id: "sec-1",
          heading: "1. Triangle du feu & modes d'extinction",
          items: [
            {
              id: "i-1",
              text: "3 éléments nécessaires : Combustible + Comburant (O2) + Énergie d'activation.",
              status: "verifie",
            },
            {
              id: "i-2",
              text: "Supprimer un côté éteint le feu : refroidissement (eau), étouffement (CO2/couverture), isolement/suppression du combustible (vanne gaz).",
              status: "complete",
            },
          ],
        },
        {
          id: "sec-2",
          heading: "2. Évacuation & consignes (ERP / Code du travail)",
          items: [
            {
              id: "i-3",
              text: "Rôle des guide-files et serre-files jusqu'au point de rassemblement extérieur.",
              status: "verifie",
            },
            {
              id: "i-4",
              text: "Exercices d'évacuation obligatoires tous les 6 mois (art. R4227-39 du Code du travail) avec consignation dans le registre de sécurité.",
              status: "complete",
            },
          ],
        },
      ],
    };
  }

  // Generic structured BUT HSE sheet (Droit / DUERP / Ergonomie / Environnement)
  matchedFolder =
    pickByKeyword(["duerp", "droit", "ergo", "env"]) ?? matchedFolder;
  return {
    suggestedTitle: payload.hint?.trim()
      ? `Fiche structurée — ${payload.hint.trim()}`
      : "Fiche structurée — Méthodologie DUERP & Prévention SST",
    suggestedSemester: matchedFolder?.semester ?? payload.targetSemester,
    suggestedFolderId: matchedFolder?.id ?? "",
    suggestedDocType: "CM",
    keywords: ["DUERP", "L4121-2", "prévention", "cotation"],
    summary:
      "Synthèse structurée issue de tes notes manuscrites avec distinction entre les éléments lus directement (« Vérifié ») et les précisions ajoutées (« Complété »).",
    mode: payload.mode ?? "demo",
    sections: [
      {
        id: "sec-1",
        heading: "1. Cadre réglementaire & objectifs",
        items: [
          {
            id: "i-1",
            text: "Obligation de sécurité de l'employeur et évaluation des risques par unité de travail (DUERP).",
            status: "verifie",
          },
          {
            id: "i-2",
            text: "Référence complète : articles L4121-1 à L4121-3 et R4121-1 du Code du travail (conservation 40 ans).",
            status: "complete",
          },
        ],
      },
      {
        id: "sec-2",
        heading: "2. Démarche d'analyse & cotation",
        items: [
          {
            id: "i-3",
            text: "Identifier le danger puis la situation dangereuse et l'événement déclencheur ; coter Gravité × Fréquence (ou Probabilité).",
            status: "verifie",
          },
          {
            id: "i-4",
            text: "Associer chaque risque prioritaire à un plan d'action daté avec pilote, coût estimé et suivi de l'efficacité.",
            status: "complete",
          },
        ],
      },
    ],
  };
}

export function buildMindMapFromText(
  title: string,
  text: string
): MindMapNode {
  const palette = ["#007AFF", "#34C759", "#FF9500", "#AF52DE", "#FF3B30", "#30B0C7"];
  const rawLines = text
    .split(/\n+/)
    .map((l) => l.replace(/^[•\-*#\d.)\s]+/, "").trim())
    .filter((l) => l.length >= 6);

  // Extract 4–6 meaningful branches
  const branchCandidates = rawLines.slice(0, 6);
  if (branchCandidates.length === 0) {
    branchCandidates.push(
      "Notions clés",
      "Cadre réglementaire",
      "Évaluation des risques",
      "Mesures de prévention"
    );
  }

  const rootX = 420;
  const rootY = 260;
  const count = branchCandidates.length;

  const children: MindMapNode[] = branchCandidates.map((line, i) => {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    const bx = Math.round(rootX + Math.cos(angle) * 235);
    const by = Math.round(rootY + Math.sin(angle) * 165);
    const color = palette[i % palette.length];

    const parts = line
      .split(/[:·,—–-]/)
      .map((p) => p.trim())
      .filter((p) => p.length >= 3);

    const branchLabel = (parts[0] || line).slice(0, 38);
    const subTexts =
      parts.length > 1
        ? parts.slice(1, 3)
        : rawLines
            .slice(6 + i * 2, 6 + i * 2 + 2)
            .map((s) => s.slice(0, 36));

    const subChildren: MindMapNode[] = subTexts.map((sub, j) => {
      const subAngle = angle + (j === 0 ? -0.28 : 0.28);
      return {
        id: `n-${i}-${j}-${Date.now()}`,
        label: sub.slice(0, 40),
        color,
        x: Math.round(bx + Math.cos(subAngle) * 165),
        y: Math.round(by + Math.sin(subAngle) * 105),
        children: [],
      };
    });

    return {
      id: `b-${i}-${Date.now()}`,
      label: branchLabel,
      color,
      x: bx,
      y: by,
      children: subChildren,
    };
  });

  return {
    id: `root-${Date.now()}`,
    label: title.slice(0, 42),
    color: "#5856D6",
    x: rootX,
    y: rootY,
    children,
  };
}

export function runDemoGenerateFlashcards(payload: {
  sourceTitle: string;
  sourceFileName?: string;
  sourceNotes?: string;
  subjectId: string;
  todayKey: string;
}): Flashcard[] {
  const nowIso = new Date().toISOString();
  const baseTitle = payload.sourceTitle;

  return [
    {
      id: `fc-gen-1-${Date.now()}`,
      front: `Quel est l'objectif principal abordé dans « ${baseTitle} » ?`,
      back:
        payload.sourceNotes ||
        `Maîtriser les notions clés de ${baseTitle} et savoir les appliquer à une situation de prévention HSE en entreprise.`,
      subjectId: payload.subjectId,
      sourceDocName: payload.sourceFileName,
      intervalIndex: 0,
      nextReviewDate: payload.todayKey,
      repetitions: 0,
      createdAt: nowIso,
    },
    {
      id: `fc-gen-2-${Date.now() + 1}`,
      front: `Quels points de vigilance ou obligations vérifier en priorité sur « ${baseTitle} » ?`,
      back: "1) Identifier le danger à la source · 2) Vérifier les seuils / références réglementaires · 3) Mettre en place une prévention collective avant les EPI.",
      subjectId: payload.subjectId,
      sourceDocName: payload.sourceFileName,
      intervalIndex: 0,
      nextReviewDate: payload.todayKey,
      repetitions: 0,
      createdAt: nowIso,
    },
  ];
}

export function runDemoGenerateExamQuestions(
  subjectId?: string
): ExamQuestion[] {
  // Return shuffled subset of HSE exam questions (prioritizing subject if chosen)
  const base: ExamQuestion[] = [
    {
      id: `dyn-1-${Date.now()}`,
      question:
        "En prévention HSE, quel est l'ordre décroissant de priorité des mesures de maîtrise des risques ?",
      options: [
        "EPI → Signalisation → Suppression du danger",
        "Suppression/Substitution → Protection collective → Organisation/Formation → EPI",
        "Formation → EPI → Protection collective",
        "Consigne écrite → EPI → Captage à la source",
      ],
      correctIndex: 1,
      explanation:
        "Selon l'art. L4121-2, on combat le risque à la source et on privilégie la protection collective sur la protection individuelle.",
      subjectId: subjectId || "droit",
      sourceDocName: "annales-droit-sst-s1.pdf",
    },
    {
      id: `dyn-2-${Date.now()}`,
      question:
        "À quoi sert le droit d'alerte et de retrait (art. L4131-1 du Code du travail) ?",
      options: [
        "À quitter son poste en cas d'horaires supplémentaires",
        "À se retirer d'une situation présentant un danger grave et imminent pour sa vie ou sa santé",
        "À refuser toute formation à la sécurité",
        "À modifier seul le DUERP de l'entreprise",
      ],
      correctIndex: 1,
      explanation:
        "Le salarié doit alerter immédiatement l'employeur et peut se retirer s'il a un motif raisonnable de penser qu'il existe un danger grave et imminent.",
      subjectId: "droit",
      sourceDocName: "annales-droit-sst-s1.pdf",
    },
  ];
  return base;
}

export function runDemoGroceryPhotoPlan(payload: {
  fileName: string;
  hint?: string;
  pantryItems: PantryItem[];
  mode?: AiExecutionMode;
}): GroceryPlanResult {
  const hay = norm(`${payload.fileName} ${payload.hint ?? ""}`);
  const isVeggie = /veg|legum|tofu|lentil|salade/.test(hay);

  const detectedItems: DetectedGroceryItem[] = isVeggie
    ? [
        { name: "Lentilles corail", quantity: 500, unit: "g", category: "Épicerie" },
        { name: "Courgettes", quantity: 3, unit: "pièces", category: "Légumes & Fruits" },
        { name: "Pois chiches", quantity: 2, unit: "boîtes", category: "Épicerie" },
        { name: "Yaourts nature", quantity: 4, unit: "pièces", category: "Frais" },
        { name: "Feta", quantity: 150, unit: "g", category: "Frais" },
      ]
    : [
        { name: "Filets de dinde", quantity: 400, unit: "g", category: "Frais" },
        { name: "Brocolis", quantity: 1, unit: "pièce", category: "Légumes & Fruits" },
        { name: "Tomates cerises", quantity: 250, unit: "g", category: "Légumes & Fruits" },
        { name: "Crème légère 15 %", quantity: 20, unit: "cl", category: "Frais" },
        { name: "Gnocchi à poêler", quantity: 500, unit: "g", category: "Frais" },
      ];

  const meals: WeeklyMeal[] = isVeggie
    ? [
        {
          id: `m-${Date.now()}-1`,
          dayLabel: "Lundi",
          title: "Dahl express de lentilles corail & coulis tomate",
          prepMinutes: 20,
          calories: 560,
          macros: { proteinG: 26, carbsG: 84, fatG: 10 },
          estimatedCostEur: 1.85,
          ingredients: ["Lentilles corail", "Coulis de tomate", "Riz basmati"],
        },
        {
          id: `m-${Date.now()}-2`,
          dayLabel: "Mardi",
          title: "Poêlée courgettes, pois chiches & feta",
          prepMinutes: 15,
          calories: 510,
          macros: { proteinG: 23, carbsG: 52, fatG: 21 },
          estimatedCostEur: 2.35,
          ingredients: ["Courgettes", "Pois chiches", "Feta"],
        },
        {
          id: `m-${Date.now()}-3`,
          dayLabel: "Mercredi",
          title: "Pennes gratinées aux courgettes",
          prepMinutes: 20,
          calories: 585,
          macros: { proteinG: 21, carbsG: 80, fatG: 18 },
          estimatedCostEur: 2.05,
          ingredients: ["Pâtes penne", "Courgettes", "Feta"],
        },
        {
          id: `m-${Date.now()}-4`,
          dayLabel: "Jeudi",
          title: "Buddha bowl riz, pois chiches rôtis & carottes",
          prepMinutes: 18,
          calories: 545,
          macros: { proteinG: 19, carbsG: 78, fatG: 16 },
          estimatedCostEur: 2.1,
          ingredients: ["Riz basmati", "Pois chiches", "Carottes"],
        },
        {
          id: `m-${Date.now()}-5`,
          dayLabel: "Vendredi",
          title: "Omelette herbes & yaourt salé aux courgettes",
          prepMinutes: 12,
          calories: 440,
          macros: { proteinG: 25, carbsG: 20, fatG: 28 },
          estimatedCostEur: 1.9,
          ingredients: ["Œufs plein air", "Courgettes", "Yaourts nature"],
        },
      ]
    : [
        {
          id: `m-${Date.now()}-1`,
          dayLabel: "Lundi",
          title: "Gnocchi poêlés, dinde à la crème & tomates cerises",
          prepMinutes: 15,
          calories: 640,
          macros: { proteinG: 38, carbsG: 72, fatG: 21 },
          estimatedCostEur: 3.15,
          ingredients: ["Gnocchi à poêler", "Filets de dinde", "Crème légère 15 %", "Tomates cerises"],
        },
        {
          id: `m-${Date.now()}-2`,
          dayLabel: "Mardi",
          title: "Riz basmati, dinde sautée & fleurettes de brocoli",
          prepMinutes: 18,
          calories: 570,
          macros: { proteinG: 40, carbsG: 69, fatG: 12 },
          estimatedCostEur: 2.95,
          ingredients: ["Riz basmati", "Filets de dinde", "Brocolis"],
        },
        {
          id: `m-${Date.now()}-3`,
          dayLabel: "Mercredi",
          title: "Penne crémeuses aux brocolis & œuf mollet",
          prepMinutes: 16,
          calories: 590,
          macros: { proteinG: 24, carbsG: 76, fatG: 19 },
          estimatedCostEur: 2.15,
          ingredients: ["Pâtes penne", "Brocolis", "Œufs plein air", "Crème légère 15 %"],
        },
        {
          id: `m-${Date.now()}-4`,
          dayLabel: "Jeudi",
          title: "Poêlée de poulet, carottes & coulis tomate",
          prepMinutes: 20,
          calories: 530,
          macros: { proteinG: 37, carbsG: 48, fatG: 18 },
          estimatedCostEur: 2.8,
          ingredients: ["Escalopes de poulet", "Carottes", "Coulis de tomate"],
        },
        {
          id: `m-${Date.now()}-5`,
          dayLabel: "Vendredi",
          title: "Omelette tomates cerises & gnocchi croustillants",
          prepMinutes: 14,
          calories: 545,
          macros: { proteinG: 25, carbsG: 56, fatG: 23 },
          estimatedCostEur: 2.4,
          ingredients: ["Œufs plein air", "Tomates cerises", "Gnocchi à poêler"],
        },
      ];

  const availableNote = payload.pantryItems.filter((p) => p.status !== "epuise").length;
  void availableNote;

  return {
    id: `plan-photo-${Date.now()}`,
    sourceMode: "photo",
    storeLabel: payload.hint?.trim() || "Photo de courses",
    detectedTotalCostEur: isVeggie ? 21.6 : 26.8,
    detectedItems,
    meals,
    mode: payload.mode ?? "demo",
    createdAt: new Date().toISOString(),
  };
}

export function runDemoReverseMealPlan(payload: {
  budgetEur: number;
  store: string;
  cravings: string;
  pantryItems: PantryItem[];
  mode?: AiExecutionMode;
}): GroceryPlanResult {
  const safeBudget = Math.max(10, Number(payload.budgetEur) || 30);
  const store = payload.store.trim() || "Lidl";
  const hay = norm(payload.cravings);
  const isVeggie = /veg|vege|sans viande|tofu|legum/.test(hay);

  const rawItems: Array<Omit<ShoppingListItem, "id" | "checked">> = isVeggie
    ? [
        { name: "Lentilles corail (500 g)", quantityLabel: "500 g", estimatedPriceEur: 2.1, category: "Épicerie" },
        { name: "Pois chiches en bocal", quantityLabel: "2 bocaux", estimatedPriceEur: 2.4, category: "Épicerie" },
        { name: "Tofu nature bio", quantityLabel: "200 g", estimatedPriceEur: 2.6, category: "Frais" },
        { name: "Courgettes & poivrons", quantityLabel: "1 kg", estimatedPriceEur: 3.4, category: "Légumes & Fruits" },
        { name: "Lait de coco", quantityLabel: "400 ml", estimatedPriceEur: 1.75, category: "Épicerie" },
        { name: "Fromage râpé emmental", quantityLabel: "200 g", estimatedPriceEur: 2.25, category: "Frais" },
        { name: "Bananes & pommes", quantityLabel: "1,2 kg", estimatedPriceEur: 2.8, category: "Légumes & Fruits" },
      ]
    : [
        { name: "Aiguillettes de poulet", quantityLabel: "500 g", estimatedPriceEur: 5.4, category: "Frais" },
        { name: "Steaks hachés 5 % (x4)", quantityLabel: "400 g", estimatedPriceEur: 4.9, category: "Surgelés" },
        { name: "Brocolis & haricots verts", quantityLabel: "1 kg", estimatedPriceEur: 2.95, category: "Surgelés" },
        { name: "Crème fraîche légère", quantityLabel: "20 cl", estimatedPriceEur: 1.15, category: "Frais" },
        { name: "Fromage râpé emmental", quantityLabel: "200 g", estimatedPriceEur: 2.15, category: "Frais" },
        { name: "Wraps de blé complet (x6)", quantityLabel: "1 paquet", estimatedPriceEur: 1.85, category: "Épicerie" },
        { name: "Pommes & bananes", quantityLabel: "1,2 kg", estimatedPriceEur: 2.7, category: "Légumes & Fruits" },
      ];

  // Scale prices smoothly if budget is tight or higher
  const baseSum = rawItems.reduce((s, i) => s + i.estimatedPriceEur, 0);
  const scale = safeBudget < baseSum ? (safeBudget * 0.88) / baseSum : 1;

  const shoppingList: ShoppingListItem[] = rawItems.map((it, idx) => ({
    id: `sl-${Date.now()}-${idx}`,
    name: it.name,
    quantityLabel: it.quantityLabel,
    estimatedPriceEur: Number((it.estimatedPriceEur * scale).toFixed(2)),
    category: it.category,
    checked: false,
  }));

  const totalCost = Number(
    shoppingList.reduce((s, i) => s + i.estimatedPriceEur, 0).toFixed(2)
  );

  const meals: WeeklyMeal[] = isVeggie
    ? [
        {
          id: `rm-${Date.now()}-1`,
          dayLabel: "Lundi",
          title: "Curry express lentilles corail & lait de coco",
          prepMinutes: 20,
          calories: 590,
          macros: { proteinG: 24, carbsG: 78, fatG: 19 },
          estimatedCostEur: 2.15,
          ingredients: ["Lentilles corail (500 g)", "Lait de coco", "Riz basmati"],
        },
        {
          id: `rm-${Date.now()}-2`,
          dayLabel: "Mardi",
          title: "Wok tofu grillé, légumes & riz basmati",
          prepMinutes: 16,
          calories: 550,
          macros: { proteinG: 27, carbsG: 66, fatG: 18 },
          estimatedCostEur: 2.45,
          ingredients: ["Tofu nature bio", "Courgettes & poivrons", "Riz basmati"],
        },
        {
          id: `rm-${Date.now()}-3`,
          dayLabel: "Mercredi",
          title: "Penne gratinées tomate, pois chiches & emmental",
          prepMinutes: 18,
          calories: 620,
          macros: { proteinG: 25, carbsG: 82, fatG: 19 },
          estimatedCostEur: 2.1,
          ingredients: ["Pâtes penne", "Coulis de tomate", "Pois chiches en bocal", "Fromage râpé emmental"],
        },
        {
          id: `rm-${Date.now()}-4`,
          dayLabel: "Jeudi",
          title: "Omelette poivrons-courgettes & salade",
          prepMinutes: 14,
          calories: 470,
          macros: { proteinG: 23, carbsG: 22, fatG: 31 },
          estimatedCostEur: 1.95,
          ingredients: ["Œufs plein air", "Courgettes & poivrons"],
        },
        {
          id: `rm-${Date.now()}-5`,
          dayLabel: "Vendredi",
          title: "Bowl protéiné pois chiches, riz & carottes",
          prepMinutes: 15,
          calories: 540,
          macros: { proteinG: 20, carbsG: 80, fatG: 14 },
          estimatedCostEur: 1.85,
          ingredients: ["Pois chiches en bocal", "Riz basmati", "Carottes"],
        },
      ]
    : [
        {
          id: `rm-${Date.now()}-1`,
          dayLabel: "Lundi",
          title: "Wraps poulet grillé, carottes & sauce crème",
          prepMinutes: 12,
          calories: 560,
          macros: { proteinG: 37, carbsG: 54, fatG: 19 },
          estimatedCostEur: 2.9,
          ingredients: ["Wraps de blé complet (x6)", "Aiguillettes de poulet", "Carottes", "Crème fraîche légère"],
        },
        {
          id: `rm-${Date.now()}-2`,
          dayLabel: "Mardi",
          title: "Steak haché 5 %, riz & haricots verts persillés",
          prepMinutes: 15,
          calories: 580,
          macros: { proteinG: 38, carbsG: 65, fatG: 16 },
          estimatedCostEur: 3.1,
          ingredients: ["Steaks hachés 5 % (x4)", "Riz basmati", "Brocolis & haricots verts"],
        },
        {
          id: `rm-${Date.now()}-3`,
          dayLabel: "Mercredi",
          title: "Penne poulet, crème légère & brocolis",
          prepMinutes: 18,
          calories: 635,
          macros: { proteinG: 41, carbsG: 72, fatG: 18 },
          estimatedCostEur: 3.05,
          ingredients: ["Pâtes penne", "Aiguillettes de poulet", "Crème fraîche légère", "Brocolis & haricots verts"],
        },
        {
          id: `rm-${Date.now()}-4`,
          dayLabel: "Jeudi",
          title: "Chili express bœuf, coulis tomate & riz",
          prepMinutes: 20,
          calories: 610,
          macros: { proteinG: 35, carbsG: 76, fatG: 16 },
          estimatedCostEur: 2.95,
          ingredients: ["Steaks hachés 5 % (x4)", "Coulis de tomate", "Riz basmati"],
        },
        {
          id: `rm-${Date.now()}-5`,
          dayLabel: "Vendredi",
          title: "Quesadillas œufs, fromage râpé & salade",
          prepMinutes: 10,
          calories: 520,
          macros: { proteinG: 28, carbsG: 44, fatG: 24 },
          estimatedCostEur: 2.2,
          ingredients: ["Wraps de blé complet (x6)", "Œufs plein air", "Fromage râpé emmental"],
        },
      ];

  return {
    id: `plan-rev-${Date.now()}`,
    sourceMode: "reverse",
    storeLabel: store,
    budgetTargetEur: safeBudget,
    detectedTotalCostEur: totalCost,
    shoppingList,
    meals,
    mode: payload.mode ?? "demo",
    createdAt: new Date().toISOString(),
  };
}

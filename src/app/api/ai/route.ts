import { NextResponse } from "next/server";
import {
  buildMindMapFromText,
  runDemoChat,
  runDemoGenerateExamQuestions,
  runDemoGenerateFlashcards,
  runDemoGroceryPhotoPlan,
  runDemoReverseMealPlan,
  runDemoTranscribeNotes,
  type AiContextPayload,
} from "@/lib/aiDemo";
import type {
  AiCitation,
  DetectedGroceryItem,
  ExamQuestion,
  Flashcard,
  MindMapNode,
  PantryItem,
  ResourceFolder,
  Semester,
  ShoppingListItem,
  StructuredNoteSheet,
  WeeklyMeal,
} from "@/lib/types";

type ServerProvider =
  | { kind: "openai"; apiKey: string; baseUrl: string; model: string }
  | { kind: "gemini"; apiKey: string; model: string }
  | { kind: "demo" };

function resolveServerProvider(): ServerProvider {
  const openAiKey =
    process.env.AI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();
  if (openAiKey) {
    return {
      kind: "openai",
      apiKey: openAiKey,
      baseUrl: (
        process.env.AI_API_BASE_URL?.trim() || "https://api.openai.com/v1"
      ).replace(/\/+$/, ""),
      model: process.env.AI_MODEL?.trim() || "gpt-4o-mini",
    };
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    return {
      kind: "gemini",
      apiKey: geminiKey,
      model: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
    };
  }

  return { kind: "demo" };
}

async function callLlmText(
  provider: Exclude<ServerProvider, { kind: "demo" }>,
  options: {
    systemPrompt: string;
    userText: string;
    imageDataUrl?: string;
    jsonMode?: boolean;
  }
): Promise<string> {
  if (provider.kind === "openai") {
    const userContent = options.imageDataUrl
      ? [
          { type: "text", text: options.userText },
          { type: "image_url", image_url: { url: options.imageDataUrl } },
        ]
      : options.userText;

    const res = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify({
        model: provider.model,
        temperature: 0.3,
        ...(options.jsonMode
          ? { response_format: { type: "json_object" } }
          : {}),
        messages: [
          { role: "system", content: options.systemPrompt },
          { role: "user", content: userContent },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`OpenAI upstream error (${res.status})`);
    }
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = json.choices?.[0]?.message?.content;
    if (!content) throw new Error("Empty OpenAI response");
    return content;
  }

  // Google Gemini REST API
  const parts: Array<Record<string, unknown>> = [{ text: options.userText }];
  if (options.imageDataUrl) {
    const m = options.imageDataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (m) {
      parts.push({
        inline_data: {
          mime_type: m[1],
          data: m[2],
        },
      });
    }
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    provider.model
  )}:generateContent?key=${encodeURIComponent(provider.apiKey)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: options.systemPrompt }],
      },
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: 0.3,
        ...(options.jsonMode
          ? { responseMimeType: "application/json" }
          : {}),
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini upstream error (${res.status})`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Empty Gemini response");
  return text;
}

function safeParseJson<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  return JSON.parse(cleaned) as T;
}

export async function GET() {
  const provider = resolveServerProvider();
  return NextResponse.json({
    configured: provider.kind !== "demo",
    mode: provider.kind === "demo" ? "demo" : "live",
    provider:
      provider.kind === "openai"
        ? "API Compatible OpenAI"
        : provider.kind === "gemini"
          ? "Google Gemini"
          : "Mode Démonstration local",
  });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Requête JSON invalide" },
      { status: 400 }
    );
  }

  const action = String(body.action ?? "");
  const provider = resolveServerProvider();

  if (action === "chat") {
    const message = String(body.message ?? "").trim();
    const context = (body.context ?? {
      tasks: [],
      documents: [],
      folders: [],
      subjects: [],
    }) as AiContextPayload;

    if (!message) {
      return NextResponse.json(
        { error: "Le message est vide." },
        { status: 400 }
      );
    }

    if (provider.kind === "demo") {
      return NextResponse.json(runDemoChat(message, context, "demo"));
    }

    try {
      const systemPrompt = `Tu es l'assistant pédagogique d'une étudiante en BUT HSE (Hygiène, Sécurité, Environnement) à l'Université Lyon 2.
Règles impératives :
1. Donne la PRIORITÉ ABSOLUE aux informations présentes dans les documents de l'onglet Ressources et aux tâches fournies dans le contexte JSON.
2. Cite explicitement le nom exact du fichier source (ex: memo-fds-clp-hcl.pdf) dans "citations" dès que tu t'appuies sur un document.
3. Si une information ne provient pas des documents de l'étudiante (connaissance générale HSE / Code du travail), mets "hasExternalInfo": true et indique clairement dans la réponse et dans "externalNote" ce qui vient de l'extérieur.
4. Réponds en français clair, structuré et concis au format JSON strict :
{
  "content": "texte markdown concis",
  "citations": [{"fileName": "...", "title": "...", "docId": "...", "folderCode": "..."}],
  "hasExternalInfo": false,
  "externalNote": ""
}`;

      const userText = `Contexte local de l'étudiante :\n${JSON.stringify(
        context
      )}\n\nQuestion : ${message}`;

      const raw = await callLlmText(provider, {
        systemPrompt,
        userText,
        jsonMode: true,
      });
      const parsed = safeParseJson<{
        content: string;
        citations?: AiCitation[];
        hasExternalInfo?: boolean;
        externalNote?: string;
      }>(raw);

      return NextResponse.json({
        content: parsed.content,
        citations: parsed.citations ?? [],
        hasExternalInfo: Boolean(parsed.hasExternalInfo),
        externalNote: parsed.externalNote || undefined,
        mode: "live",
      });
    } catch {
      return NextResponse.json(runDemoChat(message, context, "demo"));
    }
  }

  if (action === "transcribe-notes") {
    const fileName = String(body.fileName ?? "notes-manuscrites.jpg");
    const hint = body.hint ? String(body.hint) : undefined;
    const targetSemester = (body.targetSemester ?? "S1") as Semester;
    const folders = (body.folders ?? []) as ResourceFolder[];
    const imageDataUrl = body.imageDataUrl ? String(body.imageDataUrl) : undefined;

    if (provider.kind === "demo" || !imageDataUrl) {
      return NextResponse.json(
        runDemoTranscribeNotes({
          fileName,
          hint,
          targetSemester,
          folders,
          mode: "demo",
        })
      );
    }

    try {
      const systemPrompt = `Tu remets au propre des notes manuscrites d'une étudiante en BUT HSE Lyon 2 à partir d'une photo.
Règles impératives :
- Distingue CHAQUE point extrait avec "status": "verifie" (lisible directement sur la photo) ou "complete" (ajouté/complété par toi pour clarifier un terme, une formule ou un article du Code du travail).
- Choisis le "suggestedFolderId" le plus pertinent parmi la liste des dossiers fournie.
- Réponds uniquement en JSON strict :
{
  "suggestedTitle": "...",
  "suggestedSemester": "S1",
  "suggestedFolderId": "...",
  "suggestedDocType": "CM" | "TD" | "TP" | "Annales",
  "keywords": ["mot1", "mot2"],
  "summary": "...",
  "sections": [
    {
      "id": "sec-1",
      "heading": "1. ...",
      "items": [{"id": "i-1", "text": "...", "status": "verifie"}]
    }
  ]
}`;

      const userText = `Semestre cible : ${targetSemester}\nIndication de l'étudiante : ${
        hint || "Aucune"
      }\nDossiers disponibles : ${JSON.stringify(
        folders.map((f) => ({
          id: f.id,
          semester: f.semester,
          code: f.code,
          name: f.name,
        }))
      )}`;

      const raw = await callLlmText(provider, {
        systemPrompt,
        userText,
        imageDataUrl,
        jsonMode: true,
      });

      const parsed = safeParseJson<Omit<StructuredNoteSheet, "mode">>(raw);
      return NextResponse.json({
        ...parsed,
        mode: "live",
      });
    } catch {
      return NextResponse.json(
        runDemoTranscribeNotes({
          fileName,
          hint,
          targetSemester,
          folders,
          mode: "demo",
        })
      );
    }
  }

  if (action === "mindmap") {
    const sourceTitle = String(body.sourceTitle ?? "Notion BUT HSE");
    const sourceContent = String(body.sourceContent ?? "");

    if (provider.kind === "demo") {
      return NextResponse.json({
        root: buildMindMapFromText(sourceTitle, sourceContent),
        mode: "demo",
      });
    }

    try {
      const systemPrompt = `Transforme le contenu fourni en carte mentale hiérarchique claire pour une étudiante BUT HSE.
Retourne uniquement du JSON strict :
{
  "root": {
    "id": "root",
    "label": "Titre court",
    "color": "#5856D6",
    "x": 420,
    "y": 260,
    "children": [
      {
        "id": "b1",
        "label": "Branche 1",
        "color": "#007AFF",
        "x": 160,
        "y": 130,
        "children": [
          {"id": "b1-1", "label": "Sous-idée", "color": "#007AFF", "x": 40, "y": 70, "children": []}
        ]
      }
    ]
  }
}
Place 4 à 6 branches bien réparties autour de (420, 260) dans un espace x:[30..820], y:[40..480].`;

      const raw = await callLlmText(provider, {
        systemPrompt,
        userText: `Titre : ${sourceTitle}\nContenu :\n${sourceContent}`,
        jsonMode: true,
      });

      const parsed = safeParseJson<{ root: MindMapNode }>(raw);
      return NextResponse.json({
        root: parsed.root,
        mode: "live",
      });
    } catch {
      return NextResponse.json({
        root: buildMindMapFromText(sourceTitle, sourceContent),
        mode: "demo",
      });
    }
  }

  if (action === "generate-study") {
    const studyType = String(body.studyType ?? "flashcards");
    const sourceTitle = String(body.sourceTitle ?? "Cours BUT HSE");
    const sourceFileName = body.sourceFileName
      ? String(body.sourceFileName)
      : undefined;
    const sourceNotes = body.sourceNotes ? String(body.sourceNotes) : undefined;
    const subjectId = String(body.subjectId ?? "droit");
    const todayKey = String(body.todayKey ?? "2026-12-27");

    if (provider.kind === "demo") {
      if (studyType === "exam") {
        return NextResponse.json({
          questions: runDemoGenerateExamQuestions(subjectId),
          mode: "demo",
        });
      }
      return NextResponse.json({
        flashcards: runDemoGenerateFlashcards({
          sourceTitle,
          sourceFileName,
          sourceNotes,
          subjectId,
          todayKey,
        }),
        mode: "demo",
      });
    }

    try {
      if (studyType === "exam") {
        const systemPrompt = `Génère 3 questions QCM niveau BUT HSE (Université Lyon 2) basées sur la ressource fournie.
Retourne uniquement du JSON strict :
{
  "questions": [
    {
      "id": "q-1",
      "question": "...",
      "options": ["A", "B", "C", "D"],
      "correctIndex": 0,
      "explanation": "...",
      "subjectId": "${subjectId}",
      "sourceDocName": "${sourceFileName ?? ""}"
    }
  ]
}`;
        const raw = await callLlmText(provider, {
          systemPrompt,
          userText: `Document : ${sourceTitle} (${sourceFileName ?? ""})\nNotes : ${
            sourceNotes ?? ""
          }`,
          jsonMode: true,
        });
        const parsed = safeParseJson<{ questions: ExamQuestion[] }>(raw);
        return NextResponse.json({
          questions: parsed.questions ?? [],
          mode: "live",
        });
      }

      const systemPrompt = `Génère 3 flashcards de révision BUT HSE (recto question précise, verso réponse concise) à partir du document fourni.
Retourne uniquement du JSON strict :
{
  "flashcards": [
    { "front": "...", "back": "..." }
  ]
}`;
      const raw = await callLlmText(provider, {
        systemPrompt,
        userText: `Document : ${sourceTitle} (${sourceFileName ?? ""})\nNotes : ${
          sourceNotes ?? ""
        }`,
        jsonMode: true,
      });
      const parsed = safeParseJson<{
        flashcards: Array<{ front: string; back: string }>;
      }>(raw);

      const nowIso = new Date().toISOString();
      const cards: Flashcard[] = (parsed.flashcards ?? []).map((c, idx) => ({
        id: `fc-ai-${Date.now()}-${idx}`,
        front: c.front,
        back: c.back,
        subjectId,
        sourceDocName: sourceFileName,
        intervalIndex: 0,
        nextReviewDate: todayKey,
        repetitions: 0,
        createdAt: nowIso,
      }));

      return NextResponse.json({ flashcards: cards, mode: "live" });
    } catch {
      if (studyType === "exam") {
        return NextResponse.json({
          questions: runDemoGenerateExamQuestions(subjectId),
          mode: "demo",
        });
      }
      return NextResponse.json({
        flashcards: runDemoGenerateFlashcards({
          sourceTitle,
          sourceFileName,
          sourceNotes,
          subjectId,
          todayKey,
        }),
        mode: "demo",
      });
    }
  }

  if (action === "grocery-photo") {
    const fileName = String(body.fileName ?? "courses.jpg");
    const hint = body.hint ? String(body.hint) : undefined;
    const imageDataUrl = body.imageDataUrl ? String(body.imageDataUrl) : undefined;
    const pantryItems = (body.pantryItems ?? []) as PantryItem[];

    if (provider.kind === "demo" || !imageDataUrl) {
      return NextResponse.json(
        runDemoGroceryPhotoPlan({
          fileName,
          hint,
          pantryItems,
          mode: "demo",
        })
      );
    }

    try {
      const systemPrompt = `Tu es nutritionniste et coach budget pour une étudiante à Lyon.
À partir de la photo de courses / ticket de caisse / frigo compressée :
1. Liste les produits détectés ("detectedItems").
2. Estime le coût total des courses ("detectedTotalCostEur").
3. Propose 5 repas rapides de la semaine (Lundi à Vendredi) adaptés à un budget étudiant avec calories, macros (proteinG, carbsG, fatG) et coût estimé par repas ("estimatedCostEur"), en utilisant en priorité les articles de la photo et le placard existant.
Réponds uniquement en JSON strict :
{
  "storeLabel": "...",
  "detectedTotalCostEur": 28.5,
  "detectedItems": [{"name": "...", "quantity": 1, "unit": "pièce", "category": "Frais" | "Épicerie" | "Légumes & Fruits" | "Surgelés" | "Boissons"}],
  "meals": [{"id": "m-1", "dayLabel": "Lundi", "title": "...", "prepMinutes": 15, "calories": 580, "macros": {"proteinG": 32, "carbsG": 65, "fatG": 18}, "estimatedCostEur": 2.8, "ingredients": ["..."]}]
}`;

      const userText = `Indication : ${hint || "Aucune"}\nPlacard actuel : ${JSON.stringify(
        pantryItems.map((p) => `${p.name} (${p.quantity} ${p.unit}, ${p.status})`)
      )}`;

      const raw = await callLlmText(provider, {
        systemPrompt,
        userText,
        imageDataUrl,
        jsonMode: true,
      });

      const parsed = safeParseJson<{
        storeLabel?: string;
        detectedTotalCostEur: number;
        detectedItems: DetectedGroceryItem[];
        meals: WeeklyMeal[];
      }>(raw);

      return NextResponse.json({
        id: `plan-photo-${Date.now()}`,
        sourceMode: "photo",
        storeLabel: parsed.storeLabel || hint || "Photo de courses",
        detectedTotalCostEur: Number(parsed.detectedTotalCostEur) || 25,
        detectedItems: parsed.detectedItems ?? [],
        meals: parsed.meals ?? [],
        mode: "live",
        createdAt: new Date().toISOString(),
      });
    } catch {
      return NextResponse.json(
        runDemoGroceryPhotoPlan({
          fileName,
          hint,
          pantryItems,
          mode: "demo",
        })
      );
    }
  }

  if (action === "reverse-meal-plan") {
    const budgetEur = Number(body.budgetEur) || 30;
    const store = String(body.store ?? "Lidl");
    const cravings = String(body.cravings ?? "");
    const pantryItems = (body.pantryItems ?? []) as PantryItem[];

    if (provider.kind === "demo") {
      return NextResponse.json(
        runDemoReverseMealPlan({
          budgetEur,
          store,
          cravings,
          pantryItems,
          mode: "demo",
        })
      );
    }

    try {
      const systemPrompt = `Tu crées une liste de courses optimisée et 5 menus de la semaine pour une étudiante à Lyon.
Contraintes :
- Le total de la liste de courses ("detectedTotalCostEur") doit respecter au mieux le budget cible (${budgetEur} €) dans l'enseigne ${store}.
- Intègre les envies de l'étudiante et utilise ce qui reste déjà dans son placard.
- Chaque repas doit contenir : dayLabel, title, prepMinutes, calories, macros (proteinG, carbsG, fatG), estimatedCostEur, ingredients.
Réponds uniquement en JSON strict :
{
  "detectedTotalCostEur": 27.4,
  "shoppingList": [{"id": "sl-1", "name": "...", "quantityLabel": "500 g", "estimatedPriceEur": 2.4, "category": "Frais" | "Épicerie" | "Légumes & Fruits" | "Surgelés" | "Boissons", "checked": false}],
  "meals": [{"id": "rm-1", "dayLabel": "Lundi", "title": "...", "prepMinutes": 15, "calories": 560, "macros": {"proteinG": 30, "carbsG": 64, "fatG": 16}, "estimatedCostEur": 2.5, "ingredients": ["..."]}]
}`;

      const userText = `Budget : ${budgetEur} €\nMagasin : ${store}\nEnvies : ${
        cravings || "Rapide et équilibré"
      }\nPlacard actuel : ${JSON.stringify(
        pantryItems.map((p) => `${p.name} (${p.quantity} ${p.unit}, ${p.status})`)
      )}`;

      const raw = await callLlmText(provider, {
        systemPrompt,
        userText,
        jsonMode: true,
      });

      const parsed = safeParseJson<{
        detectedTotalCostEur: number;
        shoppingList: ShoppingListItem[];
        meals: WeeklyMeal[];
      }>(raw);

      return NextResponse.json({
        id: `plan-rev-${Date.now()}`,
        sourceMode: "reverse",
        storeLabel: store,
        budgetTargetEur: budgetEur,
        detectedTotalCostEur: Number(parsed.detectedTotalCostEur) || budgetEur,
        shoppingList: (parsed.shoppingList ?? []).map((s, i) => ({
          ...s,
          id: s.id || `sl-${Date.now()}-${i}`,
          checked: false,
        })),
        meals: parsed.meals ?? [],
        mode: "live",
        createdAt: new Date().toISOString(),
      });
    } catch {
      return NextResponse.json(
        runDemoReverseMealPlan({
          budgetEur,
          store,
          cravings,
          pantryItems,
          mode: "demo",
        })
      );
    }
  }

  return NextResponse.json({ error: "Action IA inconnue" }, { status: 400 });
}

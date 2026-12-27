import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type {
  ActiveTimer,
  AiChatMessage,
  BudgetEntry,
  CalendarEvent,
  ExamAttempt,
  Flashcard,
  GroceryPlanResult,
  ImportSummary,
  MindMap,
  PantryItem,
  PortfolioEntry,
  ResourceDocument,
  ResourceDocumentBlob,
  ResourceFolder,
  Subject,
  Task,
} from "./types";
import { createSampleEvents, createSampleTasks, DEFAULT_SUBJECTS } from "./seed";
import { createSeededResources } from "./resourcesSeed";
import {
  createSampleChatMessages,
  createSampleFlashcards,
  createSampleMindMap,
} from "./studySeed";
import {
  createSampleBudgetEntries,
  createSampleMealPlan,
  createSamplePantryItems,
} from "./cuisineSeed";
import { createSamplePortfolioEntries } from "./portfolioSeed";

const DB_NAME = "hse-lyon2-db";
const DB_VERSION = 5;

interface HseDB extends DBSchema {
  tasks: {
    key: string;
    value: Task;
  };
  events: {
    key: string;
    value: CalendarEvent;
  };
  subjects: {
    key: string;
    value: Subject;
  };
  meta: {
    key: string;
    value: {
      key: string;
      value: unknown;
    };
  };
  resourceFolders: {
    key: string;
    value: ResourceFolder;
  };
  documents: {
    key: string;
    value: ResourceDocument;
  };
  documentBlobs: {
    key: string;
    value: ResourceDocumentBlob;
  };
  flashcards: {
    key: string;
    value: Flashcard;
  };
  mindMaps: {
    key: string;
    value: MindMap;
  };
  aiChatMessages: {
    key: string;
    value: AiChatMessage;
  };
  examAttempts: {
    key: string;
    value: ExamAttempt;
  };
  pantryItems: {
    key: string;
    value: PantryItem;
  };
  mealPlans: {
    key: string;
    value: GroceryPlanResult;
  };
  budgetEntries: {
    key: string;
    value: BudgetEntry;
  };
  portfolioEntries: {
    key: string;
    value: PortfolioEntry;
  };
}

let dbPromise: Promise<IDBPDatabase<HseDB>> | null = null;

function getDb(): Promise<IDBPDatabase<HseDB>> {
  if (!dbPromise) {
    dbPromise = openDB<HseDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          if (!db.objectStoreNames.contains("tasks")) {
            db.createObjectStore("tasks", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("events")) {
            db.createObjectStore("events", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("subjects")) {
            db.createObjectStore("subjects", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("meta")) {
            db.createObjectStore("meta", { keyPath: "key" });
          }
        }
        if (oldVersion < 2) {
          if (!db.objectStoreNames.contains("resourceFolders")) {
            db.createObjectStore("resourceFolders", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("documents")) {
            db.createObjectStore("documents", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("documentBlobs")) {
            db.createObjectStore("documentBlobs", { keyPath: "id" });
          }
        }
        if (oldVersion < 3) {
          if (!db.objectStoreNames.contains("flashcards")) {
            db.createObjectStore("flashcards", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("mindMaps")) {
            db.createObjectStore("mindMaps", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("aiChatMessages")) {
            db.createObjectStore("aiChatMessages", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("examAttempts")) {
            db.createObjectStore("examAttempts", { keyPath: "id" });
          }
        }
        // Safe migration v3 -> v4: preserves Étapes 1, 2 & 3 data
        if (oldVersion < 4) {
          if (!db.objectStoreNames.contains("pantryItems")) {
            db.createObjectStore("pantryItems", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("mealPlans")) {
            db.createObjectStore("mealPlans", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("budgetEntries")) {
            db.createObjectStore("budgetEntries", { keyPath: "id" });
          }
        }
        // Safe migration v4 -> v5: preserves Étapes 1–4 data
        if (oldVersion < 5) {
          if (!db.objectStoreNames.contains("portfolioEntries")) {
            db.createObjectStore("portfolioEntries", { keyPath: "id" });
          }
        }
      },
    });
  }
  return dbPromise;
}

export interface HydratedState {
  subjects: Subject[];
  tasks: Task[];
  events: CalendarEvent[];
  activeTimer: ActiveTimer | null;
  weeklyCapacityHours: number;
  lastIcsImport: ImportSummary | null;
  resourceFolders: ResourceFolder[];
  documents: ResourceDocument[];
  flashcards: Flashcard[];
  mindMaps: MindMap[];
  aiChatMessages: AiChatMessage[];
  examAttempts: ExamAttempt[];
  pantryItems: PantryItem[];
  mealPlans: GroceryPlanResult[];
  budgetEntries: BudgetEntry[];
  monthlyBudgetGoalEur: number;
  portfolioEntries: PortfolioEntry[];
}

export async function initializeAndLoadData(): Promise<HydratedState> {
  const db = await getDb();
  const seededMeta = await db.get("meta", "seeded");

  if (!seededMeta?.value) {
    const now = new Date();
    const tx = db.transaction(["subjects", "tasks", "events", "meta"], "readwrite");
    for (const subject of DEFAULT_SUBJECTS) {
      await tx.objectStore("subjects").put(subject);
    }
    for (const task of createSampleTasks(now)) {
      await tx.objectStore("tasks").put(task);
    }
    for (const event of createSampleEvents(now)) {
      await tx.objectStore("events").put(event);
    }
    await tx.objectStore("meta").put({ key: "seeded", value: true });
    await tx.objectStore("meta").put({ key: "weeklyCapacityHours", value: 16 });
    await tx.done;
  }

  const resourcesSeededMeta = await db.get("meta", "resourcesSeeded");
  if (!resourcesSeededMeta?.value) {
    const bundle = createSeededResources(new Date().toISOString());
    const tx = db.transaction(
      ["resourceFolders", "documents", "documentBlobs", "meta"],
      "readwrite"
    );
    for (const folder of bundle.folders) {
      await tx.objectStore("resourceFolders").put(folder);
    }
    for (const doc of bundle.documents) {
      await tx.objectStore("documents").put(doc);
    }
    for (const item of bundle.blobs) {
      await tx.objectStore("documentBlobs").put(item);
    }
    await tx.objectStore("meta").put({ key: "resourcesSeeded", value: true });
    await tx.done;
  }

  const studySeededMeta = await db.get("meta", "studySeeded");
  if (!studySeededMeta?.value) {
    const now = new Date();
    const cards = createSampleFlashcards(now);
    const map = createSampleMindMap(now);
    const chat = createSampleChatMessages(now);
    const tx = db.transaction(
      ["flashcards", "mindMaps", "aiChatMessages", "meta"],
      "readwrite"
    );
    for (const c of cards) await tx.objectStore("flashcards").put(c);
    await tx.objectStore("mindMaps").put(map);
    for (const m of chat) await tx.objectStore("aiChatMessages").put(m);
    await tx.objectStore("meta").put({ key: "studySeeded", value: true });
    await tx.done;
  }

  const cuisineSeededMeta = await db.get("meta", "cuisineSeeded");
  if (!cuisineSeededMeta?.value) {
    const now = new Date();
    const pantry = createSamplePantryItems(now);
    const plan = createSampleMealPlan(now);
    const entries = createSampleBudgetEntries(now);
    const tx = db.transaction(
      ["pantryItems", "mealPlans", "budgetEntries", "meta"],
      "readwrite"
    );
    for (const p of pantry) await tx.objectStore("pantryItems").put(p);
    await tx.objectStore("mealPlans").put(plan);
    for (const e of entries) await tx.objectStore("budgetEntries").put(e);
    await tx.objectStore("meta").put({ key: "monthlyBudgetGoalEur", value: 700 });
    await tx.objectStore("meta").put({ key: "cuisineSeeded", value: true });
    await tx.done;
  }

  const portfolioSeededMeta = await db.get("meta", "portfolioSeeded");
  if (!portfolioSeededMeta?.value) {
    const entries = createSamplePortfolioEntries(new Date());
    const tx = db.transaction(["portfolioEntries", "meta"], "readwrite");
    for (const p of entries) await tx.objectStore("portfolioEntries").put(p);
    await tx.objectStore("meta").put({ key: "portfolioSeeded", value: true });
    await tx.done;
  }

  const [
    subjects,
    tasks,
    events,
    activeTimerMeta,
    capacityMeta,
    lastImportMeta,
    resourceFolders,
    documents,
    flashcards,
    mindMaps,
    aiChatMessages,
    examAttempts,
    pantryItems,
    mealPlans,
    budgetEntries,
    budgetGoalMeta,
    portfolioEntries,
  ] = await Promise.all([
    db.getAll("subjects"),
    db.getAll("tasks"),
    db.getAll("events"),
    db.get("meta", "activeTimer"),
    db.get("meta", "weeklyCapacityHours"),
    db.get("meta", "lastIcsImport"),
    db.getAll("resourceFolders"),
    db.getAll("documents"),
    db.getAll("flashcards"),
    db.getAll("mindMaps"),
    db.getAll("aiChatMessages"),
    db.getAll("examAttempts"),
    db.getAll("pantryItems"),
    db.getAll("mealPlans"),
    db.getAll("budgetEntries"),
    db.get("meta", "monthlyBudgetGoalEur"),
    db.getAll("portfolioEntries"),
  ]);

  return {
    subjects: subjects.length > 0 ? subjects : DEFAULT_SUBJECTS,
    tasks,
    events,
    activeTimer: (activeTimerMeta?.value as ActiveTimer | null) ?? null,
    weeklyCapacityHours:
      typeof capacityMeta?.value === "number" ? capacityMeta.value : 16,
    lastIcsImport: (lastImportMeta?.value as ImportSummary | null) ?? null,
    resourceFolders,
    documents,
    flashcards,
    mindMaps,
    aiChatMessages: [...aiChatMessages].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    ),
    examAttempts: [...examAttempts].sort((a, b) =>
      b.completedAt.localeCompare(a.completedAt)
    ),
    pantryItems,
    mealPlans: [...mealPlans].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    budgetEntries: [...budgetEntries].sort((a, b) =>
      b.date.localeCompare(a.date)
    ),
    monthlyBudgetGoalEur:
      typeof budgetGoalMeta?.value === "number" ? budgetGoalMeta.value : 700,
    portfolioEntries: [...portfolioEntries].sort((a, b) =>
      b.date.localeCompare(a.date)
    ),
  };
}

export async function saveTask(task: Task): Promise<void> {
  const db = await getDb();
  await db.put("tasks", task);
}

export async function deleteTask(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("tasks", id);
}

export async function saveEvent(event: CalendarEvent): Promise<void> {
  const db = await getDb();
  await db.put("events", event);
}

export async function deleteEvent(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("events", id);
}

export async function upsertEventsBatch(
  incoming: CalendarEvent[]
): Promise<{ events: CalendarEvent[]; added: number; updated: number }> {
  const db = await getDb();
  const existing = await db.getAll("events");
  const byUid = new Map<string, CalendarEvent>();
  for (const ev of existing) {
    if (ev.uid) byUid.set(ev.uid, ev);
  }

  let added = 0;
  let updated = 0;
  const tx = db.transaction("events", "readwrite");
  for (const ev of incoming) {
    if (ev.uid && byUid.has(ev.uid)) {
      const prev = byUid.get(ev.uid)!;
      await tx.store.put({ ...ev, id: prev.id });
      updated++;
    } else {
      await tx.store.put(ev);
      added++;
    }
  }
  await tx.done;

  const refreshed = await db.getAll("events");
  return { events: refreshed, added, updated };
}

export async function clearImportedEvents(): Promise<CalendarEvent[]> {
  const db = await getDb();
  const existing = await db.getAll("events");
  const tx = db.transaction("events", "readwrite");
  for (const ev of existing) {
    if (ev.source === "ics") {
      await tx.store.delete(ev.id);
    }
  }
  await tx.done;
  return db.getAll("events");
}

export async function setActiveTimer(timer: ActiveTimer | null): Promise<void> {
  const db = await getDb();
  await db.put("meta", { key: "activeTimer", value: timer });
}

export async function setWeeklyCapacityHours(hours: number): Promise<void> {
  const db = await getDb();
  await db.put("meta", { key: "weeklyCapacityHours", value: hours });
}

export async function setLastIcsImport(summary: ImportSummary): Promise<void> {
  const db = await getDb();
  await db.put("meta", { key: "lastIcsImport", value: summary });
}

// --- Ressources CRUD ---

export async function saveResourceFolder(folder: ResourceFolder): Promise<void> {
  const db = await getDb();
  await db.put("resourceFolders", folder);
}

export async function deleteResourceFolder(folderId: string): Promise<void> {
  const db = await getDb();
  const allDocs = await db.getAll("documents");
  const docsToDelete = allDocs.filter((d) => d.folderId === folderId);
  const tx = db.transaction(
    ["resourceFolders", "documents", "documentBlobs"],
    "readwrite"
  );
  await tx.objectStore("resourceFolders").delete(folderId);
  for (const doc of docsToDelete) {
    await tx.objectStore("documents").delete(doc.id);
    await tx.objectStore("documentBlobs").delete(doc.id);
  }
  await tx.done;
}

export async function saveResourceDocument(
  doc: ResourceDocument,
  blob?: Blob
): Promise<void> {
  const db = await getDb();
  if (blob) {
    const tx = db.transaction(["documents", "documentBlobs"], "readwrite");
    await tx.objectStore("documents").put(doc);
    await tx.objectStore("documentBlobs").put({ id: doc.id, blob });
    await tx.done;
  } else {
    await db.put("documents", doc);
  }
}

export async function getResourceDocumentBlob(id: string): Promise<Blob | null> {
  const db = await getDb();
  const record = await db.get("documentBlobs", id);
  return record?.blob ?? null;
}

export async function deleteResourceDocument(id: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(["documents", "documentBlobs"], "readwrite");
  await tx.objectStore("documents").delete(id);
  await tx.objectStore("documentBlobs").delete(id);
  await tx.done;
}

// --- Étape 3 : Flashcards, MindMaps, Chat IA, Examens ---

export async function saveFlashcard(card: Flashcard): Promise<void> {
  const db = await getDb();
  await db.put("flashcards", card);
}

export async function saveFlashcardsBatch(cards: Flashcard[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction("flashcards", "readwrite");
  for (const card of cards) {
    await tx.store.put(card);
  }
  await tx.done;
}

export async function deleteFlashcard(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("flashcards", id);
}

export async function saveMindMap(mindMap: MindMap): Promise<void> {
  const db = await getDb();
  await db.put("mindMaps", mindMap);
}

export async function deleteMindMap(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("mindMaps", id);
}

export async function saveChatMessage(message: AiChatMessage): Promise<void> {
  const db = await getDb();
  await db.put("aiChatMessages", message);
}

export async function clearChatMessages(): Promise<AiChatMessage[]> {
  const db = await getDb();
  const welcome = createSampleChatMessages(new Date());
  const tx = db.transaction("aiChatMessages", "readwrite");
  await tx.store.clear();
  for (const m of welcome) {
    await tx.store.put(m);
  }
  await tx.done;
  return welcome;
}

export async function saveExamAttempt(attempt: ExamAttempt): Promise<void> {
  const db = await getDb();
  await db.put("examAttempts", attempt);
}

// --- Étape 4 : Placard vivant, Plans repas & Budget mensuel ---

export async function savePantryItem(item: PantryItem): Promise<void> {
  const db = await getDb();
  await db.put("pantryItems", item);
}

export async function savePantryItemsBatch(items: PantryItem[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction("pantryItems", "readwrite");
  for (const item of items) {
    await tx.store.put(item);
  }
  await tx.done;
}

export async function deletePantryItem(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("pantryItems", id);
}

export async function saveMealPlan(plan: GroceryPlanResult): Promise<void> {
  const db = await getDb();
  await db.put("mealPlans", plan);
}

export async function saveBudgetEntry(entry: BudgetEntry): Promise<void> {
  const db = await getDb();
  await db.put("budgetEntries", entry);
}

export async function deleteBudgetEntry(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("budgetEntries", id);
}

export async function setMonthlyBudgetGoalEur(amount: number): Promise<void> {
  const db = await getDb();
  await db.put("meta", { key: "monthlyBudgetGoalEur", value: amount });
}

// --- Étape 5 : Journal de bord Portfolio ---

export async function savePortfolioEntry(entry: PortfolioEntry): Promise<void> {
  const db = await getDb();
  await db.put("portfolioEntries", entry);
}

export async function deletePortfolioEntry(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("portfolioEntries", id);
}

export async function resetDemoData(): Promise<HydratedState> {
  const db = await getDb();
  const now = new Date();
  const isoNow = now.toISOString();
  const tx = db.transaction(
    [
      "subjects",
      "tasks",
      "events",
      "meta",
      "resourceFolders",
      "documents",
      "documentBlobs",
      "flashcards",
      "mindMaps",
      "aiChatMessages",
      "examAttempts",
      "pantryItems",
      "mealPlans",
      "budgetEntries",
      "portfolioEntries",
    ],
    "readwrite"
  );
  await tx.objectStore("subjects").clear();
  await tx.objectStore("tasks").clear();
  await tx.objectStore("events").clear();
  await tx.objectStore("meta").clear();
  await tx.objectStore("resourceFolders").clear();
  await tx.objectStore("documents").clear();
  await tx.objectStore("documentBlobs").clear();
  await tx.objectStore("flashcards").clear();
  await tx.objectStore("mindMaps").clear();
  await tx.objectStore("aiChatMessages").clear();
  await tx.objectStore("examAttempts").clear();
  await tx.objectStore("pantryItems").clear();
  await tx.objectStore("mealPlans").clear();
  await tx.objectStore("budgetEntries").clear();
  await tx.objectStore("portfolioEntries").clear();

  const subjects = DEFAULT_SUBJECTS;
  const tasks = createSampleTasks(now);
  const events = createSampleEvents(now);
  const resBundle = createSeededResources(isoNow);
  const flashcards = createSampleFlashcards(now);
  const mindMap = createSampleMindMap(now);
  const aiChatMessages = createSampleChatMessages(now);
  const pantryItems = createSamplePantryItems(now);
  const mealPlan = createSampleMealPlan(now);
  const budgetEntries = createSampleBudgetEntries(now);
  const portfolioEntries = createSamplePortfolioEntries(now);

  for (const s of subjects) await tx.objectStore("subjects").put(s);
  for (const t of tasks) await tx.objectStore("tasks").put(t);
  for (const e of events) await tx.objectStore("events").put(e);
  for (const f of resBundle.folders) await tx.objectStore("resourceFolders").put(f);
  for (const d of resBundle.documents) await tx.objectStore("documents").put(d);
  for (const b of resBundle.blobs) await tx.objectStore("documentBlobs").put(b);
  for (const c of flashcards) await tx.objectStore("flashcards").put(c);
  await tx.objectStore("mindMaps").put(mindMap);
  for (const m of aiChatMessages) await tx.objectStore("aiChatMessages").put(m);
  for (const p of pantryItems) await tx.objectStore("pantryItems").put(p);
  await tx.objectStore("mealPlans").put(mealPlan);
  for (const b of budgetEntries) await tx.objectStore("budgetEntries").put(b);
  for (const pe of portfolioEntries) await tx.objectStore("portfolioEntries").put(pe);

  await tx.objectStore("meta").put({ key: "seeded", value: true });
  await tx.objectStore("meta").put({ key: "resourcesSeeded", value: true });
  await tx.objectStore("meta").put({ key: "studySeeded", value: true });
  await tx.objectStore("meta").put({ key: "cuisineSeeded", value: true });
  await tx.objectStore("meta").put({ key: "portfolioSeeded", value: true });
  await tx.objectStore("meta").put({ key: "weeklyCapacityHours", value: 16 });
  await tx.objectStore("meta").put({ key: "monthlyBudgetGoalEur", value: 700 });
  await tx.done;

  return {
    subjects,
    tasks,
    events,
    activeTimer: null,
    weeklyCapacityHours: 16,
    lastIcsImport: null,
    resourceFolders: resBundle.folders,
    documents: resBundle.documents,
    flashcards,
    mindMaps: [mindMap],
    aiChatMessages,
    examAttempts: [],
    pantryItems,
    mealPlans: [mealPlan],
    budgetEntries,
    monthlyBudgetGoalEur: 700,
    portfolioEntries,
  };
}

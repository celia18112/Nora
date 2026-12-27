export type TabId =
  | "accueil"
  | "calendrier"
  | "taches"
  | "ressources"
  | "ia"
  | "cuisine"
  | "bilan";

export type TaskPriority = "low" | "medium" | "high";

export type EventType = "CM" | "TD" | "TP" | "Examen" | "Perso" | "Autre";

export type EventSource = "sample" | "ics" | "manual";

export interface Subject {
  id: string;
  code: string;
  name: string;
  shortName: string;
  color: string;
}

export interface Task {
  id: string;
  title: string;
  subjectId: string;
  dueDate: string; // YYYY-MM-DD
  priority: TaskPriority;
  estimatedMinutes: number;
  timeSpentSeconds: number;
  completed: boolean;
  completedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarEvent {
  id: string;
  uid?: string;
  title: string;
  subjectId?: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  location?: string;
  teacher?: string;
  description?: string;
  type: EventType;
  color: string;
  source: EventSource;
}

export interface ActiveTimer {
  taskId: string;
  startedAt: number; // Date.now() ms timestamp
  baseSeconds: number; // time already accumulated before this session
}

export interface ImportSummary {
  added: number;
  updated: number;
  skipped: number;
  firstDate?: string;
  fileName: string;
  importedAt: string;
}

export type WorkloadLevel = "green" | "orange" | "red";

export interface WorkloadSummary {
  plannedMinutes: number;
  completedMinutesThisWeek: number;
  classMinutesThisWeek: number;
  capacityHours: number;
  ratio: number; // 0..1+ (clamped only for gauge arc)
  percent: number;
  level: WorkloadLevel;
  label: string;
  advice: string;
  pendingCountThisWeek: number;
}

// --- Étape 2 : Ressources (Semestre S1–S6 > Ressource / SAÉ > Type) ---

export type Semester = "S1" | "S2" | "S3" | "S4" | "S5" | "S6";

export type ResourceDocType = "CM" | "TD" | "TP" | "Annales";

export interface ResourceFolder {
  id: string;
  semester: Semester;
  code: string; // e.g. "R1.04" or "SAÉ 1.01"
  name: string;
  color: string;
  kind: "ressource" | "sae";
  createdAt: string;
}

export interface ResourceDocument {
  id: string;
  title: string;
  semester: Semester;
  folderId: string;
  docType: ResourceDocType;
  fileName: string;
  mimeType: string;
  kind: "pdf" | "image";
  sizeBytes: number;
  keywords: string[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResourceDocumentBlob {
  id: string;
  blob: Blob;
}

// --- Étape 3 : IA & Révisions ---

export type AiExecutionMode = "live" | "demo" | "offline";

export interface AiCitation {
  fileName: string;
  title: string;
  docId?: string;
  folderCode?: string;
}

export interface AiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: AiCitation[];
  hasExternalInfo?: boolean;
  externalNote?: string;
  mode?: AiExecutionMode;
  createdAt: string;
}

export type NoteItemVerification = "verifie" | "complete";

export interface StructuredNoteItem {
  id: string;
  text: string;
  status: NoteItemVerification;
}

export interface StructuredNoteSection {
  id: string;
  heading: string;
  items: StructuredNoteItem[];
}

export interface StructuredNoteSheet {
  suggestedTitle: string;
  suggestedSemester: Semester;
  suggestedFolderId: string;
  suggestedDocType: ResourceDocType;
  keywords: string[];
  summary: string;
  sections: StructuredNoteSection[];
  mode: AiExecutionMode;
}

export interface MindMapNode {
  id: string;
  label: string;
  color: string;
  x: number;
  y: number;
  note?: string;
  children: MindMapNode[];
}

export interface MindMap {
  id: string;
  title: string;
  sourceLabel: string;
  root: MindMapNode;
  createdAt: string;
  updatedAt: string;
}

export type SpacedIntervalIndex = 0 | 1 | 2 | 3; // 0: J+1, 1: J+3, 2: J+7, 3: J+30

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  subjectId: string;
  sourceDocName?: string;
  intervalIndex: SpacedIntervalIndex;
  nextReviewDate: string; // YYYY-MM-DD
  lastReviewedAt?: string;
  repetitions: number;
  createdAt: string;
}

export interface ExamQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  subjectId: string;
  sourceDocName?: string;
  isExternalKnowledge?: boolean;
}

export interface ExamAttempt {
  id: string;
  title: string;
  score: number;
  total: number;
  durationSeconds: number;
  completedAt: string;
}

// --- Étape 4 : Cuisine & Budget ---

export type PantryCategory =
  | "Frais"
  | "Épicerie"
  | "Légumes & Fruits"
  | "Surgelés"
  | "Boissons";

export type PantryStatus = "plein" | "bas" | "epuise";

export interface PantryItem {
  id: string;
  name: string;
  category: PantryCategory;
  quantity: number;
  unit: string;
  status: PantryStatus;
  updatedAt: string;
}

export interface MealMacros {
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface WeeklyMeal {
  id: string;
  dayLabel: string;
  title: string;
  prepMinutes: number;
  calories: number;
  macros: MealMacros;
  estimatedCostEur: number;
  ingredients: string[];
  cooked?: boolean;
}

export interface ShoppingListItem {
  id: string;
  name: string;
  quantityLabel: string;
  estimatedPriceEur: number;
  category: PantryCategory;
  checked: boolean;
}

export interface DetectedGroceryItem {
  name: string;
  quantity: number;
  unit: string;
  category: PantryCategory;
}

export interface GroceryPlanResult {
  id: string;
  sourceMode: "photo" | "reverse";
  storeLabel?: string;
  budgetTargetEur?: number;
  detectedTotalCostEur: number;
  detectedItems?: DetectedGroceryItem[];
  shoppingList?: ShoppingListItem[];
  meals: WeeklyMeal[];
  mode: AiExecutionMode;
  createdAt: string;
}

export type BudgetCategory =
  | "loyer"
  | "transports"
  | "sorties"
  | "courses"
  | "autres";

export interface BudgetEntry {
  id: string;
  month: string; // YYYY-MM
  label: string;
  amountEur: number;
  category: BudgetCategory;
  date: string; // YYYY-MM-DD
  autoFromGrocery?: boolean;
  createdAt: string;
}

// --- Étape 5 : Bilan & Portfolio + Mini-lecteur Spotify ---

export type HseCompetencyId = "C1" | "C2" | "C3" | "C4" | "C5";

export type PortfolioCategory = "Projet" | "SAÉ" | "Stage";

export interface PortfolioEntry {
  id: string;
  title: string;
  category: PortfolioCategory;
  semester: Semester;
  date: string; // YYYY-MM-DD
  competencies: HseCompetencyId[];
  situation: string;
  actions: string;
  results: string;
  proofDocName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SpotifyTrackState {
  title: string;
  artist: string;
  album: string;
  isPlaying: boolean;
  progressMs: number;
  durationMs: number;
  coverUrl?: string;
}





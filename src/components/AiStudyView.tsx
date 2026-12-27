"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Bot,
  Camera,
  CheckCircle2,
  FileCheck2,
  FileText,
  FolderCheck,
  Globe,
  Layers,
  Lock,
  Network,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import type {
  AiChatMessage,
  AiExecutionMode,
  ExamAttempt,
  ExamQuestion,
  Flashcard,
  MindMap,
  MindMapNode,
  ResourceDocType,
  ResourceDocument,
  ResourceFolder,
  Semester,
  StructuredNoteSheet,
  Subject,
  Task,
} from "@/lib/types";
import { DOC_TYPES, SEMESTERS } from "@/lib/resourcesSeed";
import {
  buildAiContextPayload,
  buildMindMapFromText,
  runDemoChat,
  runDemoGenerateExamQuestions,
  runDemoGenerateFlashcards,
  runDemoTranscribeNotes,
} from "@/lib/aiDemo";
import { buildSimplePdfBlob } from "@/lib/pdf";
import { MindMapBoard } from "./MindMapBoard";
import { StudyTrainer } from "./StudyTrainer";

export type AiSubTab = "chat" | "notes" | "mindmap" | "study";

interface AiStudyViewProps {
  todayKey: string;
  subjects: Subject[];
  tasks: Task[];
  folders: ResourceFolder[];
  documents: ResourceDocument[];
  chatMessages: AiChatMessage[];
  mindMaps: MindMap[];
  flashcards: Flashcard[];
  examAttempts: ExamAttempt[];
  requestedSubTab?: AiSubTab | null;
  requestedMindMapDocId?: string | null;
  onClearAiIntent?: () => void;
  onAppendChatMessage: (msg: AiChatMessage) => void;
  onClearChat: () => void;
  onSaveMindMap: (map: MindMap) => void;
  onDeleteMindMap: (id: string) => void;
  onSaveFlashcard: (card: Flashcard) => void;
  onSaveFlashcardsBatch: (cards: Flashcard[]) => void;
  onDeleteFlashcard: (id: string) => void;
  onSaveExamAttempt: (attempt: ExamAttempt) => void;
  onSaveStructuredSheetToResources: (payload: {
    blob: Blob;
    fileName: string;
    title: string;
    semester: Semester;
    folderId: string;
    docType: ResourceDocType;
    keywords: string[];
    notes: string;
  }) => Promise<void>;
  onOpenResourcesDoc: (docId?: string) => void;
  onNotify: (text: string, tone?: "success" | "info" | "error") => void;
}

const SUB_TABS: Array<{
  id: AiSubTab;
  label: string;
  icon: typeof Bot;
}> = [
  { id: "chat", label: "Chat IA", icon: Bot },
  { id: "notes", label: "Notes → Fiche", icon: Camera },
  { id: "mindmap", label: "Carte mentale", icon: Network },
  { id: "study", label: "Flashcards & Exam", icon: Layers },
];

const QUICK_PROMPTS = [
  "Quelles sont mes tâches urgentes ?",
  "Résume mes fiches FDS & pictogrammes CLP",
  "Articles Code du travail pour le DUERP ?",
  "Seuils de bruit dB(A) au travail ?",
];

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Read error"));
    reader.readAsDataURL(file);
  });
}

export function AiStudyView({
  todayKey,
  subjects,
  tasks,
  folders,
  documents,
  chatMessages,
  mindMaps,
  flashcards,
  examAttempts,
  requestedSubTab,
  requestedMindMapDocId,
  onClearAiIntent,
  onAppendChatMessage,
  onClearChat,
  onSaveMindMap,
  onDeleteMindMap,
  onSaveFlashcard,
  onSaveFlashcardsBatch,
  onDeleteFlashcard,
  onSaveExamAttempt,
  onSaveStructuredSheetToResources,
  onOpenResourcesDoc,
  onNotify,
}: AiStudyViewProps) {
  const [subTab, setSubTab] = useState<AiSubTab>("chat");
  const [serverStatus, setServerStatus] = useState<{
    configured: boolean;
    mode: AiExecutionMode;
    provider: string;
  }>({
    configured: false,
    mode: "demo",
    provider: "Mode Démonstration local",
  });

  // Chat state
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  // Notes transcription state
  const [noteFile, setNoteFile] = useState<File | null>(null);
  const [notePreviewUrl, setNotePreviewUrl] = useState<string | null>(null);
  const [noteHint, setNoteHint] = useState("");
  const [noteTargetSemester, setNoteTargetSemester] = useState<Semester>("S1");
  const [transcribing, setTranscribing] = useState(false);
  const [structuredSheet, setStructuredSheet] =
    useState<StructuredNoteSheet | null>(null);
  const [savingSheet, setSavingSheet] = useState(false);
  const noteInputRef = useRef<HTMLInputElement | null>(null);

  // Mind map state
  const [activeMapId, setActiveMapId] = useState<string | null>(
    mindMaps[0]?.id ?? null
  );
  const [generatingMap, setGeneratingMap] = useState(false);

  const aiContext = useMemo(
    () => buildAiContextPayload(tasks, documents, folders, subjects),
    [tasks, documents, folders, subjects]
  );

  // Fetch safe server capability status (returns no secrets)
  useEffect(() => {
    let active = true;
    fetch("/api/ai")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setServerStatus({
          configured: Boolean(data.configured),
          mode: data.configured ? "live" : "demo",
          provider: String(data.provider || "Mode Démonstration"),
        });
      })
      .catch(() => {
        if (!active) return;
        setServerStatus({
          configured: false,
          mode: "offline",
          provider: "Hors-ligne (local)",
        });
      });
    return () => {
      active = false;
    };
  }, []);

  // Revoke preview URL cleanly
  useEffect(() => {
    return () => {
      if (notePreviewUrl) URL.revokeObjectURL(notePreviewUrl);
    };
  }, [notePreviewUrl]);

  const callAiRoute = async <T,>(
    payload: Record<string, unknown>,
    offlineFallback: () => T
  ): Promise<T> => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return offlineFallback();
    }
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return offlineFallback();
      return (await res.json()) as T;
    } catch {
      return offlineFallback();
    }
  };

  // --- Chat handlers ---
  const sendChatPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || chatLoading) return;

    const userMsg: AiChatMessage = {
      id: makeId("chat-u"),
      role: "user",
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    onAppendChatMessage(userMsg);
    setChatInput("");
    setChatLoading(true);

    try {
      const reply = await callAiRoute(
        { action: "chat", message: trimmed, context: aiContext },
        () => runDemoChat(trimmed, aiContext, "offline")
      );
      const assistantMsg: AiChatMessage = {
        id: makeId("chat-a"),
        role: "assistant",
        content: reply.content,
        citations: reply.citations,
        hasExternalInfo: reply.hasExternalInfo,
        externalNote: reply.externalNote,
        mode: reply.mode,
        createdAt: new Date().toISOString(),
      };
      onAppendChatMessage(assistantMsg);
      window.setTimeout(() => {
        chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 60);
    } finally {
      setChatLoading(false);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendChatPrompt(chatInput);
  };

  // --- Mind map creation from AI answer, course, or notes ---
  const createMindMapFromSource = async (payload: {
    title: string;
    content: string;
    sourceLabel: string;
  }) => {
    setGeneratingMap(true);
    setSubTab("mindmap");
    try {
      const res = await callAiRoute<{ root: MindMapNode }>(
        {
          action: "mindmap",
          sourceTitle: payload.title,
          sourceContent: payload.content,
        },
        () => ({
          root: buildMindMapFromText(payload.title, payload.content),
        })
      );

      const nowIso = new Date().toISOString();
      const map: MindMap = {
        id: makeId("mm"),
        title: payload.title.slice(0, 48),
        sourceLabel: payload.sourceLabel,
        root: res.root,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      onSaveMindMap(map);
      setActiveMapId(map.id);
      onNotify("Carte mentale créée sur le tableau blanc");
    } finally {
      setGeneratingMap(false);
    }
  };

  const handleGenerateMindMapFromCourse = async (doc: ResourceDocument) => {
    const folder = folders.find((f) => f.id === doc.folderId);
    const content = [
      doc.title,
      folder ? `${folder.code} ${folder.name}` : "",
      doc.notes ?? "",
      doc.keywords.join(", "),
    ]
      .filter(Boolean)
      .join("\n");

    await createMindMapFromSource({
      title: doc.title,
      content,
      sourceLabel: `Cours · ${doc.fileName}`,
    });
  };

  // Handle cross-tab intents (e.g., "Carte mentale" clicked from Ressources)
  useEffect(() => {
    if (!requestedSubTab && !requestedMindMapDocId) return;
    const raf = window.requestAnimationFrame(() => {
      if (requestedSubTab) setSubTab(requestedSubTab);
      if (requestedMindMapDocId) {
        const doc = documents.find((d) => d.id === requestedMindMapDocId);
        if (doc) {
          void handleGenerateMindMapFromCourse(doc);
        }
      }
      onClearAiIntent?.();
    });
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedSubTab, requestedMindMapDocId]);

  const handleCreateBlankMindMap = () => {
    const nowIso = new Date().toISOString();
    const map: MindMap = {
      id: makeId("mm"),
      title: "Nouvelle carte mentale HSE",
      sourceLabel: "Tableau blanc libre",
      root: {
        id: makeId("root"),
        label: "Sujet principal",
        color: "#007AFF",
        x: 420,
        y: 260,
        children: [
          {
            id: `b1-${Date.now()}`,
            label: "Définition & Enjeux",
            color: "#34C759",
            x: 180,
            y: 160,
            children: [],
          },
          {
            id: `b2-${Date.now()}`,
            label: "Réglementation",
            color: "#FF9500",
            x: 660,
            y: 160,
            children: [],
          },
        ],
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onSaveMindMap(map);
    setActiveMapId(map.id);
  };

  // --- Notes photo -> Structured Sheet ---
  const handlePickNotePhoto = (file: File | null) => {
    if (!file) return;
    if (notePreviewUrl) URL.revokeObjectURL(notePreviewUrl);
    setNoteFile(file);
    setNotePreviewUrl(URL.createObjectURL(file));
    setStructuredSheet(null);
  };

  const handleAnalyzeNotes = async () => {
    if (!noteFile || transcribing) return;
    setTranscribing(true);
    try {
      const imageDataUrl = await fileToDataUrl(noteFile);
      const sheet = await callAiRoute<StructuredNoteSheet>(
        {
          action: "transcribe-notes",
          fileName: noteFile.name,
          hint: noteHint,
          targetSemester: noteTargetSemester,
          folders,
          imageDataUrl,
        },
        () =>
          runDemoTranscribeNotes({
            fileName: noteFile.name,
            hint: noteHint,
            targetSemester: noteTargetSemester,
            folders,
            mode: "offline",
          })
      );
      setStructuredSheet(sheet);
      onNotify("Notes analysées et structurées");
    } finally {
      setTranscribing(false);
    }
  };

  const toggleNoteItemStatus = (secId: string, itemId: string) => {
    if (!structuredSheet) return;
    setStructuredSheet({
      ...structuredSheet,
      sections: structuredSheet.sections.map((sec) =>
        sec.id !== secId
          ? sec
          : {
              ...sec,
              items: sec.items.map((it) =>
                it.id !== itemId
                  ? it
                  : {
                      ...it,
                      status: it.status === "verifie" ? "complete" : "verifie",
                    }
              ),
            }
      ),
    });
  };

  const updateNoteItemText = (secId: string, itemId: string, text: string) => {
    if (!structuredSheet) return;
    setStructuredSheet({
      ...structuredSheet,
      sections: structuredSheet.sections.map((sec) =>
        sec.id !== secId
          ? sec
          : {
              ...sec,
              items: sec.items.map((it) =>
                it.id !== itemId ? it : { ...it, text }
              ),
            }
      ),
    });
  };

  const handleSaveSheetToResources = async () => {
    if (!structuredSheet || !structuredSheet.suggestedFolderId || savingSheet) {
      return;
    }
    setSavingSheet(true);
    try {
      const folder = folders.find(
        (f) => f.id === structuredSheet.suggestedFolderId
      );
      const lines: string[] = [
        structuredSheet.summary,
        "",
        "Legende : [VERIFIE] = lu sur vos notes | [COMPLETE] = ajoute par l'IA",
      ];
      for (const sec of structuredSheet.sections) {
        lines.push(`## ${sec.heading}`);
        for (const it of sec.items) {
          const badge = it.status === "verifie" ? "[VERIFIE]" : "[COMPLETE]";
          lines.push(`${badge} ${it.text}`);
        }
      }

      const subtitle = `${structuredSheet.suggestedSemester} · ${
        folder ? `${folder.code} ${folder.name}` : "BUT HSE"
      } · ${structuredSheet.suggestedDocType}`;

      const pdfBlob = buildSimplePdfBlob(
        structuredSheet.suggestedTitle,
        subtitle,
        lines
      );
      const slug = structuredSheet.suggestedTitle
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 42);

      await onSaveStructuredSheetToResources({
        blob: pdfBlob,
        fileName: `${slug || "fiche-notes"}.pdf`,
        title: structuredSheet.suggestedTitle,
        semester: structuredSheet.suggestedSemester,
        folderId: structuredSheet.suggestedFolderId,
        docType: structuredSheet.suggestedDocType,
        keywords: structuredSheet.keywords,
        notes: structuredSheet.summary,
      });
    } finally {
      setSavingSheet(false);
    }
  };

  // --- Flashcards & Exam AI generation ---
  const handleGenerateFlashcardsFromDoc = async (doc: ResourceDocument) => {
    const folder = folders.find((f) => f.id === doc.folderId);
    const subjectId =
      subjects.find((s) =>
        folder?.name.toLowerCase().includes(s.shortName.split(" ")[0].toLowerCase())
      )?.id ??
      subjects[0]?.id ??
      "droit";

    const res = await callAiRoute<{ flashcards: Flashcard[] }>(
      {
        action: "generate-study",
        studyType: "flashcards",
        sourceTitle: doc.title,
        sourceFileName: doc.fileName,
        sourceNotes: doc.notes,
        subjectId,
        todayKey,
      },
      () => ({
        flashcards: runDemoGenerateFlashcards({
          sourceTitle: doc.title,
          sourceFileName: doc.fileName,
          sourceNotes: doc.notes,
          subjectId,
          todayKey,
        }),
      })
    );

    if (res.flashcards?.length) {
      onSaveFlashcardsBatch(res.flashcards);
      onNotify(`${res.flashcards.length} flashcard(s) ajoutée(s) en J+1`);
    }
  };

  const handleRequestExtraExamQuestions = async (
    subjectId: string
  ): Promise<ExamQuestion[]> => {
    const res = await callAiRoute<{ questions: ExamQuestion[] }>(
      {
        action: "generate-study",
        studyType: "exam",
        subjectId,
        todayKey,
      },
      () => ({ questions: runDemoGenerateExamQuestions(subjectId) })
    );
    return res.questions ?? [];
  };

  const sheetFolders = useMemo(() => {
    if (!structuredSheet) return [];
    return folders.filter(
      (f) => f.semester === structuredSheet.suggestedSemester
    );
  }, [folders, structuredSheet]);

  const pendingTasksCount = tasks.filter((t) => !t.completed).length;
  const dueFlashcardsCount = flashcards.filter(
    (c) => c.nextReviewDate <= todayKey
  ).length;

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="text-[30px] font-bold tracking-tight text-[var(--text-primary)] sm:text-[34px]">
            IA &amp; Révisions
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] font-medium text-[var(--text-secondary)]">
            <span>
              {documents.length} cours · {pendingTasksCount} tâches connectées
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                serverStatus.mode === "live"
                  ? "bg-[#34C759]/14 text-[#1E8E3E] dark:text-[#5BE37D]"
                  : "bg-[#AF52DE]/14 text-[#8934B8] dark:text-[#DA8FFF]"
              }`}
              title="Aucune clé API côté navigateur : géré uniquement par la route serveur /api/ai"
            >
              <Lock className="h-3 w-3" />
              {serverStatus.mode === "live"
                ? `IA Connectée (${serverStatus.provider})`
                : serverStatus.mode === "offline"
                  ? "Hors-ligne · Mode Démo local"
                  : "Mode Démonstration (.env.local optionnel)"}
            </span>
          </p>
        </div>
      </header>

      {/* Segmented Sub-navigation */}
      <div className="ios-card p-1.5">
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
          {SUB_TABS.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`ios-press flex items-center justify-center gap-2 rounded-2xl px-3 py-2.5 text-[13px] font-semibold transition-all ${
                  active
                    ? "bg-[var(--accent)] text-white shadow-sm"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{t.label}</span>
                {t.id === "study" && dueFlashcardsCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                      active
                        ? "bg-white/25 text-white"
                        : "bg-[#FF3B30] text-white"
                    }`}
                  >
                    {dueFlashcardsCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. CHAT IA CONNECTÉ */}
      {subTab === "chat" && (
        <section className="ios-card flex flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2 text-[12.5px] font-medium text-[var(--text-secondary)]">
              <ShieldCheck className="h-4 w-4 text-[#34C759]" />
              <span>
                Priorité à tes cours de <strong>Ressources</strong> et à tes{" "}
                <strong>Tâches</strong> · citations automatiques
              </span>
            </div>
            <button
              type="button"
              onClick={onClearChat}
              className="ios-press inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface-secondary)] px-3 py-1 text-[11.5px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Nouveau fil</span>
            </button>
          </div>

          {/* Messages */}
          <div className="max-h-[460px] min-h-[300px] space-y-4 overflow-y-auto p-4 sm:p-5">
            {chatMessages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    isUser ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[92%] rounded-[22px] px-4 py-3 text-[14px] leading-relaxed sm:max-w-[82%] ${
                      isUser
                        ? "bg-[var(--accent)] text-white rounded-br-md"
                        : "bg-[var(--bg-surface-secondary)] text-[var(--text-primary)] rounded-bl-md"
                    }`}
                  >
                    <div className="whitespace-pre-line">{msg.content}</div>

                    {/* Citations from Ressources */}
                    {!isUser && msg.citations && msg.citations.length > 0 && (
                      <div className="mt-3 border-t border-[var(--border-subtle)] pt-2.5">
                        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--text-tertiary)]">
                          Sources de tes cours
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.citations.map((cit) => (
                            <button
                              key={`${cit.fileName}-${cit.title}`}
                              type="button"
                              onClick={() => onOpenResourcesDoc(cit.docId)}
                              className="ios-press inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent)] border border-[var(--border-subtle)]"
                            >
                              <FileText className="h-3 w-3" />
                              <span>{cit.fileName}</span>
                              {cit.folderCode && (
                                <span className="text-[var(--text-tertiary)]">
                                  ({cit.folderCode})
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* External Knowledge Badge */}
                    {!isUser && msg.hasExternalInfo && (
                      <div className="mt-2.5 flex items-start gap-2 rounded-2xl bg-[#FF9500]/14 px-3 py-2 text-[12px] text-[#9A5600] dark:text-[#FFB340]">
                        <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          <strong>Info extérieure :</strong>{" "}
                          {msg.externalNote ||
                            "Certains éléments complètent tes cours avec des connaissances générales HSE."}
                        </span>
                      </div>
                    )}

                    {/* Quick MindMap button on assistant answers */}
                    {!isUser && (
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-semibold text-[var(--text-tertiary)]">
                          {msg.mode === "live"
                            ? "IA serveur"
                            : msg.mode === "offline"
                              ? "Hors-ligne"
                              : "Mode Démo"}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            createMindMapFromSource({
                              title: "Synthèse réponse IA",
                              content: msg.content,
                              sourceLabel: "Réponse Chat IA",
                            })
                          }
                          className="ios-press inline-flex items-center gap-1.5 rounded-full bg-[#AF52DE]/14 px-3 py-1 text-[11.5px] font-semibold text-[#8934B8] dark:text-[#DA8FFF]"
                        >
                          <Network className="h-3.5 w-3.5" />
                          <span>Transformer en carte mentale</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {chatLoading && (
              <div className="flex items-start">
                <div className="rounded-[22px] rounded-bl-md bg-[var(--bg-surface-secondary)] px-4 py-3 text-[13px] font-medium text-[var(--text-secondary)]">
                  Analyse de tes cours et tâches…
                </div>
              </div>
            )}
            <div ref={chatBottomRef} />
          </div>

          {/* Suggestions + Input */}
          <div className="border-t border-[var(--border-subtle)] p-3 sm:p-4 space-y-2.5">
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => void sendChatPrompt(qp)}
                  className="ios-press shrink-0 rounded-full bg-[var(--bg-surface-secondary)] px-3 py-1 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent)]"
                >
                  {qp}
                </button>
              ))}
            </div>

            <form onSubmit={handleChatSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Pose une question sur tes cours ou tes tâches…"
                className="h-11 flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-4 text-[14.5px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/35"
              />
              <button
                type="submit"
                disabled={!chatInput.trim() || chatLoading}
                className="ios-press flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)] text-white disabled:opacity-40"
                aria-label="Envoyer"
              >
                <Send className="h-4.5 w-4.5" />
              </button>
            </form>
          </div>
        </section>
      )}

      {/* 2. REMISE AU PROPRE DE NOTES MANUELLES */}
      {subTab === "notes" && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Upload photo column */}
          <section className="ios-card p-5 lg:col-span-5 space-y-4">
            <div>
              <h2 className="text-[18px] font-bold text-[var(--text-primary)]">
                Photo de notes manuscrites
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
                Importe une photo de ton cahier : l&apos;IA la transforme en fiche propre avec distinction <strong>Vérifié</strong> vs <strong>Complété</strong>.
              </p>
            </div>

            <input
              ref={noteInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) =>
                handlePickNotePhoto(e.target.files?.[0] ?? null)
              }
            />

            <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-secondary)]/70 p-4 text-center">
              {notePreviewUrl ? (
                <div className="w-full space-y-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={notePreviewUrl}
                    alt="Aperçu notes manuscrites"
                    className="mx-auto max-h-52 rounded-2xl object-contain shadow-sm"
                  />
                  <p className="truncate text-[12px] font-medium text-[var(--text-secondary)]">
                    {noteFile?.name}
                  </p>
                </div>
              ) : (
                <div className="py-4">
                  <Camera className="mx-auto mb-2 h-7 w-7 text-[var(--accent)]" />
                  <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                    Prendre ou choisir une photo
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-[var(--text-secondary)]">
                    JPG, PNG, WebP (cahier, tableau, schéma)
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => noteInputRef.current?.click()}
                className="ios-press mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-4 py-2 text-[12.5px] font-semibold text-[var(--accent)] border border-[var(--border-subtle)] shadow-sm"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {noteFile ? "Changer la photo" : "Sélectionner une photo"}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Semestre
                </label>
                <select
                  value={noteTargetSemester}
                  onChange={(e) =>
                    setNoteTargetSemester(e.target.value as Semester)
                  }
                  className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-2.5 text-[13.5px] font-semibold text-[var(--text-primary)]"
                >
                  {SEMESTERS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Sujet / contexte (optionnel)
                </label>
                <input
                  type="text"
                  value={noteHint}
                  onChange={(e) => setNoteHint(e.target.value)}
                  placeholder="Ex. CM Chimie VLEP, Incendie…"
                  className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[13px] text-[var(--text-primary)] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={!noteFile || transcribing}
              onClick={handleAnalyzeNotes}
              className="ios-press inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-3 text-[14px] font-semibold text-white shadow-sm disabled:opacity-45"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {transcribing
                  ? "Analyse & mise au propre…"
                  : "Structurer mes notes"}
              </span>
            </button>
          </section>

          {/* Structured sheet output column */}
          <section className="ios-card p-5 lg:col-span-7">
            {!structuredSheet ? (
              <div className="flex h-full min-h-[300px] flex-col items-center justify-center text-center">
                <FileCheck2 className="mb-3 h-8 w-8 text-[var(--text-tertiary)]" />
                <p className="text-[16px] font-semibold text-[var(--text-primary)]">
                  Fiche structurée prête à ranger
                </p>
                <p className="mt-1 max-w-sm text-[13px] text-[var(--text-secondary)]">
                  Envoie une photo à gauche pour générer une fiche propre avec badges{" "}
                  <span className="font-semibold text-[#1E8E3E] dark:text-[#5BE37D]">
                    Vérifié
                  </span>{" "}
                  et{" "}
                  <span className="font-semibold text-[#C26D00] dark:text-[#FFB340]">
                    Complété
                  </span>
                  , puis enregistre-la en PDF dans <strong>Ressources</strong>.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface-secondary)] px-3 py-1 text-[11.5px] font-semibold text-[var(--text-secondary)]">
                    <Sparkles className="h-3.5 w-3.5 text-[#AF52DE]" />
                    <span>
                      {structuredSheet.mode === "live"
                        ? "Transcrit par l'IA"
                        : "Aperçu Mode Démo (clique sur un badge pour basculer)"}
                    </span>
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      createMindMapFromSource({
                        title: structuredSheet.suggestedTitle,
                        content: structuredSheet.sections
                          .map(
                            (s) =>
                              `${s.heading}\n${s.items
                                .map((i) => i.text)
                                .join("\n")}`
                          )
                          .join("\n"),
                        sourceLabel: "Fiche de notes structurée",
                      })
                    }
                    className="ios-press inline-flex items-center gap-1.5 rounded-full bg-[#AF52DE]/14 px-3 py-1 text-[12px] font-semibold text-[#8934B8] dark:text-[#DA8FFF]"
                  >
                    <Network className="h-3.5 w-3.5" />
                    <span>Carte mentale</span>
                  </button>
                </div>

                <input
                  type="text"
                  value={structuredSheet.suggestedTitle}
                  onChange={(e) =>
                    setStructuredSheet({
                      ...structuredSheet,
                      suggestedTitle: e.target.value,
                    })
                  }
                  className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3.5 text-[15.5px] font-bold text-[var(--text-primary)] focus:outline-none"
                />

                {/* Destination Ressources selector */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <select
                    aria-label="Semestre de rangement"
                    value={structuredSheet.suggestedSemester}
                    onChange={(e) => {
                      const nextSem = e.target.value as Semester;
                      const firstFolder =
                        folders.find((f) => f.semester === nextSem)?.id ?? "";
                      setStructuredSheet({
                        ...structuredSheet,
                        suggestedSemester: nextSem,
                        suggestedFolderId: firstFolder,
                      });
                    }}
                    className="h-10 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[13.5px] font-semibold text-[var(--text-primary)]"
                  >
                    {SEMESTERS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Ressource ou SAÉ de destination"
                    value={structuredSheet.suggestedFolderId}
                    onChange={(e) =>
                      setStructuredSheet({
                        ...structuredSheet,
                        suggestedFolderId: e.target.value,
                      })
                    }
                    className="h-10 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[13.5px] font-medium text-[var(--text-primary)]"
                  >
                    {sheetFolders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.code} — {f.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Type de document"
                    value={structuredSheet.suggestedDocType}
                    onChange={(e) =>
                      setStructuredSheet({
                        ...structuredSheet,
                        suggestedDocType: e.target.value as ResourceDocType,
                      })
                    }
                    className="h-10 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[13.5px] font-semibold text-[var(--text-primary)]"
                  >
                    {DOC_TYPES.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Sections & Vérifié/Complété items */}
                <div className="max-h-[340px] space-y-3 overflow-y-auto pr-1">
                  {structuredSheet.sections.map((sec) => (
                    <div
                      key={sec.id}
                      className="rounded-2xl bg-[var(--bg-surface-secondary)]/80 p-3.5 space-y-2"
                    >
                      <h3 className="text-[14px] font-bold text-[var(--text-primary)]">
                        {sec.heading}
                      </h3>
                      <div className="space-y-2">
                        {sec.items.map((it) => {
                          const isVerified = it.status === "verifie";
                          return (
                            <div
                              key={it.id}
                              className="flex items-start gap-2 rounded-xl bg-[var(--bg-surface)] p-2.5 border border-[var(--border-subtle)]"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  toggleNoteItemStatus(sec.id, it.id)
                                }
                                title="Cliquer pour basculer Vérifié / Complété"
                                className={`ios-press mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                                  isVerified
                                    ? "bg-[#34C759]/15 text-[#1E8E3E] dark:text-[#5BE37D]"
                                    : "bg-[#FF9500]/16 text-[#C26D00] dark:text-[#FFB340]"
                                }`}
                              >
                                {isVerified ? (
                                  <CheckCircle2 className="h-3 w-3" />
                                ) : (
                                  <AlertTriangle className="h-3 w-3" />
                                )}
                                <span>
                                  {isVerified ? "Vérifié" : "Complété"}
                                </span>
                              </button>

                              <textarea
                                rows={2}
                                value={it.text}
                                onChange={(e) =>
                                  updateNoteItemText(
                                    sec.id,
                                    it.id,
                                    e.target.value
                                  )
                                }
                                className="min-w-0 flex-1 resize-none bg-transparent text-[13px] leading-snug text-[var(--text-primary)] focus:outline-none"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={savingSheet || !structuredSheet.suggestedFolderId}
                  onClick={handleSaveSheetToResources}
                  className="ios-press inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#34C759] py-3 text-[14px] font-bold text-white shadow-sm disabled:opacity-50"
                >
                  <FolderCheck className="h-4.5 w-4.5" />
                  <span>
                    {savingSheet
                      ? "Enregistrement PDF…"
                      : "Enregistrer en PDF dans Ressources"}
                  </span>
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {/* 3. CARTE MENTALE INTERACTIVE */}
      {subTab === "mindmap" && (
        <MindMapBoard
          mindMaps={mindMaps}
          activeMapId={activeMapId}
          onSelectMap={setActiveMapId}
          onSaveMindMap={onSaveMindMap}
          onDeleteMindMap={onDeleteMindMap}
          documents={documents}
          folders={folders}
          generating={generatingMap}
          onGenerateFromCourse={handleGenerateMindMapFromCourse}
          onCreateBlankMap={handleCreateBlankMindMap}
        />
      )}

      {/* 4. FLASHCARDS J+1/J+3/J+7/J+30 + EXAMEN BLANC */}
      {subTab === "study" && (
        <StudyTrainer
          todayKey={todayKey}
          subjects={subjects}
          documents={documents}
          flashcards={flashcards}
          examAttempts={examAttempts}
          onSaveFlashcard={onSaveFlashcard}
          onDeleteFlashcard={onDeleteFlashcard}
          onGenerateFlashcardsFromDoc={handleGenerateFlashcardsFromDoc}
          onRequestExtraExamQuestions={handleRequestExtraExamQuestions}
          onSaveExamAttempt={onSaveExamAttempt}
        />
      )}

      {/* Security reminder footer */}
      <p className="flex flex-wrap items-center justify-center gap-1.5 pt-1 text-center text-[11.5px] font-medium text-[var(--text-tertiary)]">
        <Plus className="hidden" />
        <Lock className="h-3 w-3 shrink-0" />
        <span>
          Sécurité : aucune clé API dans le navigateur. Les appels IA passent par{" "}
          <code className="rounded bg-[var(--bg-surface-secondary)] px-1 py-0.5 text-[10.5px]">
            /api/ai
          </code>{" "}
          (variable serveur dans <code className="rounded bg-[var(--bg-surface-secondary)] px-1 py-0.5 text-[10.5px]">.env.local</code>).
        </span>
      </p>
    </div>
  );
}

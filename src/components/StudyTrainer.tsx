"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
  Trophy,
  X,
  XCircle,
} from "lucide-react";
import type {
  ExamAttempt,
  ExamQuestion,
  Flashcard,
  ResourceDocument,
  SpacedIntervalIndex,
  Subject,
} from "@/lib/types";
import { addDays, formatStopwatch } from "@/lib/date";
import {
  SAMPLE_EXAM_QUESTIONS,
  SPACED_INTERVALS,
  SPACED_LABELS,
} from "@/lib/studySeed";

interface StudyTrainerProps {
  todayKey: string;
  subjects: Subject[];
  documents: ResourceDocument[];
  flashcards: Flashcard[];
  examAttempts: ExamAttempt[];
  onSaveFlashcard: (card: Flashcard) => void;
  onDeleteFlashcard: (id: string) => void;
  onGenerateFlashcardsFromDoc: (doc: ResourceDocument) => Promise<void>;
  onRequestExtraExamQuestions: (subjectId: string) => Promise<ExamQuestion[]>;
  onSaveExamAttempt: (attempt: ExamAttempt) => void;
}

export function StudyTrainer({
  todayKey,
  subjects,
  documents,
  flashcards,
  examAttempts,
  onSaveFlashcard,
  onDeleteFlashcard,
  onGenerateFlashcardsFromDoc,
  onRequestExtraExamQuestions,
  onSaveExamAttempt,
}: StudyTrainerProps) {
  const [subMode, setSubMode] = useState<"flashcards" | "exam">("flashcards");

  // --- Flashcards state ---
  const [deckMode, setDeckMode] = useState<"due" | "all">("due");
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [createCardOpen, setCreateCardOpen] = useState(false);
  const [newFront, setNewFront] = useState("");
  const [newBack, setNewBack] = useState("");
  const [newSubjectId, setNewSubjectId] = useState(subjects[0]?.id ?? "droit");
  const [genDocId, setGenDocId] = useState(documents[0]?.id ?? "");
  const [generatingCards, setGeneratingCards] = useState(false);

  // --- Timed Exam state ---
  const [examPhase, setExamPhase] = useState<"setup" | "running" | "result">(
    "setup"
  );
  const [examDurationMin, setExamDurationMin] = useState(5);
  const [examSubjectFilter, setExamSubjectFilter] = useState<string>("all");
  const [examQuestions, setExamQuestions] = useState<ExamQuestion[]>([]);
  const [examCurrentIdx, setExamCurrentIdx] = useState(0);
  const [examAnswers, setExamAnswers] = useState<Record<string, number>>({});
  const [examSecondsLeft, setExamSecondsLeft] = useState(300);
  const [examStartedSeconds, setExamStartedSeconds] = useState(300);
  const [loadingExam, setLoadingExam] = useState(false);

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  // Spaced repetition buckets
  const dueCards = useMemo(
    () =>
      flashcards
        .filter((c) => c.nextReviewDate <= todayKey)
        .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate)),
    [flashcards, todayKey]
  );

  const activeDeck = deckMode === "due" ? dueCards : flashcards;
  const safeIndex =
    activeDeck.length === 0 ? 0 : Math.min(cardIndex, activeDeck.length - 1);
  const currentCard = activeDeck[safeIndex] ?? null;

  const bucketCounts = useMemo(() => {
    const counts = [0, 0, 0, 0];
    for (const c of flashcards) {
      counts[c.intervalIndex] = (counts[c.intervalIndex] ?? 0) + 1;
    }
    return counts;
  }, [flashcards]);

  const handleRateCard = (intervalIndex: SpacedIntervalIndex) => {
    if (!currentCard) return;
    const days = SPACED_INTERVALS[intervalIndex];
    const updated: Flashcard = {
      ...currentCard,
      intervalIndex,
      nextReviewDate: addDays(todayKey, days),
      lastReviewedAt: new Date().toISOString(),
      repetitions: currentCard.repetitions + 1,
    };
    onSaveFlashcard(updated);
    setFlipped(false);
    setCardIndex((prev) =>
      deckMode === "due" ? 0 : (prev + 1) % Math.max(1, activeDeck.length)
    );
  };

  const handleCreateCardSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newFront.trim() || !newBack.trim()) return;
    const card: Flashcard = {
      id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      front: newFront.trim(),
      back: newBack.trim(),
      subjectId: newSubjectId,
      intervalIndex: 0,
      nextReviewDate: todayKey,
      repetitions: 0,
      createdAt: new Date().toISOString(),
    };
    onSaveFlashcard(card);
    setNewFront("");
    setNewBack("");
    setCreateCardOpen(false);
  };

  const handleGenerateFromDoc = async () => {
    const doc = documents.find((d) => d.id === genDocId);
    if (!doc) return;
    setGeneratingCards(true);
    try {
      await onGenerateFlashcardsFromDoc(doc);
    } finally {
      setGeneratingCards(false);
    }
  };

  // Exam countdown timer
  const finishExam = (
    questionsList: ExamQuestion[],
    answersMap: Record<string, number>,
    secondsLeft: number,
    totalBudgetSeconds: number
  ) => {
    const score = questionsList.reduce(
      (acc, q) => acc + (answersMap[q.id] === q.correctIndex ? 1 : 0),
      0
    );
    const spent = Math.max(1, totalBudgetSeconds - secondsLeft);
    const attempt: ExamAttempt = {
      id: `exam-${Date.now()}`,
      title:
        examSubjectFilter === "all"
          ? "Examen blanc BUT HSE"
          : `Examen · ${subjectMap.get(examSubjectFilter)?.shortName ?? "HSE"}`,
      score,
      total: questionsList.length,
      durationSeconds: spent,
      completedAt: new Date().toISOString(),
    };
    onSaveExamAttempt(attempt);
    setExamPhase("result");
  };

  useEffect(() => {
    if (examPhase !== "running") return;
    const id = window.setInterval(() => {
      setExamSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [examPhase]);

  useEffect(() => {
    if (examPhase === "running" && examSecondsLeft === 0 && examQuestions.length > 0) {
      const raf = window.requestAnimationFrame(() => {
        finishExam(examQuestions, examAnswers, 0, examStartedSeconds);
      });
      return () => window.cancelAnimationFrame(raf);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examPhase, examSecondsLeft]);

  const handleStartExam = async () => {
    setLoadingExam(true);
    try {
      const pool = SAMPLE_EXAM_QUESTIONS.filter(
        (q) => examSubjectFilter === "all" || q.subjectId === examSubjectFilter
      );
      let combined = [...pool];
      if (combined.length < 5) {
        const extra = await onRequestExtraExamQuestions(
          examSubjectFilter === "all" ? "droit" : examSubjectFilter
        );
        combined = [...combined, ...extra];
      }
      if (combined.length < 6) {
        for (const q of SAMPLE_EXAM_QUESTIONS) {
          if (!combined.some((x) => x.id === q.id)) combined.push(q);
        }
      }
      const chosen = combined.slice(0, 6);
      const budget = examDurationMin * 60;
      setExamQuestions(chosen);
      setExamAnswers({});
      setExamCurrentIdx(0);
      setExamStartedSeconds(budget);
      setExamSecondsLeft(budget);
      setExamPhase("running");
    } finally {
      setLoadingExam(false);
    }
  };

  const examScore = useMemo(
    () =>
      examQuestions.reduce(
        (sum, q) => sum + (examAnswers[q.id] === q.correctIndex ? 1 : 0),
        0
      ),
    [examQuestions, examAnswers]
  );

  return (
    <div className="space-y-4">
      {/* Sub-mode Toggle: Flashcards vs Examen blanc */}
      <div className="inline-flex rounded-2xl bg-black/[0.06] p-1 dark:bg-white/[0.09]">
        <button
          type="button"
          onClick={() => setSubMode("flashcards")}
          className={`ios-press inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold transition-all ${
            subMode === "flashcards"
              ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
              : "text-[var(--text-secondary)]"
          }`}
        >
          <Layers className="h-4 w-4 text-[#007AFF]" />
          <span>Flashcards (J+1…J+30)</span>
          {dueCards.length > 0 && (
            <span className="rounded-full bg-[#FF3B30] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white tabular-nums">
              {dueCards.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubMode("exam")}
          className={`ios-press inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold transition-all ${
            subMode === "exam"
              ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
              : "text-[var(--text-secondary)]"
          }`}
        >
          <Timer className="h-4 w-4 text-[#FF9500]" />
          <span>Examen blanc chronométré</span>
        </button>
      </div>

      {/* FLASHCARDS VIEW */}
      {subMode === "flashcards" && (
        <div className="space-y-4">
          {/* Spaced repetition buckets + actions */}
          <div className="ios-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {SPACED_LABELS.map((label, idx) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface-secondary)] px-3 py-1 text-[12px] font-semibold text-[var(--text-secondary)]"
                  >
                    <span className="font-bold text-[var(--text-primary)]">
                      {label}
                    </span>
                    <span className="tabular-nums text-[var(--text-tertiary)]">
                      {bucketCounts[idx]}
                    </span>
                  </span>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-full bg-[var(--bg-surface-secondary)] p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDeckMode("due");
                      setCardIndex(0);
                      setFlipped(false);
                    }}
                    className={`rounded-full px-3 py-1 text-[12px] font-semibold ${
                      deckMode === "due"
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    À revoir ({dueCards.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeckMode("all");
                      setCardIndex(0);
                      setFlipped(false);
                    }}
                    className={`rounded-full px-3 py-1 text-[12px] font-semibold ${
                      deckMode === "all"
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    Toutes ({flashcards.length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setCreateCardOpen(true)}
                  className="ios-press inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent)] px-3.5 text-[12.5px] font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Carte</span>
                </button>
              </div>
            </div>

            {/* Generate cards from Ressources */}
            {documents.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
                <select
                  aria-label="Cours source pour générer des flashcards"
                  value={genDocId}
                  onChange={(e) => setGenDocId(e.target.value)}
                  className="h-9 min-w-[180px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[12.5px] font-medium text-[var(--text-primary)] focus:outline-none"
                >
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.semester} · {d.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={generatingCards || !genDocId}
                  onClick={handleGenerateFromDoc}
                  className="ios-press inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#AF52DE]/14 px-3.5 text-[12.5px] font-semibold text-[#8934B8] dark:text-[#DA8FFF] disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {generatingCards
                      ? "Création…"
                      : "Générer des cartes depuis ce cours"}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Active Flashcard */}
          {currentCard ? (
            <div className="ios-card p-5 sm:p-7">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
                    style={{
                      backgroundColor: `${
                        subjectMap.get(currentCard.subjectId)?.color ?? "#007AFF"
                      }18`,
                      color:
                        subjectMap.get(currentCard.subjectId)?.color ?? "#007AFF",
                    }}
                  >
                    {subjectMap.get(currentCard.subjectId)?.shortName ?? "HSE"}
                  </span>
                  <span className="rounded-full bg-[var(--bg-surface-secondary)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                    Palier actuel : {SPACED_LABELS[currentCard.intervalIndex]}
                  </span>
                  {currentCard.sourceDocName && (
                    <span className="rounded-full bg-[var(--bg-surface-secondary)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-tertiary)]">
                      📄 {currentCard.sourceDocName}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-semibold tabular-nums text-[var(--text-tertiary)]">
                    {safeIndex + 1} / {activeDeck.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteFlashcard(currentCard.id)}
                    className="ios-press flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-tertiary)] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30]"
                    aria-label="Supprimer cette flashcard"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Card Body */}
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="ios-press flex min-h-[190px] w-full flex-col items-center justify-center rounded-3xl bg-[var(--bg-surface-secondary)] p-6 text-center transition-colors hover:bg-[var(--bg-surface-secondary)]/85"
              >
                <span className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                  {flipped ? "Réponse" : "Question · Cliquer pour révéler"}
                </span>
                <p
                  className={`max-w-xl leading-relaxed ${
                    flipped
                      ? "text-[15px] font-medium text-[var(--text-primary)]"
                      : "text-[18px] font-bold text-[var(--text-primary)] sm:text-[20px]"
                  }`}
                >
                  {flipped ? currentCard.back : currentCard.front}
                </p>
              </button>

              {/* Spaced Repetition Buttons (J+1, J+3, J+7, J+30) */}
              <div className="mt-5">
                {!flipped ? (
                  <button
                    type="button"
                    onClick={() => setFlipped(true)}
                    className="ios-press w-full rounded-2xl bg-[var(--accent)] py-3 text-[14.5px] font-semibold text-white shadow-sm"
                  >
                    Afficher la réponse
                  </button>
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <button
                      type="button"
                      onClick={() => handleRateCard(0)}
                      className="ios-press flex flex-col items-center rounded-2xl bg-[#FF3B30]/12 px-3 py-2.5 text-[#D92D20] dark:text-[#FF6961]"
                    >
                      <span className="text-[13px] font-bold">À revoir</span>
                      <span className="text-[11px] font-semibold opacity-85">
                        J+1
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRateCard(1)}
                      className="ios-press flex flex-col items-center rounded-2xl bg-[#FF9500]/14 px-3 py-2.5 text-[#C26D00] dark:text-[#FFB340]"
                    >
                      <span className="text-[13px] font-bold">Moyen</span>
                      <span className="text-[11px] font-semibold opacity-85">
                        J+3
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRateCard(2)}
                      className="ios-press flex flex-col items-center rounded-2xl bg-[#007AFF]/12 px-3 py-2.5 text-[#0066D6] dark:text-[#64D2FF]"
                    >
                      <span className="text-[13px] font-bold">Bien</span>
                      <span className="text-[11px] font-semibold opacity-85">
                        J+7
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRateCard(3)}
                      className="ios-press flex flex-col items-center rounded-2xl bg-[#34C759]/14 px-3 py-2.5 text-[#1E8E3E] dark:text-[#5BE37D]"
                    >
                      <span className="text-[13px] font-bold">Maîtrisé</span>
                      <span className="text-[11px] font-semibold opacity-85">
                        J+30
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="ios-card flex flex-col items-center justify-center px-6 py-12 text-center">
              <CheckCircle2 className="mb-3 h-8 w-8 text-[#34C759]" />
              <h3 className="text-[17px] font-bold text-[var(--text-primary)]">
                Session du jour terminée !
              </h3>
              <p className="mt-1 max-w-sm text-[13px] text-[var(--text-secondary)]">
                Toutes tes cartes dues aujourd&apos;hui sont planifiées sur J+1, J+3, J+7 ou J+30. Tu peux parcourir toutes les cartes ou en générer de nouvelles.
              </p>
              <button
                type="button"
                onClick={() => setDeckMode("all")}
                className="ios-press mt-4 rounded-full bg-[var(--bg-surface-secondary)] px-4 py-2 text-[13px] font-semibold text-[var(--accent)]"
              >
                Parcourir toutes les cartes ({flashcards.length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* TIMED MOCK EXAM VIEW */}
      {subMode === "exam" && (
        <div className="space-y-4">
          {examPhase === "setup" && (
            <div className="grid gap-4 lg:grid-cols-12">
              <section className="ios-card p-5 sm:p-6 lg:col-span-7 space-y-4">
                <div>
                  <h2 className="text-[19px] font-bold text-[var(--text-primary)]">
                    Examen blanc chronométré
                  </h2>
                  <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
                    6 questions QCM BUT HSE avec compte à rebours réel et correction commentée.
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                    Durée du chrono
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {[3, 5, 10, 15].map((min) => (
                      <button
                        key={min}
                        type="button"
                        onClick={() => setExamDurationMin(min)}
                        className={`ios-press rounded-2xl py-2.5 text-[13.5px] font-bold ${
                          examDurationMin === min
                            ? "bg-[var(--accent)] text-white shadow-sm"
                            : "bg-[var(--bg-surface-secondary)] text-[var(--text-primary)]"
                        }`}
                      >
                        {min} min
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                    Matière ciblée
                  </label>
                  <select
                    value={examSubjectFilter}
                    onChange={(e) => setExamSubjectFilter(e.target.value)}
                    className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] font-medium text-[var(--text-primary)] focus:outline-none"
                  >
                    <option value="all">Toutes les matières BUT HSE (mix)</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={loadingExam}
                  onClick={handleStartExam}
                  className="ios-press inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF9500] py-3 text-[14.5px] font-bold text-white shadow-sm disabled:opacity-60"
                >
                  <Timer className="h-4.5 w-4.5" />
                  <span>
                    {loadingExam
                      ? "Préparation du sujet…"
                      : `Lancer l'examen (${examDurationMin} min)`}
                  </span>
                </button>
              </section>

              <section className="ios-card p-5 sm:p-6 lg:col-span-5">
                <div className="mb-3 flex items-center gap-2">
                  <Trophy className="h-4.5 w-4.5 text-[#FF9500]" />
                  <h3 className="text-[16px] font-bold text-[var(--text-primary)]">
                    Historique récent
                  </h3>
                </div>
                {examAttempts.length === 0 ? (
                  <p className="rounded-2xl bg-[var(--bg-surface-secondary)] p-4 text-[13px] text-[var(--text-secondary)]">
                    Aucun examen blanc complété pour l&apos;instant. Lance ta première session pour suivre tes scores hors-ligne.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {examAttempts.slice(0, 5).map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between rounded-2xl bg-[var(--bg-surface-secondary)] px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                            {att.title}
                          </p>
                          <p className="text-[11.5px] text-[var(--text-secondary)]">
                            Temps : {formatStopwatch(att.durationSeconds)}
                          </p>
                        </div>
                        <span className="rounded-full bg-[var(--bg-surface)] px-3 py-1 text-[13px] font-bold tabular-nums text-[var(--accent)]">
                          {att.score}/{att.total}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {examPhase === "running" && examQuestions[examCurrentIdx] && (
            <div className="ios-card p-5 sm:p-6 space-y-5">
              {/* Top timer bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-bold text-[var(--text-secondary)]">
                    Question {examCurrentIdx + 1} / {examQuestions.length}
                  </span>
                  {examQuestions[examCurrentIdx].sourceDocName && (
                    <span className="rounded-full bg-[var(--bg-surface-secondary)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-tertiary)]">
                      📄 {examQuestions[examCurrentIdx].sourceDocName}
                    </span>
                  )}
                </div>

                <div
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[14px] font-bold tabular-nums ${
                    examSecondsLeft <= 45
                      ? "bg-[#FF3B30]/15 text-[#FF3B30]"
                      : "bg-[#FF9500]/15 text-[#C26D00] dark:text-[#FFB340]"
                  }`}
                >
                  <Clock className="h-4 w-4" />
                  <span>{formatStopwatch(examSecondsLeft)}</span>
                </div>
              </div>

              {/* Question */}
              <h3 className="text-[17px] font-bold leading-snug text-[var(--text-primary)] sm:text-[19px]">
                {examQuestions[examCurrentIdx].question}
              </h3>

              {/* Options */}
              <div className="space-y-2.5">
                {examQuestions[examCurrentIdx].options.map((opt, idx) => {
                  const selected =
                    examAnswers[examQuestions[examCurrentIdx].id] === idx;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        setExamAnswers((prev) => ({
                          ...prev,
                          [examQuestions[examCurrentIdx].id]: idx,
                        }))
                      }
                      className={`ios-press flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left text-[14px] font-medium transition-all ${
                        selected
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--text-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] text-[var(--text-primary)]"
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${
                          selected
                            ? "bg-[var(--accent)] text-white"
                            : "bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              {/* Question dots + navigation */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                <div className="flex flex-wrap gap-1.5">
                  {examQuestions.map((q, i) => {
                    const answered = examAnswers[q.id] !== undefined;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setExamCurrentIdx(i)}
                        className={`h-8 w-8 rounded-full text-[12px] font-bold ${
                          i === examCurrentIdx
                            ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                            : answered
                              ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                              : "bg-[var(--bg-surface-secondary)] text-[var(--text-tertiary)]"
                        }`}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  {examCurrentIdx < examQuestions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setExamCurrentIdx((i) => i + 1)}
                      className="ios-press rounded-2xl bg-[var(--accent)] px-4 py-2 text-[13.5px] font-semibold text-white"
                    >
                      Suivante
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        finishExam(
                          examQuestions,
                          examAnswers,
                          examSecondsLeft,
                          examStartedSeconds
                        )
                      }
                      className="ios-press rounded-2xl bg-[#34C759] px-5 py-2 text-[13.5px] font-bold text-white"
                    >
                      Terminer & corriger
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {examPhase === "result" && (
            <div className="space-y-4">
              <div className="ios-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
                <div>
                  <span className="text-[12px] font-bold uppercase tracking-wide text-[var(--text-tertiary)]">
                    Résultat de l&apos;examen blanc
                  </span>
                  <h3 className="mt-1 text-[26px] font-bold tabular-nums text-[var(--text-primary)]">
                    {examScore} / {examQuestions.length}{" "}
                    <span className="text-[16px] font-semibold text-[var(--text-secondary)]">
                      ({Math.round((examScore / Math.max(1, examQuestions.length)) * 100)}%)
                    </span>
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setExamPhase("setup")}
                  className="ios-press inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2.5 text-[13.5px] font-semibold text-white"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Nouvel examen</span>
                </button>
              </div>

              <div className="space-y-3">
                {examQuestions.map((q, idx) => {
                  const chosen = examAnswers[q.id];
                  const isRight = chosen === q.correctIndex;
                  return (
                    <div key={q.id} className="ios-card p-4 sm:p-5">
                      <div className="flex items-start gap-2.5">
                        {isRight ? (
                          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#34C759]" />
                        ) : (
                          <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF3B30]" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-[14.5px] font-bold text-[var(--text-primary)]">
                            {idx + 1}. {q.question}
                          </p>
                          <p className="mt-1.5 text-[13px] font-semibold text-[#1E8E3E] dark:text-[#5BE37D]">
                            Bonne réponse : {q.options[q.correctIndex]}
                          </p>
                          {!isRight && chosen !== undefined && (
                            <p className="text-[12.5px] text-[#FF3B30]">
                              Ta réponse : {q.options[chosen]}
                            </p>
                          )}
                          <p className="mt-2 rounded-xl bg-[var(--bg-surface-secondary)] p-3 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                            {q.explanation}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create Flashcard Modal */}
      {createCardOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/35 p-0 backdrop-blur-[3px] sm:items-center sm:p-4 animate-fade-in"
          onClick={() => setCreateCardOpen(false)}
        >
          <div
            className="animate-sheet-up w-full rounded-t-[28px] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-elevated)] sm:max-w-md sm:rounded-[28px] sm:p-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[19px] font-bold text-[var(--text-primary)]">
                Nouvelle flashcard
              </h3>
              <button
                type="button"
                onClick={() => setCreateCardOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCardSubmit} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  Matière
                </label>
                <select
                  value={newSubjectId}
                  onChange={(e) => setNewSubjectId(e.target.value)}
                  className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] font-medium text-[var(--text-primary)] focus:outline-none"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.shortName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  Question (recto)
                </label>
                <textarea
                  rows={2}
                  required
                  value={newFront}
                  onChange={(e) => setNewFront(e.target.value)}
                  placeholder="Ex. Quels sont les 3 côtés du triangle du feu ?"
                  className="w-full resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] p-3 text-[14px] text-[var(--text-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  Réponse (verso)
                </label>
                <textarea
                  rows={3}
                  required
                  value={newBack}
                  onChange={(e) => setNewBack(e.target.value)}
                  placeholder="Combustible + Comburant + Énergie d'activation."
                  className="w-full resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] p-3 text-[14px] text-[var(--text-primary)] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreateCardOpen(false)}
                  className="ios-press rounded-2xl bg-[var(--bg-surface-secondary)] px-4 py-2 text-[13.5px] font-semibold text-[var(--text-secondary)]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="ios-press rounded-2xl bg-[var(--accent)] px-5 py-2 text-[13.5px] font-semibold text-white"
                >
                  Ajouter (J+1)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

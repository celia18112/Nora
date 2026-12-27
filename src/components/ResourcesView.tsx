"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  FileUp,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  ResourceDocType,
  ResourceDocument,
  ResourceFolder,
  Semester,
} from "@/lib/types";
import { DOC_TYPES, FOLDER_COLORS, SEMESTERS } from "@/lib/resourcesSeed";
import { formatDayMonthFr, toLocalDateKey } from "@/lib/date";
import { DocumentViewerModal, formatFileSize } from "./DocumentViewerModal";

interface ResourcesViewProps {
  folders: ResourceFolder[];
  documents: ResourceDocument[];
  initialOpenDocId?: string | null;
  onClearInitialDoc?: () => void;
  onCreateMindMapFromDoc?: (doc: ResourceDocument) => void;
  onCreateFolder: (folder: {
    semester: Semester;
    code: string;
    name: string;
    color: string;
    kind: "ressource" | "sae";
  }) => Promise<ResourceFolder>;
  onDeleteFolder: (folderId: string) => void;
  onImportDocument: (payload: {
    file: File;
    title: string;
    semester: Semester;
    folderId: string;
    docType: ResourceDocType;
    keywords: string[];
    notes?: string;
  }) => Promise<void>;
  onUpdateDocumentMeta: (payload: {
    id: string;
    title: string;
    semester: Semester;
    folderId: string;
    docType: ResourceDocType;
    keywords: string[];
    notes?: string;
  }) => Promise<void>;
  onDeleteDocument: (docId: string) => void;
}

const DOC_TYPE_META: Record<
  ResourceDocType,
  { label: string; colorClass: string }
> = {
  CM: {
    label: "CM",
    colorClass:
      "bg-[#007AFF]/12 text-[#0066D6] dark:bg-[#0A84FF]/20 dark:text-[#64D2FF]",
  },
  TD: {
    label: "TD",
    colorClass:
      "bg-[#34C759]/14 text-[#1E8E3E] dark:bg-[#30D158]/20 dark:text-[#5BE37D]",
  },
  TP: {
    label: "TP",
    colorClass:
      "bg-[#FF9500]/14 text-[#C26D00] dark:bg-[#FF9F0A]/20 dark:text-[#FFB340]",
  },
  Annales: {
    label: "Annales",
    colorClass:
      "bg-[#AF52DE]/14 text-[#8934B8] dark:bg-[#BF5AF2]/20 dark:text-[#DA8FFF]",
  },
};

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function isSupportedFile(file: File): "pdf" | "image" | null {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (mime === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (
    mime.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif|svg|bmp|avif)$/i.test(name)
  ) {
    return "image";
  }
  return null;
}

function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
}

export function ResourcesView({
  folders,
  documents,
  initialOpenDocId,
  onClearInitialDoc,
  onCreateMindMapFromDoc,
  onCreateFolder,
  onDeleteFolder,
  onImportDocument,
  onUpdateDocumentMeta,
  onDeleteDocument,
}: ResourcesViewProps) {
  const [selectedSemester, setSelectedSemester] = useState<Semester>("S1");
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [selectedDocType, setSelectedDocType] = useState<ResourceDocType | "all">(
    "all"
  );
  const [search, setSearch] = useState("");

  // Viewer
  const [viewingDoc, setViewingDoc] = useState<ResourceDocument | null>(null);

  useEffect(() => {
    if (!initialOpenDocId) return;
    const found = documents.find((d) => d.id === initialOpenDocId);
    const raf = window.requestAnimationFrame(() => {
      if (found) {
        setSelectedSemester(found.semester);
        setSelectedFolderId(found.folderId);
        setViewingDoc(found);
      }
      onClearInitialDoc?.();
    });
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOpenDocId]);

  // Import / Edit document modal
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<ResourceDocument | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submittingDoc, setSubmittingDoc] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [docTitle, setDocTitle] = useState("");
  const [docSemester, setDocSemester] = useState<Semester>("S1");
  const [docFolderId, setDocFolderId] = useState<string>("");
  const [docType, setDocType] = useState<ResourceDocType>("CM");
  const [docKeywords, setDocKeywords] = useState("");
  const [docNotes, setDocNotes] = useState("");

  // Folder creation modal
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [folderSemester, setFolderSemester] = useState<Semester>("S1");
  const [folderCode, setFolderCode] = useState("");
  const [folderName, setFolderName] = useState("");
  const [folderKind, setFolderKind] = useState<"ressource" | "sae">("ressource");
  const [folderColor, setFolderColor] = useState<string>(FOLDER_COLORS[0]);

  // Confirm delete modals
  const [confirmDeleteDoc, setConfirmDeleteDoc] =
    useState<ResourceDocument | null>(null);
  const [confirmDeleteFolder, setConfirmDeleteFolder] =
    useState<ResourceFolder | null>(null);

  const folderMap = useMemo(
    () => new Map(folders.map((f) => [f.id, f])),
    [folders]
  );

  const selectedFolder = selectedFolderId
    ? folderMap.get(selectedFolderId) ?? null
    : null;

  // Stats
  const totalBytes = useMemo(
    () => documents.reduce((acc, d) => acc + d.sizeBytes, 0),
    [documents]
  );

  const docCountBySemester = useMemo(() => {
    const map = new Map<Semester, number>();
    for (const s of SEMESTERS) map.set(s, 0);
    for (const d of documents) {
      map.set(d.semester, (map.get(d.semester) ?? 0) + 1);
    }
    return map;
  }, [documents]);

  const docCountByFolder = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of documents) {
      map.set(d.folderId, (map.get(d.folderId) ?? 0) + 1);
    }
    return map;
  }, [documents]);

  const semesterFolders = useMemo(
    () =>
      folders
        .filter((f) => f.semester === selectedSemester)
        .sort((a, b) => {
          if (a.kind !== b.kind) return a.kind === "ressource" ? -1 : 1;
          return a.code.localeCompare(b.code);
        }),
    [folders, selectedSemester]
  );

  const modalSemesterFolders = useMemo(
    () =>
      folders
        .filter((f) => f.semester === docSemester)
        .sort((a, b) => a.code.localeCompare(b.code)),
    [folders, docSemester]
  );

  // Global instant search across all semesters/folders/types/keywords
  const trimmedSearch = search.trim();
  const isSearching = trimmedSearch.length > 0;

  const searchResults = useMemo(() => {
    if (!isSearching) return [];
    const q = normalizeSearch(trimmedSearch);
    return [...documents]
      .filter((doc) => {
        const folder = folderMap.get(doc.folderId);
        const hay = normalizeSearch(
          [
            doc.title,
            doc.fileName,
            doc.semester,
            doc.docType,
            doc.notes ?? "",
            doc.keywords.join(" "),
            folder?.code ?? "",
            folder?.name ?? "",
          ].join(" ")
        );
        return hay.includes(q);
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [isSearching, trimmedSearch, documents, folderMap]);

  // Documents inside the currently opened Ressource/SAÉ
  const folderDocs = useMemo(() => {
    if (!selectedFolder) return [];
    return documents
      .filter((d) => d.folderId === selectedFolder.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [documents, selectedFolder]);

  const folderDocTypeCounts = useMemo(() => {
    const counts: Record<ResourceDocType, number> = {
      CM: 0,
      TD: 0,
      TP: 0,
      Annales: 0,
    };
    for (const d of folderDocs) {
      counts[d.docType]++;
    }
    return counts;
  }, [folderDocs]);

  const visibleFolderDocs = useMemo(() => {
    if (selectedDocType === "all") return folderDocs;
    return folderDocs.filter((d) => d.docType === selectedDocType);
  }, [folderDocs, selectedDocType]);

  const openImportModal = () => {
    const defaultSem = selectedFolder?.semester ?? selectedSemester;
    const defaultFolders = folders.filter((f) => f.semester === defaultSem);
    const defaultFolder =
      selectedFolder?.id ?? defaultFolders[0]?.id ?? "";

    setEditingDoc(null);
    setPendingFiles([]);
    setFileError(null);
    setDocTitle("");
    setDocSemester(defaultSem);
    setDocFolderId(defaultFolder);
    setDocType(selectedDocType === "all" ? "CM" : selectedDocType);
    setDocKeywords("");
    setDocNotes("");
    setDocModalOpen(true);
  };

  const openEditDocModal = (doc: ResourceDocument) => {
    setEditingDoc(doc);
    setPendingFiles([]);
    setFileError(null);
    setDocTitle(doc.title);
    setDocSemester(doc.semester);
    setDocFolderId(doc.folderId);
    setDocType(doc.docType);
    setDocKeywords(doc.keywords.join(", "));
    setDocNotes(doc.notes ?? "");
    setDocModalOpen(true);
  };

  const handleSelectedFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setFileError(null);
    const valid: File[] = [];
    const rejected: string[] = [];
    for (const file of Array.from(fileList)) {
      if (isSupportedFile(file)) {
        valid.push(file);
      } else {
        rejected.push(file.name);
      }
    }
    if (rejected.length > 0) {
      setFileError(
        `Format non supporté : ${rejected.join(", ")}. Utilise des fichiers PDF ou images.`
      );
    }
    if (valid.length > 0) {
      setPendingFiles(valid);
      if (valid.length === 1 && !docTitle.trim()) {
        setDocTitle(stripExtension(valid[0].name));
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDropFiles = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    handleSelectedFiles(e.dataTransfer.files);
  };

  const handleDocSemesterChange = (nextSem: Semester) => {
    setDocSemester(nextSem);
    const match = folders.find((f) => f.semester === nextSem);
    setDocFolderId(match?.id ?? "");
  };

  const handleSubmitDoc = async (e: FormEvent) => {
    e.preventDefault();
    setFileError(null);

    const parsedKeywords = docKeywords
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);

    if (!editingDoc && pendingFiles.length === 0) {
      setFileError("Sélectionne au moins un fichier PDF ou image à importer.");
      return;
    }

    if (!docFolderId) {
      setFileError(
        "Crée d'abord une Ressource / SAÉ dans ce semestre pour y ranger le fichier."
      );
      return;
    }

    setSubmittingDoc(true);
    try {
      if (editingDoc) {
        await onUpdateDocumentMeta({
          id: editingDoc.id,
          title: docTitle.trim() || editingDoc.title,
          semester: docSemester,
          folderId: docFolderId,
          docType,
          keywords: parsedKeywords,
          notes: docNotes.trim() || undefined,
        });
        if (viewingDoc?.id === editingDoc.id) {
          setViewingDoc((prev) =>
            prev
              ? {
                  ...prev,
                  title: docTitle.trim() || prev.title,
                  semester: docSemester,
                  folderId: docFolderId,
                  docType,
                  keywords: parsedKeywords,
                  notes: docNotes.trim() || undefined,
                }
              : null
          );
        }
      } else {
        for (const file of pendingFiles) {
          const title =
            pendingFiles.length === 1 && docTitle.trim()
              ? docTitle.trim()
              : stripExtension(file.name) || file.name;
          await onImportDocument({
            file,
            title,
            semester: docSemester,
            folderId: docFolderId,
            docType,
            keywords: parsedKeywords,
            notes: docNotes.trim() || undefined,
          });
        }
        // Jump user to the destination semester/folder so they see the imported document immediately
        setSelectedSemester(docSemester);
        setSelectedFolderId(docFolderId);
        setSelectedDocType(docType);
      }
      setDocModalOpen(false);
    } finally {
      setSubmittingDoc(false);
    }
  };

  const openNewFolderModal = () => {
    setFolderSemester(selectedSemester);
    setFolderCode("");
    setFolderName("");
    setFolderKind("ressource");
    setFolderColor(
      FOLDER_COLORS[semesterFolders.length % FOLDER_COLORS.length]
    );
    setFolderModalOpen(true);
  };

  const handleSubmitFolder = async (e: FormEvent) => {
    e.preventDefault();
    if (!folderName.trim() || !folderCode.trim()) return;
    const created = await onCreateFolder({
      semester: folderSemester,
      code: folderCode.trim().toUpperCase(),
      name: folderName.trim(),
      color: folderColor,
      kind: folderKind,
    });
    setFolderModalOpen(false);
    // If opened while inside the import modal, automatically select the new folder
    if (docModalOpen) {
      setDocSemester(created.semester);
      setDocFolderId(created.id);
    } else {
      setSelectedSemester(created.semester);
    }
  };

  const renderDocumentCard = (doc: ResourceDocument, showBreadcrumb: boolean) => {
    const folder = folderMap.get(doc.folderId);
    const typeMeta = DOC_TYPE_META[doc.docType];
    const isPdf = doc.kind === "pdf";

    return (
      <article
        key={doc.id}
        className="ios-card group flex flex-col justify-between gap-3 p-4 transition-all hover:shadow-[var(--shadow-elevated)]"
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => setViewingDoc(doc)}
            className="ios-press flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: isPdf ? "#FF3B3016" : "#007AFF16",
              color: isPdf ? "#FF3B30" : "#007AFF",
            }}
            aria-label={`Ouvrir ${doc.title}`}
          >
            {isPdf ? (
              <FileText className="h-6 w-6" strokeWidth={1.9} />
            ) : (
              <ImageIcon className="h-6 w-6" strokeWidth={1.9} />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setViewingDoc(doc)}
              className="w-full text-left"
            >
              <h3 className="line-clamp-2 text-[15px] font-bold leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                {doc.title}
              </h3>
            </button>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              <span className={`rounded-full px-2 py-0.5 ${typeMeta.colorClass}`}>
                {typeMeta.label}
              </span>
              {showBreadcrumb && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface-secondary)] px-2 py-0.5 text-[var(--text-secondary)]">
                  <span>{doc.semester}</span>
                  {folder && (
                    <>
                      <span>›</span>
                      <span>{folder.code}</span>
                    </>
                  )}
                </span>
              )}
              <span className="text-[var(--text-tertiary)] font-medium">
                {isPdf ? "PDF" : "Image"} · {formatFileSize(doc.sizeBytes)}
              </span>
            </div>
          </div>
        </div>

        {doc.keywords.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {doc.keywords.slice(0, 4).map((kw) => (
              <button
                key={kw}
                type="button"
                onClick={() => setSearch(kw)}
                className="rounded-full bg-[var(--bg-surface-secondary)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
                title={`Rechercher "${kw}"`}
              >
                #{kw}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
          <span className="truncate text-[11.5px] text-[var(--text-tertiary)]">
            {formatDayMonthFr(toLocalDateKey(new Date(doc.createdAt)))} ·{" "}
            {doc.fileName}
          </span>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setViewingDoc(doc)}
              className="ios-press rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[12px] font-semibold text-[var(--accent)]"
            >
              Ouvrir
            </button>
            <button
              type="button"
              onClick={() => openEditDocModal(doc)}
              className="ios-press flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-secondary)] hover:text-[var(--text-primary)]"
              aria-label="Modifier les infos"
              title="Modifier / déplacer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteDoc(doc)}
              className="ios-press flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-tertiary)] hover:bg-[#FF3B30]/12 hover:text-[#FF3B30]"
              aria-label="Supprimer le document"
              title="Supprimer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="text-[30px] font-bold tracking-tight text-[var(--text-primary)] sm:text-[34px]">
            Ressources
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[13.5px] font-medium text-[var(--text-secondary)]">
            <span>
              {documents.length} document{documents.length > 1 ? "s" : ""} ·{" "}
              {formatFileSize(totalBytes)} hors-ligne
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#34C759]/12 px-2 py-0.5 text-[11px] font-semibold text-[#1E8E3E] dark:text-[#5BE37D]">
              <Lock className="h-3 w-3" />
              100 % local
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openNewFolderModal}
            className="ios-press inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-[13.5px] font-semibold text-[var(--text-primary)] shadow-[var(--shadow-card)]"
            title="Ajouter une ressource ou SAÉ"
          >
            <FolderPlus className="h-4 w-4 text-[var(--accent)]" />
            <span className="hidden sm:inline">Dossier</span>
          </button>

          <button
            type="button"
            onClick={openImportModal}
            className="ios-press inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2.5 text-[14px] font-semibold text-white shadow-sm"
          >
            <Upload className="h-4 w-4" strokeWidth={2.4} />
            <span>Importer</span>
          </button>
        </div>
      </header>

      {/* Search bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[var(--text-tertiary)]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher un cours, mot-clé, FDS, R1.04, annales…"
          className="h-12 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-11 pr-10 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] shadow-[var(--shadow-card)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch("")}
            className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]"
            aria-label="Effacer la recherche"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* SEARCH RESULTS MODE */}
      {isSearching ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <p className="text-[13.5px] font-semibold text-[var(--text-secondary)]">
              {searchResults.length} résultat
              {searchResults.length > 1 ? "s" : ""} sur tous les semestres (S1–S6)
            </p>
            <button
              type="button"
              onClick={() => setSearch("")}
              className="text-[12.5px] font-semibold text-[var(--accent)] hover:underline"
            >
              Retour aux dossiers
            </button>
          </div>

          {searchResults.length === 0 ? (
            <div className="ios-card flex flex-col items-center justify-center px-6 py-12 text-center">
              <Search className="mb-3 h-7 w-7 text-[var(--text-tertiary)]" />
              <p className="text-[15.5px] font-semibold text-[var(--text-primary)]">
                Aucun document pour « {trimmedSearch} »
              </p>
              <p className="mt-1 max-w-sm text-[13px] text-[var(--text-secondary)]">
                Essaie un autre mot-clé, un code ressource (ex. R1.04) ou importe un nouveau PDF ou image.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {searchResults.map((doc) => renderDocumentCard(doc, true))}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Level 1: Semester Selector (S1–S6) */}
          <div className="ios-card p-1.5">
            <div className="grid grid-cols-6 gap-1">
              {SEMESTERS.map((sem) => {
                const active = selectedSemester === sem;
                const count = docCountBySemester.get(sem) ?? 0;
                return (
                  <button
                    key={sem}
                    type="button"
                    onClick={() => {
                      setSelectedSemester(sem);
                      setSelectedFolderId(null);
                      setSelectedDocType("all");
                    }}
                    className={`ios-press flex flex-col items-center justify-center rounded-2xl py-2 transition-all sm:flex-row sm:gap-1.5 ${
                      active
                        ? "bg-[var(--accent)] text-white shadow-sm"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span className="text-[13.5px] font-bold">{sem}</span>
                    {count > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                          active
                            ? "bg-white/25 text-white"
                            : "bg-[var(--bg-surface-secondary)] text-[var(--text-tertiary)]"
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Breadcrumb when inside a Ressource / SAÉ */}
          {selectedFolder ? (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFolderId(null);
                      setSelectedDocType("all");
                    }}
                    className="ios-press inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-[var(--bg-surface)] px-3 text-[13px] font-semibold text-[var(--accent)] border border-[var(--border-subtle)] shadow-[var(--shadow-card)]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>{selectedFolder.semester}</span>
                  </button>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: `${selectedFolder.color}1C`,
                          color: selectedFolder.color,
                        }}
                      >
                        {selectedFolder.code}
                      </span>
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-tertiary)]">
                        {selectedFolder.kind === "sae" ? "SAÉ" : "Ressource"}
                      </span>
                    </div>
                    <h2 className="mt-0.5 truncate text-[19px] font-bold text-[var(--text-primary)] sm:text-[21px]">
                      {selectedFolder.name}
                    </h2>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setConfirmDeleteFolder(selectedFolder)}
                  className="ios-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-tertiary)] border border-[var(--border-subtle)] hover:text-[#FF3B30]"
                  title="Supprimer cette ressource"
                  aria-label="Supprimer cette ressource"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {/* Level 3: Type Filter (CM / TD / TP / Annales) */}
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedDocType("all")}
                  className={`ios-press inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${
                    selectedDocType === "all"
                      ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                      : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]"
                  }`}
                >
                  <span>Tous</span>
                  <span className="text-[11px] opacity-75 tabular-nums">
                    {folderDocs.length}
                  </span>
                </button>

                {DOC_TYPES.map((type) => {
                  const active = selectedDocType === type;
                  const count = folderDocTypeCounts[type];
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setSelectedDocType(type)}
                      className={`ios-press inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${
                        active
                          ? "bg-[var(--accent)] text-white shadow-sm"
                          : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]"
                      }`}
                    >
                      <span>{type}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                          active
                            ? "bg-white/25 text-white"
                            : "bg-[var(--bg-surface-secondary)] text-[var(--text-tertiary)]"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Documents List */}
              {visibleFolderDocs.length === 0 ? (
                <div className="ios-card flex flex-col items-center justify-center px-6 py-12 text-center">
                  <div
                    className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl"
                    style={{
                      backgroundColor: `${selectedFolder.color}16`,
                      color: selectedFolder.color,
                    }}
                  >
                    <FileUp className="h-6 w-6" />
                  </div>
                  <p className="text-[15.5px] font-semibold text-[var(--text-primary)]">
                    Aucun document{" "}
                    {selectedDocType !== "all" ? `en ${selectedDocType}` : "ici"}
                  </p>
                  <p className="mt-1 max-w-xs text-[13px] text-[var(--text-secondary)]">
                    Importe un PDF ou une photo de cours pour le consulter hors-ligne directement dans l&apos;app.
                  </p>
                  <button
                    type="button"
                    onClick={openImportModal}
                    className="ios-press mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2 text-[13px] font-semibold text-white"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Importer un fichier</span>
                  </button>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {visibleFolderDocs.map((doc) => renderDocumentCard(doc, false))}
                </div>
              )}
            </section>
          ) : (
            /* Level 2: Ressources / SAÉ Folder Grid */
            <section className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[15px] font-bold text-[var(--text-primary)]">
                  Ressources & SAÉ — {selectedSemester}
                </h2>
                <span className="text-[12px] font-medium text-[var(--text-tertiary)]">
                  {semesterFolders.length} dossier
                  {semesterFolders.length > 1 ? "s" : ""}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {semesterFolders.map((folder) => {
                  const count = docCountByFolder.get(folder.id) ?? 0;
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => {
                        setSelectedFolderId(folder.id);
                        setSelectedDocType("all");
                      }}
                      className="ios-card ios-press group flex flex-col justify-between p-4 text-left hover:shadow-[var(--shadow-elevated)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className="flex h-11 w-11 items-center justify-center rounded-2xl"
                          style={{
                            backgroundColor: `${folder.color}18`,
                            color: folder.color,
                          }}
                        >
                          <Folder className="h-5.5 w-5.5 fill-current opacity-85" />
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span
                            className="rounded-full px-2 py-0.5 text-[10.5px] font-bold"
                            style={{
                              backgroundColor: `${folder.color}16`,
                              color: folder.color,
                            }}
                          >
                            {folder.code}
                          </span>
                          <ChevronRight className="h-4 w-4 text-[var(--text-tertiary)] transition-transform group-hover:translate-x-0.5" />
                        </div>
                      </div>

                      <div className="mt-3.5">
                        <h3 className="line-clamp-2 text-[15px] font-bold leading-snug text-[var(--text-primary)]">
                          {folder.name}
                        </h3>
                        <p className="mt-1 text-[12px] font-medium text-[var(--text-secondary)]">
                          {folder.kind === "sae" ? "SAÉ" : "Ressource"} ·{" "}
                          {count === 0
                            ? "Vide"
                            : `${count} document${count > 1 ? "s" : ""}`}
                        </p>
                      </div>
                    </button>
                  );
                })}

                {/* Quick Add Ressource/SAÉ card */}
                <button
                  type="button"
                  onClick={openNewFolderModal}
                  className="ios-press flex min-h-[128px] flex-col items-center justify-center gap-2 rounded-[22px] border-2 border-dashed border-[var(--border-strong)] bg-transparent p-4 text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                >
                  <Plus className="h-6 w-6" />
                  <span className="text-[13px] font-semibold">
                    Ajouter une ressource ({selectedSemester})
                  </span>
                </button>
              </div>
            </section>
          )}
        </>
      )}

      {/* Privacy & Offline Footer Note */}
      <p className="flex items-center justify-center gap-1.5 pt-2 text-center text-[11.5px] font-medium text-[var(--text-tertiary)]">
        <Lock className="h-3 w-3 shrink-0" />
        <span>
          Stockage privé local (IndexedDB) · Aucune clé API · Tout reste accessible hors-ligne sur cet appareil.
        </span>
      </p>

      {/* Document Viewer Modal */}
      <DocumentViewerModal
        doc={viewingDoc}
        folder={viewingDoc ? folderMap.get(viewingDoc.folderId) ?? null : null}
        onClose={() => setViewingDoc(null)}
        onEdit={(doc) => openEditDocModal(doc)}
        onCreateMindMap={onCreateMindMapFromDoc}
      />

      {/* Import / Edit Document Sheet Modal */}
      {docModalOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/35 p-0 backdrop-blur-[3px] sm:items-center sm:p-4 animate-fade-in"
          onClick={() => setDocModalOpen(false)}
        >
          <div
            className="animate-sheet-up max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-elevated)] sm:max-w-lg sm:rounded-[28px] sm:p-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
                  {editingDoc
                    ? "Modifier le document"
                    : "Importer un PDF ou une image"}
                </h2>
                <p className="text-[12.5px] text-[var(--text-secondary)]">
                  Classé en Semestre › Ressource / SAÉ › Type (hors-ligne)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDocModalOpen(false)}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitDoc} className="space-y-4">
              {/* File picker (create mode only) */}
              {!editingDoc && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={handleDropFiles}
                  className={`flex flex-col items-center justify-center rounded-3xl border-2 border-dashed p-5 text-center transition-colors ${
                    dragActive
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--border-strong)] bg-[var(--bg-surface-secondary)]/70"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => handleSelectedFiles(e.target.files)}
                  />
                  <FileUp className="mb-2 h-6 w-6 text-[var(--accent)]" />
                  {pendingFiles.length === 0 ? (
                    <>
                      <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                        Glisse tes PDF / photos ici
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-[var(--text-secondary)]">
                        PDF, PNG, JPG, WebP, SVG
                      </p>
                    </>
                  ) : (
                    <div className="w-full space-y-1">
                      <p className="text-[13px] font-bold text-[#1E8E3E] dark:text-[#5BE37D]">
                        {pendingFiles.length} fichier
                        {pendingFiles.length > 1 ? "s" : ""} sélectionné
                        {pendingFiles.length > 1 ? "s" : ""}
                      </p>
                      <p className="truncate text-[11.5px] text-[var(--text-secondary)]">
                        {pendingFiles
                          .map((f) => `${f.name} (${formatFileSize(f.size)})`)
                          .join(" · ")}
                      </p>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="ios-press mt-3 rounded-full bg-[var(--bg-surface)] px-4 py-1.5 text-[12.5px] font-semibold text-[var(--accent)] border border-[var(--border-subtle)] shadow-sm"
                  >
                    {pendingFiles.length === 0
                      ? "Choisir un fichier"
                      : "Changer les fichiers"}
                  </button>
                </div>
              )}

              {/* Title (single file or edit mode) */}
              {(editingDoc || pendingFiles.length <= 1) && (
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                    Titre du document
                  </label>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Ex. CM Risque chimique — FDS & CLP"
                    className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3.5 text-[14.5px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                  />
                </div>
              )}

              {/* Semester & Folder */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                    Semestre
                  </label>
                  <select
                    value={docSemester}
                    onChange={(e) =>
                      handleDocSemesterChange(e.target.value as Semester)
                    }
                    className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] font-semibold text-[var(--text-primary)] focus:outline-none"
                  >
                    {SEMESTERS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-[12.5px] font-semibold text-[var(--text-secondary)]">
                      Ressource / SAÉ
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setFolderSemester(docSemester);
                        setFolderCode("");
                        setFolderName("");
                        setFolderKind("ressource");
                        setFolderModalOpen(true);
                      }}
                      className="text-[11.5px] font-semibold text-[var(--accent)]"
                    >
                      + Nouvelle
                    </button>
                  </div>
                  <select
                    value={docFolderId}
                    onChange={(e) => setDocFolderId(e.target.value)}
                    className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] font-medium text-[var(--text-primary)] focus:outline-none"
                  >
                    {modalSemesterFolders.length === 0 ? (
                      <option value="">Aucune ressource dans {docSemester}</option>
                    ) : (
                      modalSemesterFolders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.code} — {f.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {/* Type */}
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  Type de document
                </label>
                <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-[var(--bg-surface-secondary)] p-1">
                  {DOC_TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDocType(t)}
                      className={`ios-press rounded-xl py-2 text-[12.5px] font-semibold transition-all ${
                        docType === t
                          ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Keywords */}
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  Mots-clés (séparés par des virgules)
                </label>
                <input
                  type="text"
                  value={docKeywords}
                  onChange={(e) => setDocKeywords(e.target.value)}
                  placeholder="Ex. FDS, CLP, DUERP, examen…"
                  className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3.5 text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  Notes (optionnel)
                </label>
                <textarea
                  rows={2}
                  value={docNotes}
                  onChange={(e) => setDocNotes(e.target.value)}
                  placeholder="Résumé rapide, chapitres couverts, points à retenir…"
                  className="w-full resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] p-3 text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                />
              </div>

              {fileError && (
                <div className="rounded-2xl bg-[#FF3B30]/12 px-4 py-2.5 text-[12.5px] font-medium text-[#D92D20] dark:text-[#FF6961]">
                  {fileError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setDocModalOpen(false)}
                  className="ios-press rounded-2xl bg-[var(--bg-surface-secondary)] px-4 py-2.5 text-[14px] font-semibold text-[var(--text-secondary)]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submittingDoc}
                  className="ios-press rounded-2xl bg-[var(--accent)] px-5 py-2.5 text-[14px] font-semibold text-white shadow-sm disabled:opacity-50"
                >
                  {submittingDoc
                    ? "Enregistrement…"
                    : editingDoc
                      ? "Enregistrer"
                      : pendingFiles.length > 1
                        ? `Importer (${pendingFiles.length})`
                        : "Importer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Ressource / SAÉ Folder Modal */}
      {folderModalOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-end justify-center bg-black/35 p-0 backdrop-blur-[3px] sm:items-center sm:p-4 animate-fade-in"
          onClick={() => setFolderModalOpen(false)}
        >
          <div
            className="animate-sheet-up w-full rounded-t-[28px] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-elevated)] sm:max-w-md sm:rounded-[28px] sm:p-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[19px] font-bold text-[var(--text-primary)]">
                Nouvelle Ressource / SAÉ
              </h2>
              <button
                type="button"
                onClick={() => setFolderModalOpen(false)}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)]"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitFolder} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                    Semestre
                  </label>
                  <select
                    value={folderSemester}
                    onChange={(e) => setFolderSemester(e.target.value as Semester)}
                    className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3 text-[14px] font-semibold text-[var(--text-primary)] focus:outline-none"
                  >
                    {SEMESTERS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                    Catégorie
                  </label>
                  <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[var(--bg-surface-secondary)] p-1">
                    {(
                      [
                        { id: "ressource", label: "Ressource" },
                        { id: "sae", label: "SAÉ" },
                      ] as const
                    ).map((k) => (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => setFolderKind(k.id)}
                        className={`rounded-xl py-1.5 text-[12px] font-semibold ${
                          folderKind === k.id
                            ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                            : "text-[var(--text-secondary)]"
                        }`}
                      >
                        {k.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  Code (ex. R2.03 ou SAÉ 2.02)
                </label>
                <input
                  type="text"
                  required
                  value={folderCode}
                  onChange={(e) => setFolderCode(e.target.value)}
                  placeholder={folderKind === "sae" ? "SAÉ 2.02" : "R2.03"}
                  className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3.5 text-[14px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  Intitulé
                </label>
                <input
                  type="text"
                  required
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder="Ex. Gestion des risques biologiques"
                  className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] px-3.5 text-[14px] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  Couleur
                </label>
                <div className="flex flex-wrap gap-2">
                  {FOLDER_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setFolderColor(hex)}
                      className={`h-8 w-8 rounded-full transition-transform ${
                        folderColor === hex
                          ? "scale-110 ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]"
                          : "opacity-80 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Couleur ${hex}`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFolderModalOpen(false)}
                  className="ios-press rounded-2xl bg-[var(--bg-surface-secondary)] px-4 py-2.5 text-[13.5px] font-semibold text-[var(--text-secondary)]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="ios-press rounded-2xl bg-[var(--accent)] px-5 py-2.5 text-[13.5px] font-semibold text-white"
                >
                  Créer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Document Confirmation */}
      {confirmDeleteDoc && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/35 p-4 backdrop-blur-[3px] animate-fade-in"
          onClick={() => setConfirmDeleteDoc(null)}
        >
          <div
            className="animate-sheet-up w-full max-w-xs rounded-[26px] bg-[var(--bg-surface)] p-5 text-center shadow-[var(--shadow-elevated)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FF3B30]/12 text-[#FF3B30]">
              <Trash2 className="h-5 w-5" />
            </div>
            <h3 className="text-[17px] font-bold text-[var(--text-primary)]">
              Supprimer ce document ?
            </h3>
            <p className="mt-1 truncate text-[13px] font-medium text-[var(--text-secondary)]">
              {confirmDeleteDoc.title}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteDoc(null)}
                className="ios-press rounded-2xl bg-[var(--bg-surface-secondary)] py-2.5 text-[14px] font-semibold text-[var(--text-primary)]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  if (viewingDoc?.id === confirmDeleteDoc.id) {
                    setViewingDoc(null);
                  }
                  onDeleteDocument(confirmDeleteDoc.id);
                  setConfirmDeleteDoc(null);
                }}
                className="ios-press rounded-2xl bg-[#FF3B30] py-2.5 text-[14px] font-semibold text-white"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Folder Confirmation */}
      {confirmDeleteFolder && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/35 p-4 backdrop-blur-[3px] animate-fade-in"
          onClick={() => setConfirmDeleteFolder(null)}
        >
          <div
            className="animate-sheet-up w-full max-w-xs rounded-[26px] bg-[var(--bg-surface)] p-5 text-center shadow-[var(--shadow-elevated)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FF3B30]/12 text-[#FF3B30]">
              <Trash2 className="h-5 w-5" />
            </div>
            <h3 className="text-[17px] font-bold text-[var(--text-primary)]">
              Supprimer ce dossier ?
            </h3>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
              {confirmDeleteFolder.code} — {confirmDeleteFolder.name}
              {(docCountByFolder.get(confirmDeleteFolder.id) ?? 0) > 0 && (
                <>
                  {" "}
                  et ses {docCountByFolder.get(confirmDeleteFolder.id)}{" "}
                  document(s) locaux.
                </>
              )}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteFolder(null)}
                className="ios-press rounded-2xl bg-[var(--bg-surface-secondary)] py-2.5 text-[14px] font-semibold text-[var(--text-primary)]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteFolder(confirmDeleteFolder.id);
                  setSelectedFolderId(null);
                  setConfirmDeleteFolder(null);
                }}
                className="ios-press rounded-2xl bg-[#FF3B30] py-2.5 text-[14px] font-semibold text-white"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

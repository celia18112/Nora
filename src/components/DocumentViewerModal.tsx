"use client";

import { useEffect, useState } from "react";
import {
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Network,
  Pencil,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { ResourceDocument, ResourceFolder } from "@/lib/types";
import { getResourceDocumentBlob } from "@/lib/db";

interface DocumentViewerModalProps {
  doc: ResourceDocument | null;
  folder: ResourceFolder | null;
  onClose: () => void;
  onEdit: (doc: ResourceDocument) => void;
  onCreateMindMap?: (doc: ResourceDocument) => void;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} Ko`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}

export function DocumentViewerModal({
  doc,
  folder,
  onClose,
  onEdit,
  onCreateMindMap,
}: DocumentViewerModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    if (!doc) {
      return;
    }

    let active = true;
    let objectUrl: string | null = null;

    const raf = window.requestAnimationFrame(() => {
      if (!active) return;
      setLoading(true);
      setError(null);
      setBlobUrl(null);
      setZoom(1);
      setRotation(0);
    });

    getResourceDocumentBlob(doc.id)
      .then((blob) => {
        if (!active) return;
        if (!blob) {
          setError(
            "Le fichier local est introuvable dans IndexedDB. Réimporte-le si nécessaire."
          );
          setLoading(false);
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError("Impossible d'ouvrir ce document depuis le stockage local.");
        setLoading(false);
      });

    return () => {
      active = false;
      window.cancelAnimationFrame(raf);
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [doc]);

  useEffect(() => {
    if (!doc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [doc, onClose]);

  if (!doc) return null;

  const handleDownload = () => {
    if (!blobUrl) return;
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = doc.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/60 p-0 backdrop-blur-sm sm:p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={doc.title}
    >
      <div
        className="animate-sheet-up flex h-dvh w-full flex-col overflow-hidden bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)] sm:h-[90dvh] sm:max-w-5xl sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3 pt-safe sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
              style={{
                backgroundColor:
                  doc.kind === "pdf" ? "#FF3B3018" : "#007AFF18",
                color: doc.kind === "pdf" ? "#FF3B30" : "#007AFF",
              }}
            >
              {doc.kind === "pdf" ? (
                <FileText className="h-5 w-5" />
              ) : (
                <ImageIcon className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-[15.5px] font-bold text-[var(--text-primary)] sm:text-[17px]">
                {doc.title}
              </h2>
              <p className="truncate text-[12px] font-medium text-[var(--text-secondary)]">
                {doc.semester}
                {folder ? ` › ${folder.code}` : ""} › {doc.docType} ·{" "}
                {formatFileSize(doc.sizeBytes)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {doc.kind === "image" && blobUrl && (
              <div className="hidden items-center gap-1 rounded-full bg-[var(--bg-surface-secondary)] p-1 sm:flex">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  className="ios-press flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                  aria-label="Zoom arrière"
                  title="Zoom arrière"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setRotation(0);
                  }}
                  className="px-2 text-[11.5px] font-bold tabular-nums text-[var(--text-secondary)]"
                  title="Réinitialiser la vue"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  className="ios-press flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                  aria-label="Zoom avant"
                  title="Zoom avant"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="ios-press flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                  aria-label="Pivoter"
                  title="Pivoter à 90°"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {onCreateMindMap && (
              <button
                type="button"
                onClick={() => {
                  onCreateMindMap(doc);
                  onClose();
                }}
                className="ios-press inline-flex h-9 items-center gap-1.5 rounded-full bg-[#AF52DE]/14 px-3 text-[12.5px] font-semibold text-[#8934B8] dark:text-[#DA8FFF]"
                title="Transformer ce cours en carte mentale"
              >
                <Network className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Carte mentale</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onEdit(doc)}
              className="ios-press flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              aria-label="Modifier les infos du document"
              title="Modifier les infos"
            >
              <Pencil className="h-4 w-4" />
            </button>

            {blobUrl && (
              <>
                <a
                  href={blobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ios-press flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  aria-label="Ouvrir dans un nouvel onglet"
                  title="Ouvrir en plein écran"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="ios-press inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3 text-[12.5px] font-semibold text-[var(--accent)]"
                  title="Télécharger une copie"
                >
                  <Download className="h-4 w-4" />
                  <span className="hidden sm:inline">Télécharger</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="ios-press flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-primary)]"
              aria-label="Fermer l'aperçu"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </header>

        {/* Viewer Body */}
        <div className="relative flex-1 overflow-auto bg-[var(--bg-canvas)]">
          {loading && (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-[var(--text-secondary)]">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]" />
              <p className="text-[13px] font-medium">
                Chargement depuis IndexedDB…
              </p>
            </div>
          )}

          {error && (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              <p className="max-w-sm rounded-2xl bg-[#FF3B30]/12 px-5 py-4 text-[13.5px] font-medium text-[#D92D20] dark:text-[#FF6961]">
                {error}
              </p>
            </div>
          )}

          {!loading && !error && blobUrl && doc.kind === "pdf" && (
            <div className="flex h-full flex-col">
              <iframe
                src={`${blobUrl}#toolbar=1&navpanes=0`}
                title={doc.title}
                className="h-full w-full flex-1 border-0 bg-white"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-[11.5px] text-[var(--text-secondary)] sm:hidden">
                <span>Si le PDF ne s&apos;affiche pas sur mobile :</span>
                <a
                  href={blobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[var(--accent)]"
                >
                  Ouvrir plein écran
                </a>
              </div>
            </div>
          )}

          {!loading && !error && blobUrl && doc.kind === "image" && (
            <div className="flex min-h-full items-center justify-center p-4 sm:p-8">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={blobUrl}
                alt={doc.title}
                className="max-w-full rounded-2xl shadow-[var(--shadow-elevated)] transition-transform duration-200 select-none"
                style={{
                  transform: `scale(${zoom}) rotate(${rotation}deg)`,
                  transformOrigin: "center center",
                }}
              />
            </div>
          )}
        </div>

        {/* Footer metadata (keywords & notes) */}
        {(doc.keywords.length > 0 || doc.notes) && (
          <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 pb-safe sm:px-5">
            {doc.keywords.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {doc.keywords.map((kw) => (
                  <span
                    key={kw}
                    className="rounded-full bg-[var(--bg-surface-secondary)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]"
                  >
                    #{kw}
                  </span>
                ))}
              </div>
            )}
            {doc.notes && (
              <p
                className={`text-[12.5px] leading-relaxed text-[var(--text-secondary)] ${
                  doc.keywords.length > 0 ? "mt-2" : ""
                }`}
              >
                {doc.notes}
              </p>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}

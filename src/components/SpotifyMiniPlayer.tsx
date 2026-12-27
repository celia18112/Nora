"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Disc3,
  ExternalLink,
  LogOut,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from "lucide-react";
import type { SpotifyTrackState } from "@/lib/types";

interface SpotifyMiniPlayerProps {
  onNotify?: (text: string, tone?: "success" | "info" | "error") => void;
}

const PREVIEW_TRACKS: Array<SpotifyTrackState & { accent: string }> = [
  {
    title: "Lo-Fi Focus · Session DUERP",
    artist: "Chill Study Beats",
    album: "Mode aperçu Spotify",
    isPlaying: false,
    progressMs: 46000,
    durationMs: 162000,
    accent: "#1DB954",
  },
  {
    title: "Ambient Lab · Chimie & FDS",
    artist: "Deep Concentration",
    album: "Mode aperçu Spotify",
    isPlaying: false,
    progressMs: 72000,
    durationMs: 198000,
    accent: "#007AFF",
  },
  {
    title: "Calm Piano · Prépa Partiels",
    artist: "Lyon Study Radio",
    album: "Mode aperçu Spotify",
    isPlaying: false,
    progressMs: 28000,
    durationMs: 175000,
    accent: "#AF52DE",
  },
];

function formatMmSs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function SpotifyMiniPlayer({ onNotify }: SpotifyMiniPlayerProps) {
  const [configured, setConfigured] = useState(false);
  const [connected, setConnected] = useState(false);
  const [liveTrack, setLiveTrack] = useState<SpotifyTrackState | null>(null);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewProgressMs, setPreviewProgressMs] = useState(
    PREVIEW_TRACKS[0].progressMs
  );
  const [busy, setBusy] = useState(false);

  const refreshStatus = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    try {
      const res = await fetch("/api/spotify/status");
      if (!res.ok) return;
      const data = (await res.json()) as {
        configured?: boolean;
        connected?: boolean;
        track?: SpotifyTrackState | null;
      };
      setConfigured(Boolean(data.configured));
      setConnected(Boolean(data.connected));
      setLiveTrack(data.track ?? null);
    } catch {
      // Offline / preview fallback
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  // Poll playback when connected
  useEffect(() => {
    if (!connected) return;
    const id = window.setInterval(() => {
      void refreshStatus();
    }, 8000);
    return () => window.clearInterval(id);
  }, [connected, refreshStatus]);

  // Animate preview bar when playing in preview mode
  useEffect(() => {
    if (connected || !previewPlaying) return;
    const current = PREVIEW_TRACKS[previewIdx];
    const id = window.setInterval(() => {
      setPreviewProgressMs((prev) => {
        if (prev + 1000 >= current.durationMs) return 0;
        return prev + 1000;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [connected, previewPlaying, previewIdx]);

  const activePreview = PREVIEW_TRACKS[previewIdx];
  const displayTrack: SpotifyTrackState = connected
    ? liveTrack ?? {
        title: "Spotify connecté",
        artist: "Lance une musique sur ton appareil",
        album: "En attente de lecture",
        isPlaying: false,
        progressMs: 0,
        durationMs: 180000,
      }
    : {
        ...activePreview,
        isPlaying: previewPlaying,
        progressMs: previewProgressMs,
      };

  const progressPct = Math.min(
    100,
    Math.round(
      (displayTrack.progressMs / Math.max(1, displayTrack.durationMs)) * 100
    )
  );

  const handleControl = async (
    action: "play" | "pause" | "next" | "previous"
  ) => {
    if (!connected) {
      if (action === "play") setPreviewPlaying(true);
      else if (action === "pause") setPreviewPlaying(false);
      else if (action === "next") {
        const next = (previewIdx + 1) % PREVIEW_TRACKS.length;
        setPreviewIdx(next);
        setPreviewProgressMs(PREVIEW_TRACKS[next].progressMs);
      } else if (action === "previous") {
        const prev =
          (previewIdx - 1 + PREVIEW_TRACKS.length) % PREVIEW_TRACKS.length;
        setPreviewIdx(prev);
        setPreviewProgressMs(PREVIEW_TRACKS[prev].progressMs);
      }
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/spotify/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        onNotify?.(
          err.error || "Ouvre Spotify sur un appareil pour contrôler la lecture.",
          "info"
        );
        return;
      }
      window.setTimeout(() => {
        void refreshStatus();
      }, 450);
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    await fetch("/api/spotify/disconnect", { method: "POST" });
    setConnected(false);
    setLiveTrack(null);
    onNotify?.("Compte Spotify déconnecté", "info");
  };

  return (
    <section
      className="ios-card relative overflow-hidden px-4 py-3.5 sm:px-5"
      aria-label="Mini-lecteur Spotify"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Cover + Track Info */}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {displayTrack.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={displayTrack.coverUrl}
              alt={displayTrack.album}
              className="h-11 w-11 shrink-0 rounded-2xl object-cover shadow-sm"
            />
          ) : (
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm"
              style={{
                background: connected
                  ? "linear-gradient(135deg, #1DB954, #15803D)"
                  : `linear-gradient(135deg, ${activePreview.accent}, #1C1C1E)`,
              }}
            >
              {displayTrack.isPlaying ? (
                <Disc3 className="h-5 w-5 animate-spin" />
              ) : (
                <Music2 className="h-5 w-5" />
              )}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-[14px] font-bold text-[var(--text-primary)]">
                {displayTrack.title}
              </p>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  connected
                    ? "bg-[#1DB954]/15 text-[#15803D] dark:text-[#1ED760]"
                    : "bg-[var(--bg-surface-secondary)] text-[var(--text-tertiary)]"
                }`}
              >
                {connected ? "Spotify" : "Aperçu"}
              </span>
            </div>
            <p className="truncate text-[12px] font-medium text-[var(--text-secondary)]">
              {displayTrack.artist} ·{" "}
              <span className="tabular-nums">
                {formatMmSs(displayTrack.progressMs)} /{" "}
                {formatMmSs(displayTrack.durationMs)}
              </span>
            </p>
          </div>
        </div>

        {/* Right: Controls + Connect button */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleControl("previous")}
            className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-primary)]"
            aria-label="Piste précédente"
          >
            <SkipBack className="h-3.5 w-3.5 fill-current" />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void handleControl(displayTrack.isPlaying ? "pause" : "play")
            }
            className="ios-press flex h-9 w-9 items-center justify-center rounded-full bg-[#1DB954] text-white shadow-sm"
            aria-label={displayTrack.isPlaying ? "Pause" : "Lecture"}
          >
            {displayTrack.isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleControl("next")}
            className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-primary)]"
            aria-label="Piste suivante"
          >
            <SkipForward className="h-3.5 w-3.5 fill-current" />
          </button>

          {connected ? (
            <button
              type="button"
              onClick={handleDisconnect}
              className="ios-press ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-tertiary)] hover:text-[#FF3B30]"
              title="Déconnecter Spotify"
              aria-label="Déconnecter Spotify"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          ) : configured ? (
            <a
              href="/api/spotify/login"
              className="ios-press ml-1 inline-flex h-8 items-center gap-1 rounded-full bg-[#1DB954]/14 px-3 text-[11.5px] font-bold text-[#15803D] dark:text-[#1ED760]"
            >
              <span>Connecter</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          ) : (
            <button
              type="button"
              onClick={() =>
                onNotify?.(
                  "Mode aperçu : ajoute SPOTIFY_CLIENT_ID et SPOTIFY_CLIENT_SECRET dans .env.local (serveur uniquement) pour connecter ton compte.",
                  "info"
                )
              }
              className="ios-press ml-1 rounded-full bg-[var(--bg-surface-secondary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]"
            >
              Connecter
            </button>
          )}
        </div>
      </div>

      {/* Slim bottom progress bar */}
      <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
        <div
          className="h-full rounded-full bg-[#1DB954] transition-all duration-500"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </section>
  );
}

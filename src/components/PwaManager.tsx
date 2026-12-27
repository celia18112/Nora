"use client";

import { useEffect, useState } from "react";
import { Download, WifiOff } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function usePwaStatus() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const raf = window.requestAnimationFrame(() => {
      setIsOffline(!navigator.onLine);
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone ===
          true;
      setIsInstalled(standalone);
    });

    // Register service worker in production/HTTPS/localhost
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {
          // Silently ignore in restricted dev environments
        });
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const promptInstall = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    canInstall: Boolean(deferredPrompt) && !isInstalled,
    isInstalled,
    isOffline,
    promptInstall,
  };
}

export function OfflineBadge({ isOffline }: { isOffline: boolean }) {
  if (!isOffline) return null;
  return (
    <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FF9500]/15 px-2.5 py-1 text-[11px] font-semibold text-[#C96B00] dark:text-[#FFB340]">
      <WifiOff className="h-3 w-3" />
      <span>Hors ligne</span>
    </div>
  );
}

export function InstallAppButton({
  canInstall,
  onInstall,
  compact = false,
}: {
  canInstall: boolean;
  onInstall: () => void;
  compact?: boolean;
}) {
  if (!canInstall) return null;
  if (compact) {
    return (
      <button
        type="button"
        onClick={onInstall}
        className="ios-press inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]"
        title="Installer l'application"
        aria-label="Installer l'application"
      >
        <Download className="h-4 w-4" />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onInstall}
      className="ios-press flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-3.5 py-2.5 text-[13px] font-semibold text-white shadow-sm hover:opacity-95"
    >
      <Download className="h-4 w-4" />
      <span>Installer l&apos;application</span>
    </button>
  );
}

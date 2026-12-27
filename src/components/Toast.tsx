"use client";

import { CheckCircle2, Info, AlertCircle } from "lucide-react";

export interface ToastMessage {
  id: number;
  text: string;
  tone?: "success" | "info" | "error";
}

export function Toast({ toast }: { toast: ToastMessage | null }) {
  if (!toast) return null;

  const Icon =
    toast.tone === "error"
      ? AlertCircle
      : toast.tone === "info"
        ? Info
        : CheckCircle2;

  const iconColor =
    toast.tone === "error"
      ? "text-[#FF3B30] dark:text-[#FF453A]"
      : toast.tone === "info"
        ? "text-[#007AFF] dark:text-[#0A84FF]"
        : "text-[#34C759] dark:text-[#30D158]";

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-4 z-[90] flex justify-center px-4 md:top-6"
    >
      <div className="ios-glass animate-sheet-up flex max-w-md items-center gap-2.5 rounded-full border border-[var(--border-subtle)] px-4 py-2.5 shadow-[var(--shadow-elevated)]">
        <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} />
        <span className="text-[13px] font-medium text-[var(--text-primary)]">
          {toast.text}
        </span>
      </div>
    </div>
  );
}

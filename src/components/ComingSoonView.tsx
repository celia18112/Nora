"use client";

import type { LucideIcon } from "lucide-react";
import { Sparkles } from "lucide-react";

interface ComingSoonViewProps {
  title: string;
  subtitle: string;
  description: string;
  icon: LucideIcon;
  color: string;
  features: string[];
}

export function ComingSoonView({
  title,
  subtitle,
  description,
  icon: Icon,
  color,
  features,
}: ComingSoonViewProps) {
  return (
    <div className="mx-auto flex min-h-[68vh] max-w-2xl flex-col items-center justify-center px-1 py-10 text-center">
      <div className="ios-card w-full p-8 sm:p-11">
        <div
          className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-[22px] shadow-sm"
          style={{
            backgroundColor: `${color}18`,
            color,
          }}
        >
          <Icon className="h-8 w-8" strokeWidth={1.8} />
        </div>

        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface-secondary)] px-3 py-1 text-[12px] font-semibold text-[var(--text-secondary)]">
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>À venir</span>
        </div>

        <h1 className="text-[26px] font-bold tracking-tight text-[var(--text-primary)] sm:text-[30px]">
          {title}
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[var(--text-secondary)]">
          {subtitle}
        </p>
        <p className="mx-auto mt-4 max-w-md text-[14px] leading-relaxed text-[var(--text-secondary)]">
          {description}
        </p>

        <div className="mx-auto mt-7 grid max-w-md gap-2.5 text-left">
          {features.map((feat) => (
            <div
              key={feat}
              className="flex items-center gap-3 rounded-2xl bg-[var(--bg-surface-secondary)] px-4 py-3 text-[13px] font-medium text-[var(--text-primary)]"
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: color }}
              />
              <span>{feat}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

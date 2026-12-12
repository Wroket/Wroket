"use client";

import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  hint?: string;
  action?: ReactNode;
  className?: string;
  /** Tighter padding for mid-page section voids (cards, panels). */
  compact?: boolean;
}

/**
 * Shared empty-state chrome for Archives / Settings / mid-page sections.
 */
export default function EmptyState({ title, hint, action, className = "", compact = false }: EmptyStateProps) {
  return (
    <div className={`${compact ? "text-center py-4 px-3 space-y-1.5" : "text-center py-8 px-4 space-y-2"} ${className}`}>
      <p className="text-sm font-medium text-zinc-600 dark:text-slate-300">{title}</p>
      {hint ? <p className="text-xs text-zinc-500 dark:text-slate-400 max-w-md mx-auto">{hint}</p> : null}
      {action ? <div className={`${compact ? "pt-1" : "pt-2"} flex justify-center`}>{action}</div> : null}
    </div>
  );
}

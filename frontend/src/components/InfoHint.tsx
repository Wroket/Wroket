"use client";

import { useState, useRef, useEffect, useCallback, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useLocale } from "@/lib/LocaleContext";
import { clampInVisualViewport } from "@/hooks/useVisualViewportRect";

const POPOVER_WIDTH = 280;

export interface InfoHintProps {
  /** Hint body (text or rich content). */
  children: ReactNode;
  /** Optional docs link shown at the bottom of the popover. */
  docsHref?: string;
  docsLabel?: string;
  className?: string;
  /** Accessible name for the trigger. */
  "aria-label"?: string;
}

/**
 * Progressive-disclosure help: compact “i” next to a label/title.
 * Use for secondary how-to / limit copy — not SoftLock, EmptyState, or errors.
 */
export default function InfoHint({
  children,
  docsHref,
  docsLabel,
  className = "",
  "aria-label": ariaLabel,
}: InfoHintProps) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const label = ariaLabel ?? t("infoHint.ariaLabel");

  const updatePos = useCallback(() => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const height = popRef.current?.offsetHeight ?? 120;
    const { top, left } = clampInVisualViewport({
      width: POPOVER_WIDTH,
      height,
      preferredTop: rect.bottom + 6,
      preferredLeft: rect.left + rect.width / 2 - POPOVER_WIDTH / 2,
    });
    setPos({ top, left });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePos();
    requestAnimationFrame(updatePos);
    const onPointer = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || popRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", updatePos, true);
    window.addEventListener("resize", updatePos);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", updatePos);
    vv?.addEventListener("scroll", updatePos);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", updatePos, true);
      window.removeEventListener("resize", updatePos);
      vv?.removeEventListener("resize", updatePos);
      vv?.removeEventListener("scroll", updatePos);
    };
  }, [open, updatePos]);

  const isExternal =
    typeof docsHref === "string" &&
    (docsHref.startsWith("http://") || docsHref.startsWith("https://"));

  return (
    <span className={`inline-flex items-center align-middle ${className}`}>
      <button
        ref={btnRef}
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-label={label}
        title={label}
        className={`inline-flex h-5 w-5 items-center justify-center rounded-full border text-[11px] font-semibold leading-none transition-colors ${
          open
            ? "border-teal-400 bg-teal-50 text-teal-800 dark:border-teal-600 dark:bg-teal-950/50 dark:text-teal-300"
            : "border-zinc-300 bg-white text-zinc-500 hover:border-teal-300 hover:text-teal-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-teal-700 dark:hover:text-teal-300"
        }`}
      >
        i
      </button>

      {open &&
        createPortal(
          <div
            ref={popRef}
            role="dialog"
            aria-label={label}
            className="fixed z-[9999] w-[280px] rounded-sm border border-zinc-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900 ui-v2-fade"
            style={{ top: pos.top, left: pos.left }}
          >
            <div className="px-3 py-2.5 text-[12px] leading-relaxed text-zinc-600 dark:text-slate-300">
              {children}
            </div>
            {docsHref ? (
              <div className="border-t border-zinc-100 px-3 py-2 dark:border-slate-800">
                {isExternal ? (
                  <a
                    href={docsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    {docsLabel ?? t("infoHint.learnMore")}
                  </a>
                ) : (
                  <Link
                    href={docsHref}
                    className="text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                    onClick={() => setOpen(false)}
                  >
                    {docsLabel ?? t("infoHint.learnMore")}
                  </Link>
                )}
              </div>
            ) : null}
          </div>,
          document.body,
        )}
    </span>
  );
}

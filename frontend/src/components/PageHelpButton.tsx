"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { useLocale } from "@/lib/LocaleContext";
import { PAGE_HELP, type PageHelpId } from "@/lib/pageHelpConfigs";
import { clampInVisualViewport } from "@/hooks/useVisualViewportRect";

export interface HelpItem {
  icon?: string;
  text: string;
}

interface PageHelpButtonProps {
  /** Resolves title and items from centralized config. */
  helpId?: PageHelpId;
  items?: HelpItem[];
  title?: string;
  /**
   * @deprecated Trigger is always InfoHint-style (circular “i”); kept for call-site compat.
   */
  iconOnly?: boolean;
}

const POPOVER_WIDTH = 256;

export default function PageHelpButton({ helpId, items: itemsProp, title: titleProp }: PageHelpButtonProps) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const { title, items } = useMemo(() => {
    if (helpId) {
      const config = PAGE_HELP[helpId];
      return {
        title: t(config.titleKey),
        items: config.itemKeys.map((key): HelpItem => ({ text: t(key) })),
      };
    }
    return { title: titleProp, items: itemsProp ?? [] };
  }, [helpId, titleProp, itemsProp, t]);

  const updatePos = useCallback(() => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const height = popRef.current?.offsetHeight ?? 200;
    const { top, left } = clampInVisualViewport({
      width: POPOVER_WIDTH,
      height,
      preferredTop: rect.bottom + 8,
      preferredLeft: rect.right - POPOVER_WIDTH,
    });
    setPos({ top, left });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePos();
    requestAnimationFrame(updatePos);
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || popRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", updatePos, true);
    window.addEventListener("resize", updatePos);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", updatePos);
    vv?.addEventListener("scroll", updatePos);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", updatePos, true);
      window.removeEventListener("resize", updatePos);
      vv?.removeEventListener("resize", updatePos);
      vv?.removeEventListener("scroll", updatePos);
    };
  }, [open, updatePos]);

  const a11yLabel = title ?? t("tutorial.helpButton");

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-label={a11yLabel}
        title={a11yLabel}
        className={`inline-flex h-5 w-5 items-center justify-center rounded-full border text-[11px] font-semibold leading-none transition-colors ${
          open
            ? "border-teal-400 bg-teal-50 text-teal-800 dark:border-teal-600 dark:bg-teal-950/50 dark:text-teal-300"
            : "border-zinc-300 bg-white text-zinc-500 hover:border-teal-300 hover:text-teal-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-teal-700 dark:hover:text-teal-300"
        }`}
      >
        ?
      </button>

      {open && createPortal(
        <div
          ref={popRef}
          role="dialog"
          aria-label={title ?? t("tutorial.helpButton")}
          className="fixed z-[9999] w-64 bg-white dark:bg-slate-900 rounded-sm shadow-lg border border-zinc-200 dark:border-slate-700 overflow-hidden ui-v2-fade"
          style={{ top: pos.top, left: pos.left }}
        >
          {title && (
            <div className="px-4 py-2.5 border-b border-zinc-100 dark:border-slate-800">
              <p className="text-[11px] font-medium uppercase tracking-wide text-teal-700 dark:text-teal-400">{title}</p>
            </div>
          )}
          <ul className="pr-4 pl-7 py-2.5 space-y-0.5 list-disc list-outside">
            {items.map((item, i) => (
              <li key={i} className="text-[11px] text-zinc-600 dark:text-slate-300 leading-relaxed marker:text-teal-500 dark:marker:text-teal-600">
                {item.icon && <span className="mr-1">{item.icon}</span>}{item.text}
              </li>
            ))}
          </ul>
        </div>,
        document.body,
      )}
    </>
  );
}

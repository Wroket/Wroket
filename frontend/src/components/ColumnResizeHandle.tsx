"use client";

import { useCallback, useRef, type PointerEvent as ReactPointerEvent } from "react";

import { useLocale } from "@/lib/LocaleContext";

interface ColumnResizeHandleProps {
  /** Called with the new width in CSS pixels while dragging / on release. */
  onResize: (widthPx: number) => void;
  minPx: number;
  maxPx: number;
  className?: string;
}

/**
 * Right-edge column resize grip. Desktop only (`sm:block`).
 * Must not share dnd-kit listeners — stopPropagation on down.
 */
export default function ColumnResizeHandle({
  onResize,
  minPx,
  maxPx,
  className = "",
}: ColumnResizeHandleProps) {
  const { t } = useLocale();
  const draggingRef = useRef(false);

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLSpanElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const handle = e.currentTarget;
      const th = handle.closest("th");
      if (!th) return;

      const startX = e.clientX;
      const startW = th.getBoundingClientRect().width;
      draggingRef.current = true;
      handle.setPointerCapture(e.pointerId);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      const clamp = (px: number) =>
        Math.min(maxPx, Math.max(minPx, Math.round(px)));

      const onMove = (ev: PointerEvent) => {
        if (!draggingRef.current) return;
        onResize(clamp(startW + (ev.clientX - startX)));
      };

      const onUp = (ev: PointerEvent) => {
        draggingRef.current = false;
        try {
          handle.releasePointerCapture(ev.pointerId);
        } catch {
          /* already released */
        }
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        onResize(clamp(startW + (ev.clientX - startX)));
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [maxPx, minPx, onResize],
  );

  return (
    <span
      role="separator"
      aria-orientation="vertical"
      aria-label={t("table.resizeColumnHint")}
      title={t("table.resizeColumnHint")}
      data-testid="column-resize-handle"
      className={`absolute right-0 top-0 bottom-0 z-10 hidden w-2 translate-x-1/2 cursor-col-resize touch-none sm:block ${className}`}
      onPointerDown={onPointerDown}
      onClick={(e) => e.stopPropagation()}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-1.5 left-1/2 w-0.5 -translate-x-1/2 rounded-full bg-transparent transition-colors group-hover/th:bg-zinc-300 hover:!bg-emerald-500 dark:group-hover/th:bg-slate-500"
      />
    </span>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";

import { stopActiveTimer } from "@/lib/api/timeSessions";
import { useActiveTimer } from "@/lib/useActiveTimer";
import { useLocale } from "@/lib/LocaleContext";
import { useToast } from "@/components/Toast";
import { displayTodoTitle } from "@/lib/todoDisplay";

function formatElapsed(startedAt: string, locale: string): string {
  const start = new Date(startedAt).getTime();
  if (Number.isNaN(start)) return "—";
  const hours = Math.max(1, Math.round((Date.now() - start) / 3_600_000));
  if (hours < 48) {
    return `${hours} h`;
  }
  const days = Math.round(hours / 24);
  return locale === "en" ? `${days} days` : `${days} j`;
}

export default function OrphanTimerBanner() {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const { timer, todo, isStale, refresh } = useActiveTimer();
  const [busy, setBusy] = useState(false);

  if (!timer || !isStale) return null;

  const title = todo
    ? displayTodoTitle(todo.title, t("todos.untitled"))
    : t("timeTracking.orphanUnknownTask");
  const openHref = todo
    ? `/todos?task=${encodeURIComponent(todo.id)}&focus=timer`
    : "/archive/tasks";

  const onStop = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await stopActiveTimer();
      await refresh();
      toast.success(t("timeTracking.saved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("timeTracking.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
    >
      <p className="flex-1 min-w-[12rem]">
        {t("timeTracking.orphanBanner")
          .replace("{elapsed}", formatElapsed(timer.startedAt, locale))
          .replace("{title}", title)}
      </p>
      <Link
        href={openHref}
        className="inline-flex min-h-11 items-center text-sm font-medium underline"
      >
        {todo ? t("timeTracking.openTask") : t("timeTracking.openArchives")}
      </Link>
      <button
        type="button"
        onClick={() => void onStop()}
        disabled={busy}
        className="inline-flex min-h-11 items-center rounded-lg bg-red-600 px-3 text-sm font-medium text-white disabled:opacity-50"
      >
        {t("timeTracking.stop")}
      </button>
    </div>
  );
}

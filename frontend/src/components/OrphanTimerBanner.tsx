"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import { getActiveTimer, stopActiveTimer, type TimeSession } from "@/lib/api/timeSessions";
import { useLocale } from "@/lib/LocaleContext";
import { useToast } from "@/components/Toast";

const STALE_MS = 24 * 60 * 60 * 1000;

function formatElapsed(startedAt: string, locale: string): string {
  const start = new Date(startedAt).getTime();
  if (Number.isNaN(start)) return "—";
  const hours = Math.max(1, Math.round((Date.now() - start) / 3_600_000));
  if (hours < 48) {
    return locale === "en" ? `${hours} h` : `${hours} h`;
  }
  const days = Math.round(hours / 24);
  return locale === "en" ? `${days} days` : `${days} j`;
}

export default function OrphanTimerBanner() {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const [timer, setTimer] = useState<TimeSession | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const active = await getActiveTimer();
      if (!active?.startedAt) {
        setTimer(null);
        return;
      }
      const start = new Date(active.startedAt).getTime();
      if (Number.isNaN(start) || Date.now() - start < STALE_MS) {
        setTimer(null);
        return;
      }
      setTimer(active);
    } catch {
      setTimer(null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onStop = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await stopActiveTimer();
      setTimer(null);
      toast.success(t("timeTracking.saved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("timeTracking.error"));
    } finally {
      setBusy(false);
    }
  };

  if (!timer) return null;

  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
    >
      <p className="flex-1 min-w-[12rem]">
        {t("timeTracking.orphanBanner").replace("{elapsed}", formatElapsed(timer.startedAt, locale))}
      </p>
      <Link
        href={`/todos?task=${encodeURIComponent(timer.todoId)}`}
        className="inline-flex min-h-11 items-center text-sm font-medium underline"
      >
        {t("timeTracking.openTask")}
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

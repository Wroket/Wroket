"use client";

import { useCallback, useEffect, useState } from "react";

import {
  getActiveTimerDetails,
  type ActiveTimerDetails,
  type TimeSession,
} from "@/lib/api/timeSessions";
import { ACTIVE_TIMER_EVENT } from "@/lib/activeTimerSync";

const STALE_MS = 24 * 60 * 60 * 1000;

export type ActiveTimerState = {
  timer: TimeSession | null;
  todo: ActiveTimerDetails["todo"];
  /** True when running longer than 24h (orphan banner threshold). */
  isStale: boolean;
  refresh: () => Promise<void>;
};

/**
 * Shared active timer for AppShell banner + task list badges.
 */
export function useActiveTimer(): ActiveTimerState {
  const [timer, setTimer] = useState<TimeSession | null>(null);
  const [todo, setTodo] = useState<ActiveTimerDetails["todo"]>(null);

  const refresh = useCallback(async () => {
    try {
      const details = await getActiveTimerDetails();
      setTimer(details.activeTimer);
      setTodo(details.todo);
    } catch {
      setTimer(null);
      setTodo(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onChange = () => {
      void refresh();
    };
    window.addEventListener(ACTIVE_TIMER_EVENT, onChange);
    return () => window.removeEventListener(ACTIVE_TIMER_EVENT, onChange);
  }, [refresh]);

  const isStale = Boolean(
    timer?.startedAt &&
      !Number.isNaN(new Date(timer.startedAt).getTime()) &&
      Date.now() - new Date(timer.startedAt).getTime() >= STALE_MS,
  );

  return { timer, todo, isStale, refresh };
}

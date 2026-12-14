import crypto from "crypto";

import { getStore, scheduleSave } from "../persistence";
import { ForbiddenError, NotFoundError, ValidationError } from "../utils/errors";
import { getEntitlementsForUid } from "./authService";
import { findTodoForUser } from "./todoService";

export interface TimeSession {
  id: string;
  todoId: string;
  userId: string;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number | null;
  note: string | null;
  source: "timer" | "manual";
  createdAt: string;
}

const sessionsById = new Map<string, TimeSession>();
const activeTimerByUser = new Map<string, string>();

function hydrate(): void {
  sessionsById.clear();
  activeTimerByUser.clear();
  const raw = getStore().timeSessions;
  if (!raw || typeof raw !== "object") return;
  for (const [id, row] of Object.entries(raw)) {
    const s = row as TimeSession;
    sessionsById.set(id, s);
    if (!s.endedAt) activeTimerByUser.set(s.userId, id);
  }
}

if (getStore().timeSessions) hydrate();

function persist(): void {
  const obj: Record<string, TimeSession> = {};
  sessionsById.forEach((s, id) => { obj[id] = s; });
  getStore().timeSessions = obj;
  scheduleSave("timeSessions");
}

function pricingUrl(): string {
  const base = (process.env.FRONTEND_URL || "https://wroket.com").replace(/\/$/, "");
  return `${base}/pricing`;
}

function assertTimeTrackingEntitlement(uid: string): void {
  if (!getEntitlementsForUid(uid).integrations) {
    throw new ForbiddenError(
      `Le suivi du temps nécessite le palier Small teams (ou Early Bird). Voir ${pricingUrl()}`,
      "TIME_TRACKING_PLAN_REQUIRED",
    );
  }
}

export function listTimeSessionsForTodo(todoId: string): TimeSession[] {
  return [...sessionsById.values()]
    .filter((s) => s.todoId === todoId && s.endedAt)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export function sumMinutesForTodo(todoId: string): number {
  return listTimeSessionsForTodo(todoId).reduce((n, s) => n + (s.durationMinutes ?? 0), 0);
}

export function getActiveTimerForUser(userId: string): TimeSession | null {
  const id = activeTimerByUser.get(userId);
  if (!id) return null;
  return sessionsById.get(id) ?? null;
}

/** Remove all time sessions owned by the user (account deletion). */
export function purgeTimeSessionsForUser(userId: string): void {
  let changed = false;
  for (const [id, s] of [...sessionsById.entries()]) {
    if (s.userId === userId) {
      sessionsById.delete(id);
      changed = true;
    }
  }
  if (activeTimerByUser.delete(userId)) changed = true;
  if (changed) persist();
}

/** Lightweight rows for RGPD export (no entitlement gate). */
export function exportTimeSessionsForUser(userId: string): TimeSession[] {
  return [...sessionsById.values()].filter((s) => s.userId === userId);
}

export async function startTimeTimer(userId: string, userEmail: string, todoId: string): Promise<TimeSession> {
  assertTimeTrackingEntitlement(userId);
  const found = await findTodoForUser(userId, todoId);
  if (!found) throw new NotFoundError("Tâche introuvable");

  const existing = activeTimerByUser.get(userId);
  if (existing) {
    throw new ValidationError("Un chronomètre est déjà en cours — arrêtez-le d'abord", "TIMER_ALREADY_RUNNING");
  }

  const now = new Date().toISOString();
  const session: TimeSession = {
    id: crypto.randomUUID(),
    todoId,
    userId,
    startedAt: now,
    endedAt: null,
    durationMinutes: null,
    note: null,
    source: "timer",
    createdAt: now,
  };
  sessionsById.set(session.id, session);
  activeTimerByUser.set(userId, session.id);
  persist();
  return session;
}

/**
 * Stop is always allowed (no plan gate): orphan / stale timers must be clearable
 * even if the account later lost Small teams / Early Bird.
 */
export function stopTimeTimer(userId: string, todoId?: string): TimeSession {
  const activeId = activeTimerByUser.get(userId);
  if (!activeId) throw new ValidationError("Aucun chronomètre en cours", "TIMER_NOT_RUNNING");
  const session = sessionsById.get(activeId);
  if (!session || session.endedAt) {
    activeTimerByUser.delete(userId);
    throw new ValidationError("Aucun chronomètre en cours", "TIMER_NOT_RUNNING");
  }
  if (todoId && session.todoId !== todoId) {
    throw new ValidationError("Le chronomètre actif concerne une autre tâche", "TIMER_WRONG_TASK");
  }

  const end = new Date();
  const start = new Date(session.startedAt);
  const mins = Math.max(1, Math.round((end.getTime() - start.getTime()) / 60_000));
  session.endedAt = end.toISOString();
  session.durationMinutes = mins;
  activeTimerByUser.delete(userId);
  persist();
  return session;
}

export async function addManualTimeSession(
  userId: string,
  todoId: string,
  durationMinutes: number,
  note?: string | null,
  startedAt?: string,
): Promise<TimeSession> {
  assertTimeTrackingEntitlement(userId);
  const found = await findTodoForUser(userId, todoId);
  if (!found) throw new NotFoundError("Tâche introuvable");
  if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 24 * 60) {
    throw new ValidationError("durationMinutes doit être entre 1 et 1440");
  }

  const start = startedAt ? new Date(startedAt) : new Date();
  if (isNaN(start.getTime())) throw new ValidationError("Date de début invalide");
  const end = new Date(start.getTime() + durationMinutes * 60_000);
  const now = new Date().toISOString();

  const session: TimeSession = {
    id: crypto.randomUUID(),
    todoId,
    userId,
    startedAt: start.toISOString(),
    endedAt: end.toISOString(),
    durationMinutes: Math.round(durationMinutes),
    note: note?.trim().substring(0, 500) || null,
    source: "manual",
    createdAt: now,
  };
  sessionsById.set(session.id, session);
  persist();
  return session;
}

export function reloadTimeSessionsFromStore(): void {
  hydrate();
}

export interface TimesheetRow {
  todoId: string;
  todoTitle: string;
  projectId: string | null;
  userId: string;
  minutes: number;
  sessionCount: number;
}

export interface TimesheetReport {
  from: string;
  to: string;
  totalMinutes: number;
  rows: TimesheetRow[];
}

/**
 * Aggregate completed sessions in [from, to] for a set of todo ids (project timesheet).
 */
export function buildTimesheetForTodos(
  todos: { id: string; title: string; projectId: string | null; userId: string }[],
  fromIso: string,
  toIso: string,
  memberUserId?: string | null,
): TimesheetReport {
  const fromMs = Date.parse(fromIso);
  const toMs = Date.parse(toIso);
  const todoById = new Map(todos.map((t) => [t.id, t]));
  const agg = new Map<string, TimesheetRow>();

  for (const s of sessionsById.values()) {
    if (!s.endedAt || s.durationMinutes == null) continue;
    if (memberUserId && s.userId !== memberUserId) continue;
    const todo = todoById.get(s.todoId);
    if (!todo) continue;
    const startMs = Date.parse(s.startedAt);
    if (!Number.isFinite(startMs)) continue;
    if (Number.isFinite(fromMs) && startMs < fromMs) continue;
    if (Number.isFinite(toMs) && startMs > toMs) continue;

    const key = `${s.todoId}:${s.userId}`;
    const prev = agg.get(key);
    if (prev) {
      prev.minutes += s.durationMinutes;
      prev.sessionCount += 1;
    } else {
      agg.set(key, {
        todoId: s.todoId,
        todoTitle: todo.title,
        projectId: todo.projectId,
        userId: s.userId,
        minutes: s.durationMinutes,
        sessionCount: 1,
      });
    }
  }

  const rows = [...agg.values()].sort((a, b) => b.minutes - a.minutes);
  return {
    from: fromIso,
    to: toIso,
    totalMinutes: rows.reduce((n, r) => n + r.minutes, 0),
    rows,
  };
}

export function timesheetToCsv(report: TimesheetReport): string {
  const header = "todoId,todoTitle,projectId,userId,minutes,sessionCount";
  const lines = report.rows.map((r) =>
    [
      r.todoId,
      JSON.stringify(r.todoTitle),
      r.projectId ?? "",
      r.userId,
      String(r.minutes),
      String(r.sessionCount),
    ].join(","),
  );
  return [header, ...lines].join("\n");
}

/** Minutes logged for many todos (TaskList badges). */
export function sumMinutesForTodoIds(todoIds: string[]): Record<string, number> {
  const set = new Set(todoIds);
  const out: Record<string, number> = {};
  for (const s of sessionsById.values()) {
    if (!set.has(s.todoId) || !s.endedAt || s.durationMinutes == null) continue;
    out[s.todoId] = (out[s.todoId] ?? 0) + s.durationMinutes;
  }
  return out;
}


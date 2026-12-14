import { API_BASE_URL, parseJsonOrThrow, extractApiMessage } from "./core";
import { broadcastActiveTimerChanged } from "@/lib/activeTimerSync";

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

export interface ActiveTimerTodoMeta {
  id: string;
  title: string;
  status: string;
}

export interface ActiveTimerDetails {
  activeTimer: TimeSession | null;
  todo: ActiveTimerTodoMeta | null;
}

export interface TimeSessionsResponse {
  sessions: TimeSession[];
  totalMinutes: number;
  activeTimer: TimeSession | null;
}

export async function getTodoTimeSessions(todoId: string): Promise<TimeSessionsResponse> {
  const res = await fetch(`${API_BASE_URL}/todos/${todoId}/time-sessions`, { credentials: "include" });
  if (!res.ok) {
    const body = await parseJsonOrThrow(res);
    throw new Error(extractApiMessage(body, "Impossible de charger le suivi du temps"));
  }
  return (await res.json()) as TimeSessionsResponse;
}

export async function startTodoTimer(todoId: string): Promise<TimeSession> {
  const res = await fetch(`${API_BASE_URL}/todos/${todoId}/time-sessions/start`, {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) {
    const body = await parseJsonOrThrow(res);
    throw new Error(extractApiMessage(body, "Erreur"));
  }
  const session = (await res.json()) as TimeSession;
  broadcastActiveTimerChanged();
  return session;
}

export async function stopTodoTimer(todoId: string): Promise<TimeSession> {
  const res = await fetch(`${API_BASE_URL}/todos/${todoId}/time-sessions/stop`, {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) {
    const body = await parseJsonOrThrow(res);
    throw new Error(extractApiMessage(body, "Erreur"));
  }
  const session = (await res.json()) as TimeSession;
  broadcastActiveTimerChanged();
  return session;
}

export async function getActiveTimerDetails(): Promise<ActiveTimerDetails> {
  const res = await fetch(`${API_BASE_URL}/todos/time-sessions/active`, { credentials: "include" });
  if (!res.ok) {
    const body = await parseJsonOrThrow(res);
    throw new Error(extractApiMessage(body, "Impossible de charger le chronomètre"));
  }
  const data = (await res.json()) as ActiveTimerDetails;
  return {
    activeTimer: data.activeTimer ?? null,
    todo: data.todo ?? null,
  };
}

export async function getActiveTimer(): Promise<TimeSession | null> {
  const details = await getActiveTimerDetails();
  return details.activeTimer;
}

export async function stopActiveTimer(): Promise<TimeSession> {
  const res = await fetch(`${API_BASE_URL}/todos/time-sessions/stop`, {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) {
    const body = await parseJsonOrThrow(res);
    throw new Error(extractApiMessage(body, "Impossible d’arrêter le chronomètre"));
  }
  const session = (await res.json()) as TimeSession;
  broadcastActiveTimerChanged();
  return session;
}

export async function addManualTodoTimeSession(
  todoId: string,
  payload: { durationMinutes: number; note?: string | null; startedAt?: string },
): Promise<TimeSession> {
  const res = await fetch(`${API_BASE_URL}/todos/${todoId}/time-sessions/manual`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    credentials: "include",
  });
  if (!res.ok) {
    const body = await parseJsonOrThrow(res);
    throw new Error(extractApiMessage(body, "Erreur"));
  }
  return (await res.json()) as TimeSession;
}

import { describe, expect, test } from "vitest";

import { register, setBillingPlanForUid } from "./authService";
import {
  addManualTimeSession,
  listTimeSessionsForTodo,
  startTimeTimer,
  stopTimeTimer,
  sumMinutesForTodo,
} from "./timeSessionService";
import { createTodo } from "./todoService";

describe("timeSessionService", () => {
  test("timer start/stop records session", async () => {
    const user = register({ email: "timer@test.com", password: "password123" });
    setBillingPlanForUid(user.uid, "small");
    const todo = await createTodo(user.uid, user.email, { title: "T", priority: "medium" });
    const started = await startTimeTimer(user.uid, user.email, todo.id);
    expect(started.endedAt).toBeNull();

    const stopped = stopTimeTimer(user.uid, todo.id);
    expect(stopped.durationMinutes).toBeGreaterThanOrEqual(1);

    const sessions = listTimeSessionsForTodo(todo.id);
    expect(sessions).toHaveLength(1);
    expect(sumMinutesForTodo(todo.id)).toBe(stopped.durationMinutes);
  });

  test("manual session adds minutes", async () => {
    const user = register({ email: "manual@test.com", password: "password123" });
    setBillingPlanForUid(user.uid, "small");
    const todo = await createTodo(user.uid, user.email, { title: "T2", priority: "low" });
    await addManualTimeSession(user.uid, todo.id, 30);
    expect(sumMinutesForTodo(todo.id)).toBe(30);
  });

  test("stop works after plan downgrade (orphan clear)", async () => {
    const user = register({
      email: `timer-orphan-${Date.now()}@test.com`,
      password: "password123",
    });
    setBillingPlanForUid(user.uid, "small");
    const todo = await createTodo(user.uid, user.email, { title: "Orphan", priority: "medium" });
    await startTimeTimer(user.uid, user.email, todo.id);
    setBillingPlanForUid(user.uid, "free");
    const stopped = stopTimeTimer(user.uid);
    expect(stopped.todoId).toBe(todo.id);
    expect(stopped.endedAt).toBeTruthy();
  });
});

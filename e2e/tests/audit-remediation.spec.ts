import { test, expect } from "@playwright/test";

import { apiBase } from "../helpers/apiBase";
import { createVerifiedUser } from "../helpers/localAuth";
import { loginAsFreshUser, prepareFreshSession } from "../helpers/uiAuth";

test.describe("Audit remédiation P0–P2", () => {
  test.use({ viewport: { width: 1400, height: 900 } });
  test.setTimeout(90_000);

  test("PWA: GET /sw.js is JS without login redirect", async ({ request }) => {
    const res = await request.get("/sw.js", { maxRedirects: 0 });
    expect(res.status(), await res.text().then((t) => t.slice(0, 200))).toBe(200);
    const loc = res.headers()["location"] ?? "";
    expect(loc).not.toMatch(/login/i);
    const ct = res.headers()["content-type"] ?? "";
    expect(ct).toMatch(/javascript|ecmascript/i);
    const body = await res.text();
    expect(body).toContain("Wroket PWA");
    expect(body).not.toMatch(/Se connecter|Sign in/i);
  });

  test("PWA: GET /manifest.webmanifest is JSON without login redirect", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest", { maxRedirects: 0 });
    expect(res.status(), await res.text().then((t) => t.slice(0, 200))).toBe(200);
    const loc = res.headers()["location"] ?? "";
    expect(loc).not.toMatch(/login/i);
    const ct = res.headers()["content-type"] ?? "";
    expect(ct).toMatch(/json|webmanifest/i);
    const body = await res.json();
    expect(body).toMatchObject({ name: "Wroket", start_url: "/dashboard" });
  });

  test("soft-404: anonymous GET /about is 404 not login", async ({ request }) => {
    const res = await request.get("/about", { maxRedirects: 0 });
    expect(res.status()).toBe(404);
    const loc = res.headers()["location"] ?? "";
    expect(loc).not.toMatch(/login/i);
    const html = await res.text();
    expect(html).toMatch(/404|introuvable|not found/i);
    expect(html).not.toMatch(/id=["']email["']/);
  });

  test("legacy /portal/:token rewrites toward /share/portal", async ({ request }) => {
    const res = await request.get("/portal/e2e-rewrite-token", { maxRedirects: 0 });
    expect([301, 302, 307, 308]).toContain(res.status());
    const loc = res.headers()["location"] ?? "";
    expect(loc).toMatch(/\/share\/portal\/e2e-rewrite-token/);
  });

  test("dashboard do-first without deadline does not show Invalid Date", async ({
    page,
    request,
  }) => {
    await prepareFreshSession(page);
    await loginAsFreshUser(page, request);

    const title = `E2E no-date ${Date.now()}`;
    const create = await request.post(`${apiBase}/todos`, {
      data: { title, priority: "high" },
    });
    expect(create.status(), await create.text()).toBe(201);

    await page.goto("/dashboard");
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Invalid Date")).toHaveCount(0);
    await expect(page.getByText(/Sans date|No date/i).first()).toBeVisible();
  });

  test("orphan timer: active endpoint includes todo title; stop works", async ({ request }) => {
    await createVerifiedUser(request);
    const unlock = await request.post(`${apiBase}/auth/local-unlock-entitlements`);
    expect(unlock.ok(), await unlock.text()).toBeTruthy();

    const title = `E2E timer ${Date.now()}`;
    const create = await request.post(`${apiBase}/todos`, {
      data: { title, priority: "medium" },
    });
    expect(create.status(), await create.text()).toBe(201);
    const todo = (await create.json()) as { id: string };

    const start = await request.post(`${apiBase}/todos/${todo.id}/time-sessions/start`);
    expect(start.status(), await start.text()).toBe(201);

    const active = await request.get(`${apiBase}/todos/time-sessions/active`);
    expect(active.ok(), await active.text()).toBeTruthy();
    const body = (await active.json()) as {
      activeTimer: { todoId: string } | null;
      todo: { id: string; title: string } | null;
    };
    expect(body.activeTimer?.todoId).toBe(todo.id);
    expect(body.todo?.title).toBe(title);

    const byId = await request.get(`${apiBase}/todos/${todo.id}`);
    expect(byId.ok(), await byId.text()).toBeTruthy();

    const stop = await request.post(`${apiBase}/todos/time-sessions/stop`);
    expect(stop.ok(), await stop.text()).toBeTruthy();
  });

  test("archives: completed overdue task has no En retard badge", async ({ page, request }) => {
    await prepareFreshSession(page);
    await loginAsFreshUser(page, request);

    const title = `E2E archived past-deadline ${Date.now()}`;
    const create = await request.post(`${apiBase}/todos`, {
      data: { title, priority: "medium", deadline: "2020-01-02", allowPastDeadline: true },
    });
    expect(create.status(), await create.text()).toBe(201);
    const todo = (await create.json()) as { id: string };

    const complete = await request.put(`${apiBase}/todos/${todo.id}`, {
      data: { status: "completed" },
    });
    expect(complete.ok(), await complete.text()).toBeTruthy();

    await page.goto("/archive/tasks");
    const row = page.locator("tr").filter({ hasText: title });
    await expect(row).toBeVisible({ timeout: 20_000 });
    await expect(row.getByText(/En retard|Overdue/i)).toHaveCount(0);
  });
});

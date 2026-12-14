import { test, expect } from "@playwright/test";

import { apiBase } from "../helpers/apiBase";
import { loginAsFreshUser, prepareFreshSession } from "../helpers/uiAuth";

/**
 * Regressions that recent E2E missed:
 * - Task row click must open TaskEditModal (hooks-after-early-return crash)
 * - Notes hub must not pin forever on ?id= after opening from a task
 */
test.describe("Core — task modal + notes deep-link", () => {
  test.use({ viewport: { width: 1400, height: 900 } });
  test.setTimeout(90_000);

  test("clicking a task row opens the edit dialog (no ErrorBoundary)", async ({
    page,
    request,
  }) => {
    await prepareFreshSession(page);
    await loginAsFreshUser(page, request);

    const title = `E2E modal ${Date.now()}`;
    const create = await request.post(`${apiBase}/todos`, {
      data: { title, priority: "medium" },
    });
    expect(create.status(), await create.text()).toBe(201);

    await page.goto("/todos");
    const row = page.getByRole("button", { name: new RegExp(title, "i") }).first();
    await expect(row).toBeVisible({ timeout: 20_000 });
    await row.click();

    // Title lives in an input — match dialog by accessible name, not hasText.
    const dialog = page.getByRole("dialog", { name: /Modifier la tâche|Edit task/i });
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog.getByRole("textbox").first()).toHaveValue(title);
    await expect(page.getByText(/Une erreur inattendue|unexpected error/i)).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0, { timeout: 10_000 });
  });

  test("notes ?id= deep-link applies once; older notes stay selectable", async ({
    page,
    request,
  }) => {
    await prepareFreshSession(page);
    await loginAsFreshUser(page, request);

    const olderTitle = `E2E older note ${Date.now()}`;
    const newerTitle = `E2E newer note ${Date.now() + 1}`;

    const older = await request.post(`${apiBase}/notes`, {
      data: { title: olderTitle, content: "<p>older</p>" },
    });
    expect([200, 201].includes(older.status())).toBeTruthy();
    const olderNote = (await older.json()) as { id: string };

    const newer = await request.post(`${apiBase}/notes`, {
      data: { title: newerTitle, content: "<p>newer</p>" },
    });
    expect([200, 201].includes(newer.status())).toBeTruthy();
    const newerNote = (await newer.json()) as { id: string };

    await page.goto(`/notes?id=${encodeURIComponent(newerNote.id)}`);
    const titleInput = page.getByTestId("note-title-input");
    await expect(titleInput).toHaveValue(newerTitle, { timeout: 20_000 });

    // Select the older note in the list — must not snap back to ?id=
    await page.getByRole("button", { name: new RegExp(olderTitle, "i") }).click({ timeout: 15_000 });

    await expect(titleInput).toHaveValue(olderTitle, { timeout: 10_000 });
    await expect
      .poll(async () => page.url(), { timeout: 10_000 })
      .not.toMatch(new RegExp(`[?&](id|note)=${newerNote.id}`));

    // Stay on older after a short settle (live-collab / notes refresh)
    await page.waitForTimeout(2200);
    await expect(titleInput).toHaveValue(olderTitle);
    void olderNote;
  });

  test("create note from task then open it; modal works", async ({ page, request }) => {
    await prepareFreshSession(page);
    await loginAsFreshUser(page, request);

    const title = `E2E task-note ${Date.now()}`;
    const create = await request.post(`${apiBase}/todos`, {
      data: { title, priority: "low" },
    });
    expect(create.status(), await create.text()).toBe(201);
    const todo = (await create.json()) as { id: string };

    const noteRes = await request.post(`${apiBase}/notes`, {
      data: { title, content: "", todoId: todo.id },
    });
    expect([200, 201].includes(noteRes.status())).toBeTruthy();
    const note = (await noteRes.json()) as { id: string };

    const mapRes = await request.get(`${apiBase}/notes/todo-note-map`);
    expect(mapRes.ok()).toBeTruthy();
    const map = (await mapRes.json()) as Record<string, string>;
    expect(map[todo.id]).toBe(note.id);

    await page.goto("/todos");
    const row = page.getByRole("button", { name: new RegExp(title, "i") }).first();
    await expect(row).toBeVisible({ timeout: 20_000 });
    await row.click();
    await expect(page.getByRole("dialog").first()).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press("Escape");
  });
});

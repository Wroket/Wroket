/**
 * Persisted column widths (localStorage) for TaskList + Databases.
 * Device-local — mirrors taskListVisibleActions (not profile/schema).
 */

export const TASK_LIST_COLUMN_WIDTHS_KEY = "wroket-task-list-column-widths";

export const DB_COLUMN_WIDTHS_KEY_PREFIX = "wroket-db-column-widths:";

/** Defaults aligned with globals.css V2 (10.5rem actions, 6rem meta). */
export const DEFAULT_TASK_COLUMN_WIDTHS_PX: Readonly<Record<string, number>> = {
  actions: 168,
  priority: 96,
  effort: 96,
  deadline: 96,
  classification: 96,
};

export const TASK_COLUMN_MIN_PX: Readonly<Record<string, number>> = {
  actions: 72,
  title: 140,
  priority: 64,
  effort: 64,
  deadline: 64,
  classification: 64,
};

export const TASK_COLUMN_MAX_PX = 480;

export const DB_COLUMN_DEFAULT_PX = 160;
export const DB_COLUMN_MIN_PX = 80;
export const DB_COLUMN_MAX_PX = 480;

/**
 * Clamp a pixel width into [min, max].
 */
export function clampColumnWidth(px: number, min: number, max: number): number {
  if (!Number.isFinite(px)) return min;
  return Math.min(max, Math.max(min, Math.round(px)));
}

/**
 * Keep only finite positive widths; drop unknown keys when `allowed` is set.
 */
export function sanitizeColumnWidths(
  raw: unknown,
  allowed?: ReadonlySet<string>,
): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (allowed && !allowed.has(key)) continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) continue;
    out[key] = Math.round(value);
  }
  return out;
}

function readJson(key: string): unknown {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode */
  }
}

/**
 * TaskList column widths (px). Missing keys fall back to CSS defaults.
 */
export function readTaskColumnWidths(): Record<string, number> {
  return {
    ...DEFAULT_TASK_COLUMN_WIDTHS_PX,
    ...sanitizeColumnWidths(readJson(TASK_LIST_COLUMN_WIDTHS_KEY)),
  };
}

export function writeTaskColumnWidths(widths: Record<string, number>): void {
  writeJson(TASK_LIST_COLUMN_WIDTHS_KEY, sanitizeColumnWidths(widths));
}

export function dbColumnWidthsKey(databaseId: string): string {
  return `${DB_COLUMN_WIDTHS_KEY_PREFIX}${databaseId}`;
}

export function readDbColumnWidths(databaseId: string): Record<string, number> {
  return sanitizeColumnWidths(readJson(dbColumnWidthsKey(databaseId)));
}

export function writeDbColumnWidths(
  databaseId: string,
  widths: Record<string, number>,
): void {
  writeJson(dbColumnWidthsKey(databaseId), sanitizeColumnWidths(widths));
}

/**
 * CSS custom properties for TaskList V2 fixed layout.
 */
export function taskColumnWidthCssVars(
  widths: Record<string, number>,
): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [id, px] of Object.entries(widths)) {
    if (!Number.isFinite(px) || px <= 0) continue;
    vars[`--tl-w-${id}`] = `${Math.round(px)}px`;
  }
  return vars;
}

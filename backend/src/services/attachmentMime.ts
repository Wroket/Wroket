/**
 * Shared attachment MIME whitelist + aliases (Windows zip, empty/octet-stream by extension).
 */
import path from "path";

export const MAX_ATTACHMENT_FILE_SIZE = 5 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_NOTE = 10;
export const MAX_ATTACHMENTS_PER_TASK = 5;

/** Canonical MIME types accepted for task/note attachments. */
export const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/zip",
  "application/json",
]);

const MIME_ALIASES: Record<string, string> = {
  "application/x-zip-compressed": "application/zip",
  "application/x-zip": "application/zip",
  "image/jpg": "image/jpeg",
};

const EXT_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".csv": "text/csv",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".zip": "application/zip",
  ".json": "application/json",
};

/**
 * Normalize client MIME (aliases + extension fallback for empty/octet-stream).
 * @returns Canonical MIME or null if not allowed.
 */
export function normalizeAttachmentMime(mimetype: string | undefined, filename: string): string | null {
  const raw = (mimetype || "").toLowerCase().trim();
  const aliased = MIME_ALIASES[raw] ?? raw;
  if (ALLOWED_ATTACHMENT_MIME_TYPES.has(aliased)) return aliased;

  if (!raw || raw === "application/octet-stream") {
    const ext = path.extname(filename || "").toLowerCase();
    const fromExt = EXT_TO_MIME[ext];
    if (fromExt && ALLOWED_ATTACHMENT_MIME_TYPES.has(fromExt)) return fromExt;
  }
  return null;
}

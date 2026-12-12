/**
 * HTML accept string (extensions only).
 * Keep short: long MIME lists can break the native file picker in some Chromium builds.
 * Backend still validates MIME via attachmentMime whitelist.
 */
export const ATTACHMENT_ACCEPT =
  ".jpg,.jpeg,.png,.gif,.webp,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.zip,.json";

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_NOTE = 10;
export const MAX_ATTACHMENTS_PER_TASK = 5;

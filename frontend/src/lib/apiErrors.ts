import type { Locale, TranslationKey } from "@/lib/i18n";
import { getLocale, tForLocale } from "@/lib/i18n";

export interface ApiErrorBody {
  message?: string;
  code?: string;
  requestId?: string;
  error?: string;
}

export class ApiClientError extends Error {
  readonly code?: string;
  readonly status: number;
  readonly requestId?: string;
  readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code?: string,
    requestId?: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

/** Maps backend `code` (or legacy message token) → i18n key. */
const ERROR_CODE_KEYS: Record<string, TranslationKey> = {
  AUTH_EMAIL_NOT_VERIFIED: "errors.code.AUTH_EMAIL_NOT_VERIFIED",
  EMAIL_NOT_VERIFIED: "errors.code.AUTH_EMAIL_NOT_VERIFIED",
  AUTH_INVALID_CREDENTIALS: "errors.code.AUTH_INVALID_CREDENTIALS",
  AUTH_TWO_FACTOR_EXPIRED: "errors.code.AUTH_TWO_FACTOR_EXPIRED",
  AUTH_TWO_FACTOR_INVALID: "errors.code.AUTH_TWO_FACTOR_INVALID",
  UNAUTHORIZED: "errors.code.UNAUTHORIZED",
  FORBIDDEN: "errors.code.FORBIDDEN",
  CALENDAR_SLOT_MISSING_RANGE: "errors.code.CALENDAR_SLOT_INVALID",
  CALENDAR_SLOT_RANGE_TYPE: "errors.code.CALENDAR_SLOT_INVALID",
  CALENDAR_SLOT_INVALID_DATE: "errors.code.CALENDAR_SLOT_INVALID",
  CALENDAR_SLOT_INVALID_RANGE: "errors.code.CALENDAR_SLOT_INVALID",
  CALENDAR_SLOT_TOO_LONG: "errors.code.CALENDAR_SLOT_TOO_LONG",
  CALENDAR_DEFAULT_BOOKING_REQUIRED: "errors.code.CALENDAR_DEFAULT_BOOKING_REQUIRED",
  CALENDAR_INTEGRATIONS_PLAN_REQUIRED: "errors.code.INTEGRATIONS_PLAN_REQUIRED",
  CALENDAR_SLOT_CONFLICT: "errors.code.CALENDAR_SLOT_CONFLICT",
  TASK_PHASE_DATE_MISMATCH: "errors.code.TASK_PHASE_DATE_MISMATCH",
  TASK_PHASE_SLOT_MISMATCH: "errors.code.TASK_PHASE_SLOT_MISMATCH",
  TASK_MOVE_CONFLICT: "errors.code.TASK_MOVE_CONFLICT",
  TASK_BLOCKED_BY_ACTIVE: "errors.code.TASK_BLOCKED_BY_ACTIVE",
  DEPENDENCY_PROJECT_REQUIRED: "errors.code.DEPENDENCY_PROJECT_REQUIRED",
  DEPENDENCY_INVALID: "errors.code.DEPENDENCY_INVALID",
  DEPENDENCY_SELF: "errors.code.DEPENDENCY_SELF",
  DEPENDENCY_NOT_FOUND: "errors.code.DEPENDENCY_NOT_FOUND",
  DEPENDENCY_CROSS_PROJECT: "errors.code.DEPENDENCY_CROSS_PROJECT",
  DEPENDENCY_CYCLE: "errors.code.DEPENDENCY_CYCLE",
  RATE_LIMIT_EXCEEDED: "errors.code.RATE_LIMIT_EXCEEDED",
  MEET_INVALID_INVITEE_EMAIL: "errors.code.MEET_INVALID_INVITEE_EMAIL",
  MEET_NOT_FOUND: "errors.code.MEET_NOT_FOUND",
  MEET_ACCOUNT_NOT_FOUND: "errors.code.MEET_ACCOUNT_NOT_FOUND",
  MEET_UPDATE_FAILED: "errors.code.MEET_UPDATE_FAILED",
  MEET_INVALID_RANGE: "errors.code.MEET_INVALID_RANGE",
  FREE_QUOTA_TASKS: "errors.code.FREE_QUOTA_TASKS",
  FREE_QUOTA_PROJECTS: "errors.code.FREE_QUOTA_PROJECTS",
  FREE_QUOTA_NOTES: "errors.code.FREE_QUOTA_NOTES",
  FREE_QUOTA_RECURRENCE: "errors.code.FREE_QUOTA_RECURRENCE",
  FREE_QUOTA_ATTACHMENTS: "errors.code.FREE_QUOTA_ATTACHMENTS",
  ATTACHMENT_TOO_LARGE: "errors.code.ATTACHMENT_TOO_LARGE",
  ATTACHMENT_MIME_DENIED: "errors.code.ATTACHMENT_MIME_DENIED",
  IMPORT_CSV_INVALID: "errors.code.IMPORT_CSV_INVALID",
  IMPORT_NOTION_INVALID: "errors.code.IMPORT_NOTION_INVALID",
  NOTION_NOT_CONNECTED: "errors.code.NOTION_NOT_CONNECTED",
  NOTION_API_ERROR: "errors.code.NOTION_API_ERROR",
  NOTION_DATABASE_KIND_MISMATCH: "errors.code.NOTION_DATABASE_KIND_MISMATCH",
  NOTION_CONTACTS_KIND_MISMATCH: "errors.code.NOTION_CONTACTS_KIND_MISMATCH",
  NOTION_DATA_KIND_MISMATCH: "errors.code.NOTION_DATA_KIND_MISMATCH",
  NOTION_OAUTH_NOT_CONFIGURED: "errors.code.NOTION_OAUTH_NOT_CONFIGURED",
  MONDAY_NOT_CONNECTED: "errors.code.MONDAY_NOT_CONNECTED",
  MONDAY_API_ERROR: "errors.code.MONDAY_API_ERROR",
  IMPORT_MONDAY_INVALID: "errors.code.IMPORT_MONDAY_INVALID",
  MONDAY_OAUTH_NOT_CONFIGURED: "errors.code.MONDAY_OAUTH_NOT_CONFIGURED",
  MONDAY_DOCS_SCOPE_MISSING: "errors.code.MONDAY_DOCS_SCOPE_MISSING",
  MONDAY_DOC_EXPORT_FAILED: "errors.code.MONDAY_DOC_EXPORT_FAILED",
  MONDAY_DOC_NO_TABLE: "errors.code.MONDAY_DOC_NO_TABLE",
  SHARE_LINK_INVALID: "errors.code.SHARE_LINK_INVALID",
  COLLAB_ACCEPT_FAILED: "errors.code.COLLAB_ACCEPT_FAILED",
  COLLAB_DECLINE_FAILED: "errors.code.COLLAB_DECLINE_FAILED",
  OCR_DISABLED: "errors.code.OCR_DISABLED",
  OCR_UNSUPPORTED_TYPE: "errors.code.OCR_UNSUPPORTED_TYPE",
  OCR_INVALID_LANGUAGE: "errors.code.OCR_INVALID_LANGUAGE",
  OCR_QUOTA_EXCEEDED: "errors.code.OCR_QUOTA_EXCEEDED",
  OCR_PROVIDER_ERROR: "errors.code.OCR_PROVIDER_ERROR",
  DIAGRAM_DISABLED: "errors.code.DIAGRAM_DISABLED",
  DIAGRAM_UNSUPPORTED_TYPE: "errors.code.DIAGRAM_UNSUPPORTED_TYPE",
  DIAGRAM_QUOTA_EXCEEDED: "errors.code.DIAGRAM_QUOTA_EXCEEDED",
  DIAGRAM_PROVIDER_ERROR: "errors.code.DIAGRAM_PROVIDER_ERROR",
  DIAGRAM_TIMEOUT: "errors.code.DIAGRAM_TIMEOUT",
  DIAGRAM_CONSENT_REQUIRED: "errors.code.DIAGRAM_CONSENT_REQUIRED",
  DIAGRAM_EMPTY: "errors.code.DIAGRAM_EMPTY",
  DAY_REORDER_STALE: "errors.code.DAY_REORDER_STALE",
  TASK_SUGGEST_DISABLED: "errors.code.TASK_SUGGEST_DISABLED",
  TASK_SUGGEST_CONSENT_REQUIRED: "errors.code.TASK_SUGGEST_CONSENT_REQUIRED",
  TASK_SUGGEST_EMPTY: "errors.code.TASK_SUGGEST_EMPTY",
  TASK_SUGGEST_QUOTA_EXCEEDED: "errors.code.TASK_SUGGEST_QUOTA_EXCEEDED",
  TASK_SUGGEST_PROVIDER_ERROR: "errors.code.TASK_SUGGEST_PROVIDER_ERROR",
  TASK_SUGGEST_TIMEOUT: "errors.code.TASK_SUGGEST_TIMEOUT",
  DEPENDENCIES_PLAN_REQUIRED: "errors.code.DEPENDENCIES_PLAN_REQUIRED",
  TEAMS_TEST_FAILED: "errors.code.TEAMS_TEST_FAILED",
  TEAMS_NOT_CONNECTED: "errors.code.TEAMS_NOT_CONNECTED",
  GOOGLE_CHAT_TEST_FAILED: "errors.code.GOOGLE_CHAT_TEST_FAILED",
};

function extractRawMessage(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const o = body as Record<string, unknown>;
  if (typeof o.message === "string" && o.message.trim()) return o.message.trim();
  if (typeof o.error === "string" && o.error.trim()) return o.error.trim();
  return undefined;
}

function extractCode(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const code = (body as ApiErrorBody).code;
  return typeof code === "string" && code.trim() ? code.trim() : undefined;
}

export function resolveApiError(
  body: unknown,
  fallbackKey: TranslationKey,
  locale: Locale = getLocale(),
): string {
  const code = extractCode(body);
  const raw = extractRawMessage(body);

  if (code && ERROR_CODE_KEYS[code]) {
    return tForLocale(locale, ERROR_CODE_KEYS[code]);
  }
  if (raw && ERROR_CODE_KEYS[raw]) {
    return tForLocale(locale, ERROR_CODE_KEYS[raw]);
  }
  if (raw) return raw;
  return tForLocale(locale, fallbackKey);
}

export function parseApiErrorFromBody(
  body: unknown,
  status: number,
  fallbackKey: TranslationKey,
  locale: Locale = getLocale(),
): ApiClientError {
  const code = extractCode(body);
  const requestId =
    typeof body === "object" && body !== null && typeof (body as ApiErrorBody).requestId === "string"
      ? (body as ApiErrorBody).requestId
      : undefined;
  const message = resolveApiError(body, fallbackKey, locale);
  const details =
    typeof body === "object" &&
    body !== null &&
    typeof (body as { details?: unknown }).details === "object" &&
    (body as { details?: unknown }).details !== null
      ? ((body as { details: Record<string, unknown> }).details)
      : undefined;
  return new ApiClientError(message, status, code, requestId, details);
}

export async function parseApiErrorResponse(
  res: Response,
  fallbackKey: TranslationKey,
  locale: Locale = getLocale(),
): Promise<ApiClientError> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return parseApiErrorFromBody(body, res.status, fallbackKey, locale);
}

export async function throwApiError(
  res: Response,
  fallbackKey: TranslationKey,
  locale: Locale = getLocale(),
): Promise<never> {
  throw await parseApiErrorResponse(res, fallbackKey, locale);
}

/** Normalize caught errors for toasts (ApiClientError, Error, unknown). */
export function formatUserFacingError(
  err: unknown,
  fallbackKey: TranslationKey,
  locale: Locale = getLocale(),
): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) {
    if (ERROR_CODE_KEYS[err.message]) {
      return tForLocale(locale, ERROR_CODE_KEYS[err.message]);
    }
    if (err.message.trim()) return err.message;
  }
  return tForLocale(locale, fallbackKey);
}

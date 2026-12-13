import crypto from "crypto";

import { getStore, scheduleSave, flushNow } from "../persistence";
import {
  sanitizeTaskListColumnOrder,
  type TaskListColumnId,
} from "../lib/taskListColumns";
import { deviceLabelFromUserAgent, truncateUserAgent } from "../utils/sessionDevice";
import {
  buildKeyUri,
  createPendingTwoFactorToken,
  deletePendingToken,
  generateTotpSecret,
  getPendingRow,
  verifyEmailOtpOnRow,
  verifyTotpCode,
} from "./twoFactorService";
import { assertValidEmailFormat } from "../utils/emailValidation";
import { AppError, ForbiddenError, NotFoundError, ValidationError } from "../utils/errors";
import {
  getEntitlements,
  resolveBillingPlan,
  resolveEntitlements,
  type BillingPlan,
  type Entitlements,
} from "./entitlementsService";
import { sendEmailOtpEmail } from "./emailService";
import { validateWebhookUrl } from "./webhookService";
import { wirePushSubscriptionUserAccess } from "./pushSubscriptionService";
import { getSlackConnectionForUser } from "./slackConnectionService";
import { getTeamsConnectionForUser } from "./teamsConnectionService";
import { getGoogleChatConnectionForUser } from "./googleChatConnectionService";
export type EffortMinutes = { light: number; medium: number; heavy: number };

const DEFAULT_EFFORT_MINUTES: EffortMinutes = { light: 10, medium: 30, heavy: 60 };

export interface WorkingHours {
  start: string;   // "09:00" format HH:mm
  end: string;     // "17:00"
  timezone: string; // e.g. "Europe/Paris"
  daysOfWeek: number[]; // 0=Sun, 1=Mon ... 6=Sat
}

export const DEFAULT_WORKING_HOURS: WorkingHours = {
  start: "09:00",
  end: "17:00",
  timezone: "Europe/Paris",
  daysOfWeek: [1, 2, 3, 4, 5],
};

function isValidTimezone(tz: string): boolean {
  try { Intl.DateTimeFormat(undefined, { timeZone: tz }); return true; }
  catch { return false; }
}

export interface GoogleCalendarTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
}

export interface GoogleCalendarEntry {
  calendarId: string;
  label: string;
  color: string;
  enabled: boolean;
  defaultForBooking?: boolean;
  canWriteBooking?: boolean;
  primary?: boolean;
  /** User-defined display name (max 60). Falls back to `label` when empty. */
  customLabel?: string | null;
  /** Short identification tag e.g. Pro / Perso / Client (max 24). */
  tag?: string | null;
  /**
   * Whether this calendar appears in Wroket booking / task-target pickers.
   * When undefined (legacy data): treated as true if enabled + writable (or defaultForBooking).
   */
  bookable?: boolean;
}

export interface BookingTargetRequest {
  provider?: CalendarProvider;
  accountId?: string;
  calendarId?: string;
}

export interface BookableCalendarOption {
  provider: CalendarProvider;
  accountId: string;
  accountEmail: string;
  calendarId: string;
  label: string;
  customLabel: string | null;
  displayName: string;
  tag: string | null;
  color: string;
  isDefault: boolean;
}

/** Effective bookable flag with legacy fallback. */
export function isCalendarBookable(cal: GoogleCalendarEntry): boolean {
  if (cal.canWriteBooking === false) return false;
  if (cal.bookable === true) return true;
  if (cal.bookable === false) return false;
  // Legacy: writable + (enabled or already default) → bookable
  return !!cal.defaultForBooking || !!cal.enabled;
}

function normalizeCustomLabel(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 60);
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeCalendarTag(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 24);
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeCalendarEntryFields(cal: GoogleCalendarEntry): GoogleCalendarEntry {
  const canWriteBooking = cal.canWriteBooking !== false;
  const enabled = !!cal.enabled;
  const customLabel = normalizeCustomLabel(cal.customLabel);
  const tag = normalizeCalendarTag(cal.tag);
  let bookable = cal.bookable;
  if (bookable === undefined) {
    bookable = canWriteBooking && (enabled || !!cal.defaultForBooking);
  }
  if (!canWriteBooking) bookable = false;
  if (cal.defaultForBooking && canWriteBooking) bookable = true;
  return {
    ...cal,
    enabled,
    canWriteBooking,
    customLabel,
    tag,
    bookable,
    defaultForBooking: !!cal.defaultForBooking && canWriteBooking && enabled,
    primary: !!cal.primary,
  };
}

/** A connected Google account with its OAuth tokens and selected calendars */
export interface GoogleAccount {
  id: string;
  email: string;
  tokens: GoogleCalendarTokens;
  calendars: GoogleCalendarEntry[];
  /** Epoch ms when the account was first connected (FCFS calendar priority). */
  connectedAt?: number;
}

/** Outlook / Microsoft Graph — same shape as {@link GoogleAccount} */
export interface MicrosoftAccount {
  id: string;
  email: string;
  tokens: GoogleCalendarTokens;
  calendars: GoogleCalendarEntry[];
  /** Epoch ms when the account was first connected (FCFS calendar priority). */
  connectedAt?: number;
}

export type CalendarProvider = "google" | "microsoft";

export interface GlobalPriorityAccount {
  provider: CalendarProvider;
  accountId: string;
}

function resolveAccountConnectedAt(
  account: { connectedAt?: number },
  provider: CalendarProvider,
  index: number,
): number {
  if (typeof account.connectedAt === "number") return account.connectedAt;
  const base = provider === "google" ? 0 : 1_000_000_000;
  return base + index * 1000;
}

/** True when any Google or Microsoft account owns the global default booking calendar. */
export function hasGlobalCalendarPriority(uid: string): boolean {
  return getGlobalPriorityAccount(uid) != null;
}

/** Account that currently owns defaultForBooking (earliest connectedAt wins if several). */
export function getGlobalPriorityAccount(uid: string): GlobalPriorityAccount | null {
  const user = usersByUid.get(uid);
  if (!user) return null;
  migrateGoogleAccounts(user);
  const google = resolveGoogleAccounts(user);
  const microsoft = resolveMicrosoftAccounts(user);

  const candidates: Array<GlobalPriorityAccount & { connectedAt: number }> = [];

  google.forEach((a, i) => {
    if (a.calendars.some((c) => c.defaultForBooking && c.canWriteBooking !== false)) {
      candidates.push({
        provider: "google",
        accountId: a.id,
        connectedAt: resolveAccountConnectedAt(a, "google", i),
      });
    }
  });
  microsoft.forEach((a, i) => {
    if (a.calendars.some((c) => c.defaultForBooking && c.canWriteBooking !== false)) {
      candidates.push({
        provider: "microsoft",
        accountId: a.id,
        connectedAt: resolveAccountConnectedAt(a, "microsoft", i),
      });
    }
  });

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.connectedAt - b.connectedAt);
  const first = candidates[0]!;
  return { provider: first.provider, accountId: first.accountId };
}

export function mergeLiveCalendarWriteAccess(
  stored: GoogleCalendarEntry[],
  live: Array<{
    id: string;
    summary: string;
    backgroundColor: string;
    primary?: boolean;
    canWriteBooking?: boolean;
  }>,
): GoogleCalendarEntry[] {
  const liveById = new Map(live.map((c) => [c.id, c]));
  const merged = stored.map((cal) => {
    const fromLive = liveById.get(cal.calendarId);
    if (!fromLive) return normalizeCalendarEntryFields(cal);
    return normalizeCalendarEntryFields({
      ...cal,
      // Preserve user customLabel / tag / bookable / enabled / color
      canWriteBooking: fromLive.canWriteBooking !== false,
      primary: fromLive.primary ?? cal.primary,
      // Keep provider label fresh when user has no customLabel
      label: cal.customLabel ? cal.label : (fromLive.summary.length > 100 ? fromLive.summary.slice(0, 100) : fromLive.summary),
    });
  });
  for (const c of live) {
    if (!stored.some((s) => s.calendarId === c.id)) {
      merged.push(
        normalizeCalendarEntryFields({
          calendarId: c.id,
          label: c.summary.length > 100 ? c.summary.slice(0, 100) : c.summary,
          color: c.backgroundColor,
          enabled: !!c.primary,
          defaultForBooking: false,
          canWriteBooking: c.canWriteBooking !== false,
          primary: !!c.primary,
          bookable: !!c.primary && c.canWriteBooking !== false,
        }),
      );
    }
  }
  return merged;
}

export function refreshGoogleAccountCalendarWriteAccess(
  uid: string,
  accountId: string,
  live: Array<{
    id: string;
    summary: string;
    backgroundColor: string;
    primary?: boolean;
    canWriteBooking?: boolean;
  }>,
): void {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  const accounts = resolveGoogleAccounts(user);
  const account = accounts.find((a) => a.id === accountId);
  if (!account) throw new NotFoundError("Compte Google introuvable");
  account.calendars = mergeLiveCalendarWriteAccess(account.calendars, live);
  persistUsers();
}

export function refreshMicrosoftAccountCalendarWriteAccess(
  uid: string,
  accountId: string,
  live: Array<{
    id: string;
    summary: string;
    backgroundColor: string;
    primary?: boolean;
    canWriteBooking?: boolean;
  }>,
): void {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  const accounts = resolveMicrosoftAccounts(user);
  const account = accounts.find((a) => a.id === accountId);
  if (!account) throw new NotFoundError("Compte Microsoft introuvable");
  account.calendars = mergeLiveCalendarWriteAccess(account.calendars, live);
  persistUsers();
}

export function buildCalendarSeedEntries(
  list: Array<{
    id: string;
    summary: string;
    backgroundColor: string;
    primary?: boolean;
    canWriteBooking?: boolean;
  }>,
  grantPriority: boolean,
): GoogleCalendarEntry[] {
  const pick =
    list.find((c) => c.primary && c.canWriteBooking !== false)
    ?? list.find((c) => c.canWriteBooking !== false)
    ?? list[0];
  if (!pick) return [];
  return list.map((cal) =>
    normalizeCalendarEntryFields({
      calendarId: cal.id,
      label: cal.summary.length > 100 ? cal.summary.slice(0, 100) : cal.summary,
      color: cal.backgroundColor,
      // Always enable primary calendars so availability is never blind on new accounts
      enabled: !!cal.primary || (grantPriority && cal.id === pick.id && cal.canWriteBooking !== false),
      defaultForBooking: grantPriority && cal.id === pick.id && cal.canWriteBooking !== false,
      canWriteBooking: cal.canWriteBooking,
      primary: !!cal.primary,
      bookable: cal.canWriteBooking !== false && (!!cal.primary || (grantPriority && cal.id === pick.id)),
    }),
  );
}

/** Writable + bookable calendar eligible as a booking default target. */
function isWritableBookingCalendar(cal: GoogleCalendarEntry): boolean {
  const id = cal.calendarId.toLowerCase();
  const isSystem = id.includes("group.v.calendar.google.com") || id.includes("holiday") || id.includes("weeknum");
  return isCalendarBookable(cal) && cal.canWriteBooking !== false && !isSystem;
}

function normalizeGlobalBookingDefault(
  accounts: GoogleAccount[],
  preferred?: { accountId: string; calendarId: string } | null,
): void {
  let chosen: { accountId: string; calendarId: string } | null = null;

  for (const account of accounts) {
    account.calendars = account.calendars.map((cal) => normalizeCalendarEntryFields(cal));
  }

  if (preferred) {
    const account = accounts.find((a) => a.id === preferred.accountId);
    const cal = account?.calendars.find((c) => c.calendarId === preferred.calendarId);
    if (account && cal && isWritableBookingCalendar(cal)) {
      chosen = preferred;
    }
  }

  if (!chosen) {
    for (const account of accounts) {
      const selected = account.calendars.find((c) => !!c.defaultForBooking && isWritableBookingCalendar(c));
      if (selected) {
        chosen = { accountId: account.id, calendarId: selected.calendarId };
        break;
      }
    }
  }

  if (!chosen) {
    for (const account of accounts) {
      const writablePrimary = account.calendars.find((c) => !!c.primary && isWritableBookingCalendar(c));
      if (writablePrimary) {
        chosen = { accountId: account.id, calendarId: writablePrimary.calendarId };
        break;
      }
      const firstWritable = account.calendars.find((c) => isWritableBookingCalendar(c));
      if (firstWritable) {
        chosen = { accountId: account.id, calendarId: firstWritable.calendarId };
        break;
      }
    }
  }

  for (const account of accounts) {
    account.calendars = account.calendars.map((cal) => ({
      ...cal,
      defaultForBooking:
        !!chosen &&
        account.id === chosen.accountId &&
        cal.calendarId === chosen.calendarId &&
        isWritableBookingCalendar(cal),
      bookable:
        !!chosen &&
        account.id === chosen.accountId &&
        cal.calendarId === chosen.calendarId &&
        isWritableBookingCalendar(cal)
          ? true
          : isCalendarBookable(cal),
    }));
  }
}

function isWritableOutlookCalendar(cal: GoogleCalendarEntry): boolean {
  return isCalendarBookable(cal) && cal.canWriteBooking !== false;
}

function normalizeMicrosoftBookingDefault(
  accounts: MicrosoftAccount[],
  preferred?: { accountId: string; calendarId: string } | null,
): void {
  let chosen: { accountId: string; calendarId: string } | null = null;

  for (const account of accounts) {
    account.calendars = account.calendars.map((cal) => normalizeCalendarEntryFields(cal));
  }

  if (preferred) {
    const account = accounts.find((a) => a.id === preferred.accountId);
    const cal = account?.calendars.find((c) => c.calendarId === preferred.calendarId);
    if (account && cal && isWritableOutlookCalendar(cal)) {
      chosen = preferred;
    }
  }

  if (!chosen) {
    for (const account of accounts) {
      const selected = account.calendars.find((c) => !!c.defaultForBooking && isWritableOutlookCalendar(c));
      if (selected) {
        chosen = { accountId: account.id, calendarId: selected.calendarId };
        break;
      }
    }
  }

  if (!chosen) {
    for (const account of accounts) {
      const writablePrimary = account.calendars.find((c) => !!c.primary && isWritableOutlookCalendar(c));
      if (writablePrimary) {
        chosen = { accountId: account.id, calendarId: writablePrimary.calendarId };
        break;
      }
      const firstWritable = account.calendars.find((c) => isWritableOutlookCalendar(c));
      if (firstWritable) {
        chosen = { accountId: account.id, calendarId: firstWritable.calendarId };
        break;
      }
    }
  }

  for (const account of accounts) {
    account.calendars = account.calendars.map((cal) => ({
      ...cal,
      defaultForBooking:
        !!chosen &&
        account.id === chosen.accountId &&
        cal.calendarId === chosen.calendarId &&
        isWritableOutlookCalendar(cal),
      bookable:
        !!chosen &&
        account.id === chosen.accountId &&
        cal.calendarId === chosen.calendarId &&
        isWritableOutlookCalendar(cal)
          ? true
          : isCalendarBookable(cal),
    }));
  }
}

/** Public version exposed to frontend (no tokens) */
export interface GoogleAccountPublic {
  id: string;
  email: string;
  calendars: GoogleCalendarEntry[];
}

/** Where to send copies of in-app notifications (Paramètres → Intégrations). */
export type NotificationDeliveryMode = "none" | "email" | "slack" | "teams" | "google_chat";

/** How often to flush outbound notifications (email / Slack / Teams / Google Chat). */
export type NotificationOutboundFrequency = "immediate" | "hourly_digest" | "daily_digest";

export interface AuthUser {
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  effortMinutes: EffortMinutes;
  workingHours: WorkingHours;
  skipNonWorkingDays: boolean;
  googleCalendarConnected: boolean;
  googleAccounts: GoogleAccountPublic[];
  microsoftCalendarConnected: boolean;
  microsoftAccounts: GoogleAccountPublic[];
  emailVerified: boolean;
  /** True when TOTP and/or email OTP 2FA is active */
  twoFactorEnabled: boolean;
  /** Primary 2FA is email codes (no authenticator) */
  emailOtp2faEnabled?: boolean;
  /** If true (default), TOTP users can request an email code at login when they lose their phone */
  totpEmailFallbackEnabled?: boolean;
  notificationDeliveryMode: NotificationDeliveryMode;
  /** Required when mode is slack, teams, or google_chat */
  notificationDeliveryWebhookUrl: string | null;
  /** Notification types suppressed entirely (neither in-app nor outbound). */
  notificationTypesDisabledInApp: string[];
  /** Notification types suppressed from outbound only (in-app still shown). */
  notificationTypesDisabledOutbound: string[];
  /** How often outbound notifications are sent. Default: "immediate". */
  notificationOutboundFrequency: NotificationOutboundFrequency;
  /** Local hour (0-23) at which the daily digest is sent. Uses workingHours.timezone. */
  notificationDigestHour: number;
  /**
   * Days before archived tasks (completed / cancelled / deleted) are permanently removed.
   * 0 = never auto-delete. Default when unset: 30.
   */
  archivedTaskRetentionDays: number;
  /** Preferred calendar provider for new bookings; unset means infer (Google first, then Microsoft). */
  preferredBookingProvider?: "google" | "microsoft";
  billingPlan: BillingPlan;
  /** Statut early bird (admin uniquement) — débloque intégrations + reporting quel que soit le palier. */
  earlyBird: boolean;
  entitlements: Entitlements;
  /** Stripe Customer — set when Checkout completes with a customer. */
  stripeCustomerId?: string;
  stripeSubscriptionId?: string | null;
  stripeSubscriptionStatus?: string | null;
  /** ISO 8601 end of current Stripe billing period, when known. */
  billingCurrentPeriodEnd?: string | null;
  /** Opt-in automation: notify me when assigned tasks are overdue. */
  automationNotifyAssigneeOverdue?: boolean;
  /** Opt-in automation: notify me when tasks in my projects are overdue. */
  automationNotifyProjectOwnerOverdue?: boolean;
  /** Web Push notifications (background / closed tab). */
  webPushEnabled: boolean;
  /** Order of movable columns on the personal TaskList (per user). */
  taskListColumnOrder: TaskListColumnId[];
  /** Agent API keys metadata (no secrets). */
  apiKeys: ApiKeyPublic[];
}

interface StoredUser {
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  passwordSaltB64: string;
  passwordHashB64: string;
  effortMinutes?: EffortMinutes;
  workingHours?: WorkingHours;
  /** Order of movable TaskList columns (actions, title, …). */
  taskListColumnOrder?: string[];
  /** @deprecated migrated to googleAccounts */
  googleCalendarTokens?: GoogleCalendarTokens;
  /** @deprecated migrated to googleAccounts */
  googleCalendars?: GoogleCalendarEntry[];
  googleAccounts?: GoogleAccount[];
  microsoftAccounts?: MicrosoftAccount[];
  skipNonWorkingDays?: boolean;
  emailVerified?: boolean;
  emailVerifyToken?: string;
  emailVerifyExpiresAt?: number;
  resetToken?: string;
  resetTokenExpiresAt?: number;
  createdAt: string;
  totpEnabled?: boolean;
  /** Base32 secret (stored after setup) */
  totpSecretB64?: string;
  /** Pending secret until user confirms first code */
  totpPendingSecretB64?: string;
  /**
   * True if the user chose this password (register / reset / change).
   * False for Google-only accounts that got a random placeholder hash at signup.
   */
  passwordUserChosen?: boolean;
  /** Identity providers used to sign in (set on each SSO login). */
  ssoProviders?: Array<"google" | "microsoft">;
  /** Email-based 2FA (no authenticator app) */
  emailOtp2faEnabled?: boolean;
  /** When false, TOTP users cannot use email OTP at login (default true = allow fallback) */
  totpEmailFallbackEnabled?: boolean;
  notificationDeliveryMode?: NotificationDeliveryMode;
  notificationDeliveryWebhookUrl?: string;
  notificationTypesDisabledInApp?: string[];
  notificationTypesDisabledOutbound?: string[];
  notificationOutboundFrequency?: NotificationOutboundFrequency;
  notificationDigestHour?: number;
  /** 0 = never purge archived tasks; 1–365 = days until permanent removal (default applied when unset). */
  archivedTaskRetentionDays?: number;
  /** Where new slot bookings are written when both Google and Microsoft are connected. */
  preferredBookingProvider?: "google" | "microsoft";
  /** Commercial palier — mis à jour via Stripe webhook ou admin (voir entitlementsService). */
  billingPlan?: BillingPlan;
  /** Early bird : accès complet intégrations + reporting — uniquement via admin API. */
  earlyBird?: boolean;
  /** Stripe Customer id (Checkout / Customer Portal). */
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  stripeSubscriptionStatus?: string;
  /** ISO 8601 end of current billing period (Stripe `current_period_end`). */
  billingCurrentPeriodEnd?: string;
  /** Pending enrollment / disable flows — email OTP verification */
  email2faEnrollHash?: string;
  email2faEnrollExpiresAt?: number;
  email2faDisableHash?: string;
  email2faDisableExpiresAt?: number;
  automationNotifyAssigneeOverdue?: boolean;
  automationNotifyProjectOwnerOverdue?: boolean;
  /** Browser Web Push (PWA) — opt-in via Paramètres → Intégrations. */
  webPushEnabled?: boolean;
  pushSubscriptions?: Array<{
    endpoint: string;
    keys: { p256dh: string; auth: string };
    createdAt: string;
    userAgent?: string;
  }>;
  /** Agent / MCP API keys — hashes only; plaintext never persisted. */
  apiKeys?: StoredApiKey[];
}

/** Long-lived agent credential (Cursor, Claude, …) or Chrome extension. */
export interface StoredApiKey {
  id: string;
  name: string;
  /** First chars of the key for UI (e.g. wrk_live_ab12). */
  prefix: string;
  keyHash: string;
  scopes: ApiKeyScope[];
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
  /** `extension` keys are excluded from MCP API_KEY_LIMIT (max 3 browsers). */
  kind?: "mcp" | "extension";
}

export type ApiKeyScope =
  | "todos:read"
  | "todos:write"
  | "projects:read"
  | "projects:write"
  | "notes:read"
  | "notes:write"
  | "calendar:write";

export const ALL_API_KEY_SCOPES: ApiKeyScope[] = [
  "todos:read",
  "todos:write",
  "projects:read",
  "projects:write",
  "notes:read",
  "notes:write",
  "calendar:write",
];

export interface ApiKeyPublic {
  id: string;
  name: string;
  prefix: string;
  scopes: ApiKeyScope[];
  createdAt: string;
  lastUsedAt?: string;
  kind?: "mcp" | "extension";
}

export interface CreateApiKeyResult extends ApiKeyPublic {
  /** Plaintext secret — returned once at creation. */
  key: string;
}

interface StoredSession {
  /** Public id for listing / revocation (legacy sessions get one at hydrate). */
  id: string;
  uid: string;
  expiresAt: number;
  createdAt: number;
  userAgent?: string;
  deviceLabel?: string;
}

export interface SessionCreateMeta {
  userAgent?: string;
}

export interface UserSessionInfo {
  id: string;
  deviceLabel: string;
  userAgent?: string;
  createdAt: number;
  expiresAt: number;
  current: boolean;
}

const MAX_SESSIONS_PER_USER = 10;

const usersByUid = new Map<string, StoredUser>();
const sessionsByToken = new Map<string, StoredSession>();

function persistUsers(): void {
  const obj: Record<string, StoredUser> = {};
  usersByUid.forEach((v, k) => { obj[k] = v; });
  const store = getStore();
  store.users = obj;
  scheduleSave("users");
}

function persistSessions(): void {
  const obj: Record<string, StoredSession> = {};
  sessionsByToken.forEach((v, k) => { obj[k] = v; });
  const store = getStore();
  store.sessions = obj;
  scheduleSave("sessions");
}

(function hydrate() {
  const store = getStore();

  if (store.users) {
    for (const [k, v] of Object.entries(store.users)) {
      usersByUid.set(k, v as StoredUser);
    }
    console.log("[auth] %d utilisateur(s) chargé(s) depuis le fichier local", usersByUid.size);
  }

  if (store.sessions) {
    const now = Date.now();
    let migrated = false;
    for (const [token, session] of Object.entries(store.sessions)) {
      const s = session as StoredSession;
      if (now <= s.expiresAt) {
        if (!s.id) {
          s.id = crypto.randomUUID();
          migrated = true;
        }
        sessionsByToken.set(token, s);
      }
    }
    if (migrated) persistSessions();
    console.log("[auth] %d session(s) chargée(s) depuis le fichier local", sessionsByToken.size);
  }
})();

setInterval(() => {
  let cleaned = 0;
  const now = Date.now();
  for (const [token, session] of sessionsByToken) {
    if (now > session.expiresAt) {
      sessionsByToken.delete(token);
      cleaned++;
    }
  }
  if (cleaned > 0) {
    persistSessions();
    console.log("[auth] %d session(s) expirée(s) nettoyée(s)", cleaned);
  }
}, 5 * 60 * 1000).unref();

/** Migrate legacy single-account format to googleAccounts[] */
function migrateGoogleAccounts(user: StoredUser): void {
  if (user.googleCalendarTokens && !user.googleAccounts?.length) {
    user.googleAccounts = [{
      id: crypto.randomUUID(),
      email: "Google Calendar",
      tokens: user.googleCalendarTokens,
      calendars: user.googleCalendars ?? [],
    }];
    delete user.googleCalendarTokens;
    delete user.googleCalendars;
    persistUsers();
  }
}

function resolveGoogleAccounts(user: StoredUser): GoogleAccount[] {
  migrateGoogleAccounts(user);
  return user.googleAccounts ?? [];
}

function resolveMicrosoftAccounts(user: StoredUser): MicrosoftAccount[] {
  return user.microsoftAccounts ?? [];
}

function readNotificationDeliveryMode(user: StoredUser): NotificationDeliveryMode {
  const m = user.notificationDeliveryMode;
  if (m === "none" || m === "email" || m === "slack" || m === "teams" || m === "google_chat") return m;
  return "none";
}

function readNotificationOutboundFrequency(user: StoredUser): NotificationOutboundFrequency {
  const f = user.notificationOutboundFrequency;
  if (f === "immediate" || f === "hourly_digest" || f === "daily_digest") return f;
  return "immediate";
}

const DEFAULT_ARCHIVED_TASK_RETENTION_DAYS = 90;

function readArchivedTaskRetentionDays(user: StoredUser): number {
  const d = user.archivedTaskRetentionDays;
  if (d === 0) return 0;
  if (typeof d === "number" && Number.isFinite(d)) {
    const n = Math.floor(d);
    if (n === 0) return 0;
    if (n >= 1 && n <= 365) return n;
  }
  return DEFAULT_ARCHIVED_TASK_RETENTION_DAYS;
}

/** Retention for purge jobs: same rules as {@link readArchivedTaskRetentionDays}. */
export function getArchivedTaskRetentionDaysForPurge(uid: string): number {
  const u = usersByUid.get(uid);
  return u ? readArchivedTaskRetentionDays(u) : DEFAULT_ARCHIVED_TASK_RETENTION_DAYS;
}

function readBillingPlan(user: StoredUser): BillingPlan {
  return resolveBillingPlan(user.billingPlan);
}

function readEntitlementsForStoredUser(user: StoredUser): Entitlements {
  return resolveEntitlements(readBillingPlan(user), !!user.earlyBird);
}

function hasOAuthChatConnection(
  uid: string,
  mode: "slack" | "teams" | "google_chat",
): boolean {
  if (mode === "slack") {
    const c = getSlackConnectionForUser(uid);
    return Boolean(c?.accessToken && c.channelId);
  }
  if (mode === "teams") {
    const c = getTeamsConnectionForUser(uid);
    return Boolean(c && ((c.conversationId && c.serviceUrl) || c.incomingWebhookUrl || c.tenantId));
  }
  if (mode === "google_chat") {
    const c = getGoogleChatConnectionForUser(uid);
    return Boolean(c && ((c.accessToken && c.spaceName && c.spaceName !== "spaces/unknown") || c.incomingWebhookUrl));
  }
  return false;
}

/** Outbound copies (email / Slack / Teams / Google Chat) — disabled when plan has no `integrations` entitlement. */
function effectiveNotificationDelivery(user: StoredUser): { mode: NotificationDeliveryMode; webhookUrl: string | null } {
  if (!readEntitlementsForStoredUser(user).integrations) {
    return { mode: "none", webhookUrl: null };
  }
  const mode = readNotificationDeliveryMode(user);
  const url = user.notificationDeliveryWebhookUrl?.trim() || null;
  if (mode === "slack" || mode === "teams" || mode === "google_chat") {
    if (!url && !hasOAuthChatConnection(user.uid, mode)) {
      return { mode: "none", webhookUrl: null };
    }
    return { mode, webhookUrl: url };
  }
  if (mode === "email") return { mode: "email", webhookUrl: null };
  return { mode: "none", webhookUrl: null };
}

function toAuthUser(user: StoredUser): AuthUser {
  const accounts = resolveGoogleAccounts(user);
  const msAccounts = resolveMicrosoftAccounts(user);
  const billingPlan = readBillingPlan(user);
  const earlyBird = !!user.earlyBird;
  const entitlements = resolveEntitlements(billingPlan, earlyBird);
  const delivery = effectiveNotificationDelivery(user);
  return {
    uid: user.uid,
    email: user.email,
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    effortMinutes: user.effortMinutes ?? DEFAULT_EFFORT_MINUTES,
    workingHours: user.workingHours ?? DEFAULT_WORKING_HOURS,
    skipNonWorkingDays: user.skipNonWorkingDays ?? false,
    googleCalendarConnected: accounts.length > 0,
    googleAccounts: accounts.map((a) => ({ id: a.id, email: a.email, calendars: a.calendars })),
    microsoftCalendarConnected: msAccounts.length > 0,
    microsoftAccounts: msAccounts.map((a) => ({ id: a.id, email: a.email, calendars: a.calendars })),
    emailVerified: user.emailVerified ?? false,
    twoFactorEnabled: !!(
      (user.totpEnabled && user.totpSecretB64) || user.emailOtp2faEnabled
    ),
    emailOtp2faEnabled: !!user.emailOtp2faEnabled,
    totpEmailFallbackEnabled: user.totpEmailFallbackEnabled !== false,
    billingPlan,
    earlyBird,
    entitlements,
    stripeCustomerId: user.stripeCustomerId?.trim() || undefined,
    stripeSubscriptionId: user.stripeSubscriptionId?.trim() || null,
    stripeSubscriptionStatus: user.stripeSubscriptionStatus?.trim() || null,
    billingCurrentPeriodEnd: user.billingCurrentPeriodEnd?.trim() || null,
    notificationDeliveryMode: delivery.mode,
    notificationDeliveryWebhookUrl: delivery.webhookUrl,
    notificationTypesDisabledInApp: Array.isArray(user.notificationTypesDisabledInApp) ? user.notificationTypesDisabledInApp : [],
    notificationTypesDisabledOutbound: Array.isArray(user.notificationTypesDisabledOutbound) ? user.notificationTypesDisabledOutbound : [],
    notificationOutboundFrequency: readNotificationOutboundFrequency(user),
    notificationDigestHour: typeof user.notificationDigestHour === "number" ? Math.max(0, Math.min(23, Math.floor(user.notificationDigestHour))) : 8,
    archivedTaskRetentionDays: readArchivedTaskRetentionDays(user),
    preferredBookingProvider: user.preferredBookingProvider,
    automationNotifyAssigneeOverdue: user.automationNotifyAssigneeOverdue === true,
    automationNotifyProjectOwnerOverdue: user.automationNotifyProjectOwnerOverdue === true,
    webPushEnabled: user.webPushEnabled === true,
    taskListColumnOrder: sanitizeTaskListColumnOrder(user.taskListColumnOrder),
    apiKeys: listApiKeysPublic(user),
  };
}

function listApiKeysPublic(user: StoredUser): ApiKeyPublic[] {
  const keys = user.apiKeys ?? [];
  return keys
    .filter((k) => !k.revokedAt)
    .map((k) => ({
      id: k.id,
      name: k.name,
      prefix: k.prefix,
      scopes: effectiveApiKeyScopes(Array.isArray(k.scopes) ? k.scopes : undefined),
      createdAt: k.createdAt,
      lastUsedAt: k.lastUsedAt,
      kind: k.kind === "extension" ? "extension" : "mcp",
    }));
}

function hashApiKey(plaintext: string): string {
  return crypto.createHash("sha256").update(plaintext, "utf8").digest("hex");
}

function maxApiKeysForUser(user: StoredUser): number {
  const plan = readBillingPlan(user);
  if (user.earlyBird || plan === "small" || plan === "large" || plan === "first") return 5;
  return 1;
}

function sanitizeScopes(raw: unknown): ApiKeyScope[] {
  const allowed = new Set<string>(ALL_API_KEY_SCOPES);
  if (!Array.isArray(raw) || raw.length === 0) return [...ALL_API_KEY_SCOPES];
  const out: ApiKeyScope[] = [];
  for (const s of raw) {
    if (typeof s === "string" && allowed.has(s) && !out.includes(s as ApiKeyScope)) {
      out.push(s as ApiKeyScope);
    }
  }
  return out.length > 0 ? out : [...ALL_API_KEY_SCOPES];
}

/** v1 / v1.1 default full sets — keys with exactly these scopes are upgraded to the current full set. */
const LEGACY_FULL_SCOPES_V1 = ["todos:read", "todos:write", "projects:read"] as const;
const LEGACY_FULL_SCOPES_V1_1 = [
  "todos:read",
  "todos:write",
  "projects:read",
  "notes:read",
  "notes:write",
  "calendar:write",
] as const;

/**
 * Resolve stored scopes for auth/API. Empty → all. Exact v1/v1.1 full set → current ALL_API_KEY_SCOPES.
 * Intentionally restricted subsets are preserved.
 */
export function effectiveApiKeyScopes(stored: ApiKeyScope[] | undefined | null): ApiKeyScope[] {
  if (!Array.isArray(stored) || stored.length === 0) return [...ALL_API_KEY_SCOPES];
  const sorted = [...stored].sort().join(",");
  const legacyV1 = [...LEGACY_FULL_SCOPES_V1].sort().join(",");
  const legacyV11 = [...LEGACY_FULL_SCOPES_V1_1].sort().join(",");
  if (sorted === legacyV1 || sorted === legacyV11) return [...ALL_API_KEY_SCOPES];
  return stored.filter((s) => (ALL_API_KEY_SCOPES as string[]).includes(s));
}

/**
 * Create a personal API key for MCP / agents. Plaintext returned once.
 */
export function createApiKeyForUser(
  uid: string,
  name: string,
  scopes?: unknown,
): CreateApiKeyResult {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  const active = (user.apiKeys ?? []).filter((k) => !k.revokedAt && k.kind !== "extension");
  const max = maxApiKeysForUser(user);
  if (active.length >= max) {
    throw new ValidationError(
      `Limite de clés API atteinte (${max}). Révoquez une clé ou passez à un palier supérieur.`,
      "API_KEY_LIMIT",
    );
  }
  const id = crypto.randomUUID();
  const secret = crypto.randomBytes(24).toString("base64url");
  const key = `wrk_live_${secret}`;
  const prefix = key.slice(0, 16);
  const now = new Date().toISOString();
  const scoped = sanitizeScopes(scopes);
  const entry: StoredApiKey = {
    id,
    name: name.trim().slice(0, 64) || "Agent",
    prefix,
    keyHash: hashApiKey(key),
    scopes: scoped,
    createdAt: now,
    kind: "mcp",
  };
  user.apiKeys = [...(user.apiKeys ?? []), entry];
  usersByUid.set(uid, user);
  persistUsers();
  return {
    id,
    name: entry.name,
    prefix,
    scopes: scoped,
    createdAt: now,
    key,
  };
}

export function listApiKeysForUser(uid: string): ApiKeyPublic[] {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  // MCP Settings list — exclude Chrome extension browsers (see listExtensionKeysForUser).
  return listApiKeysPublic(user).filter((k) => k.kind !== "extension");
}

/** Chrome extension scopes (v1 — no calendar write). */
export const EXTENSION_API_KEY_SCOPES: ApiKeyScope[] = [
  "todos:read",
  "todos:write",
  "notes:write",
  "notes:read",
  "projects:read",
];

const MAX_EXTENSION_KEYS_PER_USER = 3;

/**
 * Create a Chrome-extension API key (excluded from MCP key quota; max 3 browsers).
 */
export function createExtensionApiKeyForUser(
  uid: string,
  name: string,
): CreateApiKeyResult {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  const activeExt = (user.apiKeys ?? []).filter((k) => !k.revokedAt && k.kind === "extension");
  if (activeExt.length >= MAX_EXTENSION_KEYS_PER_USER) {
    throw new ValidationError(
      `Limite de navigateurs connectés atteinte (${MAX_EXTENSION_KEYS_PER_USER}). Déconnectez un navigateur dans Paramètres.`,
      "EXTENSION_KEY_LIMIT",
    );
  }
  const id = crypto.randomUUID();
  const secret = crypto.randomBytes(24).toString("base64url");
  const key = `wrk_live_${secret}`;
  const prefix = key.slice(0, 16);
  const now = new Date().toISOString();
  const scoped = [...EXTENSION_API_KEY_SCOPES];
  const entry: StoredApiKey = {
    id,
    name: name.trim().slice(0, 64) || "Chrome",
    prefix,
    keyHash: hashApiKey(key),
    scopes: scoped,
    createdAt: now,
    kind: "extension",
  };
  user.apiKeys = [...(user.apiKeys ?? []), entry];
  usersByUid.set(uid, user);
  persistUsers();
  return {
    id,
    name: entry.name,
    prefix,
    scopes: scoped,
    createdAt: now,
    kind: "extension",
    key,
  };
}

export function listExtensionKeysForUser(uid: string): ApiKeyPublic[] {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  return listApiKeysPublic(user).filter((k) => k.kind === "extension");
}

export function revokeApiKeyForUser(uid: string, keyId: string): void {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  const keys = user.apiKeys ?? [];
  const idx = keys.findIndex((k) => k.id === keyId && !k.revokedAt);
  if (idx === -1) throw new NotFoundError("Clé API introuvable");
  keys[idx] = { ...keys[idx], revokedAt: new Date().toISOString() };
  user.apiKeys = keys;
  usersByUid.set(uid, user);
  persistUsers();
}

export interface ApiKeyAuthSuccess {
  user: AuthUser;
  keyId: string;
  scopes: ApiKeyScope[];
}

/**
 * Resolve Authorization Bearer wrk_live_… to AuthUser + scopes.
 */
export function authenticateApiKey(authorizationHeader: string | undefined): ApiKeyAuthSuccess | null {
  if (!authorizationHeader) return null;
  const m = authorizationHeader.match(/^Bearer\s+(\S+)/i);
  if (!m) return null;
  const plaintext = m[1];
  if (!plaintext.startsWith("wrk_live_")) return null;
  const hash = hashApiKey(plaintext);
  for (const user of usersByUid.values()) {
    const keys = user.apiKeys ?? [];
    for (const k of keys) {
      if (k.revokedAt) continue;
      if (!timingSafeEqualStrings(k.keyHash, hash)) continue;
      const now = Date.now();
      const prev = k.lastUsedAt ? Date.parse(k.lastUsedAt) : 0;
      // Throttle persistence: at most once per 5 minutes per key.
      if (!Number.isFinite(prev) || now - prev > 5 * 60_000) {
        k.lastUsedAt = new Date(now).toISOString();
        usersByUid.set(user.uid, user);
        persistUsers();
      }
      return {
        user: toAuthUser(user),
        keyId: k.id,
        scopes: effectiveApiKeyScopes(Array.isArray(k.scopes) ? k.scopes : undefined),
      };
    }
  }
  return null;
}

export function apiKeyHasScope(scopes: ApiKeyScope[], needed: ApiKeyScope): boolean {
  return scopes.includes(needed);
}

const COOKIE_NAME = "auth_token";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours

export type LoginSuccess = AuthUser & { sessionToken: string };
export type TwoFactorMethod = "totp" | "email";

export type LoginNeedsTotp = {
  requiresTwoFactor: true;
  pendingToken: string;
  twoFactorMethods: TwoFactorMethod[];
};
export type LoginResult = LoginSuccess | LoginNeedsTotp;

function twoFactorMethodsForPendingUser(user: StoredUser): TwoFactorMethod[] {
  if (user.emailOtp2faEnabled && !user.totpSecretB64) {
    return ["email"];
  }
  if (user.totpEnabled && user.totpSecretB64) {
    const methods: TwoFactorMethod[] = ["totp"];
    if (user.totpEmailFallbackEnabled !== false && user.emailVerified) {
      methods.push("email");
    }
    return methods;
  }
  return ["totp"];
}

function needsSecondFactorAfterPrimaryAuth(user: StoredUser): boolean {
  return !!(
    (user.totpEnabled && user.totpSecretB64) || user.emailOtp2faEnabled
  );
}

function createPendingTokenForUser(user: StoredUser): string {
  if (user.emailOtp2faEnabled && !user.totpSecretB64) {
    return createPendingTwoFactorToken(user.uid, "email_only");
  }
  if (user.totpEnabled && user.totpSecretB64) {
    const allowEmail =
      user.totpEmailFallbackEnabled !== false && user.emailVerified;
    return createPendingTwoFactorToken(
      user.uid,
      allowEmail ? "totp_or_email" : "totp",
    );
  }
  return createPendingTwoFactorToken(user.uid, "totp");
}

function pruneOldestSessionsForUser(uid: string): void {
  const entries: Array<{ token: string; session: StoredSession }> = [];
  for (const [token, session] of sessionsByToken) {
    if (session.uid === uid) entries.push({ token, session });
  }
  if (entries.length < MAX_SESSIONS_PER_USER) return;
  entries.sort((a, b) => a.session.createdAt - b.session.createdAt);
  const excess = entries.length - MAX_SESSIONS_PER_USER + 1;
  for (let i = 0; i < excess; i++) {
    sessionsByToken.delete(entries[i].token);
  }
}

function issueSessionToken(uid: string, meta?: SessionCreateMeta): LoginSuccess {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  pruneOldestSessionsForUser(uid);
  const sessionToken = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  const userAgent = truncateUserAgent(meta?.userAgent);
  const deviceLabel = deviceLabelFromUserAgent(userAgent);
  sessionsByToken.set(sessionToken, {
    id: crypto.randomUUID(),
    uid,
    expiresAt,
    createdAt: now,
    userAgent,
    deviceLabel,
  });
  persistSessions();
  void flushNow();
  return { ...toAuthUser(user), sessionToken };
}

/** Trim + lowercase — same rules as {@link uidFromEmail} input. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function uidFromEmail(email: string): string {
  return crypto.createHash("sha256").update(normalizeEmail(email)).digest("hex");
}

const MAX_PASSWORD_BYTES = 1024;

function validatePasswordLength(password: string): void {
  if (password.length < 8) {
    throw new ValidationError("Mot de passe trop court (min 8 caractères)");
  }
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    throw new ValidationError("Mot de passe trop long");
  }
}

function pbkdf2Hash(password: string, saltB64: string): string {
  const salt = Buffer.from(saltB64, "base64");
  return crypto
    .pbkdf2Sync(password, salt, 310000, 32, "sha256")
    .toString("base64");
}

export interface RegisterInput {
  email: string;
  password: string;
  timezone?: string;
}

const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24h

function generateVerifyToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

/** Constant-time string equality via SHA-256 digests (mitigates timing leaks on secret tokens). */
function timingSafeEqualStrings(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a, "utf8").digest();
  const hb = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function register(input: RegisterInput): AuthUser & { verifyToken: string } {
  assertValidEmailFormat(input.email);
  const email = normalizeEmail(input.email);
  validatePasswordLength(input.password);

  const uid = uidFromEmail(email);
  const existing = usersByUid.get(uid);
  if (existing) {
    throw new AppError(409, "Compte déjà existant");
  }

  const saltB64 = crypto.randomBytes(16).toString("base64");
  const hashB64 = pbkdf2Hash(input.password, saltB64);
  const verifyToken = generateVerifyToken();

  const createdAt = new Date().toISOString();
  const tz = input.timezone && isValidTimezone(input.timezone) ? input.timezone : DEFAULT_WORKING_HOURS.timezone;
  const stored: StoredUser = {
    uid, email, firstName: "", lastName: "",
    passwordSaltB64: saltB64, passwordHashB64: hashB64,
    passwordUserChosen: true,
    effortMinutes: DEFAULT_EFFORT_MINUTES,
    workingHours: { ...DEFAULT_WORKING_HOURS, timezone: tz },
    emailVerified: false,
    emailVerifyToken: verifyToken,
    emailVerifyExpiresAt: Date.now() + VERIFY_TOKEN_TTL_MS,
    createdAt,
    billingPlan: "free",
  };
  usersByUid.set(uid, stored);
  persistUsers();

  return { ...toAuthUser(stored), verifyToken };
}

/**
 * Validates the email verification token and marks the user as verified.
 */
export function verifyEmail(token: string): AuthUser {
  if (!token) throw new ValidationError("Token requis");

  for (const user of usersByUid.values()) {
    const stored = user.emailVerifyToken;
    if (stored && timingSafeEqualStrings(stored, token)) {
      if (user.emailVerifyExpiresAt && Date.now() > user.emailVerifyExpiresAt) {
        throw new AppError(410, "Lien de vérification expiré. Demandez un nouveau lien.");
      }
      user.emailVerified = true;
      delete user.emailVerifyToken;
      delete user.emailVerifyExpiresAt;
      persistUsers();
      return toAuthUser(user);
    }
  }

  throw new AppError(400, "Token de vérification invalide");
}

/**
 * Generates a new verification token and returns it for re-sending.
 */
export function resendVerificationToken(email: string): { verifyToken: string } {
  assertValidEmailFormat(email);
  const uid = uidFromEmail(normalizeEmail(email));
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  if (user.emailVerified) throw new AppError(400, "Email déjà vérifié");

  const verifyToken = generateVerifyToken();
  user.emailVerifyToken = verifyToken;
  user.emailVerifyExpiresAt = Date.now() + VERIFY_TOKEN_TTL_MS;
  persistUsers();

  return { verifyToken };
}

const RESET_TOKEN_TTL_MS = 1 * 60 * 60 * 1000; // 1h

/**
 * Generates a password-reset token. Returns null silently if the email doesn't exist
 * (to avoid user enumeration).
 */
export function requestPasswordReset(email: string): { resetToken: string; email: string } | null {
  try {
    assertValidEmailFormat(email);
  } catch {
    return null;
  }
  const uid = uidFromEmail(normalizeEmail(email));
  const user = usersByUid.get(uid);
  if (!user) return null;

  const resetToken = crypto.randomBytes(32).toString("hex");
  user.resetToken = resetToken;
  user.resetTokenExpiresAt = Date.now() + RESET_TOKEN_TTL_MS;
  persistUsers();

  return { resetToken, email: user.email };
}

/**
 * Validates the reset token and sets a new password.
 */
export function resetPassword(token: string, newPassword: string): void {
  if (!token) throw new ValidationError("Token requis");
  validatePasswordLength(newPassword);

  for (const user of usersByUid.values()) {
    const stored = user.resetToken;
    if (stored && timingSafeEqualStrings(stored, token)) {
      if (user.resetTokenExpiresAt && Date.now() > user.resetTokenExpiresAt) {
        throw new AppError(410, "Lien de réinitialisation expiré. Demandez un nouveau lien.");
      }

      const saltB64 = crypto.randomBytes(16).toString("base64");
      user.passwordSaltB64 = saltB64;
      user.passwordHashB64 = pbkdf2Hash(newPassword, saltB64);
      user.passwordUserChosen = true;
      delete user.resetToken;
      delete user.resetTokenExpiresAt;

      for (const [tok, sess] of sessionsByToken) {
        if (sess.uid === user.uid) sessionsByToken.delete(tok);
      }
      persistSessions();
      persistUsers();
      return;
    }
  }

  throw new AppError(400, "Token de réinitialisation invalide");
}

export interface LoginInput {
  email: string;
  password: string;
  timezone?: string;
  userAgent?: string;
}

export function login(input: LoginInput): LoginResult {
  if (Buffer.byteLength(input.password, "utf8") > MAX_PASSWORD_BYTES) {
    throw new AppError(401, "Identifiants invalides", "AUTH_INVALID_CREDENTIALS");
  }

  try {
    assertValidEmailFormat(input.email);
  } catch {
    throw new AppError(401, "Identifiants invalides", "AUTH_INVALID_CREDENTIALS");
  }

  const email = normalizeEmail(input.email);
  const uid = uidFromEmail(email);
  const user = usersByUid.get(uid);
  if (!user) {
    throw new AppError(401, "Identifiants invalides", "AUTH_INVALID_CREDENTIALS");
  }

  const expectedHash = user.passwordHashB64;
  const actualHash = pbkdf2Hash(input.password, user.passwordSaltB64);
  if (
    expectedHash.length !== actualHash.length ||
    !crypto.timingSafeEqual(Buffer.from(expectedHash, "base64"), Buffer.from(actualHash, "base64"))
  ) {
    throw new AppError(401, "Identifiants invalides", "AUTH_INVALID_CREDENTIALS");
  }

  if (!user.emailVerified) {
    throw new AppError(403, "Confirmez votre adresse email avant de vous connecter.", "AUTH_EMAIL_NOT_VERIFIED");
  }

  // Auto-fix timezone from client when it's missing or defaulted to UTC
  if (input.timezone && isValidTimezone(input.timezone)) {
    const currentTz = user.workingHours?.timezone ?? "UTC";
    if (currentTz === "UTC" || !user.workingHours) {
      user.workingHours = { ...(user.workingHours ?? DEFAULT_WORKING_HOURS), timezone: input.timezone };
      persistUsers();
    }
  }

  if (needsSecondFactorAfterPrimaryAuth(user)) {
    const pendingToken = createPendingTokenForUser(user);
    return {
      requiresTwoFactor: true,
      pendingToken,
      twoFactorMethods: twoFactorMethodsForPendingUser(user),
    };
  }

  return issueSessionToken(uid, { userAgent: input.userAgent });
}

function extractSessionToken(cookies: string | undefined): string | null {
  if (!cookies) return null;
  const cookiePairs = cookies.split(";").map((v) => v.trim());
  let last: string | null = null;
  for (const p of cookiePairs) {
    if (p.startsWith(`${COOKIE_NAME}=`)) {
      last = p.slice(COOKIE_NAME.length + 1);
    }
  }
  return last;
}

/**
 * Reload users Map from `getStore()` after a cross-replica Firestore snapshot.
 * Skipped when the domain is dirty (see persistence dirty guard).
 */
export function reloadUsersFromStore(): void {
  const store = getStore();
  usersByUid.clear();
  if (store.users) {
    for (const [k, v] of Object.entries(store.users)) {
      usersByUid.set(k, v as StoredUser);
    }
  }
}

/**
 * Reload sessions Map from `getStore()` after a cross-replica Firestore snapshot.
 */
export function reloadSessionsFromStore(): void {
  const store = getStore();
  const now = Date.now();
  sessionsByToken.clear();
  if (store.sessions) {
    for (const [token, session] of Object.entries(store.sessions)) {
      const s = session as StoredSession;
      if (now <= s.expiresAt) {
        if (!s.id) s.id = crypto.randomUUID();
        sessionsByToken.set(token, s);
      }
    }
  }
}

export function getUserFromRequestCookies(cookies: string | undefined): AuthUser | null {
  const token = extractSessionToken(cookies);
  if (!token) return null;

  let session = sessionsByToken.get(token);
  // Cross-replica: session may exist in cachedStore (live invalidation) before Map reload.
  if (!session) {
    const fromStore = getStore().sessions?.[token] as StoredSession | undefined;
    if (fromStore && Date.now() <= fromStore.expiresAt) {
      sessionsByToken.set(token, fromStore);
      session = fromStore;
    }
  }
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessionsByToken.delete(token);
    persistSessions();
    return null;
  }

  let user = usersByUid.get(session.uid);
  if (!user) {
    const fromStore = getStore().users?.[session.uid] as StoredUser | undefined;
    if (fromStore) {
      usersByUid.set(session.uid, fromStore);
      user = fromStore;
    }
  }
  if (!user) return null;
  return toAuthUser(user);
}

export interface UpdateProfileInput {
  firstName?: string;
  lastName?: string;
  effortMinutes?: EffortMinutes;
  workingHours?: WorkingHours;
  skipNonWorkingDays?: boolean;
  notificationDeliveryMode?: NotificationDeliveryMode;
  notificationDeliveryWebhookUrl?: string | null;
  notificationTypesDisabledInApp?: string[];
  notificationTypesDisabledOutbound?: string[];
  notificationOutboundFrequency?: NotificationOutboundFrequency;
  notificationDigestHour?: number;
  archivedTaskRetentionDays?: number;
  automationNotifyAssigneeOverdue?: boolean;
  automationNotifyProjectOwnerOverdue?: boolean;
  taskListColumnOrder?: string[];
}

const HH_MM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function validateWorkingHours(wh: WorkingHours): void {
  if (!HH_MM_RE.test(wh.start)) throw new ValidationError("workingHours.start format invalide (HH:mm)");
  if (!HH_MM_RE.test(wh.end)) throw new ValidationError("workingHours.end format invalide (HH:mm)");
  if (wh.start >= wh.end) throw new ValidationError("workingHours.start doit être avant workingHours.end");
  if (typeof wh.timezone !== "string" || wh.timezone.length === 0) {
    throw new ValidationError("workingHours.timezone requis");
  }
  try {
    Intl.DateTimeFormat(undefined, { timeZone: wh.timezone });
  } catch {
    throw new ValidationError("workingHours.timezone invalide");
  }
  if (!Array.isArray(wh.daysOfWeek) || wh.daysOfWeek.length === 0) {
    throw new ValidationError("workingHours.daysOfWeek doit contenir au moins un jour");
  }
  for (const d of wh.daysOfWeek) {
    if (!Number.isInteger(d) || d < 0 || d > 6) {
      throw new ValidationError("workingHours.daysOfWeek valeurs entre 0 et 6");
    }
  }
}

function normalizeNotificationDeliveryModeInput(m: unknown): NotificationDeliveryMode {
  if (m === "none" || m === "email" || m === "slack" || m === "teams" || m === "google_chat") return m;
  throw new ValidationError("notificationDeliveryMode invalide");
}

export async function updateProfile(uid: string, input: UpdateProfileInput): Promise<AuthUser> {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");

  if (input.firstName !== undefined) user.firstName = input.firstName.trim().slice(0, 100);
  if (input.lastName !== undefined) user.lastName = input.lastName.trim().slice(0, 100);
  if (input.effortMinutes !== undefined) {
    const em = input.effortMinutes;
    if (typeof em.light !== "number" || typeof em.medium !== "number" || typeof em.heavy !== "number") {
      throw new ValidationError("effortMinutes: light, medium et heavy doivent être des nombres");
    }
    if (em.light < 1 || em.medium < 1 || em.heavy < 1) {
      throw new ValidationError("effortMinutes: les valeurs doivent être >= 1");
    }
    user.effortMinutes = em;
  }
  if (input.workingHours !== undefined) {
    validateWorkingHours(input.workingHours);
    user.workingHours = input.workingHours;
  }
  if (input.skipNonWorkingDays !== undefined) {
    user.skipNonWorkingDays = !!input.skipNonWorkingDays;
  }

  if (input.notificationDeliveryMode !== undefined || input.notificationDeliveryWebhookUrl !== undefined) {
    const ent = readEntitlementsForStoredUser(user);
    const mode =
      input.notificationDeliveryMode !== undefined
        ? normalizeNotificationDeliveryModeInput(input.notificationDeliveryMode)
        : readNotificationDeliveryMode(user);
    const urlFromInput = input.notificationDeliveryWebhookUrl;
    const url =
      urlFromInput !== undefined
        ? (typeof urlFromInput === "string" ? urlFromInput.trim() : "")
        : (user.notificationDeliveryWebhookUrl?.trim() ?? "");

    if (!ent.integrations) {
      if (mode !== "none") {
        throw new ForbiddenError(
          "Les intégrations et la livraison externe des notifications nécessitent le palier Small teams ou le statut early bird (attribué par un administrateur).",
        );
      }
      if (url) {
        throw new ForbiddenError(
          "Les intégrations et la livraison externe des notifications nécessitent le palier Small teams ou le statut early bird (attribué par un administrateur).",
        );
      }
    }

    if (mode === "slack" || mode === "teams" || mode === "google_chat") {
      if (url) {
        await validateWebhookUrl(url);
        user.notificationDeliveryMode = mode;
        user.notificationDeliveryWebhookUrl = url;
      } else if (hasOAuthChatConnection(uid, mode)) {
        user.notificationDeliveryMode = mode;
        user.notificationDeliveryWebhookUrl = undefined;
      } else {
        throw new ValidationError("URL du webhook requise pour Slack, Microsoft Teams ou Google Chat");
      }
    } else {
      user.notificationDeliveryMode = mode;
      user.notificationDeliveryWebhookUrl = undefined;
    }
  }

  if (input.notificationTypesDisabledInApp !== undefined) {
    user.notificationTypesDisabledInApp = input.notificationTypesDisabledInApp.filter((t) => typeof t === "string").slice(0, 50);
  }
  if (input.notificationTypesDisabledOutbound !== undefined) {
    user.notificationTypesDisabledOutbound = input.notificationTypesDisabledOutbound.filter((t) => typeof t === "string").slice(0, 50);
  }
  if (input.notificationOutboundFrequency !== undefined) {
    const f = input.notificationOutboundFrequency;
    if (f !== "immediate" && f !== "hourly_digest" && f !== "daily_digest") {
      throw new ValidationError("notificationOutboundFrequency invalide");
    }
    user.notificationOutboundFrequency = f;
  }
  if (input.notificationDigestHour !== undefined) {
    const h = Math.floor(Number(input.notificationDigestHour));
    if (isNaN(h) || h < 0 || h > 23) throw new ValidationError("notificationDigestHour doit être entre 0 et 23");
    user.notificationDigestHour = h;
  }
  if (input.archivedTaskRetentionDays !== undefined) {
    const d = Math.floor(Number(input.archivedTaskRetentionDays));
    if (isNaN(d) || (d !== 0 && (d < 1 || d > 365))) {
      throw new ValidationError("archivedTaskRetentionDays doit être 0 (désactivé) ou entre 1 et 365");
    }
    user.archivedTaskRetentionDays = d;
  }
  if (input.automationNotifyAssigneeOverdue !== undefined) {
    user.automationNotifyAssigneeOverdue = !!input.automationNotifyAssigneeOverdue;
  }
  if (input.automationNotifyProjectOwnerOverdue !== undefined) {
    user.automationNotifyProjectOwnerOverdue = !!input.automationNotifyProjectOwnerOverdue;
  }
  if (input.taskListColumnOrder !== undefined) {
    if (!Array.isArray(input.taskListColumnOrder)) {
      throw new ValidationError("taskListColumnOrder invalide");
    }
    user.taskListColumnOrder = sanitizeTaskListColumnOrder(input.taskListColumnOrder);
  }

  usersByUid.set(uid, user);
  persistUsers();

  return toAuthUser(user);
}

/**
 * Preferences for mirroring in-app notifications (email / Slack / Teams / Google Chat).
 */
export function getNotificationDeliveryPrefs(uid: string): {
  mode: NotificationDeliveryMode;
  webhookUrl: string | null;
  email: string;
} | null {
  const user = usersByUid.get(uid);
  if (!user) return null;
  const delivery = effectiveNotificationDelivery(user);
  return {
    mode: delivery.mode,
    webhookUrl: delivery.webhookUrl,
    email: user.email,
  };
}

/**
 * Per-type filter preferences for in-app and outbound notifications, plus outbound frequency.
 */
export function getNotificationFilterPrefs(uid: string): {
  disabledInApp: string[];
  disabledOutbound: string[];
  frequency: NotificationOutboundFrequency;
  digestHour: number;
  timezone: string;
} | null {
  const user = usersByUid.get(uid);
  if (!user) return null;
  return {
    disabledInApp: Array.isArray(user.notificationTypesDisabledInApp) ? user.notificationTypesDisabledInApp : [],
    disabledOutbound: Array.isArray(user.notificationTypesDisabledOutbound) ? user.notificationTypesDisabledOutbound : [],
    frequency: readNotificationOutboundFrequency(user),
    digestHour: typeof user.notificationDigestHour === "number" ? Math.max(0, Math.min(23, Math.floor(user.notificationDigestHour))) : 8,
    timezone: user.workingHours?.timezone ?? "Europe/Paris",
  };
}

/**
 * Look up a user by email. Returns the public AuthUser or null.
 */
export function findUserByEmail(email: string): AuthUser | null {
  const uid = uidFromEmail(email);
  const user = usersByUid.get(uid);
  if (!user) return null;
  return toAuthUser(user);
}

/**
 * Look up a user by uid. Returns the public AuthUser or null.
 */
export function findUserByUid(uid: string): AuthUser | null {
  const user = usersByUid.get(uid);
  if (!user) return null;
  return toAuthUser(user);
}

export function getBillingPlanForUid(uid: string): BillingPlan {
  const user = usersByUid.get(uid);
  return user ? readBillingPlan(user) : "free";
}

/** When true, enforce Free-tier volume limits (tasks/projects/notes, …) — see docs/plan-quotas.md */
export function shouldApplyFreeTierVolumeQuotas(uid: string): boolean {
  const u = usersByUid.get(uid);
  if (!u) return false;
  if (u.earlyBird) return false;
  return readBillingPlan(u) === "free";
}

export function getEntitlementsForUid(uid: string): Entitlements {
  const user = usersByUid.get(uid);
  if (!user) return getEntitlements("free");
  return resolveEntitlements(readBillingPlan(user), !!user.earlyBird);
}

/** Used by Stripe webhooks — no-op if user missing. */
export function setBillingPlanForUid(uid: string, plan: BillingPlan): void {
  const user = usersByUid.get(uid);
  if (!user) {
    console.warn("[auth] setBillingPlanForUid: utilisateur introuvable %s", uid);
    return;
  }
  user.billingPlan = plan;
  usersByUid.set(uid, user);
  persistUsers();
}

/** Admin API uniquement — active ou désactive le statut early bird sur l’utilisateur. */
export function setEarlyBirdForUid(uid: string, value: boolean): void {
  const user = usersByUid.get(uid);
  if (!user) {
    console.warn("[auth] setEarlyBirdForUid: utilisateur introuvable %s", uid);
    return;
  }
  user.earlyBird = value;
  usersByUid.set(uid, user);
  persistUsers();
}

/** Self-service depuis le tutoriel onboarding — idempotent si déjà early bird. */
export function enrollEarlyBirdForUid(uid: string): { alreadyEnrolled: boolean } {
  const user = usersByUid.get(uid);
  if (!user) {
    console.warn("[auth] enrollEarlyBirdForUid: utilisateur introuvable %s", uid);
    return { alreadyEnrolled: false };
  }
  if (user.earlyBird) {
    return { alreadyEnrolled: true };
  }
  user.earlyBird = true;
  usersByUid.set(uid, user);
  persistUsers();
  console.log("[auth] early bird activé (self-service) pour %s", uid);
  return { alreadyEnrolled: false };
}

export function getStripeCustomerIdForUid(uid: string): string | undefined {
  const id = usersByUid.get(uid)?.stripeCustomerId?.trim();
  return id && id.length > 0 ? id : undefined;
}

/**
 * Merge Stripe billing fields on the user (webhook / admin). Pass `null` to clear optional subscription fields.
 */
export function patchStripeBillingForUid(
  uid: string,
  patch: {
    stripeCustomerId?: string;
    stripeSubscriptionId?: string | null;
    stripeSubscriptionStatus?: string | null;
    billingCurrentPeriodEnd?: string | null;
  },
): void {
  const user = usersByUid.get(uid);
  if (!user) {
    console.warn("[auth] patchStripeBillingForUid: utilisateur introuvable %s", uid);
    return;
  }
  if (patch.stripeCustomerId !== undefined) {
    const v = patch.stripeCustomerId.trim();
    user.stripeCustomerId = v.length > 0 ? v : undefined;
  }
  if (patch.stripeSubscriptionId !== undefined) {
    const v = patch.stripeSubscriptionId?.trim();
    user.stripeSubscriptionId = v && v.length > 0 ? v : undefined;
  }
  if (patch.stripeSubscriptionStatus !== undefined) {
    const v = patch.stripeSubscriptionStatus?.trim();
    user.stripeSubscriptionStatus = v && v.length > 0 ? v : undefined;
  }
  if (patch.billingCurrentPeriodEnd !== undefined) {
    const v = patch.billingCurrentPeriodEnd?.trim();
    user.billingCurrentPeriodEnd = v && v.length > 0 ? v : undefined;
  }
  usersByUid.set(uid, user);
  persistUsers();
}

/**
 * Logs in (or registers) a user via Google SSO.
 * The email is auto-verified since Google has already validated it.
 */
export function loginWithGoogle(
  profile: { email: string; firstName: string; lastName: string; timezone?: string },
  meta?: SessionCreateMeta,
  provider: "google" | "microsoft" = "google",
): LoginResult {
  const email = normalizeEmail(profile.email);
  const uid = uidFromEmail(email);
  let user = usersByUid.get(uid);

  const tz = profile.timezone && isValidTimezone(profile.timezone) ? profile.timezone : DEFAULT_WORKING_HOURS.timezone;

  if (!user) {
    const saltB64 = crypto.randomBytes(16).toString("base64");
    const randomPass = crypto.randomBytes(32).toString("hex");
    const hashB64 = pbkdf2Hash(randomPass, saltB64);

    user = {
      uid, email,
      firstName: profile.firstName,
      lastName: profile.lastName,
      passwordSaltB64: saltB64,
      passwordHashB64: hashB64,
      passwordUserChosen: false,
      ssoProviders: [provider],
      effortMinutes: DEFAULT_EFFORT_MINUTES,
      workingHours: { ...DEFAULT_WORKING_HOURS, timezone: tz },
      emailVerified: true,
      createdAt: new Date().toISOString(),
      billingPlan: "free",
    };
    usersByUid.set(uid, user);
    persistUsers();
    console.log("[auth] Google SSO — new user created: %s (tz: %s)", email, tz);
  } else {
    let changed = false;
    if (!user.emailVerified) { user.emailVerified = true; changed = true; }
    if (!user.firstName && profile.firstName) {
      user.firstName = profile.firstName;
      user.lastName = profile.lastName;
      changed = true;
    }
    const currentTz = user.workingHours?.timezone ?? "UTC";
    if (currentTz === "UTC" && tz !== "UTC") {
      user.workingHours = { ...(user.workingHours ?? DEFAULT_WORKING_HOURS), timezone: tz };
      changed = true;
    }
    const providers = new Set(user.ssoProviders ?? []);
    if (!providers.has(provider)) {
      providers.add(provider);
      user.ssoProviders = [...providers];
      changed = true;
    }
    if (changed) persistUsers();
  }

  if (needsSecondFactorAfterPrimaryAuth(user)) {
    const pendingToken = createPendingTokenForUser(user);
    return {
      requiresTwoFactor: true,
      pendingToken,
      twoFactorMethods: twoFactorMethodsForPendingUser(user),
    };
  }

  return issueSessionToken(uid, meta);
}

/** Same as Google SSO — Microsoft / Entra ID has already validated email. */
export function loginWithMicrosoft(
  profile: { email: string; firstName: string; lastName: string; timezone?: string },
  meta?: SessionCreateMeta,
): LoginResult {
  return loginWithGoogle(profile, meta, "microsoft");
}

/** After password or Google pre-auth, validate TOTP and/or email OTP and open session */
export function verifyTwoFactorLogin(
  pendingToken: string,
  code: string,
  meta?: SessionCreateMeta,
): LoginSuccess {
  const row = getPendingRow(pendingToken);
  if (!row) {
    throw new AppError(401, "Session 2FA expirée ou invalide. Reconnectez-vous.");
  }
  const user = usersByUid.get(row.uid);
  if (!user) {
    throw new AppError(401, "Session 2FA expirée ou invalide. Reconnectez-vous.");
  }
  const mode = row.mode ?? "totp";
  let ok = false;
  if (mode === "email_only") {
    ok = verifyEmailOtpOnRow(row, code);
  } else if (mode === "totp") {
    ok = !!(user.totpSecretB64 && verifyTotpCode(user.totpSecretB64, code));
  } else if (mode === "totp_or_email") {
    ok =
      !!(user.totpSecretB64 && verifyTotpCode(user.totpSecretB64, code))
      || verifyEmailOtpOnRow(row, code);
  }
  if (!ok) {
    throw new AppError(401, "Code d'authentification invalide");
  }
  deletePendingToken(pendingToken);
  return issueSessionToken(row.uid, meta);
}

export function beginTotpSetup(uid: string): { otpauthUrl: string; secret: string } {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  if (user.emailOtp2faEnabled) {
    throw new AppError(400, "Désactivez d'abord la 2FA par email dans les paramètres");
  }
  if (user.totpEnabled && user.totpSecretB64) {
    throw new AppError(400, "La double authentification est déjà activée");
  }
  const secret = generateTotpSecret();
  user.totpPendingSecretB64 = secret;
  usersByUid.set(uid, user);
  persistUsers();
  return {
    otpauthUrl: buildKeyUri(user.email, secret),
    secret,
  };
}

export function completeTotpSetup(uid: string, code: string): AuthUser {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  const pending = user.totpPendingSecretB64;
  if (!pending) {
    throw new AppError(400, "Aucune configuration 2FA en cours. Lancez d'abord l'appairage.");
  }
  if (!verifyTotpCode(pending, code)) {
    throw new AppError(400, "Code incorrect");
  }
  user.totpSecretB64 = pending;
  user.totpEnabled = true;
  user.emailOtp2faEnabled = false;
  delete user.totpPendingSecretB64;
  usersByUid.set(uid, user);
  persistUsers();
  return toAuthUser(user);
}

/** True when disabling 2FA must also verify the account password (not SSO placeholder). */
export function twoFactorDisableRequiresPassword(uid: string): boolean {
  const user = usersByUid.get(uid);
  return user?.passwordUserChosen === true;
}

export function disableTotp(uid: string, password: string | undefined, code: string): void {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  if (!user.totpEnabled || !user.totpSecretB64) {
    throw new AppError(400, "La double authentification n'est pas activée");
  }
  const mustVerifyPassword = user.passwordUserChosen === true;
  if (mustVerifyPassword) {
    if (!user.passwordSaltB64 || !user.passwordHashB64) {
      throw new AppError(400, "Mot de passe non configuré");
    }
    if (password === undefined || password === "") {
      throw new ValidationError("Mot de passe requis");
    }
    const actualHash = pbkdf2Hash(password, user.passwordSaltB64);
    const expectedHash = user.passwordHashB64;
    if (
      expectedHash.length !== actualHash.length ||
      !crypto.timingSafeEqual(Buffer.from(expectedHash, "base64"), Buffer.from(actualHash, "base64"))
    ) {
      throw new AppError(401, "Mot de passe incorrect");
    }
  }
  if (!verifyTotpCode(user.totpSecretB64, code)) {
    throw new AppError(401, "Code d'authentification invalide");
  }
  delete user.totpEnabled;
  delete user.totpSecretB64;
  delete user.totpPendingSecretB64;
  usersByUid.set(uid, user);
  for (const [tok, sess] of sessionsByToken) {
    if (sess.uid === uid) sessionsByToken.delete(tok);
  }
  persistSessions();
  persistUsers();
}

export function cancelTotpSetup(uid: string): void {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  if (user.totpPendingSecretB64 && !user.totpEnabled) {
    delete user.totpPendingSecretB64;
    usersByUid.set(uid, user);
    persistUsers();
  }
}

const EMAIL_OTP_ENROLL_TTL_MS = 10 * 60 * 1000;

function verifyEmailOtpHash(
  storedHash: string | undefined,
  expiresAt: number | undefined,
  code: string,
): boolean {
  if (!storedHash || !expiresAt || Date.now() > expiresAt) return false;
  const digits = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(digits)) return false;
  const h = crypto.createHash("sha256").update(digits).digest("hex");
  if (h.length !== storedHash.length) return false;
  return crypto.timingSafeEqual(Buffer.from(h, "hex"), Buffer.from(storedHash, "hex"));
}

export async function requestEmail2faEnrollment(uid: string, locale: "fr" | "en"): Promise<void> {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  if (!user.emailVerified) {
    throw new AppError(400, "Vérifiez votre adresse email avant d'activer la 2FA par email");
  }
  if (user.totpEnabled && user.totpSecretB64) {
    throw new AppError(400, "Désactivez d'abord l'authentificateur dans les paramètres");
  }
  if (user.emailOtp2faEnabled) {
    throw new AppError(400, "La 2FA par email est déjà activée");
  }
  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  user.email2faEnrollHash = crypto.createHash("sha256").update(code).digest("hex");
  user.email2faEnrollExpiresAt = Date.now() + EMAIL_OTP_ENROLL_TTL_MS;
  usersByUid.set(uid, user);
  persistUsers();
  await sendEmailOtpEmail(user.email, code, "enrollment", locale);
}

export function confirmEmail2faEnrollment(uid: string, code: string): AuthUser {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  if (!verifyEmailOtpHash(user.email2faEnrollHash, user.email2faEnrollExpiresAt, code)) {
    throw new AppError(400, "Code incorrect ou expiré");
  }
  delete user.email2faEnrollHash;
  delete user.email2faEnrollExpiresAt;
  user.emailOtp2faEnabled = true;
  delete user.totpEnabled;
  delete user.totpSecretB64;
  delete user.totpPendingSecretB64;
  usersByUid.set(uid, user);
  persistUsers();
  return toAuthUser(user);
}

export function setTotpEmailFallback(uid: string, enabled: boolean): AuthUser {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  if (!(user.totpEnabled && user.totpSecretB64)) {
    throw new AppError(400, "L'authentificateur n'est pas activé");
  }
  user.totpEmailFallbackEnabled = enabled;
  usersByUid.set(uid, user);
  persistUsers();
  return toAuthUser(user);
}

export async function requestDisableEmail2faOtp(uid: string, locale: "fr" | "en"): Promise<void> {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  if (!user.emailOtp2faEnabled) {
    throw new AppError(400, "La 2FA par email n'est pas activée");
  }
  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  user.email2faDisableHash = crypto.createHash("sha256").update(code).digest("hex");
  user.email2faDisableExpiresAt = Date.now() + EMAIL_OTP_ENROLL_TTL_MS;
  usersByUid.set(uid, user);
  persistUsers();
  await sendEmailOtpEmail(user.email, code, "disable", locale);
}

export function disableEmailOtp2fa(uid: string, password: string | undefined, code: string): void {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  if (!user.emailOtp2faEnabled) {
    throw new AppError(400, "La 2FA par email n'est pas activée");
  }
  const mustVerifyPassword = user.passwordUserChosen === true;
  if (mustVerifyPassword) {
    if (!user.passwordSaltB64 || !user.passwordHashB64) {
      throw new AppError(400, "Mot de passe non configuré");
    }
    if (password === undefined || password === "") {
      throw new ValidationError("Mot de passe requis");
    }
    const actualHash = pbkdf2Hash(password, user.passwordSaltB64);
    const expectedHash = user.passwordHashB64;
    if (
      expectedHash.length !== actualHash.length ||
      !crypto.timingSafeEqual(Buffer.from(expectedHash, "base64"), Buffer.from(actualHash, "base64"))
    ) {
      throw new AppError(401, "Mot de passe incorrect");
    }
  }
  if (!verifyEmailOtpHash(user.email2faDisableHash, user.email2faDisableExpiresAt, code)) {
    throw new AppError(401, "Code incorrect ou expiré");
  }
  delete user.emailOtp2faEnabled;
  delete user.email2faDisableHash;
  delete user.email2faDisableExpiresAt;
  usersByUid.set(uid, user);
  for (const [tok, sess] of sessionsByToken) {
    if (sess.uid === uid) sessionsByToken.delete(tok);
  }
  persistSessions();
  persistUsers();
}

export function changePassword(uid: string, currentPassword: string, newPassword: string, currentSessionToken?: string): void {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");

  if (!user.passwordSaltB64 || !user.passwordHashB64) {
    throw new AppError(400, "Compte créé via Google SSO — utilisez la réinitialisation par email pour définir un mot de passe");
  }

  const currentHash = pbkdf2Hash(currentPassword, user.passwordSaltB64);
  const a = Buffer.from(currentHash, "base64");
  const b = Buffer.from(user.passwordHashB64, "base64");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new AppError(401, "Mot de passe actuel incorrect");
  }

  validatePasswordLength(newPassword);

  const saltB64 = crypto.randomBytes(16).toString("base64");
  user.passwordSaltB64 = saltB64;
  user.passwordHashB64 = pbkdf2Hash(newPassword, saltB64);
  user.passwordUserChosen = true;

  for (const [tok, sess] of sessionsByToken) {
    if (sess.uid === uid && tok !== currentSessionToken) sessionsByToken.delete(tok);
  }
  persistSessions();
  persistUsers();
}

export function logout(cookies: string | undefined): void {
  const token = extractSessionToken(cookies);
  if (token) {
    sessionsByToken.delete(token);
    persistSessions();
    void flushNow();
  }
}

/** Cookie session token for the current request (used by session revocation APIs). */
export function getSessionTokenFromCookies(cookies: string | undefined): string | null {
  return extractSessionToken(cookies);
}

/**
 * Lists active sessions for a user. `currentToken` marks the caller's session.
 */
export function listSessionsForUser(uid: string, currentToken?: string | null): UserSessionInfo[] {
  const now = Date.now();
  const out: UserSessionInfo[] = [];
  for (const [token, session] of sessionsByToken) {
    if (session.uid !== uid || now > session.expiresAt) continue;
    out.push({
      id: session.id,
      deviceLabel: session.deviceLabel ?? deviceLabelFromUserAgent(session.userAgent),
      userAgent: session.userAgent,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
      current: !!currentToken && token === currentToken,
    });
  }
  out.sort((a, b) => b.createdAt - a.createdAt);
  return out;
}

function findSessionTokenById(uid: string, sessionId: string): string | null {
  for (const [token, session] of sessionsByToken) {
    if (session.uid === uid && session.id === sessionId) return token;
  }
  return null;
}

/** Revokes one session by public id. Cannot revoke the current session. */
export function revokeSession(uid: string, sessionId: string, currentToken?: string | null): void {
  const token = findSessionTokenById(uid, sessionId);
  if (!token) throw new NotFoundError("Session introuvable");
  if (currentToken && token === currentToken) {
    throw new AppError(400, "Impossible de révoquer la session en cours", "SESSION_REVOKE_CURRENT");
  }
  sessionsByToken.delete(token);
  persistSessions();
  void flushNow();
}

/** Revokes all sessions for the user except the current one. */
export function revokeOtherSessions(uid: string, currentToken: string | null | undefined): number {
  if (!currentToken) {
    throw new AppError(400, "Session courante requise", "SESSION_CURRENT_REQUIRED");
  }
  let removed = 0;
  for (const [token, session] of sessionsByToken) {
    if (session.uid === uid && token !== currentToken) {
      sessionsByToken.delete(token);
      removed++;
    }
  }
  if (removed > 0) {
    persistSessions();
    void flushNow();
  }
  return removed;
}

// ── Google Accounts (multi-account) ──

export function getGoogleAccounts(uid: string): GoogleAccount[] {
  const user = usersByUid.get(uid);
  if (!user) return [];
  return resolveGoogleAccounts(user);
}

const MAX_GOOGLE_ACCOUNTS = 5;

export function addGoogleAccount(uid: string, email: string, tokens: GoogleCalendarTokens): GoogleAccount {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  migrateGoogleAccounts(user);
  const accounts = user.googleAccounts ?? [];
  const existing = accounts.find((a) => a.email === email);
  if (existing) {
    if (tokens.refreshToken) {
      existing.tokens = tokens;
    } else {
      existing.tokens.accessToken = tokens.accessToken;
      existing.tokens.expiresAt = tokens.expiresAt;
    }
    persistUsers();
    return existing;
  }
  if (accounts.length >= MAX_GOOGLE_ACCOUNTS) {
    throw new ValidationError(`Maximum ${MAX_GOOGLE_ACCOUNTS} comptes Google autorisés`);
  }
  const account: GoogleAccount = {
    id: crypto.randomUUID(),
    email,
    tokens,
    calendars: [],
    connectedAt: Date.now(),
  };
  accounts.push(account);
  user.googleAccounts = accounts;
  persistUsers();
  return account;
}

export function getGoogleAccountTokens(uid: string, accountId: string): GoogleCalendarTokens | null {
  const accounts = getGoogleAccounts(uid);
  return accounts.find((a) => a.id === accountId)?.tokens ?? null;
}

export function updateGoogleAccountTokens(uid: string, accountId: string, tokens: GoogleCalendarTokens): void {
  const user = usersByUid.get(uid);
  if (!user) return;
  const accounts = resolveGoogleAccounts(user);
  const account = accounts.find((a) => a.id === accountId);
  if (account) {
    account.tokens = tokens;
    persistUsers();
  }
}

export function removeGoogleAccount(uid: string, accountId: string): void {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  migrateGoogleAccounts(user);
  const accounts = user.googleAccounts ?? [];
  const exists = accounts.some((a) => a.id === accountId);
  if (!exists) throw new NotFoundError("Compte Google introuvable");
  const priorityBefore = getGlobalPriorityAccount(uid);
  const wasPriority =
    priorityBefore?.provider === "google" && priorityBefore.accountId === accountId;
  user.googleAccounts = accounts.filter((a) => a.id !== accountId);
  normalizeGlobalBookingDefault(user.googleAccounts ?? []);
  persistUsers();
  if (wasPriority) promoteEarliestConnectedCalendarAccount(uid);
}

export function removeAllGoogleAccounts(uid: string): void {
  const user = usersByUid.get(uid);
  if (!user) return;
  delete user.googleCalendarTokens;
  delete user.googleCalendars;
  delete user.googleAccounts;
  persistUsers();
}

export function setGoogleAccountCalendars(uid: string, accountId: string, calendars: GoogleCalendarEntry[]): void {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  const accounts = resolveGoogleAccounts(user);
  const account = accounts.find((a) => a.id === accountId);
  if (!account) throw new NotFoundError("Compte Google introuvable");

  // Multi-calendar model: any account may enable / bookable / default calendars.
  // Setting defaultForBooking on one calendar clears it on all other Google + Microsoft calendars.
  let chosenDefault: string | null = null;
  for (const cal of calendars) {
    if (cal.defaultForBooking && cal.canWriteBooking !== false) {
      chosenDefault = cal.calendarId;
      break;
    }
  }
  account.calendars = calendars.map((cal) => {
    const normalized = normalizeCalendarEntryFields(cal);
    const defaultForBooking = chosenDefault
      ? cal.calendarId === chosenDefault && normalized.canWriteBooking !== false && !!normalized.enabled
      : false;
    return {
      ...normalized,
      defaultForBooking,
      bookable: defaultForBooking ? true : normalized.bookable,
    };
  });

  if (chosenDefault) {
    normalizeGlobalBookingDefault(accounts, { accountId, calendarId: chosenDefault });
    user.preferredBookingProvider = "google";
    clearMicrosoftBookingDefaultFlags(user);
  } else {
    // Do not invent a new global default when the user did not pick one — preserves FCFS
    // across providers (e.g. Google already default, Microsoft calendars just toggled).
    const global = getGlobalPriorityAccount(uid);
    account.calendars = account.calendars.map((cal) => ({
      ...normalizeCalendarEntryFields(cal),
      defaultForBooking:
        global?.provider === "google" &&
        global.accountId === accountId &&
        !!cal.defaultForBooking &&
        cal.canWriteBooking !== false &&
        !!cal.enabled,
    }));
  }
  persistUsers();
}

function clearMicrosoftBookingDefaultFlags(user: StoredUser): void {
  const ms = resolveMicrosoftAccounts(user);
  for (const a of ms) {
    a.calendars = a.calendars.map((c) => ({ ...c, defaultForBooking: false }));
  }
}

function clearGoogleBookingDefaultFlags(user: StoredUser): void {
  migrateGoogleAccounts(user);
  const gs = resolveGoogleAccounts(user);
  for (const a of gs) {
    a.calendars = a.calendars.map((c) => ({ ...c, defaultForBooking: false }));
  }
}

// ── Microsoft / Outlook (Graph) accounts ──

const MAX_MICROSOFT_ACCOUNTS = 5;

export function getMicrosoftAccounts(uid: string): MicrosoftAccount[] {
  const user = usersByUid.get(uid);
  if (!user) return [];
  return resolveMicrosoftAccounts(user);
}

export function addMicrosoftAccount(uid: string, email: string, tokens: GoogleCalendarTokens): MicrosoftAccount {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  const accounts = user.microsoftAccounts ?? [];
  const existing = accounts.find((a) => a.email.toLowerCase() === email.toLowerCase());
  if (existing) {
    if (tokens.refreshToken) {
      existing.tokens = tokens;
    } else {
      existing.tokens.accessToken = tokens.accessToken;
      existing.tokens.expiresAt = tokens.expiresAt;
    }
    persistUsers();
    return existing;
  }
  if (accounts.length >= MAX_MICROSOFT_ACCOUNTS) {
    throw new ValidationError(`Maximum ${MAX_MICROSOFT_ACCOUNTS} comptes Microsoft autorisés`);
  }
  const account: MicrosoftAccount = {
    id: crypto.randomUUID(),
    email,
    tokens,
    calendars: [],
    connectedAt: Date.now(),
  };
  accounts.push(account);
  user.microsoftAccounts = accounts;
  persistUsers();
  return account;
}

export function getMicrosoftAccountTokens(uid: string, accountId: string): GoogleCalendarTokens | null {
  const accounts = getMicrosoftAccounts(uid);
  return accounts.find((a) => a.id === accountId)?.tokens ?? null;
}

export function updateMicrosoftAccountTokens(uid: string, accountId: string, tokens: GoogleCalendarTokens): void {
  const user = usersByUid.get(uid);
  if (!user) return;
  const accounts = resolveMicrosoftAccounts(user);
  const account = accounts.find((a) => a.id === accountId);
  if (account) {
    account.tokens = tokens;
    persistUsers();
  }
}

export function removeMicrosoftAccount(uid: string, accountId: string): void {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  const accounts = user.microsoftAccounts ?? [];
  const exists = accounts.some((a) => a.id === accountId);
  if (!exists) throw new NotFoundError("Compte Microsoft introuvable");
  const priorityBefore = getGlobalPriorityAccount(uid);
  const wasPriority =
    priorityBefore?.provider === "microsoft" && priorityBefore.accountId === accountId;
  user.microsoftAccounts = accounts.filter((a) => a.id !== accountId);
  persistUsers();
  if (wasPriority) promoteEarliestConnectedCalendarAccount(uid);
}

export function removeAllMicrosoftAccounts(uid: string): void {
  const user = usersByUid.get(uid);
  if (!user) return;
  delete user.microsoftAccounts;
  persistUsers();
}

export function setMicrosoftAccountCalendars(uid: string, accountId: string, calendars: GoogleCalendarEntry[]): void {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  const accounts = resolveMicrosoftAccounts(user);
  const account = accounts.find((a) => a.id === accountId);
  if (!account) throw new NotFoundError("Compte Microsoft introuvable");

  // Multi-calendar model: any Microsoft account may enable / bookable / default calendars.
  let chosenDefault: string | null = null;
  for (const cal of calendars) {
    if (cal.defaultForBooking && cal.canWriteBooking !== false) {
      chosenDefault = cal.calendarId;
      break;
    }
  }
  account.calendars = calendars.map((cal) => {
    const normalized = normalizeCalendarEntryFields(cal);
    const defaultForBooking = chosenDefault
      ? cal.calendarId === chosenDefault && normalized.canWriteBooking !== false && !!normalized.enabled
      : false;
    return {
      ...normalized,
      defaultForBooking,
      bookable: defaultForBooking ? true : normalized.bookable,
    };
  });

  if (chosenDefault) {
    normalizeMicrosoftBookingDefault(accounts, { accountId, calendarId: chosenDefault });
    user.preferredBookingProvider = "microsoft";
    clearGoogleBookingDefaultFlags(user);
  } else {
    const global = getGlobalPriorityAccount(uid);
    account.calendars = account.calendars.map((cal) => ({
      ...normalizeCalendarEntryFields(cal),
      defaultForBooking:
        global?.provider === "microsoft" &&
        global.accountId === accountId &&
        !!cal.defaultForBooking &&
        cal.canWriteBooking !== false &&
        !!cal.enabled,
    }));
  }
  persistUsers();
}

/** Promote the earliest-connected account that has a writable calendar (after priority disconnect). */
export function promoteEarliestConnectedCalendarAccount(uid: string): void {
  if (hasGlobalCalendarPriority(uid)) return;

  type Candidate = { provider: CalendarProvider; accountId: string; connectedAt: number };
  const candidates: Candidate[] = [];
  getGoogleAccounts(uid).forEach((a, i) => {
    candidates.push({
      provider: "google",
      accountId: a.id,
      connectedAt: resolveAccountConnectedAt(a, "google", i),
    });
  });
  getMicrosoftAccounts(uid).forEach((a, i) => {
    candidates.push({
      provider: "microsoft",
      accountId: a.id,
      connectedAt: resolveAccountConnectedAt(a, "microsoft", i),
    });
  });
  candidates.sort((a, b) => a.connectedAt - b.connectedAt);

  for (const c of candidates) {
    try {
      setPriorityCalendarAccount(uid, c.provider, c.accountId);
      return;
    } catch {
      // try next account (e.g. no writable calendar on this one)
    }
  }
}

function pickWritableCalendar(calendars: GoogleCalendarEntry[]): GoogleCalendarEntry | null {
  return (
    calendars.find((c) => c.defaultForBooking && c.canWriteBooking !== false)
    ?? calendars.find((c) => c.canWriteBooking !== false)
    ?? calendars[0]
    ?? null
  );
}

/**
 * Promote a calendar account to priority: reorder array, set global default booking calendar,
 * clear the other provider's defaults.
 */
export function setPriorityCalendarAccount(
  uid: string,
  provider: "google" | "microsoft",
  accountId: string,
): void {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");

  if (provider === "google") {
    migrateGoogleAccounts(user);
    const accounts = resolveGoogleAccounts(user);
    const idx = accounts.findIndex((a) => a.id === accountId);
    if (idx < 0) throw new NotFoundError("Compte Google introuvable");
    const [target] = accounts.splice(idx, 1);
    accounts.unshift(target);
    user.googleAccounts = accounts;

    const writable = pickWritableCalendar(target.calendars);
    if (!writable || writable.canWriteBooking === false) {
      throw new ValidationError("Aucun calendrier inscriptible sur ce compte Google");
    }
    target.calendars = target.calendars.map((cal) => ({
      ...cal,
      enabled: cal.calendarId === writable.calendarId ? true : cal.enabled,
      defaultForBooking: cal.calendarId === writable.calendarId,
    }));
    for (const account of accounts) {
      if (account.id === target.id) continue;
      account.calendars = account.calendars.map((cal) => ({
        ...cal,
        defaultForBooking: false,
      }));
    }
    normalizeGlobalBookingDefault(accounts, { accountId: target.id, calendarId: writable.calendarId });
    user.preferredBookingProvider = "google";
    clearMicrosoftBookingDefaultFlags(user);
  } else {
    const accounts = resolveMicrosoftAccounts(user);
    const idx = accounts.findIndex((a) => a.id === accountId);
    if (idx < 0) throw new NotFoundError("Compte Microsoft introuvable");
    const [target] = accounts.splice(idx, 1);
    accounts.unshift(target);
    user.microsoftAccounts = accounts;

    const writable = pickWritableCalendar(target.calendars);
    if (!writable || writable.canWriteBooking === false) {
      throw new ValidationError("Aucun calendrier inscriptible sur ce compte Microsoft");
    }
    target.calendars = target.calendars.map((cal) => ({
      ...cal,
      enabled: cal.calendarId === writable.calendarId ? true : cal.enabled,
      defaultForBooking: cal.calendarId === writable.calendarId,
    }));
    for (const account of accounts) {
      if (account.id === target.id) continue;
      account.calendars = account.calendars.map((cal) => ({
        ...cal,
        defaultForBooking: false,
      }));
    }
    normalizeMicrosoftBookingDefault(accounts, { accountId: target.id, calendarId: writable.calendarId });
    user.preferredBookingProvider = "microsoft";
    clearGoogleBookingDefaultFlags(user);
  }

  persistUsers();
}

export function getMicrosoftBookingTarget(uid: string): { accountId: string; calendarId: string } | null {
  const accounts = getMicrosoftAccounts(uid);
  if (accounts.length === 0) return null;

  for (const account of accounts) {
    const selected = account.calendars.find((c) => c.defaultForBooking && isWritableOutlookCalendar(c));
    if (selected) return { accountId: account.id, calendarId: selected.calendarId };
  }

  for (const account of accounts) {
    const writablePrimary = account.calendars.find((c) => !!c.primary && isWritableOutlookCalendar(c));
    if (writablePrimary) return { accountId: account.id, calendarId: writablePrimary.calendarId };
    const firstWritable = account.calendars.find((c) => isWritableOutlookCalendar(c));
    if (firstWritable) return { accountId: account.id, calendarId: firstWritable.calendarId };
  }

  const firstAcc = accounts[0];
  const firstCal = firstAcc?.calendars[0];
  // Mirror Google: OAuth stores tokens before the user saves "Mes agendas".
  // Empty calendarId is resolved at booking time via Graph default calendar.
  if (!firstCal) return { accountId: firstAcc.id, calendarId: "" };
  return { accountId: firstAcc.id, calendarId: firstCal.calendarId };
}

export type ResolvedBookingTarget =
  | { provider: "google"; accountId: string; calendarId: string }
  | { provider: "microsoft"; accountId: string; calendarId: string };

/**
 * List calendars the user may pick as a Wroket booking target (bookable + writable).
 * Default calendar is sorted first.
 */
export function listBookableCalendars(uid: string): BookableCalendarOption[] {
  const out: BookableCalendarOption[] = [];

  for (const account of getGoogleAccounts(uid)) {
    for (const cal of account.calendars) {
      if (!isCalendarBookable(cal) || cal.canWriteBooking === false) continue;
      const id = cal.calendarId.toLowerCase();
      if (id.includes("group.v.calendar.google.com") || id.includes("holiday") || id.includes("weeknum")) continue;
      const customLabel = normalizeCustomLabel(cal.customLabel);
      const displayName = customLabel || cal.label;
      out.push({
        provider: "google",
        accountId: account.id,
        accountEmail: account.email,
        calendarId: cal.calendarId,
        label: cal.label,
        customLabel,
        displayName,
        tag: normalizeCalendarTag(cal.tag),
        color: cal.color,
        isDefault: !!cal.defaultForBooking,
      });
    }
  }

  for (const account of getMicrosoftAccounts(uid)) {
    for (const cal of account.calendars) {
      if (!isCalendarBookable(cal) || cal.canWriteBooking === false) continue;
      const customLabel = normalizeCustomLabel(cal.customLabel);
      const displayName = customLabel || cal.label;
      out.push({
        provider: "microsoft",
        accountId: account.id,
        accountEmail: account.email,
        calendarId: cal.calendarId,
        label: cal.label,
        customLabel,
        displayName,
        tag: normalizeCalendarTag(cal.tag),
        color: cal.color,
        isDefault: !!cal.defaultForBooking,
      });
    }
  }

  out.sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    return a.displayName.localeCompare(b.displayName, "fr");
  });
  return out;
}

function findWritableCalendarTarget(
  uid: string,
  requested: BookingTargetRequest,
): ResolvedBookingTarget | null {
  const calendarId = typeof requested.calendarId === "string" ? requested.calendarId.trim() : "";
  if (!calendarId) return null;

  const wantProvider = requested.provider;
  const wantAccountId = typeof requested.accountId === "string" ? requested.accountId.trim() : "";

  const tryGoogle = !wantProvider || wantProvider === "google";
  const tryMicrosoft = !wantProvider || wantProvider === "microsoft";

  if (tryGoogle) {
    for (const account of getGoogleAccounts(uid)) {
      if (wantAccountId && account.id !== wantAccountId) continue;
      const cal = account.calendars.find((c) => c.calendarId === calendarId);
      if (cal && isCalendarBookable(cal) && cal.canWriteBooking !== false) {
        return { provider: "google", accountId: account.id, calendarId: cal.calendarId };
      }
    }
  }
  if (tryMicrosoft) {
    for (const account of getMicrosoftAccounts(uid)) {
      if (wantAccountId && account.id !== wantAccountId) continue;
      const cal = account.calendars.find((c) => c.calendarId === calendarId);
      if (cal && isCalendarBookable(cal) && cal.canWriteBooking !== false) {
        return { provider: "microsoft", accountId: account.id, calendarId: cal.calendarId };
      }
    }
  }
  return null;
}

/**
 * Where to write new calendar bookings.
 * If `requested` points at a writable bookable calendar, that target wins;
 * otherwise falls back to the global default (or first bookable calendar).
 */
export function resolveBookingTarget(
  uid: string,
  requested?: BookingTargetRequest | null,
): ResolvedBookingTarget | null {
  if (requested?.calendarId) {
    const override = findWritableCalendarTarget(uid, requested);
    if (override) return override;
  }

  const user = usersByUid.get(uid);
  const pref = user?.preferredBookingProvider;
  const g = getGoogleBookingTarget(uid);
  const m = getMicrosoftBookingTarget(uid);

  if (pref === "microsoft") {
    if (m) return { provider: "microsoft", ...m };
    if (g) return { provider: "google", ...g };
    return null;
  }
  if (pref === "google") {
    if (g) return { provider: "google", ...g };
    if (m) return { provider: "microsoft", ...m };
    return null;
  }

  if (g) return { provider: "google", ...g };
  if (m) return { provider: "microsoft", ...m };
  return null;
}

export function getGoogleBookingTarget(uid: string): { accountId: string; calendarId: string } | null {
  const accounts = getGoogleAccounts(uid);
  if (accounts.length === 0) return null;

  for (const account of accounts) {
    const selected = account.calendars.find((c) => c.defaultForBooking && isWritableBookingCalendar(c));
    if (selected) return { accountId: account.id, calendarId: selected.calendarId };
  }

  for (const account of accounts) {
    const writablePrimary = account.calendars.find((c) => !!c.primary && isWritableBookingCalendar(c));
    if (writablePrimary) return { accountId: account.id, calendarId: writablePrimary.calendarId };
    const firstWritable = account.calendars.find((c) => isWritableBookingCalendar(c));
    if (firstWritable) return { accountId: account.id, calendarId: firstWritable.calendarId };
  }

  return { accountId: accounts[0]!.id, calendarId: "primary" };
}

// Legacy compat wrappers (used by bookSlot/clearSlot for write operations on first account)
export function getGoogleCalendarTokens(uid: string): GoogleCalendarTokens | null {
  const accounts = getGoogleAccounts(uid);
  return accounts[0]?.tokens ?? null;
}

export function setGoogleCalendarTokens(uid: string, tokens: GoogleCalendarTokens): void {
  const user = usersByUid.get(uid);
  if (!user) throw new NotFoundError("Utilisateur introuvable");
  migrateGoogleAccounts(user);
  const accounts = user.googleAccounts ?? [];
  if (accounts.length > 0) {
    accounts[0].tokens = tokens;
  } else {
    accounts.push({ id: crypto.randomUUID(), email: "Google Calendar", tokens, calendars: [] });
    user.googleAccounts = accounts;
  }
  persistUsers();
}

export function getActiveSessions(): Array<{ uid: string; email: string; expiresAt: number; createdAt: number }> {
  const now = Date.now();
  const sessions: Array<{ uid: string; email: string; expiresAt: number; createdAt: number }> = [];
  for (const [, session] of sessionsByToken) {
    if (now <= session.expiresAt) {
      const user = usersByUid.get(session.uid);
      sessions.push({
        uid: session.uid,
        email: user?.email ?? "?",
        expiresAt: session.expiresAt,
        createdAt: session.createdAt,
      });
    }
  }
  return sessions;
}

export function countGoogleCalendarConnected(): number {
  let count = 0;
  for (const user of usersByUid.values()) {
    migrateGoogleAccounts(user);
    if ((user.googleAccounts ?? []).length > 0) count++;
  }
  return count;
}

export function countMicrosoftCalendarConnected(): number {
  let count = 0;
  for (const user of usersByUid.values()) {
    if ((user.microsoftAccounts ?? []).length > 0) count++;
  }
  return count;
}

/** Remove user and all their sessions from in-memory auth maps (RGPD delete). */
export function purgeAuthRuntimeForUid(uid: string): void {
  usersByUid.delete(uid);
  let sessionsChanged = false;
  for (const [token, session] of sessionsByToken) {
    if (session.uid === uid) {
      sessionsByToken.delete(token);
      sessionsChanged = true;
    }
  }
  if (sessionsChanged) persistSessions();
}

export { COOKIE_NAME };

wirePushSubscriptionUserAccess({
  getUser(uid) {
    return usersByUid.get(uid);
  },
  persistUser(uid, user) {
    usersByUid.set(uid, user as StoredUser);
    persistUsers();
  },
});

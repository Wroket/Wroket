"use client";

import { Suspense, useEffect, useState, useCallback, useRef, type ReactNode } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { useSearchParams, useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import EarlyBirdBadge from "@/components/EarlyBirdBadge";
import { useAuth } from "@/components/AuthContext";
import PageHelpButton from "@/components/PageHelpButton";
import InfoHint from "@/components/InfoHint";
import TaskImportModal from "@/components/TaskImportModal";
import ViewportOverlay, { sheetPanelClass } from "@/components/ui/ViewportOverlay";
import { useNarrowVisualViewport } from "@/hooks/useVisualViewportRect";
import { SoftLock, SoftLockHint, PlanBadge } from "@/components/SoftLock";
import EmptyState from "@/components/EmptyState";
import EarlyBirdUnlockCard from "@/components/EarlyBirdUnlockCard";
import {
  downloadProjectImportTemplateCsv,
  downloadTaskImportTemplateCsv,
  downloadTaskImportTemplateJson,
} from "@/lib/importTemplates";
import {
  getMe,
  createBillingPortalSession,
  updateProfile,
  changePassword as changePasswordApi,
  getMyExport,
  deleteMyAccount,
  getMyActivity,
  getWebhooks,
  saveWebhook,
  deleteWebhookApi,
  testWebhookApi,
  getOwnedTeams,
  transferTeamOwnership,
  totpSetup,
  totpEnable,
  totpDisable,
  totpCancelSetup,
  requestEmail2faEnrollment,
  confirmEmail2faEnrollment,
  putTotpEmailFallback,
  requestEmail2faDisableOtp,
  disableEmailOtp2fa,
  getMySessions,
  revokeMySession,
  revokeOtherSessions,
  type UserSessionInfo,
  type WorkingHours,
  type WebhookConfig,
  type WebhookEvent,
  type WebhookPlatform,
  type ActivityLogEntry,
  type Team,
  type NotificationDeliveryMode,
  type NotificationOutboundFrequency,
  type BillingPlan,
} from "@/lib/api";
import type { NotificationType } from "@/lib/api/teams";
import { useLocale } from "@/lib/LocaleContext";
import type { Locale, TranslationKey } from "@/lib/i18n";
import { useToast } from "@/components/Toast";
import { useWebPush } from "@/hooks/useWebPush";
import { formatUserFacingError } from "@/lib/apiErrors";
import {
  connectNotionOAuth,
  connectMondayOAuth,
  connectSlackOAuth,
  connectTeamsOAuth,
  connectGoogleChatOAuth,
  connectDiscordOAuth,
  disconnectNotionConnection,
  disconnectMondayConnection,
  disconnectSlackConnection,
  disconnectTeamsConnection,
  disconnectGoogleChatConnection,
  disconnectDiscordConnection,
  getConnections,
  getSlackStatus,
  getTeamsStatus,
  getGoogleChatStatus,
  getDiscordStatus,
  testSlackConnection,
  testTeamsConnection,
  testGoogleChatConnection,
  testDiscordConnection,
  listSlackChannels,
  updateSlackChannel,
  listGoogleChatSpaces,
  updateGoogleChatSpace,
  listDiscordChannels,
  updateDiscordChannel,
  linkDiscordUserId,
  unlinkDiscordUserId,
  type AppConnectionSummary,
  type SlackConnectionStatus,
  type SlackChannelOption,
  type TeamsConnectionStatus,
  type GoogleChatConnectionStatus,
  type GoogleChatSpaceOption,
  type DiscordConnectionStatus,
  type DiscordChannelOption,
} from "@/lib/api/integrations";
import {
  billingPlanMarketingKey,
  subscriptionPlanTaglineTKey,
} from "@/lib/billingPlanLabels";
import { detectPushPlatformHint } from "@/lib/pushPlatform";
import AgentConnectPanel from "./AgentConnectPanel";
import BrowsersConnectPanel from "./BrowsersConnectPanel";
import AutomationRulesPanel from "@/components/AutomationRulesPanel";

const DAY_KEYS: TranslationKey[] = [
  "settings.whMon",
  "settings.whTue",
  "settings.whWed",
  "settings.whThu",
  "settings.whFri",
  "settings.whSat",
  "settings.whSun",
];
const DAY_VALUES = [1, 2, 3, 4, 5, 6, 0];

/** Auth/session errors that should show a calm notice + link, not a red “hard error”. */
function isSessionLikeAuthError(raw: string): boolean {
  const m = raw.trim();
  return (
    m === "Non authentifié"
    || m.toLowerCase().includes("non authentifié")
    || m === "Unauthorized"
    || /^401\b/.test(m)
  );
}

type Section = "profile" | "security" | "languages" | "tasks" | "subscription" | "integrations" | "history" | "admin";

const SECTIONS: { key: Section; tKey: TranslationKey; icon: ReactNode }[] = [
  {
    key: "profile",
    tKey: "settings.profile",
    icon: (
      <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
      </svg>
    ),
  },
  {
    key: "security",
    tKey: "settings.security",
    icon: (
      <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
      </svg>
    ),
  },
  {
    key: "languages",
    tKey: "settings.languages",
    icon: (
      <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
      </svg>
    ),
  },
  {
    key: "tasks",
    tKey: "settings.tasks",
    icon: (
      <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 3h14M5 21h14" />
        <path d="M7 3v4a5 5 0 005 5 5 5 0 005-5V3" />
        <path d="M7 21v-4a5 5 0 015-5 5 5 0 015 5v4" />
      </svg>
    ),
  },
  {
    key: "subscription",
    tKey: "settings.subscription",
    icon: (
      <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
      </svg>
    ),
  },
  {
    key: "integrations",
    tKey: "settings.integrations",
    icon: (
      <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
      </svg>
    ),
  },
  {
    key: "history",
    tKey: "settings.history",
    icon: (
      <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  {
    key: "admin",
    tKey: "settings.accountData",
    icon: (
      <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
      </svg>
    ),
  },
];

export default function SettingsPage() {
  return (
    <Suspense>
      <SettingsContent />
    </Suspense>
  );
}

function SettingsContent() {
  const { t } = useLocale();
  const { user, refresh } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const tabParam = searchParams.get("tab");
  const [active, setActive] = useState<Section>(
    SECTIONS.some((s) => s.key === tabParam) ? (tabParam as Section) : "profile",
  );

  useEffect(() => {
    if (SECTIONS.some((s) => s.key === tabParam)) {
      setActive(tabParam as Section);
    }
  }, [tabParam]);

  const selectSection = (key: Section) => {
    setActive(key);
    router.replace(`/settings?tab=${key}`, { scroll: false });
  };

  const hasIntegrations = user?.entitlements?.integrations === true;
  const isEarlyBird = user?.earlyBird === true;

  return (
    <AppShell>
      <div className="max-w-[1000px] mx-auto space-y-6">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-zinc-900 dark:text-slate-100">{t("settings.title")}</h2>
            <PageHelpButton helpId="settings" />
          </div>
          <p className="text-sm text-zinc-500 dark:text-slate-400 mt-1">{t("settings.subtitle")}</p>
        </div>

        <div className="flex flex-col md:flex-row gap-4 md:gap-6">
          {/* ── Section nav ── */}
          <nav className="flex md:flex-col md:w-52 md:shrink-0 gap-1 overflow-x-auto pb-1 md:pb-0 md:overflow-x-visible">
            {SECTIONS.map((s) => (
              <button
                key={s.key}
                onClick={() => selectSection(s.key)}
                className={`flex items-center gap-2 md:gap-3 px-3 py-2 md:py-2.5 rounded text-sm font-medium transition-colors text-left whitespace-nowrap shrink-0 md:shrink md:w-full ${
                  active === s.key
                    ? "bg-zinc-100 dark:bg-slate-800 text-zinc-900 dark:text-slate-100"
                    : "text-zinc-500 dark:text-slate-400 hover:bg-zinc-100 dark:hover:bg-slate-800 hover:text-zinc-900 dark:hover:text-slate-100"
                }`}
              >
                {s.icon}
                {t(s.tKey)}
              </button>
            ))}
          </nav>

          {/* ── Content ── */}
          <div className="flex-1 min-w-0 bg-white dark:bg-slate-900 rounded-md border border-zinc-200 dark:border-slate-700 p-4 sm:p-6 overflow-y-auto max-h-[calc(100vh-8rem)]">
            {active === "profile" && <ProfileSection />}
            {active === "security" && <SecuritySection />}
            {active === "languages" && <LanguagesSection />}
            {active === "tasks" && <TasksSection />}
            {active === "subscription" && <SubscriptionSection />}
            {active === "integrations" && (
              <IntegrationsSection
                hasIntegrations={hasIntegrations}
                showEarlyBirdUnlock={!hasIntegrations && !isEarlyBird}
                onEarlyBirdEnrolled={refresh}
              />
            )}
            {active === "history" && <HistorySection />}
            {active === "admin" && <AdminSection />}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function ProfileSection() {
  const { t } = useLocale();
  const { toast } = useToast();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await getMe();
        if (!cancelled) {
          setFirstName(me.firstName ?? "");
          setLastName(me.lastName ?? "");
          setEmail(me.email);
        }
      } catch { /* auth handled by AppShell */ }
    })();
    return () => { cancelled = true; };
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      const updated = await updateProfile({ firstName, lastName });
      setFirstName(updated.firstName);
      setLastName(updated.lastName);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("login.error"));
    } finally {
      setSaving(false);
    }
  };

  const inputCls = "w-full rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm text-zinc-900 dark:text-slate-100 dark:bg-slate-800 focus:border-slate-700 dark:focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-700 dark:focus:ring-slate-400";

  return (
    <div className="space-y-6">
      <h3 className="text-lg font-semibold text-zinc-900 dark:text-slate-100">{t("settings.profile")}</h3>
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.firstName")}</label>
            <input type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder={t("settings.firstNamePlaceholder")} className={inputCls} />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.lastName")}</label>
            <input type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder={t("settings.lastNamePlaceholder")} className={inputCls} />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.email")}</label>
          <input
            type="email"
            value={email}
            disabled
            className="w-full rounded border border-zinc-200 dark:border-slate-700 px-3 py-2 text-sm text-zinc-400 dark:text-slate-500 bg-zinc-50 dark:bg-slate-800/50 cursor-not-allowed"
          />
        </div>
        <ChangePasswordForm />
      </div>
      <div className="pt-4 border-t border-zinc-200 dark:border-slate-700 flex items-center gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="rounded bg-emerald-600 dark:bg-emerald-500 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 dark:hover:bg-emerald-400 disabled:opacity-60 transition-colors"
        >
          {saving ? t("settings.saving") : t("settings.save")}
        </button>
        {saved && <span className="text-xs text-green-600 dark:text-green-400">{t("settings.saved")}</span>}
      </div>
    </div>
  );
}

function ConnectedDevicesSection() {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const [sessions, setSessions] = useState<UserSessionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revokeOthersOpen, setRevokeOthersOpen] = useState(false);
  const revokeOthersNarrow = useNarrowVisualViewport(revokeOthersOpen);
  const [revokingOthers, setRevokingOthers] = useState(false);

  const dateLoc = locale === "en" ? "en-US" : "fr-FR";
  const formatTs = (ms: number) =>
    new Date(ms).toLocaleString(dateLoc, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  const loadSessions = useCallback(async () => {
    setError(null);
    try {
      const list = await getMySessions();
      setSessions(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("login.error"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const handleRevoke = async (sessionId: string) => {
    setBusyId(sessionId);
    setError(null);
    try {
      await revokeMySession(sessionId);
      await loadSessions();
      toast.success(t("settings.sessions.revokeSuccess"));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("login.error"));
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeOthers = async () => {
    setRevokingOthers(true);
    setError(null);
    try {
      await revokeOtherSessions();
      setRevokeOthersOpen(false);
      await loadSessions();
      toast.success(t("settings.sessions.revokeOthersSuccess"));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("login.error"));
    } finally {
      setRevokingOthers(false);
    }
  };

  const otherCount = sessions.filter((s) => !s.current).length;

  return (
    <div className="pt-6 border-t border-zinc-200 dark:border-slate-700 space-y-4">
      <div>
        <h3 className="text-lg font-semibold text-zinc-900 dark:text-slate-100">{t("settings.sessions.title")}</h3>
        <p className="text-sm text-zinc-500 dark:text-slate-400 mt-1">{t("settings.sessions.desc")}</p>
      </div>

      {loading && <p className="text-sm text-zinc-500 dark:text-slate-400">{t("settings.securityLoading")}</p>}

      {error && (
        <p
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-md px-3 py-2"
        >
          {error}
        </p>
      )}

      {!loading && !error && sessions.length === 0 && (
        <p className="text-sm text-zinc-500 dark:text-slate-400">{t("settings.sessions.empty")}</p>
      )}

      {!loading && sessions.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-slate-700">
            <table className="w-full text-sm text-left">
              <thead className="bg-zinc-50 dark:bg-slate-800/80 text-zinc-600 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-medium">{t("settings.sessions.device")}</th>
                  <th className="px-3 py-2 font-medium">{t("settings.sessions.connectedAt")}</th>
                  <th className="px-3 py-2 font-medium">{t("settings.sessions.expiresAt")}</th>
                  <th className="px-3 py-2 font-medium w-36" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-slate-700">
                {sessions.map((s) => (
                  <tr key={s.id} className="text-zinc-800 dark:text-slate-200">
                    <td className="px-3 py-2.5">
                      <span className="font-medium">{s.deviceLabel || t("settings.sessions.unknownDevice")}</span>
                    </td>
                    <td className="px-3 py-2.5 text-zinc-600 dark:text-slate-400 whitespace-nowrap">{formatTs(s.createdAt)}</td>
                    <td className="px-3 py-2.5 text-zinc-600 dark:text-slate-400 whitespace-nowrap">{formatTs(s.expiresAt)}</td>
                    <td className="px-3 py-2.5 text-right">
                      {s.current ? (
                        <span className="inline-flex items-center rounded-full bg-emerald-100 dark:bg-emerald-900/40 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                          {t("settings.sessions.currentDevice")}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => void handleRevoke(s.id)}
                          className="text-sm font-medium text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 disabled:opacity-50"
                        >
                          {busyId === s.id ? "…" : t("settings.sessions.revoke")}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {otherCount > 0 && (
            <button
              type="button"
              disabled={revokingOthers}
              onClick={() => setRevokeOthersOpen(true)}
              className="rounded border border-zinc-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-zinc-800 dark:text-slate-200 hover:bg-zinc-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors"
            >
              {t("settings.sessions.revokeOthers")}
            </button>
          )}
        </>
      )}

      {revokeOthersOpen && (
        <ViewportOverlay
          open
          onClose={() => { if (!revokingOthers) setRevokeOthersOpen(false); }}
          zClassName="z-[200]"
          closeOnBackdrop={!revokingOthers}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sessions-revoke-others-title"
            className={sheetPanelClass(
              revokeOthersNarrow,
              "relative bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-zinc-200 dark:border-slate-700 max-w-md w-full p-6",
            )}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="sessions-revoke-others-title" className="text-lg font-semibold text-zinc-900 dark:text-slate-100">
              {t("settings.sessions.revokeOthersConfirmTitle")}
            </h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-slate-400">
              {t("settings.sessions.revokeOthersConfirmBody")}
            </p>
            <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                disabled={revokingOthers}
                onClick={() => setRevokeOthersOpen(false)}
                className="rounded-lg border border-zinc-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-zinc-800 dark:text-slate-200 hover:bg-zinc-50 dark:hover:bg-slate-800 disabled:opacity-60"
              >
                {t("settings.sessions.cancel")}
              </button>
              <button
                type="button"
                disabled={revokingOthers}
                onClick={() => void handleRevokeOthers()}
                className="rounded-lg bg-red-600 dark:bg-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 dark:hover:bg-red-400 disabled:opacity-60"
              >
                {revokingOthers ? "…" : t("settings.sessions.revokeOthersConfirm")}
              </button>
            </div>
          </div>
        </ViewportOverlay>
      )}
    </div>
  );
}

function SecuritySection() {
  const { t } = useLocale();
  const [totpQrDataUrl, setTotpQrDataUrl] = useState("");
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [disableNeedsPassword, setDisableNeedsPassword] = useState(true);
  const [loadingMe, setLoadingMe] = useState(true);
  const [pairing, setPairing] = useState<{ otpauthUrl: string; secret: string } | null>(null);
  const [enableCode, setEnableCode] = useState("");
  const [disablePassword, setDisablePassword] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [disableSuccess, setDisableSuccess] = useState(false);
  const [disableSuccessKind, setDisableSuccessKind] = useState<"totp" | "email" | null>(null);
  const [enableSuccessModalOpen, setEnableSuccessModalOpen] = useState(false);
  const enableSuccessNarrow = useNarrowVisualViewport(enableSuccessModalOpen);
  const [enableSuccessWasEmail, setEnableSuccessWasEmail] = useState(false);
  const [emailOtp2faEnabled, setEmailOtp2faEnabled] = useState(false);
  const [totpEmailFallback, setTotpEmailFallback] = useState(true);
  const [emailEnrolling, setEmailEnrolling] = useState(false);
  const [emailEnrollCode, setEmailEnrollCode] = useState("");
  const [emailDisablePassword, setEmailDisablePassword] = useState("");
  const [emailDisableCode, setEmailDisableCode] = useState("");

  const inputCls =
    "w-full rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm text-zinc-900 dark:text-slate-100 dark:bg-slate-800 focus:border-slate-700 dark:focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-700 dark:focus:ring-slate-400";

  const refreshMe = async () => {
    const me = await getMe();
    setTwoFactorEnabled(!!me.twoFactorEnabled);
    setDisableNeedsPassword(me.twoFactorDisableRequiresPassword !== false);
    setEmailOtp2faEnabled(!!me.emailOtp2faEnabled);
    setTotpEmailFallback(me.totpEmailFallbackEnabled !== false);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await getMe();
        if (!cancelled) {
          setTwoFactorEnabled(!!me.twoFactorEnabled);
          setDisableNeedsPassword(me.twoFactorDisableRequiresPassword !== false);
          setEmailOtp2faEnabled(!!me.emailOtp2faEnabled);
          setTotpEmailFallback(me.totpEmailFallbackEnabled !== false);
        }
      } catch { /* auth handled by AppShell */ }
      finally {
        if (!cancelled) setLoadingMe(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!pairing?.otpauthUrl) {
      setTotpQrDataUrl("");
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(pairing.otpauthUrl, { width: 200, margin: 1, errorCorrectionLevel: "M" })
      .then((url) => {
        if (!cancelled) setTotpQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setTotpQrDataUrl("");
      });
    return () => { cancelled = true; };
  }, [pairing?.otpauthUrl]);

  const startEmailEnroll = async () => {
    setError(null);
    setDisableSuccess(false);
    setBusy(true);
    try {
      await requestEmail2faEnrollment();
      setEmailEnrolling(true);
      setEmailEnrollCode("");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("login.error"));
    } finally {
      setBusy(false);
    }
  };

  const confirmEmailEnroll = async () => {
    setError(null);
    setBusy(true);
    try {
      await confirmEmail2faEnrollment(emailEnrollCode);
      setEmailEnrolling(false);
      setEmailEnrollCode("");
      await refreshMe();
      setEnableSuccessWasEmail(true);
      setEnableSuccessModalOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("login.error"));
    } finally {
      setBusy(false);
    }
  };

  const cancelEmailEnroll = () => {
    setEmailEnrolling(false);
    setEmailEnrollCode("");
    setError(null);
  };

  const toggleTotpFallback = async (enabled: boolean) => {
    setError(null);
    try {
      await putTotpEmailFallback(enabled);
      setTotpEmailFallback(enabled);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("login.error"));
    }
  };

  const sendEmailDisableCode = async () => {
    setError(null);
    setBusy(true);
    try {
      await requestEmail2faDisableOtp();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("login.error"));
    } finally {
      setBusy(false);
    }
  };

  const disableEmail2fa = async () => {
    setError(null);
    setBusy(true);
    try {
      await disableEmailOtp2fa({
        code: emailDisableCode,
        password: disableNeedsPassword ? emailDisablePassword : undefined,
      });
      setEmailDisablePassword("");
      setEmailDisableCode("");
      await refreshMe();
      setDisableSuccessKind("email");
      setDisableSuccess(true);
      setTimeout(() => setDisableSuccess(false), 8000);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("login.error"));
    } finally {
      setBusy(false);
    }
  };

  const startPairing = async () => {
    setError(null);
    setDisableSuccess(false);
    setBusy(true);
    try {
      const r = await totpSetup();
      setPairing(r);
      setEnableCode("");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("login.error"));
    } finally {
      setBusy(false);
    }
  };

  const confirmEnable = async () => {
    setError(null);
    setBusy(true);
    try {
      await totpEnable(enableCode);
      setPairing(null);
      setEnableCode("");
      try {
        await refreshMe();
      } catch (re) {
        setTwoFactorEnabled(true);
        setError(re instanceof Error ? re.message : "Non authentifié");
        return;
      }
      setError(null);
      setEnableSuccessWasEmail(false);
      setEnableSuccessModalOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("login.error"));
    } finally {
      setBusy(false);
    }
  };

  const cancelPairing = async () => {
    setError(null);
    setBusy(true);
    try {
      await totpCancelSetup();
      setPairing(null);
    } catch {
      setPairing(null);
    } finally {
      setBusy(false);
    }
  };

  const disable2fa = async () => {
    setError(null);
    setBusy(true);
    try {
      await totpDisable({
        code: disableCode,
        password: disableNeedsPassword ? disablePassword : undefined,
      });
      setDisablePassword("");
      setDisableCode("");
      setError(null);
      await refreshMe();
      setDisableSuccessKind("totp");
      setDisableSuccess(true);
      setTimeout(() => setDisableSuccess(false), 8000);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("login.error"));
    } finally {
      setBusy(false);
    }
  };

  if (loadingMe) {
    return (
      <div className="space-y-6">
        <h3 className="text-lg font-semibold text-zinc-900 dark:text-slate-100">{t("settings.security")}</h3>
        <p className="text-sm text-zinc-500 dark:text-slate-400">{t("settings.securityLoading")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-zinc-900 dark:text-slate-100">{t("settings.security2fa")}</h3>
        <p className="text-sm text-zinc-500 dark:text-slate-400 mt-1">{t("settings.security2faDesc")}</p>
      </div>

      {disableSuccess && !twoFactorEnabled && (
        <p
          role="status"
          className="text-sm text-green-800 dark:text-green-300 bg-green-50 dark:bg-green-950/35 border border-green-200 dark:border-green-800 rounded-md px-3 py-2"
        >
          {disableSuccessKind === "email"
            ? t("settings.security2faDisabledSuccessEmail")
            : t("settings.security2faDisabledSuccess")}
        </p>
      )}

      {error && isSessionLikeAuthError(error) && (
        <div
          role="status"
          className="rounded-xl border border-amber-200/90 dark:border-amber-700/50 bg-gradient-to-br from-amber-50 to-orange-50/80 dark:from-amber-950/40 dark:to-slate-900/60 px-4 py-3 flex gap-3 shadow-sm"
        >
          <div className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden>
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
              {t("settings.security2faSessionNoticeTitle")}
            </p>
            <p className="text-sm text-amber-900/85 dark:text-amber-100/85 leading-relaxed">
              {t("settings.security2faSessionNoticeBody")}
            </p>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-800 dark:text-amber-300 hover:text-amber-950 dark:hover:text-amber-200 underline underline-offset-2 decoration-amber-700/40 hover:decoration-amber-900 dark:decoration-amber-500/50"
            >
              {t("settings.security2faSessionNoticeCta")}
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
              </svg>
            </Link>
          </div>
        </div>
      )}

      {error && !isSessionLikeAuthError(error) && (
        <p
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-md px-3 py-2"
        >
          {error}
        </p>
      )}

      {!twoFactorEnabled && !pairing && !emailEnrolling && (
        <div className="flex flex-col sm:flex-row gap-2 flex-wrap">
          <button
            type="button"
            disabled={busy}
            onClick={startPairing}
            className="rounded bg-emerald-600 dark:bg-emerald-500 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 dark:hover:bg-emerald-400 disabled:opacity-60 transition-colors"
          >
            {busy ? "…" : t("settings.security2faEnableApp")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={startEmailEnroll}
            className="rounded border border-zinc-300 dark:border-slate-600 px-5 py-2 text-sm font-medium text-zinc-800 dark:text-slate-200 hover:bg-zinc-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors"
          >
            {busy ? "…" : t("settings.security2faEnableEmail")}
          </button>
        </div>
      )}

      {emailEnrolling && (
        <div className="space-y-4 rounded border border-zinc-200 dark:border-slate-700 p-4">
          <p className="text-sm text-zinc-700 dark:text-slate-300">{t("settings.security2faEmailEnrollHint")}</p>
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.security2faCode")}</label>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={emailEnrollCode}
              onChange={(e) => setEmailEnrollCode(e.target.value.replace(/\D/g, ""))}
              className={inputCls}
              maxLength={12}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={confirmEmailEnroll}
              className="rounded bg-emerald-600 dark:bg-emerald-500 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 dark:hover:bg-emerald-400 disabled:opacity-60"
            >
              {busy ? "…" : t("settings.security2faEmailEnrollConfirm")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={cancelEmailEnroll}
              className="rounded border border-zinc-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 disabled:opacity-60"
            >
              {t("settings.security2faCancel")}
            </button>
          </div>
        </div>
      )}

      {pairing && (
        <div className="space-y-4 rounded border border-zinc-200 dark:border-slate-700 p-4">
          <p className="text-sm text-zinc-700 dark:text-slate-300">{t("settings.security2faScan")}</p>
          <div className="flex justify-center">
            {totpQrDataUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={totpQrDataUrl} alt="" className="rounded border border-zinc-200 dark:border-slate-600 bg-white p-2" width={200} height={200} />
            ) : (
              <div className="w-[200px] h-[200px] rounded border border-zinc-200 dark:border-slate-600 bg-zinc-50 dark:bg-slate-800/50 animate-pulse" aria-hidden />
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.security2faSecret")}</label>
            <code className="block text-xs break-all rounded border border-zinc-200 dark:border-slate-700 bg-zinc-50 dark:bg-slate-800/80 px-2 py-2 font-mono text-zinc-800 dark:text-slate-200">
              {pairing.secret}
            </code>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.security2faConfirm")}</label>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={enableCode}
              onChange={(e) => setEnableCode(e.target.value.replace(/\D/g, ""))}
              className={inputCls}
              maxLength={12}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={confirmEnable}
              className="rounded bg-emerald-600 dark:bg-emerald-500 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 dark:hover:bg-emerald-400 disabled:opacity-60"
            >
              {busy ? "…" : t("settings.security2faEnable")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={cancelPairing}
              className="rounded border border-zinc-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 disabled:opacity-60"
            >
              {t("settings.security2faCancel")}
            </button>
          </div>
        </div>
      )}

      {twoFactorEnabled && emailOtp2faEnabled && (
        <div className="space-y-4 rounded border border-zinc-200 dark:border-slate-700 p-4">
          <p className="text-sm text-zinc-700 dark:text-slate-300">{t("settings.security2faDisableEmailTitle")}</p>
          <button
            type="button"
            disabled={busy}
            onClick={sendEmailDisableCode}
            className="rounded border border-zinc-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 disabled:opacity-60"
          >
            {busy ? "…" : t("settings.security2faRequestDisableEmail")}
          </button>
          {!disableNeedsPassword && (
            <p className="text-xs text-zinc-500 dark:text-slate-400">{t("settings.security2faSsoDisableHint")}</p>
          )}
          {disableNeedsPassword && (
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.security2faPassword")}</label>
              <input
                type="password"
                autoComplete="current-password"
                value={emailDisablePassword}
                onChange={(e) => setEmailDisablePassword(e.target.value)}
                className={inputCls}
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.security2faCode")}</label>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={emailDisableCode}
              onChange={(e) => setEmailDisableCode(e.target.value.replace(/\D/g, ""))}
              className={inputCls}
              maxLength={12}
            />
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={disableEmail2fa}
            className="rounded bg-red-600 dark:bg-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 dark:hover:bg-red-400 disabled:opacity-60"
          >
            {busy ? "…" : t("settings.security2faDisableEmailCta")}
          </button>
        </div>
      )}

      {twoFactorEnabled && !emailOtp2faEnabled && (
        <>
          <div className="rounded border border-zinc-200 dark:border-slate-700 p-4 flex items-start gap-3">
            <input
              id="totp-fallback"
              type="checkbox"
              className="mt-1 rounded border-zinc-300 dark:border-slate-600"
              checked={totpEmailFallback}
              onChange={(e) => void toggleTotpFallback(e.target.checked)}
            />
            <label htmlFor="totp-fallback" className="text-sm text-zinc-700 dark:text-slate-300 cursor-pointer">
              {t("settings.security2faTotpFallback")}
            </label>
          </div>
          <div className="space-y-4 rounded border border-zinc-200 dark:border-slate-700 p-4">
            <p className="text-sm text-zinc-700 dark:text-slate-300">{t("settings.security2faDisable")}</p>
            {!disableNeedsPassword && (
              <p className="text-xs text-zinc-500 dark:text-slate-400">{t("settings.security2faSsoDisableHint")}</p>
            )}
            {disableNeedsPassword && (
              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.security2faPassword")}</label>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                  className={inputCls}
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.security2faCode")}</label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, ""))}
                className={inputCls}
                maxLength={12}
              />
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={disable2fa}
              className="rounded bg-red-600 dark:bg-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 dark:hover:bg-red-400 disabled:opacity-60"
            >
              {busy ? "…" : t("settings.security2faDisable")}
            </button>
          </div>
        </>
      )}

      {enableSuccessModalOpen && (
        <ViewportOverlay open onClose={() => setEnableSuccessModalOpen(false)} zClassName="z-[200]">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="security-2fa-enabled-title"
            className={sheetPanelClass(
              enableSuccessNarrow,
              "relative bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-zinc-200 dark:border-slate-700 max-w-md w-full p-6",
            )}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="shrink-0 w-11 h-11 rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center">
                <svg className="w-6 h-6 text-emerald-600 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <div className="min-w-0">
                <h2 id="security-2fa-enabled-title" className="text-lg font-semibold text-zinc-900 dark:text-slate-100">
                  {t(enableSuccessWasEmail ? "settings.security2faEnabledModalTitleEmail" : "settings.security2faEnabledModalTitle")}
                </h2>
                <p className="mt-2 text-sm text-zinc-600 dark:text-slate-400">
                  {t(enableSuccessWasEmail ? "settings.security2faEnabledModalBodyEmail" : "settings.security2faEnabledModalBody")}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEnableSuccessModalOpen(false)}
              className="mt-6 w-full rounded-lg bg-emerald-600 dark:bg-emerald-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 dark:hover:bg-emerald-400 transition-colors"
            >
              {t("settings.security2faEnabledModalOk")}
            </button>
          </div>
        </ViewportOverlay>
      )}

      <ConnectedDevicesSection />
    </div>
  );
}

function LanguagesSection() {
  const { t, locale, setLocale: changeLocale } = useLocale();

  return (
    <div className="space-y-6">
      <h3 className="text-lg font-semibold text-zinc-900 dark:text-slate-100 inline-flex items-center gap-2">
        {t("settings.languages")}
        <InfoHint>{t("settings.langHint")}</InfoHint>
      </h3>
      <div>
        <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.langLabel")}</label>
        <select
          value={locale}
          onChange={(e) => changeLocale(e.target.value as Locale)}
          className="w-full max-w-xs rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm text-zinc-900 dark:text-slate-100 dark:bg-slate-800 focus:border-slate-700 dark:focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-700 dark:focus:ring-slate-400"
        >
          <option value="fr">Français</option>
          <option value="en">English</option>
        </select>
      </div>
    </div>
  );
}

function TasksSection() {
  const { t } = useLocale();
  const { toast } = useToast();
  const [light, setLight] = useState(10);
  const [medium, setMedium] = useState(30);
  const [heavy, setHeavy] = useState(60);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const detectedTz = typeof Intl !== "undefined"
    ? Intl.DateTimeFormat().resolvedOptions().timeZone
    : "UTC";

  const [wh, setWh] = useState<WorkingHours>({
    start: "09:00",
    end: "17:00",
    timezone: detectedTz,
    daysOfWeek: [1, 2, 3, 4, 5],
  });
  const [whSaving, setWhSaving] = useState(false);
  const [whSaved, setWhSaved] = useState(false);
  const [tzMismatch, setTzMismatch] = useState(false);
  const [skipNonWorkingDays, setSkipNonWorkingDays] = useState(false);
  const [archiveRetentionDays, setArchiveRetentionDays] = useState(30);
  const [arSaving, setArSaving] = useState(false);
  const [arSaved, setArSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await getMe();
        if (cancelled) return;
        if (me.effortMinutes) {
          setLight(me.effortMinutes.light);
          setMedium(me.effortMinutes.medium);
          setHeavy(me.effortMinutes.heavy);
        }
        if (me.workingHours) {
          setWh(me.workingHours);
          if (me.workingHours.timezone !== detectedTz) {
            setTzMismatch(true);
          }
        }
        setSkipNonWorkingDays(!!me.skipNonWorkingDays);
        const ar = me.archivedTaskRetentionDays;
        if (typeof ar === "number" && (ar === 0 || (ar >= 1 && ar <= 365))) {
          setArchiveRetentionDays(ar);
        } else {
          setArchiveRetentionDays(30);
        }
      } catch { /* auth handled by AppShell */ }
    })();
    return () => { cancelled = true; };
  }, [detectedTz]);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      await updateProfile({ effortMinutes: { light, medium, heavy } });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("toast.genericError"));
    } finally {
      setSaving(false);
    }
  };

  const handleWhSave = async () => {
    setWhSaving(true);
    setWhSaved(false);
    try {
      await updateProfile({ workingHours: wh, skipNonWorkingDays });
      setWhSaved(true);
      setTimeout(() => setWhSaved(false), 2000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("toast.genericError"));
    } finally {
      setWhSaving(false);
    }
  };

  const handleArchiveRetentionSave = async () => {
    setArSaving(true);
    setArSaved(false);
    try {
      await updateProfile({ archivedTaskRetentionDays: archiveRetentionDays });
      setArSaved(true);
      setTimeout(() => setArSaved(false), 2000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("toast.genericError"));
    } finally {
      setArSaving(false);
    }
  };

  const toggleDay = (day: number) => {
    setWh((prev) => ({
      ...prev,
      daysOfWeek: prev.daysOfWeek.includes(day)
        ? prev.daysOfWeek.filter((d) => d !== day)
        : [...prev.daysOfWeek, day].sort(),
    }));
  };

  const inputCls = "w-20 rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm text-zinc-900 dark:text-slate-100 dark:bg-slate-800 focus:border-slate-700 dark:focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-700 dark:focus:ring-slate-400 text-center";
  const timeInputCls = "rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm text-zinc-900 dark:text-slate-100 dark:bg-slate-800 focus:border-slate-700 dark:focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-700 dark:focus:ring-slate-400";

  const rows: { label: TranslationKey; value: number; set: (v: number) => void }[] = [
    { label: "settings.effortLight", value: light, set: setLight },
    { label: "settings.effortMedium", value: medium, set: setMedium },
    { label: "settings.effortHeavy", value: heavy, set: setHeavy },
  ];

  const sectionCardCls =
    "rounded-lg border border-zinc-200 dark:border-slate-700 bg-zinc-50 dark:bg-slate-800/50 p-5 space-y-4";
  const saveBtnCls =
    "rounded bg-emerald-600 dark:bg-emerald-700 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 dark:hover:bg-emerald-600 disabled:opacity-60 transition-colors shadow-sm";

  return (
    <div className="space-y-4">
      {/* ── Effort defaults ── */}
      <div className={sectionCardCls}>
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-slate-100">{t("settings.effortDefaults")}</h3>
          <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">{t("settings.effortDesc")}</p>
        </div>
        <div className="space-y-3">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center gap-3">
              <span className="text-sm text-zinc-700 dark:text-slate-300 w-36">{t(row.label)}</span>
              <input
                type="number"
                min={1}
                max={480}
                step={5}
                value={row.value}
                onChange={(e) => row.set(Math.max(1, Math.min(480, Number(e.target.value) || 1)))}
                className={inputCls}
              />
              <span className="text-sm text-zinc-400 dark:text-slate-500">{t("settings.minutes")}</span>
            </div>
          ))}
        </div>
        <div className="pt-3 border-t border-zinc-200 dark:border-slate-700 flex items-center gap-3">
          <button type="button" onClick={handleSave} disabled={saving} className={saveBtnCls}>
            {saving ? t("settings.saving") : t("settings.save")}
          </button>
          {saved && <span className="text-xs text-green-600 dark:text-green-400">{t("settings.saved")}</span>}
        </div>
      </div>

      {/* ── Working Hours ── */}
      <div className={sectionCardCls}>
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-slate-100">{t("settings.workingHours")}</h3>
          <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">{t("settings.workingHoursDesc")}</p>
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.whStart")}</label>
            <input
              type="time"
              value={wh.start}
              onChange={(e) => setWh((prev) => ({ ...prev, start: e.target.value }))}
              className={timeInputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.whEnd")}</label>
            <input
              type="time"
              value={wh.end}
              onChange={(e) => setWh((prev) => ({ ...prev, end: e.target.value }))}
              className={timeInputCls}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-2">{t("settings.whDays")}</label>
          <div className="flex gap-2">
            {DAY_KEYS.map((dayKey, i) => {
              const dayVal = DAY_VALUES[i];
              const active = wh.daysOfWeek.includes(dayVal);
              return (
                <button
                  key={dayVal}
                  type="button"
                  onClick={() => toggleDay(dayVal)}
                  className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                    active
                      ? "bg-emerald-600 text-white dark:bg-emerald-500 shadow-sm hover:bg-emerald-700 dark:hover:bg-emerald-400"
                      : "border border-zinc-300 dark:border-slate-600 text-zinc-500 dark:text-slate-400 hover:bg-zinc-100 dark:hover:bg-slate-800 bg-white dark:bg-slate-900"
                  }`}
                >
                  {t(dayKey)}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.whTimezone")}</label>
          <select
            value={wh.timezone}
            onChange={(e) => { setWh({ ...wh, timezone: e.target.value }); setTzMismatch(false); }}
            className="mt-1 block w-full rounded-lg border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm text-zinc-900 dark:text-slate-100 dark:bg-slate-800 shadow-sm focus:border-emerald-500 dark:focus:border-emerald-400 focus:outline-none focus:ring-1 focus:ring-emerald-500 dark:focus:ring-emerald-400"
          >
            {[
              "Europe/Paris", "Europe/London", "Europe/Berlin", "Europe/Madrid", "Europe/Rome",
              "Europe/Brussels", "Europe/Amsterdam", "Europe/Zurich", "Europe/Vienna",
              "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles",
              "America/Toronto", "America/Sao_Paulo", "America/Mexico_City",
              "Asia/Tokyo", "Asia/Shanghai", "Asia/Singapore", "Asia/Dubai", "Asia/Kolkata",
              "Australia/Sydney", "Pacific/Auckland", "Africa/Casablanca", "UTC",
            ].map((tz) => <option key={tz} value={tz}>{tz}</option>)}
          </select>
          {tzMismatch && (
            <div className="mt-2 flex items-center gap-2 rounded-lg bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              <span>⚠️</span>
              <span>{t("settings.tzMismatch").replace("{tz}", detectedTz)}</span>
              <button
                type="button"
                onClick={() => { setWh({ ...wh, timezone: detectedTz }); setTzMismatch(false); }}
                className="ml-auto text-xs font-semibold text-amber-800 dark:text-amber-200 underline hover:no-underline"
              >
                {t("settings.tzApply")}
              </button>
            </div>
          )}
        </div>
      </div>

        <div className="pt-3 border-t border-zinc-200 dark:border-slate-700 flex items-center gap-3">
          <button type="button" onClick={handleWhSave} disabled={whSaving} className={saveBtnCls}>
            {whSaving ? t("settings.saving") : t("settings.save")}
          </button>
          {whSaved && <span className="text-xs text-green-600 dark:text-green-400">{t("settings.saved")}</span>}
        </div>
      </div>

      {/* ── Recurrence on working days ── */}
      <div className={sectionCardCls}>
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-slate-100">{t("settings.skipNonWorkingDays")}</h3>
            <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">{t("settings.skipNonWorkingDaysDesc")}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={skipNonWorkingDays}
            onClick={async () => {
              const next = !skipNonWorkingDays;
              setSkipNonWorkingDays(next);
              try {
                await updateProfile({ skipNonWorkingDays: next });
              } catch {
                setSkipNonWorkingDays(!next);
              }
            }}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900 ${skipNonWorkingDays ? "bg-emerald-600 dark:bg-emerald-700" : "bg-zinc-300 dark:bg-slate-600"}`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transform ring-0 transition duration-200 ${skipNonWorkingDays ? "translate-x-5" : "translate-x-0"}`}
            />
          </button>
        </div>
      </div>

      {/* ── Archived tasks retention ── */}
      <div className={sectionCardCls}>
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-slate-100">{t("settings.archiveRetentionTitle")}</h3>
          <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">{t("settings.archiveRetentionDesc")}</p>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">
              {t("settings.archiveRetentionLabel")}
              <InfoHint>{t("settings.archiveRetentionHint")}</InfoHint>
            </label>
            <input
              type="number"
              min={0}
              max={365}
              step={1}
              value={archiveRetentionDays}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (e.target.value === "") {
                  setArchiveRetentionDays(0);
                  return;
                }
                if (Number.isNaN(v)) return;
                setArchiveRetentionDays(Math.max(0, Math.min(365, Math.floor(v))));
              }}
              className="w-24 rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm text-zinc-900 dark:text-slate-100 dark:bg-slate-800 focus:border-slate-700 dark:focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-700 dark:focus:ring-slate-400 text-center"
            />
          </div>
        </div>
        <div className="pt-3 border-t border-zinc-200 dark:border-slate-700 flex items-center gap-3">
          <button type="button" onClick={handleArchiveRetentionSave} disabled={arSaving} className={saveBtnCls}>
            {arSaving ? t("settings.saving") : t("settings.save")}
          </button>
          {arSaved && <span className="text-xs text-green-600 dark:text-green-400">{t("settings.saved")}</span>}
        </div>
      </div>

    </div>
  );
}

function AutomationSettingsBlock({
  sectionCardCls,
  saveBtnCls,
}: {
  sectionCardCls: string;
  saveBtnCls: string;
}) {
  const { t } = useLocale();
  const { toast } = useToast();
  const [automationAssigneeOverdue, setAutomationAssigneeOverdue] = useState(false);
  const [automationProjectOwnerOverdue, setAutomationProjectOwnerOverdue] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await getMe();
        if (!cancelled) {
          setAutomationAssigneeOverdue(me.automationNotifyAssigneeOverdue ?? false);
          setAutomationProjectOwnerOverdue(me.automationNotifyProjectOwnerOverdue ?? false);
        }
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      await updateProfile({
        automationNotifyAssigneeOverdue: automationAssigneeOverdue,
        automationNotifyProjectOwnerOverdue: automationProjectOwnerOverdue,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 4000);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("toast.genericError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={sectionCardCls}>
      <div>
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-slate-100">{t("settings.automationTitle")}</h3>
        <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">{t("settings.automationDesc")}</p>
      </div>
      <div className="space-y-3">
        <label className="flex items-start gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={automationAssigneeOverdue}
            onChange={(e) => setAutomationAssigneeOverdue(e.target.checked)}
            className="mt-0.5 accent-emerald-600"
          />
          <span className="text-sm text-zinc-800 dark:text-slate-200">{t("settings.automationAssigneeOverdue")}</span>
        </label>
        <label className="flex items-start gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={automationProjectOwnerOverdue}
            onChange={(e) => setAutomationProjectOwnerOverdue(e.target.checked)}
            className="mt-0.5 accent-emerald-600"
          />
          <span className="text-sm text-zinc-800 dark:text-slate-200">{t("settings.automationProjectOwnerOverdue")}</span>
        </label>
      </div>
      <div className="pt-3 border-t border-zinc-200 dark:border-slate-700 flex items-center gap-3">
        <button type="button" onClick={() => void handleSave()} disabled={saving} className={saveBtnCls}>
          {saving ? t("settings.saving") : t("settings.automationSave")}
        </button>
        {saved && <span className="text-xs text-green-600 dark:text-green-400">{t("settings.automationSaved")}</span>}
      </div>
      <div className="pt-4 border-t border-zinc-200 dark:border-slate-700">
        <AutomationRulesPanel />
      </div>
    </div>
  );
}

const ALL_EVENTS: { key: WebhookEvent; tKey: TranslationKey }[] = [
  { key: "task_assigned", tKey: "settings.eventTaskAssigned" },
  { key: "task_completed", tKey: "settings.eventTaskCompleted" },
  { key: "task_cancelled", tKey: "settings.eventTaskCancelled" },
  { key: "task_declined", tKey: "settings.eventTaskDeclined" },
  { key: "task_accepted", tKey: "settings.eventTaskAccepted" },
  { key: "team_invite", tKey: "settings.eventTeamInvite" },
  { key: "deadline_approaching", tKey: "settings.eventDeadline" },
  { key: "deadline_today", tKey: "settings.eventDeadlineToday" },
  { key: "comment_mention", tKey: "settings.eventCommentMention" },
  { key: "project_deleted", tKey: "settings.eventProjectDeleted" },
  { key: "dependency_blocked", tKey: "settings.eventDependencyBlocked" },
  { key: "milestone_due_soon", tKey: "settings.eventMilestoneDueSoon" },
  { key: "project_at_risk", tKey: "settings.eventProjectAtRisk" },
];

const PLATFORMS: { key: WebhookPlatform; label: string }[] = [
  { key: "slack", label: "Slack" },
  { key: "discord", label: "Discord" },
  { key: "teams", label: "Microsoft Teams" },
  { key: "google_chat", label: "Google Chat" },
  { key: "custom", label: "Custom (JSON)" },
];

function subscriptionPlanBadgeClass(plan: BillingPlan | undefined): string {
  if (plan === "small" || plan === "large") {
    return "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-white";
  }
  return "bg-slate-600 text-white dark:bg-slate-500 dark:text-white";
}

function stripeSubscriptionStatusLabelKey(status: string | undefined): TranslationKey {
  const s = (status || "").trim().toLowerCase();
  if (s === "active") return "settings.stripeStatusActive";
  if (s === "trialing") return "settings.stripeStatusTrialing";
  if (s === "past_due") return "settings.stripeStatusPastDue";
  if (s === "canceled" || s === "cancelled") return "settings.stripeStatusCanceled";
  return "settings.stripeStatusOther";
}

function stripeSubscriptionStatusPillClass(status: string | undefined): string {
  const s = (status || "").trim().toLowerCase();
  if (s === "active" || s === "trialing") {
    return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300";
  }
  if (s === "past_due") {
    return "bg-amber-100 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200";
  }
  if (s === "canceled" || s === "cancelled") {
    return "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300";
  }
  return "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200";
}

function EntitlementRow({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 shrink-0" aria-hidden>
        {ok ? (
          <svg className="w-5 h-5 text-emerald-600 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        ) : (
          <svg className="w-5 h-5 text-rose-500 dark:text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        )}
      </span>
      <span className={`text-sm leading-snug ${ok ? "text-zinc-800 dark:text-slate-200" : "text-zinc-500 dark:text-slate-500"}`}>{label}</span>
    </div>
  );
}

function SubscriptionSection() {
  const { t, locale } = useLocale();
  const { user } = useAuth();
  const { toast } = useToast();
  const [portalLoading, setPortalLoading] = useState(false);

  const plan = user?.billingPlan;
  const ent = user?.entitlements;
  const stripeStatus = user?.stripeSubscriptionStatus?.trim();
  const periodEndRaw = user?.billingCurrentPeriodEnd?.trim();

  let periodLabel = "—";
  if (periodEndRaw) {
    const d = new Date(periodEndRaw);
    if (!Number.isNaN(d.getTime())) {
      periodLabel = d.toLocaleDateString(locale === "fr" ? "fr-FR" : "en-GB", { dateStyle: "long" });
    }
  }

  const handlePortal = async () => {
    setPortalLoading(true);
    try {
      const returnUrl =
        typeof window !== "undefined" ? `${window.location.origin}/settings?tab=subscription` : undefined;
      const { url } = await createBillingPortalSession(returnUrl);
      window.location.href = url;
    } catch (e) {
      toast.error(formatUserFacingError(e, "errors.fallback.generic"));
    } finally {
      setPortalLoading(false);
    }
  };

  const cardCls = "rounded-xl border border-zinc-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 p-4 sm:p-5 shadow-sm";

  return (
    <section className="space-y-6 max-w-2xl" aria-labelledby="subscription-main-heading">
      <div>
        <h3 id="subscription-main-heading" className="text-lg font-semibold text-zinc-900 dark:text-slate-100">
          {t("settings.subscriptionTitle")}
        </h3>
        <p className="text-sm text-zinc-600 dark:text-slate-400 mt-1">{t("settings.subscriptionDesc")}</p>
      </div>

      <div className="space-y-4">
        {/* Card — plan */}
        <section className={cardCls} aria-labelledby="subscription-card-plan-heading">
          <div className="flex flex-wrap items-center gap-2 gap-y-1">
            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${subscriptionPlanBadgeClass(plan)}`}>
              {t(billingPlanMarketingKey(plan))}
            </span>
            {user?.earlyBird ? (
              <EarlyBirdBadge />
            ) : null}
            <h3 id="subscription-card-plan-heading" className="text-base font-semibold text-zinc-900 dark:text-slate-100">
              {t("settings.currentPlanPrefix")}{" "}
              <span className="text-zinc-800 dark:text-slate-100">{t(billingPlanMarketingKey(plan))}</span>
            </h3>
          </div>
          <p className="text-sm text-zinc-600 dark:text-slate-400 mt-2">{t(subscriptionPlanTaglineTKey(plan))}</p>
          <div className="mt-4">
            <Link
              href="/pricing"
              className="text-sm font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 underline-offset-2 hover:underline"
            >
              {t("settings.viewAllPlans")}
            </Link>
          </div>
        </section>

        {/* Card — entitlements */}
        <section className={cardCls} aria-labelledby="subscription-card-ent-heading">
          <h3 id="subscription-card-ent-heading" className="text-base font-semibold text-zinc-900 dark:text-slate-100 mb-3">
            {t("settings.cardEntitlementsTitle")}
          </h3>
          <div className="space-y-3">
            <EntitlementRow ok={!!ent?.integrations} label={t("settings.entitlementIntegrations")} />
            <EntitlementRow ok={!!ent?.teamReporting} label={t("settings.entitlementTeamReporting")} />
            <EntitlementRow ok={!!ent?.workCapture} label={t("settings.entitlementWorkCapture")} />
          </div>
        </section>

        {/* Card — Stripe */}
        <section className={cardCls} aria-labelledby="subscription-card-stripe-heading">
          <h3 id="subscription-card-stripe-heading" className="text-base font-semibold text-zinc-900 dark:text-slate-100 mb-3">
            {t("settings.cardStripeTitle")}
          </h3>

          {!user?.stripeCustomerId ? (
            <div className="space-y-3">
              <p className="text-sm text-zinc-600 dark:text-slate-400">{t("settings.stripeNotLinked")}</p>
              <Link
                href="/pricing"
                className="inline-flex text-sm font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 underline-offset-2 hover:underline"
              >
                {t("settings.viewAllPlans")}
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {(stripeStatus || periodEndRaw) && (
                <div className="space-y-3 text-sm">
                  {stripeStatus ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-zinc-600 dark:text-slate-400">{t("settings.stripeStatusLabel")}</span>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${stripeSubscriptionStatusPillClass(stripeStatus)}`}
                      >
                        {t(stripeSubscriptionStatusLabelKey(stripeStatus))}
                      </span>
                    </div>
                  ) : null}
                  {periodEndRaw ? (
                    <p className="text-zinc-700 dark:text-slate-300">
                      <span className="font-medium text-zinc-600 dark:text-slate-400">{t("settings.stripePeriodEndHeading")}:</span>{" "}
                      {periodLabel}
                    </p>
                  ) : null}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handlePortal()}
                  disabled={portalLoading}
                  className="inline-flex items-center justify-center rounded-lg bg-slate-800 dark:bg-slate-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-900 dark:hover:bg-slate-500 disabled:opacity-50 transition-colors"
                >
                  {portalLoading ? "…" : t("settings.openBillingPortal")}
                </button>
                <InfoHint>{t("settings.billingPortalHint")}</InfoHint>
              </div>

              <Link
                href="/pricing"
                className="inline-flex text-sm font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 underline-offset-2 hover:underline"
              >
                {t("settings.viewAllPlans")}
              </Link>
            </div>
          )}
        </section>
      </div>
    </section>
  );
}

function WebPushSettingsBlock() {
  const { t } = useLocale();
  const { toast } = useToast();
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [accountHasPush, setAccountHasPush] = useState(false);
  const {
    enabled,
    otherDeviceOnly,
    permission,
    support,
    busy,
    error,
    enable,
    disable,
  } = useWebPush(accountHasPush);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await getMe();
        if (!cancelled) {
          setAccountHasPush(me.webPushEnabled === true);
          setInitialLoaded(true);
        }
      } catch {
        if (!cancelled) setInitialLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const platformHintKey = (() => {
    const hint = detectPushPlatformHint();
    if (hint === "windows") return "settings.webPushHintWindows" as const;
    if (hint === "macSafari") return "settings.webPushHintMacSafari" as const;
    if (hint === "macChrome") return "settings.webPushHintMacChrome" as const;
    if (hint === "mobile") return "settings.webPushHintMobile" as const;
    return "settings.webPushPwaHint" as const;
  })();

  const syncAccountPush = async () => {
    try {
      const me = await getMe();
      setAccountHasPush(me.webPushEnabled === true);
    } catch { /* ignore */ }
  };

  const handleToggle = async () => {
    if (enabled) {
      const ok = await disable();
      if (ok) {
        await syncAccountPush();
        toast.success(t("settings.webPushDisabled"));
      } else if (error && error !== "unsupported" && error !== "denied") {
        toast.error(error);
      }
      return;
    }
    const ok = await enable();
    if (ok) {
      await syncAccountPush();
      toast.success(t("settings.webPushEnabled"));
    } else if (error === "denied") {
      toast.error(t("settings.webPushPermissionDenied"));
    } else if (error === "unsupported") {
      toast.error(t("settings.webPushUnsupported"));
    } else if (error) {
      toast.error(error);
    }
  };

  const statusHint =
    support === "unsupported"
      ? t("settings.webPushUnsupported")
      : permission === "denied"
        ? t("settings.webPushPermissionDenied")
        : enabled
          ? t("settings.webPushEnabled")
          : otherDeviceOnly
            ? t("settings.webPushOtherDevice")
            : !enabled && permission === "default"
              ? t("settings.webPushNeedPermission")
              : t("settings.webPushDisabled");

  return (
    <div className="rounded-md border border-zinc-200 dark:border-slate-700 p-4 space-y-3 bg-zinc-50/50 dark:bg-slate-800/30">
      <div>
        <h4 className="text-sm font-semibold text-zinc-800 dark:text-slate-200">{t("settings.webPushTitle")}</h4>
        <p className="text-xs text-zinc-500 dark:text-slate-400 mt-1">{t("settings.webPushDesc")}</p>
        <p className="text-xs text-zinc-500 dark:text-slate-400 mt-1">{t("settings.webPushPerDevice")}</p>
      </div>
      {!initialLoaded ? (
        <div className="flex justify-center py-2">
          <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          <p className="text-xs text-zinc-600 dark:text-slate-400">{statusHint}</p>
          <p className="text-xs text-zinc-400 dark:text-slate-500">{t(platformHintKey)}</p>
          <button
            type="button"
            onClick={() => void handleToggle()}
            disabled={busy || support === "unsupported" || permission === "denied"}
            className="rounded bg-emerald-600 dark:bg-emerald-500 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 dark:hover:bg-emerald-400 disabled:opacity-50"
          >
            {busy
              ? t("settings.webPushSaving")
              : enabled
                ? t("settings.webPushDisable")
                : t("settings.webPushEnable")}
          </button>
        </>
      )}
    </div>
  );
}

function ConnectedAppsBlock({
  hasIntegrations,
  showHeader = true,
}: {
  hasIntegrations: boolean;
  showHeader?: boolean;
}) {
  const { t } = useLocale();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const router = useRouter();
  const oauthToastHandled = useRef(false);
  const [connections, setConnections] = useState<AppConnectionSummary[]>([]);
  const [slackStatus, setSlackStatus] = useState<SlackConnectionStatus | null>(null);
  const [teamsStatus, setTeamsStatus] = useState<TeamsConnectionStatus | null>(null);
  const [googleChatStatus, setGoogleChatStatus] = useState<GoogleChatConnectionStatus | null>(null);
  const [discordStatus, setDiscordStatus] = useState<DiscordConnectionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState<string | null>(null);
  const [slackTesting, setSlackTesting] = useState(false);
  const [teamsTesting, setTeamsTesting] = useState(false);
  const [googleChatTesting, setGoogleChatTesting] = useState(false);
  const [discordTesting, setDiscordTesting] = useState(false);
  const [discordLinkInput, setDiscordLinkInput] = useState("");
  const [discordChannels, setDiscordChannels] = useState<DiscordChannelOption[] | null>(null);
  const [discordChannelBusy, setDiscordChannelBusy] = useState(false);
  const [slackChannels, setSlackChannels] = useState<SlackChannelOption[] | null>(null);
  const [slackChannelBusy, setSlackChannelBusy] = useState(false);
  const [googleChatSpaces, setGoogleChatSpaces] = useState<GoogleChatSpaceOption[] | null>(null);
  const [googleChatSpaceBusy, setGoogleChatSpaceBusy] = useState(false);

  const integrationActionBtn =
    "w-full rounded-md px-3 py-2 text-xs font-medium text-center border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 transition-colors";
  const integrationSecondaryBtn =
    "w-full rounded-md px-3 py-2 text-xs font-medium text-center border border-zinc-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-zinc-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors";
  const integrationConnectBtn =
    "w-full rounded-md px-3 py-2 text-xs font-medium border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-50 transition-colors";
  const integrationIconShell = "bg-zinc-900 dark:bg-zinc-100";
  const integrationIconLetter = "text-white dark:text-zinc-900";

  const refresh = useCallback(async () => {
    try {
      const [list, slack, teams, gchat, discord] = await Promise.all([
        getConnections(),
        getSlackStatus().catch(() => null),
        getTeamsStatus().catch(() => null),
        getGoogleChatStatus().catch(() => null),
        getDiscordStatus().catch(() => null),
      ]);
      setConnections(list);
      if (slack) setSlackStatus(slack);
      if (teams) setTeamsStatus(teams);
      if (gchat) setGoogleChatStatus(gchat);
      if (discord) setDiscordStatus(discord);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const oauthQuery = searchParams.toString();

  useEffect(() => {
    const params = new URLSearchParams(oauthQuery);
    const notionOk = params.get("notion") === "connected";
    const mondayOk = params.get("monday") === "connected";
    const slackOk = params.get("slack") === "connected";
    const teamsOk = params.get("teams") === "connected";
    const googleChatOk = params.get("google_chat") === "connected";
    const discordOk = params.get("discord") === "connected";
    if (!notionOk && !mondayOk && !slackOk && !teamsOk && !googleChatOk && !discordOk) {
      oauthToastHandled.current = false;
      return;
    }
    if (oauthToastHandled.current) return;
    oauthToastHandled.current = true;

    if (notionOk) toast.success(t("settings.notionConnectedToast"));
    if (mondayOk) toast.success(t("settings.mondayConnectedToast"));
    if (slackOk) toast.success(t("settings.slackConnectedToast"));
    if (teamsOk) toast.success(t("settings.teamsConnectedToast"));
    if (googleChatOk) toast.success(t("settings.googleChatConnectedToast"));
    if (discordOk) toast.success(t("settings.discordConnectedToast"));
    void refresh();

    params.delete("notion");
    params.delete("monday");
    params.delete("slack");
    params.delete("teams");
    params.delete("google_chat");
    params.delete("discord");
    const qs = params.toString();
    router.replace(qs ? `/settings?${qs}` : "/settings", { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oauthQuery]);

  const apps: Array<{
    provider: AppConnectionSummary["provider"];
    labelKey: TranslationKey;
    descKey: TranslationKey;
    guideHref: string;
    migrateHref: string;
    migrateLabelKey: TranslationKey;
    available: boolean;
    connection?: AppConnectionSummary;
    connectedActions?: Array<
      | { kind: "link"; href: string; labelKey: TranslationKey }
      | { kind: "button"; labelKey: TranslationKey; onClick: () => void }
    >;
    connect: () => void;
    disconnect: () => Promise<void>;
  }> = [
    {
      provider: "notion",
      labelKey: "settings.connectionNotion",
      descKey: "settings.connectionNotionDesc",
      guideHref: "/docs/integrations/notion",
      migrateHref: "/migrate/notion",
      migrateLabelKey: "migrate.notion.menuLabel",
      available: true,
      connection: connections.find((c) => c.provider === "notion"),
      connect: () => connectNotionOAuth("/settings?tab=integrations"),
      disconnect: disconnectNotionConnection,
      connectedActions: [
        { kind: "link", href: "/migrate/notion", labelKey: "settings.connectionSyncProject" },
        { kind: "link", href: "/migrate/notion?mode=contacts", labelKey: "settings.connectionSyncContacts" },
        { kind: "link", href: "/migrate/notion?mode=data", labelKey: "settings.connectionSyncData" },
        {
          kind: "button",
          labelKey: "settings.connectionExtendNotion",
          onClick: () => connectNotionOAuth("/settings?tab=integrations"),
        },
      ],
    },
    {
      provider: "monday",
      labelKey: "settings.connectionMonday",
      descKey: "settings.connectionMondayDesc",
      guideHref: "/docs/integrations/monday",
      migrateHref: "/migrate/monday",
      migrateLabelKey: "migrate.monday.menuLabel",
      available: true,
      connection: connections.find((c) => c.provider === "monday"),
      connect: () => connectMondayOAuth("/settings?tab=integrations"),
      disconnect: disconnectMondayConnection,
      connectedActions: [
        { kind: "link", href: "/migrate/monday?target=project", labelKey: "settings.connectionSyncProject" },
        { kind: "link", href: "/migrate/monday?target=database", labelKey: "settings.connectionSyncData" },
        { kind: "link", href: "/migrate/monday?target=document", labelKey: "settings.connectionSyncNotes" },
        {
          kind: "button",
          labelKey: "settings.connectionReconnectMonday",
          onClick: () => connectMondayOAuth("/settings?tab=integrations"),
        },
      ],
    },
  ];

  return (
    <div className="space-y-4">
      {showHeader && (
        <div>
          <h4 className="text-sm font-semibold text-zinc-800 dark:text-slate-200">{t("settings.connectionsTitle")}</h4>
          <p className="text-xs text-zinc-500 dark:text-slate-400 mt-1">{t("settings.connectionsDesc")}</p>
        </div>
      )}
      {!hasIntegrations && <SoftLockHint tier="small" />}
      {loading ? (
        <div className="flex justify-center py-8">
          <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {apps.map((app) => {
            const connected = app.connection?.status === "connected";
            return (
              <div
                key={app.provider}
                className="bg-white dark:bg-slate-900 rounded-md border border-zinc-200 dark:border-slate-700 p-5 flex flex-col min-h-[180px] hover:shadow-md dark:hover:border-slate-500 transition-[color,background-color,border-color,box-shadow] duration-200"
              >
                <div className="flex items-start gap-3 mb-3">
                  <div className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${integrationIconShell}`}>
                    <span className={`text-sm font-bold tracking-tight ${integrationIconLetter}`}>
                      {app.provider === "notion" ? "N" : "M"}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-zinc-900 dark:text-slate-100">{t(app.labelKey)}</p>
                    <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5 line-clamp-2">{t(app.descKey)}</p>
                    <Link
                      href={app.guideHref}
                      className="inline-block mt-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      {t("settings.viewIntegrationGuide")}
                    </Link>
                    {connected && app.connection?.workspaceName && (
                      <p className="text-[10px] text-zinc-400 dark:text-slate-500 truncate mt-1">
                        {app.connection.workspaceName}
                        {app.connection.connectedAt
                          ? ` · ${new Date(app.connection.connectedAt).toLocaleDateString()}`
                          : ""}
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-auto flex flex-col gap-2 pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        !app.available
                          ? "bg-zinc-100 text-zinc-400 dark:bg-slate-800 dark:text-slate-500"
                          : connected
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                            : "bg-zinc-100 text-zinc-500 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {!app.available
                        ? t("settings.connectionComingSoon")
                        : connected
                          ? t("settings.connectionConnected")
                          : t("settings.connectionNotConnected")}
                    </span>
                    {!hasIntegrations && app.available && <PlanBadge tier="small" />}
                  </div>
                  {app.available && (
                    <div className="flex w-full flex-col gap-2">
                      {!connected && (
                        <Link href={app.migrateHref} className={`${integrationActionBtn} relative z-0 block`}>
                          {t(app.migrateLabelKey)}
                        </Link>
                      )}
                      {connected && app.connectedActions && (
                        <div className="grid grid-cols-1 gap-1.5 w-full">
                          {app.connectedActions.map((action) =>
                            action.kind === "link" ? (
                              <Link
                                key={action.href}
                                href={action.href}
                                className={`${integrationActionBtn} relative z-0 block`}
                              >
                                {t(action.labelKey)}
                              </Link>
                            ) : (
                              <button
                                key={action.labelKey}
                                type="button"
                                onClick={action.onClick}
                                disabled={!hasIntegrations}
                                className={`${integrationSecondaryBtn} relative z-0`}
                              >
                                {t(action.labelKey)}
                              </button>
                            ),
                          )}
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={!hasIntegrations || disconnecting === app.provider}
                        title={!hasIntegrations ? t("planRequired.small") : undefined}
                        onClick={async () => {
                          if (!app.available || !hasIntegrations) return;
                          if (connected) {
                            setDisconnecting(app.provider);
                            try {
                              await app.disconnect();
                              await refresh();
                            } catch (e) {
                              toast.error(e instanceof Error ? e.message : t("toast.genericError"));
                            } finally {
                              setDisconnecting(null);
                            }
                          } else {
                            app.connect();
                          }
                        }}
                        className={
                          connected
                            ? "relative z-0 self-end rounded-md px-3 py-1.5 text-xs font-medium text-zinc-500 dark:text-slate-400 hover:text-zinc-800 dark:hover:text-slate-200 disabled:opacity-50 transition-colors"
                            : `${integrationConnectBtn} relative z-0 disabled:opacity-50`
                        }
                      >
                        {connected ? t("settings.connectionDisconnect") : t("settings.connectionConnect")}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {/* Slack OAuth (Lot 2) — separate from Notion/Monday sync providers */}
          <div className="bg-white dark:bg-slate-900 rounded-md border border-zinc-200 dark:border-slate-700 p-5 flex flex-col min-h-[180px] hover:shadow-md dark:hover:border-slate-500 transition-[color,background-color,border-color,box-shadow] duration-200">
            <div className="flex items-start gap-3 mb-3">
              <div className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${integrationIconShell}`}>
                <span className={`text-sm font-bold tracking-tight ${integrationIconLetter}`}>S</span>
              </div>
              <div className="min-w-0 flex-1">
                <h5 className="text-sm font-semibold text-zinc-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  {t("settings.connectionSlack")}
                  <InfoHint docsHref="/docs/integrations/slack">{t("settings.connectionSlackActionsHint")}</InfoHint>
                </h5>
                <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">{t("settings.connectionSlackDesc")}</p>
                <Link
                  href="/docs/integrations/slack"
                  className="inline-block mt-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  {t("settings.viewIntegrationGuide")}
                </Link>
              </div>
            </div>
            {slackStatus?.connected ? (
              <div className="mt-auto space-y-2">
                <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                  {t("settings.connectionSlackConnected")}
                  {slackStatus.teamName ? ` · ${slackStatus.teamName}` : ""}
                </p>
                {slackStatus.channelName && (
                  <p className="text-xs text-zinc-500 dark:text-slate-400">
                    {t("settings.connectionSlackChannel")}: #{slackStatus.channelName.replace(/^#/, "")}
                  </p>
                )}
                {slackChannels ? (
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label={t("settings.connectionSlackChannel")}
                      disabled={slackChannelBusy}
                      value={slackStatus.channelId ?? ""}
                      onChange={async (e) => {
                        const nextId = e.target.value;
                        if (!nextId) return;
                        const found = slackChannels.find((c) => c.id === nextId);
                        setSlackChannelBusy(true);
                        try {
                          const updated = await updateSlackChannel(nextId, found?.name);
                          setSlackStatus(updated);
                          toast.success(t("settings.connectionSlackChannelUpdated"));
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : t("toast.genericError"));
                        } finally {
                          setSlackChannelBusy(false);
                        }
                      }}
                      className="w-full rounded border border-zinc-300 dark:border-slate-600 px-2 py-1 text-xs text-zinc-900 dark:text-slate-100 dark:bg-slate-800"
                    >
                      <option value="">{t("settings.connectionSlackChangeChannel")}…</option>
                      {slackChannels.map((ch) => (
                        <option key={ch.id} value={ch.id}>
                          #{ch.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!hasIntegrations || slackChannelBusy}
                    onClick={async () => {
                      setSlackChannelBusy(true);
                      try {
                        const list = await listSlackChannels();
                        setSlackChannels(list);
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : t("toast.genericError"));
                      } finally {
                        setSlackChannelBusy(false);
                      }
                    }}
                    className={`${integrationSecondaryBtn} relative z-0`}
                  >
                    {slackChannelBusy ? "…" : t("settings.connectionSlackChangeChannel")}
                  </button>
                )}
                <button
                  type="button"
                  disabled={!hasIntegrations || slackTesting}
                  onClick={async () => {
                    setSlackTesting(true);
                    try {
                      await testSlackConnection();
                      toast.success(t("settings.connectionSlackTestOk"));
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : t("toast.genericError"));
                    } finally {
                      setSlackTesting(false);
                    }
                  }}
                  className={`${integrationSecondaryBtn} relative z-0`}
                >
                  {slackTesting ? "…" : t("settings.connectionSlackTest")}
                </button>
                <button
                  type="button"
                  disabled={!hasIntegrations}
                  onClick={() => connectSlackOAuth("/settings?tab=integrations")}
                  className={`${integrationSecondaryBtn} relative z-0`}
                >
                  {t("settings.connectionSlackReconnect")}
                </button>
                <button
                  type="button"
                  disabled={!hasIntegrations || disconnecting === "slack"}
                  onClick={async () => {
                    setDisconnecting("slack");
                    try {
                      await disconnectSlackConnection();
                      await refresh();
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : t("toast.genericError"));
                    } finally {
                      setDisconnecting(null);
                    }
                  }}
                  className="relative z-0 self-end rounded-md px-3 py-1.5 text-xs font-medium text-zinc-500 dark:text-slate-400 hover:text-zinc-800 dark:hover:text-slate-200 disabled:opacity-50 transition-colors"
                >
                  {t("settings.connectionDisconnect")}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!hasIntegrations}
                title={!hasIntegrations ? t("planRequired.small") : undefined}
                onClick={() => connectSlackOAuth("/settings?tab=integrations")}
                className={`${integrationConnectBtn} relative z-0 mt-auto disabled:opacity-50`}
              >
                {t("settings.connectionConnect")}
              </button>
            )}
          </div>

          {/* Microsoft Teams+ */}
          <div className="bg-white dark:bg-slate-900 rounded-md border border-zinc-200 dark:border-slate-700 p-5 flex flex-col min-h-[180px] hover:shadow-md dark:hover:border-slate-500 transition-[color,background-color,border-color,box-shadow] duration-200">
            <div className="flex items-start gap-3 mb-3">
              <div className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${integrationIconShell}`}>
                <span className={`text-sm font-bold tracking-tight ${integrationIconLetter}`}>T</span>
              </div>
              <div className="min-w-0 flex-1">
                <h5 className="text-sm font-semibold text-zinc-900 dark:text-slate-100">{t("settings.connectionTeams")}</h5>
                <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">{t("settings.connectionTeamsDesc")}</p>
                <div className="flex flex-wrap items-center gap-3 mt-1.5">
                  <Link href="/docs/integrations/teams" className="inline-block text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline">
                    {t("settings.viewIntegrationGuide")}
                  </Link>
                  <a
                    href="/teams-app/wroket-teams-app.zip"
                    download="wroket-teams-app.zip"
                    className="inline-block text-[11px] font-medium text-zinc-600 dark:text-slate-300 hover:underline"
                  >
                    ↓ {t("settings.connectionTeamsDownloadZip")}
                  </a>
                </div>
              </div>
            </div>
            {teamsStatus?.connected ? (
              <div className="mt-auto space-y-2">
                <p className={`text-xs font-medium ${teamsStatus.messagingReady ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>
                  {teamsStatus.messagingReady
                    ? t("settings.connectionTeamsMessagingReady")
                    : t("settings.connectionTeamsConnected")}
                  {teamsStatus.tenantName ? ` · ${teamsStatus.tenantName}` : ""}
                </p>
                {!teamsStatus.messagingReady ? (
                  <p className="text-[11px] text-zinc-500 dark:text-slate-400 leading-snug">
                    {t("settings.connectionTeamsInstallHint")}
                  </p>
                ) : null}
                {teamsStatus.botAppId ? (
                  <a
                    href={`https://teams.microsoft.com/l/chat/0/0?users=28:${encodeURIComponent(teamsStatus.botAppId)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${integrationSecondaryBtn} relative z-0 inline-flex items-center justify-center`}
                  >
                    {t("settings.connectionTeamsOpenBot")}
                  </a>
                ) : null}
                <button type="button" disabled={!hasIntegrations || teamsTesting} onClick={async () => {
                  setTeamsTesting(true);
                  try {
                    await testTeamsConnection();
                    toast.success(t("settings.connectionTeamsTestOk"));
                    const next = await getTeamsStatus().catch(() => null);
                    if (next) setTeamsStatus(next);
                  } catch (e) {
                    toast.error(formatUserFacingError(e, "toast.genericError"));
                  } finally {
                    setTeamsTesting(false);
                  }
                }} className={`${integrationSecondaryBtn} relative z-0`}>
                  {teamsTesting ? "…" : t("settings.connectionTeamsTest")}
                </button>
                <button type="button" disabled={!hasIntegrations} onClick={() => connectTeamsOAuth("/settings?tab=integrations")} className={`${integrationSecondaryBtn} relative z-0`}>
                  {t("settings.connectionTeamsReconnect")}
                </button>
                <button type="button" disabled={!hasIntegrations || disconnecting === "teams"} onClick={async () => {
                  setDisconnecting("teams");
                  try { await disconnectTeamsConnection(); await refresh(); }
                  catch (e) { toast.error(formatUserFacingError(e, "toast.genericError")); }
                  finally { setDisconnecting(null); }
                }} className="relative z-0 self-end rounded-md px-3 py-1.5 text-xs font-medium text-zinc-500 dark:text-slate-400 hover:text-zinc-800 dark:hover:text-slate-200 disabled:opacity-50 transition-colors">
                  {t("settings.connectionDisconnect")}
                </button>
              </div>
            ) : (
              <button type="button" disabled={!hasIntegrations} title={!hasIntegrations ? t("planRequired.small") : undefined} onClick={() => connectTeamsOAuth("/settings?tab=integrations")} className={`${integrationConnectBtn} relative z-0 mt-auto disabled:opacity-50`}>
                {t("settings.connectionConnect")}
              </button>
            )}
          </div>

          {/* Google Chat+ */}
          <div className="bg-white dark:bg-slate-900 rounded-md border border-zinc-200 dark:border-slate-700 p-5 flex flex-col min-h-[180px] hover:shadow-md dark:hover:border-slate-500 transition-[color,background-color,border-color,box-shadow] duration-200">
            <div className="flex items-start gap-3 mb-3">
              <div className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${integrationIconShell}`}>
                <span className={`text-sm font-bold tracking-tight ${integrationIconLetter}`}>G</span>
              </div>
              <div className="min-w-0 flex-1">
                <h5 className="text-sm font-semibold text-zinc-900 dark:text-slate-100">{t("settings.connectionGoogleChat")}</h5>
                <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">{t("settings.connectionGoogleChatDesc")}</p>
                <div className="flex flex-wrap items-center gap-3 mt-1.5">
                  <Link href="/docs/integrations/google-chat" className="inline-block text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline">
                    {t("settings.viewIntegrationGuide")}
                  </Link>
                  <a
                    href="https://chat.google.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-[11px] font-medium text-zinc-600 dark:text-slate-300 hover:underline"
                  >
                    {t("settings.connectionGoogleChatOpen")}
                  </a>
                </div>
              </div>
            </div>
            {googleChatStatus?.connected ? (
              <div className="mt-auto space-y-2">
                <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                  {t("settings.connectionGoogleChatConnected")}
                  {googleChatStatus.spaceDisplayName ? ` · ${googleChatStatus.spaceDisplayName}` : ""}
                </p>
                {googleChatSpaces ? (
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label={t("settings.connectionGoogleChatSpace")}
                      disabled={googleChatSpaceBusy}
                      value={googleChatStatus.spaceName ?? ""}
                      onChange={async (e) => {
                        const nextName = e.target.value;
                        if (!nextName) return;
                        const found = googleChatSpaces.find((s) => s.name === nextName);
                        setGoogleChatSpaceBusy(true);
                        try {
                          const updated = await updateGoogleChatSpace(nextName, found?.displayName);
                          setGoogleChatStatus(updated);
                          if (updated.appMembership && !updated.appMembership.ok) {
                            toast.error(
                              updated.appMembership.hint ||
                                t("settings.connectionGoogleChatAppMembershipFailed"),
                            );
                          } else if (updated.appMembership?.ok && !updated.appMembership.alreadyMember) {
                            toast.success(t("settings.connectionGoogleChatAppAdded"));
                          } else {
                            toast.success(t("settings.connectionGoogleChatSpaceUpdated"));
                          }
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : t("toast.genericError"));
                        } finally {
                          setGoogleChatSpaceBusy(false);
                        }
                      }}
                      className="w-full rounded border border-zinc-300 dark:border-slate-600 px-2 py-1 text-xs text-zinc-900 dark:text-slate-100 dark:bg-slate-800"
                    >
                      <option value="">{t("settings.connectionGoogleChatChangeSpace")}…</option>
                      {googleChatSpaces.map((sp) => (
                        <option key={sp.name} value={sp.name}>
                          {sp.displayName}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!hasIntegrations || googleChatSpaceBusy}
                    onClick={async () => {
                      setGoogleChatSpaceBusy(true);
                      try {
                        const list = await listGoogleChatSpaces();
                        setGoogleChatSpaces(list);
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : t("toast.genericError"));
                      } finally {
                        setGoogleChatSpaceBusy(false);
                      }
                    }}
                    className={`${integrationSecondaryBtn} relative z-0`}
                  >
                    {googleChatSpaceBusy ? "…" : t("settings.connectionGoogleChatChangeSpace")}
                  </button>
                )}
                <button type="button" disabled={!hasIntegrations || googleChatTesting} onClick={async () => {
                  setGoogleChatTesting(true);
                  try { await testGoogleChatConnection(); toast.success(t("settings.connectionGoogleChatTestOk")); }
                  catch (e) { toast.error(e instanceof Error ? e.message : t("toast.genericError")); }
                  finally { setGoogleChatTesting(false); }
                }} className={`${integrationSecondaryBtn} relative z-0`}>
                  {googleChatTesting ? "…" : t("settings.connectionGoogleChatTest")}
                </button>
                <button type="button" disabled={!hasIntegrations} onClick={() => connectGoogleChatOAuth("/settings?tab=integrations")} className={`${integrationSecondaryBtn} relative z-0`}>
                  {t("settings.connectionGoogleChatReconnect")}
                </button>
                <button type="button" disabled={!hasIntegrations || disconnecting === "google-chat"} onClick={async () => {
                  setDisconnecting("google-chat");
                  try { await disconnectGoogleChatConnection(); await refresh(); }
                  catch (e) { toast.error(e instanceof Error ? e.message : t("toast.genericError")); }
                  finally { setDisconnecting(null); }
                }} className="relative z-0 self-end rounded-md px-3 py-1.5 text-xs font-medium text-zinc-500 dark:text-slate-400 hover:text-zinc-800 dark:hover:text-slate-200 disabled:opacity-50 transition-colors">
                  {t("settings.connectionDisconnect")}
                </button>
              </div>
            ) : (
              <button type="button" disabled={!hasIntegrations} title={!hasIntegrations ? t("planRequired.small") : undefined} onClick={() => connectGoogleChatOAuth("/settings?tab=integrations")} className={`${integrationConnectBtn} relative z-0 mt-auto disabled:opacity-50`}>
                {t("settings.connectionConnect")}
              </button>
            )}
          </div>

          {/* Discord+ */}
          <div className="bg-white dark:bg-slate-900 rounded-md border border-zinc-200 dark:border-slate-700 p-5 flex flex-col min-h-[180px] hover:shadow-md dark:hover:border-slate-500 transition-[color,background-color,border-color,box-shadow] duration-200">
            <div className="flex items-start gap-3 mb-3">
              <div className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${integrationIconShell}`}>
                <span className={`text-sm font-bold tracking-tight ${integrationIconLetter}`}>D</span>
              </div>
              <div className="min-w-0 flex-1">
                <h5 className="text-sm font-semibold text-zinc-900 dark:text-slate-100">{t("settings.connectionDiscord")}</h5>
                <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">{t("settings.connectionDiscordDesc")}</p>
                <Link href="/docs/integrations/discord" className="inline-block mt-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline">
                  {t("settings.viewIntegrationGuide")}
                </Link>
              </div>
            </div>
            {discordStatus?.connected ? (
              <div className="mt-auto space-y-2">
                <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                  {t("settings.connectionDiscordConnected")}
                  {discordStatus.guildName ? ` · ${discordStatus.guildName}` : ""}
                </p>
                {discordStatus.channelName && (
                  <p className="text-xs text-zinc-500 dark:text-slate-400">
                    {t("settings.connectionDiscordChannel")}: #{discordStatus.channelName.replace(/^#/, "")}
                  </p>
                )}
                {discordChannels ? (
                  <select
                    aria-label={t("settings.connectionDiscordChannel")}
                    disabled={discordChannelBusy}
                    value={discordStatus.channelId ?? ""}
                    onChange={async (e) => {
                      const nextId = e.target.value;
                      if (!nextId) return;
                      const found = discordChannels.find((c) => c.id === nextId);
                      setDiscordChannelBusy(true);
                      try {
                        const updated = await updateDiscordChannel(nextId, found?.name);
                        setDiscordStatus(updated);
                        toast.success(t("settings.connectionDiscordChannelUpdated"));
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : t("toast.genericError"));
                      } finally {
                        setDiscordChannelBusy(false);
                      }
                    }}
                    className="w-full rounded border border-zinc-300 dark:border-slate-600 px-2 py-1 text-xs text-zinc-900 dark:text-slate-100 dark:bg-slate-800"
                  >
                    <option value="">{t("settings.connectionDiscordChangeChannel")}…</option>
                    {discordChannels.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        #{ch.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <button
                    type="button"
                    disabled={!hasIntegrations || discordChannelBusy}
                    onClick={async () => {
                      setDiscordChannelBusy(true);
                      try {
                        setDiscordChannels(await listDiscordChannels());
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : t("toast.genericError"));
                      } finally {
                        setDiscordChannelBusy(false);
                      }
                    }}
                    className={`${integrationSecondaryBtn} relative z-0`}
                  >
                    {discordChannelBusy ? "…" : t("settings.connectionDiscordChangeChannel")}
                  </button>
                )}
                {discordStatus.linkedDiscordUserId && (
                  <p className="text-xs text-zinc-500 dark:text-slate-400">
                    {t("settings.connectionDiscordLinked")}: {discordStatus.linkedDiscordUserId}
                  </p>
                )}
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={discordLinkInput}
                    onChange={(e) => setDiscordLinkInput(e.target.value)}
                    placeholder={t("settings.connectionDiscordLinkPlaceholder")}
                    className="flex-1 rounded-md border border-zinc-200 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                  />
                  <button type="button" disabled={!hasIntegrations || !discordLinkInput.trim()} onClick={async () => {
                    try {
                      await linkDiscordUserId(discordLinkInput.trim());
                      setDiscordLinkInput("");
                      await refresh();
                      toast.success(t("settings.connectionDiscordLinkOk"));
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : t("toast.genericError"));
                    }
                  }} className={`${integrationSecondaryBtn} relative z-0 !w-auto px-2`}>
                    {t("settings.connectionDiscordLink")}
                  </button>
                </div>
                {discordStatus.linkedDiscordUserId && (
                  <button type="button" disabled={!hasIntegrations} onClick={async () => {
                    try { await unlinkDiscordUserId(); await refresh(); }
                    catch (e) { toast.error(e instanceof Error ? e.message : t("toast.genericError")); }
                  }} className={`${integrationSecondaryBtn} relative z-0`}>
                    {t("settings.connectionDiscordUnlink")}
                  </button>
                )}
                <button type="button" disabled={!hasIntegrations || discordTesting} onClick={async () => {
                  setDiscordTesting(true);
                  try { await testDiscordConnection(); toast.success(t("settings.connectionDiscordTestOk")); }
                  catch (e) { toast.error(e instanceof Error ? e.message : t("toast.genericError")); }
                  finally { setDiscordTesting(false); }
                }} className={`${integrationSecondaryBtn} relative z-0`}>
                  {discordTesting ? "…" : t("settings.connectionDiscordTest")}
                </button>
                <button type="button" disabled={!hasIntegrations} onClick={() => connectDiscordOAuth("/settings?tab=integrations")} className={`${integrationSecondaryBtn} relative z-0`}>
                  {t("settings.connectionDiscordReconnect")}
                </button>
                <button type="button" disabled={!hasIntegrations || disconnecting === "discord"} onClick={async () => {
                  setDisconnecting("discord");
                  try { await disconnectDiscordConnection(); await refresh(); }
                  catch (e) { toast.error(e instanceof Error ? e.message : t("toast.genericError")); }
                  finally { setDisconnecting(null); }
                }} className="relative z-0 self-end rounded-md px-3 py-1.5 text-xs font-medium text-zinc-500 dark:text-slate-400 hover:text-zinc-800 dark:hover:text-slate-200 disabled:opacity-50 transition-colors">
                  {t("settings.connectionDisconnect")}
                </button>
              </div>
            ) : (
              <button type="button" disabled={!hasIntegrations} title={!hasIntegrations ? t("planRequired.small") : undefined} onClick={() => connectDiscordOAuth("/settings?tab=integrations")} className={`${integrationConnectBtn} relative z-0 mt-auto disabled:opacity-50`}>
                {t("settings.connectionConnect")}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

type IntegrationSubSection = "connections" | "data" | "webhooks" | "notifications" | "agents" | "browsers" | null;

function IntegrationsSection({
  hasIntegrations,
  showEarlyBirdUnlock,
  onEarlyBirdEnrolled,
}: {
  hasIntegrations: boolean;
  showEarlyBirdUnlock: boolean;
  onEarlyBirdEnrolled: () => Promise<void>;
}) {
  const { t } = useLocale();
  const { toast } = useToast();
  const router = useRouter();
  const [webhooks, setWebhooks] = useState<WebhookConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [taskImportFile, setTaskImportFile] = useState<File | null>(null);
  const taskImportFileRef = useRef<HTMLInputElement>(null);

  const [deliveryMode, setDeliveryMode] = useState<NotificationDeliveryMode>("none");
  const [deliveryUrl, setDeliveryUrl] = useState("");
  const [savingDelivery, setSavingDelivery] = useState(false);
  const [deliverySaved, setDeliverySaved] = useState(false);

  const [disabledInApp, setDisabledInApp] = useState<NotificationType[]>([]);
  const [disabledOutbound, setDisabledOutbound] = useState<NotificationType[]>([]);
  const [savingTypes, setSavingTypes] = useState(false);
  const [typesSaved, setTypesSaved] = useState(false);

  const [outboundFrequency, setOutboundFrequency] = useState<NotificationOutboundFrequency>("immediate");
  const [digestHour, setDigestHour] = useState(8);
  const [savingFreq, setSavingFreq] = useState(false);
  const [freqSaved, setFreqSaved] = useState(false);

  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [platform, setPlatform] = useState<WebhookPlatform>("slack");
  const [events, setEvents] = useState<WebhookEvent[]>(["task_assigned", "task_completed"]);
  const [projectIdsText, setProjectIdsText] = useState("");
  const [teamIdsText, setTeamIdsText] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ id: string; ok: boolean } | null>(null);

  const searchParams = useSearchParams();
  const [activeSubSection, setActiveSubSection] = useState<IntegrationSubSection>(null);
  const [connections, setConnections] = useState<AppConnectionSummary[]>([]);
  const [oauthChatReady, setOauthChatReady] = useState<{
    slack: boolean;
    teams: boolean;
    google_chat: boolean;
    discord: boolean;
  }>({ slack: false, teams: false, google_chat: false, discord: false });

  useEffect(() => {
    if (
      searchParams.get("notion") === "connected" ||
      searchParams.get("monday") === "connected" ||
      searchParams.get("slack") === "connected" ||
      searchParams.get("teams") === "connected" ||
      searchParams.get("google_chat") === "connected" ||
      searchParams.get("discord") === "connected"
    ) {
      setActiveSubSection("connections");
    }
    const section = searchParams.get("section");
    if (
      section === "connections" ||
      section === "data" ||
      section === "webhooks" ||
      section === "notifications" ||
      section === "agents"
    ) {
      setActiveSubSection(section);
    }
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await getMe();
        if (!cancelled) {
          setDeliveryMode(me.notificationDeliveryMode ?? "none");
          setDeliveryUrl(me.notificationDeliveryWebhookUrl ?? "");
          setDisabledInApp((me.notificationTypesDisabledInApp ?? []) as NotificationType[]);
          setDisabledOutbound((me.notificationTypesDisabledOutbound ?? []) as NotificationType[]);
          setOutboundFrequency(me.notificationOutboundFrequency ?? "immediate");
          setDigestHour(me.notificationDigestHour ?? 8);
        }
        if (hasIntegrations) {
          const [list, conns, slack, teams, gchat, discord] = await Promise.all([
            getWebhooks(),
            getConnections(),
            getSlackStatus().catch(() => null),
            getTeamsStatus().catch(() => null),
            getGoogleChatStatus().catch(() => null),
            getDiscordStatus().catch(() => null),
          ]);
          if (!cancelled) {
            setWebhooks(list);
            setConnections(conns);
            setOauthChatReady({
              slack: Boolean(slack?.connected && slack.channelId),
              teams: Boolean(teams?.connected),
              google_chat: Boolean(
                gchat?.connected && gchat.spaceName && gchat.spaceName !== "spaces/unknown",
              ),
              discord: Boolean(discord?.connected),
            });
          }
        }
      } catch { /* ignore */ }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [hasIntegrations]);

  const handleSaveDelivery = async () => {
    setSavingDelivery(true);
    setDeliverySaved(false);
    try {
      await updateProfile({
        notificationDeliveryMode: deliveryMode,
        notificationDeliveryWebhookUrl:
          deliveryMode === "slack" || deliveryMode === "teams" || deliveryMode === "google_chat"
            ? deliveryUrl.trim()
            : null,
      });
      setDeliverySaved(true);
      setTimeout(() => setDeliverySaved(false), 4000);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("toast.genericError"));
    } finally {
      setSavingDelivery(false);
    }
  };

  const handleSaveTypes = async () => {
    setSavingTypes(true);
    setTypesSaved(false);
    try {
      await updateProfile({
        notificationTypesDisabledInApp: disabledInApp,
        ...(hasIntegrations ? { notificationTypesDisabledOutbound: disabledOutbound } : {}),
      });
      setTypesSaved(true);
      setTimeout(() => setTypesSaved(false), 4000);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("toast.genericError"));
    } finally {
      setSavingTypes(false);
    }
  };

  const handleSaveFrequency = async () => {
    setSavingFreq(true);
    setFreqSaved(false);
    try {
      await updateProfile({
        notificationOutboundFrequency: outboundFrequency,
        notificationDigestHour: digestHour,
      });
      setFreqSaved(true);
      setTimeout(() => setFreqSaved(false), 4000);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("toast.genericError"));
    } finally {
      setSavingFreq(false);
    }
  };

  const toggleInApp = (type: NotificationType) => {
    setDisabledInApp((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  const toggleOutbound = (type: NotificationType) => {
    setDisabledOutbound((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  const resetForm = () => {
    setEditId(undefined);
    setLabel("");
    setUrl("");
    setPlatform("slack");
    setEvents(["task_assigned", "task_completed"]);
    setProjectIdsText("");
    setTeamIdsText("");
    setShowForm(false);
  };

  const openEdit = (wh: WebhookConfig) => {
    setEditId(wh.id);
    setLabel(wh.label);
    setUrl(wh.url);
    setPlatform(wh.platform);
    setEvents([...wh.events]);
    setProjectIdsText((wh.projectIds ?? []).join(", "));
    setTeamIdsText((wh.teamIds ?? []).join(", "));
    setShowForm(true);
  };

  const toggleEvent = (ev: WebhookEvent) => {
    setEvents((prev) =>
      prev.includes(ev) ? prev.filter((e) => e !== ev) : [...prev, ev]
    );
  };

  const handleSave = async () => {
    if (!url.trim()) return;
    setSaving(true);
    try {
      const parseIds = (raw: string) =>
        raw
          .split(/[,;\s]+/)
          .map((s) => s.trim())
          .filter(Boolean);
      const saved = await saveWebhook({
        id: editId,
        label: label.trim() || "Webhook",
        url: url.trim(),
        platform,
        events,
        enabled: true,
        projectIds: parseIds(projectIdsText),
        teamIds: parseIds(teamIdsText),
      });
      if (editId) {
        setWebhooks((prev) => prev.map((w) => w.id === editId ? saved : w));
      } else {
        setWebhooks((prev) => [...prev, saved]);
      }
      resetForm();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("toast.genericError"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteWebhookApi(id);
      setWebhooks((prev) => prev.filter((w) => w.id !== id));
    } catch { /* ignore */ }
  };

  const handleToggle = async (wh: WebhookConfig) => {
    try {
      const updated = await saveWebhook({ ...wh, enabled: !wh.enabled });
      setWebhooks((prev) => prev.map((w) => w.id === wh.id ? updated : w));
    } catch { /* ignore */ }
  };

  const handleTest = async (wh: WebhookConfig) => {
    setTesting(wh.id);
    setTestResult(null);
    try {
      const ok = await testWebhookApi(wh.url, wh.platform, wh.id);
      setTestResult({ id: wh.id, ok });
      const list = await getWebhooks();
      setWebhooks(list);
    } catch {
      setTestResult({ id: wh.id, ok: false });
    } finally {
      setTesting(null);
      setTimeout(() => setTestResult(null), 4000);
    }
  };

  const webhookHealthBadge = (wh: WebhookConfig) => {
    const inBackoff = wh.backoffUntil && new Date(wh.backoffUntil).getTime() > Date.now();
    if (inBackoff) {
      return (
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
          {t("settings.webhookHealthBackoff")}
        </span>
      );
    }
    if (wh.lastStatus === "ok") {
      return (
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" title={wh.lastDeliveryAt}>
          {t("settings.webhookHealthOk")}
        </span>
      );
    }
    if (wh.lastStatus === "error") {
      return (
        <span
          className="text-[10px] font-semibold px-2 py-0.5 rounded bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
          title={wh.lastError ?? wh.lastDeliveryAt}
        >
          {t("settings.webhookHealthError")}
          {wh.lastStatusCode ? ` (${wh.lastStatusCode})` : ""}
        </span>
      );
    }
    return (
      <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-zinc-100 text-zinc-400 dark:bg-slate-800 dark:text-slate-500">
        {t("settings.webhookHealthNever")}
      </span>
    );
  };

  const inputCls = "w-full rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm text-zinc-900 dark:text-slate-100 dark:bg-slate-800 focus:border-slate-700 dark:focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-700 dark:focus:ring-slate-400";

  const platformIcon = (p: WebhookPlatform) => {
    switch (p) {
      case "slack": return "💬";
      case "discord": return "🎮";
      case "teams": return "💼";
      case "google_chat": return "💬";
      default: return "🔗";
    }
  };

  const deliveryRadios: { mode: NotificationDeliveryMode; tKey: TranslationKey }[] = [
    { mode: "none", tKey: "settings.deliveryNone" },
    { mode: "email", tKey: "settings.deliveryEmail" },
    { mode: "slack", tKey: "settings.deliverySlack" },
    { mode: "teams", tKey: "settings.deliveryTeams" },
    { mode: "google_chat", tKey: "settings.deliveryGoogleChat" },
  ];

  const sectionCardCls =
    "rounded-lg border border-zinc-200 dark:border-slate-700 bg-zinc-50 dark:bg-slate-800/50 p-5 space-y-4";
  const saveBtnCls =
    "rounded bg-emerald-600 dark:bg-emerald-700 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 dark:hover:bg-emerald-600 disabled:opacity-60 transition-colors shadow-sm";

  const deliveryBlock = (
    <div className="rounded-md border border-zinc-200 dark:border-slate-700 p-4 space-y-4 bg-zinc-50/50 dark:bg-slate-800/30">
      <div>
        <h4 className="text-sm font-semibold text-zinc-800 dark:text-slate-200">{t("settings.notificationDeliveryTitle")}</h4>
        <p className="text-xs text-zinc-500 dark:text-slate-400 mt-1">{t("settings.notificationDeliveryDesc")}</p>
      </div>
      <div className="space-y-2">
        {deliveryRadios.map(({ mode, tKey }) => (
          <label key={mode} className={`flex items-start gap-2 ${hasIntegrations ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}>
            <input
              type="radio"
              name="notification-delivery"
              checked={deliveryMode === mode}
              onChange={() => setDeliveryMode(mode)}
              disabled={!hasIntegrations}
              className="mt-1"
            />
            <span className="text-sm text-zinc-800 dark:text-slate-200">{t(tKey)}</span>
          </label>
        ))}
      </div>
      {(deliveryMode === "slack" || deliveryMode === "teams" || deliveryMode === "google_chat") && (
        <div className="space-y-1.5">
          {oauthChatReady[deliveryMode] && (
            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
              ✓ {t("settings.deliveryOAuthActiveHint")}
            </p>
          )}
          <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.deliveryWebhookUrl")}</label>
          <input
            type="url"
            value={deliveryUrl}
            onChange={(e) => setDeliveryUrl(e.target.value)}
            disabled={!hasIntegrations}
            placeholder={
              deliveryMode === "slack"
                ? "https://hooks.slack.com/services/…"
                : deliveryMode === "teams"
                  ? "https://…webhook.office.com/…"
                  : "https://chat.googleapis.com/v1/spaces/…/messages?key=…"
            }
            className={inputCls}
          />
        </div>
      )}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => void handleSaveDelivery()}
          disabled={
            !hasIntegrations
            || savingDelivery
            || (
              (deliveryMode === "slack" || deliveryMode === "teams" || deliveryMode === "google_chat")
              && !deliveryUrl.trim()
              && !oauthChatReady[deliveryMode]
            )
          }
          className="rounded bg-emerald-600 dark:bg-emerald-500 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 dark:hover:bg-emerald-400 disabled:opacity-50"
        >
          {savingDelivery ? t("settings.saving") : t("settings.deliverySave")}
        </button>
        {deliverySaved && <span className="text-xs text-emerald-600 dark:text-emerald-400">{t("settings.deliverySaved")}</span>}
      </div>
    </div>
  );

  const frequencyBlock = (
    <div className="rounded-md border border-zinc-200 dark:border-slate-700 p-4 space-y-4 bg-zinc-50/50 dark:bg-slate-800/30">
      <div>
        <h4 className="text-sm font-semibold text-zinc-800 dark:text-slate-200">{t("settings.notifFrequencyTitle")}</h4>
        <p className="text-xs text-zinc-500 dark:text-slate-400 mt-1">{t("settings.notifFrequencyDesc")}</p>
      </div>
      <div className="space-y-2">
        {(["immediate", "hourly_digest", "daily_digest"] as NotificationOutboundFrequency[]).map((freq) => (
          <label key={freq} className={`flex items-center gap-2 ${hasIntegrations ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}>
            <input
              type="radio"
              name="notif-frequency"
              checked={outboundFrequency === freq}
              onChange={() => setOutboundFrequency(freq)}
              disabled={!hasIntegrations}
            />
            <span className="text-sm text-zinc-800 dark:text-slate-200">
              {freq === "immediate" ? t("settings.freqImmediate") : freq === "hourly_digest" ? t("settings.freqHourly") : t("settings.freqDaily")}
            </span>
          </label>
        ))}
      </div>
      {outboundFrequency === "daily_digest" && (
        <div className="flex items-center gap-3 mt-1">
          <label className="text-xs text-zinc-500 dark:text-slate-400 shrink-0">{t("settings.freqDailyHour")}</label>
          <input
            type="number"
            min={0}
            max={23}
            value={digestHour}
            onChange={(e) => setDigestHour(Math.max(0, Math.min(23, Number(e.target.value))))}
            disabled={!hasIntegrations}
            className="w-20 rounded border border-zinc-300 dark:border-slate-600 px-2 py-1 text-sm text-zinc-900 dark:text-slate-100 dark:bg-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-700 dark:focus:ring-slate-400"
          />
          <span className="text-xs text-zinc-400 dark:text-slate-500">h</span>
        </div>
      )}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => void handleSaveFrequency()}
          disabled={!hasIntegrations || savingFreq}
          className="rounded bg-emerald-600 dark:bg-emerald-500 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 dark:hover:bg-emerald-400 disabled:opacity-50"
        >
          {savingFreq ? t("settings.saving") : t("settings.freqSave")}
        </button>
        {freqSaved && <span className="text-xs text-emerald-600 dark:text-emerald-400">{t("settings.freqSaved")}</span>}
      </div>
    </div>
  );

  /** Hub badge: Notion/Monday pull sync + chat OAuth (Slack/Teams/Chat/Discord). */
  const connectedAppsCount =
    connections.filter((c) => c.status === "connected").length +
    (oauthChatReady.slack ? 1 : 0) +
    (oauthChatReady.teams ? 1 : 0) +
    (oauthChatReady.google_chat ? 1 : 0) +
    (oauthChatReady.discord ? 1 : 0);
  const deliverySummary = deliveryRadios.find((d) => d.mode === deliveryMode);

  const advancedWebhooksPanel = (
    <SoftLock locked={!hasIntegrations} tier="small">
      {!hasIntegrations ? (
        <>
          <EmptyState title={t("settings.webhookNone")} hint={t("settings.webhookNoneHint")} />
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-2 rounded-md border border-dashed border-zinc-300 dark:border-slate-600 px-4 py-2.5 text-sm font-medium text-zinc-600 dark:text-slate-400 w-full justify-center cursor-not-allowed"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            {t("settings.webhookAdd")}
          </button>
        </>
      ) : loading ? (
        <div className="flex justify-center py-8">
          <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
    <>
      {webhooks.length === 0 && !showForm && (
        <EmptyState title={t("settings.webhookNone")} hint={t("settings.webhookNoneHint")} />
      )}
      {webhooks.length > 0 && (
        <div className="space-y-3">
          {webhooks.map((wh) => (
            <div key={wh.id} className="group rounded-md border border-zinc-200 dark:border-slate-700 p-4">
              <div className="flex items-center gap-3">
                <span className="text-lg">{platformIcon(wh.platform)}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-zinc-900 dark:text-slate-100 truncate">{wh.label}</p>
                  <p className="text-[10px] text-zinc-400 dark:text-slate-500 truncate">{wh.url}</p>
                </div>
                {webhookHealthBadge(wh)}
                <button
                  type="button"
                  onClick={() => handleToggle(wh)}
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded transition-colors ${
                    wh.enabled
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                      : "bg-zinc-100 text-zinc-400 dark:bg-slate-800 dark:text-slate-500"
                  }`}
                >
                  {wh.enabled ? t("settings.webhookEnabled") : t("settings.webhookDisabled")}
                </button>
                <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => handleTest(wh)}
                    disabled={testing === wh.id}
                    className="rounded px-2.5 py-1 text-[11px] font-medium border border-zinc-300 dark:border-slate-600 text-zinc-600 dark:text-slate-400 hover:bg-zinc-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
                  >
                    {testing === wh.id ? "…" : t("settings.webhookTest")}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(wh)}
                    className="rounded p-1.5 text-zinc-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-zinc-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(wh.id)}
                    className="rounded p-1.5 text-zinc-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-zinc-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1 mt-2">
                {wh.events.map((ev) => {
                  const evMeta = ALL_EVENTS.find((e) => e.key === ev);
                  return (
                    <span key={ev} className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-slate-800 text-zinc-500 dark:text-slate-400">
                      {evMeta ? t(evMeta.tKey) : ev}
                    </span>
                  );
                })}
              </div>
              {testResult?.id === wh.id && (
                <p className={`text-xs mt-2 font-medium ${testResult.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                  {testResult.ok ? t("settings.webhookTestOk") : t("settings.webhookTestFail")}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
      {showForm ? (
        <div className="rounded-md border border-zinc-200 dark:border-slate-700 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.webhookLabel")}</label>
              <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t("settings.webhookLabelPlaceholder")} className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.webhookPlatform")}</label>
              <select value={platform} onChange={(e) => setPlatform(e.target.value as WebhookPlatform)} className={inputCls}>
                {PLATFORMS.map((p) => (
                  <option key={p.key} value={p.key}>{p.label}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.webhookUrl")}</label>
            <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder={t("settings.webhookUrlPlaceholder")} className={inputCls} />
          </div>
          <div>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">
              {t("settings.webhookProjectIds")}
              <InfoHint>{t("settings.webhookProjectIdsHint")}</InfoHint>
            </label>
            <input
              type="text"
              value={projectIdsText}
              onChange={(e) => setProjectIdsText(e.target.value)}
              placeholder="proj_…, …"
              className={inputCls}
            />
          </div>
          <div>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">
              {t("settings.webhookTeamIds")}
              <InfoHint>{t("settings.webhookTeamIdsHint")}</InfoHint>
            </label>
            <input
              type="text"
              value={teamIdsText}
              onChange={(e) => setTeamIdsText(e.target.value)}
              placeholder="team_…, …"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-2">{t("settings.webhookEvents")}</label>
            <div className="flex flex-wrap gap-2">
              {ALL_EVENTS.map((ev) => {
                const active = events.includes(ev.key);
                return (
                  <button
                    key={ev.key}
                    type="button"
                    onClick={() => toggleEvent(ev.key)}
                    className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                      active
                        ? "bg-emerald-600 text-white dark:bg-emerald-500"
                        : "border border-zinc-300 dark:border-slate-600 text-zinc-500 dark:text-slate-400 hover:bg-zinc-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    {t(ev.tKey)}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !url.trim()}
              className="rounded bg-emerald-600 dark:bg-emerald-500 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 dark:hover:bg-emerald-400 disabled:opacity-60 transition-colors"
            >
              {saving ? t("settings.saving") : t("settings.save")}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="rounded border border-zinc-200 dark:border-slate-600 px-4 py-2 text-sm font-medium text-zinc-600 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors"
            >
              {t("teams.cancel")}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => { resetForm(); setShowForm(true); }}
          className="inline-flex items-center gap-2 rounded-md border border-dashed border-zinc-300 dark:border-slate-600 px-4 py-2.5 text-sm font-medium text-zinc-600 dark:text-slate-400 hover:bg-zinc-50 dark:hover:bg-slate-800 hover:border-zinc-400 dark:hover:border-slate-500 transition-colors w-full justify-center"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          {t("settings.webhookAdd")}
        </button>
      )}
    </>
      )}
    </SoftLock>
  );

  const hubCards: Array<{
    key: Exclude<IntegrationSubSection, null>;
    titleKey: TranslationKey;
    descKey: TranslationKey;
    iconBg: string;
    icon: ReactNode;
    badge: string;
  }> = [
    {
      key: "connections",
      titleKey: "settings.integrationsCardConnections",
      descKey: "settings.integrationsCardConnectionsDesc",
      iconBg: "bg-slate-100 dark:bg-slate-800",
      icon: (
        <svg className="w-6 h-6 text-slate-600 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
        </svg>
      ),
      badge: hasIntegrations
        ? t("settings.integrationsConnectedCount").replace("{count}", String(connectedAppsCount))
        : "Small teams+",
    },
    {
      key: "data",
      titleKey: "settings.integrationsCardData",
      descKey: "settings.integrationsCardDataDesc",
      iconBg: "bg-emerald-100 dark:bg-emerald-900/30",
      icon: (
        <svg className="w-6 h-6 text-emerald-700 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
        </svg>
      ),
      badge: t("settings.integrationsCardDataBadge"),
    },
    {
      key: "webhooks",
      titleKey: "settings.integrationsCardWebhooks",
      descKey: "settings.integrationsCardWebhooksDesc",
      iconBg: "bg-amber-100 dark:bg-amber-900/30",
      icon: (
        <svg className="w-6 h-6 text-amber-700 dark:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" />
        </svg>
      ),
      badge: !hasIntegrations
        ? "Small teams+"
        : webhooks.length > 0
          ? t("settings.integrationsWebhookCount").replace("{count}", String(webhooks.length))
          : t("settings.integrationsNoWebhooks"),
    },
    {
      key: "notifications",
      titleKey: "settings.integrationsCardNotifications",
      descKey: "settings.integrationsCardNotificationsDesc",
      iconBg: "bg-blue-100 dark:bg-blue-900/30",
      icon: (
        <svg className="w-6 h-6 text-blue-600 dark:text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
      ),
      badge: deliverySummary ? t(deliverySummary.tKey) : t("settings.deliveryNone"),
    },
    {
      key: "agents",
      titleKey: "settings.integrationsCardAgents",
      descKey: "settings.integrationsCardAgentsDesc",
      iconBg: "bg-violet-100 dark:bg-violet-900/30",
      icon: (
        <svg className="w-6 h-6 text-violet-700 dark:text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
      badge: t("settings.integrationsCardAgentsBadge"),
    },
    {
      key: "browsers",
      titleKey: "settings.integrationsCardBrowsers",
      descKey: "settings.integrationsCardBrowsersDesc",
      iconBg: "bg-sky-100 dark:bg-sky-900/30",
      icon: (
        <svg className="w-6 h-6 text-sky-700 dark:text-sky-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9 9 0 100-18 9 9 0 000 18z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.6 9h16.8M3.6 15h16.8M12 3a14.5 14.5 0 010 18M12 3a14.5 14.5 0 000 18" />
        </svg>
      ),
      badge: t("settings.integrationsCardBrowsersBadge"),
    },
  ];

  const subSectionTitle: Record<Exclude<IntegrationSubSection, null>, TranslationKey> = {
    connections: "settings.integrationsCardConnections",
    data: "settings.integrationsCardData",
    webhooks: "settings.integrationsCardWebhooks",
    notifications: "settings.integrationsCardNotifications",
    agents: "settings.integrationsCardAgents",
    browsers: "settings.integrationsCardBrowsers",
  };

  const subSectionDesc: Record<Exclude<IntegrationSubSection, null>, TranslationKey> = {
    connections: "settings.integrationsCardConnectionsDesc",
    data: "settings.integrationsCardDataDesc",
    webhooks: "settings.integrationsCardWebhooksDesc",
    notifications: "settings.integrationsCardNotificationsDesc",
    agents: "settings.integrationsCardAgentsDesc",
    browsers: "settings.integrationsCardBrowsersDesc",
  };

  return (
    <div className="space-y-6">
      {!activeSubSection ? (
        <>
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-slate-100">{t("settings.integrationsTitle")}</h3>
                <p className="text-sm text-zinc-500 dark:text-slate-400 mt-1">{t("settings.integrationsHubDesc")}</p>
              </div>
              <Link
                href="/docs"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/25 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 transition-colors shrink-0"
              >
                {t("nav.documentation")}
              </Link>
            </div>
          </div>
          {!hasIntegrations && showEarlyBirdUnlock && (
            <EarlyBirdUnlockCard variant="banner" onEnrolled={onEarlyBirdEnrolled} />
          )}
          {!hasIntegrations && (
            <SoftLockHint
              tier="small"
              className="rounded-lg border border-zinc-200 dark:border-slate-700 bg-zinc-50/80 dark:bg-slate-800/40 px-3 py-2"
            />
          )}
          {loading ? (
            <div className="flex justify-center py-16">
              <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {hubCards.map((card) => (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => setActiveSubSection(card.key)}
                  className="text-left bg-white dark:bg-slate-900 rounded-md border border-zinc-200 dark:border-slate-700 p-5 cursor-pointer hover:shadow-md dark:hover:border-slate-500 transition-[color,background-color,border-color,box-shadow] duration-200 group min-h-[140px] flex flex-col"
                >
                  <div className="flex items-center gap-3 mb-3">
                    <div className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${card.iconBg}`}>
                      {card.icon}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-900 dark:text-slate-100 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors">
                        {t(card.titleKey)}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5 line-clamp-2">{t(card.descKey)}</p>
                    </div>
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 dark:bg-slate-800 dark:text-slate-400 truncate max-w-[85%]">
                      {card.badge}
                    </span>
                    <svg className="w-4 h-4 text-zinc-300 dark:text-slate-600 group-hover:text-zinc-500 dark:group-hover:text-slate-400 transition-colors shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => { setActiveSubSection(null); resetForm(); }}
              className="rounded-md p-2 text-zinc-400 hover:text-zinc-600 dark:text-slate-500 dark:hover:text-slate-300 hover:bg-zinc-100 dark:hover:bg-slate-800 transition-colors"
              aria-label={t("projects.backToList")}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div>
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-slate-100">{t(subSectionTitle[activeSubSection])}</h3>
              <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">{t(subSectionDesc[activeSubSection])}</p>
            </div>
          </div>

          {activeSubSection === "connections" && (
            <ConnectedAppsBlock hasIntegrations={hasIntegrations} showHeader={false} />
          )}

          {activeSubSection === "data" && (
            <div className="space-y-4">
              <InfoHint>
                <p>{t("settings.integrationsDataHint")}</p>
                <p className="mt-1.5">{t("import.templatesShortHint")}</p>
              </InfoHint>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadTaskImportTemplateCsv()}
                  className="text-xs font-medium text-slate-700 dark:text-slate-300 rounded border border-zinc-200 dark:border-slate-600 px-2.5 py-1.5 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {t("import.sampleTasksCsv")}
                </button>
                <button
                  type="button"
                  onClick={() => downloadTaskImportTemplateJson()}
                  className="text-xs font-medium text-slate-700 dark:text-slate-300 rounded border border-zinc-200 dark:border-slate-600 px-2.5 py-1.5 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {t("import.sampleTasksJson")}
                </button>
                <button
                  type="button"
                  onClick={() => downloadProjectImportTemplateCsv()}
                  className="text-xs font-medium text-slate-700 dark:text-slate-300 rounded border border-zinc-200 dark:border-slate-600 px-2.5 py-1.5 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {t("import.sampleProjectCsv")}
                </button>
              </div>
              <input
                ref={taskImportFileRef}
                type="file"
                accept=".csv,.json,application/json,text/csv,text/plain"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (taskImportFileRef.current) taskImportFileRef.current.value = "";
                  if (file) setTaskImportFile(file);
                }}
              />
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => taskImportFileRef.current?.click()}
                  className="w-full text-left rounded-lg border border-zinc-200 dark:border-slate-600 px-4 py-3 text-sm font-medium text-zinc-800 dark:text-slate-200 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {t("import.tasksTitle")}
                </button>
                <button
                  type="button"
                  onClick={() => router.push("/projects/import")}
                  className="w-full text-left rounded-lg border border-zinc-200 dark:border-slate-600 px-4 py-3 text-sm font-medium text-zinc-800 dark:text-slate-200 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {t("dashboard.importChooseProject")}
                </button>
              </div>
              <TaskImportModal
                file={taskImportFile}
                open={taskImportFile !== null}
                onClose={() => setTaskImportFile(null)}
                onSuccess={() => setTaskImportFile(null)}
              />
            </div>
          )}

          {activeSubSection === "webhooks" && (
            <div className="space-y-6">
              <AutomationSettingsBlock sectionCardCls={sectionCardCls} saveBtnCls={saveBtnCls} />
              <div className="space-y-4">
                <div>
                  <h4 className="text-sm font-semibold text-zinc-800 dark:text-slate-200">{t("settings.webhooksAdvancedTitle")}</h4>
                  <p className="text-xs text-zinc-500 dark:text-slate-400 mt-1">{t("settings.integrationsCardWebhooksDesc")}</p>
                </div>
                {advancedWebhooksPanel}
              </div>
            </div>
          )}

          {activeSubSection === "notifications" && (
            <div className="space-y-6">
              <WebPushSettingsBlock />
              <div className="rounded-md border border-zinc-200 dark:border-slate-700 p-4 space-y-4 bg-zinc-50/50 dark:bg-slate-800/30">
                <div>
                  <h4 className="text-sm font-semibold text-zinc-800 dark:text-slate-200">{t("settings.notifTypesTitle")}</h4>
                  <p className="text-xs text-zinc-500 dark:text-slate-400 mt-1">{t("settings.notifTypesDesc")}</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        <th className="text-left text-xs font-medium text-zinc-500 dark:text-slate-400 pb-2 pr-4">{t("settings.webhookEvents")}</th>
                        <th className="text-center text-xs font-medium text-zinc-500 dark:text-slate-400 pb-2 px-3 w-20">{t("settings.notifColInApp")}</th>
                        <th className="text-center text-xs font-medium text-zinc-500 dark:text-slate-400 pb-2 px-3 w-20">
                          {t("settings.notifColOutbound")}
                          {!hasIntegrations && (
                            <span className="block font-normal text-[10px] text-zinc-400 dark:text-slate-500 mt-0.5" title={t("settings.notifColOutboundLocked")}>
                              Small teams
                            </span>
                          )}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-slate-700/50">
                      {ALL_EVENTS.map(({ key, tKey }) => {
                        const inAppEnabled = !disabledInApp.includes(key as NotificationType);
                        const outboundEnabled = !disabledOutbound.includes(key as NotificationType);
                        return (
                          <tr key={key}>
                            <td className="py-2 pr-4 text-zinc-800 dark:text-slate-200">{t(tKey)}</td>
                            <td className="py-2 px-3 text-center">
                              <input type="checkbox" checked={inAppEnabled} onChange={() => toggleInApp(key as NotificationType)} className="accent-emerald-600" />
                            </td>
                            <td className="py-2 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={outboundEnabled}
                                disabled={!hasIntegrations || !inAppEnabled}
                                title={!hasIntegrations ? t("settings.notifColOutboundLocked") : undefined}
                                onChange={() => toggleOutbound(key as NotificationType)}
                                className="accent-emerald-600 disabled:opacity-40"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {!hasIntegrations && (
                  <p className="text-xs text-zinc-500 dark:text-slate-400">{t("settings.notifColOutboundLocked")}</p>
                )}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleSaveTypes()}
                    disabled={savingTypes}
                    className="rounded bg-emerald-600 dark:bg-emerald-500 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 dark:hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {savingTypes ? t("settings.saving") : t("settings.notifTypesSave")}
                  </button>
                  {typesSaved && <span className="text-xs text-emerald-600 dark:text-emerald-400">{t("settings.notifTypesSaved")}</span>}
                </div>
              </div>
              <SoftLock locked={!hasIntegrations} tier="small">
                {deliveryBlock}
              </SoftLock>
              <SoftLock locked={!hasIntegrations} tier="small">
                {frequencyBlock}
              </SoftLock>
            </div>
          )}

          {activeSubSection === "agents" && <AgentConnectPanel />}
          {activeSubSection === "browsers" && <BrowsersConnectPanel />}
        </>
      )}
    </div>
  );
}

function ChangePasswordForm() {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const inputCls = "w-full rounded border border-zinc-300 dark:border-slate-600 px-3 py-2 text-sm text-zinc-900 dark:text-slate-100 dark:bg-slate-800 focus:border-slate-700 dark:focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-700 dark:focus:ring-slate-400";

  const handleSubmit = async () => {
    setError(null);
    if (next !== confirm) { setError(t("settings.passwordMismatch")); return; }
    setSaving(true);
    try {
      await changePasswordApi(current, next);
      setSuccess(true);
      setCurrent(""); setNext(""); setConfirm("");
      setTimeout(() => { setSuccess(false); setOpen(false); }, 2000);
    } catch (err) {
      setError(formatUserFacingError(err, "toast.genericError"));
    } finally { setSaving(false); }
  };

  if (!open) {
    return (
      <div>
        <label className="block text-xs font-medium text-zinc-500 dark:text-slate-400 mb-1">{t("settings.password")}</label>
        <button type="button" onClick={() => setOpen(true)} className="rounded border border-zinc-300 dark:border-slate-600 px-4 py-2 text-sm text-zinc-600 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors">
          {t("settings.changePassword")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3 p-4 bg-zinc-50 dark:bg-slate-800/50 rounded-md border border-zinc-200 dark:border-slate-700">
      <h4 className="text-sm font-medium text-zinc-900 dark:text-slate-100">{t("settings.passwordTitle")}</h4>
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      {success && <p className="text-xs text-emerald-600 dark:text-emerald-400">{t("settings.passwordChanged")}</p>}
      <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder={t("settings.currentPassword")} className={inputCls} />
      <input type="password" value={next} onChange={(e) => setNext(e.target.value)} placeholder={t("settings.newPassword")} className={inputCls} />
      <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={t("settings.confirmPassword")} className={inputCls} />
      <div className="flex gap-2">
        <button type="button" onClick={handleSubmit} disabled={saving || !current || !next || !confirm}
          className="rounded bg-emerald-600 dark:bg-emerald-500 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 dark:hover:bg-emerald-400 disabled:opacity-60 transition-colors">
          {t("settings.passwordChange")}
        </button>
        <button type="button" onClick={() => { setOpen(false); setError(null); }}
          className="rounded border border-zinc-300 dark:border-slate-600 px-4 py-2 text-sm text-zinc-600 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors">
          {t("cancel")}
        </button>
      </div>
    </div>
  );
}

const ACTION_LABELS: Record<string, { fr: string; en: string }> = {
  create: { fr: "Création", en: "Created" },
  update: { fr: "Modification", en: "Updated" },
  delete: { fr: "Suppression", en: "Deleted" },
  complete: { fr: "Complétée", en: "Completed" },
  cancel: { fr: "Annulée", en: "Cancelled" },
  assign: { fr: "Assignée", en: "Assigned" },
  comment: { fr: "Commentaire", en: "Comment" },
  login: { fr: "Connexion", en: "Login" },
};

const ENTITY_ICONS: Record<string, string> = {
  todo: "📋", project: "📁", team: "👥", note: "📝", comment: "💬", user: "👤",
};

const ENTITY_TYPE_LABELS: Record<string, { fr: string; en: string }> = {
  todo: { fr: "Tâche", en: "Task" },
  project: { fr: "Projet", en: "Project" },
  team: { fr: "Équipe", en: "Team" },
  note: { fr: "Note", en: "Note" },
  comment: { fr: "Commentaire", en: "Comment" },
  user: { fr: "Compte", en: "Account" },
};

function activityDetailsLabel(e: ActivityLogEntry): string | null {
  const d = e.details;
  if (!d || typeof d !== "object") return null;
  const rec = d as Record<string, unknown>;
  if (typeof rec.title === "string" && rec.title.trim()) return rec.title.trim();
  if (typeof rec.name === "string" && rec.name.trim()) return rec.name.trim();
  if (Array.isArray(rec.titles)) {
    const parts = rec.titles.filter((x): x is string => typeof x === "string" && x.trim().length > 0);
    if (parts.length) return parts.join(", ");
  }
  return null;
}

function HistorySection() {
  const { t, locale } = useLocale();
  const [entries, setEntries] = useState<ActivityLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = async (offset = 0) => {
    try {
      const result = await getMyActivity({ limit: 100, offset, days: 7 });
      if (offset === 0) {
        setEntries(result.entries);
      } else {
        setEntries((prev) => [...prev, ...result.entries]);
      }
      setTotal(result.total);
    } catch { /* ignore */ }
    setLoading(false);
  };

  useEffect(() => {
    void Promise.resolve().then(() => {
      void load();
    });
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-zinc-900 dark:text-slate-100">{t("settings.historyTitle")}</h3>
        <p className="text-sm text-zinc-500 dark:text-slate-400">{t("settings.historyDesc")}</p>
        <p className="text-xs font-medium text-violet-700 dark:text-violet-300 mt-2">{t("settings.historyTimeRange")}</p>
      </div>
      {loading ? (
        <p className="text-sm text-zinc-400 dark:text-slate-500">{t("loading")}</p>
      ) : entries.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-slate-400">{t("settings.noActivity")}</p>
      ) : (
        <>
          <div className="border border-zinc-200 dark:border-slate-700 rounded-md divide-y divide-zinc-200 dark:divide-slate-700 max-h-[500px] overflow-y-auto">
            {entries.map((e) => {
              const nameLabel = activityDetailsLabel(e);
              const entityKind = ENTITY_TYPE_LABELS[e.entityType]?.[locale] ?? e.entityType;
              const bulkCount =
                e.entityId === "archive-all" && typeof e.details?.count === "number" ? e.details.count : null;
              return (
                <div key={e.id} className="px-4 py-3 flex items-start gap-3">
                  <span className="text-base shrink-0 mt-0.5">{ENTITY_ICONS[e.entityType] ?? "📌"}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-zinc-800 dark:text-slate-200">
                      <span className="font-medium">{ACTION_LABELS[e.action]?.[locale] ?? e.action}</span>
                      <span className="text-zinc-500 dark:text-slate-500"> · {entityKind}</span>
                      {nameLabel ? (
                        <>
                          <span className="text-zinc-400 dark:text-slate-500"> — </span>
                          <span className="font-medium text-zinc-900 dark:text-slate-100 break-words">{nameLabel}</span>
                        </>
                      ) : null}
                      {bulkCount != null ? (
                        <span className="text-zinc-500 dark:text-slate-400 text-xs font-normal">
                          {" "}
                          ({bulkCount}{" "}
                          {bulkCount > 1 ? (locale === "fr" ? "tâches" : "tasks") : locale === "fr" ? "tâche" : "task"})
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-zinc-400 dark:text-slate-500 mt-0.5">
                      {new Date(e.createdAt).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-US", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
          {entries.length < total && (
            <button type="button" onClick={() => load(entries.length)} className="text-sm text-blue-600 dark:text-blue-400 hover:underline">
              {t("settings.loadMore")} ({entries.length}/{total})
            </button>
          )}
        </>
      )}
    </div>
  );
}

function AdminSection() {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [ownedTeams, setOwnedTeams] = useState<Team[]>([]);
  const [transferStep, setTransferStep] = useState(false);
  const [transferChoices, setTransferChoices] = useState<Record<string, string>>({});
  const [transferring, setTransferring] = useState(false);

  const confirmWord = locale === "fr" ? "SUPPRIMER" : "DELETE";

  const handleExport = async () => {
    setExporting(true);
    try {
      const data = await getMyExport();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `wroket-export-${new Date().toISOString().split("T")[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      const { trackFunnelEvent } = await import("@/lib/productAnalytics");
      trackFunnelEvent("data_exported", { source: "account" });
    } catch (err) {
      toast.error(formatUserFacingError(err, "toast.genericError"));
    } finally { setExporting(false); }
  };

  const handleStartDelete = async () => {
    setError(null);
    try {
      const teams = await getOwnedTeams();
      const teamsWithMembers = teams.filter((t) => t.members.length > 0);
      setOwnedTeams(teamsWithMembers);
      if (teamsWithMembers.length > 0) {
        const initial: Record<string, string> = {};
        for (const team of teamsWithMembers) {
          initial[team.id] = team.members[0]?.email ?? "";
        }
        setTransferChoices(initial);
        setTransferStep(true);
      } else {
        setShowDelete(true);
      }
    } catch {
      setShowDelete(true);
    }
  };

  const handleTransfer = async () => {
    setError(null);
    setTransferring(true);
    try {
      for (const team of ownedTeams) {
        const newOwner = transferChoices[team.id];
        if (newOwner) {
          await transferTeamOwnership(team.id, newOwner);
        }
      }
      setTransferStep(false);
      setShowDelete(true);
    } catch (err) {
      setError(formatUserFacingError(err, "toast.genericError"));
    } finally { setTransferring(false); }
  };

  const handleDelete = async () => {
    setError(null);
    setDeleting(true);
    try {
      await deleteMyAccount(deleteConfirm);
      window.location.href = "/login";
    } catch (err) {
      setError(formatUserFacingError(err, "toast.genericError"));
    } finally { setDeleting(false); }
  };

  const allTransfersSelected = ownedTeams.every((team) => transferChoices[team.id]);

  return (
    <div className="space-y-6">
      <h3 className="text-lg font-semibold text-zinc-900 dark:text-slate-100">{t("settings.adminTitle")}</h3>
      <p className="text-sm text-zinc-500 dark:text-slate-400">{t("settings.adminDesc")}</p>

      <div className="bg-zinc-50 dark:bg-slate-800/50 rounded-md border border-zinc-200 dark:border-slate-700 p-4">
        <h4 className="text-sm font-medium text-zinc-900 dark:text-slate-100 mb-1">{t("settings.dataExport")}</h4>
        <p className="text-xs text-zinc-500 dark:text-slate-400 mb-3">{t("settings.dataExportDesc")}</p>
        <ul className="mb-3 space-y-1.5 text-xs">
          <li>
            <Link
              href="/notes"
              className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              {t("settings.dataHubLink")}
            </Link>
          </li>
          <li>
            <Link
              href="/settings?tab=integrations"
              className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              {t("settings.dataImportLink")}
            </Link>
          </li>
        </ul>
        <button type="button" onClick={handleExport} disabled={exporting}
          className="rounded bg-emerald-600 dark:bg-emerald-500 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 dark:hover:bg-emerald-400 disabled:opacity-60 transition-colors">
          {exporting ? "..." : t("settings.exportBtn")}
        </button>
      </div>

      <div className="bg-red-50 dark:bg-red-950/30 rounded-md border border-red-200 dark:border-red-800 p-4">
        <h4 className="text-sm font-medium text-red-700 dark:text-red-400 mb-1">{t("settings.dangerZone")}</h4>
        <p className="text-xs text-red-600/70 dark:text-red-400/70 mb-3">{t("settings.dangerDesc")}</p>

        {transferStep && (
          <div className="space-y-4 mb-4 bg-amber-50 dark:bg-amber-950/30 rounded-md border border-amber-200 dark:border-amber-800 p-4">
            <h5 className="text-sm font-medium text-amber-700 dark:text-amber-400">{t("settings.teamTransferTitle")}</h5>
            <p className="text-xs text-amber-600/70 dark:text-amber-400/70">{t("settings.teamTransferDesc")}</p>
            {error && <p className="text-xs text-red-600">{error}</p>}
            {ownedTeams.map((team) => (
              <div key={team.id} className="flex items-center gap-3">
                <span className="text-sm font-medium text-zinc-800 dark:text-slate-200 min-w-[120px]">{team.name}</span>
                <select
                  value={transferChoices[team.id] ?? ""}
                  onChange={(e) => setTransferChoices((prev) => ({ ...prev, [team.id]: e.target.value }))}
                  className="flex-1 rounded border border-zinc-300 dark:border-slate-600 px-3 py-1.5 text-sm bg-white dark:bg-slate-800 text-zinc-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                >
                  <option value="">{t("settings.teamTransferSelect")}</option>
                  {team.members.map((m) => (
                    <option key={m.email} value={m.email}>{m.email}</option>
                  ))}
                </select>
              </div>
            ))}
            <div className="flex gap-2">
              <button type="button" onClick={handleTransfer} disabled={transferring || !allTransfersSelected}
                className="rounded bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60 transition-colors">
                {transferring ? t("settings.teamTransferring") : t("settings.teamTransferConfirm")}
              </button>
              <button type="button" onClick={() => { setTransferStep(false); setError(null); }}
                className="rounded border border-zinc-300 dark:border-slate-600 px-4 py-2 text-sm text-zinc-600 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors">
                {t("cancel")}
              </button>
            </div>
          </div>
        )}

        {!showDelete && !transferStep ? (
          <button type="button" onClick={handleStartDelete}
            className="rounded border border-red-300 dark:border-red-700 px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/50 transition-colors">
            {t("settings.deleteAccount")}
          </button>
        ) : showDelete ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-delete-confirm-title"
            data-testid="settings-delete-account-dialog"
            className="space-y-3"
          >
            <p id="settings-delete-confirm-title" className="text-xs text-red-600 dark:text-red-400 font-medium">
              {t("settings.deleteConfirmTitle")}
            </p>
            <p className="text-xs text-red-600/70 dark:text-red-400/70">{t("settings.deleteConfirmDesc")}</p>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <input
              type="text"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder={confirmWord}
              className="w-full max-w-xs rounded border border-red-300 dark:border-red-700 px-3 py-2 text-sm text-red-900 dark:text-red-100 bg-white dark:bg-red-950/50 focus:outline-none focus:ring-1 focus:ring-red-500"
            />
            <div className="flex gap-2">
              <button type="button" onClick={handleDelete} disabled={deleting || deleteConfirm !== confirmWord}
                className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60 transition-colors">
                {deleting ? t("settings.deleting") : t("settings.deleteAccount")}
              </button>
              <button type="button" onClick={() => { setShowDelete(false); setDeleteConfirm(""); setError(null); }}
                className="rounded border border-zinc-300 dark:border-slate-600 px-4 py-2 text-sm text-zinc-600 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800 transition-colors">
                {t("cancel")}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

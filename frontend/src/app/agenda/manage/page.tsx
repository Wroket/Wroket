"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import PageHelpButton from "@/components/PageHelpButton";
import InfoHint from "@/components/InfoHint";
import { useToast } from "@/components/Toast";
import ConfirmDialog from "@/components/ConfirmDialog";
import {
  getMe,
  getGoogleAuthUrl,
  getMicrosoftAuthUrl,
  getAccountCalendars,
  saveAccountCalendars,
  disconnectGoogleAccount,
  getMicrosoftAccountCalendars,
  saveMicrosoftAccountCalendars,
  disconnectMicrosoftAccount,
  getInAppScheduledSlotsPendingCount,
  syncInAppScheduledSlotsToCalendar,
  type GoogleAccountPublic,
  type GoogleCalendarEntry,
} from "@/lib/api";

const TAG_SUGGESTIONS = ["Pro", "Perso", "Client", "Équipe"];
const CAL_COLORS = [
  "#10b981", "#8b5cf6", "#3b82f6", "#f59e0b",
  "#ec4899", "#14b8a6", "#f97316", "#6366f1",
  "#ef4444", "#06b6d4",
];
import { broadcastResourceChange } from "@/lib/useResourceSync";
import { formatUserFacingError } from "@/lib/apiErrors";
import { useLocale } from "@/lib/LocaleContext";
import { useAuth } from "@/components/AuthContext";
import { SoftLockHint, PlanBadge } from "@/components/SoftLock";
import EarlyBirdUnlockCard from "@/components/EarlyBirdUnlockCard";
import Link from "next/link";

const ACCOUNT_COLORS = [
  "#10b981", "#8b5cf6", "#3b82f6", "#f59e0b",
  "#ec4899", "#14b8a6", "#f97316", "#6366f1",
];

type CalProvider = "google" | "microsoft";

type AccountWithCals = GoogleAccountPublic & { cals?: GoogleCalendarEntry[]; provider: CalProvider };

function hasBothCalendarProviders(accs: AccountWithCals[]): boolean {
  return accs.some((a) => a.provider === "google") && accs.some((a) => a.provider === "microsoft");
}

export default function ManageCalendarsPage() {
  const { t } = useLocale();
  const { user, loading: authLoading, refresh } = useAuth();
  const showEarlyBirdUnlock = !authLoading && !!user && !user.entitlements?.integrations && !user.earlyBird;
  const showPlanLockHint = !authLoading && !!user && !user.entitlements?.integrations && !!user.earlyBird;
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [accounts, setAccounts] = useState<AccountWithCals[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [editingCalKey, setEditingCalKey] = useState<string | null>(null);
  const [preferredBookingProvider, setPreferredBookingProvider] = useState<"google" | "microsoft" | undefined>();
  const [inAppSyncDialogOpen, setInAppSyncDialogOpen] = useState(false);
  const [inAppSyncPendingCount, setInAppSyncPendingCount] = useState(0);
  const [inAppSyncRunning, setInAppSyncRunning] = useState(false);

  const canUseCalendarIntegrations = !authLoading && user?.entitlements?.integrations === true;

  const loadAccounts = async (): Promise<AccountWithCals[] | null> => {
    try {
      const me = await getMe();
      setPreferredBookingProvider(me.preferredBookingProvider);
      const google = (me.googleAccounts ?? []).map((a) => ({ ...a, provider: "google" as const }));
      const microsoft = (me.microsoftAccounts ?? []).map((a) => ({ ...a, provider: "microsoft" as const }));
      const combined = [...google, ...microsoft];
      const withCals = await Promise.all(
        combined.map(async (a) => {
          try {
            const cals =
              a.provider === "google"
                ? await getAccountCalendars(a.id)
                : await getMicrosoftAccountCalendars(a.id);
            return { ...a, cals };
          } catch {
            return { ...a, cals: undefined };
          }
        }),
      );
      setAccounts(withCals);
      return withCals;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  };

  const tryOfferInAppSlotSync = async (loaded: AccountWithCals[]) => {
    if (!loaded.some((a) => a.provider === "google" || a.provider === "microsoft")) return;
    try {
      const { count } = await getInAppScheduledSlotsPendingCount();
      setInAppSyncPendingCount(count);
      if (count > 0) {
        setInAppSyncDialogOpen(true);
      }
    } catch (e) {
      console.warn("[manage] pending-count failed", e);
      toast.error(t("agenda.inAppSlotsSyncCountError"));
    }
  };

  const refreshPendingCountOnly = useCallback(async () => {
    if (!accounts.some((a) => a.provider === "google" || a.provider === "microsoft")) {
      setInAppSyncPendingCount(0);
      return;
    }
    try {
      const { count } = await getInAppScheduledSlotsPendingCount();
      setInAppSyncPendingCount(count);
    } catch {
      setInAppSyncPendingCount(0);
    }
  }, [accounts]);

  useEffect(() => {
    void loadAccounts();
  }, []);

  useEffect(() => {
    if (authLoading || loading) return;
    void refreshPendingCountOnly();
  }, [authLoading, loading, refreshPendingCountOnly]);

  useEffect(() => {
    const google = searchParams.get("google") === "connected";
    const microsoft = searchParams.get("microsoft") === "connected";
    const microsoftError = searchParams.get("microsoft") === "error";
    const microsoftReason = searchParams.get("reason") ?? "";

    if (microsoftError) {
      const msg =
        microsoftReason === "plan_required"
          ? t("agenda.outlookConnectErrorPlan")
          : t("agenda.outlookConnectError");
      toast.error(msg);
      router.replace("/agenda/manage", { scroll: false });
      return;
    }

    if (!google && !microsoft) return;
    toast.success(google ? t("agenda.googleConnected") : t("agenda.outlookConnected"));
    router.replace("/agenda/manage", { scroll: false });
    void (async () => {
      const loaded = await loadAccounts();
      if (!loaded) return;
      await tryOfferInAppSlotSync(loaded);
    })();
  }, [searchParams, router, toast, t]);

  const handleConnectGoogle = async () => {
    if (!canUseCalendarIntegrations) return;
    try {
      const { url } = await getGoogleAuthUrl();
      if (!url.startsWith("https://accounts.google.com/")) return;
      window.location.href = url;
    } catch (e) {
      toast.error(formatUserFacingError(e, "errors.fallback.generic"));
    }
  };

  const handleConnectMicrosoft = async () => {
    if (!canUseCalendarIntegrations) return;
    try {
      const { url } = await getMicrosoftAuthUrl();
      if (!url.startsWith("https://") && !url.startsWith("http://")) return;
      window.location.href = url;
    } catch (e) {
      toast.error(formatUserFacingError(e, "errors.fallback.generic"));
    }
  };

  const handleDisconnect = async (accountId: string, provider: CalProvider) => {
    try {
      if (provider === "google") {
        await disconnectGoogleAccount(accountId);
      } else {
        await disconnectMicrosoftAccount(accountId);
      }
      setAccounts((prev) => prev.filter((a) => !(a.id === accountId && a.provider === provider)));
      toast.success(t("agenda.accountDisconnected"));
    } catch { /* ignore */ }
  };

  const patchCalendar = (
    accountId: string,
    provider: CalProvider,
    calendarId: string,
    patch: Partial<GoogleCalendarEntry>,
  ) => {
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === accountId && a.provider === provider
          ? {
              ...a,
              cals: a.cals?.map((c) => (c.calendarId === calendarId ? { ...c, ...patch } : c)),
            }
          : a,
      ),
    );
  };

  const toggleConsulted = (accountId: string, provider: CalProvider, calendarId: string) => {
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === accountId && a.provider === provider
          ? {
              ...a,
              cals: a.cals?.map((c) => {
                if (c.calendarId !== calendarId) return c;
                const enabled = !c.enabled;
                return {
                  ...c,
                  enabled,
                  defaultForBooking: enabled ? c.defaultForBooking : false,
                };
              }),
            }
          : a,
      ),
    );
  };

  const isEffectivelyBookable = (c: GoogleCalendarEntry): boolean => {
    if (c.canWriteBooking === false) return false;
    if (c.bookable === true || !!c.defaultForBooking) return true;
    if (c.bookable === false) return false;
    return !!c.enabled;
  };

  const toggleBookable = (accountId: string, provider: CalProvider, calendarId: string) => {
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === accountId && a.provider === provider
          ? {
              ...a,
              cals: a.cals?.map((c) => {
                if (c.calendarId !== calendarId || c.canWriteBooking === false) return c;
                const currentlyBookable = isEffectivelyBookable(c);
                return {
                  ...c,
                  bookable: !currentlyBookable,
                  defaultForBooking: currentlyBookable ? false : c.defaultForBooking,
                };
              }),
            }
          : a,
      ),
    );
  };

  const setDefaultBookingCalendar = (accountId: string, provider: CalProvider, calendarId: string) => {
    setAccounts((prev) =>
      prev.map((a) => ({
        ...a,
        cals: a.cals?.map((c) => {
          const selected = a.id === accountId && a.provider === provider && c.calendarId === calendarId;
          return {
            ...c,
            enabled: selected ? true : c.enabled,
            bookable: selected ? true : c.bookable,
            defaultForBooking: selected && c.canWriteBooking !== false,
          };
        }),
      })),
    );
  };

  const handleSave = async (accountId: string, provider: CalProvider) => {
    if (!canUseCalendarIntegrations) {
      toast.error(t("agenda.calendarReadonlyPlanHint"));
      return;
    }
    const account = accounts.find((a) => a.id === accountId && a.provider === provider);
    if (!account?.cals) return;
    const key = `${provider}:${accountId}`;
    setSavingKey(key);
    try {
      if (provider === "google") {
        await saveAccountCalendars(accountId, account.cals);
      } else {
        await saveMicrosoftAccountCalendars(accountId, account.cals);
      }
      toast.success(t("agenda.calendarsSaved"));
      const reloaded = await loadAccounts();
      if (reloaded) await tryOfferInAppSlotSync(reloaded);
    } catch { /* ignore */ }
    finally { setSavingKey(null); }
  };

  const runInAppSlotSync = async (skipIfConflict: boolean) => {
    if (inAppSyncRunning) return;
    setInAppSyncRunning(true);
    try {
      const result = await syncInAppScheduledSlotsToCalendar({ skipIfConflict });
      broadcastResourceChange("todos");
      const skippedSuffix =
        result.skippedConflicts > 0
          ? t("agenda.inAppSlotsSyncSkippedSuffix").replace("{{n}}", String(result.skippedConflicts))
          : "";
      toast.success(
        t("agenda.inAppSlotsSyncSuccess")
          .replace("{{synced}}", String(result.synced))
          .replace("{{skipped}}", skippedSuffix),
      );
      if (result.synced === 0 && result.skippedConflicts > 0 && skipIfConflict) {
        toast.info(t("agenda.inAppSlotsSyncAllSkippedConflicts"));
      }
      if (result.failed.length > 0) {
        let errMsg = t("agenda.inAppSlotsSyncPartialFailures").replace("{{n}}", String(result.failed.length));
        const detail = result.failed[0]?.message;
        if (detail) {
          errMsg += t("agenda.inAppSlotsSyncFirstFailure").replace("{{detail}}", detail);
        }
        toast.error(errMsg);
      }
      setInAppSyncDialogOpen(false);
      await refreshPendingCountOnly();
    } catch (e) {
      toast.error(formatUserFacingError(e, "errors.fallback.generic"));
    } finally {
      setInAppSyncRunning(false);
    }
  };

  const closeInAppSyncDialog = () => {
    if (inAppSyncRunning) return;
    setInAppSyncDialogOpen(false);
  };

  return (
    <AppShell>
      <div className="max-w-[700px] space-y-6">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-bold text-zinc-900 dark:text-slate-100">{t("agenda.manageCalendars")}</h1>
            <PageHelpButton helpId="agenda.manage" />
            <Link
              href="/docs/integrations/calendar"
              className="text-sm text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              {t("agenda.calendarDocsLink")}
            </Link>
          </div>
          <p className="text-sm text-zinc-500 dark:text-slate-400 mt-1">{t("agenda.manageDesc")}</p>
          {showEarlyBirdUnlock && (
            <div className="mt-3 space-y-2">
              <p className="text-sm text-zinc-600 dark:text-slate-300">{t("agenda.calendarIntegrationsBanner")}</p>
              <EarlyBirdUnlockCard variant="banner" onEnrolled={refresh} />
              <Link
                href="/settings?tab=integrations"
                className="inline-block text-xs font-medium text-zinc-500 underline underline-offset-2 hover:text-zinc-700 dark:text-slate-400 dark:hover:text-slate-200"
              >
                {t("agenda.openIntegrationsTab")}
              </Link>
            </div>
          )}
          {showPlanLockHint && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100">
              <SoftLockHint tier="small" />
              <Link
                href="/settings?tab=integrations"
                className="mt-2 inline-block text-sm font-medium text-amber-900 underline underline-offset-2 hover:text-amber-950 dark:text-amber-200 dark:hover:text-amber-50"
              >
                {t("agenda.openIntegrationsTab")}
              </Link>
            </div>
          )}
          {!authLoading && user && !user.entitlements?.integrations && accounts.length > 0 && (
            <p className="text-xs text-zinc-600 dark:text-slate-400 mt-2">{t("agenda.calendarReadonlyPlanHint")}</p>
          )}
          {accounts.length > 0 && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-zinc-500 dark:text-slate-400">
              <InfoHint>{t("agenda.multiCalHint")}</InfoHint>
            </p>
          )}
          {hasBothCalendarProviders(accounts) && preferredBookingProvider && (
            <p className="text-xs text-zinc-500 dark:text-slate-500 mt-1">
              {preferredBookingProvider === "microsoft"
                ? t("agenda.bookingPreferenceOutlook")
                : t("agenda.bookingPreferenceGoogle")}
            </p>
          )}
        </div>

        {!loading && accounts.some((a) => a.provider === "google" || a.provider === "microsoft") && (
          <div className="rounded-xl border border-zinc-200 dark:border-slate-700 bg-zinc-50/90 dark:bg-slate-800/50 p-4 space-y-3">
            <h2 className="text-sm font-semibold text-zinc-800 dark:text-slate-100 inline-flex flex-wrap items-center gap-2">
              {t("agenda.inAppSlotsSyncCardTitle")}
              {!canUseCalendarIntegrations && <PlanBadge tier="small" />}
            </h2>
            <p className="text-sm text-zinc-600 dark:text-slate-300">
              {t("agenda.inAppSlotsSyncCardHelp")}
            </p>
            {!canUseCalendarIntegrations && showEarlyBirdUnlock && (
              <EarlyBirdUnlockCard variant="compact" onEnrolled={refresh} />
            )}
            {!canUseCalendarIntegrations && !showEarlyBirdUnlock && <SoftLockHint tier="small" />}
            {inAppSyncPendingCount > 0 ? (
              <>
                <p className="text-sm text-zinc-600 dark:text-slate-300">
                  {t("agenda.inAppSlotsSyncCardCount").replace("{{count}}", String(inAppSyncPendingCount))}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={inAppSyncRunning || !canUseCalendarIntegrations}
                    onClick={() => void runInAppSlotSync(true)}
                    className="rounded-lg bg-slate-700 dark:bg-slate-600 px-3 py-2 text-xs font-medium text-white dark:text-slate-100 hover:bg-slate-800 dark:hover:bg-slate-500 disabled:opacity-50 transition-colors"
                  >
                    {inAppSyncRunning ? "…" : t("agenda.inAppSlotsSyncConfirm")}
                  </button>
                  <button
                    type="button"
                    disabled={inAppSyncRunning || !canUseCalendarIntegrations}
                    onClick={() => void runInAppSlotSync(false)}
                    className="rounded-lg border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs font-medium text-amber-900 dark:text-amber-100 hover:bg-amber-100/80 dark:hover:bg-amber-950/50 disabled:opacity-50 transition-colors"
                  >
                    {t("agenda.inAppSlotsSyncForce")}
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-zinc-500 dark:text-slate-400">{t("agenda.inAppSlotsSyncCardEmpty")}</p>
            )}
          </div>
        )}

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400 dark:text-slate-500">{t("agenda.sectionGoogle")}</p>
          <button
            type="button"
            onClick={handleConnectGoogle}
            disabled={!canUseCalendarIntegrations}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-medium bg-white dark:bg-slate-800 border-2 border-dashed border-zinc-200 dark:border-slate-700 text-zinc-600 dark:text-slate-300 hover:border-zinc-400 dark:hover:border-slate-500 hover:text-zinc-800 dark:hover:text-slate-100 transition-colors disabled:opacity-50 disabled:pointer-events-none disabled:hover:border-zinc-200 dark:disabled:hover:border-slate-700"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" /><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" /><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" /><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" /></svg>
            {accounts.some((a) => a.provider === "google") ? t("settings.addGoogleAccount") : t("agenda.connectGoogle")}
          </button>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400 dark:text-slate-500">{t("agenda.sectionOutlook")}</p>
          <button
            type="button"
            onClick={handleConnectMicrosoft}
            disabled={!canUseCalendarIntegrations}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-medium bg-white dark:bg-slate-800 border-2 border-dashed border-zinc-200 dark:border-slate-700 text-zinc-600 dark:text-slate-300 hover:border-zinc-400 dark:hover:border-slate-500 hover:text-zinc-800 dark:hover:text-slate-100 transition-colors disabled:opacity-50 disabled:pointer-events-none disabled:hover:border-zinc-200 dark:disabled:hover:border-slate-700"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M11.4 24H0V12.6h11.4V24zM24 24H12.6V12.6H24V24zM11.4 11.4H0V0h11.4v11.4zm12.6 0H12.6V0H24v11.4z" />
            </svg>
            {accounts.some((a) => a.provider === "microsoft") ? t("settings.addMicrosoftAccount") : t("agenda.connectOutlook")}
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : accounts.length === 0 ? (
          <div className="text-center py-12">
            <svg className="w-12 h-12 mx-auto text-zinc-300 dark:text-slate-600 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <p className="text-sm text-zinc-400 dark:text-slate-500">{t("settings.noGoogleAccounts")}</p>
            <p className="text-sm text-zinc-400 dark:text-slate-500 mt-1">{t("settings.noMicrosoftAccounts")}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {accounts.map((account, idx) => {
              const acctColor = ACCOUNT_COLORS[idx % ACCOUNT_COLORS.length];
              const rowKey = `${account.provider}:${account.id}`;
              return (
                <div key={rowKey} className="bg-white dark:bg-slate-900 border border-zinc-200 dark:border-slate-700 rounded-lg overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 bg-zinc-50 dark:bg-slate-800/50 border-b border-zinc-100 dark:border-slate-700/50">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-3.5 h-3.5 rounded-full shrink-0 ring-2 ring-white dark:ring-slate-800" style={{ backgroundColor: acctColor }} />
                      <span className="text-sm font-semibold text-zinc-800 dark:text-slate-100 truncate">{account.email}</span>
                      <span className="text-[10px] uppercase tracking-wide rounded px-1.5 py-0.5 shrink-0 bg-zinc-200 text-zinc-600 dark:bg-slate-700 dark:text-slate-300">
                        {account.provider === "google" ? "Google" : "Outlook"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDisconnect(account.id, account.provider)}
                      className="rounded px-2.5 py-1 text-xs text-red-500 hover:text-red-700 dark:hover:text-red-400 border border-red-200 dark:border-red-800/50 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors shrink-0"
                    >
                      {t("agenda.disconnect")}
                    </button>
                  </div>

                  {account.cals && account.cals.length > 0 ? (
                    <div className="px-4 py-3 space-y-2">
                      <p className="text-[10px] text-zinc-400 dark:text-slate-500 uppercase tracking-wide font-semibold mb-1">{t("settings.calendarSelect")}</p>
                      {account.cals.map((cal) => {
                        const calKey = `${rowKey}:${cal.calendarId}`;
                        const displayName = (cal.customLabel?.trim() || cal.label);
                        const writable = cal.canWriteBooking !== false;
                        const bookable = isEffectivelyBookable(cal);
                        const editing = editingCalKey === calKey;
                        return (
                          <div
                            key={cal.calendarId}
                            className="rounded-md border border-zinc-100 dark:border-slate-700/80 px-2.5 py-2 space-y-2 hover:bg-zinc-50/80 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: cal.color }} />
                              <span className="text-sm text-zinc-800 dark:text-slate-100 font-medium truncate flex-1">
                                {displayName}
                              </span>
                              {cal.tag ? (
                                <span className="text-[10px] font-semibold uppercase tracking-wide rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 px-1.5 py-0.5 shrink-0">
                                  {cal.tag}
                                </span>
                              ) : null}
                              {!writable && (
                                <span className="text-[10px] rounded bg-zinc-100 text-zinc-500 dark:bg-slate-800 dark:text-slate-400 px-1.5 py-0.5 shrink-0">
                                  {t("agenda.readOnlyAvailabilityOnly")}
                                </span>
                              )}
                              <button
                                type="button"
                                title={t("agenda.renameTag")}
                                onClick={() => setEditingCalKey(editing ? null : calKey)}
                                disabled={!canUseCalendarIntegrations}
                                className="text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-slate-200 disabled:opacity-40 shrink-0"
                              >
                                ✎
                              </button>
                            </div>

                            {editing && (
                              <div className="pl-5 space-y-2">
                                <input
                                  type="text"
                                  value={cal.customLabel ?? ""}
                                  onChange={(e) =>
                                    patchCalendar(account.id, account.provider, cal.calendarId, {
                                      customLabel: e.target.value.slice(0, 60),
                                    })
                                  }
                                  placeholder={t("agenda.customLabelPlaceholder")}
                                  maxLength={60}
                                  className="w-full rounded border border-zinc-200 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                                />
                                <input
                                  type="text"
                                  value={cal.tag ?? ""}
                                  onChange={(e) =>
                                    patchCalendar(account.id, account.provider, cal.calendarId, {
                                      tag: e.target.value.slice(0, 24),
                                    })
                                  }
                                  placeholder={t("agenda.tagPlaceholder")}
                                  maxLength={24}
                                  className="w-full rounded border border-zinc-200 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                                />
                                <div className="flex flex-wrap gap-1">
                                  {TAG_SUGGESTIONS.map((tag) => (
                                    <button
                                      key={tag}
                                      type="button"
                                      onClick={() =>
                                        patchCalendar(account.id, account.provider, cal.calendarId, { tag })
                                      }
                                      className="rounded-full border border-zinc-200 dark:border-slate-600 px-2 py-0.5 text-[10px] text-zinc-600 dark:text-slate-300 hover:bg-zinc-100 dark:hover:bg-slate-800"
                                    >
                                      {tag}
                                    </button>
                                  ))}
                                </div>
                                <div className="flex flex-wrap gap-1.5 items-center">
                                  {CAL_COLORS.map((color) => (
                                    <button
                                      key={color}
                                      type="button"
                                      aria-label={color}
                                      onClick={() =>
                                        patchCalendar(account.id, account.provider, cal.calendarId, { color })
                                      }
                                      className={`w-5 h-5 rounded-full ring-offset-1 ${cal.color === color ? "ring-2 ring-emerald-500" : ""}`}
                                      style={{ backgroundColor: color }}
                                    />
                                  ))}
                                </div>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pl-5 text-[11px] text-zinc-600 dark:text-slate-300">
                              <label className="inline-flex items-center gap-1.5 cursor-pointer" title={t("agenda.consultedToggleHint")}>
                                <input
                                  type="checkbox"
                                  checked={!!cal.enabled}
                                  onChange={() => toggleConsulted(account.id, account.provider, cal.calendarId)}
                                  disabled={!canUseCalendarIntegrations}
                                  className="w-3.5 h-3.5 rounded border-zinc-300 dark:border-slate-600 text-emerald-600 focus:ring-emerald-500"
                                />
                                {t("agenda.consultedToggle")}
                              </label>
                              <label
                                className={`inline-flex items-center gap-1.5 ${writable ? "cursor-pointer" : "opacity-50 cursor-not-allowed"}`}
                                title={t("agenda.bookableToggleHint")}
                              >
                                <input
                                  type="checkbox"
                                  checked={bookable}
                                  onChange={() => toggleBookable(account.id, account.provider, cal.calendarId)}
                                  disabled={!writable || !canUseCalendarIntegrations}
                                  className="w-3.5 h-3.5 rounded border-zinc-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
                                />
                                {t("agenda.bookableToggle")}
                              </label>
                              <button
                                type="button"
                                onClick={() => setDefaultBookingCalendar(account.id, account.provider, cal.calendarId)}
                                disabled={!writable || !canUseCalendarIntegrations}
                                className={`rounded px-2 py-0.5 text-[11px] font-medium border transition-colors disabled:opacity-40 ${
                                  cal.defaultForBooking
                                    ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100"
                                    : "border-zinc-200 text-zinc-500 hover:border-amber-200 hover:text-amber-800 dark:border-slate-600 dark:text-slate-400"
                                }`}
                              >
                                {cal.defaultForBooking ? t("agenda.isDefaultStar") : t("agenda.setDefaultStar")}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => handleSave(account.id, account.provider)}
                          disabled={savingKey === rowKey || !canUseCalendarIntegrations}
                          className="rounded-lg bg-slate-700 dark:bg-slate-600 px-4 py-2 text-xs font-medium text-white dark:text-slate-100 hover:bg-slate-800 dark:hover:bg-slate-500 disabled:opacity-50 transition-colors"
                        >
                          {savingKey === rowKey ? "..." : t("projects.save")}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="px-4 py-4 text-center space-y-3">
                      <p className="text-xs text-zinc-500 dark:text-slate-400">{t("agenda.noCalendarsAvailable")}</p>
                      <p className="text-xs text-zinc-500 dark:text-slate-400">{t("agenda.noCalendarsHint")}</p>
                      <button
                        type="button"
                        onClick={() =>
                          void (account.provider === "google" ? handleConnectGoogle() : handleConnectMicrosoft())
                        }
                        className="inline-flex min-h-11 items-center justify-center rounded-lg bg-slate-700 px-4 text-xs font-medium text-white dark:bg-slate-600"
                      >
                        {t("agenda.reconnectAccount")}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      <ConfirmDialog
        open={inAppSyncDialogOpen}
        title={t("agenda.inAppSlotsSyncTitle")}
        message={t("agenda.inAppSlotsSyncMessage").replace("{{count}}", String(inAppSyncPendingCount))}
        variant="primary"
        verticalActions
        confirmLabel={inAppSyncRunning ? "…" : t("agenda.inAppSlotsSyncConfirm")}
        secondaryLabel={inAppSyncRunning ? undefined : t("agenda.inAppSlotsSyncForce")}
        onSecondary={inAppSyncRunning ? undefined : () => void runInAppSlotSync(false)}
        onCancel={closeInAppSyncDialog}
        onConfirm={() => {
          void runInAppSlotSync(true);
        }}
      />
    </AppShell>
  );
}

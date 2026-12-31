import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  Clock,
  Loader2,
  Mail,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  DealRecord,
  EmailAlertDelivery,
  EmailAlertSettings,
  UserBookmarkRecord,
  UserClaimRecord,
  UserProfile,
} from '../types/deals.ts';
import {
  authFetch,
  clearGmailAccessToken,
  connectGmailAccess,
  getGmailAccessToken,
} from '../lib/firebase.ts';
import {
  buildAlertDigestEmail,
  collectDueAlerts,
  isValidEmailAddress,
} from '../utils/emailAlerts.ts';
import { formatUsd } from '../utils/dealLogic.ts';
import { SpotlightCard } from './SpotlightCard.tsx';

interface EmailAlertsSectionProps {
  deals: DealRecord[];
  claims: UserClaimRecord[];
  bookmarks: UserBookmarkRecord[];
  profile: UserProfile;
  isSignedIn: boolean;
  userEmail: string | null;
  alertSettings: EmailAlertSettings | null;
  alertDeliveries: EmailAlertDelivery[];
  onRequestSignIn: () => void;
  onAlertSettingsUpdated: (settings: EmailAlertSettings) => void;
  onAlertDeliveryLogged: (delivery: EmailAlertDelivery) => void;
}

const THRESHOLD_CHOICES = [30, 14, 7, 3] as const;
const LOCAL_ALERTS_STORAGE_KEY = 'devdeal_radar_email_alerts_v1';

function loadLocalAlertSettings(defaultEmail: string): EmailAlertSettings {
  try {
    const raw = window.localStorage.getItem(LOCAL_ALERTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<EmailAlertSettings>;
      return {
        enabled: parsed.enabled !== false,
        recipientEmail: typeof parsed.recipientEmail === 'string' ? parsed.recipientEmail : defaultEmail,
        thresholdDays:
          Array.isArray(parsed.thresholdDays) && parsed.thresholdDays.length > 0
            ? parsed.thresholdDays
            : [30, 14, 3],
        includeActiveCredits: parsed.includeActiveCredits !== false,
        includeFavoriteDeadlines: parsed.includeFavoriteDeadlines !== false,
        includeCatalogDeadlines: Boolean(parsed.includeCatalogDeadlines),
        lastSentAt: typeof parsed.lastSentAt === 'string' ? parsed.lastSentAt : null,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    enabled: true,
    recipientEmail: defaultEmail,
    thresholdDays: [30, 14, 3],
    includeActiveCredits: true,
    includeFavoriteDeadlines: true,
    includeCatalogDeadlines: false,
    lastSentAt: null,
  };
}

export function EmailAlertsSection({
  deals,
  claims,
  bookmarks,
  profile,
  isSignedIn,
  userEmail,
  alertSettings,
  alertDeliveries,
  onRequestSignIn,
  onAlertSettingsUpdated,
  onAlertDeliveryLogged,
}: EmailAlertsSectionProps) {
  const [draft, setDraft] = useState<EmailAlertSettings>(() =>
    alertSettings ?? loadLocalAlertSettings(userEmail ?? ''),
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (alertSettings) {
      setDraft(alertSettings);
    } else if (userEmail) {
      setDraft((prev) => ({
        ...prev,
        recipientEmail: prev.recipientEmail || userEmail,
      }));
    }
  }, [alertSettings, userEmail]);

  const totalActiveUsd = useMemo(
    () => claims.reduce((sum, c) => sum + (c.creditAmountUsd ?? 0), 0),
    [claims],
  );

  const dueAlerts = useMemo(
    () =>
      collectDueAlerts({
        claims,
        bookmarks,
        deals,
        settings: draft,
      }),
    [claims, bookmarks, deals, draft],
  );

  const emailPreview = useMemo(() => {
    if (!isValidEmailAddress(draft.recipientEmail)) return null;
    try {
      return buildAlertDigestEmail({
        recipientEmail: draft.recipientEmail,
        alerts: dueAlerts,
        totalActiveUsd,
        profile,
      });
    } catch {
      return null;
    }
  }, [draft.recipientEmail, dueAlerts, totalActiveUsd, profile]);

  const toggleThreshold = (day: number) => {
    setDraft((prev) => {
      const exists = prev.thresholdDays.includes(day);
      if (exists && prev.thresholdDays.length === 1) return prev;
      const next = exists
        ? prev.thresholdDays.filter((d) => d !== day)
        : [...prev.thresholdDays, day].sort((a, b) => b - a);
      return { ...prev, thresholdDays: next };
    });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!isValidEmailAddress(draft.recipientEmail)) {
      setError('Ange en giltig e-postadress för bevakningsnotiser.');
      return;
    }

    try {
      window.localStorage.setItem(LOCAL_ALERTS_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // ignore localStorage errors
    }

    if (!isSignedIn) {
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
      return;
    }

    setSavingSettings(true);
    try {
      const res = await authFetch('/api/alerts/settings', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Kunde inte spara e-postinställningarna.');
      }
      if (data.settings) {
        setDraft(data.settings);
        onAlertSettingsUpdated(data.settings);
      }
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte spara e-postinställningarna.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleOpenSendConfirmation = () => {
    setError(null);
    setSuccessMessage(null);

    if (!isSignedIn) {
      onRequestSignIn();
      return;
    }

    if (!isValidEmailAddress(draft.recipientEmail)) {
      setError('Ange en giltig mottagaradress innan du skickar en bevakningsnotis.');
      return;
    }

    setConfirmModalOpen(true);
  };

  const handleConfirmSendGmail = async () => {
    if (!emailPreview) return;
    setSendingEmail(true);
    setError(null);
    setSuccessMessage(null);

    try {
      let accessToken = getGmailAccessToken();
      if (!accessToken) {
        accessToken = await connectGmailAccess();
      }

      const sendRequest = async (token: string) =>
        fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ raw: emailPreview.rawMimeBase64Url }),
        });

      let gmailRes = await sendRequest(accessToken);

      if (gmailRes.status === 401 || gmailRes.status === 403) {
        clearGmailAccessToken();
        accessToken = await connectGmailAccess();
        gmailRes = await sendRequest(accessToken);
      }

      const gmailData = (await gmailRes.json().catch(() => ({}))) as {
        id?: string;
        error?: { message?: string };
      };

      if (!gmailRes.ok) {
        throw new Error(
          gmailData.error?.message ||
            'Gmail avvisade utskicket. Kontrollera att du godkände e-postbehörigheten och försök igen.',
        );
      }

      const logRes = await authFetch('/api/alerts/log', {
        method: 'POST',
        body: JSON.stringify({
          recipientEmail: emailPreview.to,
          subject: emailPreview.subject,
          itemCount: dueAlerts.length,
          gmailMessageId: gmailData.id ?? null,
        }),
      });
      if (logRes.ok) {
        const logData = await logRes.json();
        if (logData.delivery) {
          onAlertDeliveryLogged(logData.delivery);
        }
      }

      setConfirmModalOpen(false);
      setSuccessMessage(`Bevakningsmail skickat till ${emailPreview.to} via Gmail.`);
    } catch (err) {
      setConfirmModalOpen(false);
      setError(err instanceof Error ? err.message : 'Kunde inte skicka bevakningsmail via Gmail.');
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <>
      <SpotlightCard className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-[#0369A1] dark:text-sky-400 shrink-0" />
              <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                Bevakningsnotiser via Gmail
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Få sammanfattade e-postnotiser om utgående molnkrediter, auto-debitering och deadlines direkt via ditt Gmail-konto.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono tabular-nums text-xs px-2.5 py-1 rounded-md border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-white/[0.03] text-slate-700 dark:text-slate-300">
              {dueAlerts.length} matchande bevakning{dueAlerts.length === 1 ? '' : 'ar'}
            </span>
          </div>
        </div>

        <form onSubmit={(e) => void handleSaveSettings(e)} className="p-5 space-y-5">
          {error && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-rose-500/30 bg-red-50 dark:bg-rose-950/40 text-xs text-red-800 dark:text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="alert-recipient-email"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Mottagaradress för bevakningsnotiser
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="alert-recipient-email"
                    type="email"
                    value={draft.recipientEmail}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, recipientEmail: e.target.value }))
                    }
                    placeholder="namn@foretag.se"
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-[#0D1322] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Larmtrösklar före förfallodatum
                </span>
                <div className="flex flex-wrap gap-2">
                  {THRESHOLD_CHOICES.map((day) => {
                    const active = draft.thresholdDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleThreshold(day)}
                        className={`px-3 py-1.5 text-xs font-mono tabular-nums rounded-lg border transition-colors ${
                          active
                            ? 'border-[#0369A1] dark:border-sky-400/50 bg-sky-50 dark:bg-sky-500/[0.15] text-[#0369A1] dark:text-sky-200 font-semibold'
                            : 'border-slate-200 dark:border-white/[0.1] bg-white dark:bg-white/[0.03] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {day} dagar
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Inkludera i e-postutskick
              </span>
              <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.includeActiveCredits}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, includeActiveCredits: e.target.checked }))
                  }
                  className="mt-0.5 rounded border-slate-300 dark:border-white/[0.2] text-[#0369A1]"
                />
                <span>
                  <strong className="font-medium text-slate-900 dark:text-white">
                    Aktiva molnkrediter
                  </strong>{' '}
                  — varnar innan kreditfönster löper ut eller slår över till auto-debitering
                </span>
              </label>
              <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.includeFavoriteDeadlines}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      includeFavoriteDeadlines: e.target.checked,
                    }))
                  }
                  className="mt-0.5 rounded border-slate-300 dark:border-white/[0.2] text-[#0369A1]"
                />
                <span>
                  <strong className="font-medium text-slate-900 dark:text-white">
                    Sparade favoriter &amp; egna datum
                  </strong>{' '}
                  — bevakar dina personliga utgångsdatum i Favoriter
                </span>
              </label>
              <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.includeCatalogDeadlines}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      includeCatalogDeadlines: e.target.checked,
                    }))
                  }
                  className="mt-0.5 rounded border-slate-300 dark:border-white/[0.2] text-[#0369A1]"
                />
                <span>
                  <strong className="font-medium text-slate-900 dark:text-white">
                    Offentliga ansökningsdeadlines i katalogen
                  </strong>{' '}
                  — t.ex. Vinnova och NCSC/NCC-SE inom vald larmtröskel
                </span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-white/[0.08]">
            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>
                Skickas enbart efter din uttryckliga bekräftelse med ditt eget Gmail-konto.
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.09] disabled:opacity-50 transition-colors"
              >
                {savingSettings ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : savedNotice ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : null}
                {savedNotice ? 'Inställningar sparade' : 'Spara bevakning'}
              </button>

              <button
                type="button"
                onClick={handleOpenSendConfirmation}
                className="btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-white whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                {isSignedIn ? 'Förhandsgranska & skicka via Gmail' : 'Logga in med Google för Gmail-notis'}
              </button>
            </div>
          </div>

          {/* Delivery History (real records from PostgreSQL only) */}
          {alertDeliveries.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Senaste skickade bevakningsnotiser
              </p>
              <div className="divide-y divide-slate-200/80 dark:divide-white/[0.06] rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50/50 dark:bg-white/[0.02]">
                {alertDeliveries.slice(0, 4).map((delivery) => (
                  <div
                    key={delivery.id}
                    className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {delivery.subject}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Till {delivery.recipientEmail} · {delivery.itemCount} bevakade poster
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      <Clock className="w-3 h-3" />
                      {delivery.sentAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      </SpotlightCard>

      {/* Mandatory Explicit User Confirmation Modal before Gmail Send */}
      {confirmModalOpen && emailPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 dark:bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gmail-confirm-title"
          onClick={() => !sendingEmail && setConfirmModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0B101B] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#0369A1] dark:text-sky-400" />
                <h3
                  id="gmail-confirm-title"
                  className="font-display text-sm font-semibold text-slate-950 dark:text-white"
                >
                  Bekräfta e-postutskick via Gmail
                </h3>
              </div>
              <button
                type="button"
                disabled={sendingEmail}
                onClick={() => setConfirmModalOpen(false)}
                aria-label="Stäng förhandsgranskning"
                className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.03] p-3 space-y-1.5">
                <div className="flex gap-2">
                  <span className="text-slate-500 dark:text-slate-400 w-14 shrink-0">Till:</span>
                  <span className="font-mono text-slate-900 dark:text-white break-all">
                    {emailPreview.to}
                  </span>
                </div>
                <div className="flex gap-2">
                  <span className="text-slate-500 dark:text-slate-400 w-14 shrink-0">Ämne:</span>
                  <span className="font-medium text-slate-900 dark:text-white">
                    {emailPreview.subject}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="font-medium text-slate-700 dark:text-slate-300">
                  Innehåll ({dueAlerts.length} bevakning{dueAlerts.length === 1 ? '' : 'ar'} inom{' '}
                  {Math.max(...draft.thresholdDays)} dagar):
                </p>
                {dueAlerts.length === 0 ? (
                  <p className="text-slate-500 dark:text-slate-400 rounded-lg border border-slate-200 dark:border-white/[0.08] p-3">
                    Inga brådskande utgångar just nu — mejlet skickas som en ren statusrapport med ditt aktiva saldo ({formatUsd(totalActiveUsd)}).
                  </p>
                ) : (
                  <div className="max-h-52 overflow-y-auto divide-y divide-slate-200 dark:divide-white/[0.08] rounded-lg border border-slate-200 dark:border-white/[0.08]">
                    {dueAlerts.map((item) => (
                      <div key={item.id} className="px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white truncate">
                            {item.vendorName}{' '}
                            <span className="font-normal text-slate-500 dark:text-slate-400">
                              · {item.sourceLabel}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {item.title}
                          </p>
                        </div>
                        <span className="font-mono tabular-nums text-[11px] text-amber-700 dark:text-amber-300 shrink-0">
                          {item.dueDate} ({item.daysRemaining} dgr)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Mejl skickas direkt från ditt inloggade Google-konto via Gmail. Inga lösenord eller mejl lagras på servern.
              </p>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={sendingEmail}
                onClick={() => setConfirmModalOpen(false)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.09] disabled:opacity-50"
              >
                Avbryt
              </button>
              <button
                type="button"
                disabled={sendingEmail}
                onClick={() => void handleConfirmSendGmail()}
                className="btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-white disabled:opacity-50"
              >
                {sendingEmail ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Skickar via Gmail...
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    Skicka e-post nu
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

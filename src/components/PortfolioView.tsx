import { useState, useEffect } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CalendarPlus,
  CheckSquare,
  Loader2,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  DealRecord,
  EmailAlertDelivery,
  EmailAlertSettings,
  UiMode,
  UserBookmarkRecord,
  UserClaimRecord,
  UserProfile,
} from '../types/deals.ts';
import { daysUntilDate, formatUsd } from '../utils/dealLogic.ts';
import {
  buildClaimCalendarEvent,
  buildIcsCalendar,
  downloadIcsFile,
} from '../utils/calendarExport.ts';
import { authFetch } from '../lib/firebase.ts';
import { SpotlightCard } from './SpotlightCard.tsx';
import { RunwayPlannerSection } from './RunwayPlannerSection.tsx';
import { AccountingExportSection } from './AccountingExportSection.tsx';
import { EmailAlertsSection } from './EmailAlertsSection.tsx';

interface PortfolioViewProps {
  uiMode: UiMode;
  deals: DealRecord[];
  claims: UserClaimRecord[];
  bookmarks: UserBookmarkRecord[];
  profile: UserProfile;
  favoriteDealIds: number[];
  isSignedIn: boolean;
  userEmail: string | null;
  alertSettings: EmailAlertSettings | null;
  alertDeliveries: EmailAlertDelivery[];
  preselectedDeal: DealRecord | null;
  onClearPreselectedDeal: () => void;
  onRequestSignIn: () => void;
  onClaimAdded: (claim: UserClaimRecord) => void;
  onClaimDeleted: (claimId: number) => void;
  onAlertSettingsUpdated: (settings: EmailAlertSettings) => void;
  onAlertDeliveryLogged: (delivery: EmailAlertDelivery) => void;
  onSelectDeal?: (deal: DealRecord) => void;
}

const SWEDISH_CHECKLIST = [
  {
    id: 'pack',
    title: 'Förbered standardiserat svenskt ansökningspaket',
    detail:
      'Org.nr & momsreg (Bolagsverket/Skatteverket), mänskligt skriven hemsida (ej AI-slop), domänmejl, verifierad GitHub/LinkedIn samt förskapade Billing IDs.',
  },
  {
    id: 'vinnova',
    title: 'Dag 1–2: Kontrollera Vinnova Innovativa Startups (500 000 SEK) & NCSC',
    detail:
      'Brådskande Vinnova-deadline 12 januari 2027 kl. 14:00. Granska även NCSC:s cybersäkerhetsstöd (upp till 1 000 000 SEK, 50% stödgrad).',
  },
  {
    id: 'zero-cost',
    title: 'Dag 2–3: Hämta noll-kostnadsverktyg för agentbygge',
    detail:
      'Aktivera Exa Starter ($10/mån utan kort), Firecrawl Free (1 000 krediter/mån) och Cloudflare Free (Workers + R2 10 GB med $0 egress).',
  },
  {
    id: 'self-serve',
    title: 'Dag 4–5: Sekvensera self-serve startup-krediter',
    detail:
      'Sök Cloudflare for Startups ($10 000) och E2B ($20 000). Vänta med AWS/Azure/GCP tills MVP:n faktiskt bränner compute så kreditfönstret inte löper ut i onödan.',
  },
  {
    id: 'card-vat',
    title: 'Betalkort & svensk omvänd moms (reverse charge)',
    detail:
      'Använd bankutfärdat företagskort (t.ex. Revolut Business / Wise, ej prepaid BIN), stäng av VPN vid registrering och bokför omvänd skattskyldighet på utländsk SaaS/moln.',
  },
  {
    id: 'cost-traps',
    title: 'Aktivera budgetlarm (25/50/75/90%) & undvik egress-fällor',
    detail:
      'Lägg dataset i Cloudflare R2 ($0 egress), undvik multi-AZ AWS NAT Gateway ($32,40/mån/AZ) och sätt nattlig avstängning på staging-instanser.',
  },
];

export function PortfolioView({
  uiMode,
  deals,
  claims,
  bookmarks,
  profile,
  favoriteDealIds,
  isSignedIn,
  userEmail,
  alertSettings,
  alertDeliveries,
  preselectedDeal,
  onClearPreselectedDeal,
  onRequestSignIn,
  onClaimAdded,
  onClaimDeleted,
  onAlertSettingsUpdated,
  onAlertDeliveryLogged,
  onSelectDeal,
}: PortfolioViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [dealId, setDealId] = useState<string>('');
  const [accountAlias, setAccountAlias] = useState('');
  const [activatedAt, setActivatedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiresAt, setExpiresAt] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 12);
    return d.toISOString().slice(0, 10);
  });
  const [creditAmountUsd, setCreditAmountUsd] = useState('');
  const [autoBillsAfterExpiry, setAutoBillsAfterExpiry] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>(() => {
    try {
      const stored = localStorage.getItem('devdeal_swedish_checklist');
      return stored ? (JSON.parse(stored) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    if (preselectedDeal) {
      setDealId(String(preselectedDeal.id));
      setCreditAmountUsd(
        preselectedDeal.valueUsdMin !== null ? String(preselectedDeal.valueUsdMin) : '',
      );
      if (preselectedDeal.validityMonths) {
        const d = new Date();
        d.setMonth(d.getMonth() + preselectedDeal.validityMonths);
        setExpiresAt(d.toISOString().slice(0, 10));
      }
      setAccountAlias(`${preselectedDeal.vendorDomain.split('.')[0]}-dev-ab`);
      setShowForm(true);
      onClearPreselectedDeal();
    }
  }, [preselectedDeal, onClearPreselectedDeal]);

  const toggleChecklist = (id: string) => {
    setCheckedSteps((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem('devdeal_swedish_checklist', JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequestSignIn();
      return;
    }
    if (!dealId || !accountAlias.trim() || !activatedAt || !expiresAt) {
      setError('Välj erbjudande samt ange kontoalias, startdatum och utgångsdatum.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const response = await authFetch('/api/claims', {
        method: 'POST',
        body: JSON.stringify({
          dealId: Number(dealId),
          accountAlias: accountAlias.trim(),
          activatedAt,
          expiresAt,
          creditAmountUsd: creditAmountUsd !== '' ? Number(creditAmountUsd) : null,
          autoBillsAfterExpiry,
          notes: notes.trim() || null,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Kunde inte spara aktiverad kredit.');
      }
      onClaimAdded(data.claim);
      setShowForm(false);
      setAccountAlias('');
      setCreditAmountUsd('');
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunde inte registrera krediten.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    setError(null);
    try {
      const response = await authFetch(`/api/claims/${id}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Kunde inte ta bort kreditposten.');
      }
      onClaimDeleted(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Borttagning misslyckades.');
    } finally {
      setDeletingId(null);
    }
  };

  const totalClaimedUsd = claims.reduce((sum, c) => sum + (c.creditAmountUsd ?? 0), 0);

  const inputClass =
    'w-full rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#070B13] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
            Mina aktiverade krediter &amp; utgångslarm
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Håll koll på när molnkrediter löper ut och slår över till pay-as-you-go eller kontostängning (30 / 14 / 3 dagars larmnivåer).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="btn-luxe-primary inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          {showForm ? 'Stäng formulär' : 'Registrera aktiverad kredit'}
        </button>
      </div>

      {/* Add Claim Form */}
      {showForm && (
        <SpotlightCard className="p-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              Ny kreditbevakning (Anti-auto-billing)
            </h2>

            {error && (
              <div className="p-3 rounded-lg border border-red-200 dark:border-rose-500/30 bg-red-50 dark:bg-rose-950/40 text-xs text-red-800 dark:text-rose-200">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="claim-deal" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Erbjudande / Program *
                </label>
                <select
                  id="claim-deal"
                  required
                  value={dealId}
                  onChange={(e) => {
                    setDealId(e.target.value);
                    const found = deals.find((d) => String(d.id) === e.target.value);
                    if (found && found.valueUsdMin !== null && !creditAmountUsd) {
                      setCreditAmountUsd(String(found.valueUsdMin));
                    }
                  }}
                  className={inputClass}
                >
                  <option value="">Välj erbjudande…</option>
                  {deals.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.vendorName} — {d.valueDisplay}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="claim-alias" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Kontoalias (aldrig lösenord/kortnr) *
                </label>
                <input
                  id="claim-alias"
                  type="text"
                  required
                  value={accountAlias}
                  onChange={(e) => setAccountAlias(e.target.value)}
                  placeholder="t.ex. mitt-ab-aws-prod"
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="claim-start" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Aktiveringsdatum *
                </label>
                <input
                  id="claim-start"
                  type="date"
                  required
                  value={activatedAt}
                  onChange={(e) => setActivatedAt(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label htmlFor="claim-end" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Förfallodatum *
                </label>
                <input
                  id="claim-end"
                  type="date"
                  required
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label htmlFor="claim-amount" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Kreditbelopp (USD)
                </label>
                <input
                  id="claim-amount"
                  type="number"
                  min="0"
                  value={creditAmountUsd}
                  onChange={(e) => setCreditAmountUsd(e.target.value)}
                  placeholder="5000"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoBillsAfterExpiry}
                  onChange={(e) => setAutoBillsAfterExpiry(e.target.checked)}
                  className="rounded border-slate-300 dark:border-white/20 dark:bg-[#070B13] text-[#0369A1] dark:text-sky-400"
                />
                Slår över till automatisk kortdebitering (pay-as-you-go) vid utgång
              </label>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {isSignedIn ? 'Spara i portfölj' : 'Logga in och spara'}
              </button>
            </div>
          </form>
        </SpotlightCard>
      )}

      {/* Active Credits Table */}
      <div className="specular-top bg-white dark:bg-[#0D121D]/90 border border-slate-200 dark:border-white/[0.08] rounded-xl backdrop-blur-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#0369A1] dark:text-sky-400" />
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              Bevakade krediter ({claims.length})
            </h2>
          </div>
          <div className="flex items-center gap-3">
            {claims.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const events = claims.map(buildClaimCalendarEvent);
                  const ics = buildIcsCalendar(events, 'PEACE LOVE & CLOUD CREDIT — Aktiverade Krediter');
                  downloadIcsFile(ics, 'devdeal-kreditlarm.ics');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.09] transition-colors whitespace-nowrap"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400" />
                Exportera larm (.ics)
              </button>
            )}
            <span className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
              Totalt aktivt: {formatUsd(totalClaimedUsd)}
            </span>
          </div>
        </div>

        {!isSignedIn ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Logga in för att spara och synkronisera dina aktiverade krediter i PostgreSQL.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Dina kontoalias, förfallodatum och auto-billing-varningar lagras säkert knutna till ditt Google-konto.
            </p>
            <button
              type="button"
              onClick={onRequestSignIn}
              className="btn-luxe-primary px-4 py-2 text-xs font-medium rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] transition-colors"
            >
              Logga in med Google
            </button>
          </div>
        ) : claims.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Inga aktiverade krediter registrerade ännu.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Klicka på ett erbjudande i katalogen eller registrera en befintlig AWS/Azure/GCP-kredit ovan.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.03] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3">Leverantör &amp; kontoalias</th>
                  <th className="py-3 px-3 text-right">Kredit</th>
                  <th className="py-3 px-3">Aktiverad</th>
                  <th className="py-3 px-3">Förfaller</th>
                  <th className="py-3 px-3">Larmstatus</th>
                  <th className="py-3 pl-3 pr-5 text-right">Ta bort</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {claims.map((claim) => {
                  const days = daysUntilDate(claim.expiresAt);
                  let statusLabel = 'Trygg marginal';
                  let statusClass = 'text-emerald-700 dark:text-emerald-400';

                  if (days !== null && days < 0) {
                    statusLabel = 'Utgången';
                    statusClass = 'text-red-700 dark:text-rose-400 font-semibold';
                  } else if (days !== null && days <= 3) {
                    statusLabel = `KRITISK: ${days} dgr kvar`;
                    statusClass = 'text-red-700 dark:text-rose-400 font-semibold';
                  } else if (days !== null && days <= 14) {
                    statusLabel = `Varning: ${days} dgr kvar`;
                    statusClass = 'text-amber-700 dark:text-amber-400 font-semibold';
                  } else if (days !== null && days <= 30) {
                    statusLabel = `Snart utgång: ${days} dgr kvar`;
                    statusClass = 'text-amber-700 dark:text-amber-400 font-medium';
                  } else if (days !== null) {
                    statusLabel = `${days} dagar kvar`;
                  }

                  return (
                    <tr key={claim.id} className="hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors">
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="font-semibold text-slate-950 dark:text-white">
                          {claim.vendorName || 'Leverantör'}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                          {claim.accountAlias}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatUsd(claim.creditAmountUsd)}
                      </td>
                      <td className="py-3.5 px-3 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
                        {claim.activatedAt}
                      </td>
                      <td className="py-3.5 px-3 font-mono tabular-nums text-xs text-slate-900 dark:text-slate-200">
                        {claim.expiresAt}
                      </td>
                      <td className="py-3.5 px-3 text-xs">
                        <div className={statusClass}>{statusLabel}</div>
                        {claim.autoBillsAfterExpiry && (
                          <div className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            <AlertTriangle className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                            Auto-billing efter utgång
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              const ev = buildClaimCalendarEvent(claim);
                              const ics = buildIcsCalendar([ev], `DevDeal — ${claim.accountAlias}`);
                              downloadIcsFile(ics, `devdeal-larm-${claim.accountAlias}.ics`);
                            }}
                            title="Exportera 30/14/3-dagars påminnelse (.ics)"
                            aria-label={`Exportera kalenderlarm för ${claim.accountAlias}`}
                            className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-[#0369A1] dark:hover:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-500/15 transition-colors"
                          >
                            <CalendarPlus className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(claim.id)}
                            disabled={deletingId === claim.id}
                            aria-label={`Ta bort bevakning för ${claim.accountAlias}`}
                            className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-500/15 transition-colors"
                          >
                            {deletingId === claim.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Accounting Export (CSV & JSON) */}
      <AccountingExportSection
        deals={deals}
        claims={claims}
        bookmarks={bookmarks}
        profile={profile}
      />

      {/* Email Alert Notifications via Gmail */}
      <EmailAlertsSection
        deals={deals}
        claims={claims}
        bookmarks={bookmarks}
        profile={profile}
        isSignedIn={isSignedIn}
        userEmail={userEmail}
        alertSettings={alertSettings}
        alertDeliveries={alertDeliveries}
        onRequestSignIn={onRequestSignIn}
        onAlertSettingsUpdated={onAlertSettingsUpdated}
        onAlertDeliveryLogged={onAlertDeliveryLogged}
      />

      {/* 24-Month Credit Runway Planner & 7-Day Checklist (Nerd mode only) */}
      {uiMode === 'nerd' && (
        <>
          <RunwayPlannerSection
            deals={deals}
            favoriteDealIds={favoriteDealIds}
            onSelectDeal={onSelectDeal}
          />

          {/* Swedish 7-Day Action Plan & Cost-Trap Checklist */}
          <SpotlightCard className="p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                Svensk 7-dagars handlingsplan &amp; kostnadsskydd
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Bocka av stegen när du förbereder bolagspaket, undviker kortnekanden och sekvenserar dina molnkrediter.
              </p>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-white/[0.06] border-t border-slate-100 dark:border-white/[0.06]">
              {SWEDISH_CHECKLIST.map((item) => {
                const done = Boolean(checkedSteps[item.id]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleChecklist(item.id)}
                    className="w-full py-3.5 flex items-start gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-white/[0.04] transition-colors px-2 -mx-2 rounded-lg"
                  >
                    {done ? (
                      <CheckSquare className="w-4 h-4 text-[#0369A1] dark:text-sky-400 mt-0.5 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 dark:text-slate-500 mt-0.5 shrink-0" />
                    )}
                    <div>
                      <p
                        className={`text-sm font-medium ${
                          done
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </SpotlightCard>
        </>
      )}
    </div>
  );
}

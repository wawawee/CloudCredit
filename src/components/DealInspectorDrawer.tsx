import { useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  CalendarPlus,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  CLOUD_PROVIDER_LABELS,
  DEAL_TYPE_LABELS,
  type DealRecord,
  type LiveVerificationResult,
  type UiMode,
} from '../types/deals.ts';
import { daysUntilDate, formatUsd, isSafeHttpUrl } from '../utils/dealLogic.ts';
import {
  buildDealDeadlineCalendarEvent,
  buildIcsCalendar,
  downloadIcsFile,
} from '../utils/calendarExport.ts';
import { MarkdownContent } from './MarkdownContent.tsx';

interface DealInspectorDrawerProps {
  uiMode: UiMode;
  deal: DealRecord | null;
  isBookmarked: boolean;
  onToggleBookmark: (dealId: number) => void;
  onClose: () => void;
  onClaimDeal: (deal: DealRecord) => void;
  onDealVerified: (dealId: number, verifiedAt: string) => void;
}

export function DealInspectorDrawer({
  uiMode,
  deal,
  isBookmarked,
  onToggleBookmark,
  onClose,
  onClaimDeal,
  onDealVerified,
}: DealInspectorDrawerProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState<LiveVerificationResult | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [lastDealId, setLastDealId] = useState<number | null>(null);

  if (!deal) return null;

  if (lastDealId !== deal.id) {
    setLastDealId(deal.id);
    setVerification(null);
    setVerifyError(null);
    setCopiedCode(false);
  }

  const daysLeft = daysUntilDate(deal.offerDeadlineAt);

  const handleCopyCode = async () => {
    if (!deal.promoCode) return;
    try {
      await navigator.clipboard.writeText(deal.promoCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleVerifyLive = async () => {
    setVerifying(true);
    setVerifyError(null);
    try {
      const response = await fetch('/api/deals/verify-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dealId: deal.id,
          query: `Verifiera aktuella villkor och behörighetskrav för ${deal.vendorName}: ${deal.title}`,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Kunde inte verifiera erbjudandet just nu.');
      }
      setVerification(data.verification);
      onDealVerified(deal.id, data.verification.verifiedAt);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Verifieringen misslyckades.');
    } finally {
      setVerifying(false);
    }
  };

  const safeRedemptionUrl = isSafeHttpUrl(deal.redemptionUrl) ? deal.redemptionUrl : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 dark:bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Detaljer för ${deal.vendorName}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-[#0A0F1A] h-full border-l border-slate-200 dark:border-white/[0.09] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0D121D]/70 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-200">{deal.vendorName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#0369A1] dark:text-sky-400">
                {CLOUD_PROVIDER_LABELS[deal.cloudProvider]}
              </span>
              {uiMode === 'nerd' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{CATEGORY_LABELS[deal.category]}</span>
                  <span aria-hidden="true">·</span>
                  <span>{DEAL_TYPE_LABELS[deal.dealType]}</span>
                </>
              )}
            </div>
            <h2 className="font-display text-xl font-semibold text-slate-950 dark:text-white mt-1.5 leading-snug">
              {deal.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Stäng detaljpanel"
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Honest value comparison (simplified in Normal mode) */}
          {uiMode === 'normal' ? (
            <div className="pb-5 border-b border-slate-200 dark:border-white/[0.08]">
              <p className="text-xs text-slate-500 dark:text-slate-400">Vad du får</p>
              <p className="font-mono tabular-nums text-2xl font-semibold text-slate-950 dark:text-white mt-1">
                {deal.valueDisplay}
              </p>
              {deal.validityMonths && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Giltigt i {deal.validityMonths} månader
                </p>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 pb-5 border-b border-slate-200 dark:border-white/[0.08]">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Direkt nåbart utan VC</p>
                <p className="font-mono tabular-nums text-2xl font-semibold text-slate-950 dark:text-white mt-1">
                  {deal.valueUsdMin !== null ? formatUsd(deal.valueUsdMin) : deal.valueDisplay}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{deal.valueDisplay}</p>
              </div>
              <div className="pl-4 border-l border-slate-200 dark:border-white/[0.08]">
                <p className="text-xs text-slate-500 dark:text-slate-400">Max villkorat (VC / milstolpar)</p>
                <p className="font-mono tabular-nums text-2xl font-semibold text-slate-700 dark:text-slate-300 mt-1">
                  {deal.valueUsdMax !== null ? formatUsd(deal.valueUsdMax) : '—'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {deal.validityMonths ? `Giltighet: ${deal.validityMonths} mån` : 'Löpande / Always Free'}
                </p>
              </div>
            </div>
          )}

          {/* Urgent deadline warning if applicable */}
          {daysLeft !== null && daysLeft >= 0 && (
            <div className="p-4 rounded-lg border border-red-200 dark:border-rose-500/30 bg-red-50/70 dark:bg-rose-950/35 text-sm text-red-900 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-semibold">
                  Ansökningsdeadline om {daysLeft} dagar ({deal.offerDeadlineAt?.slice(0, 10)})
                </p>
                <p className="text-xs text-red-800 dark:text-rose-300/90 mt-1">
                  Förbered bolagspaket (org.nr, aktiv hemsida och företagsmejl) i god tid före stängning.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const ev = buildDealDeadlineCalendarEvent(deal);
                  if (!ev) return;
                  const ics = buildIcsCalendar([ev], `DevDeal — ${deal.vendorName}`);
                  downloadIcsFile(ics, `devdeal-deadline-${deal.slug}.ics`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-red-300 dark:border-rose-400/35 bg-white dark:bg-rose-950/60 text-red-900 dark:text-rose-100 hover:bg-red-50 dark:hover:bg-rose-900/50 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                Kalender (.ics)
              </button>
            </div>
          )}

          {/* Promo code block */}
          {deal.promoCode && (
            <div className="flex items-center justify-between gap-4 p-4 rounded-lg border border-slate-200 dark:border-white/[0.09] bg-slate-50 dark:bg-white/[0.04]">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Kampanjkod {deal.isAffiliateOrCreatorLink ? '· Kreatörs-/reklamlänk' : ''}
                </p>
                <p className="font-mono text-base font-semibold text-slate-950 dark:text-sky-300 mt-0.5">
                  {deal.promoCode}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.05] text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.1] transition-colors whitespace-nowrap shrink-0"
              >
                {copiedCode ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedCode ? 'Kopierad' : 'Kopiera kod'}
              </button>
            </div>
          )}

          {/* Eligibility matrix (Nerd mode only) */}
          {uiMode === 'nerd' && (
          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Behörighetsgrindar
            </h3>
            <dl className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs border-t border-slate-200 dark:border-white/[0.08] pt-3">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Bootstrapped (utan VC)</dt>
                <dd
                  className={
                    deal.bootstrappedOk
                      ? 'font-medium text-emerald-700 dark:text-emerald-400'
                      : 'font-medium text-amber-700 dark:text-amber-400'
                  }
                >
                  {deal.bootstrappedOk ? 'Ja' : 'Kräver VC'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Sverige / EU</dt>
                <dd
                  className={
                    deal.euSwedenEligible
                      ? 'font-medium text-emerald-700 dark:text-emerald-400'
                      : 'font-medium text-red-700 dark:text-rose-400'
                  }
                >
                  {deal.euSwedenEligible ? 'Berättigat' : 'Begränsat'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Registrerat bolag</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {deal.requiresRegisteredCompany ? 'Krävs (t.ex. AB)' : 'Ej krav'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Kreditkort</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {deal.requiresCreditCard ? 'Krävs vid start' : 'Inget kortkrav'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Dataträning opt-in</dt>
                <dd
                  className={
                    deal.dataTrainingOptInRequired
                      ? 'font-semibold text-amber-700 dark:text-amber-400'
                      : 'font-medium text-emerald-700 dark:text-emerald-400'
                  }
                >
                  {deal.dataTrainingOptInRequired ? 'Ja — undvik känslig kod' : 'Nej'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Senast verifierad</dt>
                <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {deal.lastVerifiedAt}
                </dd>
              </div>
            </dl>
          </div>
          )}

          {/* Conditions & Pitfalls */}
          <div className="space-y-3">
            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                Villkor och omfattning
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {deal.conditionsSummary}
              </p>
            </div>

            {deal.pitfallWarning && (
              <div className="p-4 rounded-lg border border-amber-200 dark:border-amber-500/25 bg-amber-50/70 dark:bg-amber-500/[0.08] space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Fallgrop och kostnadsvarning</span>
                </div>
                <p className="text-sm text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
                  {deal.pitfallWarning}
                </p>
              </div>
            )}

            {uiMode === 'nerd' && (
              <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] text-xs text-slate-500 dark:text-slate-400 space-y-1">
                <p>
                  <span className="font-medium text-slate-700 dark:text-slate-200">Källbelägg:</span> “
                  {deal.evidenceQuote}”
                </p>
                <p>
                  Källa: {deal.sourceLabel} · Observerad i {deal.sightingCount} källor
                  {deal.isAffiliateOrCreatorLink ? ' · Marknadsföring / kreatörslänk' : ''}
                </p>
              </div>
            )}
          </div>

          {/* Live Google Search Verification (Nerd mode only) */}
          {uiMode === 'nerd' && (
          <div className="pt-4 border-t border-slate-200 dark:border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Live-kontroll med Google Sök
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Kontrollera aktuella villkor och eventuella regeländringar direkt mot webben.
                </p>
              </div>
              <button
                type="button"
                onClick={handleVerifyLive}
                disabled={verifying}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.09] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {verifying ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Globe className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400" />
                )}
                {verifying ? 'Verifierar…' : 'Verifiera live'}
              </button>
            </div>

            {verifyError && (
              <p className="text-xs text-red-700 dark:text-rose-200 bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-500/30 rounded-lg p-3">
                {verifyError}
              </p>
            )}

            {verification && (
              <div className="rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.03] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    Resultat från Google Sök
                  </span>
                  <span className="font-mono tabular-nums">{verification.verifiedAt}</span>
                </div>
                <MarkdownContent content={verification.summary} />
                {verification.sources.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-white/[0.08]">
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Källor
                    </p>
                    <ul className="space-y-1">
                      {verification.sources.map((src) => (
                        <li key={src.url}>
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-[#0369A1] dark:text-sky-400 hover:underline break-all"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span>{src.title || src.url}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0D121D]/90 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleBookmark(deal.id)}
              aria-pressed={isBookmarked}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                isBookmarked
                  ? 'border-sky-200 dark:border-sky-400/35 bg-sky-50 dark:bg-sky-500/15 text-[#0369A1] dark:text-sky-300'
                  : 'border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.09]'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
              {isBookmarked ? 'Sparad favorit' : 'Spara favorit'}
            </button>

            {uiMode === 'nerd' && (
              <button
                type="button"
                onClick={() => onClaimDeal(deal)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.09] transition-colors whitespace-nowrap shrink-0"
              >
                <BookmarkCheck className="w-4 h-4 text-[#0369A1] dark:text-sky-400" />
                Aktivera kredit
              </button>
            )}
          </div>

          {safeRedemptionUrl && (
            <a
              href={safeRedemptionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-luxe-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] transition-colors whitespace-nowrap shrink-0"
            >
              Öppna erbjudande
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

import { useEffect } from 'react';
import {
  AlertTriangle,
  Award,
  Bookmark,
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  FileText,
  Info,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  PROCUREMENT_CONTRACT_KIND_LABELS,
  PROCUREMENT_VALUE_KIND_LABELS,
  type FieldVerificationStatus,
  type GrantEvaluation,
  type OpportunitySourceProvenance,
  type ProcurementRecord,
} from '../types/opportunities.ts';
import type { UiMode } from '../types/deals.ts';
import { daysUntilIsoDate, formatSek } from '../utils/opportunityLogic.ts';
import { isSafeHttpUrl } from '../utils/dealLogic.ts';
import {
  buildIcsCalendar,
  downloadIcsFile,
  type CalendarEventInput,
} from '../utils/calendarExport.ts';

interface OpportunityInspectorDrawerProps {
  uiMode: UiMode;
  grantEvaluation: GrantEvaluation | null;
  procurement: ProcurementRecord | null;
  isBookmarked: boolean;
  onToggleBookmark: (id: string, type: 'grant' | 'procurement') => void;
  onClose: () => void;
}

function renderStatusBadge(status: FieldVerificationStatus) {
  if (status === 'missing_in_source') {
    return (
      <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-red-50 dark:bg-rose-500/15 text-red-700 dark:text-rose-300 border border-red-200/80 dark:border-rose-400/25">
        Uppgiften saknas i originalet
      </span>
    );
  }
  if (status === 'not_checked') {
    return (
      <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-400/25">
        Inte kontrollerat
      </span>
    );
  }
  return (
    <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/[0.08]">
      Demoregistrerad
    </span>
  );
}

function ProvenanceSection({ source }: { source: OpportunitySourceProvenance }) {
  return (
    <div className="pt-4 border-t border-slate-200 dark:border-white/[0.08] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          Källa, bilagor &amp; ändringar
        </h3>
        <span className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
          Demodata · ej liveverifierat ({source.version})
        </span>
      </div>

      <dl className="space-y-2.5 text-xs">
        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.07] space-y-1">
          <div className="flex items-center justify-between gap-2">
            <dt className="font-medium text-slate-800 dark:text-slate-200">Var beloppet kommer ifrån</dt>
            {renderStatusBadge(source.amountStatus)}
          </div>
          <dd className="text-slate-600 dark:text-slate-400 leading-relaxed">{source.amountSource}</dd>
        </div>

        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.07] space-y-1">
          <div className="flex items-center justify-between gap-2">
            <dt className="font-medium text-slate-800 dark:text-slate-200">Var datumet kommer ifrån</dt>
            {renderStatusBadge(source.dateStatus)}
          </div>
          <dd className="text-slate-600 dark:text-slate-400 leading-relaxed">{source.dateSource}</dd>
        </div>

        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.07] space-y-1">
          <div className="flex items-center justify-between gap-2">
            <dt className="font-medium text-slate-800 dark:text-slate-200">Var villkoren kommer ifrån</dt>
            {renderStatusBadge(source.termsStatus)}
          </div>
          <dd className="text-slate-600 dark:text-slate-400 leading-relaxed">{source.termsSource}</dd>
        </div>
      </dl>

      {source.attachmentsRead.length > 0 && (
        <div>
          <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Läsning av bilagor (demo)
          </p>
          <ul className="space-y-1">
            {source.attachmentsRead.map((att) => (
              <li
                key={att}
                className="inline-flex items-center gap-1.5 mr-3 text-xs font-mono text-slate-700 dark:text-slate-300"
              >
                <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{att}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {source.changelog.length > 0 && (
        <div>
          <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Senaste ändringar
          </p>
          <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
            {source.changelog.map((entry, idx) => (
              <li key={idx} className="leading-relaxed">
                • {entry}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-[11px] text-slate-500 dark:text-slate-500">
        Källa: {source.sourceName} · Demokopia uppdaterad {source.fetchedAt}
      </p>
    </div>
  );
}

export function OpportunityInspectorDrawer({
  uiMode,
  grantEvaluation,
  procurement,
  isBookmarked,
  onToggleBookmark,
  onClose,
}: OpportunityInspectorDrawerProps) {
  const isOpen = Boolean(grantEvaluation || procurement);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!grantEvaluation && !procurement) return null;

  const isGrant = Boolean(grantEvaluation);
  const grant = grantEvaluation?.grant ?? null;
  const activeItem = grant ?? procurement!;
  const safeUrl = isSafeHttpUrl(activeItem.source.url) ? activeItem.source.url : null;

  const handleExportCalendar = () => {
    const events: CalendarEventInput[] = [];
    if (grant && grant.closesAt) {
      events.push({
        uid: `grant-${grant.id}@grantr.demo`,
        date: grant.closesAt,
        title: `Sista ansökningsdag: ${grant.title} (${grant.issuer})`,
        description: `${grant.amountDisplay}. ${grant.supportRateDisplay}. Demopost — kontrollera alltid originalkälla före inskick.`,
        url: safeUrl ?? undefined,
      });
    } else if (procurement) {
      if (procurement.questionsDeadlineAt) {
        events.push({
          uid: `proc-qa-${procurement.id}@grantr.demo`,
          date: procurement.questionsDeadlineAt,
          title: `Sista frågedag (Q&A): ${procurement.title} (${procurement.issuer})`,
          description: `CPV ${procurement.cpvCode}. ${procurement.valueDisplay}.`,
          url: safeUrl ?? undefined,
        });
      }
      if (procurement.submissionDeadlineAt) {
        events.push({
          uid: `proc-sub-${procurement.id}@grantr.demo`,
          date: procurement.submissionDeadlineAt,
          title: `Sista anbudsdag: ${procurement.title} (${procurement.issuer})`,
          description: `CPV ${procurement.cpvCode}. ${procurement.valueDisplay}.`,
          url: safeUrl ?? undefined,
        });
      }
    }
    if (events.length === 0) return;
    const ics = buildIcsCalendar(events, `${activeItem.issuer} — ${activeItem.title}`);
    downloadIcsFile(ics, `${activeItem.id}-deadline.ics`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 dark:bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Detaljer för ${activeItem.title}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-[#0A0F1A] h-full border-l border-slate-200 dark:border-white/[0.09] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header (matches DealInspectorDrawer) */}
        <div className="px-6 py-5 border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0D121D]/70 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-[#0369A1] dark:text-sky-400">
                {activeItem.issuer}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {grant
                  ? grant.roundLabel
                  : procurement?.lotLabel ?? PROCUREMENT_CONTRACT_KIND_LABELS[procurement!.contractKind]}
              </span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-400/25">
                Demodata
              </span>
            </div>
            <h2 className="font-display text-xl font-semibold text-slate-950 dark:text-white mt-1.5 leading-snug">
              {activeItem.title}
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

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {isGrant && grant && grantEvaluation ? (
            <>
              {/* 1. Vad kan jag söka? & När stänger det? */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-5 border-b border-slate-200 dark:border-white/[0.08]">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Vad kan jag söka?
                  </p>
                  <p className="font-mono tabular-nums text-xl font-bold text-slate-950 dark:text-white mt-1">
                    {grantEvaluation.formulaCalculation
                      ? formatSek(grantEvaluation.formulaCalculation.calculatedSek)
                      : grant.amountDisplay}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    {grant.supportRateDisplay}
                  </p>
                  {grant.totalCallPoolDisplay && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                      {grant.totalCallPoolDisplay}
                    </p>
                  )}
                </div>

                <div className="sm:pl-4 sm:border-l border-slate-200 dark:border-white/[0.08] flex flex-col justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      När stänger det?
                    </p>
                    <p className="font-mono tabular-nums text-xl font-bold text-slate-950 dark:text-white mt-1">
                      {grant.closesAt ?? 'Datum saknas'}
                    </p>
                    {grant.closesAt && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                        {(() => {
                          const d = daysUntilIsoDate(grant.closesAt);
                          if (d === null) return '';
                          if (d < 0) return `Stängde för ${Math.abs(d)} dagar sedan`;
                          return `${d} dagar kvar${grant.opensAt ? ` · Öppnade ${grant.opensAt}` : ''}`;
                        })()}
                      </p>
                    )}
                  </div>
                  {grant.closesAt && (
                    <button
                      type="button"
                      onClick={handleExportCalendar}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.08] self-start"
                    >
                      <CalendarPlus className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400" />
                      Lägg i kalender (.ics)
                    </button>
                  )}
                </div>
              </div>

              {/* Formula explanation block (e.g. LOK 2 500 + 10 × 150 = 4 000 kr) */}
              {grantEvaluation.formulaCalculation && (
                <div className="p-4 rounded-lg border border-sky-200 dark:border-sky-400/25 bg-sky-50/70 dark:bg-sky-500/[0.08] space-y-1.5">
                  <p className="text-xs font-semibold text-[#0369A1] dark:text-sky-300">
                    Delberäkning utifrån antal aktiviteter
                  </p>
                  <p className="font-mono text-base font-bold text-slate-950 dark:text-white">
                    {grantEvaluation.formulaCalculation.expression}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {grantEvaluation.formulaCalculation.partialNote}
                  </p>
                </div>
              )}

              {/* 2. Varför stödet passar */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Varför stödet passar
                </h3>
                <ul className="space-y-1.5">
                  {grantEvaluation.fitReasons.map((reason, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 3. Eventuella avgörande hinder */}
              {grantEvaluation.blockers.length > 0 && (
                <div className="p-4 rounded-lg border border-amber-200 dark:border-amber-500/25 bg-amber-50/70 dark:bg-amber-500/[0.08] space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Viktiga hinder &amp; begränsningar att bevaka</span>
                  </div>
                  <ul className="space-y-1 text-sm text-amber-900/90 dark:text-amber-200/90">
                    {grantEvaluation.blockers.map((blocker, idx) => (
                      <li key={idx}>• {blocker}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 4. Relevanta återstående krav (visas en gång vardera, frågar aldrig på nytt) */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Relevanta krav att kontrollera
                </h3>
                {grantEvaluation.remainingRequirements.length === 0 ? (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Huvudkraven för den här utlysningen är redan besvarade i din projektbeskrivning.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                    {grantEvaluation.remainingRequirements.map((req) => (
                      <li key={req.id} className="flex items-start gap-2">
                        <span className="text-slate-400 mt-0.5">•</span>
                        <span>{req.label}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* 5. Villkor & underlag */}
              <div className="space-y-3">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                    Villkor &amp; omfattning
                  </h3>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {grant.conditionsSummary}
                  </p>
                </div>

                {grant.documentsNeeded.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                      Underlag som behövs
                    </h3>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                      {grant.documentsNeeded.map((doc) => (
                        <li
                          key={doc}
                          className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-white/[0.03]"
                        >
                          {doc}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {uiMode === 'nerd' && <ProvenanceSection source={grant.source} />}
            </>
          ) : (
            procurement && (
              <>
                {/* Procurement 1. Value & Contract Kind + Deadlines */}
                <div className="p-3 rounded-lg border border-sky-200/80 dark:border-sky-400/20 bg-sky-50/60 dark:bg-sky-500/[0.08] text-xs text-slate-700 dark:text-sky-100 flex items-start gap-2">
                  <Info className="w-4 h-4 text-[#0369A1] dark:text-sky-400 shrink-0 mt-0.5" />
                  <span>
                    Offentlig upphandling är en <strong>affärsmöjlighet (kontrakt)</strong>, inte ett bidrag.
                    {procurement.contractKind === 'ramavtal'
                      ? ' Ramavtalets takvärde är högsta möjliga avropsram för samtliga leverantörer — inte garanterad försäljning.'
                      : ''}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-5 border-b border-slate-200 dark:border-white/[0.08]">
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {PROCUREMENT_VALUE_KIND_LABELS[procurement.valueKind]}
                    </p>
                    <p className="font-mono tabular-nums text-xl font-bold text-slate-950 dark:text-white mt-1">
                      {procurement.valueDisplay}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      Avtalsform: {PROCUREMENT_CONTRACT_KIND_LABELS[procurement.contractKind]} ·{' '}
                      {procurement.procedureType}
                    </p>
                    {procurement.contractKind === 'ramavtal' && procurement.estimatedValueSek && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
                        Uppskattad avropsvolym: ca {formatSek(procurement.estimatedValueSek)}
                      </p>
                    )}
                  </div>

                  <div className="sm:pl-4 sm:border-l border-slate-200 dark:border-white/[0.08] space-y-2">
                    <div>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Sista frågedag (Q&amp;A)
                      </p>
                      <p className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                        {procurement.questionsDeadlineAt ?? 'Uppgift saknas'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Sista anbudsdag
                      </p>
                      <p className="font-mono tabular-nums text-lg font-bold text-slate-950 dark:text-white mt-0.5">
                        {procurement.submissionDeadlineAt ?? 'Uppgift saknas'}
                      </p>
                    </div>
                    {(procurement.questionsDeadlineAt || procurement.submissionDeadlineAt) && (
                      <button
                        type="button"
                        onClick={handleExportCalendar}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.08]"
                      >
                        <CalendarPlus className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400" />
                        Lägg datum i kalender (.ics)
                      </button>
                    )}
                  </div>
                </div>

                {/* Procurement metadata strip */}
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.07]">
                    <dt className="text-slate-500 dark:text-slate-400">CPV-kod</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                      {procurement.cpvCode}
                    </dd>
                    <dd className="text-slate-600 dark:text-slate-400 mt-0.5">
                      {procurement.cpvLabel}
                    </dd>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.07]">
                    <dt className="text-slate-500 dark:text-slate-400">Leveransort</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white mt-0.5 inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400" />
                      {procurement.deliveryLocation.label}
                    </dd>
                    <dd className="text-slate-600 dark:text-slate-400 mt-0.5">
                      Köpare: {procurement.issuer}
                    </dd>
                  </div>
                </dl>

                {/* Mandatory Qualifications (SEPARATE from award criteria!) */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-red-700 dark:text-rose-400 shrink-0" />
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Obligatoriska kvalificeringskrav (måste uppfyllas)
                    </h3>
                  </div>
                  <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                    {procurement.mandatoryQualifications.map((req, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-red-600 dark:text-rose-400 font-bold mt-0.5">•</span>
                        <span>{req}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Award Criteria (SEPARATE — what scores points!) */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-[#0369A1] dark:text-sky-400 shrink-0" />
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Utvärderingskriterier (ger poäng)
                    </h3>
                  </div>
                  <div className="space-y-2">
                    {procurement.awardCriteria.map((crit, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.03]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            {crit.label}
                          </span>
                          <span className="font-mono text-xs font-semibold text-[#0369A1] dark:text-sky-300 whitespace-nowrap">
                            {crit.weightDisplay}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                          {crit.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {procurement.pitfallWarning && (
                  <div className="p-4 rounded-lg border border-amber-200 dark:border-amber-500/25 bg-amber-50/70 dark:bg-amber-500/[0.08] space-y-1">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-300">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Viktigt att tänka på</span>
                    </div>
                    <p className="text-sm text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
                      {procurement.pitfallWarning}
                    </p>
                  </div>
                )}

                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                    Anbudsunderlag
                  </h3>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed mb-2.5">
                    {procurement.conditionsSummary}
                  </p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                    {procurement.documentsNeeded.map((doc) => (
                      <li
                        key={doc}
                        className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-white/[0.07] bg-slate-50 dark:bg-white/[0.03]"
                      >
                        {doc}
                      </li>
                    ))}
                  </ul>
                </div>

                {uiMode === 'nerd' && <ProvenanceSection source={procurement.source} />}
              </>
            )
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0D121D]/90 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => onToggleBookmark(activeItem.id, activeItem.type)}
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

          {safeUrl && (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-luxe-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] transition-colors whitespace-nowrap shrink-0"
            >
              Öppna demokälla
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

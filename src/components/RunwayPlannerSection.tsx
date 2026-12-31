import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  GanttChart,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  CLOUD_PROVIDER_LABELS,
  type CloudProvider,
  type DealRecord,
} from '../types/deals.ts';
import { formatUsd } from '../utils/dealLogic.ts';
import { buildIcsCalendar, downloadIcsFile } from '../utils/calendarExport.ts';
import {
  RUNWAY_HORIZON_MONTHS,
  analyzeRunwayPlan,
  buildRecommendedRunwayPlan,
  formatRunwayMonthLabel,
  type RunwayPlanEntry,
} from '../utils/runwayPlanner.ts';
import { SpotlightCard } from './SpotlightCard.tsx';

interface RunwayPlannerSectionProps {
  deals: DealRecord[];
  favoriteDealIds: number[];
  onSelectDeal?: (deal: DealRecord) => void;
}

const STORAGE_KEY = 'devdeal_radar_runway_v1';

const PROVIDER_BAR_STYLES: Record<CloudProvider, string> = {
  aws: 'bg-amber-500/85 dark:bg-amber-400/25 border-amber-600/40 dark:border-amber-400/45 text-white dark:text-amber-200',
  azure: 'bg-sky-600/85 dark:bg-sky-400/25 border-sky-700/40 dark:border-sky-400/45 text-white dark:text-sky-200',
  gcp: 'bg-emerald-600/85 dark:bg-emerald-400/25 border-emerald-700/40 dark:border-emerald-400/45 text-white dark:text-emerald-200',
  digitalocean:
    'bg-blue-600/85 dark:bg-blue-400/25 border-blue-700/40 dark:border-blue-400/45 text-white dark:text-blue-200',
  cloudflare:
    'bg-orange-500/85 dark:bg-orange-400/25 border-orange-600/40 dark:border-orange-400/45 text-white dark:text-orange-200',
  ovhcloud:
    'bg-indigo-600/85 dark:bg-indigo-400/25 border-indigo-700/40 dark:border-indigo-400/45 text-white dark:text-indigo-200',
  oracle:
    'bg-rose-600/85 dark:bg-rose-400/25 border-rose-700/40 dark:border-rose-400/45 text-white dark:text-rose-200',
  other:
    'bg-slate-700/85 dark:bg-violet-400/25 border-slate-800/40 dark:border-violet-400/45 text-white dark:text-violet-200',
};

function loadStoredPlan(): RunwayPlanEntry[] | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(
      (item): item is RunwayPlanEntry =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.dealId === 'number' &&
        typeof item.startMonth === 'number' &&
        typeof item.durationMonths === 'number',
    );
  } catch {
    return null;
  }
}

export function RunwayPlannerSection({
  deals,
  favoriteDealIds,
  onSelectDeal,
}: RunwayPlannerSectionProps) {
  const [entries, setEntries] = useState<RunwayPlanEntry[]>(() => loadStoredPlan() ?? []);
  const [initializedFromCatalog, setInitializedFromCatalog] = useState(
    () => loadStoredPlan() !== null,
  );
  const [selectedAddDealId, setSelectedAddDealId] = useState('');
  const [baseDate] = useState(() => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  });

  // Auto-seed recommended 24-month sequence on first visit once deals load
  useEffect(() => {
    if (!initializedFromCatalog && deals.length > 0) {
      const recommended = buildRecommendedRunwayPlan(deals, favoriteDealIds);
      setEntries(recommended);
      setInitializedFromCatalog(true);
    }
  }, [deals, favoriteDealIds, initializedFromCatalog]);

  // Persist changes locally
  useEffect(() => {
    if (!initializedFromCatalog) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // ignore storage quota
    }
  }, [entries, initializedFromCatalog]);

  const analysis = useMemo(
    () => analyzeRunwayPlan(entries, deals, baseDate),
    [entries, deals, baseDate],
  );

  const availableDealsToAdd = useMemo(() => {
    const plannedIds = new Set(entries.map((e) => e.dealId));
    return deals
      .filter((d) => !plannedIds.has(d.id))
      .sort((a, b) => (b.valueUsdMin ?? 0) - (a.valueUsdMin ?? 0));
  }, [deals, entries]);

  const shiftStartMonth = (dealId: number, delta: number) => {
    setEntries((prev) =>
      prev.map((item) =>
        item.dealId === dealId
          ? {
              ...item,
              startMonth: Math.max(1, Math.min(RUNWAY_HORIZON_MONTHS, item.startMonth + delta)),
            }
          : item,
      ),
    );
  };

  const updateDuration = (dealId: number, durationMonths: number) => {
    setEntries((prev) =>
      prev.map((item) => (item.dealId === dealId ? { ...item, durationMonths } : item)),
    );
  };

  const removeEntry = (dealId: number) => {
    setEntries((prev) => prev.filter((item) => item.dealId !== dealId));
  };

  const handleAddDeal = () => {
    const id = Number(selectedAddDealId);
    if (!id) return;
    const deal = deals.find((d) => d.id === id);
    if (!deal) return;

    // Smart default start month: place after the latest major cloud or at month 1
    const lastStart = entries.reduce((max, e) => Math.max(max, e.startMonth), 1);
    const nextStart = entries.length === 0 ? 1 : Math.min(19, lastStart + 3);
    const duration = Math.min(12, Math.max(3, deal.validityMonths ?? 12));

    setEntries((prev) => [...prev, { dealId: id, startMonth: nextStart, durationMonths: duration }]);
    setSelectedAddDealId('');
  };

  const handleResetRecommended = () => {
    const recommended = buildRecommendedRunwayPlan(deals, favoriteDealIds);
    setEntries(recommended);
  };

  const handleExportRunwayIcs = () => {
    if (analysis.calendarEvents.length === 0) return;
    const ics = buildIcsCalendar(
      analysis.calendarEvents,
      'PEACE LOVE & CLOUD CREDIT — 24-månaders Kredit-runway',
    );
    downloadIcsFile(ics, 'devdeal-runway-24m.ics');
  };

  const quarterMarkers = [1, 4, 7, 10, 13, 16, 19, 22];

  return (
    <SpotlightCard className="overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.03] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <GanttChart className="w-4 h-4 text-[#0369A1] dark:text-sky-400 shrink-0" />
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              24-månaders Kredit-tidslinje (Runway Planner)
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Sekvensera dina molnkrediter i etapper så att inga 12-månadersfönster brinner inne samtidigt.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetRecommended}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.09] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Föreslå smart sekvens
          </button>
          <button
            type="button"
            onClick={handleExportRunwayIcs}
            disabled={analysis.calendarEvents.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.09] disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400" />
            Exportera tidslinje (.ics)
          </button>
        </div>
      </div>

      {/* Compact 3-metric Runway Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-slate-200 dark:bg-white/[0.08] border-b border-slate-200 dark:border-white/[0.08]">
        <div className="bg-white dark:bg-[#0B101B] px-5 py-3.5">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Planerad runway utan VC</p>
          <p className="font-mono tabular-nums text-lg font-semibold text-slate-950 dark:text-white mt-0.5">
            {formatUsd(analysis.totalDirectUsd)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#0B101B] px-5 py-3.5">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Täckta månader</p>
          <p className="font-mono tabular-nums text-lg font-semibold text-slate-950 dark:text-white mt-0.5">
            {analysis.coveredMonths} <span className="text-xs font-normal text-slate-400">/ 24 mån</span>
          </p>
        </div>
        <div className="bg-white dark:bg-[#0B101B] px-5 py-3.5">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Sekvenskontroll</p>
          <p
            className={`text-sm font-semibold mt-1 ${
              analysis.overlapWarnings.length > 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {analysis.overlapWarnings.length > 0
              ? `${analysis.overlapWarnings.length} molnöverlapp att justera`
              : 'Optimal sekvens — ingen krock'}
          </p>
        </div>
      </div>

      {/* Overlap Warning Callout */}
      {analysis.overlapWarnings.length > 0 && (
        <div className="mx-5 mt-4 p-3.5 rounded-lg border border-amber-200 dark:border-amber-500/25 bg-amber-50/70 dark:bg-amber-500/[0.08] space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Överlappande molnkrediter upptäckta</span>
          </div>
          {analysis.overlapWarnings.map((w, idx) => (
            <p key={idx} className="text-xs text-amber-900/90 dark:text-amber-200/90">
              {w.message}
            </p>
          ))}
        </div>
      )}

      {/* Visual 24-Month Gantt Timeline */}
      <div className="p-5 space-y-4">
        {analysis.steps.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
            Inga erbjudanden i tidslinjen ännu. Lägg till ett molnprogram nedan eller klicka på “Föreslå smart sekvens”.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[760px] space-y-2.5">
              {/* Quarter Month Ruler */}
              <div className="grid grid-cols-[296px_1fr] gap-4 items-end pb-1 border-b border-slate-200 dark:border-white/[0.08]">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Erbjudande &amp; startmånad
                </span>
                <div className="grid grid-cols-8 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {quarterMarkers.map((m) => (
                    <div key={m} className="pl-1 border-l border-slate-200 dark:border-white/[0.08]">
                      <div className="text-slate-700 dark:text-slate-300 font-medium">M{m}</div>
                      <div className="text-[10px] opacity-75">
                        {formatRunwayMonthLabel(baseDate, m)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Timeline Rows */}
              {analysis.steps.map(({ entry, deal, clampedEndMonth }) => {
                const startPct = ((entry.startMonth - 1) / RUNWAY_HORIZON_MONTHS) * 100;
                const spanMonths = Math.max(1, clampedEndMonth - entry.startMonth + 1);
                const widthPct = (spanMonths / RUNWAY_HORIZON_MONTHS) * 100;
                const barClass = PROVIDER_BAR_STYLES[deal.cloudProvider];

                return (
                  <div
                    key={deal.id}
                    className="grid grid-cols-[296px_1fr] gap-4 items-center py-1.5"
                  >
                    {/* Left label & inline shift controls */}
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectDeal?.(deal)}
                          className="text-xs font-semibold text-slate-950 dark:text-white hover:text-[#0369A1] dark:hover:text-sky-300 truncate block text-left"
                        >
                          {deal.vendorName}
                        </button>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          <span className="truncate">{CLOUD_PROVIDER_LABELS[deal.cloudProvider]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums shrink-0">
                            {formatUsd(deal.valueUsdMin)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => shiftStartMonth(deal.id, -1)}
                          disabled={entry.startMonth <= 1}
                          aria-label={`Flytta ${deal.vendorName} 1 månad tidigare`}
                          className="p-1 rounded border border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] disabled:opacity-35"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => shiftStartMonth(deal.id, 1)}
                          disabled={entry.startMonth >= RUNWAY_HORIZON_MONTHS}
                          aria-label={`Flytta ${deal.vendorName} 1 månad senare`}
                          className="p-1 rounded border border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] disabled:opacity-35"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                        <select
                          aria-label={`Längd i månader för ${deal.vendorName}`}
                          value={entry.durationMonths}
                          onChange={(e) => updateDuration(deal.id, Number(e.target.value))}
                          className="px-1.5 py-0.5 text-[11px] font-mono rounded border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#070B13] text-slate-700 dark:text-slate-200"
                        >
                          {[3, 6, 9, 12, 18, 24].map((m) => (
                            <option key={m} value={m}>
                              {m}m
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => removeEntry(deal.id)}
                          aria-label={`Ta bort ${deal.vendorName} från tidslinjen`}
                          className="p-1 rounded text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Right 24-month Gantt track */}
                    <div className="relative h-8 rounded-lg bg-slate-100/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.06] overflow-hidden">
                      {/* Subtle 8-quarter vertical gridlines */}
                      <div className="absolute inset-0 grid grid-cols-8 pointer-events-none">
                        {quarterMarkers.map((m) => (
                          <div
                            key={m}
                            className="border-l first:border-l-0 border-slate-200/60 dark:border-white/[0.05]"
                          />
                        ))}
                      </div>

                      {/* Credit Window Bar */}
                      <div
                        style={{ left: `${startPct}%`, width: `${widthPct}%` }}
                        className={`absolute top-1 bottom-1 rounded-md border px-2 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums font-medium truncate transition-all duration-150 ${barClass}`}
                        title={`${deal.vendorName}: Månad ${entry.startMonth}–${clampedEndMonth} (${deal.valueDisplay})`}
                      >
                        <span className="truncate">
                          M{entry.startMonth}–M{clampedEndMonth}
                        </span>
                        <span className="hidden sm:inline opacity-90 shrink-0">
                          {formatUsd(deal.valueUsdMin)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Add another catalog deal to the timeline */}
        {availableDealsToAdd.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <select
              aria-label="Lägg till erbjudande i 24-månaders tidslinjen"
              value={selectedAddDealId}
              onChange={(e) => setSelectedAddDealId(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#070B13] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            >
              <option value="">Lägg till ett erbjudande i din 24-månadersplan…</option>
              {availableDealsToAdd.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.vendorName} ({CLOUD_PROVIDER_LABELS[d.cloudProvider]}) — {d.valueDisplay}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddDeal}
              disabled={!selectedAddDealId}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.09] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400" />
              Lägg till i tidslinje
            </button>
          </div>
        )}
      </div>
    </SpotlightCard>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  ArrowUpRight,
  Bookmark,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileCheck2,
  Loader2,
  MapPin,
  RotateCcw,
  Search,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import {
  APPLICANT_TYPE_LABELS,
  GRANT_PURPOSE_LABELS,
  PROCUREMENT_CONTRACT_KIND_LABELS,
  PROCUREMENT_VALUE_KIND_LABELS,
  type ApplicantType,
  type DemoBookmarkRecord,
  type GrantEvaluation,
  type GrantFilterState,
  type GrantPurpose,
  type GrantRecord,
  type GrantSortBy,
  type ProcurementContractKind,
  type ProcurementFilterState,
  type ProcurementRecord,
  type ProcurementSortBy,
  type SourceFeedHealth,
} from '../types/opportunities.ts';
import type { UiMode } from '../types/deals.ts';
import {
  DEMO_SOURCE_FEEDS,
  GRANT_EXAMPLE_PRESETS,
} from '../data/demoOpportunities.ts';
import {
  computeGrantSummary,
  computeProcurementSummary,
  daysUntilIsoDate,
  DEFAULT_GRANT_FILTERS,
  DEFAULT_PROCUREMENT_FILTERS,
  filterAndSortGrants,
  filterAndSortProcurements,
  formatSek,
} from '../utils/opportunityLogic.ts';
import { SpotlightCard } from './SpotlightCard.tsx';

interface OpportunityCatalogViewProps {
  mode: 'utlysningar' | 'upphandlingar';
  uiMode: UiMode;
  grants: GrantRecord[];
  procurements: ProcurementRecord[];
  grantFilters: GrantFilterState;
  onGrantFiltersChange: (next: GrantFilterState) => void;
  procurementFilters: ProcurementFilterState;
  onProcurementFiltersChange: (next: ProcurementFilterState) => void;
  demoBookmarks: DemoBookmarkRecord[];
  onToggleDemoBookmark: (id: string, type: 'grant' | 'procurement') => void;
  onSelectGrant: (evaluation: GrantEvaluation) => void;
  onSelectProcurement: (procurement: ProcurementRecord) => void;
  onNavigateToFavorites: (track: 'utlysningar' | 'upphandlingar') => void;
}

const LOCATION_SUGGESTIONS = [
  'Örebro',
  'Stockholm',
  'Göteborg',
  'Malmö',
  'Västra Götaland',
  'Hela Sverige',
];

export function OpportunityCatalogView({
  mode,
  uiMode,
  grants,
  procurements,
  grantFilters,
  onGrantFiltersChange,
  procurementFilters,
  onProcurementFiltersChange,
  demoBookmarks,
  onToggleDemoBookmark,
  onSelectGrant,
  onSelectProcurement,
  onNavigateToFavorites,
}: OpportunityCatalogViewProps) {
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [sourceSimState, setSourceSimState] = useState<SourceFeedHealth>('ok');
  const examplesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!examplesOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (examplesRef.current && !examplesRef.current.contains(e.target as Node)) {
        setExamplesOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [examplesOpen]);

  const bookmarkedIds = useMemo(
    () =>
      new Set(
        demoBookmarks
          .filter((b) => (mode === 'utlysningar' ? b.type === 'grant' : b.type === 'procurement'))
          .map((b) => b.id),
      ),
    [demoBookmarks, mode],
  );

  const trackBookmarkCount = bookmarkedIds.size;

  const grantEvaluations = useMemo(
    () => filterAndSortGrants(grants, grantFilters),
    [grants, grantFilters],
  );

  const grantSummary = useMemo(
    () => computeGrantSummary(grantEvaluations),
    [grantEvaluations],
  );

  const filteredProcurements = useMemo(
    () => filterAndSortProcurements(procurements, procurementFilters),
    [procurements, procurementFilters],
  );

  const procurementSummary = useMemo(
    () => computeProcurementSummary(filteredProcurements),
    [filteredProcurements],
  );

  const hasActiveGrantFilter =
    grantFilters.query.trim() !== '' ||
    grantFilters.applicantType !== 'all' ||
    grantFilters.location.trim() !== '' ||
    grantFilters.purpose !== 'all' ||
    grantFilters.requestedAmountSek.trim() !== '' ||
    grantFilters.totalBudgetSek.trim() !== '' ||
    grantFilters.activityCount.trim() !== '';

  const hasActiveProcFilter =
    procurementFilters.query.trim() !== '' ||
    procurementFilters.location.trim() !== '' ||
    procurementFilters.cpvGroup !== 'all' ||
    procurementFilters.contractKind !== 'all' ||
    procurementFilters.minValueSek.trim() !== '' ||
    procurementFilters.maxValueSek.trim() !== '';

  const activeTrackFeeds = useMemo(
    () => DEMO_SOURCE_FEEDS.filter((f) => f.track === mode),
    [mode],
  );

  const triggerSourceCheck = () => {
    setSourceSimState('checking');
    window.setTimeout(() => {
      setSourceSimState('ok');
    }, 850);
  };

  const renderDeadlineCell = (isoDate: string | null, prefix?: string) => {
    if (!isoDate) {
      return <span className="text-xs text-slate-400 dark:text-slate-500">Datum saknas</span>;
    }
    const days = daysUntilIsoDate(isoDate);
    const isUrgent = days !== null && days >= 0 && days <= 14;
    const isSoon = days !== null && days > 14 && days <= 30;
    const isExpired = days !== null && days < 0;

    return (
      <div className="space-y-0.5">
        <div
          className={`font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${
            isUrgent || isExpired
              ? 'text-red-700 dark:text-rose-400'
              : isSoon
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-slate-900 dark:text-slate-100'
          }`}
        >
          {prefix ? `${prefix} ` : ''}
          {isoDate}
        </div>
        <div
          className={`text-[11px] whitespace-nowrap ${
            isUrgent || isExpired
              ? 'text-red-700/90 dark:text-rose-400/90 font-medium'
              : isSoon
                ? 'text-amber-700/90 dark:text-amber-400/90'
                : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {days === null
            ? ''
            : days < 0
              ? `Stängd (${Math.abs(days)} dgr sedan)`
              : days === 0
                ? 'Stänger idag'
                : `Om ${days} dgr`}
        </div>
      </div>
    );
  };

  const showActivityInput =
    grantFilters.applicantType === 'idrott' ||
    grantFilters.activityCount.trim() !== '' ||
    /\blok\b|\baktivitet/i.test(grantFilters.query);

  const summary = mode === 'utlysningar' ? grantSummary : procurementSummary;

  const missingBasisCount = useMemo(
    () => grants.filter((g) => !g.hasAmountBasis).length,
    [grants],
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
              {mode === 'utlysningar'
                ? 'Utlysningar & bidrag'
                : 'Offentliga upphandlingar'}
            </h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border border-amber-300/80 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300">
              Demodata · ej liveverifierat
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            {mode === 'utlysningar'
              ? 'Se på tio sekunder vilka stöd som passar din organisation, vad du faktiskt kan söka och när ansökan stänger.'
              : 'Affärsmöjligheter och offentliga kontrakt (inte bidrag) — med tydlig skillnad mellan delkontrakt, ramavtalets takvärde och uppskattat värde.'}
          </p>
        </div>

        {trackBookmarkCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigateToFavorites(mode)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-sky-200 dark:border-sky-400/30 bg-sky-50 dark:bg-sky-500/[0.12] text-[#0369A1] dark:text-sky-300 hover:bg-sky-100/70 dark:hover:bg-sky-500/20 transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto"
          >
            <Bookmark className="w-3.5 h-3.5 fill-current" />
            {trackBookmarkCount >= 2
              ? `Jämför ${trackBookmarkCount} favoriter sida vid sida`
              : `${trackBookmarkCount} sparad favorit`}
          </button>
        )}
      </div>

      {/* 3-KPI strip (never sums incompatible grant caps!) */}
      <SpotlightCard className="overflow-hidden">
        <div className="grid grid-cols-3 gap-px bg-slate-200 dark:bg-white/[0.08]">
          <div className="bg-white dark:bg-[#0C111C] p-3.5 sm:p-5">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              {mode === 'utlysningar' ? 'Matchande utlysningar' : 'Matchande upphandlingar'}
            </p>
            <p className="font-mono tabular-nums text-xl sm:text-2xl font-semibold text-slate-950 dark:text-white mt-1">
              {summary.matchCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-500 mt-1 hidden sm:block">
              {mode === 'utlysningar'
                ? 'Utan att summera oförenliga stödtak'
                : 'Affärsmöjligheter (kontrakt, ej bidrag)'}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0C111C] p-3.5 sm:p-5">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Stänger inom 30 dagar
            </p>
            <p
              className={`font-mono tabular-nums text-xl sm:text-2xl font-semibold mt-1 ${
                summary.closingWithin30Days > 0
                  ? 'text-red-700 dark:text-rose-400'
                  : 'text-slate-950 dark:text-white'
              }`}
            >
              {summary.closingWithin30Days}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-500 mt-1 hidden sm:block">
              {mode === 'utlysningar' ? 'Sista ansökningsdag ≤ 30 dgr' : 'Sista anbudsdag ≤ 30 dgr'}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0C111C] p-3 sm:p-5">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Närmaste deadline
            </p>
            <p className="font-mono tabular-nums text-[13px] sm:text-2xl font-semibold text-slate-950 dark:text-white mt-1.5 sm:mt-1 whitespace-nowrap">
              {summary.nearestDeadlineDate ?? '—'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-500 mt-1">
              {summary.nearestDeadlineDays !== null
                ? `Om ${summary.nearestDeadlineDays} dgr`
                : 'Ingen kommande deadline'}
            </p>
          </div>
        </div>
      </SpotlightCard>

      {/* Compact Filter Row */}
      {mode === 'utlysningar' ? (
        <SpotlightCard className="p-4 sm:p-5 space-y-3.5 overflow-visible">
          {/* Row 1: Free text + discrete "Ge ett exempel" + Reset */}
          <div className="flex flex-col md:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={grantFilters.query}
                onChange={(e) =>
                  onGrantFiltersChange({
                    ...grantFilters,
                    query: e.target.value,
                    activeExampleId: null,
                  })
                }
                aria-label="Beskriv projektet eller sök utlysningar i fritext"
                placeholder="Beskriv projektet eller sök t.ex. sportlovsverkstad, vattenläckor, 5G, LOK-stöd..."
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#070B13] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20 dark:focus:ring-sky-400/25 focus:border-[#0369A1] dark:focus:border-sky-400/60"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Discrete "Ge ett exempel" button */}
              <div className="relative" ref={examplesRef}>
                <button
                  type="button"
                  onClick={() => setExamplesOpen((prev) => !prev)}
                  aria-expanded={examplesOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.09] transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400" />
                  <span>Ge ett exempel</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                </button>

                {examplesOpen && (
                  <div
                    role="menu"
                    aria-label="Välj exempelprojekt"
                    className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-[310px] sm:w-[400px] max-w-[calc(100vw-3rem)] z-40 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0D1320] shadow-2xl p-2 space-y-1"
                  >
                    <p className="px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Fyller redigerbara fält och kör generell filtrering direkt:
                    </p>
                    {GRANT_EXAMPLE_PRESETS.map((preset) => {
                      const isActive = grantFilters.activeExampleId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onGrantFiltersChange({
                              ...grantFilters,
                              ...preset.filters,
                              activeExampleId: preset.id,
                            });
                            setExamplesOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors ${
                            isActive
                              ? 'bg-sky-50 dark:bg-sky-500/[0.15] text-[#0369A1] dark:text-sky-200'
                              : 'hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          <div className="text-xs font-semibold leading-snug">
                            {preset.shortTitle}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {preset.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {hasActiveGrantFilter && (
                <button
                  type="button"
                  onClick={() =>
                    onGrantFiltersChange({
                      ...DEFAULT_GRANT_FILTERS,
                      sortBy: grantFilters.sortBy,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.1] transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Nollställ
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Optional compact filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-2.5 border-t border-slate-100 dark:border-white/[0.06]">
            <select
              aria-label="Sökandetyp"
              value={grantFilters.applicantType}
              onChange={(e) =>
                onGrantFiltersChange({
                  ...grantFilters,
                  applicantType: e.target.value as ApplicantType | 'all',
                  activeExampleId: null,
                })
              }
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            >
              <option value="all">Alla sökandetyper</option>
              {Object.entries(APPLICANT_TYPE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <div className="relative">
              <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                list="grant-location-list"
                aria-label="Plats (kommun eller region)"
                value={grantFilters.location}
                onChange={(e) =>
                  onGrantFiltersChange({
                    ...grantFilters,
                    location: e.target.value,
                    activeExampleId: null,
                  })
                }
                placeholder="Plats (t.ex. Örebro)"
                className="w-full pl-8 pr-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
              />
              <datalist id="grant-location-list">
                {LOCATION_SUGGESTIONS.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
            </div>

            <select
              aria-label="Ändamål"
              value={grantFilters.purpose}
              onChange={(e) =>
                onGrantFiltersChange({
                  ...grantFilters,
                  purpose: e.target.value as GrantPurpose | 'all',
                  activeExampleId: null,
                })
              }
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            >
              <option value="all">Alla ändamål</option>
              {Object.entries(GRANT_PURPOSE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <input
              type="text"
              inputMode="numeric"
              aria-label="Sökt belopp i kronor"
              value={grantFilters.requestedAmountSek}
              onChange={(e) =>
                onGrantFiltersChange({
                  ...grantFilters,
                  requestedAmountSek: e.target.value,
                  activeExampleId: null,
                })
              }
              placeholder="Sökt belopp (kr)"
              className="px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-800 dark:text-slate-200 placeholder:font-sans placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            />

            <input
              type="text"
              inputMode="numeric"
              aria-label="Total projektbudget i kronor"
              value={grantFilters.totalBudgetSek}
              onChange={(e) =>
                onGrantFiltersChange({
                  ...grantFilters,
                  totalBudgetSek: e.target.value,
                  activeExampleId: null,
                })
              }
              placeholder="Projektbudget (kr)"
              className="px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-800 dark:text-slate-200 placeholder:font-sans placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            />

            <select
              aria-label="Sortera utlysningar"
              value={grantFilters.sortBy}
              onChange={(e) =>
                onGrantFiltersChange({
                  ...grantFilters,
                  sortBy: e.target.value as GrantSortBy,
                })
              }
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            >
              <option value="deadline">Närmaste deadline</option>
              <option value="max_amount">Högsta belopp</option>
              <option value="min_amount">Lägsta miniminivå</option>
              <option value="issuer">Finansiär (A–Ö)</option>
            </select>
          </div>

          {/* Optional LOK activity count editor when relevant */}
          {showActivityInput && (
            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100 dark:border-white/[0.06] text-xs">
              <label
                htmlFor="lok-activity-count"
                className="text-slate-600 dark:text-slate-300 font-medium"
              >
                Godkända LOK-aktiviteter föregående år (valfritt):
              </label>
              <input
                id="lok-activity-count"
                type="number"
                min={0}
                value={grantFilters.activityCount}
                onChange={(e) =>
                  onGrantFiltersChange({
                    ...grantFilters,
                    activityCount: e.target.value,
                    activeExampleId: null,
                  })
                }
                placeholder="t.ex. 150"
                className="w-28 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-[#0B101B] text-slate-900 dark:text-white focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
              />
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Uppdaterar delberäkningen (2 500 + 10 kr × antal aktiviteter) direkt.
              </span>
            </div>
          )}
        </SpotlightCard>
      ) : (
        <SpotlightCard className="p-4 sm:p-5 space-y-3.5">
          {/* Procurement Filter Bar */}
          <div className="flex flex-col md:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={procurementFilters.query}
                onChange={(e) =>
                  onProcurementFiltersChange({
                    ...procurementFilters,
                    query: e.target.value,
                  })
                }
                aria-label="Sök upphandlingar efter organisation, behov eller CPV-kod"
                placeholder="Sök upphandlande organisation, behov, CPV-kod (t.ex. 72212000, VA, NIS2, moln)..."
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#070B13] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20 dark:focus:ring-sky-400/25 focus:border-[#0369A1] dark:focus:border-sky-400/60"
              />
            </div>

            {hasActiveProcFilter && (
              <button
                type="button"
                onClick={() =>
                  onProcurementFiltersChange({
                    ...DEFAULT_PROCUREMENT_FILTERS,
                    sortBy: procurementFilters.sortBy,
                  })
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.1] transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Nollställ
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-2.5 border-t border-slate-100 dark:border-white/[0.06]">
            <div className="relative">
              <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                list="proc-location-list"
                aria-label="Leveransort"
                value={procurementFilters.location}
                onChange={(e) =>
                  onProcurementFiltersChange({
                    ...procurementFilters,
                    location: e.target.value,
                  })
                }
                placeholder="Leveransort (t.ex. Örebro)"
                className="w-full pl-8 pr-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
              />
              <datalist id="proc-location-list">
                {LOCATION_SUGGESTIONS.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
            </div>

            <select
              aria-label="CPV-område"
              value={procurementFilters.cpvGroup}
              onChange={(e) =>
                onProcurementFiltersChange({
                  ...procurementFilters,
                  cpvGroup: e.target.value,
                })
              }
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            >
              <option value="all">Alla CPV-områden</option>
              <option value="72">72 · IT-tjänster &amp; mjukvara</option>
              <option value="48">48 · Programvarupaket</option>
              <option value="38">38 · Sensorer &amp; mätutrustning</option>
              <option value="79">79 · Utvärdering &amp; konsult</option>
            </select>

            <select
              aria-label="Avtalsform"
              value={procurementFilters.contractKind}
              onChange={(e) =>
                onProcurementFiltersChange({
                  ...procurementFilters,
                  contractKind: e.target.value as ProcurementContractKind | 'all',
                })
              }
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            >
              <option value="all">Alla avtalsformer</option>
              {Object.entries(PROCUREMENT_CONTRACT_KIND_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <input
              type="text"
              inputMode="numeric"
              aria-label="Minsta kontraktsvärde i kronor"
              value={procurementFilters.minValueSek}
              onChange={(e) =>
                onProcurementFiltersChange({
                  ...procurementFilters,
                  minValueSek: e.target.value,
                })
              }
              placeholder="Min värde (t.ex. 1 Mkr)"
              className="px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-800 dark:text-slate-200 placeholder:font-sans placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            />

            <input
              type="text"
              inputMode="numeric"
              aria-label="Högsta kontraktsvärde i kronor"
              value={procurementFilters.maxValueSek}
              onChange={(e) =>
                onProcurementFiltersChange({
                  ...procurementFilters,
                  maxValueSek: e.target.value,
                })
              }
              placeholder="Max värde (t.ex. 20 Mkr)"
              className="px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-800 dark:text-slate-200 placeholder:font-sans placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            />

            <select
              aria-label="Sortera upphandlingar"
              value={procurementFilters.sortBy}
              onChange={(e) =>
                onProcurementFiltersChange({
                  ...procurementFilters,
                  sortBy: e.target.value as ProcurementSortBy,
                })
              }
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            >
              <option value="submission_deadline">Sista anbudsdag</option>
              <option value="questions_deadline">Sista frågedag</option>
              <option value="value_desc">Högsta värde</option>
              <option value="issuer">Organisation (A–Ö)</option>
            </select>
          </div>
        </SpotlightCard>
      )}

      {/* Source Health Strip: makes "inga passande träffar", "källor kontrolleras", and "en källa svarar inte" clearly distinct */}
      {uiMode === 'nerd' && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-lg border border-slate-200/90 dark:border-white/[0.07] bg-white/80 dark:bg-[#0C111C]/70 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-400">
            {sourceSimState === 'checking' ? (
              <span className="inline-flex items-center gap-1.5 text-[#0369A1] dark:text-sky-300 font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Källor kontrolleras… (lokal demo, filter och favoriter ligger kvar)
              </span>
            ) : sourceSimState === 'unreachable' ? (
              <span className="inline-flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-medium">
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
                En källa svarar inte ({activeTrackFeeds[activeTrackFeeds.length - 1]?.label}) — övriga{' '}
                {Math.max(1, activeTrackFeeds.length - 1)} demokällor, filter och favoriter fungerar som vanligt.
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  Lokal demokatalog ({activeTrackFeeds.map((f) => f.label).join(' · ')})
                  {mode === 'utlysningar' && missingBasisCount > 0
                    ? ` · ${missingBasisCount} post utan beloppsunderlag exkluderad`
                    : ''}
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={triggerSourceCheck}
              className="text-slate-600 dark:text-slate-400 hover:text-[#0369A1] dark:hover:text-sky-300 underline-offset-2 hover:underline"
            >
              Kontrollera källor
            </button>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() =>
                setSourceSimState((prev) => (prev === 'unreachable' ? 'ok' : 'unreachable'))
              }
              className="text-slate-600 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-300 underline-offset-2 hover:underline"
            >
              {sourceSimState === 'unreachable' ? 'Återställ källstatus' : 'Visa källfel-läge'}
            </button>
          </div>
        </div>
      )}

      {/* Results List / Table */}
      <div className="specular-top bg-white dark:bg-[#0D121D]/90 border border-slate-200 dark:border-white/[0.08] rounded-xl overflow-hidden backdrop-blur-sm">
        {mode === 'utlysningar' ? (
          grantEvaluations.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Inga passande träffar
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Inga demoutlysningar uppfyllde samtliga aktiva villkor (belopp, målgrupp, plats eller projekttext).
                Poster som saknar beloppsunderlag räknas aldrig som matchningar.
              </p>
              <button
                type="button"
                onClick={() =>
                  onGrantFiltersChange({
                    ...DEFAULT_GRANT_FILTERS,
                    sortBy: grantFilters.sortBy,
                  })
                }
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.05] text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.1]"
              >
                Nollställ filter
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Dense Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.03] text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-3 pl-5 pr-3">
                        <button
                          type="button"
                          onClick={() =>
                            onGrantFiltersChange({ ...grantFilters, sortBy: 'issuer' })
                          }
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                        >
                          Utlysning &amp; finansiär
                          <ArrowUpDown className="w-3 h-3 opacity-60" />
                        </button>
                      </th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            onGrantFiltersChange({ ...grantFilters, sortBy: 'max_amount' })
                          }
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                        >
                          Belopp för sökande
                          <ArrowUpDown className="w-3 h-3 opacity-60" />
                        </button>
                      </th>
                      <th className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            onGrantFiltersChange({ ...grantFilters, sortBy: 'deadline' })
                          }
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                        >
                          Sista ansökningsdag
                          <ArrowUpDown className="w-3 h-3 opacity-60" />
                        </button>
                      </th>
                      <th className="py-3 px-3 whitespace-nowrap">Målgrupp &amp; geografi</th>
                      <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Detaljer</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-sm">
                    {grantEvaluations.map((evaluation) => {
                      const { grant, formulaCalculation } = evaluation;
                      const isBookmarked = bookmarkedIds.has(grant.id);
                      return (
                        <tr
                          key={grant.id}
                          onClick={() => onSelectGrant(evaluation)}
                          className="hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition-colors cursor-pointer group"
                        >
                          <td className="py-3.5 pl-5 pr-3 max-w-md align-top">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <span className="font-semibold text-slate-950 dark:text-white group-hover:dark:text-sky-200 transition-colors">
                                {grant.title}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                              <span className="font-medium text-[#0369A1] dark:text-sky-400">
                                {grant.issuer}
                              </span>
                              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-slate-500 dark:text-slate-400">
                                {grant.roundLabel}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                              {grant.summary}
                            </p>
                          </td>

                          <td className="py-3.5 px-3 text-right align-top whitespace-nowrap">
                            {formulaCalculation ? (
                              <div>
                                <div className="font-mono tabular-nums font-bold text-slate-950 dark:text-white">
                                  {formatSek(formulaCalculation.calculatedSek)}
                                </div>
                                <div className="font-mono text-[11px] text-[#0369A1] dark:text-sky-300 mt-0.5">
                                  {formulaCalculation.expression}
                                </div>
                                <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                                  Del av stödet · ej garanterat slutbelopp
                                </div>
                              </div>
                            ) : (
                              <div>
                                <div className="font-mono tabular-nums font-bold text-slate-950 dark:text-white">
                                  {grant.amountDisplay}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-[230px] ml-auto whitespace-normal">
                                  {grant.supportRateDisplay}
                                </div>
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-3 align-top whitespace-nowrap">
                            {renderDeadlineCell(grant.closesAt)}
                          </td>

                          <td className="py-3.5 px-3 align-top">
                            <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                              {grant.targetAudienceLabel}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span>{grant.geography.label}</span>
                            </div>
                          </td>

                          <td className="py-3.5 pl-3 pr-5 text-right align-top whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleDemoBookmark(grant.id, 'grant');
                                }}
                                aria-pressed={isBookmarked}
                                aria-label={
                                  isBookmarked
                                    ? `Ta bort ${grant.title} från favoriter`
                                    : `Spara ${grant.title} som favorit`
                                }
                                title={isBookmarked ? 'Sparad som favorit' : 'Spara som favorit'}
                                className={`p-1.5 rounded-lg border transition-colors ${
                                  isBookmarked
                                    ? 'border-sky-200 dark:border-sky-400/30 bg-sky-50 dark:bg-sky-500/[0.15] text-[#0369A1] dark:text-sky-300'
                                    : 'border-transparent text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                                }`}
                              >
                                <Bookmark
                                  className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectGrant(evaluation);
                                }}
                                aria-label={`Granska ${grant.title}`}
                                className="inline-flex items-center gap-1 text-xs font-medium text-[#0369A1] dark:text-sky-400 group-hover:underline"
                              >
                                Granska
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Compact List (zero horizontal scroll — amount & deadline visible immediately!) */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-white/[0.06]">
                {grantEvaluations.map((evaluation) => {
                  const { grant, formulaCalculation } = evaluation;
                  const isBookmarked = bookmarkedIds.has(grant.id);
                  return (
                    <div
                      key={grant.id}
                      onClick={() => onSelectGrant(evaluation)}
                      className="p-4 space-y-2.5 hover:bg-slate-50 dark:hover:bg-white/[0.03] cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#0369A1] dark:text-sky-400">
                            {grant.issuer} · {grant.geography.label}
                          </p>
                          <h2 className="text-sm font-semibold text-slate-950 dark:text-white leading-snug mt-0.5">
                            {grant.title}
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleDemoBookmark(grant.id, 'grant');
                          }}
                          aria-pressed={isBookmarked}
                          aria-label={isBookmarked ? 'Ta bort favorit' : 'Spara favorit'}
                          className={`p-1.5 rounded-lg shrink-0 ${
                            isBookmarked
                              ? 'text-[#0369A1] dark:text-sky-300 bg-sky-50 dark:bg-sky-500/15'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
                        </button>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {grant.summary}
                      </p>

                      <div className="flex items-start justify-between gap-3 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                        <div className="min-w-0">
                          <p className="font-mono tabular-nums text-sm font-bold text-slate-950 dark:text-white">
                            {formulaCalculation
                              ? formatSek(formulaCalculation.calculatedSek)
                              : grant.amountDisplay}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {formulaCalculation
                              ? `${formulaCalculation.expression} (delbelopp)`
                              : grant.supportRateDisplay}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          {renderDeadlineCell(grant.closesAt)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )
        ) : filteredProcurements.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Inga passande träffar
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Inga demoupphandlingar matchade nuvarande filter. Prova att rensa leveransort, CPV-område eller beloppsgränser.
            </p>
            <button
              type="button"
              onClick={() =>
                onProcurementFiltersChange({
                  ...DEFAULT_PROCUREMENT_FILTERS,
                  sortBy: procurementFilters.sortBy,
                })
              }
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.05] text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.1]"
            >
              Nollställ filter
            </button>
          </div>
        ) : (
          <>
            {/* Procurements Desktop Dense Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.03] text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 pl-5 pr-3">Upphandlande organisation &amp; behov</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onProcurementFiltersChange({
                            ...procurementFilters,
                            sortBy: 'value_desc',
                          })
                        }
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        Kontraktsvärde
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onProcurementFiltersChange({
                            ...procurementFilters,
                            sortBy: 'questions_deadline',
                          })
                        }
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        Sista frågedag
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onProcurementFiltersChange({
                            ...procurementFilters,
                            sortBy: 'submission_deadline',
                          })
                        }
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        Sista anbudsdag
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-3 whitespace-nowrap">Leveransort &amp; CPV</th>
                    <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Detaljer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-sm">
                  {filteredProcurements.map((proc) => {
                    const isBookmarked = bookmarkedIds.has(proc.id);
                    return (
                      <tr
                        key={proc.id}
                        onClick={() => onSelectProcurement(proc)}
                        className="hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition-colors cursor-pointer group"
                      >
                        <td className="py-3.5 pl-5 pr-3 max-w-md align-top">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <Building2 className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400 shrink-0" />
                            <span className="font-semibold text-[#0369A1] dark:text-sky-400">
                              {proc.issuer}
                            </span>
                            {proc.lotLabel && (
                              <>
                                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-slate-500 dark:text-slate-400">
                                  {proc.lotLabel}
                                </span>
                              </>
                            )}
                          </div>
                          <div className="font-semibold text-slate-950 dark:text-white group-hover:dark:text-sky-200 transition-colors mt-0.5">
                            {proc.title}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                            {proc.summary}
                          </p>
                        </td>

                        <td className="py-3.5 px-3 text-right align-top whitespace-nowrap">
                          <div className="font-mono tabular-nums font-bold text-slate-950 dark:text-white">
                            {proc.valueDisplay}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {PROCUREMENT_VALUE_KIND_LABELS[proc.valueKind]}
                          </div>
                          {proc.contractKind === 'ramavtal' && proc.estimatedValueSek && (
                            <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                              Uppsk. avrop: ca {formatSek(proc.estimatedValueSek)}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-3 align-top whitespace-nowrap">
                          {renderDeadlineCell(proc.questionsDeadlineAt)}
                        </td>

                        <td className="py-3.5 px-3 align-top whitespace-nowrap">
                          {renderDeadlineCell(proc.submissionDeadlineAt)}
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          <div className="text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 shrink-0 text-slate-400" />
                            <span>{proc.deliveryLocation.label}</span>
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            CPV {proc.cpvCode}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {PROCUREMENT_CONTRACT_KIND_LABELS[proc.contractKind]}
                          </div>
                        </td>

                        <td className="py-3.5 pl-3 pr-5 text-right align-top whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleDemoBookmark(proc.id, 'procurement');
                              }}
                              aria-pressed={isBookmarked}
                              aria-label={
                                isBookmarked
                                  ? `Ta bort ${proc.title} från favoriter`
                                  : `Spara ${proc.title} som favorit`
                              }
                              title={isBookmarked ? 'Sparad som favorit' : 'Spara som favorit'}
                              className={`p-1.5 rounded-lg border transition-colors ${
                                isBookmarked
                                  ? 'border-sky-200 dark:border-sky-400/30 bg-sky-50 dark:bg-sky-500/[0.15] text-[#0369A1] dark:text-sky-300'
                                  : 'border-transparent text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <Bookmark
                                className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectProcurement(proc);
                              }}
                              aria-label={`Granska ${proc.title}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#0369A1] dark:text-sky-400 group-hover:underline"
                            >
                              Granska
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Procurements Mobile Compact List (zero horizontal scroll!) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-white/[0.06]">
              {filteredProcurements.map((proc) => {
                const isBookmarked = bookmarkedIds.has(proc.id);
                return (
                  <div
                    key={proc.id}
                    onClick={() => onSelectProcurement(proc)}
                    className="p-4 space-y-2.5 hover:bg-slate-50 dark:hover:bg-white/[0.03] cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#0369A1] dark:text-sky-400">
                          {proc.issuer}
                        </p>
                        <h2 className="text-sm font-semibold text-slate-950 dark:text-white leading-snug mt-0.5">
                          {proc.title}
                        </h2>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                          CPV {proc.cpvCode} · {proc.deliveryLocation.label}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleDemoBookmark(proc.id, 'procurement');
                        }}
                        aria-pressed={isBookmarked}
                        aria-label={isBookmarked ? 'Ta bort favorit' : 'Spara favorit'}
                        className={`p-1.5 rounded-lg shrink-0 ${
                          isBookmarked
                            ? 'text-[#0369A1] dark:text-sky-300 bg-sky-50 dark:bg-sky-500/15'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
                      </button>
                    </div>

                    <div className="flex items-start justify-between gap-3 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                      <div>
                        <p className="font-mono tabular-nums text-sm font-bold text-slate-950 dark:text-white">
                          {proc.valueDisplay}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {PROCUREMENT_VALUE_KIND_LABELS[proc.valueKind]}
                        </p>
                      </div>
                      <div className="text-right space-y-1 shrink-0">
                        <div className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                          <Clock className="w-3 h-3 text-slate-400" />
                          <span>Frågor: {proc.questionsDeadlineAt ?? '—'}</span>
                        </div>
                        <div className="text-xs font-mono tabular-nums font-semibold text-slate-950 dark:text-white">
                          Anbud: {proc.submissionDeadlineAt ?? '—'}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Subtle footer note about data scope */}
      {uiMode === 'nerd' && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-500">
          <span className="inline-flex items-center gap-1">
            <FileCheck2 className="w-3.5 h-3.5" />
            Demoposter lagras lokalt och skrivs inte till kreditdatabasen.
          </span>
          {mode === 'upphandlingar' && (
            <span className="inline-flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              Svenska annonsdatabaser har begränsad demotäckning — anta inte full täckning.
            </span>
          )}
        </div>
      )}
    </div>
  );
}

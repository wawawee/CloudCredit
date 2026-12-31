import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  CalendarClock,
  CalendarPlus,
  Cloud,
  Columns2,
  List,
  LogIn,
  Trash2,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  CLOUD_PROVIDER_LABELS,
  CLOUD_PROVIDER_ORDER,
  DEAL_TYPE_LABELS,
  type CloudProvider,
  type DealRecord,
  type UiMode,
  type UserBookmarkRecord,
} from '../types/deals.ts';
import { buildFavoriteComparisons, formatUsd } from '../utils/dealLogic.ts';
import {
  buildFavoriteCalendarEvent,
  buildIcsCalendar,
  downloadIcsFile,
} from '../utils/calendarExport.ts';
import { SpotlightCard } from './SpotlightCard.tsx';

interface FavoritesViewProps {
  uiMode: UiMode;
  deals: DealRecord[];
  bookmarks: UserBookmarkRecord[];
  isSignedIn: boolean;
  onRequestSignIn: () => void;
  onUpdateBookmark: (
    dealId: number,
    patch: { personalExpiryDate: string | null; notes: string | null },
  ) => void;
  onRemoveBookmark: (dealId: number) => void;
  onSelectDeal: (deal: DealRecord) => void;
  onClaimDeal: (deal: DealRecord) => void;
  onBrowseCatalog: () => void;
}

export function FavoritesView({
  uiMode,
  deals,
  bookmarks,
  isSignedIn,
  onRequestSignIn,
  onUpdateBookmark,
  onRemoveBookmark,
  onSelectDeal,
  onClaimDeal,
  onBrowseCatalog,
}: FavoritesViewProps) {
  const [cloudProvider, setCloudProvider] = useState<CloudProvider | 'all'>('all');
  const [sortBy, setSortBy] = useState<'expiry' | 'direct_value' | 'max_value' | 'provider'>(
    'expiry',
  );
  const [viewMode, setViewMode] = useState<'both' | 'list' | 'compare'>('both');
  const [selectedCompareIds, setSelectedCompareIds] = useState<number[]>([]);
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});

  const allComparisons = useMemo(
    () => buildFavoriteComparisons(deals, bookmarks, { cloudProvider: 'all', sortBy }),
    [deals, bookmarks, sortBy],
  );

  const visibleComparisons = useMemo(
    () => buildFavoriteComparisons(deals, bookmarks, { cloudProvider, sortBy }),
    [deals, bookmarks, cloudProvider, sortBy],
  );

  const providerCounts = useMemo(() => {
    const map = new Map<CloudProvider, number>();
    for (const p of CLOUD_PROVIDER_ORDER) map.set(p, 0);
    for (const item of allComparisons) {
      map.set(item.deal.cloudProvider, (map.get(item.deal.cloudProvider) ?? 0) + 1);
    }
    return map;
  }, [allComparisons]);

  // Compute KPI metrics across all favorites
  const totalDirectUsd = allComparisons.reduce(
    (sum, item) => sum + (item.deal.bootstrappedOk ? (item.deal.valueUsdMin ?? 0) : 0),
    0,
  );
  const urgentCount = allComparisons.filter(
    (item) => item.daysLeft !== null && item.daysLeft >= 0 && item.daysLeft <= 30,
  ).length;
  const earliestExpiryItem = allComparisons
    .filter((item) => item.daysLeft !== null && item.daysLeft >= 0)
    .sort((a, b) => (a.daysLeft ?? 99999) - (b.daysLeft ?? 99999))[0];

  // Determine which deals appear in the side-by-side comparison table (up to 4)
  const compareItems = useMemo(() => {
    const validSelected = visibleComparisons.filter((item) =>
      selectedCompareIds.includes(item.deal.id),
    );
    if (validSelected.length > 0) {
      return validSelected.slice(0, 4);
    }
    return visibleComparisons.slice(0, 4);
  }, [visibleComparisons, selectedCompareIds]);

  const highestDirectInCompare = useMemo(() => {
    let maxVal = 0;
    for (const item of compareItems) {
      if ((item.deal.valueUsdMin ?? 0) > maxVal) {
        maxVal = item.deal.valueUsdMin ?? 0;
      }
    }
    return maxVal;
  }, [compareItems]);

  const toggleCompareSelection = (dealId: number) => {
    setSelectedCompareIds((prev) => {
      if (prev.includes(dealId)) {
        return prev.filter((id) => id !== dealId);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), dealId];
      }
      return [...prev, dealId];
    });
  };

  const renderExpiryBadge = (daysLeft: number | null, dateStr: string | null) => {
    if (daysLeft === null || !dateStr) {
      return <span className="text-xs text-slate-400 dark:text-slate-500">Inget datum satt</span>;
    }
    if (daysLeft < 0) {
      return (
        <span className="text-xs font-semibold text-red-700 dark:text-rose-400 font-mono tabular-nums">
          Utgånget ({Math.abs(daysLeft)} dgr sedan)
        </span>
      );
    }
    if (daysLeft <= 14) {
      return (
        <span className="text-xs font-semibold text-red-700 dark:text-rose-400 font-mono tabular-nums">
          {daysLeft} dgr kvar ({dateStr.slice(0, 10)})
        </span>
      );
    }
    if (daysLeft <= 30) {
      return (
        <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 font-mono tabular-nums">
          {daysLeft} dgr kvar ({dateStr.slice(0, 10)})
        </span>
      );
    }
    return (
      <span className="text-xs font-medium text-slate-700 dark:text-slate-300 font-mono tabular-nums">
        {daysLeft} dgr kvar ({dateStr.slice(0, 10)})
      </span>
    );
  };

  const exportableCalendarEvents = useMemo(
    () =>
      allComparisons
        .map((item) => buildFavoriteCalendarEvent(item))
        .filter((ev): ev is NonNullable<typeof ev> => ev !== null),
    [allComparisons],
  );

  const handleExportAllFavoritesIcs = () => {
    if (exportableCalendarEvents.length === 0) return;
    const ics = buildIcsCalendar(
      exportableCalendarEvents,
      'PEACE LOVE & CLOUD CREDIT — Favoriter & Deadlines',
    );
    downloadIcsFile(ics, 'devdeal-favoriter-deadlines.ics');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
            {uiMode === 'normal' ? 'Mina Favoriter' : 'Mina Favoriter & Jämförelse'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            {uiMode === 'normal'
              ? 'Dina sparade molnkrediter och välkomsterbjudanden på ett ställe.'
              : 'Samla utvalda välkomsterbjudanden, jämför villkor sida vid sida mellan molnleverantörer och bevaka egna utgångsdatum.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {uiMode === 'nerd' && exportableCalendarEvents.length > 0 && (
            <button
              type="button"
              onClick={handleExportAllFavoritesIcs}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.09] transition-colors whitespace-nowrap shrink-0"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400" />
              Exportera deadlines (.ics)
            </button>
          )}
          {!isSignedIn && (
            <button
              type="button"
              onClick={onRequestSignIn}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.09] transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 text-[#0369A1] dark:text-sky-400" />
              Logga in för molnsynk
            </button>
          )}
        </div>
      </div>

      {/* 4-column Aceternity Spotlight KPI strip (Nerd mode only) */}
      {uiMode === 'nerd' && (
      <SpotlightCard className="overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 dark:bg-white/[0.08]">
          <div className="bg-white dark:bg-[#0C111C] p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Sparade favoriter</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-slate-950 dark:text-white mt-1">
              {allComparisons.length}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">
              {isSignedIn ? 'Synkas med Cloud SQL' : 'Sparade lokalt i webbläsaren'}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0C111C] p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Summa direkt utan VC</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-slate-950 dark:text-white mt-1">
              {formatUsd(totalDirectUsd)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">Totalt bland dina favoriter</p>
          </div>
          <div className="bg-white dark:bg-[#0C111C] p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Närmaste utgångsdatum</p>
            <p
              className={`font-mono tabular-nums text-2xl font-semibold mt-1 ${
                earliestExpiryItem && (earliestExpiryItem.daysLeft ?? 999) <= 14
                  ? 'text-red-700 dark:text-rose-400'
                  : 'text-slate-950 dark:text-white'
              }`}
            >
              {earliestExpiryItem ? `${earliestExpiryItem.daysLeft} dgr` : '—'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500 mt-1 truncate">
              {earliestExpiryItem ? earliestExpiryItem.deal.vendorName : 'Sätt datum nedan'}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0C111C] p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Inom 30 dagar</p>
            <p
              className={`font-mono tabular-nums text-2xl font-semibold mt-1 ${
                urgentCount > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-950 dark:text-white'
              }`}
            >
              {urgentCount}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">Bevakade utgångar / deadlines</p>
          </div>
        </div>
      </SpotlightCard>
      )}

      {allComparisons.length === 0 ? (
        <SpotlightCard className="p-10 text-center space-y-3">
          <Bookmark className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
            Inga sparade favoriter ännu
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Klicka på bokmärkesikonen bredvid erbjudanden i katalogen (t.ex. AWS, Azure, Google Cloud eller DigitalOcean) för att jämföra villkor och bevaka utgångsdatum här.
          </p>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="btn-luxe-primary inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg bg-[#0369A1] text-white hover:bg-[#075985]"
          >
            Utforska katalogen
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </SpotlightCard>
      ) : (
        <>
          {/* Filter, Provider & View Mode Bar */}
          <SpotlightCard className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Filtrera favoriter efter molnleverantör"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
                  <Cloud className="w-3.5 h-3.5 dark:text-sky-400/80" />
                  Moln:
                </span>
                <button
                  type="button"
                  onClick={() => setCloudProvider('all')}
                  aria-pressed={cloudProvider === 'all'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    cloudProvider === 'all'
                      ? 'border-[#0369A1] dark:border-sky-400/50 bg-sky-50 dark:bg-sky-500/[0.14] text-[#0369A1] dark:text-sky-200'
                      : 'border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.07]'
                  }`}
                >
                  <span>Alla</span>
                  <span className="font-mono text-[11px] opacity-75">{allComparisons.length}</span>
                </button>
                {CLOUD_PROVIDER_ORDER.filter((p) => (providerCounts.get(p) ?? 0) > 0).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setCloudProvider(p)}
                    aria-pressed={cloudProvider === p}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      cloudProvider === p
                        ? 'border-[#0369A1] dark:border-sky-400/50 bg-sky-50 dark:bg-sky-500/[0.14] text-[#0369A1] dark:text-sky-200'
                        : 'border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.07]'
                    }`}
                  >
                    <span>{CLOUD_PROVIDER_LABELS[p]}</span>
                    <span className="font-mono text-[11px] opacity-75">
                      {providerCounts.get(p)}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Sortera favoriter"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
                >
                  <option value="expiry">Sortera: Närmaste utgång</option>
                  <option value="direct_value">Sortera: Direkt utan VC</option>
                  <option value="max_value">Sortera: Max villkorat</option>
                  <option value="provider">Sortera: Molnleverantör</option>
                </select>

                <div className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-white/[0.04] rounded-lg border border-slate-200 dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setViewMode('both')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      viewMode === 'both'
                        ? 'bg-white dark:bg-white/[0.12] text-slate-950 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Översikt
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      viewMode === 'list'
                        ? 'bg-white dark:bg-white/[0.12] text-slate-950 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    Lista
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('compare')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      viewMode === 'compare'
                        ? 'bg-white dark:bg-white/[0.12] text-slate-950 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    Jämför
                  </button>
                </div>
              </div>
            </div>
          </SpotlightCard>

          {/* Favorites List & Expiration Tracker */}
          {(viewMode === 'both' || viewMode === 'list') && (
            <div className="specular-top bg-white dark:bg-[#0D121D]/90 border border-slate-200 dark:border-white/[0.08] rounded-xl overflow-hidden backdrop-blur-sm">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.03] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-[#0369A1] dark:text-sky-400" />
                  <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Bevakade favoriter &amp; utgångsdatum ({visibleComparisons.length})
                  </h2>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Markera upp till 4 favoriter för att skräddarsy jämförelsematrisen nedan.
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {visibleComparisons.map(
                  ({ deal, bookmark, effectiveExpiryDate, expirySource, daysLeft }) => {
                    const isCompared = compareItems.some((c) => c.deal.id === deal.id);
                    const currentNote =
                      noteDrafts[deal.id] !== undefined
                        ? noteDrafts[deal.id]
                        : (bookmark.notes ?? '');

                    return (
                      <div
                        key={deal.id}
                        className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/60 dark:hover:bg-white/[0.025] transition-colors"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={isCompared}
                            onChange={() => toggleCompareSelection(deal.id)}
                            aria-label={`Jämför ${deal.vendorName}`}
                            className="mt-1 rounded border-slate-300 dark:border-slate-600 accent-[#0369A1] dark:accent-sky-400"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <button
                                type="button"
                                onClick={() => onSelectDeal(deal)}
                                className="font-semibold text-sm text-slate-950 dark:text-white hover:text-[#0369A1] dark:hover:text-sky-300 text-left"
                              >
                                {deal.vendorName}
                              </button>
                              <span className="text-xs font-medium text-[#0369A1] dark:text-sky-400">
                                {CLOUD_PROVIDER_LABELS[deal.cloudProvider]}
                              </span>
                              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                {DEAL_TYPE_LABELS[deal.dealType]}
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
                              {deal.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs">
                              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                                Direkt: {formatUsd(deal.valueUsdMin)}
                              </span>
                              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                Max: {formatUsd(deal.valueUsdMax)}
                              </span>
                              <span
                                className={
                                  deal.bootstrappedOk
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }
                              >
                                {deal.bootstrappedOk ? 'Bootstrapped OK' : 'Kräver VC'}
                              </span>
                              {renderExpiryBadge(daysLeft, effectiveExpiryDate)}
                              {expirySource === 'offer_deadline' && (
                                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                  (officiell deadline)
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Personal expiration date & note controls */}
                        <div className="flex flex-col sm:flex-row sm:items-end gap-2.5 lg:w-[440px] shrink-0">
                          <div className="flex-1 min-w-[140px]">
                            <label
                              htmlFor={`fav-expiry-${deal.id}`}
                              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                            >
                              Bevaka utgång / deadline
                            </label>
                            <input
                              id={`fav-expiry-${deal.id}`}
                              type="date"
                              value={bookmark.personalExpiryDate ?? ''}
                              onChange={(e) =>
                                onUpdateBookmark(deal.id, {
                                  personalExpiryDate: e.target.value || null,
                                  notes: bookmark.notes,
                                })
                              }
                              aria-label={`Utgångsdatum för ${deal.vendorName}`}
                              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#070B13] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
                            />
                          </div>

                          <div className="flex-1 min-w-[150px]">
                            <label
                              htmlFor={`fav-note-${deal.id}`}
                              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                            >
                              Anteckning
                            </label>
                            <input
                              id={`fav-note-${deal.id}`}
                              type="text"
                              value={currentNote}
                              onChange={(e) =>
                                setNoteDrafts((prev) => ({ ...prev, [deal.id]: e.target.value }))
                              }
                              onBlur={() => {
                                const cleaned = currentNote.trim() || null;
                                if (cleaned !== bookmark.notes) {
                                  onUpdateBookmark(deal.id, {
                                    personalExpiryDate: bookmark.personalExpiryDate,
                                    notes: cleaned,
                                  });
                                }
                              }}
                              placeholder="t.ex. Sök efter AB-reg"
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#070B13] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
                            />
                          </div>

                          <div className="flex items-center gap-1.5 pt-1 sm:pt-0">
                            {effectiveExpiryDate && (
                              <button
                                type="button"
                                onClick={() => {
                                  const ev = buildFavoriteCalendarEvent({
                                    deal,
                                    bookmark,
                                    effectiveExpiryDate,
                                    expirySource,
                                    daysLeft,
                                  });
                                  if (!ev) return;
                                  const ics = buildIcsCalendar([ev], `DevDeal — ${deal.vendorName}`);
                                  downloadIcsFile(ics, `devdeal-${deal.slug}.ics`);
                                }}
                                title="Lägg in påminnelse (30/14/3 dgr) i kalender (.ics)"
                                aria-label={`Exportera kalenderpåminnelse för ${deal.vendorName}`}
                                className="p-2 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.1] hover:text-[#0369A1] dark:hover:text-sky-300 transition-colors"
                              >
                                <CalendarPlus className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onClaimDeal(deal)}
                              title="Aktivera och flytta till Mina Krediter"
                              aria-label={`Aktivera kredit för ${deal.vendorName}`}
                              className="p-2 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.1] hover:text-[#0369A1] dark:hover:text-sky-300 transition-colors"
                            >
                              <BookmarkCheck className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveBookmark(deal.id)}
                              title="Ta bort från favoriter"
                              aria-label={`Ta bort ${deal.vendorName} från favoriter`}
                              className="p-2 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-white/[0.04] text-slate-500 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-rose-500/15 hover:text-red-700 dark:hover:text-rose-300 hover:border-red-200 dark:hover:border-rose-500/30 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  },
                )}
              </div>
            </div>
          )}

          {/* Side-by-Side Comparison Matrix */}
          {(viewMode === 'both' || viewMode === 'compare') && compareItems.length > 0 && (
            <div className="specular-top bg-white dark:bg-[#0D121D]/90 border border-slate-200 dark:border-white/[0.08] rounded-xl overflow-hidden backdrop-blur-sm">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.03] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Columns2 className="w-4 h-4 text-[#0369A1] dark:text-sky-400" />
                  <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Jämförelse sida vid sida ({compareItems.length}{' '}
                    {compareItems.length === 1 ? 'erbjudande' : 'erbjudanden'})
                  </h2>
                </div>
                {compareItems.length === 1 && (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Spara fler erbjudanden i katalogen för att jämföra villkor mot varandra.
                  </span>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.02]">
                      <th className="py-3.5 pl-5 pr-4 font-semibold text-slate-500 dark:text-slate-400 w-44">
                        Kriterium
                      </th>
                      {compareItems.map(({ deal }) => (
                        <th key={deal.id} className="py-3.5 px-4 align-top min-w-[210px]">
                          <button
                            type="button"
                            onClick={() => onSelectDeal(deal)}
                            className="font-semibold text-sm text-slate-950 dark:text-white hover:text-[#0369A1] dark:hover:text-sky-300 text-left block"
                          >
                            {deal.vendorName}
                          </button>
                          <span className="text-[11px] font-medium text-[#0369A1] dark:text-sky-400">
                            {CLOUD_PROVIDER_LABELS[deal.cloudProvider]}
                          </span>
                          <p className="text-[11px] font-normal text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                            {deal.title}
                          </p>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    <tr>
                      <td className="py-3 pl-5 pr-4 font-medium text-slate-600 dark:text-slate-400">
                        Direkt utan VC
                      </td>
                      {compareItems.map(({ deal }) => {
                        const isBest =
                          compareItems.length > 1 &&
                          highestDirectInCompare > 0 &&
                          deal.valueUsdMin === highestDirectInCompare;
                        return (
                          <td key={deal.id} className="py-3 px-4">
                            <div
                              className={`font-mono tabular-nums text-sm font-semibold ${
                                isBest
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-950 dark:text-white'
                              }`}
                            >
                              {formatUsd(deal.valueUsdMin)}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {deal.valueDisplay}
                            </div>
                          </td>
                        );
                      })}
                    </tr>

                    <tr>
                      <td className="py-3 pl-5 pr-4 font-medium text-slate-600 dark:text-slate-400">
                        Max villkorat
                      </td>
                      {compareItems.map(({ deal }) => (
                        <td
                          key={deal.id}
                          className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300"
                        >
                          {formatUsd(deal.valueUsdMax)}
                        </td>
                      ))}
                    </tr>

                    <tr>
                      <td className="py-3 pl-5 pr-4 font-medium text-slate-600 dark:text-slate-400">
                        Bevakat utgångsdatum
                      </td>
                      {compareItems.map(({ deal, effectiveExpiryDate, daysLeft }) => (
                        <td key={deal.id} className="py-3 px-4">
                          {renderExpiryBadge(daysLeft, effectiveExpiryDate)}
                        </td>
                      ))}
                    </tr>

                    <tr>
                      <td className="py-3 pl-5 pr-4 font-medium text-slate-600 dark:text-slate-400">
                        Giltighetstid &amp; skikt
                      </td>
                      {compareItems.map(({ deal }) => (
                        <td key={deal.id} className="py-3 px-4 text-slate-700 dark:text-slate-300">
                          <div>
                            {deal.validityMonths
                              ? `${deal.validityMonths} månader`
                              : 'Löpande / Always Free'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {DEAL_TYPE_LABELS[deal.dealType]} · {CATEGORY_LABELS[deal.category]}
                          </div>
                        </td>
                      ))}
                    </tr>

                    <tr>
                      <td className="py-3 pl-5 pr-4 font-medium text-slate-600 dark:text-slate-400">
                        Behörighet
                      </td>
                      {compareItems.map(({ deal }) => (
                        <td key={deal.id} className="py-3 px-4 space-y-1">
                          <div
                            className={
                              deal.bootstrappedOk
                                ? 'font-medium text-emerald-700 dark:text-emerald-400'
                                : 'font-medium text-amber-700 dark:text-amber-400'
                            }
                          >
                            {deal.bootstrappedOk ? 'Bootstrapped OK' : 'Kräver VC / partner'}
                          </div>
                          <div className="text-slate-600 dark:text-slate-400">
                            {deal.requiresCreditCard ? 'Kreditkort krävs' : 'Inget kreditkort'} ·{' '}
                            {deal.requiresRegisteredCompany ? 'Kräver bolag/AB' : 'Ej bolagskrav'}
                          </div>
                          <div className="text-slate-600 dark:text-slate-400">
                            {deal.euSwedenEligible ? 'Sverige / EU berättigat' : 'Begränsad region'}
                          </div>
                        </td>
                      ))}
                    </tr>

                    <tr>
                      <td className="py-3 pl-5 pr-4 font-medium text-slate-600 dark:text-slate-400">
                        Dataträning opt-in
                      </td>
                      {compareItems.map(({ deal }) => (
                        <td key={deal.id} className="py-3 px-4">
                          {deal.dataTrainingOptInRequired ? (
                            <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              Ja — undvik känslig data
                            </span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                              Nej
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>

                    <tr>
                      <td className="py-3 pl-5 pr-4 font-medium text-slate-600 dark:text-slate-400">
                        Fallgrop &amp; kod
                      </td>
                      {compareItems.map(({ deal, bookmark }) => (
                        <td
                          key={deal.id}
                          className="py-3 px-4 space-y-1 text-slate-600 dark:text-slate-400 align-top"
                        >
                          {deal.promoCode && (
                            <div className="font-mono font-semibold text-slate-900 dark:text-sky-300">
                              Kod: {deal.promoCode}
                            </div>
                          )}
                          <p className="leading-relaxed">
                            {deal.pitfallWarning || 'Inga kända kostnadsfällor registrerade.'}
                          </p>
                          {bookmark.notes && (
                            <p className="text-[#0369A1] dark:text-sky-400 font-medium pt-1">
                              Notering: {bookmark.notes}
                            </p>
                          )}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bookmark,
  Cloud,
  ImagePlus,
  Loader2,
  Mic,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  CLOUD_PROVIDER_LABELS,
  DEAL_TYPE_LABELS,
  type CloudProvider,
  type DealCategory,
  type DealRecord,
  type DealType,
  type SemanticMatchResult,
  type UiMode,
  type UserBookmarkRecord,
  type UserClaimRecord,
  type UserProfile,
} from '../types/deals.ts';
import {
  computePortfolioStats,
  computeProviderBreakdown,
  daysUntilDate,
  filterDeals,
  formatUsd,
  isSafeHttpUrl,
} from '../utils/dealLogic.ts';
import { SpotlightCard } from './SpotlightCard.tsx';

interface CatalogViewProps {
  uiMode: UiMode;
  deals: DealRecord[];
  claims: UserClaimRecord[];
  bookmarks: UserBookmarkRecord[];
  onToggleBookmark: (dealId: number) => void;
  onNavigateToFavorites: () => void;
  loading: boolean;
  error: string | null;
  profile: UserProfile;
  onProfileChange: (next: UserProfile) => void;
  onSelectDeal: (deal: DealRecord) => void;
  onOpenAddDeal: () => void;
  onNavigateToVoice: () => void;
  semanticResults: SemanticMatchResult[] | null;
  semanticQueryLabel: string;
  onRunSemanticSearch: (query: string, media?: { data: string; mimeType: string; name: string }) => Promise<void>;
  onClearSemanticSearch: () => void;
  semanticLoading: boolean;
  semanticError: string | null;
}

export function CatalogView({
  uiMode,
  deals,
  claims,
  bookmarks,
  onToggleBookmark,
  onNavigateToFavorites,
  loading,
  error,
  profile,
  onProfileChange,
  onSelectDeal,
  onOpenAddDeal,
  onNavigateToVoice,
  semanticResults,
  semanticQueryLabel,
  onRunSemanticSearch,
  onClearSemanticSearch,
  semanticLoading,
  semanticError,
}: CatalogViewProps) {
  const [searchInput, setSearchInput] = useState('');
  const [cloudProvider, setCloudProvider] = useState<CloudProvider | 'all'>('all');
  const [category, setCategory] = useState<DealCategory | 'all'>('all');
  const [dealType, setDealType] = useState<DealType | 'all'>('all');
  const [sortBy, setSortBy] = useState<
    'direct_value' | 'max_value' | 'deadline' | 'newest' | 'provider'
  >('direct_value');
  const [attachedMedia, setAttachedMedia] = useState<{
    data: string;
    mimeType: string;
    name: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const bookmarkedIds = new Set(bookmarks.map((b) => b.dealId));

  // Deals matching profile + category/type/query (before cloudProvider) for accurate provider counts
  const providerEligibleDeals = filterDeals(deals, {
    profile,
    cloudProvider: 'all',
    category,
    dealType,
    query: semanticResults ? '' : searchInput,
    sortBy,
  });

  const providerBreakdown = computeProviderBreakdown(providerEligibleDeals);

  const filteredDeals = filterDeals(deals, {
    profile,
    cloudProvider,
    category,
    dealType,
    query: semanticResults ? '' : searchInput,
    sortBy,
  });

  const stats = computePortfolioStats(filteredDeals, claims);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') && !file.type.startsWith('audio/')) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setAttachedMedia({
        data: base64,
        mimeType: file.type,
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSemanticSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim() && !attachedMedia) return;
    await onRunSemanticSearch(searchInput.trim(), attachedMedia ?? undefined);
  };

  const displayedRows: Array<{ deal: DealRecord; matchPercentage?: number }> = semanticResults
    ? semanticResults.map((m) => ({ deal: m.deal, matchPercentage: m.percentage }))
    : filteredDeals.map((d) => ({ deal: d }));

  if (uiMode === 'normal') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
            Gratis molnkrediter &amp; välkomsterbjudanden
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Enkel översikt — välj moln eller sök efter en leverantör.
          </p>
        </div>

        {/* Simple Search + Provider Filter Only */}
        <div className="space-y-3">
          <div className="relative max-w-xl">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (semanticResults && e.target.value === '') {
                  onClearSemanticSearch();
                }
              }}
              aria-label="Sök erbjudanden"
              placeholder="Sök t.ex. AWS, Google Cloud, Cloudflare, AI..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400/60"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Välj moln">
            <button
              type="button"
              onClick={() => setCloudProvider('all')}
              aria-pressed={cloudProvider === 'all'}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                cloudProvider === 'all'
                  ? 'border-[#0369A1] dark:border-sky-400/50 bg-sky-50 dark:bg-sky-500/[0.15] text-[#0369A1] dark:text-sky-200'
                  : 'border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.07]'
              }`}
            >
              Alla ({providerEligibleDeals.length})
            </button>
            {providerBreakdown.map((item) => {
              const isSelected = cloudProvider === item.provider;
              return (
                <button
                  key={item.provider}
                  type="button"
                  onClick={() => setCloudProvider(item.provider)}
                  aria-pressed={isSelected}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    isSelected
                      ? 'border-[#0369A1] dark:border-sky-400/50 bg-sky-50 dark:bg-sky-500/[0.15] text-[#0369A1] dark:text-sky-200'
                      : 'border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.07]'
                  }`}
                >
                  {item.label} ({item.count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Calm Minimal Card Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-44 rounded-xl bg-slate-100 dark:bg-white/[0.05] animate-pulse" />
            ))}
          </div>
        ) : displayedRows.length === 0 ? (
          <SpotlightCard className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              Inga erbjudanden matchade din sökning.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setCloudProvider('all');
              }}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.05] text-slate-900 dark:text-white"
            >
              Visa alla erbjudanden
            </button>
          </SpotlightCard>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayedRows.map(({ deal }) => {
              const isBookmarked = bookmarkedIds.has(deal.id);
              const safeUrl = isSafeHttpUrl(deal.redemptionUrl) ? deal.redemptionUrl : null;
              return (
                <SpotlightCard
                  key={deal.id}
                  className="p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-white/[0.16] transition-colors"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#0369A1] dark:text-sky-400">
                          {CLOUD_PROVIDER_LABELS[deal.cloudProvider]}
                        </p>
                        <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white truncate mt-0.5">
                          {deal.vendorName}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleBookmark(deal.id)}
                        aria-pressed={isBookmarked}
                        aria-label={isBookmarked ? `Ta bort ${deal.vendorName} som favorit` : `Spara ${deal.vendorName} som favorit`}
                        title={isBookmarked ? 'Sparad favorit' : 'Spara som favorit'}
                        className={`p-1.5 rounded-lg transition-colors shrink-0 ${
                          isBookmarked
                            ? 'text-[#0369A1] dark:text-sky-400 bg-sky-50 dark:bg-sky-500/15'
                            : 'text-slate-400 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
                      </button>
                    </div>

                    <p className="font-mono tabular-nums text-lg font-semibold text-slate-950 dark:text-white">
                      {deal.valueDisplay}
                    </p>

                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {deal.conditionsSummary}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectDeal(deal)}
                      className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-[#0369A1] dark:hover:text-sky-300 transition-colors"
                    >
                      Läs mer
                    </button>
                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0369A1] dark:text-sky-400 hover:underline"
                      >
                        Öppna
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </SpotlightCard>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Summary & Primary CTA */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
            Välkomsterbjudanden &amp; molnkrediter för DevOps
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Skiljer direkt uthämtbara utvecklarkrediter från riskkapitallåsta rubriksiffror — anpassat för nystartade team i Sverige och EU.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddDeal}
          className="btn-luxe-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] whitespace-nowrap shrink-0 self-start lg:self-auto"
        >
          <Plus className="w-4 h-4" />
          Lägg till erbjudande
        </button>
      </div>

      {/* 4-column Aceternity Spotlight KPI strip with hairline dividers */}
      <SpotlightCard className="overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 dark:bg-white/[0.08]">
          <div className="bg-white dark:bg-[#0C111C] p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Direkt nåbart (utan VC)</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-slate-950 dark:text-white mt-1">
              {formatUsd(stats.eligibleDirectTotalUsd)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">Summerat utifrån din profil</p>
          </div>
          <div className="bg-white dark:bg-[#0C111C] p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Matchande erbjudanden</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-slate-950 dark:text-white mt-1">
              {stats.eligibleDealCount}{' '}
              <span className="text-sm font-normal text-slate-400 dark:text-slate-500">/ {deals.length}</span>
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">Verifierade i katalogen</p>
          </div>
          <div className="bg-white dark:bg-[#0C111C] p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Brådskande deadlines</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-red-700 dark:text-rose-400 mt-1">
              {stats.urgentDeadlineCount}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">Stänger inom 30 dagar</p>
          </div>
          <div className="bg-white dark:bg-[#0C111C] p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Dina bevakade krediter</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-slate-950 dark:text-white mt-1">
              {formatUsd(stats.claimedTotalUsd)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">
              {stats.expiringWithin30Days > 0
                ? `${stats.expiringWithin30Days} förfaller inom 30 dgr`
                : 'Inga akuta förfall'}
            </p>
          </div>
        </div>
      </SpotlightCard>

      {/* Smart Search & Multimodal Matching (gemini-embedding-2) + Cloud Provider & Eligibility Filters */}
      <SpotlightCard className="p-4 sm:p-5 space-y-4">
        <form onSubmit={handleSemanticSubmit} className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (semanticResults && e.target.value === '') {
                  onClearSemanticSearch();
                }
              }}
              aria-label="Sök erbjudanden eller beskriv din DevOps-stack"
              placeholder="Sök leverantör eller beskriv behov, t.ex. 'gratis GPU för träning i Sverige utan riskkapital'..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#070B13] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20 dark:focus:ring-sky-400/25 focus:border-[#0369A1] dark:focus:border-sky-400/60"
            />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,audio/*"
            onChange={handleFilePick}
            className="hidden"
          />

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Bifoga prissida (bild) eller ljudklipp för multimodal matchning"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0"
            >
              <ImagePlus className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              Bild / Ljud
            </button>

            <button
              type="button"
              onClick={onNavigateToVoice}
              title="Sök med röst via live-transkribering"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0"
            >
              <Mic className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              Röstsök
            </button>

            <button
              type="submit"
              disabled={semanticLoading || (!searchInput.trim() && !attachedMedia)}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              {semanticLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {semanticLoading ? 'Matchar…' : 'Smart AI-match'}
            </button>
          </div>
        </form>

        {attachedMedia && (
          <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-700 dark:text-slate-300">
            <span>
              Bifogad fil för multimodal matchning:{' '}
              <strong className="font-medium text-slate-950 dark:text-white">{attachedMedia.name}</strong> ({attachedMedia.mimeType})
            </span>
            <button
              type="button"
              onClick={() => setAttachedMedia(null)}
              aria-label="Ta bort bifogad fil"
              className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {semanticError && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-500/30 text-xs text-red-800 dark:text-rose-200">
            {semanticError}
          </div>
        )}

        {semanticResults && (
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-sky-50/70 dark:bg-sky-500/[0.1] border border-sky-200 dark:border-sky-400/25 text-xs text-slate-800 dark:text-sky-100">
            <span>
              Visar semantisk matchning via Gemini Embedding 2 för{' '}
              <strong className="font-semibold text-slate-950 dark:text-white">“{semanticQueryLabel}”</strong> — rankat efter cosinuslikhet.
            </span>
            <button
              type="button"
              onClick={onClearSemanticSearch}
              className="font-medium text-[#0369A1] dark:text-sky-300 hover:underline whitespace-nowrap shrink-0"
            >
              Återställ filtervy
            </button>
          </div>
        )}

        {/* Cloud Provider Categorization Filter Bar */}
        <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
              <Cloud className="w-3.5 h-3.5 text-slate-400 dark:text-sky-400/80" />
              <span>Molnleverantör</span>
            </div>
            {bookmarks.length > 0 && (
              <button
                type="button"
                onClick={onNavigateToFavorites}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0369A1] dark:text-sky-400 hover:underline whitespace-nowrap"
              >
                <Bookmark className="w-3.5 h-3.5 fill-current" />
                Jämför {bookmarks.length} {bookmarks.length === 1 ? 'favorit' : 'favoriter'}
              </button>
            )}
          </div>
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filtrera efter molnleverantör"
          >
            <button
              type="button"
              onClick={() => setCloudProvider('all')}
              aria-pressed={cloudProvider === 'all'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                cloudProvider === 'all'
                  ? 'border-[#0369A1] dark:border-sky-400/50 bg-sky-50 dark:bg-sky-500/[0.14] text-[#0369A1] dark:text-sky-200'
                  : 'border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.07]'
              }`}
            >
              <span>Alla</span>
              <span className="font-mono tabular-nums text-[11px] opacity-75">
                {providerEligibleDeals.length}
              </span>
            </button>
            {providerBreakdown.map((item) => {
              const isSelected = cloudProvider === item.provider;
              return (
                <button
                  key={item.provider}
                  type="button"
                  onClick={() => setCloudProvider(item.provider)}
                  aria-pressed={isSelected}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'border-[#0369A1] dark:border-sky-400/50 bg-sky-50 dark:bg-sky-500/[0.14] text-[#0369A1] dark:text-sky-200'
                      : 'border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.07]'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="font-mono tabular-nums text-[11px] opacity-75">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Eligibility & Category Filters */}
        <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* Funding segmented control */}
            <div className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-white/[0.04] rounded-lg border border-slate-200 dark:border-white/[0.08]">
              {(
                [
                  { id: 'bootstrapped', label: 'Utan VC' },
                  { id: 'pre_seed', label: 'Pre-seed' },
                  { id: 'vc_backed', label: 'Alla inkl. VC' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onProfileChange({ ...profile, fundingStage: opt.id })}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    profile.fundingStage === opt.id
                      ? 'bg-white dark:bg-white/[0.12] text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Entity type */}
            <select
              aria-label="Bolagsform"
              value={profile.entityType}
              onChange={(e) =>
                onProfileChange({
                  ...profile,
                  entityType: e.target.value as UserProfile['entityType'],
                })
              }
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            >
              <option value="swedish_ab">Svenskt AB / bolag</option>
              <option value="solo_dev">Soloutvecklare</option>
              <option value="student">Student</option>
            </select>

            {/* Category */}
            <select
              aria-label="Kategori"
              value={category}
              onChange={(e) => setCategory(e.target.value as DealCategory | 'all')}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            >
              <option value="all">Alla kategorier</option>
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            {/* Deal Type / Layer */}
            <select
              aria-label="Värdeskikt"
              value={dealType}
              onChange={(e) => setDealType(e.target.value as DealType | 'all')}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            >
              <option value="all">Alla 6 värdeskikt</option>
              {Object.entries(DEAL_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={profile.euSwedenOnly}
                onChange={(e) => onProfileChange({ ...profile, euSwedenOnly: e.target.checked })}
                className="rounded border-slate-300 dark:border-slate-600 accent-[#0369A1] dark:accent-sky-400"
              />
              Sverige / EU
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={profile.excludeDataTraining}
                onChange={(e) =>
                  onProfileChange({ ...profile, excludeDataTraining: e.target.checked })
                }
                className="rounded border-slate-300 dark:border-slate-600 accent-[#0369A1] dark:accent-sky-400"
              />
              Dölj krav på dataträning
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={profile.onlyNoCreditCard}
                onChange={(e) =>
                  onProfileChange({ ...profile, onlyNoCreditCard: e.target.checked })
                }
                className="rounded border-slate-300 dark:border-slate-600 accent-[#0369A1] dark:accent-sky-400"
              />
              Utan kreditkort
            </label>

            <select
              aria-label="Sortering"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.1] bg-white dark:bg-[#0B101B] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#0369A1] dark:focus:border-sky-400"
            >
              <option value="direct_value">Sortera: Direkt utan VC</option>
              <option value="provider">Sortera: Molnleverantör</option>
              <option value="max_value">Sortera: Max rubrikvärde</option>
              <option value="deadline">Sortera: Närmaste deadline</option>
              <option value="newest">Sortera: Senast verifierad</option>
            </select>
          </div>
        </div>
      </SpotlightCard>

      {/* Main High-Density Deal Table */}
      <div className="specular-top bg-white dark:bg-[#0D121D]/90 border border-slate-200 dark:border-white/[0.08] rounded-xl overflow-hidden backdrop-blur-sm">
        {loading ? (
          <div className="p-6 space-y-3" aria-busy="true">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 bg-slate-100 dark:bg-white/[0.05] rounded animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-medium text-red-700 dark:text-rose-400">{error}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Försök ladda om sidan om databasen precis startade upp.
            </p>
          </div>
        ) : displayedRows.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              Inga erbjudanden matchar dina nuvarande filter.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Prova att bredda kategori, visa VC-program eller använd Smart AI-matchning.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setCloudProvider('all');
                setCategory('all');
                setDealType('all');
                onClearSemanticSearch();
                onProfileChange({
                  ...profile,
                  fundingStage: 'vc_backed',
                  excludeDataTraining: false,
                  onlyNoCreditCard: false,
                });
              }}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-white/[0.12] bg-white dark:bg-white/[0.05] text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.1]"
            >
              Återställ alla filter
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.03] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3">Leverantör &amp; erbjudande</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Direkt utan VC</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Max villkorat</th>
                  <th className="py-3 px-3 whitespace-nowrap">Skikt &amp; kategori</th>
                  <th className="py-3 px-3">Behörighet &amp; signaler</th>
                  {semanticResults && (
                    <th className="py-3 px-3 text-right whitespace-nowrap">Matchning</th>
                  )}
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Detaljer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-sm">
                {displayedRows.map(({ deal, matchPercentage }) => {
                  const daysLeft = daysUntilDate(deal.offerDeadlineAt);
                  const isUrgent = daysLeft !== null && daysLeft >= 0 && daysLeft <= 30;
                  const isBookmarked = bookmarkedIds.has(deal.id);

                  return (
                    <tr
                      key={deal.id}
                      onClick={() => onSelectDeal(deal)}
                      className="hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition-colors cursor-pointer group"
                    >
                      <td className="py-3.5 pl-5 pr-3 max-w-md">
                        <div className="flex items-baseline gap-2">
                          <span className="font-semibold text-slate-950 dark:text-white group-hover:dark:text-sky-200 transition-colors">
                            {deal.vendorName}
                          </span>
                          <span className="text-xs text-slate-400 dark:text-slate-500 font-mono">
                            {deal.vendorDomain}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 line-clamp-1">
                          {deal.title}
                        </p>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          <span>{deal.sourceLabel}</span>
                          {deal.promoCode && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-medium text-slate-800 dark:text-sky-300">
                                Kod: {deal.promoCode}
                              </span>
                            </>
                          )}
                          {isUrgent && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-red-700 dark:text-rose-400">
                                Deadline om {daysLeft} dgr
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right align-top whitespace-nowrap">
                        <div className="font-mono tabular-nums font-semibold text-slate-950 dark:text-white">
                          {deal.valueUsdMin !== null ? formatUsd(deal.valueUsdMin) : '—'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {deal.valueDisplay}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right align-top whitespace-nowrap">
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {deal.valueUsdMax !== null ? formatUsd(deal.valueUsdMax) : '—'}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 align-top whitespace-nowrap">
                        <div className="text-xs font-medium text-slate-800 dark:text-sky-300">
                          {CLOUD_PROVIDER_LABELS[deal.cloudProvider]}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {DEAL_TYPE_LABELS[deal.dealType]} · {CATEGORY_LABELS[deal.category]}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 align-top">
                        <div className="text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span
                              className={
                                deal.bootstrappedOk
                                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                  : 'text-amber-700 dark:text-amber-400 font-medium'
                              }
                            >
                              {deal.bootstrappedOk ? 'Bootstrapped OK' : 'Kräver VC'}
                            </span>
                            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-slate-600 dark:text-slate-400">
                              {deal.requiresCreditCard ? 'Kort krävs' : 'Inget kort'}
                            </span>
                            {deal.requiresRegisteredCompany && (
                              <>
                                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-slate-600 dark:text-slate-400">Bolag/AB</span>
                              </>
                            )}
                          </div>
                          {deal.dataTrainingOptInRequired && (
                            <div className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              Kräver dataträning opt-in
                            </div>
                          )}
                        </div>
                      </td>

                      {semanticResults && (
                        <td className="py-3.5 px-3 text-right align-top whitespace-nowrap">
                          <span className="font-mono tabular-nums text-xs font-semibold text-[#0369A1] dark:text-sky-400">
                            {matchPercentage ?? 0}%
                          </span>
                        </td>
                      )}

                      <td className="py-3.5 pl-3 pr-5 text-right align-top whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleBookmark(deal.id);
                            }}
                            aria-pressed={isBookmarked}
                            aria-label={
                              isBookmarked
                                ? `Ta bort ${deal.vendorName} från favoriter`
                                : `Spara ${deal.vendorName} som favorit`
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
                              onSelectDeal(deal);
                            }}
                            aria-label={`Öppna detaljer för ${deal.vendorName}`}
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
        )}
      </div>
    </div>
  );
}

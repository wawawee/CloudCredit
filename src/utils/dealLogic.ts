import {
  CLOUD_PROVIDER_LABELS,
  CLOUD_PROVIDER_ORDER,
  type CloudProvider,
  type DealCategory,
  type DealRecord,
  type DealType,
  type UserBookmarkRecord,
  type UserClaimRecord,
  type UserProfile,
} from '../types/deals.ts';

const TRACKING_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
];

export function isSafeHttpUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function canonicalizeUrl(rawUrl: string): string {
  if (!isSafeHttpUrl(rawUrl)) {
    throw new Error('Ogiltig URL: endast http:// och https:// tillåts.');
  }
  const parsed = new URL(rawUrl.trim());
  for (const key of TRACKING_PARAMS) {
    parsed.searchParams.delete(key);
  }
  parsed.hash = '';
  return parsed.toString().replace(/\/$/, '');
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function inferCloudProvider(
  vendorName: string,
  vendorDomain: string,
  title = '',
): CloudProvider {
  const haystack = `${vendorName} ${vendorDomain} ${title}`.toLowerCase();
  if (
    haystack.includes('aws.amazon.com') ||
    haystack.includes('amazon web services') ||
    /\baws\b/.test(haystack)
  ) {
    return 'aws';
  }
  if (
    haystack.includes('azure') ||
    haystack.includes('startups.microsoft.com') ||
    haystack.includes('microsoft')
  ) {
    return 'azure';
  }
  if (
    haystack.includes('cloud.google.com') ||
    haystack.includes('google cloud') ||
    /\bgcp\b/.test(haystack)
  ) {
    return 'gcp';
  }
  if (haystack.includes('digitalocean')) {
    return 'digitalocean';
  }
  if (haystack.includes('cloudflare')) {
    return 'cloudflare';
  }
  if (haystack.includes('ovhcloud') || haystack.includes('ovh.')) {
    return 'ovhcloud';
  }
  if (haystack.includes('oracle') || /\boci\b/.test(haystack)) {
    return 'oracle';
  }
  return 'other';
}

export interface DealFilterOptions {
  profile: UserProfile;
  cloudProvider?: CloudProvider | 'all';
  category: DealCategory | 'all';
  dealType: DealType | 'all';
  query: string;
  sortBy: 'direct_value' | 'max_value' | 'deadline' | 'newest' | 'provider';
}

export function filterDeals(
  deals: DealRecord[],
  options: DealFilterOptions,
): DealRecord[] {
  const { profile, cloudProvider = 'all', category, dealType, query, sortBy } = options;
  const q = query.trim().toLowerCase();

  const filtered = deals.filter((deal) => {
    if (cloudProvider !== 'all' && deal.cloudProvider !== cloudProvider) return false;
    if (category !== 'all' && deal.category !== category) return false;
    if (dealType !== 'all' && deal.dealType !== dealType) return false;

    if (profile.euSwedenOnly && !deal.euSwedenEligible) return false;
    if (profile.fundingStage === 'bootstrapped' && !deal.bootstrappedOk) return false;
    if (profile.entityType === 'solo_dev' && deal.requiresRegisteredCompany && deal.studentOnly) {
      return false;
    }
    if (profile.entityType !== 'student' && deal.studentOnly) return false;
    if (profile.excludeDataTraining && deal.dataTrainingOptInRequired) return false;
    if (profile.onlyNoCreditCard && deal.requiresCreditCard) return false;

    if (q.length > 0) {
      const haystack = [
        deal.vendorName,
        deal.vendorDomain,
        CLOUD_PROVIDER_LABELS[deal.cloudProvider],
        deal.title,
        deal.valueDisplay,
        deal.conditionsSummary,
        deal.pitfallWarning ?? '',
        deal.promoCode ?? '',
        deal.sourceLabel,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'direct_value') {
      return (b.valueUsdMin ?? 0) - (a.valueUsdMin ?? 0);
    }
    if (sortBy === 'max_value') {
      return (b.valueUsdMax ?? 0) - (a.valueUsdMax ?? 0);
    }
    if (sortBy === 'deadline') {
      const aTime = a.offerDeadlineAt ? Date.parse(a.offerDeadlineAt) : Number.MAX_SAFE_INTEGER;
      const bTime = b.offerDeadlineAt ? Date.parse(b.offerDeadlineAt) : Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    }
    if (sortBy === 'provider') {
      const orderDiff =
        CLOUD_PROVIDER_ORDER.indexOf(a.cloudProvider) -
        CLOUD_PROVIDER_ORDER.indexOf(b.cloudProvider);
      if (orderDiff !== 0) return orderDiff;
      return (b.valueUsdMin ?? 0) - (a.valueUsdMin ?? 0);
    }
    return b.lastVerifiedAt.localeCompare(a.lastVerifiedAt);
  });
}

export interface ProviderBreakdownItem {
  provider: CloudProvider;
  label: string;
  count: number;
  directTotalUsd: number;
}

export function computeProviderBreakdown(deals: DealRecord[]): ProviderBreakdownItem[] {
  const counts = new Map<CloudProvider, { count: number; directTotalUsd: number }>();
  for (const p of CLOUD_PROVIDER_ORDER) {
    counts.set(p, { count: 0, directTotalUsd: 0 });
  }
  for (const deal of deals) {
    const entry = counts.get(deal.cloudProvider) ?? { count: 0, directTotalUsd: 0 };
    entry.count += 1;
    if (deal.bootstrappedOk && typeof deal.valueUsdMin === 'number') {
      entry.directTotalUsd += deal.valueUsdMin;
    }
    counts.set(deal.cloudProvider, entry);
  }
  return CLOUD_PROVIDER_ORDER.map((provider) => {
    const entry = counts.get(provider)!;
    return {
      provider,
      label: CLOUD_PROVIDER_LABELS[provider],
      count: entry.count,
      directTotalUsd: entry.directTotalUsd,
    };
  });
}

export interface FavoriteDealComparison {
  deal: DealRecord;
  bookmark: UserBookmarkRecord;
  effectiveExpiryDate: string | null;
  expirySource: 'personal' | 'offer_deadline' | 'none';
  daysLeft: number | null;
}

export function buildFavoriteComparisons(
  deals: DealRecord[],
  bookmarks: UserBookmarkRecord[],
  options: {
    cloudProvider?: CloudProvider | 'all';
    sortBy?: 'expiry' | 'direct_value' | 'max_value' | 'provider';
    nowMs?: number;
  } = {},
): FavoriteDealComparison[] {
  const { cloudProvider = 'all', sortBy = 'expiry', nowMs = Date.now() } = options;
  const dealById = new Map(deals.map((d) => [d.id, d]));

  const items: FavoriteDealComparison[] = [];
  for (const bookmark of bookmarks) {
    const deal = dealById.get(bookmark.dealId);
    if (!deal) continue;
    if (cloudProvider !== 'all' && deal.cloudProvider !== cloudProvider) continue;

    const effectiveExpiryDate = bookmark.personalExpiryDate || deal.offerDeadlineAt || null;
    const expirySource: FavoriteDealComparison['expirySource'] = bookmark.personalExpiryDate
      ? 'personal'
      : deal.offerDeadlineAt
        ? 'offer_deadline'
        : 'none';
    const daysLeft = daysUntilDate(effectiveExpiryDate, nowMs);

    items.push({
      deal,
      bookmark,
      effectiveExpiryDate,
      expirySource,
      daysLeft,
    });
  }

  return items.sort((a, b) => {
    if (sortBy === 'direct_value') {
      return (b.deal.valueUsdMin ?? 0) - (a.deal.valueUsdMin ?? 0);
    }
    if (sortBy === 'max_value') {
      return (b.deal.valueUsdMax ?? 0) - (a.deal.valueUsdMax ?? 0);
    }
    if (sortBy === 'provider') {
      const diff =
        CLOUD_PROVIDER_ORDER.indexOf(a.deal.cloudProvider) -
        CLOUD_PROVIDER_ORDER.indexOf(b.deal.cloudProvider);
      if (diff !== 0) return diff;
      return (b.deal.valueUsdMin ?? 0) - (a.deal.valueUsdMin ?? 0);
    }
    const aDays = a.daysLeft ?? Number.MAX_SAFE_INTEGER;
    const bDays = b.daysLeft ?? Number.MAX_SAFE_INTEGER;
    if (aDays !== bDays) return aDays - bDays;
    return (b.deal.valueUsdMin ?? 0) - (a.deal.valueUsdMin ?? 0);
  });
}

export function daysUntilDate(isoDate: string | null | undefined, nowMs = Date.now()): number | null {
  if (!isoDate) return null;
  const target = Date.parse(isoDate);
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - nowMs) / (1000 * 60 * 60 * 24));
}

export interface PortfolioStats {
  eligibleDirectTotalUsd: number;
  eligibleDealCount: number;
  urgentDeadlineCount: number;
  claimedTotalUsd: number;
  expiringWithin30Days: number;
  expiringWithin14Days: number;
  expiringWithin3Days: number;
}

export function computePortfolioStats(
  filteredDeals: DealRecord[],
  claims: UserClaimRecord[],
  nowMs = Date.now(),
): PortfolioStats {
  let eligibleDirectTotalUsd = 0;
  let urgentDeadlineCount = 0;

  for (const deal of filteredDeals) {
    if (deal.bootstrappedOk && typeof deal.valueUsdMin === 'number') {
      eligibleDirectTotalUsd += deal.valueUsdMin;
    }
    const daysLeft = daysUntilDate(deal.offerDeadlineAt, nowMs);
    if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 30) {
      urgentDeadlineCount += 1;
    }
  }

  let claimedTotalUsd = 0;
  let expiringWithin30Days = 0;
  let expiringWithin14Days = 0;
  let expiringWithin3Days = 0;

  for (const claim of claims) {
    if (typeof claim.creditAmountUsd === 'number') {
      claimedTotalUsd += claim.creditAmountUsd;
    }
    const daysLeft = daysUntilDate(claim.expiresAt, nowMs);
    if (daysLeft !== null && daysLeft >= 0) {
      if (daysLeft <= 30) expiringWithin30Days += 1;
      if (daysLeft <= 14) expiringWithin14Days += 1;
      if (daysLeft <= 3) expiringWithin3Days += 1;
    }
  }

  return {
    eligibleDirectTotalUsd,
    eligibleDealCount: filteredDeals.length,
    urgentDeadlineCount,
    claimedTotalUsd,
    expiringWithin30Days,
    expiringWithin14Days,
    expiringWithin3Days,
  };
}

export function formatUsd(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '—';
  const rounded = Math.round(amount);
  const absFormatted = new Intl.NumberFormat('sv-SE', {
    maximumFractionDigits: 0,
  }).format(Math.abs(rounded));
  return rounded < 0 ? `-$${absFormatted}` : `$${absFormatted}`;
}

export function buildDealEmbeddingText(deal: DealRecord): string {
  return [
    `${deal.vendorName} (${deal.vendorDomain}): ${deal.title}`,
    `Kategori: ${deal.category}, Typ: ${deal.dealType}`,
    `Värde: ${deal.valueDisplay} (direkt utan VC: $${deal.valueUsdMin ?? 0}, max: $${deal.valueUsdMax ?? 0})`,
    `Behörighet: ${deal.bootstrappedOk ? 'bootstrapped ok utan VC' : 'kräver VC'}, ${deal.euSwedenEligible ? 'Sverige och EU berättigat' : 'ej Sverige'}, ${deal.requiresCreditCard ? 'kräver kreditkort' : 'inget kreditkort krävs'}, ${deal.dataTrainingOptInRequired ? 'kräver dataträning opt-in' : 'ingen dataträning'}`,
    `Villkor: ${deal.conditionsSummary}`,
    deal.pitfallWarning ? `Fallgrop: ${deal.pitfallWarning}` : '',
    deal.promoCode ? `Kampanjkod: ${deal.promoCode}` : '',
    `Källa: ${deal.sourceLabel}`,
  ]
    .filter(Boolean)
    .join('\n');
}

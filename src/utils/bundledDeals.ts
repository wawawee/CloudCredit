import { INITIAL_DEALS } from '../db/seedData.ts';
import type { DealRecord } from '../types/deals.ts';

/**
 * Deterministic fallback representation of the curated catalog.
 * Ensures the catalog remains populated even if a freshly published
 * production database is cold-starting or temporarily unavailable.
 */
export function buildBundledFallbackDeals(): DealRecord[] {
  return INITIAL_DEALS.map((deal, idx) => ({
    id: idx + 1,
    slug: deal.slug,
    vendorName: deal.vendorName,
    vendorDomain: deal.vendorDomain,
    cloudProvider: deal.cloudProvider,
    title: deal.title,
    category: deal.category,
    dealType: deal.dealType,
    status: deal.status,
    canonicalUrl: deal.canonicalUrl,
    redemptionUrl: deal.redemptionUrl,
    isAffiliateOrCreatorLink: deal.isAffiliateOrCreatorLink,
    promoCode: deal.promoCode,
    valueUsdMin: deal.valueUsdMin,
    valueUsdMax: deal.valueUsdMax,
    valueDisplay: deal.valueDisplay,
    validityMonths: deal.validityMonths,
    bootstrappedOk: deal.bootstrappedOk,
    requiresVc: deal.requiresVc,
    requiresRegisteredCompany: deal.requiresRegisteredCompany,
    requiresCreditCard: deal.requiresCreditCard,
    studentOnly: deal.studentOnly,
    euSwedenEligible: deal.euSwedenEligible,
    dataTrainingOptInRequired: deal.dataTrainingOptInRequired,
    conditionsSummary: deal.conditionsSummary,
    pitfallWarning: deal.pitfallWarning,
    evidenceQuote: deal.evidenceQuote,
    sourceLabel: deal.sourceLabel,
    confidenceScore: deal.confidenceScore,
    sightingCount: deal.sightingCount,
    offerDeadlineAt: deal.offerDeadlineAt,
    lastVerifiedAt: deal.lastVerifiedAt,
  }));
}

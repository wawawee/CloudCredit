import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFavoriteComparisons,
  canonicalizeUrl,
  computePortfolioStats,
  computeProviderBreakdown,
  cosineSimilarity,
  daysUntilDate,
  filterDeals,
  formatUsd,
  inferCloudProvider,
  isSafeHttpUrl,
} from './dealLogic';
import { INITIAL_DEALS } from '../db/seedData';
import type { DealRecord, UserBookmarkRecord, UserClaimRecord, UserProfile } from '../types/deals';

const sampleDeals: DealRecord[] = INITIAL_DEALS.map((d, idx) => ({
  ...d,
  id: idx + 1,
}));

const defaultProfile: UserProfile = {
  entityType: 'swedish_ab',
  fundingStage: 'bootstrapped',
  euSwedenOnly: true,
  hasCorporateCard: true,
  excludeDataTraining: false,
  onlyNoCreditCard: false,
};

test('isSafeHttpUrl blocks javascript and data schemes', () => {
  assert.equal(isSafeHttpUrl('https://exa.ai/pricing'), true);
  assert.equal(isSafeHttpUrl('http://localhost:3000'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl('not-a-url'), false);
});

test('canonicalizeUrl strips UTM and ad click tracking params while keeping meaningful params', () => {
  const cleaned = canonicalizeUrl(
    'https://exa.ai/pricing/?utm_source=fireship&utm_medium=youtube&fbclid=123&plan=starter#top',
  );
  assert.equal(cleaned, 'https://exa.ai/pricing/?plan=starter');
});

test('cosineSimilarity handles identical, orthogonal, and mismatched vectors', () => {
  assert.ok(Math.abs(cosineSimilarity([1, 0, 0], [1, 0, 0]) - 1) < 1e-9);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([1, 2], [1]), 0);
  assert.equal(cosineSimilarity([], []), 0);
});

test('filterDeals hides VC-only and student-only deals for bootstrapped Swedish AB profile', () => {
  const result = filterDeals(sampleDeals, {
    profile: defaultProfile,
    category: 'all',
    dealType: 'all',
    query: '',
    sortBy: 'direct_value',
  });

  assert.equal(
    result.some((d) => d.slug === 'antler-nordics-partner-perks'),
    false,
    'VC-only deal should be filtered out for bootstrapped profile',
  );
  assert.equal(
    result.some((d) => d.slug === 'github-student-developer-pack'),
    false,
    'Student-only deal should be filtered out for Swedish AB profile',
  );
  assert.equal(
    result.some((d) => d.slug === 'exa-ai-starter-monthly'),
    true,
    'Exa AI starter should be visible',
  );
});

test('filterDeals excludes data-training opt-in deals when excludeDataTraining is true', () => {
  const result = filterDeals(sampleDeals, {
    profile: { ...defaultProfile, excludeDataTraining: true },
    category: 'all',
    dealType: 'all',
    query: '',
    sortBy: 'direct_value',
  });
  assert.equal(
    result.some((d) => d.slug === 'mistral-la-plateforme-experiment'),
    false,
    'Mistral requires data training opt-in and must be excluded',
  );
});

test('computePortfolioStats computes urgent deadlines and expiry buckets accurately', () => {
  const fixedNow = Date.parse('2026-12-31T12:00:00Z');
  const claims: UserClaimRecord[] = [
    {
      id: 1,
      dealId: 1,
      accountAlias: 'aws-prod-ab',
      activatedAt: '2026-06-01',
      expiresAt: '2027-01-02', // 2 days left -> <= 3, <= 14, <= 30
      creditAmountUsd: 1000,
      autoBillsAfterExpiry: true,
      notes: null,
    },
    {
      id: 2,
      dealId: 2,
      accountAlias: 'gcp-start',
      activatedAt: '2026-01-10',
      expiresAt: '2027-01-12', // 12 days left -> <= 14, <= 30
      creditAmountUsd: 2000,
      autoBillsAfterExpiry: true,
      notes: null,
    },
  ];

  const stats = computePortfolioStats(sampleDeals, claims, fixedNow);
  assert.equal(stats.claimedTotalUsd, 3000);
  assert.equal(stats.expiringWithin3Days, 1);
  assert.equal(stats.expiringWithin14Days, 2);
  assert.equal(stats.expiringWithin30Days, 2);
  assert.equal(stats.urgentDeadlineCount, 1, 'Vinnova Jan 12 2027 deadline is within 30 days');
  assert.equal(daysUntilDate('2027-01-12T14:00:00+01:00', fixedNow), 13);
});

test('formatUsd formats amounts consistently with leading $ and Swedish grouping', () => {
  assert.equal(formatUsd(null), '—');
  assert.equal(formatUsd(undefined), '—');
  assert.equal(formatUsd(0), '$0');
  assert.equal(formatUsd(1000).replace(/\u00A0/g, ' '), '$1 000');
  assert.equal(formatUsd(203023).replace(/\u00A0/g, ' '), '$203 023');
  assert.equal(formatUsd(-500), '-$500');
});

test('inferCloudProvider classifies major cloud providers accurately', () => {
  assert.equal(inferCloudProvider('Amazon Web Services (AWS)', 'aws.amazon.com'), 'aws');
  assert.equal(inferCloudProvider('Microsoft Azure', 'startups.microsoft.com'), 'azure');
  assert.equal(inferCloudProvider('Google Cloud', 'cloud.google.com'), 'gcp');
  assert.equal(inferCloudProvider('DigitalOcean', 'digitalocean.com'), 'digitalocean');
  assert.equal(inferCloudProvider('Cloudflare', 'cloudflare.com'), 'cloudflare');
  assert.equal(inferCloudProvider('OVHcloud', 'startup.ovhcloud.com'), 'ovhcloud');
  assert.equal(inferCloudProvider('Oracle Cloud (OCI)', 'oracle.com'), 'oracle');
  assert.equal(inferCloudProvider('Exa AI', 'exa.ai'), 'other');
});

test('filterDeals filters and sorts by cloudProvider', () => {
  const digitalOceanDeals = filterDeals(sampleDeals, {
    profile: defaultProfile,
    cloudProvider: 'digitalocean',
    category: 'all',
    dealType: 'all',
    query: '',
    sortBy: 'direct_value',
  });
  assert.equal(digitalOceanDeals.length, 1);
  assert.equal(digitalOceanDeals[0].slug, 'digitalocean-hatch-and-welcome');

  const sortedByProvider = filterDeals(sampleDeals, {
    profile: defaultProfile,
    cloudProvider: 'all',
    category: 'all',
    dealType: 'all',
    query: '',
    sortBy: 'provider',
  });
  assert.equal(sortedByProvider[0].cloudProvider, 'aws');
  assert.equal(sortedByProvider[1].cloudProvider, 'azure');
  assert.equal(sortedByProvider[2].cloudProvider, 'gcp');
  assert.equal(sortedByProvider[3].cloudProvider, 'digitalocean');

  const breakdown = computeProviderBreakdown(sortedByProvider);
  assert.equal(breakdown.find((b) => b.provider === 'aws')?.count, 1);
  assert.equal(breakdown.find((b) => b.provider === 'digitalocean')?.count, 1);
});

test('buildFavoriteComparisons tracks personal expiry dates and sorts by urgency', () => {
  const fixedNow = Date.parse('2026-12-31T12:00:00Z');
  const awsDeal = sampleDeals.find((d) => d.slug === 'aws-activate-founders')!;
  const vinnovaDeal = sampleDeals.find((d) => d.slug === 'vinnova-innovativa-startups-2026')!;
  const gcpDeal = sampleDeals.find((d) => d.slug === 'google-for-startups-cloud')!;

  const bookmarks: UserBookmarkRecord[] = [
    {
      dealId: gcpDeal.id,
      personalExpiryDate: null,
      notes: 'Jämför med AWS',
      createdAt: '2026-12-31T08:00:00Z',
    },
    {
      dealId: vinnovaDeal.id,
      personalExpiryDate: null, // falls back to offerDeadlineAt 2027-01-12 (13 days)
      notes: null,
      createdAt: '2026-12-31T09:00:00Z',
    },
    {
      dealId: awsDeal.id,
      personalExpiryDate: '2027-01-05', // 5 days -> most urgent
      notes: 'Aktivera innan lanseringsvecka',
      createdAt: '2026-12-31T10:00:00Z',
    },
  ];

  const compared = buildFavoriteComparisons(sampleDeals, bookmarks, {
    sortBy: 'expiry',
    nowMs: fixedNow,
  });

  assert.equal(compared.length, 3);
  assert.equal(compared[0].deal.slug, 'aws-activate-founders');
  assert.equal(compared[0].expirySource, 'personal');
  assert.equal(compared[0].daysLeft, 5);
  assert.equal(compared[1].deal.slug, 'vinnova-innovativa-startups-2026');
  assert.equal(compared[1].expirySource, 'offer_deadline');
  assert.equal(compared[1].daysLeft, 13);
  assert.equal(compared[2].deal.slug, 'google-for-startups-cloud');
  assert.equal(compared[2].expirySource, 'none');
});

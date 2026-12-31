import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAccountingCsv,
  buildAccountingJson,
  sanitizeCsvCell,
} from './accountingExport.ts';
import {
  buildAlertDigestEmail,
  collectDueAlerts,
  isValidEmailAddress,
  parseThresholdDaysCsv,
} from './emailAlerts.ts';
import { buildBundledFallbackDeals } from './bundledDeals.ts';
import type { DealRecord, UserBookmarkRecord, UserClaimRecord, UserProfile } from '../types/deals.ts';

const SAMPLE_PROFILE: UserProfile = {
  entityType: 'swedish_ab',
  fundingStage: 'bootstrapped',
  euSwedenOnly: true,
  hasCorporateCard: true,
  excludeDataTraining: false,
  onlyNoCreditCard: false,
};

const SAMPLE_DEALS: DealRecord[] = [
  {
    id: 1,
    slug: 'aws-activate',
    vendorName: 'AWS',
    vendorDomain: 'aws.amazon.com',
    cloudProvider: 'aws',
    title: 'AWS Activate Founders ($1 000)',
    category: 'cloud_infra',
    dealType: 'startup_grant',
    status: 'ACTIVE',
    canonicalUrl: 'https://aws.amazon.com/activate',
    redemptionUrl: 'https://aws.amazon.com/activate',
    isAffiliateOrCreatorLink: false,
    promoCode: 'BUILD2026',
    valueUsdMin: 1000,
    valueUsdMax: 100000,
    valueDisplay: '$1 000 – $100 000',
    validityMonths: 12,
    bootstrappedOk: true,
    requiresVc: false,
    requiresRegisteredCompany: true,
    requiresCreditCard: true,
    studentOnly: false,
    euSwedenEligible: true,
    dataTrainingOptInRequired: false,
    conditionsSummary: 'Gäller nystartade bolag.',
    pitfallWarning: 'NAT Gateway debiteras per timme.',
    evidenceQuote: 'Up to $1,000 for founders.',
    sourceLabel: 'AWS',
    confidenceScore: 0.98,
    sightingCount: 5,
    offerDeadlineAt: null,
    lastVerifiedAt: '2026-12-29',
  },
  {
    id: 2,
    slug: 'vinnova-startups',
    vendorName: 'Vinnova',
    vendorDomain: 'vinnova.se',
    cloudProvider: 'other',
    title: 'Innovativa Startups 2026',
    category: 'public_grant',
    dealType: 'eu_public_grant',
    status: 'ACTIVE',
    canonicalUrl: 'https://vinnova.se/utlysning',
    redemptionUrl: 'https://vinnova.se/utlysning',
    isAffiliateOrCreatorLink: false,
    promoCode: null,
    valueUsdMin: 47000,
    valueUsdMax: 47000,
    valueDisplay: '500 000 SEK',
    validityMonths: 9,
    bootstrappedOk: true,
    requiresVc: false,
    requiresRegisteredCompany: true,
    requiresCreditCard: false,
    studentOnly: false,
    euSwedenEligible: true,
    dataTrainingOptInRequired: false,
    conditionsSummary: 'Svenskt AB.',
    pitfallWarning: null,
    evidenceQuote: 'Ansökan stänger 12 jan 2027.',
    sourceLabel: 'Vinnova',
    confidenceScore: 0.99,
    sightingCount: 3,
    offerDeadlineAt: '2027-01-12',
    lastVerifiedAt: '2026-12-29',
  },
];

const SAMPLE_CLAIMS: UserClaimRecord[] = [
  {
    id: 10,
    dealId: 1,
    vendorName: 'AWS',
    dealTitle: 'AWS Activate Founders ($1 000)',
    accountAlias: 'prod-aws-ab',
    activatedAt: '2026-01-15',
    expiresAt: '2027-01-10',
    creditAmountUsd: 1000,
    autoBillsAfterExpiry: true,
    notes: '=SUM(A1:A5) kontokoll',
  },
];

const SAMPLE_BOOKMARKS: UserBookmarkRecord[] = [
  {
    dealId: 2,
    personalExpiryDate: '2027-01-12',
    notes: 'Skicka in före 14:00',
    createdAt: '2026-12-20T10:00:00.000Z',
  },
];

test('sanitizeCsvCell neutralizes spreadsheet formula injection and quotes commas', () => {
  assert.equal(sanitizeCsvCell('=HYPERLINK("http://evil")'), `"'=HYPERLINK(""http://evil"")"`);
  assert.equal(sanitizeCsvCell('+1+1'), `'+1+1`);
  assert.equal(sanitizeCsvCell('AWS, Cloud'), '"AWS, Cloud"');
  assert.equal(sanitizeCsvCell('Normal text'), 'Normal text');
});

test('buildAccountingCsv includes UTF-8 BOM, VAT hints, and neutralized formulas', () => {
  const csv = buildAccountingCsv({
    claims: SAMPLE_CLAIMS,
    bookmarks: SAMPLE_BOOKMARKS,
    deals: SAMPLE_DEALS,
    profile: SAMPLE_PROFILE,
    scope: 'all',
    now: new Date('2026-12-31T12:00:00Z'),
  });

  assert.ok(csv.startsWith('\uFEFFPosttyp,Leverantör,'));
  assert.ok(csv.includes('Aktiv molnkredit,AWS,AWS'));
  assert.ok(csv.includes('Sparat erbjudande,Vinnova,Övriga & AI'));
  assert.ok(csv.includes("'=SUM(A1:A5) kontokoll"));
  assert.ok(csv.includes('Omvänd skattskyldighet'));
  assert.ok(csv.includes('Offentligt bidrag / EU-stöd'));
});

test('buildAccountingJson computes totals and respects scope filtering', () => {
  const raw = buildAccountingJson({
    claims: SAMPLE_CLAIMS,
    bookmarks: SAMPLE_BOOKMARKS,
    deals: SAMPLE_DEALS,
    profile: SAMPLE_PROFILE,
    scope: 'claims',
    now: new Date('2026-12-31T12:00:00Z'),
  });
  const parsed = JSON.parse(raw);

  assert.equal(parsed.application, 'PEACE LOVE & CLOUD CREDIT');
  assert.equal(parsed.publisher, 'Jinderman Labs');
  assert.equal(parsed.summary.activeCreditsCount, 1);
  assert.equal(parsed.summary.savedOffersCount, 0);
  assert.equal(parsed.summary.totalActiveCreditUsd, 1000);
  assert.equal(parsed.summary.expiringWithin30DaysCount, 1);
});

test('isValidEmailAddress rejects header injection and malformed strings', () => {
  assert.equal(isValidEmailAddress('founder@jinderman.se'), true);
  assert.equal(isValidEmailAddress('founder@jinderman.se\r\nBcc:evil@x.com'), false);
  assert.equal(isValidEmailAddress('not-an-email'), false);
  assert.equal(isValidEmailAddress('a@b.se, c@d.se'), false);
});

test('collectDueAlerts and buildAlertDigestEmail generate valid base64url MIME payload', () => {
  const alerts = collectDueAlerts({
    claims: SAMPLE_CLAIMS,
    bookmarks: SAMPLE_BOOKMARKS,
    deals: SAMPLE_DEALS,
    settings: {
      enabled: true,
      recipientEmail: 'founder@jinderman.se',
      thresholdDays: parseThresholdDaysCsv('30,14,3'),
      includeActiveCredits: true,
      includeFavoriteDeadlines: true,
      includeCatalogDeadlines: false,
    },
    now: new Date('2026-12-31T12:00:00Z'),
  });

  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].vendorName, 'AWS');
  assert.equal(alerts[1].vendorName, 'Vinnova');

  const email = buildAlertDigestEmail({
    recipientEmail: 'founder@jinderman.se',
    alerts,
    totalActiveUsd: 1000,
    profile: SAMPLE_PROFILE,
    now: new Date('2026-12-31T12:00:00Z'),
  });

  assert.equal(email.to, 'founder@jinderman.se');
  assert.ok(email.subject.includes('PEACE LOVE & CLOUD CREDIT'));
  assert.ok(email.htmlBody.includes('AWS'));
  assert.ok(email.htmlBody.includes('Vinnova'));
  assert.ok(/^[A-Za-z0-9_-]+$/.test(email.rawMimeBase64Url));
});

test('buildBundledFallbackDeals returns all curated deals with deterministic positive IDs', () => {
  const fallback = buildBundledFallbackDeals();
  assert.ok(fallback.length >= 20);
  assert.equal(fallback[0].id, 1);
  assert.ok(fallback.every((d) => typeof d.slug === 'string' && d.id > 0));
});

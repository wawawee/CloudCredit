import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClaimCalendarEvent,
  buildIcsCalendar,
  escapeIcsText,
} from './calendarExport.ts';
import {
  analyzeRunwayPlan,
  buildRecommendedRunwayPlan,
} from './runwayPlanner.ts';
import type { DealRecord, UserClaimRecord } from '../types/deals.ts';

function makeDeal(overrides: Partial<DealRecord>): DealRecord {
  return {
    id: 1,
    slug: 'test-deal',
    vendorName: 'Test Vendor',
    vendorDomain: 'test.dev',
    cloudProvider: 'aws',
    title: 'Startup Credits',
    category: 'cloud_infra',
    dealType: 'startup_grant',
    status: 'ACTIVE',
    canonicalUrl: 'https://test.dev/startups',
    redemptionUrl: 'https://test.dev/startups',
    isAffiliateOrCreatorLink: false,
    promoCode: null,
    valueUsdMin: 1000,
    valueUsdMax: 100000,
    valueDisplay: '$1 000',
    validityMonths: 12,
    bootstrappedOk: true,
    requiresVc: false,
    requiresRegisteredCompany: true,
    requiresCreditCard: true,
    studentOnly: false,
    euSwedenEligible: true,
    dataTrainingOptInRequired: false,
    conditionsSummary: 'Standard terms',
    pitfallWarning: 'Auto-bills after 12 months',
    evidenceQuote: 'Official docs',
    sourceLabel: 'Official',
    confidenceScore: 0.95,
    sightingCount: 2,
    offerDeadlineAt: null,
    lastVerifiedAt: '2026-12-30',
    ...overrides,
  };
}

test('escapeIcsText neutralizes newlines, commas, semicolons, and backslashes', () => {
  const escaped = escapeIcsText('AWS; Activate, $1,000\nRad 2\\slut');
  assert.equal(escaped, 'AWS\\; Activate\\, $1\\,000\\nRad 2\\\\slut');
});

test('buildIcsCalendar generates RFC 5545 VCALENDAR with 30/14/3 day VALARMs and blocks unsafe URLs', () => {
  const ics = buildIcsCalendar(
    [
      {
        uid: 'claim-42',
        title: 'AWS utgång',
        date: '2027-06-15',
        description: 'Stäng av auto-billing',
        url: 'javascript:alert(1)',
        reminderDays: [30, 14, 3],
      },
      {
        uid: 'deal-7',
        title: 'Vinnova deadline',
        date: '2027-01-12',
        description: 'Ansök senast kl 14:00',
        url: 'https://vinnova.se/utlysning',
      },
    ],
    'DevDeal Test',
    new Date('2026-12-31T10:00:00Z'),
  );

  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20270615\r\n'));
  assert.ok(ics.includes('DTEND;VALUE=DATE:20270616\r\n'));
  assert.ok(ics.includes('TRIGGER:-P30D\r\n'));
  assert.ok(ics.includes('TRIGGER:-P14D\r\n'));
  assert.ok(ics.includes('TRIGGER:-P3D\r\n'));
  assert.ok(!ics.includes('javascript:alert'));
  assert.ok(ics.includes('URL:https://vinnova.se/utlysning\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
});

test('buildClaimCalendarEvent includes auto-billing warning and alias', () => {
  const claim: UserClaimRecord = {
    id: 9,
    dealId: 1,
    vendorName: 'AWS Activate',
    dealTitle: 'Founders $1,000',
    accountAlias: 'mitt-ab-aws',
    activatedAt: '2026-12-01',
    expiresAt: '2027-12-01',
    creditAmountUsd: 1000,
    autoBillsAfterExpiry: true,
    notes: 'Sätt budgetlarm',
  };
  const ev = buildClaimCalendarEvent(claim);
  assert.equal(ev.date, '2027-12-01');
  assert.ok(ev.title.includes('AWS Activate'));
  assert.ok(ev.description.includes('pay-as-you-go'));
  assert.deepEqual(ev.reminderDays, [30, 14, 3]);
});

test('buildRecommendedRunwayPlan staggers major cloud providers across 24 months', () => {
  const deals = [
    makeDeal({ id: 1, vendorName: 'Cloudflare', cloudProvider: 'cloudflare', valueUsdMin: 10000 }),
    makeDeal({ id: 2, vendorName: 'AWS', cloudProvider: 'aws', valueUsdMin: 1000 }),
    makeDeal({ id: 3, vendorName: 'Azure', cloudProvider: 'azure', valueUsdMin: 1000 }),
    makeDeal({ id: 4, vendorName: 'Google Cloud', cloudProvider: 'gcp', valueUsdMin: 2000 }),
    makeDeal({ id: 5, vendorName: 'DigitalOcean', cloudProvider: 'digitalocean', valueUsdMin: 1000 }),
  ];

  const plan = buildRecommendedRunwayPlan(deals);
  assert.ok(plan.length >= 4);
  const cloudStarts = plan
    .filter((p) => [2, 3, 4, 5].includes(p.dealId))
    .map((p) => p.startMonth);
  assert.ok(new Set(cloudStarts).size >= 3, 'Major cloud starts should be staggered');
});

test('analyzeRunwayPlan detects heavy hyperscaler overlap and computes coverage and calendar events', () => {
  const deals = [
    makeDeal({ id: 10, vendorName: 'AWS Activate', cloudProvider: 'aws', valueUsdMin: 1000, valueUsdMax: 1000 }),
    makeDeal({ id: 11, vendorName: 'Google Cloud Start', cloudProvider: 'gcp', valueUsdMin: 2000, valueUsdMax: 2000 }),
  ];

  const overlapping = analyzeRunwayPlan(
    [
      { dealId: 10, startMonth: 1, durationMonths: 12 },
      { dealId: 11, startMonth: 2, durationMonths: 12 },
    ],
    deals,
    new Date('2027-01-01T00:00:00Z'),
  );

  assert.equal(overlapping.totalDirectUsd, 3000);
  assert.equal(overlapping.coveredMonths, 13);
  assert.equal(overlapping.overlapWarnings.length, 1);
  assert.equal(overlapping.overlapWarnings[0].overlapMonths, 11);
  assert.equal(overlapping.calendarEvents.length, 4);

  const staggered = analyzeRunwayPlan(
    [
      { dealId: 10, startMonth: 1, durationMonths: 12 },
      { dealId: 11, startMonth: 13, durationMonths: 12 },
    ],
    deals,
    new Date('2027-01-01T00:00:00Z'),
  );
  assert.equal(staggered.coveredMonths, 24);
  assert.equal(staggered.overlapWarnings.length, 0);
});

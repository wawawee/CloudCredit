import {
  CLOUD_PROVIDER_LABELS,
  type CloudProvider,
  type DealRecord,
} from '../types/deals.ts';
import type { CalendarEventInput } from './calendarExport.ts';

export interface RunwayPlanEntry {
  dealId: number;
  /** 1-indexed start month in the 24-month horizon (1..24) */
  startMonth: number;
  /** Duration in months (1..24) */
  durationMonths: number;
}

export interface RunwayResolvedStep {
  entry: RunwayPlanEntry;
  deal: DealRecord;
  endMonth: number;
  clampedEndMonth: number;
  activationIsoDate: string;
  expiryIsoDate: string;
}

export interface RunwayOverlapWarning {
  providers: string[];
  overlapMonths: number;
  message: string;
}

export interface RunwayAnalysis {
  steps: RunwayResolvedStep[];
  totalDirectUsd: number;
  totalMaxUsd: number;
  coveredMonths: number;
  monthlyActiveCount: number[];
  overlapWarnings: RunwayOverlapWarning[];
  calendarEvents: CalendarEventInput[];
}

export const RUNWAY_HORIZON_MONTHS = 24;

const MAJOR_CLOUD_PROVIDERS = new Set<CloudProvider>([
  'aws',
  'azure',
  'gcp',
  'digitalocean',
  'ovhcloud',
  'oracle',
]);

function addMonthsIso(baseDate: Date, monthsOffset: number): string {
  const d = new Date(
    Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth() + monthsOffset, 1),
  );
  return d.toISOString().slice(0, 10);
}

/**
 * Formats a 1-indexed month number relative to a base date into a compact Swedish month label (e.g. "Jan 27").
 */
export function formatRunwayMonthLabel(baseDate: Date, monthIndex1Based: number): string {
  const d = new Date(
    Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth() + (monthIndex1Based - 1), 1),
  );
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Maj', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec'];
  const yr = String(d.getUTCFullYear()).slice(-2);
  return `${months[d.getUTCMonth()]} ${yr}`;
}

/**
 * Generates a smart 24-month sequential credit plan tailored for bootstrapped DevOps teams.
 * Prioritizes non-overlapping hyperscalers so 12-month credit windows don't expire simultaneously.
 */
export function buildRecommendedRunwayPlan(
  deals: DealRecord[],
  favoriteDealIds: number[] = [],
): RunwayPlanEntry[] {
  const favoriteSet = new Set(favoriteDealIds);
  const eligible = deals.filter(
    (d) =>
      d.bootstrappedOk &&
      d.euSwedenEligible &&
      (d.valueUsdMin ?? 0) >= 200 &&
      d.dealType !== 'eu_public_grant',
  );

  // Pick one best deal per distinct cloud provider + top AI/edge infra tool
  const cloudCandidates: DealRecord[] = [];
  const seenProviders = new Set<CloudProvider>();

  const sorted = [...eligible].sort((a, b) => {
    const aFav = favoriteSet.has(a.id) ? 1 : 0;
    const bFav = favoriteSet.has(b.id) ? 1 : 0;
    if (aFav !== bFav) return bFav - aFav;
    return (b.valueUsdMin ?? 0) - (a.valueUsdMin ?? 0);
  });

  // 1. Add edge/agent credits first (Cloudflare / E2B / Modal) to run alongside primary cloud
  const foundationDeals = sorted
    .filter(
      (d) =>
        d.cloudProvider === 'cloudflare' ||
        d.category === 'ai_agent_platform' ||
        d.category === 'gpu_compute',
    )
    .slice(0, 2);

  for (const deal of sorted) {
    if (MAJOR_CLOUD_PROVIDERS.has(deal.cloudProvider) && !seenProviders.has(deal.cloudProvider)) {
      seenProviders.add(deal.cloudProvider);
      cloudCandidates.push(deal);
    }
  }

  const plan: RunwayPlanEntry[] = [];
  const addedIds = new Set<number>();

  // Place up to 2 foundation / non-hyperscaler deals in Month 1
  for (const deal of foundationDeals) {
    if (addedIds.has(deal.id)) continue;
    addedIds.add(deal.id);
    plan.push({
      dealId: deal.id,
      startMonth: 1,
      durationMonths: Math.min(12, Math.max(3, deal.validityMonths ?? 12)),
    });
  }

  // Sequence major cloud providers in staggered waves across 24 months (Months 1, 7, 13, 16)
  const waveStarts = [1, 7, 13, 16];
  cloudCandidates.slice(0, 4).forEach((deal, idx) => {
    if (addedIds.has(deal.id)) return;
    addedIds.add(deal.id);
    const duration = Math.min(12, Math.max(3, deal.validityMonths ?? 12));
    const startMonth = waveStarts[idx] ?? Math.min(19, 1 + idx * 6);
    plan.push({
      dealId: deal.id,
      startMonth,
      durationMonths: duration,
    });
  });

  return plan;
}

/**
 * Evaluates a user's 24-month runway plan for coverage, total credit runway,
 * hyperscaler window overlaps, and exports activation + expiration calendar events.
 */
export function analyzeRunwayPlan(
  entries: RunwayPlanEntry[],
  deals: DealRecord[],
  planStartDate: Date = new Date(),
): RunwayAnalysis {
  const dealMap = new Map<number, DealRecord>(deals.map((d) => [d.id, d]));
  const monthlyActiveCount = Array.from({ length: RUNWAY_HORIZON_MONTHS }, () => 0);

  const steps: RunwayResolvedStep[] = [];
  for (const raw of entries) {
    const deal = dealMap.get(raw.dealId);
    if (!deal) continue;
    const startMonth = Math.max(1, Math.min(RUNWAY_HORIZON_MONTHS, Math.round(raw.startMonth)));
    const durationMonths = Math.max(
      1,
      Math.min(RUNWAY_HORIZON_MONTHS, Math.round(raw.durationMonths)),
    );
    const endMonth = startMonth + durationMonths - 1;
    const clampedEndMonth = Math.min(RUNWAY_HORIZON_MONTHS, endMonth);

    for (let m = startMonth; m <= clampedEndMonth; m++) {
      monthlyActiveCount[m - 1] += 1;
    }

    steps.push({
      entry: { dealId: raw.dealId, startMonth, durationMonths },
      deal,
      endMonth,
      clampedEndMonth,
      activationIsoDate: addMonthsIso(planStartDate, startMonth - 1),
      expiryIsoDate: addMonthsIso(planStartDate, startMonth - 1 + durationMonths),
    });
  }

  steps.sort((a, b) => a.entry.startMonth - b.entry.startMonth);

  const totalDirectUsd = steps.reduce(
    (sum, s) => sum + (s.deal.bootstrappedOk ? (s.deal.valueUsdMin ?? 0) : 0),
    0,
  );
  const totalMaxUsd = steps.reduce((sum, s) => sum + (s.deal.valueUsdMax ?? s.deal.valueUsdMin ?? 0), 0);
  const coveredMonths = monthlyActiveCount.filter((c) => c > 0).length;

  // Detect heavy overlaps (>= 6 months) between two distinct major cloud providers
  const overlapWarnings: RunwayOverlapWarning[] = [];
  const majorSteps = steps.filter((s) => MAJOR_CLOUD_PROVIDERS.has(s.deal.cloudProvider));

  for (let i = 0; i < majorSteps.length; i++) {
    for (let j = i + 1; j < majorSteps.length; j++) {
      const a = majorSteps[i];
      const b = majorSteps[j];
      if (a.deal.cloudProvider === b.deal.cloudProvider) continue;
      const overlapStart = Math.max(a.entry.startMonth, b.entry.startMonth);
      const overlapEnd = Math.min(a.endMonth, b.endMonth);
      const overlapMonths = overlapEnd - overlapStart + 1;
      if (overlapMonths >= 6) {
        const pA = CLOUD_PROVIDER_LABELS[a.deal.cloudProvider];
        const pB = CLOUD_PROVIDER_LABELS[b.deal.cloudProvider];
        overlapWarnings.push({
          providers: [pA, pB],
          overlapMonths,
          message: `${pA} och ${pB} överlappar i ${overlapMonths} månader — skjut gärna fram ett av kreditfönstren så krediter inte brinner inne samtidigt.`,
        });
      }
    }
  }

  const calendarEvents: CalendarEventInput[] = [];
  for (const step of steps) {
    calendarEvents.push({
      uid: `runway-start-${step.deal.id}-m${step.entry.startMonth}`,
      title: `Aktivera molnkredit: ${step.deal.vendorName} (${step.deal.valueDisplay})`,
      date: step.activationIsoDate,
      description: [
        `Planerad aktivering (Månad ${step.entry.startMonth} i din 24-månaders Runway-plan).`,
        `Erbjudande: ${step.deal.title}`,
        `Giltighet: ${step.entry.durationMonths} månader (till ${step.expiryIsoDate})`,
        step.deal.pitfallWarning ? `Fallgrop: ${step.deal.pitfallWarning}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      url: step.deal.redemptionUrl,
      reminderDays: [14, 3],
    });

    calendarEvents.push({
      uid: `runway-end-${step.deal.id}-m${step.endMonth}`,
      title: `Utgång Runway-kredit: ${step.deal.vendorName}`,
      date: step.expiryIsoDate,
      description: [
        `Planerat utgångsdatum efter ${step.entry.durationMonths} månader.`,
        'Kontrollera förbrukning, migrera arbetslaster till nästa moln i sekvensen eller stäng av pay-as-you-go i tid.',
      ].join('\n'),
      url: step.deal.redemptionUrl,
      reminderDays: [30, 14, 3],
    });
  }

  return {
    steps,
    totalDirectUsd,
    totalMaxUsd,
    coveredMonths,
    monthlyActiveCount,
    overlapWarnings,
    calendarEvents,
  };
}

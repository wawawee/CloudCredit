import {
  APPLICANT_TYPE_LABELS,
  GRANT_PURPOSE_LABELS,
  PROCUREMENT_CONTRACT_KIND_LABELS,
  PROCUREMENT_VALUE_KIND_LABELS,
  type GrantEvaluation,
  type GrantFilterState,
  type GrantFormulaCalculation,
  type GrantRecord,
  type OpportunityGeography,
  type ProcurementFilterState,
  type ProcurementRecord,
} from '../types/opportunities.ts';

export const DEFAULT_GRANT_FILTERS: GrantFilterState = {
  query: '',
  applicantType: 'all',
  location: '',
  purpose: 'all',
  requestedAmountSek: '',
  totalBudgetSek: '',
  activityCount: '',
  sortBy: 'deadline',
  activeExampleId: null,
};

export const DEFAULT_PROCUREMENT_FILTERS: ProcurementFilterState = {
  query: '',
  location: '',
  cpvGroup: 'all',
  contractKind: 'all',
  minValueSek: '',
  maxValueSek: '',
  sortBy: 'submission_deadline',
};

export function formatSek(amount: number): string {
  const rounded = Math.round(amount);
  return `${rounded.toLocaleString('sv-SE').replace(/\u00A0/g, ' ')} kr`;
}

/**
 * Parses Swedish numeric inputs such as "500000", "500 000", "4 Mkr", "2,4 mkr", "300 kr".
 */
export function parseSekInput(raw: string): number | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ');
  const mkrMatch = cleaned.match(/^(\d+(?:[.,]\d+)?)\s*m(?:kr|ilj(?:oner)?)?$/i);
  if (mkrMatch) {
    const val = Number(mkrMatch[1].replace(',', '.'));
    return Number.isFinite(val) && val >= 0 ? Math.round(val * 1_000_000) : null;
  }
  const tkrMatch = cleaned.match(/^(\d+(?:[.,]\d+)?)\s*(?:tkr|k)$/i);
  if (tkrMatch) {
    const val = Number(tkrMatch[1].replace(',', '.'));
    return Number.isFinite(val) && val >= 0 ? Math.round(val * 1_000) : null;
  }
  const digitsOnly = cleaned.replace(/kr$/i, '').replace(/\s+/g, '').replace(',', '.');
  const parsed = Number(digitsOnly);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null;
}

export function parsePositiveInt(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s+/g, '');
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.floor(n);
}

export function daysUntilIsoDate(isoDate: string | null, referenceDate = new Date()): number | null {
  if (!isoDate) return null;
  const target = new Date(`${isoDate.slice(0, 10)}T23:59:59`);
  if (Number.isNaN(target.getTime())) return null;
  const refStart = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );
  const diffMs = target.getTime() - refStart.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

export interface ExtractedProjectFacts {
  isClosedEvent: boolean;
  isOpenFreeEvent: boolean;
  isOffHoliday: boolean;
  isHolidayPeriod: boolean;
  hasConsortium: boolean;
  durationMonths: number | null;
  hasBudget: boolean;
  hasLokSupport: boolean;
  activityCount: number | null;
  isSwedishAb: boolean;
  mentionsOrebro: boolean;
  domainTokens: string[];
}

const SWEDISH_STOPWORDS = new Set([
  'och',
  'för',
  'med',
  'som',
  'till',
  'att',
  'det',
  'den',
  'ett',
  'har',
  'inte',
  'kan',
  'ska',
  'hos',
  'vid',
  'från',
  'inom',
  'under',
  'över',
  'hela',
  'alla',
  'söker',
  'söka',
  'projekt',
  'projektet',
  'projektbudgeten',
  'budget',
  'budgeten',
  'kronor',
  'mkr',
  'sek',
  'kr',
  'år',
  'månader',
  'månad',
  'föregående',
  'stödberättigade',
  'kostnader',
  'beviljat',
  'godkända',
  'tillsammans',
  'separat',
  'kommunens',
  'svenskt',
  'svenska',
  'svensk',
  'gratis',
  'öppen',
  'öppna',
  'sluten',
  'mellan',
  'loven',
  'upptäcker',
  'eller',
  'samt',
  'där',
  'här',
  'vid',
  'mer',
  'minst',
  'högst',
]);

const SHORT_DOMAIN_TOKENS = new Set(['ai', '5g', 'va', 'it', 'ab', 'eu', 'lok', 'iot']);

export function extractProjectFacts(filters: GrantFilterState): ExtractedProjectFacts {
  const text = filters.query.trim();
  const lower = text.toLowerCase();

  const isClosedEvent =
    /(sluten|slutna|endast\s+medlemmar|bara\s+medlemmar|medlemsträff|intern\s+träff|internt\s+möte|ej\s+öppen)/i.test(
      lower,
    );
  const isOpenFreeEvent =
    !isClosedEvent &&
    /(gratis|kostnadsfri|öppen|öppet|öppna|för\s+alla|lovprogram)/i.test(lower);

  const isOffHoliday =
    /(mellan\s+loven|utanför\s+lov|inte\s+under\s+lov|ej\s+skollov|utanför\s+skollov)/i.test(lower);
  const isHolidayPeriod =
    !isOffHoliday &&
    /(sportlov|påsklov|sommarlov|höstlov|jullov|skollov|lovprogram|lovverkstad)/i.test(lower);

  const hasConsortium =
    filters.applicantType === 'konsortium' ||
    /(tillsammans|samverkan|konsortium|separat\s+[\wåäö-]+leverantör|och\s+separat|gemensamt)/i.test(
      lower,
    );

  const durationMatch = lower.match(/(\d+)\s*(?:månader|månad|mån)\b/i);
  const durationMonths = durationMatch ? Number(durationMatch[1]) : null;

  const hasBudget =
    parseSekInput(filters.totalBudgetSek) !== null ||
    /(budget|stödberättigade\s+kostnader|totalkostnad)/i.test(lower);

  const hasLokSupport = /\blok[-\s]?stöd\b/i.test(lower);

  const explicitActivityCount = parsePositiveInt(filters.activityCount);
  const parsedActivityMatch = lower.match(
    /(\d+)\s*(?:godkända\s+)?(?:aktiviteter|sammankomster|träffar)\b/i,
  );
  const activityCount =
    explicitActivityCount !== null
      ? explicitActivityCount
      : parsedActivityMatch
        ? Number(parsedActivityMatch[1])
        : null;

  const isSwedishAb =
    filters.applicantType === 'ab' || /\b(?:svenskt\s+ab|aktiebolag)\b/i.test(lower);

  const mentionsOrebro =
    filters.location.toLowerCase().includes('örebro') || /\börebro\b/i.test(lower);

  const rawTokens = lower
    .replace(/[^a-zåäö0-9-]+/gi, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const domainTokens: string[] = [];
  for (const tok of rawTokens) {
    if (/^\d+$/.test(tok)) continue;
    if (SWEDISH_STOPWORDS.has(tok)) continue;
    if (tok.length < 3 && !SHORT_DOMAIN_TOKENS.has(tok)) continue;
    if (!domainTokens.includes(tok)) {
      domainTokens.push(tok);
    }
  }

  return {
    isClosedEvent,
    isOpenFreeEvent,
    isOffHoliday,
    isHolidayPeriod,
    hasConsortium,
    durationMonths,
    hasBudget,
    hasLokSupport,
    activityCount,
    isSwedishAb,
    mentionsOrebro,
    domainTokens,
  };
}

export function geographyMatchesLocation(
  geography: OpportunityGeography,
  locationInput: string,
): { matches: boolean; isNationwideMatch: boolean } {
  const query = locationInput.trim().toLowerCase();
  if (!query || query === 'alla' || query === 'hela sverige') {
    return { matches: true, isNationwideMatch: geography.scope === 'nationwide' };
  }

  // Viktigt krav: visa alltid rikstäckande stöd även när en specifik kommun valts!
  if (geography.scope === 'nationwide') {
    return { matches: true, isNationwideMatch: true };
  }

  const haystacks = [
    geography.label,
    ...geography.regions,
    ...geography.municipalities,
  ].map((s) => s.toLowerCase());

  const matched = haystacks.some((h) => h.includes(query) || query.includes(h));
  return { matches: matched, isNationwideMatch: false };
}

export function computeGrantFormulaEstimate(
  grant: GrantRecord,
  activityCount: number | null,
): GrantFormulaCalculation | null {
  if (!grant.formula || activityCount === null) return null;
  const total = grant.formula.baseSek + grant.formula.perActivitySek * activityCount;
  const baseStr = grant.formula.baseSek.toLocaleString('sv-SE').replace(/\u00A0/g, ' ');
  const perStr = grant.formula.perActivitySek.toLocaleString('sv-SE').replace(/\u00A0/g, ' ');
  const countStr = activityCount.toLocaleString('sv-SE').replace(/\u00A0/g, ' ');
  const totalStr = formatSek(total);
  return {
    activityCount,
    calculatedSek: total,
    expression: `${baseStr} + ${perStr} × ${countStr} = ${totalStr}`,
    partialNote: grant.formula.partialSupportNote,
  };
}

function tokenMatchesGrantCorpus(token: string, grant: GrantRecord): boolean {
  const corpus = [
    grant.title,
    grant.issuer,
    grant.summary,
    grant.conditionsSummary,
    grant.targetAudienceLabel,
    grant.geography.label,
    ...grant.keywords,
    ...grant.purposes.map((p) => GRANT_PURPOSE_LABELS[p]),
  ]
    .join(' ')
    .toLowerCase();

  if (token.length <= 2) {
    // Word-boundary check for short tokens like "ai", "5g", "va"
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-zåäö0-9])${escaped}(?:$|[^a-zåäö0-9])`, 'i').test(corpus);
  }

  if (corpus.includes(token)) return true;

  // Check if any keyword in the grant is a meaningful prefix/root of a Swedish compound word
  // e.g. token "vattenläckor" contains keyword "vatten", token "sportlovsverkstad" contains "sportlov" / "verkstad"
  for (const kw of grant.keywords) {
    const k = kw.toLowerCase();
    if (k.length >= 4 && token.includes(k)) {
      return true;
    }
    if (token.length >= 5 && k.includes(token.slice(0, Math.min(token.length, 6)))) {
      return true;
    }
  }
  return false;
}

export function evaluateGrant(grant: GrantRecord, filters: GrantFilterState): GrantEvaluation {
  const exclusionReasons: string[] = [];
  const fitReasons: string[] = [];
  const blockers: string[] = [];

  // 1. Saknas beloppsunderlag ska posten aldrig räknas som matchning
  if (!grant.hasAmountBasis) {
    return {
      grant,
      matches: false,
      exclusionReasons: ['Beloppsunderlag saknas i originalkällan.'],
      fitReasons: [],
      blockers: ['Beloppsunderlag saknas — räknas inte som matchning.'],
      remainingRequirements: [],
      formulaCalculation: null,
    };
  }

  const facts = extractProjectFacts(filters);
  const requestedSek = parseSekInput(filters.requestedAmountSek);
  const totalBudgetSek = parseSekInput(filters.totalBudgetSek);

  // 2. Sökandetyp
  if (filters.applicantType !== 'all') {
    if (!grant.applicantTypes.includes(filters.applicantType)) {
      exclusionReasons.push(
        `Riktas till ${grant.targetAudienceLabel}, inte ${APPLICANT_TYPE_LABELS[filters.applicantType]}.`,
      );
    } else {
      fitReasons.push(`Passar sökandetyp: ${APPLICANT_TYPE_LABELS[filters.applicantType]}.`);
    }
  }

  // Konsortiumkrav mot ensam sökande (när användaren valt AB utan samverkanssignal)
  if (grant.requiresConsortium && filters.applicantType === 'ab' && !facts.hasConsortium) {
    exclusionReasons.push('Kräver konsortium med minst två oberoende parter.');
  } else if (grant.requiresConsortium && facts.hasConsortium) {
    fitReasons.push('Samverkanskrav uppfylls (två eller fler parter söker tillsammans).');
  }

  // 3. Plats (rikstäckande stöd visas alltid även när kommun valts!)
  if (filters.location.trim()) {
    const geo = geographyMatchesLocation(grant.geography, filters.location);
    if (!geo.matches) {
      exclusionReasons.push(`Begränsat till ${grant.geography.label}.`);
    } else if (geo.isNationwideMatch) {
      fitReasons.push(`Rikstäckande stöd — gäller även i ${filters.location.trim()}.`);
    } else {
      fitReasons.push(`Lokalt/regionalt stöd för ${grant.geography.label}.`);
    }
  }

  // 4. Ändamål
  if (filters.purpose !== 'all') {
    if (!grant.purposes.includes(filters.purpose)) {
      exclusionReasons.push(`Gäller inte ändamålet ${GRANT_PURPOSE_LABELS[filters.purpose]}.`);
    } else {
      fitReasons.push(`Matchar ändamål: ${GRANT_PURPOSE_LABELS[filters.purpose]}.`);
    }
  }

  // 5. Belopp: skilj strikt på tak och miniminivå!
  if (requestedSek !== null) {
    if (grant.amountMinSek !== null && requestedSek < grant.amountMinSek) {
      exclusionReasons.push(
        `Sökt belopp (${formatSek(requestedSek)}) ligger under minimibeloppet (${formatSek(grant.amountMinSek)}).`,
      );
    } else if (grant.amountMaxSek !== null && requestedSek > grant.amountMaxSek) {
      exclusionReasons.push(
        `Sökt belopp (${formatSek(requestedSek)}) överstiger stödtaket (${formatSek(grant.amountMaxSek)}).`,
      );
    } else if (grant.amountMaxSek !== null && grant.amountMinSek === null) {
      fitReasons.push(
        `Sökt belopp (${formatSek(requestedSek)}) ryms inom taket ${formatSek(grant.amountMaxSek)} (inget minimibelopp).`,
      );
    } else if (grant.amountMinSek !== null && grant.amountMaxSek !== null) {
      fitReasons.push(
        `Sökt belopp (${formatSek(requestedSek)}) ligger inom intervallet ${grant.amountDisplay}.`,
      );
    }
  }

  // 6. Stödandel och total projektbudget
  if (requestedSek !== null && totalBudgetSek !== null && totalBudgetSek > 0) {
    if (requestedSek > totalBudgetSek) {
      blockers.push('Sökt belopp är högre än angiven total projektbudget.');
    } else if (grant.supportRateMaxPct !== null) {
      const sharePct = Math.round((requestedSek / totalBudgetSek) * 100);
      if (sharePct > grant.supportRateMaxPct) {
        exclusionReasons.push(
          `Sökt stödandel (${sharePct} %) överskrider utlysningens maxnivå (${grant.supportRateMaxPct} %).`,
        );
      } else {
        fitReasons.push(
          `Sökt stödandel är ${sharePct} % av ${formatSek(totalBudgetSek)}, vilket ryms inom högst ${grant.supportRateMaxPct} %.`,
        );
      }
    }
  } else if (
    requestedSek === null &&
    totalBudgetSek !== null &&
    totalBudgetSek > 0 &&
    grant.amountMinSek !== null &&
    grant.supportRateMaxPct !== null
  ) {
    const maxPossibleForBudget = (totalBudgetSek * grant.supportRateMaxPct) / 100;
    if (maxPossibleForBudget < grant.amountMinSek) {
      exclusionReasons.push(
        `Projektbudgeten (${formatSek(totalBudgetSek)}) räcker inte upp till minimibidraget ${formatSek(grant.amountMinSek)} vid högst ${grant.supportRateMaxPct} % stödandel.`,
      );
    }
  }

  // 7. Villkor kopplade till öppen aktivitet, skollov, projekttid och LOK-stöd
  if (grant.requiresOpenPublicEvent) {
    if (facts.isClosedEvent) {
      exclusionReasons.push(
        'Kräver öppen/publik aktivitet — projekttexten beskriver en sluten medlemsträff.',
      );
    } else if (facts.isOpenFreeEvent) {
      fitReasons.push('Uppfyller kravet på kostnadsfri, öppen aktivitet enligt projekttexten.');
    }
  }

  if (grant.requiresHolidayPeriod) {
    if (facts.isOffHoliday) {
      exclusionReasons.push(
        'Kräver genomförande under skollov — projekttexten anger tid mellan loven.',
      );
    } else if (facts.isHolidayPeriod) {
      fitReasons.push('Genomförs under skollov / lovprogram enligt projekttexten.');
    }
  }

  if (facts.durationMonths !== null) {
    if (grant.minDurationMonths !== null && facts.durationMonths < grant.minDurationMonths) {
      exclusionReasons.push(
        `Projekttiden (${facts.durationMonths} mån) är kortare än kravet på minst ${grant.minDurationMonths} mån.`,
      );
    } else if (grant.maxDurationMonths !== null && facts.durationMonths > grant.maxDurationMonths) {
      exclusionReasons.push(
        `Projekttiden (${facts.durationMonths} mån) överskrider maxgränsen ${grant.maxDurationMonths} mån.`,
      );
    } else if (grant.minDurationMonths !== null || grant.maxDurationMonths !== null) {
      fitReasons.push(
        `Projekttiden (${facts.durationMonths} månader) ryms inom tillåtet spann.`,
      );
    }
  }

  if (grant.requiresLokSupport && facts.hasLokSupport) {
    fitReasons.push('Beviljat LOK-stöd angivet i projekttexten.');
  }

  // 8. Fritextmatchning (generell nyckelordsmatchning så irrelevanta branscher t.ex. jordbruk sållas bort)
  if (facts.domainTokens.length > 0) {
    const matchedTokens = facts.domainTokens.filter((t) => tokenMatchesGrantCorpus(t, grant));
    // Filtrera bort token som bara är bolagsform/plats ("örebro", "ab") när vi kollar sakområde
    const substantiveTokens = facts.domainTokens.filter(
      (t) =>
        t !== 'örebro' &&
        t !== 'stockholm' &&
        t !== 'göteborg' &&
        t !== 'malmö' &&
        t !== 'ab' &&
        t !== 'förening' &&
        t !== 'idrottsförening',
    );
    const matchedSubstantive = substantiveTokens.filter((t) => tokenMatchesGrantCorpus(t, grant));

    if (substantiveTokens.length > 0 && matchedSubstantive.length === 0) {
      exclusionReasons.push('Innehållet matchar inte söktextens sakområde.');
    } else if (matchedTokens.length === 0) {
      exclusionReasons.push('Matchar inte sökordet.');
    } else if (matchedSubstantive.length > 0) {
      fitReasons.push(
        `Sakområde matchar (${matchedSubstantive.slice(0, 3).join(', ')}).`,
      );
    }
  }

  // 9. Formelberäkning (t.ex. LOK-baserat aktivitetsstöd: 2 500 + 10 × 150 = 4 000 kr)
  const formulaCalculation = computeGrantFormulaEstimate(grant, facts.activityCount);
  if (formulaCalculation) {
    fitReasons.push(
      `Delberäkning utifrån ${formulaCalculation.activityCount} ${grant.formula?.activityUnitLabel ?? 'aktiviteter'}: ${formulaCalculation.expression} (del av stödet, ej garanterat slutbelopp).`,
    );
  }

  // 10. Filtrera krav så att vi aldrig frågar på nytt om fakta som redan besvarats, och aldrig dubblerar krav
  const answeredSet = new Set<string>();
  if (facts.hasConsortium) answeredSet.add('consortium');
  if (facts.durationMonths !== null) answeredSet.add('duration');
  if (facts.hasBudget) answeredSet.add('budget');
  if (facts.isOpenFreeEvent) answeredSet.add('open_free_event');
  if (facts.isHolidayPeriod) answeredSet.add('holiday_period');
  if (facts.hasLokSupport) answeredSet.add('lok_support');
  if (facts.activityCount !== null) answeredSet.add('activity_count');
  if (facts.isSwedishAb) answeredSet.add('swedish_ab');
  if (facts.mentionsOrebro) answeredSet.add('municipality_orebro');

  const seenReqIds = new Set<string>();
  const remainingRequirements = grant.requirements.filter((req) => {
    if (seenReqIds.has(req.id)) return false;
    seenReqIds.add(req.id);
    if (req.answeredByFact && answeredSet.has(req.answeredByFact)) {
      return false;
    }
    return true;
  });

  // Om krav på t.ex. LOK-stöd eller konsortium inte är bekräftat än, lyft som kontrollpunkt (ej dubblett)
  if (grant.requiresLokSupport && !facts.hasLokSupport) {
    blockers.push('Kräver beviljat statligt LOK-stöd föregående år — kontrollera att detta finns.');
  }
  if (grant.requiresConsortium && !facts.hasConsortium) {
    blockers.push('Kräver ansökan tillsammans med minst en separat samverkanspart.');
  }
  if (grant.pitfallWarning && !blockers.includes(grant.pitfallWarning)) {
    blockers.push(grant.pitfallWarning);
  }

  // Om inga fitReasons lagts till (t.ex. ofiltrerad vy), ge en konkret sammanfattning
  if (fitReasons.length === 0) {
    fitReasons.push(
      `Öppen demoutlysning för ${grant.targetAudienceLabel.toLowerCase()} i ${grant.geography.label}.`,
    );
  }

  return {
    grant,
    matches: exclusionReasons.length === 0,
    exclusionReasons,
    fitReasons,
    blockers,
    remainingRequirements,
    formulaCalculation,
  };
}

export function filterAndSortGrants(
  grants: GrantRecord[],
  filters: GrantFilterState,
  referenceDate = new Date(),
): GrantEvaluation[] {
  const evaluated = grants
    .map((grant) => evaluateGrant(grant, filters))
    .filter((item) => item.matches);

  evaluated.sort((a, b) => {
    if (filters.sortBy === 'deadline') {
      const da = daysUntilIsoDate(a.grant.closesAt, referenceDate);
      const db = daysUntilIsoDate(b.grant.closesAt, referenceDate);
      const va = da !== null && da >= 0 ? da : 99999;
      const vb = db !== null && db >= 0 ? db : 99999;
      if (va !== vb) return va - vb;
      return a.grant.title.localeCompare(b.grant.title, 'sv');
    }
    if (filters.sortBy === 'max_amount') {
      const va = a.formulaCalculation?.calculatedSek ?? a.grant.amountMaxSek ?? a.grant.amountMinSek ?? 0;
      const vb = b.formulaCalculation?.calculatedSek ?? b.grant.amountMaxSek ?? b.grant.amountMinSek ?? 0;
      if (vb !== va) return vb - va;
      return a.grant.title.localeCompare(b.grant.title, 'sv');
    }
    if (filters.sortBy === 'min_amount') {
      const va = a.grant.amountMinSek ?? 0;
      const vb = b.grant.amountMinSek ?? 0;
      if (va !== vb) return va - vb;
      return (a.grant.amountMaxSek ?? 0) - (b.grant.amountMaxSek ?? 0);
    }
    return a.grant.issuer.localeCompare(b.grant.issuer, 'sv');
  });

  return evaluated;
}

export interface OpportunitySummaryMetrics {
  matchCount: number;
  closingWithin30Days: number;
  nearestDeadlineDate: string | null;
  nearestDeadlineDays: number | null;
}

export function computeGrantSummary(
  evaluations: GrantEvaluation[],
  referenceDate = new Date(),
): OpportunitySummaryMetrics {
  let closingWithin30Days = 0;
  let nearestDeadlineDate: string | null = null;
  let nearestDeadlineDays: number | null = null;

  for (const item of evaluations) {
    const days = daysUntilIsoDate(item.grant.closesAt, referenceDate);
    if (days !== null && days >= 0) {
      if (days <= 30) closingWithin30Days += 1;
      if (nearestDeadlineDays === null || days < nearestDeadlineDays) {
        nearestDeadlineDays = days;
        nearestDeadlineDate = item.grant.closesAt;
      }
    }
  }

  return {
    matchCount: evaluations.length,
    closingWithin30Days,
    nearestDeadlineDate,
    nearestDeadlineDays,
  };
}

export function getProcurementComparableValue(proc: ProcurementRecord): number {
  return proc.lotValueSek ?? proc.estimatedValueSek ?? proc.frameworkCeilingSek ?? 0;
}

export function filterAndSortProcurements(
  procurements: ProcurementRecord[],
  filters: ProcurementFilterState,
  referenceDate = new Date(),
): ProcurementRecord[] {
  const query = filters.query.trim().toLowerCase();
  const minVal = parseSekInput(filters.minValueSek);
  const maxVal = parseSekInput(filters.maxValueSek);

  const filtered = procurements.filter((proc) => {
    if (filters.contractKind !== 'all' && proc.contractKind !== filters.contractKind) {
      return false;
    }

    if (filters.cpvGroup !== 'all' && !proc.cpvCode.startsWith(filters.cpvGroup)) {
      return false;
    }

    if (filters.location.trim()) {
      const geo = geographyMatchesLocation(proc.deliveryLocation, filters.location);
      if (!geo.matches) return false;
    }

    const comparableVal = getProcurementComparableValue(proc);
    if (minVal !== null && comparableVal < minVal) {
      return false;
    }
    if (maxVal !== null && comparableVal > maxVal) {
      return false;
    }

    if (query) {
      const hay = [
        proc.title,
        proc.issuer,
        proc.summary,
        proc.cpvCode,
        proc.cpvLabel,
        proc.deliveryLocation.label,
        proc.lotLabel ?? '',
        PROCUREMENT_CONTRACT_KIND_LABELS[proc.contractKind],
        PROCUREMENT_VALUE_KIND_LABELS[proc.valueKind],
        ...proc.mandatoryQualifications,
        ...proc.awardCriteria.map((c) => c.label),
      ]
        .join(' ')
        .toLowerCase();
      const tokens = query.split(/\s+/).filter(Boolean);
      if (!tokens.every((t) => hay.includes(t))) {
        return false;
      }
    }

    return true;
  });

  filtered.sort((a, b) => {
    if (filters.sortBy === 'submission_deadline') {
      const da = daysUntilIsoDate(a.submissionDeadlineAt, referenceDate);
      const db = daysUntilIsoDate(b.submissionDeadlineAt, referenceDate);
      const va = da !== null && da >= 0 ? da : 99999;
      const vb = db !== null && db >= 0 ? db : 99999;
      if (va !== vb) return va - vb;
      return a.title.localeCompare(b.title, 'sv');
    }
    if (filters.sortBy === 'questions_deadline') {
      const da = daysUntilIsoDate(a.questionsDeadlineAt, referenceDate);
      const db = daysUntilIsoDate(b.questionsDeadlineAt, referenceDate);
      const va = da !== null && da >= 0 ? da : 99999;
      const vb = db !== null && db >= 0 ? db : 99999;
      if (va !== vb) return va - vb;
      return a.title.localeCompare(b.title, 'sv');
    }
    if (filters.sortBy === 'value_desc') {
      const diff = getProcurementComparableValue(b) - getProcurementComparableValue(a);
      if (diff !== 0) return diff;
      return a.title.localeCompare(b.title, 'sv');
    }
    return a.issuer.localeCompare(b.issuer, 'sv');
  });

  return filtered;
}

export function computeProcurementSummary(
  procurements: ProcurementRecord[],
  referenceDate = new Date(),
): OpportunitySummaryMetrics {
  let closingWithin30Days = 0;
  let nearestDeadlineDate: string | null = null;
  let nearestDeadlineDays: number | null = null;

  for (const proc of procurements) {
    const subDays = daysUntilIsoDate(proc.submissionDeadlineAt, referenceDate);
    if (subDays !== null && subDays >= 0) {
      if (subDays <= 30) closingWithin30Days += 1;
      if (nearestDeadlineDays === null || subDays < nearestDeadlineDays) {
        nearestDeadlineDays = subDays;
        nearestDeadlineDate = proc.submissionDeadlineAt;
      }
    }
  }

  return {
    matchCount: procurements.length,
    closingWithin30Days,
    nearestDeadlineDate,
    nearestDeadlineDays,
  };
}

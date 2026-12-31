export type CatalogTrack = 'molnkrediter' | 'utlysningar' | 'upphandlingar';

export type OpportunityType = 'grant' | 'procurement';

export type GeographyScope = 'nationwide' | 'region' | 'municipality';

export type FieldVerificationStatus = 'demo_recorded' | 'not_checked' | 'missing_in_source';

export type SourceFeedHealth = 'ok' | 'checking' | 'unreachable';

export interface OpportunityGeography {
  scope: GeographyScope;
  label: string;
  regions: string[];
  municipalities: string[];
}

export interface OpportunitySourceProvenance {
  sourceName: string;
  sourceFamily:
    | 'gdp_vinnova'
    | 'myndighet_webb'
    | 'kommun_lokal'
    | 'eu_sedia'
    | 'ted_upphandling'
    | 'svensk_annons';
  url: string;
  isDemo: true;
  version: string;
  fetchedAt: string;
  amountSource: string;
  amountStatus: FieldVerificationStatus;
  dateSource: string;
  dateStatus: FieldVerificationStatus;
  termsSource: string;
  termsStatus: FieldVerificationStatus;
  attachmentsRead: string[];
  changelog: string[];
}

export interface OpportunityBase {
  id: string;
  type: OpportunityType;
  title: string;
  issuer: string;
  summary: string;
  geography: OpportunityGeography;
  source: OpportunitySourceProvenance;
  version: string;
  publishedAt: string;
  updatedAt: string;
}

export type ApplicantType =
  | 'forening'
  | 'idrott'
  | 'ab'
  | 'konsortium'
  | 'skola_kommun'
  | 'stiftelse';

export const APPLICANT_TYPE_LABELS: Record<ApplicantType, string> = {
  forening: 'Ideell förening',
  idrott: 'Idrottsförening',
  ab: 'Aktiebolag / SMF',
  konsortium: 'Konsortium / samarbete',
  skola_kommun: 'Skola / kommun',
  stiftelse: 'Stiftelse / kulturaktör',
};

export type GrantPurpose =
  | 'barn_unga_lov'
  | 'ai_digitalisering'
  | 'klimat_vatten'
  | 'industri_5g'
  | 'idrott_forening'
  | 'skola_bildning'
  | 'jordbruk_landsbygd'
  | 'kultur_samhalle';

export const GRANT_PURPOSE_LABELS: Record<GrantPurpose, string> = {
  barn_unga_lov: 'Barn, unga & lov',
  ai_digitalisering: 'AI & digitalisering',
  klimat_vatten: 'Klimat, miljö & vatten',
  industri_5g: 'Industri & 5G',
  idrott_forening: 'Idrott & föreningsliv',
  skola_bildning: 'Skola & bildning',
  jordbruk_landsbygd: 'Jordbruk & landsbygd',
  kultur_samhalle: 'Kultur & civilsamhälle',
};

export interface GrantRequirementItem {
  id: string;
  label: string;
  /** Semantic fact key so we never re-ask if already answered in project text */
  answeredByFact?:
    | 'consortium'
    | 'duration'
    | 'budget'
    | 'open_free_event'
    | 'holiday_period'
    | 'lok_support'
    | 'activity_count'
    | 'swedish_ab'
    | 'municipality_orebro';
}

export interface GrantFormulaSpec {
  baseSek: number;
  perActivitySek: number;
  activityUnitLabel: string;
  partialSupportNote: string;
}

export interface GrantRecord extends OpportunityBase {
  type: 'grant';
  roundId: string;
  roundLabel: string;
  /** Clearly separates applicant amount from total call pool */
  amountDisplay: string;
  amountMinSek: number | null;
  amountMaxSek: number | null;
  amountUnit: 'per_projekt' | 'per_sokande' | 'per_elev' | 'formel';
  /** If false, must NEVER be counted as a valid match */
  hasAmountBasis: boolean;
  supportRateMaxPct: number | null;
  supportRateDisplay: string;
  totalCallPoolDisplay: string | null;
  opensAt: string | null;
  closesAt: string | null;
  applicantTypes: ApplicantType[];
  targetAudienceLabel: string;
  purposes: GrantPurpose[];
  keywords: string[];
  minDurationMonths: number | null;
  maxDurationMonths: number | null;
  requiresConsortium: boolean;
  requiresOpenPublicEvent: boolean;
  requiresHolidayPeriod: boolean;
  requiresLokSupport: boolean;
  formula: GrantFormulaSpec | null;
  requirements: GrantRequirementItem[];
  documentsNeeded: string[];
  conditionsSummary: string;
  pitfallWarning: string | null;
}

export type GrantSortBy = 'deadline' | 'max_amount' | 'min_amount' | 'issuer';

export interface GrantFilterState {
  query: string;
  applicantType: ApplicantType | 'all';
  location: string;
  purpose: GrantPurpose | 'all';
  requestedAmountSek: string;
  totalBudgetSek: string;
  activityCount: string;
  sortBy: GrantSortBy;
  activeExampleId: string | null;
}

export interface GrantFormulaCalculation {
  activityCount: number;
  calculatedSek: number;
  expression: string;
  partialNote: string;
}

export interface GrantEvaluation {
  grant: GrantRecord;
  matches: boolean;
  exclusionReasons: string[];
  fitReasons: string[];
  blockers: string[];
  remainingRequirements: GrantRequirementItem[];
  formulaCalculation: GrantFormulaCalculation | null;
}

export interface GrantExamplePreset {
  id: string;
  shortTitle: string;
  subtitle: string;
  filters: Omit<GrantFilterState, 'sortBy' | 'activeExampleId'>;
}

export type ProcurementContractKind = 'enskilt_kontrakt' | 'delkontrakt' | 'ramavtal';

export const PROCUREMENT_CONTRACT_KIND_LABELS: Record<ProcurementContractKind, string> = {
  enskilt_kontrakt: 'Enskilt kontrakt',
  delkontrakt: 'Delkontrakt',
  ramavtal: 'Ramavtal',
};

export type ProcurementValueKind =
  | 'uppskattat_kontraktsvarde'
  | 'ramavtal_takvarde'
  | 'delkontrakt_varde';

export const PROCUREMENT_VALUE_KIND_LABELS: Record<ProcurementValueKind, string> = {
  uppskattat_kontraktsvarde: 'Uppskattat kontraktsvärde',
  ramavtal_takvarde: 'Ramavtalets takvärde',
  delkontrakt_varde: 'Delkontraktets värde',
};

export interface ProcurementAwardCriterion {
  label: string;
  weightDisplay: string;
  description: string;
}

export interface ProcurementRecord extends OpportunityBase {
  type: 'procurement';
  lotId: string;
  lotLabel: string | null;
  contractKind: ProcurementContractKind;
  procedureType: string;
  cpvCode: string;
  cpvLabel: string;
  additionalCpvCodes: string[];
  deliveryLocation: OpportunityGeography;
  valueDisplay: string;
  valueKind: ProcurementValueKind;
  estimatedValueSek: number | null;
  frameworkCeilingSek: number | null;
  lotValueSek: number | null;
  questionsDeadlineAt: string | null;
  submissionDeadlineAt: string | null;
  mandatoryQualifications: string[];
  awardCriteria: ProcurementAwardCriterion[];
  documentsNeeded: string[];
  conditionsSummary: string;
  pitfallWarning: string | null;
}

export type ProcurementSortBy = 'submission_deadline' | 'questions_deadline' | 'value_desc' | 'issuer';

export interface ProcurementFilterState {
  query: string;
  location: string;
  cpvGroup: string;
  contractKind: ProcurementContractKind | 'all';
  minValueSek: string;
  maxValueSek: string;
  sortBy: ProcurementSortBy;
}

export interface DemoBookmarkRecord {
  id: string;
  type: OpportunityType;
  createdAt: string;
  notes: string | null;
}

export interface DemoSourceFeedStatus {
  id: string;
  label: string;
  track: 'utlysningar' | 'upphandlingar';
  defaultStatus: SourceFeedHealth;
  detail: string;
}

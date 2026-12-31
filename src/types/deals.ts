export type CloudProvider =
  | 'aws'
  | 'azure'
  | 'gcp'
  | 'digitalocean'
  | 'cloudflare'
  | 'ovhcloud'
  | 'oracle'
  | 'other';

export type UiMode = 'normal' | 'nerd';

export type DealCategory =
  | 'cloud_infra'
  | 'llm_api'
  | 'ai_agent_platform'
  | 'devops_ci'
  | 'database'
  | 'observability'
  | 'gpu_compute'
  | 'dev_tools'
  | 'public_grant';

export type DealType =
  | 'always_free'
  | 'welcome_credit'
  | 'monthly_free_credit'
  | 'startup_grant'
  | 'promo_code'
  | 'hackathon_credit'
  | 'eu_public_grant';

export type DealStatus =
  | 'ACTIVE'
  | 'EXPIRING_SOON'
  | 'EXPIRED'
  | 'NEEDS_REVIEW';

export type EntityType = 'swedish_ab' | 'solo_dev' | 'student';
export type FundingStage = 'bootstrapped' | 'pre_seed' | 'vc_backed';

export interface UserProfile {
  entityType: EntityType;
  fundingStage: FundingStage;
  euSwedenOnly: boolean;
  hasCorporateCard: boolean;
  excludeDataTraining: boolean;
  onlyNoCreditCard: boolean;
}

export interface DealRecord {
  id: number;
  slug: string;
  vendorName: string;
  vendorDomain: string;
  cloudProvider: CloudProvider;
  title: string;
  category: DealCategory;
  dealType: DealType;
  status: DealStatus;
  canonicalUrl: string;
  redemptionUrl: string;
  isAffiliateOrCreatorLink: boolean;
  promoCode: string | null;
  valueUsdMin: number | null;
  valueUsdMax: number | null;
  valueDisplay: string;
  validityMonths: number | null;
  bootstrappedOk: boolean;
  requiresVc: boolean;
  requiresRegisteredCompany: boolean;
  requiresCreditCard: boolean;
  studentOnly: boolean;
  euSwedenEligible: boolean;
  dataTrainingOptInRequired: boolean;
  conditionsSummary: string;
  pitfallWarning: string | null;
  evidenceQuote: string;
  sourceLabel: string;
  confidenceScore: number;
  sightingCount: number;
  offerDeadlineAt: string | null;
  lastVerifiedAt: string;
}

export interface UserBookmarkRecord {
  dealId: number;
  personalExpiryDate: string | null;
  notes: string | null;
  createdAt: string;
}

export interface UserClaimRecord {
  id: number;
  dealId: number;
  dealTitle?: string;
  vendorName?: string;
  vendorDomain?: string;
  redemptionUrl?: string;
  accountAlias: string;
  activatedAt: string;
  expiresAt: string;
  creditAmountUsd: number | null;
  autoBillsAfterExpiry: boolean;
  notes: string | null;
  createdAt?: string;
}

export interface SemanticMatchResult {
  deal: DealRecord;
  score: number;
  percentage: number;
}

export interface GroundedSource {
  url: string;
  title?: string;
}

export interface LiveVerificationResult {
  summary: string;
  sources: GroundedSource[];
  verifiedAt: string;
  query: string;
}

export interface ResearchStepLog {
  type: string;
  text?: string;
  queries?: string[];
}

export interface ResearchStatusResponse {
  interactionId: string;
  status: 'in_progress' | 'completed' | 'failed' | 'requires_action' | string;
  thoughts: string[];
  searches: string[];
  reportMarkdown: string;
  citations: GroundedSource[];
  error?: string;
}

export interface SavedResearchReport {
  id: number;
  query: string;
  interactionId: string;
  status: string;
  reportMarkdown: string;
  citations: GroundedSource[];
  createdAt: string;
}

export type ChatModelId =
  | 'gemini-helium'
  | 'gemini-3.5-flash-lite'
  | 'gemini-4-neon'
  | 'gemini-4-carbon';

export interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: ChatModelId;
  sources?: GroundedSource[];
  createdAt: string;
}

export type ExaSearchPreset = 'all' | 'community' | 'newsletters' | 'official_perks';

export interface ExaSearchResult {
  title: string;
  url: string;
  domain: string;
  publishedDate: string | null;
  author: string | null;
  snippet: string;
  highlights: string[];
}

export interface EmailAlertSettings {
  enabled: boolean;
  recipientEmail: string;
  thresholdDays: number[];
  includeActiveCredits: boolean;
  includeFavoriteDeadlines: boolean;
  includeCatalogDeadlines: boolean;
  lastSentAt: string | null;
}

export interface EmailAlertDelivery {
  id: number;
  recipientEmail: string;
  subject: string;
  itemCount: number;
  gmailMessageId: string | null;
  sentAt: string;
}

export const CLOUD_PROVIDER_LABELS: Record<CloudProvider, string> = {
  aws: 'AWS',
  azure: 'Azure',
  gcp: 'Google Cloud',
  digitalocean: 'DigitalOcean',
  cloudflare: 'Cloudflare',
  ovhcloud: 'OVHcloud',
  oracle: 'Oracle Cloud',
  other: 'Övriga & AI',
};

export const CLOUD_PROVIDER_ORDER: CloudProvider[] = [
  'aws',
  'azure',
  'gcp',
  'digitalocean',
  'cloudflare',
  'ovhcloud',
  'oracle',
  'other',
];

export const CATEGORY_LABELS: Record<DealCategory, string> = {
  cloud_infra: 'Molninfrastruktur',
  llm_api: 'LLM & Inferens-API',
  ai_agent_platform: 'AI-agenter & Sök',
  devops_ci: 'DevOps & CI/CD',
  database: 'Databaser & Edge',
  observability: 'Observerbarhet',
  gpu_compute: 'GPU & Träning',
  dev_tools: 'Utvecklarverktyg',
  public_grant: 'Svenska & EU-stöd',
};

export const DEAL_TYPE_LABELS: Record<DealType, string> = {
  always_free: 'Evigt gratislager',
  monthly_free_credit: 'Månatlig kredit',
  welcome_credit: 'Välkomstbonus',
  promo_code: 'Kreatörskod',
  hackathon_credit: 'Hackathon / Lansering',
  startup_grant: 'Startup-program',
  eu_public_grant: 'Offentligt stöd',
};

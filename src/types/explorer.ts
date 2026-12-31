export type MeasurementMode = 'unspecified' | 'daily' | 'quarter_hour';

export const MEASUREMENT_MODE_LABELS: Record<MeasurementMode, string> = {
  unspecified: 'Ej vald mätfrekvens',
  daily: 'Vi har bara dygnsvärden',
  quarter_hour: 'Vi har mätvärden var 15:e minut',
};

export type BranchTriggerKind =
  | 'rot'
  | 'startspar'
  | 'fynd'
  | 'motargument'
  | 'alternativ'
  | 'koppling'
  | 'syntes'
  | 'egen_fraga';

export const BRANCH_TRIGGER_LABELS: Record<BranchTriggerKind, string> = {
  rot: 'Projektfråga',
  startspar: 'Startspår',
  fynd: 'Nytt fynd',
  motargument: 'Motargument',
  alternativ: 'Alternativ',
  koppling: 'Koppling',
  syntes: 'Pilotförslag',
  egen_fraga: 'Egen fråga',
};

export interface DemoEvidenceItem {
  id: string;
  statement: string;
  sourceLabel: string;
  isDemo: true;
}

export interface SuggestedFollowUp {
  id: string;
  question: string;
  whyItMatters: string;
  triggerKind: BranchTriggerKind;
  targetTemplateId?: string;
}

export interface ExplorerNode {
  id: string;
  /** Short readable node label shown inside the Mermaid box */
  shortLabel: string;
  /** The real research question driving this branch */
  question: string;
  triggerKind: BranchTriggerKind;
  /** Explains briefly why this branch emerged from parent findings */
  whyEmerged: string;
  /** Crisp short answer shown first in the inspector */
  shortAnswer: string;
  /** Concrete project implication shown directly under the short answer */
  projectImplication: string;
  /** Epistemic separation: Demo facts vs Conclusions vs Ideas */
  sourceFacts: DemoEvidenceItem[];
  conclusions: string[];
  ideas: string[];
  conflictingInfo: string[];
  openQuestions: string[];
  suggestedFollowUps: SuggestedFollowUp[];
  /** Present if recurring findings from multiple branches were merged here */
  mergedFromNodeIds?: string[];
  /** Optional measurement mode tag if this branch specifically belongs to daily or 15-min */
  measurementAffinity?: 'daily' | 'quarter_hour';
  /** Revision number when created or last updated */
  createdAtRevision: number;
  updatedAtRevision: number;
  /** True if switching measurement mode invalidates or changes an earlier conclusion */
  needsReconsideration?: boolean;
  reconsiderationNote?: string | null;
  /** Priority for automatic map growth (higher = more uncertain & impactful) */
  autoPriority: number;
  isUserCreated?: boolean;
}

export interface ExplorerEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  kind: 'primary' | 'cross_link' | 'merge';
}

export interface SavedProjectNote {
  id: string;
  nodeId: string;
  nodeQuestion: string;
  text: string;
  category: 'kallfakta' | 'slutsats' | 'ide';
  savedAt: string;
}

export interface ExplorerPreset {
  id: string;
  label: string;
  subtitle: string;
  projectText: string;
  recommendedMeasurementMode?: MeasurementMode;
}

export interface ExplorerState {
  projectText: string;
  scenarioId: 'water_leaks' | 'generic';
  measurementMode: MeasurementMode;
  nodes: ExplorerNode[];
  edges: ExplorerEdge[];
  collapsedIds: string[];
  selectedNodeId: string | null;
  savedNotes: SavedProjectNote[];
  revision: number;
  newlyAddedIds: string[];
  reconsiderIds: string[];
  lastChangeSummary: string;
  autoCompleted: boolean;
}

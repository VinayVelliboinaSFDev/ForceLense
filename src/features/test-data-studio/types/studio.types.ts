import { FilteredLookupInfo, PicklistValueDescribe, RecordTypeInfoDescribe } from '../../../salesforce/types';

export type StudioStage =
  | 'IDLE'
  | 'SCANNING'
  | 'BLUEPRINT_READY'
  | 'CREATING'
  | 'CREATED';

export type StudioTabId = 'builder' | 'flow';

export type ParentHandlingMode = 'AUTO_CREATE' | 'REUSE_EXISTING';

export type RuleBadgeType = 'REQ' | 'VR' | 'FLOW' | 'APEX' | 'LOOKUP';

export type ScanLayerStatus = 'pending' | 'running' | 'completed' | 'skipped' | 'warning';

export interface ScanLayerProgress {
  layer: 1 | 2 | 3 | 4 | 5;
  label: string;
  status: ScanLayerStatus;
  detail?: string;
}

export interface OrgEnvironmentContext {
  orgId: string;
  isSandbox: boolean;
  organizationType?: string;
  createable: boolean;
  activeBypasses: string[];
  customSettingBypasses: string[];
}

export interface StudioFieldConstraint {
  apiName: string;
  label: string;
  type: string;
  required: boolean;
  createable: boolean;
  updateable: boolean;
  nillable: boolean;
  defaultedOnCreate: boolean;
  length?: number;
  precision?: number;
  scale?: number;
  unique?: boolean;
  picklistValues?: PicklistValueDescribe[];
  dependentPicklist?: boolean;
  controllerName?: string | null;
  referenceTo?: string[];
  relationshipOrder?: number | null;
  filteredLookupInfo?: FilteredLookupInfo | null;
  isPolymorphic?: boolean;
  validForMap?: Record<string, string[]>;
}

export interface ValidationRuleConstraint {
  id: string;
  name: string;
  formula: string;
  errorDisplayField?: string;
  errorMessage: string;
  referencedFields: string[];
  usesIsNew: boolean;
  bypassPermissions: string[];
  sourceObject?: string;
}

export interface FlowConstraint {
  id: string;
  label: string;
  processType: string;
  triggerType?: string;
  entryFilters: Array<{
    field: string;
    operator: string;
    value: string;
  }>;
  customErrors: Array<{
    errorMessage: string;
    field?: string;
  }>;
  referencedFields: string[];
}

export interface ApexGuardConstraint {
  source: string;
  triggerName?: string;
  condition: string;
  errorMessage: string;
  referencedFields: string[];
  requiredCustomSettings: string[];
  requiredCustomMetadata: string[];
  junctionRequirements: JunctionRequirement[];
}

export interface JunctionRequirement {
  junctionObject: string;
  parentField: string;
  targetField?: string;
  filterCondition?: string;
  source: string;
}

export interface RollUpCascadeRule {
  parentObject: string;
  relationshipField: string;
  parentValidationRules: ValidationRuleConstraint[];
  summaryNote: string;
}

export interface ConstraintProfile {
  orgId: string;
  objectApiName: string;
  objectLabel: string;
  recordTypeId: string;
  recordTypeName?: string;
  recordTypes: RecordTypeInfoDescribe[];
  maxMetadataModstamp: string;
  scannedAt: string;
  environment: OrgEnvironmentContext;
  fields: Record<string, StudioFieldConstraint>;
  validationRules: ValidationRuleConstraint[];
  flows: FlowConstraint[];
  apexGuards: ApexGuardConstraint[];
  rollUpCascades: RollUpCascadeRule[];
  stateCountryPicklistsEnabled: boolean;
}

export interface ParentReadinessResult {
  checked: boolean;
  ready: boolean;
  parentId: string;
  parentObject: string;
  missingFields: string[];
  warningMessage?: string;
}

export interface ParentDependencyNode {
  referenceId: string;
  fieldApiName: string;
  objectApiName: string;
  relationshipLabel: string;
  required: boolean;
  isJunction?: boolean;
  mode: ParentHandlingMode;
  existingRecordId?: string;
  existingRecordName?: string;
  fieldValues: Record<string, unknown>;
  filterSummary?: string;
  filterWhereClause?: string;
  readiness?: ParentReadinessResult;
}

export interface RuleExplanation {
  badge: RuleBadgeType;
  ruleName: string;
  text: string;
  formulaOrSnippet?: string;
}

export interface PostInsertTransition {
  fieldApiName: string;
  initialValue: unknown;
  targetValue: unknown;
  reasonRule: string;
}

export interface RecordBlueprint {
  targetObject: string;
  recordTypeId: string;
  recordTypeName?: string;
  parentNodes: ParentDependencyNode[];
  fieldValues: Record<string, unknown>;
  optionalVisibleFields: string[];
  ruleExplanations: Record<string, RuleExplanation>;
  postInsertTransitions: PostInsertTransition[];
  synthesizedBy: 'deterministic' | 'ai';
  aiProviderUsed?: string;
}

export interface SelfHealingAttempt {
  attempt: number;
  status: 'success' | 'healed' | 'failed';
  errorCode?: string;
  errorMessage?: string;
  failingFields?: string[];
  patchApplied?: Record<string, unknown>;
  note: string;
  timestamp: string;
}

export interface CreatedRecordEntry {
  referenceId: string;
  objectApiName: string;
  recordId: string;
  isParent?: boolean;
  name?: string;
}

export interface StudioSession {
  sessionId: string;
  timestamp: string;
  targetObject: string;
  recordsCreated: CreatedRecordEntry[];
  rolledBack?: boolean;
}

export interface ExecutionResult {
  success: boolean;
  dryRun: boolean;
  graphPayloadJson: string;
  session?: StudioSession;
  attempts: SelfHealingAttempt[];
  error?: string;
}

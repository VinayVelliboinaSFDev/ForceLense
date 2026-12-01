export type OrgType = 'production' | 'sandbox' | 'custom';

export interface SalesforceRecordContext {
  recordId: string;
  objectApiName: string;
  url: string;
  recordName?: string;
  recordTypeName?: string;
}

export interface OrgConnection {
  orgId: string;
  instanceUrl: string;
  loginUrl: string;
  orgType: OrgType;
  orgAlias?: string;
  username?: string;
  displayName?: string;
  fullName?: string;
  connectedAt: string;
  clientId: string;
}

export interface OAuthTokens {
  accessToken: string;
  refreshToken?: string;
  instanceUrl: string;
  issuedAt: number;
  tokenType: string;
}

export interface TargetUser {
  id: string;
  name: string;
  username: string;
  email?: string;
  isActive: boolean;
  profileId: string;
  profileName: string;
  userRoleId?: string;
  userRoleName?: string;
  userType?: string;
  userPermissionsMarketingUser?: boolean;
  userPermissionsSupportUser?: boolean;
  userPermissionsKnowledgeUser?: boolean;
}

export type EvidenceCategory = "record" | "object" | "field" | "sharing" | "restriction" | "ui";

export type EvidenceStatus =
  | "confirmed"
  | "supported"
  | "possible"
  | "unavailable"
  | "unknown"
  | "not_applicable";

export interface EvidenceItem {
  id: string;
  category: EvidenceCategory;
  status: EvidenceStatus;
  title: string;
  explanation: string;
  source: string;          // e.g. UserRecordAccess, ObjectPermissions, CaseShare, etc.
  retrievedAt: string;    // ISO timestamp
  targetUserId?: string;
  recordId?: string;
  fieldApiName?: string;
  details?: Record<string, unknown>;
  limitation?: string;
}

export interface RecordAccessFlags {
  read?: boolean;
  edit?: boolean;
  delete?: boolean;
  transfer?: boolean;
  all?: boolean;
  maxAccessLevel?: string;
}

export interface ObjectCRUDPermissions {
  read: boolean | "unknown";
  create: boolean | "unknown";
  edit: boolean | "unknown";
  delete: boolean | "unknown";
  viewAll: boolean | "unknown";
  modifyAll: boolean | "unknown";
}

export interface FieldPermissionResult {
  fieldApiName: string;
  label: string;
  readable: boolean | "unknown";
  editable: boolean | "unknown";
  source?: string;
}

export interface SharingFinding {
  type:
    | "ownership"
    | "share_row"
    | "group"
    | "role"
    | "hierarchy"
    | "owd"
    | "special"
    | "view_all"
    | "modify_all"
    | "implicit_child"
    | "implicit_parent"
    | "controlled_by_parent";
  label: string;
  accessLevel: string;
  rowCause?: string;
  path?: string[];
  source: string;
  status: EvidenceStatus;
  details?: Record<string, unknown>;
  stage?: number;
}

export type ProvenanceSourceType =
  | 'VIEW_ALL'
  | 'MODIFY_ALL'
  | 'OWD'
  | 'OWNER'
  | 'SHARE_ROW'
  | 'SHARE_RULE'
  | 'SHARE_MANUAL'
  | 'SHARE_TEAM'
  | 'SHARE_APEX'
  | 'ROLE_HIERARCHY'
  | 'IMPLICIT_CHILD'
  | 'IMPLICIT_PARENT'
  | 'CONTROLLED_BY_PARENT';

export interface ProvenanceGrant {
  sourceType: ProvenanceSourceType;
  accessLevel: string;
  label: string;
  entityId?: string;
  chain: string[];
  stage: number;
}

export interface ProvenanceBlocker {
  capability: 'Read' | 'Edit' | 'Delete' | 'Transfer';
  reason: string;
  detail: string;
}

export interface AnalysisCoverage {
  completed: string[];
  unavailable: string[];
  skipped: string[];
}

export interface AnalysisResult {
  analysisId: string;
  orgId: string;
  recordId: string;
  objectApiName: string;
  recordName?: string;
  recordTypeName?: string;
  targetUserId: string;
  targetUserName: string;
  targetUserProfileName?: string;
  targetUserRoleName?: string;
  startedAt: string;
  completedAt?: string;
  recordAccess?: RecordAccessFlags;
  objectPermissions: ObjectCRUDPermissions;
  fieldPermissions: FieldPermissionResult[];
  sharingFindings: SharingFinding[];
  evidence: EvidenceItem[];
  coverage: AnalysisCoverage;
  overallStatus: "complete" | "partial" | "failed";
  limitations: string[];
  owd?: string;
  provenanceGrants?: ProvenanceGrant[];
  provenanceBlockers?: ProvenanceBlocker[];
}

export interface AnalysisRequest {
  orgId: string;
  recordId: string;
  objectApiName: string;
  targetUserId: string;
  requestedAt: string;
  includeFields?: string[];
}

export type FeatureTabId = 'explainer' | 'studio';

export type ExtensionMessage =
  | { type: 'RECORD_DETECTED'; payload: SalesforceRecordContext }
  | { type: 'GET_RECORD_CONTEXT' }
  | { type: 'SET_RECORD_CONTEXT'; payload: SalesforceRecordContext }
  | { type: 'OPEN_SIDEPANEL'; windowId?: number; tabId?: number }
  | { type: 'OPEN_FEATURE_TAB'; feature: FeatureTabId; context?: SalesforceRecordContext | null }
  | { type: 'TOGGLE_HUB_DRAWER' }
  | { type: 'AUTH_UPDATED' }
  | { type: 'DISCONNECT_REQUESTED' };

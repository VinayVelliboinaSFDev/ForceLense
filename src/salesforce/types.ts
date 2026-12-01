export interface QueryResult<T> {
  totalSize: number;
  done: boolean;
  nextRecordsUrl?: string;
  records: T[];
}

export interface PicklistValueDescribe {
  active: boolean;
  defaultValue: boolean;
  label: string;
  validFor?: string | null;
  value: string;
}

export interface FilteredLookupInfo {
  controllingFields?: string[];
  dependent?: boolean;
  optionalFilter?: boolean;
}

export interface RecordTypeInfoDescribe {
  active: boolean;
  available: boolean;
  defaultRecordTypeMapping: boolean;
  developerName: string;
  master: boolean;
  name: string;
  recordTypeId: string;
}

export interface FieldDescribe {
  name: string;
  label: string;
  type: string;
  createable: boolean;
  updateable: boolean;
  nillable: boolean;
  permissionable: boolean;
  defaultedOnCreate?: boolean;
  defaultValue?: unknown;
  length?: number;
  precision?: number;
  scale?: number;
  unique?: boolean;
  calculated?: boolean;
  autoNumber?: boolean;
  dependentPicklist?: boolean;
  controllerName?: string | null;
  relationshipName?: string | null;
  picklistValues?: PicklistValueDescribe[];
  filteredLookupInfo?: FilteredLookupInfo | null;
  referenceTo?: string[];
  relationshipOrder?: number | null;
  cascadeDelete?: boolean;
}

export interface SObjectDescribe {
  name: string;
  label: string;
  keyPrefix: string | null;
  custom: boolean;
  queryable: boolean;
  createable: boolean;
  updateable: boolean;
  deletable: boolean;
  fields: FieldDescribe[];
  recordTypeInfos?: RecordTypeInfoDescribe[];
  childRelationships?: Array<{
    childSObject: string;
    field: string;
    relationshipName?: string;
  }>;
}

export interface UserRecordAccessRecord {
  RecordId: string;
  HasReadAccess: boolean;
  HasEditAccess: boolean;
  HasDeleteAccess: boolean;
  HasTransferAccess: boolean;
  HasAllAccess: boolean;
  MaxAccessLevel: 'None' | 'Read' | 'Edit' | 'Delete' | 'Transfer' | 'All';
}

export interface UserRecord {
  Id: string;
  Name: string;
  Username: string;
  Email?: string;
  IsActive: boolean;
  ProfileId: string;
  Profile?: {
    Name: string;
  };
  UserRoleId?: string;
  UserRole?: {
    Name: string;
  };
  UserType?: string;
  UserPermissionsMarketingUser?: boolean;
  UserPermissionsSupportUser?: boolean;
  UserPermissionsKnowledgeUser?: boolean;
}

export interface CompositeSubRequest {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  url: string;
  referenceId: string;
  body?: unknown;
}

export interface CompositeSubResponse<T = unknown> {
  body: T;
  httpHeaders: Record<string, string>;
  httpStatusCode: number;
  referenceId: string;
}

export interface CompositeResponse<T = unknown> {
  compositeResponse: CompositeSubResponse<T>[];
}

export interface PermissionSetAssignmentRecord {
  Id: string;
  AssigneeId: string;
  PermissionSetId: string;
  PermissionSetGroupId?: string;
  PermissionSet: {
    Id: string;
    Name: string;
    Label: string;
    IsOwnedByProfile: boolean;
    ProfileId?: string;
    Profile?: {
      Name: string;
    };
    PermissionsViewAllData?: boolean;
    PermissionsModifyAllData?: boolean;
  };
}

export interface PermissionSetGroupRecord {
  Id: string;
  DeveloperName: string;
  MasterLabel: string;
  Status?: string;
}

export interface MutingPermissionSetRecord {
  Id: string;
  DeveloperName?: string;
  MasterLabel?: string;
  PermissionSetGroupId?: string;
}

export interface ObjectPermissionsRecord {
  Id?: string;
  ParentId: string;
  SObjectType: string;
  PermissionsRead: boolean;
  PermissionsCreate: boolean;
  PermissionsEdit: boolean;
  PermissionsDelete: boolean;
  PermissionsViewAllRecords: boolean;
  PermissionsModifyAllRecords: boolean;
  Parent?: {
    Name: string;
    Label: string;
    IsOwnedByProfile: boolean;
  };
}

export interface FieldPermissionsRecord {
  Id?: string;
  ParentId: string;
  SObjectType: string;
  Field: string;
  PermissionsRead: boolean;
  PermissionsEdit: boolean;
  Parent?: {
    Name: string;
    Label: string;
    IsOwnedByProfile: boolean;
  };
}

export interface ShareRecord {
  Id: string;
  ParentId?: string;
  UserOrGroupId: string;
  AccessLevel?: string;
  RowCause?: string;
  [key: string]: unknown;
}

export interface GroupRecord {
  Id: string;
  Name: string;
  DeveloperName: string;
  Type: string;
  RelatedId?: string;
}

export interface GroupMemberRecord {
  Id: string;
  GroupId: string;
  UserOrGroupId: string;
}

export interface GlobalSObjectSummary {
  name: string;
  label: string;
  keyPrefix: string | null;
  custom: boolean;
  createable: boolean;
  queryable: boolean;
}

export interface UiApiPicklistValueItem {
  attributes: unknown | null;
  label: string;
  validFor: number[];
  value: string;
}

export interface UiApiPicklistFieldValues {
  controllerValues: Record<string, number>;
  defaultValue: UiApiPicklistValueItem | null;
  values: UiApiPicklistValueItem[];
}

export interface UiApiPicklistValuesResponse {
  eTag?: string;
  picklistFieldValues: Record<string, UiApiPicklistFieldValues>;
}

export interface CompositeGraphSubRequest {
  url: string;
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  referenceId: string;
  body?: Record<string, unknown>;
}

export interface CompositeGraphItem {
  graphId: string;
  compositeRequest: CompositeGraphSubRequest[];
}

export interface CompositeGraphRequest {
  graphs: CompositeGraphItem[];
}

export interface CompositeGraphNodeResponse {
  body: Record<string, unknown> | Array<{ errorCode?: string; message?: string; fields?: string[] }>;
  httpHeaders: Record<string, string>;
  httpStatusCode: number;
  referenceId: string;
}

export interface CompositeGraphResultItem {
  graphId: string;
  isSuccessful: boolean;
  graphResponse: {
    compositeResponse: CompositeGraphNodeResponse[];
  };
}

export interface CompositeGraphResponse {
  graphs: CompositeGraphResultItem[];
}

export interface CompositeCollectionDeleteResult {
  id?: string;
  success: boolean;
  errors: Array<{ statusCode?: string; message?: string; fields?: string[] }>;
}

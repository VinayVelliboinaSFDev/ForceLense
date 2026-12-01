import { sfApi } from '../../../salesforce/api-client';
import { PicklistValueDescribe, SObjectDescribe } from '../../../salesforce/types';
import {
  ApexGuardConstraint,
  ConstraintProfile,
  FlowConstraint,
  JunctionRequirement,
  OrgEnvironmentContext,
  RollUpCascadeRule,
  ScanLayerProgress,
  StudioFieldConstraint,
  ValidationRuleConstraint,
} from '../types/studio.types';
import {
  getCachedConstraintProfile,
  saveCachedConstraintProfile,
} from '../store/studio-storage';

export interface InspectOptions {
  orgId: string;
  objectApiName: string;
  recordTypeId?: string;
  userId?: string;
  forceRefresh?: boolean;
  onProgress?: (layers: ScanLayerProgress[]) => void;
}

interface ToolingValidationRuleRow {
  Id: string;
  ValidationName: string;
  ErrorConditionFormula: string;
  ErrorDisplayField?: string;
  ErrorMessage: string;
  Active: boolean;
  LastModifiedDate?: string;
}

interface ToolingFlowRow {
  Id: string;
  MasterLabel: string;
  ProcessType: string;
  TriggerType?: string;
  LastModifiedDate?: string;
  Metadata?: {
    start?: {
      object?: string;
      filters?: Array<{
        field?: string;
        operator?: string;
        value?: { stringValue?: string; numberValue?: number; booleanValue?: boolean } | string;
      }>;
    };
    customErrors?: Array<{
      customErrorMessages?: Array<{
        errorMessage?: string;
        fieldSelection?: string;
      }>;
    }>;
  };
}

interface ToolingTriggerRow {
  Id: string;
  Name: string;
  TableEnumOrId: string;
  Status: string;
  Body?: string;
  LastModifiedDate?: string;
}

interface ToolingDependencyRow {
  MetadataComponentId: string;
  MetadataComponentName: string;
  RefMetadataComponentId: string;
  RefMetadataComponentName: string;
  RefMetadataComponentType: string;
}

interface ToolingApexClassRow {
  Id: string;
  Name: string;
  Body?: string;
  LastModifiedDate?: string;
}

const KNOWN_JUNCTION_OBJECTS = [
  'AccountContactRelation',
  'OpportunityContactRole',
  'PricebookEntry',
  'CaseTeamMember',
  'OpportunityLineItem',
];

/**
 * Decodes Salesforce Base64 `validFor` bitmask into an array of controlling picklist indices.
 */
export function decodeValidForBitmask(validForBase64?: string | null): number[] {
  if (!validForBase64) return [];
  const base64Chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes: number[] = [];

  for (let i = 0; i < validForBase64.length; i += 4) {
    const c1 = base64Chars.indexOf(validForBase64[i]);
    const c2 = base64Chars.indexOf(validForBase64[i + 1]);
    const c3 = validForBase64[i + 2] === '=' ? -1 : base64Chars.indexOf(validForBase64[i + 2]);
    const c4 = validForBase64[i + 3] === '=' ? -1 : base64Chars.indexOf(validForBase64[i + 3]);

    if (c1 < 0 || c2 < 0) break;
    bytes.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) {
      bytes.push(((c2 & 15) << 4) | (c3 >> 2));
    }
    if (c4 >= 0) {
      bytes.push(((c3 & 3) << 6) | c4);
    }
  }

  const indices: number[] = [];
  for (let byteIdx = 0; byteIdx < bytes.length; byteIdx++) {
    const byteVal = bytes[byteIdx];
    for (let bit = 0; bit < 8; bit++) {
      if ((byteVal & (0x80 >> bit)) !== 0) {
        indices.push(byteIdx * 8 + bit);
      }
    }
  }
  return indices;
}

/**
 * Extracts referenced object fields, ISNEW() usage, and $Permission bypasses from a Validation Rule formula.
 */
export function extractFormulaIdentifiers(
  formula: string,
  knownFieldNames: Set<string>
): { referencedFields: string[]; usesIsNew: boolean; bypassPermissions: string[] } {
  const text = formula || '';
  const usesIsNew = /\bISNEW\s*\(\s*\)/i.test(text);

  const bypassPermissions: string[] = [];
  const permRegex = /\$Permission\.([A-Za-z0-9_]+)/g;
  let permMatch: RegExpExecArray | null;
  while ((permMatch = permRegex.exec(text)) !== null) {
    if (!bypassPermissions.includes(permMatch[1])) {
      bypassPermissions.push(permMatch[1]);
    }
  }

  const referencedFields: string[] = [];
  const tokenRegex = /\b([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)?)\b/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(text)) !== null) {
    const token = match[1];
    if (token.includes('.')) {
      if (!token.startsWith('$') && !referencedFields.includes(token)) {
        referencedFields.push(token);
      }
    } else if (knownFieldNames.has(token) && !referencedFields.includes(token)) {
      referencedFields.push(token);
    }
  }

  return { referencedFields, usesIsNew, bypassPermissions };
}

/**
 * Scans an Apex Trigger or Handler body for .addError() guards, Custom Settings,
 * Custom Metadata references, and secondary junction queries.
 */
export function parseApexGuardDetails(
  sourceName: string,
  body: string,
  knownFieldNames: Set<string>,
  triggerName?: string
): ApexGuardConstraint[] {
  if (!body) return [];

  const guards: ApexGuardConstraint[] = [];
  const lines = body.split(/\r?\n/);

  const customSettings = Array.from(
    new Set(
      Array.from(body.matchAll(/([A-Za-z0-9_]+__c)\.get(?:Instance|OrgDefaults|Values)\s*\(/g)).map(
        (m) => m[1]
      )
    )
  );
  const customMetadata = Array.from(
    new Set(Array.from(body.matchAll(/\b([A-Za-z0-9_]+__mdt)\b/g)).map((m) => m[1]))
  );

  const junctionRequirements: JunctionRequirement[] = [];
  for (const jObj of KNOWN_JUNCTION_OBJECTS) {
    const soqlRegex = new RegExp(`FROM\\s+${jObj}\\b([^\\]]*)`, 'gi');
    let jMatch: RegExpExecArray | null;
    while ((jMatch = soqlRegex.exec(body)) !== null) {
      junctionRequirements.push({
        junctionObject: jObj,
        parentField:
          jObj === 'AccountContactRelation'
            ? 'AccountId'
            : jObj === 'OpportunityContactRole' || jObj === 'OpportunityLineItem'
            ? 'OpportunityId'
            : jObj === 'CaseTeamMember'
            ? 'ParentId'
            : 'Pricebook2Id',
        filterCondition: (jMatch[1] || '').trim().slice(0, 140),
        source: sourceName,
      });
    }
  }

  // Extract .addError() lines along with surrounding if-condition context
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!/\.addError\s*\(/i.test(line)) continue;

    const windowStart = Math.max(0, i - 3);
    const windowEnd = Math.min(lines.length - 1, i + 1);
    const snippet = lines.slice(windowStart, windowEnd + 1).join('\n').trim();

    const errMsgMatch = line.match(/\.addError\s*\(\s*['"]([^'"]+)['"]/i);
    const fieldErrMatch = line.match(/\.([A-Za-z0-9_]+)\.addError\s*\(/i);

    const referenced = new Set<string>();
    if (fieldErrMatch && knownFieldNames.has(fieldErrMatch[1])) {
      referenced.add(fieldErrMatch[1]);
    }
    const tokenMatches = snippet.matchAll(/\b([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)?)\b/g);
    for (const tm of tokenMatches) {
      const tok = tm[1];
      if (knownFieldNames.has(tok)) {
        referenced.add(tok);
      } else if (tok.includes('.') && !tok.startsWith('System.') && !tok.startsWith('Date.')) {
        const parts = tok.split('.');
        if (parts.length === 2 && /^[A-Z]/.test(parts[1])) {
          referenced.add(tok);
        }
      }
    }

    guards.push({
      source: sourceName,
      triggerName,
      condition: snippet,
      errorMessage: errMsgMatch?.[1] || 'Apex trigger/handler validation guard triggered.',
      referencedFields: Array.from(referenced),
      requiredCustomSettings: customSettings,
      requiredCustomMetadata: customMetadata,
      junctionRequirements,
    });
  }

  // If no explicit .addError() found but custom settings / junctions exist, capture summary guard
  if (guards.length === 0 && (customSettings.length > 0 || junctionRequirements.length > 0)) {
    guards.push({
      source: sourceName,
      triggerName,
      condition: 'Automated Apex dependency / Custom Setting check detected',
      errorMessage: 'Trigger/Handler inspects Custom Settings or junction objects.',
      referencedFields: [],
      requiredCustomSettings: customSettings,
      requiredCustomMetadata: customMetadata,
      junctionRequirements,
    });
  }

  return guards;
}

function buildDescribeConstraintMap(
  describe: SObjectDescribe,
  uiPicklists?: Record<string, { controllerValues: Record<string, number>; values: Array<{ label: string; value: string; validFor: number[] }> }>
): {
  fields: Record<string, StudioFieldConstraint>;
  knownFieldNames: Set<string>;
  stateCountryPicklistsEnabled: boolean;
} {
  const fields: Record<string, StudioFieldConstraint> = {};
  const knownFieldNames = new Set<string>();
  let stateCountryPicklistsEnabled = false;

  for (const f of describe.fields || []) {
    knownFieldNames.add(f.name);
    if (f.name === 'BillingCountryCode' || f.name === 'CountryCode' || f.name === 'MailingCountryCode') {
      stateCountryPicklistsEnabled = true;
    }

    const isRequired = Boolean(f.createable && !f.nillable && !f.defaultedOnCreate && !f.calculated && !f.autoNumber);
    const uiField = uiPicklists?.[f.name];
    let picklistValues: PicklistValueDescribe[] | undefined = f.picklistValues?.filter((p) => p.active);

    const validForMap: Record<string, string[]> = {};
    if (uiField && Array.isArray(uiField.values)) {
      picklistValues = uiField.values.map((v) => ({
        active: true,
        defaultValue: false,
        label: v.label,
        value: v.value,
      }));

      // Map controller key -> allowed dependent values
      const controllerEntries = Object.entries(uiField.controllerValues || {});
      for (const [ctrlVal, ctrlIdx] of controllerEntries) {
        validForMap[ctrlVal] = uiField.values
          .filter((v) => Array.isArray(v.validFor) && v.validFor.includes(ctrlIdx))
          .map((v) => v.value);
      }
    } else if (f.dependentPicklist && f.controllerName && picklistValues) {
      const controllerField = describe.fields.find((cf) => cf.name === f.controllerName);
      const ctrlOptions = controllerField?.picklistValues?.filter((p) => p.active) || [];
      for (const pv of picklistValues) {
        const indices = decodeValidForBitmask(pv.validFor);
        for (const idx of indices) {
          const ctrlOpt = ctrlOptions[idx];
          if (ctrlOpt) {
            validForMap[ctrlOpt.value] = validForMap[ctrlOpt.value] || [];
            validForMap[ctrlOpt.value].push(pv.value);
          }
        }
      }
    }

    fields[f.name] = {
      apiName: f.name,
      label: f.label,
      type: f.type,
      required: isRequired,
      createable: f.createable,
      updateable: f.updateable,
      nillable: f.nillable,
      defaultedOnCreate: Boolean(f.defaultedOnCreate),
      length: f.length,
      precision: f.precision,
      scale: f.scale,
      unique: f.unique,
      picklistValues,
      dependentPicklist: f.dependentPicklist,
      controllerName: f.controllerName,
      referenceTo: f.referenceTo,
      relationshipOrder: typeof f.relationshipOrder === 'number' ? f.relationshipOrder : undefined,
      filteredLookupInfo: f.filteredLookupInfo,
      isPolymorphic: (f.referenceTo?.length || 0) > 1,
      validForMap: Object.keys(validForMap).length > 0 ? validForMap : undefined,
    };
  }

  return { fields, knownFieldNames, stateCountryPicklistsEnabled };
}

function createInitialLayers(): ScanLayerProgress[] {
  return [
    { layer: 1, label: 'Layer 1: Schema Describe, Picklists & User Bypasses', status: 'pending' },
    { layer: 2, label: 'Layer 2: Parent Dependencies & Reference Models', status: 'pending' },
    { layer: 3, label: 'Layer 3: Validation Rules & Triggered Flows', status: 'pending' },
    { layer: 4, label: 'Layer 4: Apex Triggers & Handler Guards', status: 'pending' },
    { layer: 5, label: 'Layer 5: Parent Roll-Up Cascade Analysis', status: 'pending' },
  ];
}

export async function inspectObjectConstraints(options: InspectOptions): Promise<ConstraintProfile> {
  const { orgId, objectApiName, recordTypeId, userId, forceRefresh, onProgress } = options;
  const layers = createInitialLayers();
  const emit = () => onProgress?.([...layers.map((l) => ({ ...l }))]);

  if (!forceRefresh) {
    const cached = await getCachedConstraintProfile(orgId, objectApiName, recordTypeId);
    if (cached) {
      for (const l of layers) {
        l.status = 'completed';
        l.detail = 'Loaded from local ConstraintProfile cache';
      }
      emit();
      return cached;
    }
  }

  // Layer 1: Schema, Picklists & User Context
  layers[0].status = 'running';
  emit();

  const [describe, orgContextRows] = await Promise.all([
    sfApi.describeSObject(objectApiName),
    sfApi
      .query<{ IsSandbox: boolean; OrganizationType?: string }>(
        'SELECT IsSandbox, OrganizationType FROM Organization LIMIT 1'
      )
      .catch(() => []),
  ]);

  const recordTypes = (describe.recordTypeInfos || []).filter((rt) => rt.active && rt.available);
  const resolvedRt =
    recordTypes.find((rt) => rt.recordTypeId === recordTypeId) ||
    recordTypes.find((rt) => rt.defaultRecordTypeMapping) ||
    recordTypes[0];
  const activeRecordTypeId = resolvedRt?.recordTypeId || recordTypeId || '012000000000000AAA';

  let uiPicklists:
    | Record<string, { controllerValues: Record<string, number>; values: Array<{ label: string; value: string; validFor: number[] }> }>
    | undefined;
  try {
    const uiRes = await sfApi.getPicklistValues(objectApiName, activeRecordTypeId);
    uiPicklists = uiRes?.picklistFieldValues;
  } catch {
    // Fallback to describe picklists
  }

  const activeBypasses: string[] = [];
  if (userId) {
    try {
      const entityAccess = await sfApi.query<{ SetupEntityId: string }>(
        `SELECT Id, SetupEntityId, SetupEntityType FROM SetupEntityAccess WHERE ParentId IN (SELECT PermissionSetId FROM PermissionSetAssignment WHERE AssigneeId = '${userId}') AND SetupEntityType = 'CustomPermission'`
      );
      if (entityAccess.length > 0) {
        const permIds = entityAccess.map((e) => `'${e.SetupEntityId}'`).join(',');
        const customPerms = await sfApi
          .query<{ DeveloperName: string }>(
            `SELECT Id, DeveloperName FROM CustomPermission WHERE Id IN (${permIds})`
          )
          .catch(() => []);
        for (const cp of customPerms) {
          activeBypasses.push(cp.DeveloperName);
        }
      }
    } catch {
      // CustomPermission lookup optional
    }
  }

  const { fields, knownFieldNames, stateCountryPicklistsEnabled } = buildDescribeConstraintMap(
    describe,
    uiPicklists
  );

  const isSandbox = orgContextRows[0]?.IsSandbox ?? true;
  const environment: OrgEnvironmentContext = {
    orgId,
    isSandbox,
    organizationType: orgContextRows[0]?.OrganizationType,
    createable: describe.createable,
    activeBypasses,
    customSettingBypasses: [],
  };

  layers[0].status = 'completed';
  layers[0].detail = `${Object.keys(fields).length} fields evaluated`;

  // Layer 2: Parent Dependencies & Reference Data
  layers[1].status = 'running';
  emit();

  const refCount = Object.values(fields).filter((f) => f.createable && (f.referenceTo?.length || 0) > 0).length;
  layers[1].status = 'completed';
  layers[1].detail = `${refCount} lookup/master-detail relationships mapped`;

  // Layer 3: Declarative Rules (Validation Rules & Record-Triggered Flows)
  layers[2].status = 'running';
  emit();

  const modstamps: string[] = [];

  const [vrRows, flowRows] = await Promise.all([
    sfApi
      .toolingQuery<ToolingValidationRuleRow>(
        `SELECT Id, ValidationName, ErrorConditionFormula, ErrorDisplayField, ErrorMessage, Active, LastModifiedDate FROM ValidationRule WHERE EntityDefinition.QualifiedApiName = '${objectApiName}' AND Active = true`
      )
      .catch(() => []),
    sfApi
      .toolingQuery<ToolingFlowRow>(
        `SELECT Id, MasterLabel, ProcessType, TriggerType, Metadata, LastModifiedDate FROM Flow WHERE ManageableState = 'unmanaged' AND Status = 'Active' AND ProcessType = 'AutoLaunchedFlow'`
      )
      .catch(() => []),
  ]);

  const validationRules: ValidationRuleConstraint[] = vrRows.map((vr) => {
    if (vr.LastModifiedDate) modstamps.push(vr.LastModifiedDate);
    const parsed = extractFormulaIdentifiers(vr.ErrorConditionFormula || '', knownFieldNames);
    return {
      id: vr.Id,
      name: vr.ValidationName,
      formula: vr.ErrorConditionFormula || '',
      errorDisplayField: vr.ErrorDisplayField,
      errorMessage: vr.ErrorMessage || '',
      referencedFields: parsed.referencedFields,
      usesIsNew: parsed.usesIsNew,
      bypassPermissions: parsed.bypassPermissions,
      sourceObject: objectApiName,
    };
  });

  const flows: FlowConstraint[] = flowRows
    .filter((fl) => !fl.Metadata?.start?.object || fl.Metadata.start.object === objectApiName)
    .map((fl) => {
      if (fl.LastModifiedDate) modstamps.push(fl.LastModifiedDate);
      const entryFilters = (fl.Metadata?.start?.filters || []).map((flt) => {
        const valObj = flt.value;
        const val =
          typeof valObj === 'string'
            ? valObj
            : valObj?.stringValue ?? String(valObj?.numberValue ?? valObj?.booleanValue ?? '');
        return {
          field: flt.field || '',
          operator: flt.operator || 'EqualTo',
          value: val,
        };
      });
      const customErrors: FlowConstraint['customErrors'] = [];
      for (const ce of fl.Metadata?.customErrors || []) {
        for (const msg of ce.customErrorMessages || []) {
          if (msg.errorMessage) {
            customErrors.push({
              errorMessage: msg.errorMessage,
              field: msg.fieldSelection,
            });
          }
        }
      }
      const referencedFields = Array.from(
        new Set([
          ...entryFilters.map((ef) => ef.field).filter(Boolean),
          ...customErrors.map((ce) => ce.field || '').filter(Boolean),
        ])
      );
      return {
        id: fl.Id,
        label: fl.MasterLabel,
        processType: fl.ProcessType,
        triggerType: fl.TriggerType,
        entryFilters,
        customErrors,
        referencedFields,
      };
    });

  layers[2].status = 'completed';
  layers[2].detail = `${validationRules.length} VRs, ${flows.length} Flows`;

  // Layer 4: Apex Triggers & Handlers via MetadataComponentDependency
  layers[3].status = 'running';
  emit();

  const apexGuards: ApexGuardConstraint[] = [];
  const triggerRows = await sfApi
    .toolingQuery<ToolingTriggerRow>(
      `SELECT Id, Name, TableEnumOrId, Status, Body, LastModifiedDate FROM ApexTrigger WHERE TableEnumOrId = '${objectApiName}' AND Status = 'Active'`
    )
    .catch(() => []);

  for (const trig of triggerRows) {
    if (trig.LastModifiedDate) modstamps.push(trig.LastModifiedDate);
    if (trig.Body) {
      apexGuards.push(...parseApexGuardDetails(`${trig.Name}.trigger`, trig.Body, knownFieldNames, trig.Name));
    }

    const deps = await sfApi
      .toolingQuery<ToolingDependencyRow>(
        `SELECT MetadataComponentId, MetadataComponentName, RefMetadataComponentId, RefMetadataComponentName, RefMetadataComponentType FROM MetadataComponentDependency WHERE MetadataComponentId = '${trig.Id}' AND RefMetadataComponentType = 'ApexClass'`
      )
      .catch(() => []);

    const handlerIds = deps.map((d) => `'${d.RefMetadataComponentId}'`);
    if (handlerIds.length > 0) {
      const classes = await sfApi
        .toolingQuery<ToolingApexClassRow>(
          `SELECT Id, Name, Body, LastModifiedDate FROM ApexClass WHERE Id IN (${handlerIds.join(',')})`
        )
        .catch(() => []);
      for (const cls of classes) {
        if (cls.LastModifiedDate) modstamps.push(cls.LastModifiedDate);
        if (cls.Body) {
          apexGuards.push(...parseApexGuardDetails(`${cls.Name}.cls`, cls.Body, knownFieldNames, trig.Name));
        }
      }
    }
  }

  layers[3].status = 'completed';
  layers[3].detail = `${triggerRows.length} active triggers, ${apexGuards.length} Apex guards`;

  // Layer 5: Parent Roll-Up Cascade Analysis
  layers[4].status = 'running';
  emit();

  const rollUpCascades: RollUpCascadeRule[] = [];
  const masterDetailParents = Object.values(fields).filter(
    (f) => f.createable && typeof f.relationshipOrder === 'number' && (f.referenceTo?.length || 0) > 0
  );

  for (const mdField of masterDetailParents) {
    const parentObj = mdField.referenceTo?.[0];
    if (!parentObj) continue;
    const parentVRs = await sfApi
      .toolingQuery<ToolingValidationRuleRow>(
        `SELECT Id, ValidationName, ErrorConditionFormula, ErrorDisplayField, ErrorMessage, Active, LastModifiedDate FROM ValidationRule WHERE EntityDefinition.QualifiedApiName = '${parentObj}' AND Active = true`
      )
      .catch(() => []);

    if (parentVRs.length > 0) {
      rollUpCascades.push({
        parentObject: parentObj,
        relationshipField: mdField.apiName,
        parentValidationRules: parentVRs.map((vr) => ({
          id: vr.Id,
          name: vr.ValidationName,
          formula: vr.ErrorConditionFormula || '',
          errorDisplayField: vr.ErrorDisplayField,
          errorMessage: vr.ErrorMessage || '',
          referencedFields: [],
          usesIsNew: /\bISNEW\s*\(/i.test(vr.ErrorConditionFormula || ''),
          bypassPermissions: [],
          sourceObject: parentObj,
        })),
        summaryNote: `Child insert recalculates ${parentObj} roll-up fields and triggers ${parentVRs.length} parent Validation Rule(s).`,
      });
    }
  }

  layers[4].status = 'completed';
  layers[4].detail =
    rollUpCascades.length > 0
      ? `${rollUpCascades.length} parent roll-up cascade(s) inspected`
      : 'No Master-Detail roll-up risks detected';
  emit();

  const maxMetadataModstamp =
    modstamps.sort().reverse()[0] || new Date().toISOString();

  const profile: ConstraintProfile = {
    orgId,
    objectApiName,
    objectLabel: describe.label || objectApiName,
    recordTypeId: activeRecordTypeId,
    recordTypeName: resolvedRt?.name,
    recordTypes,
    maxMetadataModstamp,
    scannedAt: new Date().toISOString(),
    environment,
    fields,
    validationRules,
    flows,
    apexGuards,
    rollUpCascades,
    stateCountryPicklistsEnabled,
  };

  await saveCachedConstraintProfile(profile);
  return profile;
}

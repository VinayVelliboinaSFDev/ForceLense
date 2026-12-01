import { sfApi } from '../../../salesforce/api-client';
import {
  ConstraintProfile,
  ParentDependencyNode,
  ParentHandlingMode,
  StudioFieldConstraint,
} from '../types/studio.types';

export interface ExistingParentCandidate {
  id: string;
  name: string;
  subtitle?: string;
}

/**
 * Produces a deterministic Composite Graph reference ID matching TDS conventions:
 * e.g. tds_ref_Account_0
 */
export function buildCompositeRefId(objectApiName: string, index: number): string {
  const cleanObj = objectApiName.replace(/[^A-Za-z0-9_]/g, '');
  return `tds_ref_${cleanObj}_${index}`;
}

/**
 * Generates a readable Lookup Filter summary and safe SOQL WHERE hint from FilteredLookupInfo.
 */
export function buildLookupFilterHint(field: StudioFieldConstraint): {
  filterSummary?: string;
  filterWhereClause?: string;
} {
  if (!field.filteredLookupInfo) return {};
  const info = field.filteredLookupInfo;
  const parts: string[] = [];
  if (info.controllingFields && info.controllingFields.length > 0) {
    parts.push(`Constrained by ${info.controllingFields.join(', ')}`);
  }
  if (info.dependent) {
    parts.push('Dependent Lookup Filter');
  }
  if (info.optionalFilter === false) {
    parts.push('Required Filter Match');
  }
  return {
    filterSummary: parts.length > 0 ? parts.join(' • ') : 'Filtered Lookup Active',
  };
}

/**
 * Resolves required & rule-referenced parent lookup fields and secondary junction dependencies
 * into an ordered ParentDependencyNode list.
 */
export function buildDependencyGraph(
  profile: ConstraintProfile,
  defaultMode: ParentHandlingMode = 'AUTO_CREATE'
): ParentDependencyNode[] {
  const nodes: ParentDependencyNode[] = [];
  const addedObjectsAndFields = new Set<string>();
  const refCounter = new Map<string, number>();

  const nextRefId = (objName: string): string => {
    const idx = refCounter.get(objName) || 0;
    refCounter.set(objName, idx + 1);
    return buildCompositeRefId(objName, idx);
  };

  // Collect fields referenced by VRs, Flows, or Apex guards
  const ruleReferencedFields = new Set<string>();
  for (const vr of profile.validationRules) {
    vr.referencedFields.forEach((f) => ruleReferencedFields.add(f.split('.')[0]));
  }
  for (const fl of profile.flows) {
    fl.referencedFields.forEach((f) => ruleReferencedFields.add(f.split('.')[0]));
  }
  for (const ag of profile.apexGuards) {
    ag.referencedFields.forEach((f) => ruleReferencedFields.add(f.split('.')[0]));
  }

  for (const field of Object.values(profile.fields)) {
    if (!field.createable) continue;
    if (!field.referenceTo || field.referenceTo.length === 0) continue;
    // Skip system user ownership unless explicitly required by a rule
    if (field.apiName === 'OwnerId' && !ruleReferencedFields.has('OwnerId')) continue;
    if (field.apiName === 'RecordTypeId') continue;

    const isMasterDetail = typeof field.relationshipOrder === 'number';
    const isRuleReferenced = ruleReferencedFields.has(field.apiName);
    const isLookupRequired = field.required || isMasterDetail || isRuleReferenced;
    if (!isLookupRequired) continue;

    // Choose primary target SObject (prefer Account/Contact over User for polymorphic fields)
    const targetObj =
      field.referenceTo.find((t) => t !== 'User' && t !== 'Group') || field.referenceTo[0];
    if (!targetObj || targetObj === 'User') continue;

    // Avoid self-referential lookups unless strictly required on schema
    if (targetObj === profile.objectApiName && !field.required && !isMasterDetail) {
      continue;
    }

    const dedupeKey = `${field.apiName}:${targetObj}`;
    if (addedObjectsAndFields.has(dedupeKey)) continue;
    addedObjectsAndFields.add(dedupeKey);

    const { filterSummary, filterWhereClause } = buildLookupFilterHint(field);
    const referenceId = nextRefId(targetObj);

    nodes.push({
      referenceId,
      fieldApiName: field.apiName,
      objectApiName: targetObj,
      relationshipLabel: field.label,
      required: field.required || isMasterDetail,
      mode: defaultMode,
      fieldValues: buildDefaultParentPayload(targetObj),
      filterSummary,
      filterWhereClause,
    });
  }

  // Phase 2: Append junction dependencies uncovered by Layer 4 Apex inspection
  for (const guard of profile.apexGuards) {
    for (const jReq of guard.junctionRequirements || []) {
      const parentNode = nodes.find((n) => n.objectApiName === 'Account' || n.objectApiName === 'Opportunity');
      const junctionKey = `JUNCTION:${jReq.junctionObject}`;
      if (addedObjectsAndFields.has(junctionKey)) continue;
      addedObjectsAndFields.add(junctionKey);

      if (jReq.junctionObject === 'AccountContactRelation' && parentNode?.objectApiName === 'Account') {
        const contactRef = nextRefId('Contact');
        nodes.push({
          referenceId: contactRef,
          fieldApiName: 'ContactId',
          objectApiName: 'Contact',
          relationshipLabel: `Junction Contact (${jReq.source})`,
          required: true,
          isJunction: true,
          mode: 'AUTO_CREATE',
          fieldValues: {
            LastName: 'TDS_Primary_Contact',
            AccountId: `@{${parentNode.referenceId}.id}`,
          },
          filterSummary: jReq.filterCondition || 'Required by Apex junction check',
        });
      }
    }
  }

  return nodes;
}

export function buildDefaultParentPayload(objectApiName: string): Record<string, unknown> {
  const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
  if (objectApiName === 'Contact') {
    return {
      FirstName: 'TDS',
      LastName: `Test_Contact_${stamp}`,
    };
  }
  if (objectApiName === 'Case') {
    return {
      Subject: `TDS_Test_Case_${stamp}`,
      Origin: 'Web',
      Status: 'New',
    };
  }
  if (objectApiName === 'Lead') {
    return {
      LastName: `TDS_Test_Lead_${stamp}`,
      Company: `TDS_Test_Company_${stamp}`,
      Status: 'Open - Not Contacted',
    };
  }
  return {
    Name: `TDS_Test_${objectApiName}_${stamp}`,
  };
}

/**
 * Filter-aware SOQL query to search existing parent records for `REUSE_EXISTING`.
 */
export async function searchExistingParentRecords(
  objectApiName: string,
  searchTerm: string,
  filterWhereClause?: string
): Promise<ExistingParentCandidate[]> {
  const cleanSearch = searchTerm.trim().replace(/'/g, "\\'");
  const nameField =
    objectApiName === 'Case'
      ? 'CaseNumber, Subject'
      : objectApiName === 'Task' || objectApiName === 'Event'
      ? 'Subject'
      : 'Name';

  const whereParts: string[] = [];
  if (cleanSearch) {
    const isId = /^[a-zA-Z0-9]{15,18}$/.test(cleanSearch);
    if (isId) {
      whereParts.push(`Id = '${cleanSearch}'`);
    } else if (objectApiName === 'Case') {
      whereParts.push(`(CaseNumber LIKE '%${cleanSearch}%' OR Subject LIKE '%${cleanSearch}%')`);
    } else {
      whereParts.push(`Name LIKE '%${cleanSearch}%'`);
    }
  }
  if (filterWhereClause && filterWhereClause.trim()) {
    whereParts.push(`(${filterWhereClause.trim()})`);
  }

  const whereClause = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';
  const soql = `SELECT Id, ${nameField} FROM ${objectApiName} ${whereClause} ORDER BY LastModifiedDate DESC LIMIT 15`;

  const rows = await sfApi.query<Record<string, unknown>>(soql, 15);
  return rows.map((row) => ({
    id: String(row.Id || ''),
    name: String(row.Name || row.Subject || row.CaseNumber || row.Id || ''),
    subtitle: objectApiName,
  }));
}

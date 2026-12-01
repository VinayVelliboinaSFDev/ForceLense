import { sfApi } from '../../../salesforce/api-client';
import {
  ConstraintProfile,
  ParentDependencyNode,
  ParentReadinessResult,
} from '../types/studio.types';

/**
 * Collects parent fields referenced by child Validation Rules, Flows, or Apex guards
 * (e.g. Account.Region__c, Account.ServiceTier__c, FinServ__PrimaryOwner__r.Tier__c).
 */
export function collectRequiredParentFields(
  profile: ConstraintProfile,
  parentObjectName: string,
  fieldApiName: string
): string[] {
  const requiredFields = new Set<string>();
  const relationshipPrefix = fieldApiName.endsWith('Id')
    ? fieldApiName.slice(0, -2)
    : fieldApiName.replace(/__c$/, '__r');

  const prefixes = [parentObjectName, relationshipPrefix].filter(Boolean);

  const inspectText = (text: string) => {
    if (!text) return;
    for (const prefix of prefixes) {
      const regex = new RegExp(`\\b${prefix}\\.([A-Za-z][A-Za-z0-9_]+)\\b`, 'g');
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        const fld = match[1];
        if (fld !== 'Id' && fld !== 'Name') {
          requiredFields.add(fld);
        }
      }
    }
  };

  for (const vr of profile.validationRules) {
    inspectText(vr.formula);
    for (const rf of vr.referencedFields) inspectText(rf);
  }
  for (const fl of profile.flows) {
    for (const ef of fl.entryFilters) inspectText(ef.field);
    for (const rf of fl.referencedFields) inspectText(rf);
  }
  for (const ag of profile.apexGuards) {
    inspectText(ag.condition);
    for (const rf of ag.referencedFields) inspectText(rf);
  }

  return Array.from(requiredFields);
}

/**
 * Verifies an existing selected parent record has non-null values for every parent field
 * required by child-level rules/automation (prevents parent NullPointerException traps).
 */
export async function checkExistingParentReadiness(
  profile: ConstraintProfile,
  node: ParentDependencyNode,
  parentRecordId: string
): Promise<ParentReadinessResult> {
  const requiredFields = collectRequiredParentFields(
    profile,
    node.objectApiName,
    node.fieldApiName
  );

  if (requiredFields.length === 0) {
    return {
      checked: true,
      ready: true,
      parentId: parentRecordId,
      parentObject: node.objectApiName,
      missingFields: [],
    };
  }

  const queryFields = Array.from(new Set(['Id', ...requiredFields]));
  let record: Record<string, unknown> = {};
  try {
    record = await sfApi.getRecord<Record<string, unknown>>(
      node.objectApiName,
      parentRecordId,
      queryFields
    );
  } catch {
    const rows = await sfApi
      .query<Record<string, unknown>>(
        `SELECT ${queryFields.join(', ')} FROM ${node.objectApiName} WHERE Id = '${parentRecordId}' LIMIT 1`
      )
      .catch(() => []);
    record = rows[0] || {};
  }

  const missingFields = requiredFields.filter((fld) => {
    const val = record[fld];
    return val === null || val === undefined || val === '';
  });

  return {
    checked: true,
    ready: missingFields.length === 0,
    parentId: parentRecordId,
    parentObject: node.objectApiName,
    missingFields,
    warningMessage:
      missingFields.length > 0
        ? `Selected ${node.objectApiName} missing required field(s): ${missingFields.join(', ')}`
        : undefined,
  };
}

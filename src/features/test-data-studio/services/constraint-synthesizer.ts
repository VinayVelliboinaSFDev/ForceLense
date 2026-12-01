import { executeAiAnalysis } from '../../../ai/ai-service';
import { getAiSettings } from '../../../ai/ai-store';
import { sfApi } from '../../../salesforce/api-client';
import {
  ConstraintProfile,
  ParentDependencyNode,
  ParentHandlingMode,
  PostInsertTransition,
  RecordBlueprint,
  RuleExplanation,
  StudioFieldConstraint,
} from '../types/studio.types';
import { buildDependencyGraph } from './dependency-graph-builder';

const SYSTEM_STRIP_FIELDS = new Set([
  'Id',
  'IsDeleted',
  'CreatedDate',
  'CreatedById',
  'LastModifiedDate',
  'LastModifiedById',
  'SystemModstamp',
  'LastActivityDate',
  'LastViewedDate',
  'LastReferencedDate',
  'OwnerId',
  'MasterRecordId',
]);

function formatTimeStampSuffix(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${hh}${mm}${ss}`;
}

function getFutureDateIso(daysAhead = 30): string {
  const d = new Date(Date.now() + daysAhead * 86400_000);
  return d.toISOString().slice(0, 10);
}

/**
 * Generates a deterministic compliant value for a single Salesforce field.
 */
export function generateDeterministicFieldValue(
  field: StudioFieldConstraint,
  objectApiName: string,
  allValues: Record<string, unknown> = {},
  seedVariant = 0
): unknown {
  const stamp = formatTimeStampSuffix();
  const suffix = seedVariant > 0 ? `${stamp}_${seedVariant}` : stamp;
  const maxLen = field.length && field.length > 0 ? field.length : 80;

  if (field.apiName === 'Name' || field.apiName === 'Subject') {
    return `TDS_Test_${objectApiName}_${suffix}`.slice(0, maxLen);
  }
  if (field.apiName === 'LastName') {
    return `TDS_Test_User_${suffix}`.slice(0, maxLen);
  }
  if (field.apiName === 'FirstName') {
    return 'TDS';
  }
  if (field.apiName === 'Company') {
    return `TDS_Test_Corp_${suffix}`.slice(0, maxLen);
  }

  switch (field.type) {
    case 'boolean':
      return true;
    case 'int':
      return 10 + seedVariant;
    case 'currency':
    case 'double':
    case 'percent': {
      const base = field.type === 'percent' ? 50 : 15000;
      const scale = field.scale ?? 2;
      return Number((base + seedVariant * 100).toFixed(Math.min(scale, 2)));
    }
    case 'date':
      return getFutureDateIso(30 + seedVariant);
    case 'datetime':
      return new Date(Date.now() + (30 + seedVariant) * 86400_000).toISOString();
    case 'email':
      return `tds.test.${suffix.toLowerCase()}@example.test`;
    case 'phone':
      return `+1-555-010-${String(1000 + (seedVariant % 9000)).slice(0, 4)}`;
    case 'url':
      return `https://example.test/tds/${objectApiName.toLowerCase()}`;
    case 'picklist':
    case 'multipicklist': {
      // Respect dependent picklist validForMap if controller value is set
      if (field.dependentPicklist && field.controllerName && field.validForMap) {
        const ctrlVal = String(allValues[field.controllerName] ?? '');
        const validDeps = field.validForMap[ctrlVal];
        if (validDeps && validDeps.length > 0) {
          return validDeps[seedVariant % validDeps.length];
        }
      }
      const active = (field.picklistValues || []).filter((p) => p.active);
      if (active.length > 0) {
        const defaultOpt = active.find((p) => p.defaultValue);
        if (defaultOpt && seedVariant === 0) return defaultOpt.value;
        return active[seedVariant % active.length].value;
      }
      return undefined;
    }
    case 'textarea':
    case 'string':
    default:
      return `TDS_${field.apiName}_${suffix}`.slice(0, maxLen);
  }
}

/**
 * Strips system fields and anonymizes PII locally in browser memory
 * when seeding a blueprint from an existing Salesforce record ID.
 */
export function anonymizeSeedRecord(
  rawRecord: Record<string, unknown>,
  fields: Record<string, StudioFieldConstraint>
): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  const stamp = formatTimeStampSuffix();

  for (const [key, val] of Object.entries(rawRecord)) {
    if (key === 'attributes' || SYSTEM_STRIP_FIELDS.has(key)) continue;
    if (val === undefined || val === null) continue;

    const meta = fields[key];
    if (meta && !meta.createable) continue;

    const lower = key.toLowerCase();
    const fieldType = meta?.type || '';

    if (fieldType === 'email' || lower.includes('email')) {
      sanitized[key] = `tds.seeded.${stamp}@example.test`;
    } else if (fieldType === 'phone' || /phone|mobile|fax/.test(lower)) {
      sanitized[key] = '+1-555-019-2020';
    } else if (/^(firstname|lastname|middlename|salutation)$/.test(lower)) {
      sanitized[key] = lower === 'firstname' ? 'TDS' : `Anon_${stamp}`;
    } else if (/street|mailingstreet|billingstreet|shippingstreet/.test(lower)) {
      sanitized[key] = '100 TDS Anonymized Way';
    } else if (/postalcode|zip/.test(lower)) {
      sanitized[key] = '00000';
    } else if (key === 'Name' && typeof val === 'string') {
      sanitized[key] = `TDS_Seed_${val.slice(0, 24)}_${stamp}`;
    } else {
      sanitized[key] = val;
    }
  }

  return sanitized;
}

/**
 * Synthesizes a compliant RecordBlueprint deterministically from a ConstraintProfile.
 */
export function synthesizeDeterministicBlueprint(
  profile: ConstraintProfile,
  options: {
    parentMode?: ParentHandlingMode;
    enforceRulesAnyway?: boolean;
    existingParents?: ParentDependencyNode[];
    seededValues?: Record<string, unknown>;
  } = {}
): RecordBlueprint {
  const parentMode = options.parentMode || 'AUTO_CREATE';
  const parentNodes =
    options.existingParents || buildDependencyGraph(profile, parentMode);

  const fieldValues: Record<string, unknown> = {};
  const ruleExplanations: Record<string, RuleExplanation> = {};
  const postInsertTransitions: PostInsertTransition[] = [];
  const optionalVisibleFields: string[] = [];

  if (
    profile.recordTypeId &&
    profile.recordTypeId !== '012000000000000AAA' &&
    profile.fields.RecordTypeId?.createable
  ) {
    fieldValues.RecordTypeId = profile.recordTypeId;
  }

  // 1. Populate required schema fields (controlling picklists first)
  const orderedFields = Object.values(profile.fields).sort((a, b) => {
    if (a.dependentPicklist && !b.dependentPicklist) return 1;
    if (!a.dependentPicklist && b.dependentPicklist) return -1;
    return a.apiName.localeCompare(b.apiName);
  });

  for (const fld of orderedFields) {
    if (!fld.createable || fld.apiName === 'RecordTypeId') continue;
    if (fld.referenceTo && fld.referenceTo.length > 0) continue;

    if (options.seededValues && options.seededValues[fld.apiName] !== undefined) {
      fieldValues[fld.apiName] = options.seededValues[fld.apiName];
      if (!fld.required) optionalVisibleFields.push(fld.apiName);
      if (fld.required) {
        ruleExplanations[fld.apiName] = {
          badge: 'REQ',
          ruleName: 'Schema & Seeded Context',
          text: 'Required field pre-populated and anonymized from reference record.',
        };
      }
      continue;
    }

    if (fld.required || fld.apiName === 'Name' || fld.apiName === 'Subject') {
      const val = generateDeterministicFieldValue(fld, profile.objectApiName, fieldValues);
      if (val !== undefined) {
        fieldValues[fld.apiName] = val;
        ruleExplanations[fld.apiName] = {
          badge: 'REQ',
          ruleName: 'Schema Describe',
          text: fld.required
            ? `Mandatory field (nillable=false, defaultedOnCreate=false) synthesized within ${fld.length || 'type'} bounds.`
            : 'Standard naming convention applied for sandbox traceability.',
        };
      }
    }
  }

  // 2. Wire parent lookup dependency links
  for (const node of parentNodes) {
    if (node.isJunction) continue;
    const fldMeta = profile.fields[node.fieldApiName];
    if (!fldMeta?.createable) continue;

    if (node.mode === 'REUSE_EXISTING' && node.existingRecordId) {
      fieldValues[node.fieldApiName] = node.existingRecordId;
    } else {
      fieldValues[node.fieldApiName] = `@{${node.referenceId}.id}`;
    }

    ruleExplanations[node.fieldApiName] = {
      badge: 'LOOKUP',
      ruleName: `${node.objectApiName} Dependency`,
      text:
        node.mode === 'REUSE_EXISTING' && node.existingRecordId
          ? `Linked to existing ${node.objectApiName} (${node.existingRecordId}).`
          : `Auto-creates parent ${node.objectApiName} (${node.referenceId}) atomically in Composite Graph.`,
    };
  }

  // 3. Evaluate Layer 3 Validation Rules (respecting user bypasses unless Enforce Rules is active)
  const activeBypasses = new Set(profile.environment.activeBypasses || []);
  for (const vr of profile.validationRules) {
    const isBypassed =
      !options.enforceRulesAnyway &&
      vr.bypassPermissions.some((perm) => activeBypasses.has(perm));
    if (isBypassed) continue;

    const formula = vr.formula || '';

    // Handle ISNEW() terminal stage trap (e.g. ISNEW() && ISPICKVAL(StageName, 'Closed Won'))
    if (vr.usesIsNew) {
      const pickMatch = formula.match(/ISPICKVAL\s*\(\s*([A-Za-z0-9_]+)\s*,\s*['"]([^'"]+)['"]\s*\)/i);
      if (pickMatch) {
        const targetField = pickMatch[1];
        const blockedVal = pickMatch[2];
        const fldMeta = profile.fields[targetField];
        const currentVal = fieldValues[targetField];
        const safeOption = fldMeta?.picklistValues?.find(
          (p) => p.active && p.value !== blockedVal
        )?.value;

        if (fldMeta && safeOption && (currentVal === blockedVal || currentVal === undefined)) {
          fieldValues[targetField] = safeOption;
          if (!optionalVisibleFields.includes(targetField) && !fldMeta.required) {
            optionalVisibleFields.push(targetField);
          }
          if (currentVal === blockedVal) {
            postInsertTransitions.push({
              fieldApiName: targetField,
              initialValue: safeOption,
              targetValue: blockedVal,
              reasonRule: vr.name,
            });
          }
          ruleExplanations[targetField] = {
            badge: 'VR',
            ruleName: vr.name,
            text:
              currentVal === blockedVal
                ? `Inserted at '${safeOption}' then transitioned to '${blockedVal}' via two-step update to satisfy ISNEW() rule.`
                : `Set to '${safeOption}' to avoid ${vr.name} ISNEW() guard.`,
            formulaOrSnippet: formula,
          };
        }
      }
    }

    // Handle ISBLANK(Field) or ISNULL(Field) checks
    const blankMatches = formula.matchAll(/(?:ISBLANK|ISNULL)\s*\(\s*([A-Za-z0-9_]+)\s*\)/gi);
    for (const bm of blankMatches) {
      const fName = bm[1];
      const fldMeta = profile.fields[fName];
      if (!fldMeta?.createable) continue;
      if (fieldValues[fName] === undefined || fieldValues[fName] === null || fieldValues[fName] === '') {
        // Avoid setting field if formula also requires a specific stage that isn't selected
        const stageGuard = formula.match(/ISPICKVAL\s*\(\s*([A-Za-z0-9_]+)\s*,\s*['"]([^'"]+)['"]\s*\)/i);
        if (stageGuard && fieldValues[stageGuard[1]] && fieldValues[stageGuard[1]] !== stageGuard[2]) {
          ruleExplanations[stageGuard[1]] = ruleExplanations[stageGuard[1]] || {
            badge: 'VR',
            ruleName: vr.name,
            text: `Kept at '${String(fieldValues[stageGuard[1]])}' to avoid triggering ${vr.name}.`,
            formulaOrSnippet: formula,
          };
          continue;
        }

        const val = generateDeterministicFieldValue(fldMeta, profile.objectApiName, fieldValues);
        if (val !== undefined) {
          fieldValues[fName] = val;
          if (!fldMeta.required && !optionalVisibleFields.includes(fName)) {
            optionalVisibleFields.push(fName);
          }
          ruleExplanations[fName] = {
            badge: 'VR',
            ruleName: vr.name,
            text: `Populated to satisfy Validation Rule: ${vr.errorMessage || vr.name}`,
            formulaOrSnippet: formula,
          };
        }
      }
    }

    // Handle date in past formula: CloseDate < TODAY()
    const datePastMatch = formula.match(/([A-Za-z0-9_]+)\s*<\s*TODAY\s*\(\s*\)/i);
    if (datePastMatch) {
      const dField = datePastMatch[1];
      if (profile.fields[dField]?.createable) {
        fieldValues[dField] = getFutureDateIso(30);
        if (!profile.fields[dField].required && !optionalVisibleFields.includes(dField)) {
          optionalVisibleFields.push(dField);
        }
        ruleExplanations[dField] = {
          badge: 'VR',
          ruleName: vr.name,
          text: 'Set to a future date to satisfy TODAY() validation formula.',
          formulaOrSnippet: formula,
        };
      }
    }
  }

  // 4. Evaluate Layer 3 Record-Triggered Flows
  for (const flow of profile.flows) {
    for (const flt of flow.entryFilters) {
      const fldMeta = profile.fields[flt.field];
      if (!fldMeta?.createable) continue;
      if (flt.operator === 'EqualTo' && flt.value && fieldValues[flt.field] === undefined) {
        fieldValues[flt.field] = flt.value;
        if (!fldMeta.required && !optionalVisibleFields.includes(flt.field)) {
          optionalVisibleFields.push(flt.field);
        }
        ruleExplanations[flt.field] = {
          badge: 'FLOW',
          ruleName: flow.label,
          text: `Set to '${flt.value}' to satisfy Flow entry filter (${flt.field} = ${flt.value}).`,
        };
      }
    }
  }

  // 5. Evaluate Layer 4 Apex Guards
  for (const ag of profile.apexGuards) {
    for (const rf of ag.referencedFields) {
      if (rf.includes('.')) continue;
      const fldMeta = profile.fields[rf];
      if (!fldMeta?.createable) continue;

      if (ag.condition.includes('Date.today()') && fldMeta.type === 'date') {
        fieldValues[rf] = getFutureDateIso(30);
      } else if (fieldValues[rf] === undefined) {
        const val = generateDeterministicFieldValue(fldMeta, profile.objectApiName, fieldValues);
        if (val !== undefined) fieldValues[rf] = val;
      }

      if (!fldMeta.required && !optionalVisibleFields.includes(rf)) {
        optionalVisibleFields.push(rf);
      }
      ruleExplanations[rf] = {
        badge: 'APEX',
        ruleName: ag.source,
        text: `Synthesized to satisfy Apex guard: ${ag.errorMessage}`,
        formulaOrSnippet: ag.condition,
      };
    }
  }

  return {
    targetObject: profile.objectApiName,
    recordTypeId: profile.recordTypeId,
    recordTypeName: profile.recordTypeName,
    parentNodes,
    fieldValues,
    optionalVisibleFields: Array.from(new Set(optionalVisibleFields)),
    ruleExplanations,
    postInsertTransitions,
    synthesizedBy: 'deterministic',
  };
}

/**
 * Fetches an existing record by ID, strips system fields, anonymizes PII locally,
 * and returns a pre-populated RecordBlueprint.
 */
export async function seedBlueprintFromRecordId(
  profile: ConstraintProfile,
  recordId: string,
  parentMode: ParentHandlingMode = 'AUTO_CREATE',
  enforceRulesAnyway = false
): Promise<RecordBlueprint> {
  const createableFields = Object.values(profile.fields)
    .filter((f) => f.createable)
    .map((f) => f.apiName)
    .slice(0, 60);

  if (!createableFields.includes('Id')) {
    createableFields.unshift('Id');
  }

  const rawRecord = await sfApi.getRecord<Record<string, unknown>>(
    profile.objectApiName,
    recordId.trim(),
    createableFields
  );

  const seededValues = anonymizeSeedRecord(rawRecord, profile.fields);
  return synthesizeDeterministicBlueprint(profile, {
    parentMode,
    enforceRulesAnyway,
    seededValues,
  });
}

/**
 * Enhances a deterministic RecordBlueprint using the configured ForceLens AI provider.
 * Sends ONLY structural metadata (ConstraintProfile) — never customer record values.
 */
export async function synthesizeBlueprintWithAi(
  profile: ConstraintProfile,
  options: {
    parentMode?: ParentHandlingMode;
    enforceRulesAnyway?: boolean;
    seededValues?: Record<string, unknown>;
  } = {}
): Promise<RecordBlueprint> {
  const baseline = synthesizeDeterministicBlueprint(profile, options);

  try {
    const aiSettings = await getAiSettings();
    if (aiSettings.preferredProvider === 'web-launchers') {
      return baseline;
    }

    // Build compact metadata-only ConstraintProfile summary
    const compactFields: Record<string, unknown> = {};
    for (const [k, f] of Object.entries(profile.fields)) {
      if (!f.createable) continue;
      if (f.required || baseline.fieldValues[k] !== undefined || f.dependentPicklist) {
        compactFields[k] = {
          type: f.type,
          required: f.required,
          length: f.length,
          values: f.picklistValues?.slice(0, 12).map((p) => p.value),
        };
      }
    }

    const prompt = [
      'You are ForceLens Test Data Studio AI Synthesizer.',
      'Given ONLY the Salesforce metadata ConstraintProfile below (no production data), return a JSON object with:',
      '{ "fieldValues": { ... }, "ruleExplanations": { "<Field>": { "badge": "REQ|VR|FLOW|APEX|LOOKUP", "ruleName": "...", "text": "..." } } }',
      'Preserve any "@{tds_ref_...}" lookup placeholders. Return ONLY valid JSON.',
      '',
      'ConstraintProfile:',
      JSON.stringify(
        {
          objectApiName: profile.objectApiName,
          recordTypeId: profile.recordTypeId,
          fields: compactFields,
          validationRules: profile.validationRules.map((v) => ({
            name: v.name,
            formula: v.formula,
            errorMessage: v.errorMessage,
          })),
          flows: profile.flows.map((fl) => ({
            label: fl.label,
            entryFilters: fl.entryFilters,
          })),
          apexGuards: profile.apexGuards.map((ag) => ({
            source: ag.source,
            condition: ag.condition,
            errorMessage: ag.errorMessage,
          })),
          baselineFieldValues: baseline.fieldValues,
        },
        null,
        2
      ),
    ].join('\n');

    const res = await executeAiAnalysis(prompt, aiSettings);
    if (res.error || !res.text) {
      return baseline;
    }

    const jsonMatch = res.text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return baseline;
    const parsed = JSON.parse(jsonMatch[0]) as {
      fieldValues?: Record<string, unknown>;
      ruleExplanations?: Record<string, RuleExplanation>;
    };

    if (!parsed.fieldValues || typeof parsed.fieldValues !== 'object') {
      return baseline;
    }

    const mergedFieldValues = { ...baseline.fieldValues };
    for (const [k, v] of Object.entries(parsed.fieldValues)) {
      if (profile.fields[k]?.createable && v !== undefined && v !== null) {
        // Keep lookup reference placeholders intact
        if (
          typeof baseline.fieldValues[k] === 'string' &&
          String(baseline.fieldValues[k]).startsWith('@{')
        ) {
          continue;
        }
        mergedFieldValues[k] = v;
      }
    }

    return {
      ...baseline,
      fieldValues: mergedFieldValues,
      ruleExplanations: {
        ...baseline.ruleExplanations,
        ...(parsed.ruleExplanations || {}),
      },
      synthesizedBy: 'ai',
      aiProviderUsed: res.modelUsed || res.provider,
    };
  } catch {
    return baseline;
  }
}

/**
 * Generates corrective blueprint patches for DML failures during the Self-Healing Retry Loop.
 */
export function suggestSelfHealingPatch(
  profile: ConstraintProfile,
  blueprint: RecordBlueprint,
  errorCode: string,
  errorMessage: string,
  failingFields: string[] = []
): { patchedBlueprint: RecordBlueprint; patchApplied: Record<string, unknown>; note: string } | null {
  const nextFieldValues = { ...blueprint.fieldValues };
  const nextParentNodes = blueprint.parentNodes.map((n) => ({ ...n, fieldValues: { ...n.fieldValues } }));
  const nextTransitions = [...blueprint.postInsertTransitions];
  const patchApplied: Record<string, unknown> = {};

  if (errorCode === 'REQUIRED_FIELD_MISSING') {
    const targets = new Set<string>(failingFields);
    const msgMatch = errorMessage.match(/Required fields are missing:\s*\[([^\]]+)\]/i);
    if (msgMatch) {
      msgMatch[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((f) => targets.add(f));
    }

    for (const fName of targets) {
      const meta = profile.fields[fName];
      if (!meta) continue;
      const val = generateDeterministicFieldValue(meta, profile.objectApiName, nextFieldValues, 1);
      if (val !== undefined) {
        nextFieldValues[fName] = val;
        patchApplied[fName] = val;
      }
    }

    if (Object.keys(patchApplied).length > 0) {
      return {
        patchedBlueprint: {
          ...blueprint,
          fieldValues: nextFieldValues,
        },
        patchApplied,
        note: `Synthesized missing required field(s): ${Object.keys(patchApplied).join(', ')}`,
      };
    }
  }

  if (errorCode === 'FIELD_FILTER_VALIDATION_EXCEPTION') {
    const affectedNodes = nextParentNodes.filter(
      (n) =>
        n.mode === 'REUSE_EXISTING' &&
        (failingFields.length === 0 || failingFields.includes(n.fieldApiName))
    );
    if (affectedNodes.length > 0) {
      for (const node of affectedNodes) {
        node.mode = 'AUTO_CREATE';
        node.existingRecordId = undefined;
        nextFieldValues[node.fieldApiName] = `@{${node.referenceId}.id}`;
        patchApplied[node.fieldApiName] = `AUTO_CREATE (${node.referenceId})`;
      }
      return {
        patchedBlueprint: {
          ...blueprint,
          parentNodes: nextParentNodes,
          fieldValues: nextFieldValues,
        },
        patchApplied,
        note: 'Cleared incompatible manual lookup ID and switched parent dependency to AUTO_CREATE.',
      };
    }
  }

  if (errorCode === 'FIELD_CUSTOM_VALIDATION_EXCEPTION') {
    const matchedVr = profile.validationRules.find(
      (vr) =>
        (vr.errorMessage && errorMessage.includes(vr.errorMessage)) ||
        failingFields.some((f) => vr.referencedFields.includes(f) || vr.errorDisplayField === f)
    );

    const candidateFields = new Set<string>([
      ...failingFields,
      ...(matchedVr?.referencedFields.map((r) => r.split('.')[0]) || []),
    ]);

    for (const fName of candidateFields) {
      const meta = profile.fields[fName];
      if (!meta?.createable) continue;

      if (meta.type === 'date') {
        const val = getFutureDateIso(60);
        nextFieldValues[fName] = val;
        patchApplied[fName] = val;
      } else if (meta.type === 'picklist' && meta.picklistValues && meta.picklistValues.length > 1) {
        const current = nextFieldValues[fName];
        const alt = meta.picklistValues.find((p) => p.active && p.value !== current)?.value;
        if (alt) {
          nextFieldValues[fName] = alt;
          patchApplied[fName] = alt;
          if (matchedVr?.usesIsNew && current !== undefined) {
            nextTransitions.push({
              fieldApiName: fName,
              initialValue: alt,
              targetValue: current,
              reasonRule: matchedVr.name,
            });
          }
        }
      } else if (nextFieldValues[fName] === undefined || nextFieldValues[fName] === null || nextFieldValues[fName] === '') {
        const val = generateDeterministicFieldValue(meta, profile.objectApiName, nextFieldValues, 1);
        if (val !== undefined) {
          nextFieldValues[fName] = val;
          patchApplied[fName] = val;
        }
      } else if (meta.type === 'currency' || meta.type === 'double' || meta.type === 'int') {
        const val = 25000;
        nextFieldValues[fName] = val;
        patchApplied[fName] = val;
      }
    }

    if (Object.keys(patchApplied).length > 0) {
      return {
        patchedBlueprint: {
          ...blueprint,
          fieldValues: nextFieldValues,
          postInsertTransitions: nextTransitions,
        },
        patchApplied,
        note: `Adjusted field(s) against Validation Rule (${matchedVr?.name || errorMessage}).`,
      };
    }
  }

  if (errorCode === 'CANNOT_INSERT_UPDATE_ACTIVATE_ENTITY') {
    const referencedFromMsg: string[] = [];
    for (const fName of Object.keys(profile.fields)) {
      if (errorMessage.includes(fName)) referencedFromMsg.push(fName);
    }

    for (const fName of [...failingFields, ...referencedFromMsg]) {
      const meta = profile.fields[fName];
      if (!meta?.createable) continue;
      const val =
        meta.type === 'date'
          ? getFutureDateIso(45)
          : generateDeterministicFieldValue(meta, profile.objectApiName, nextFieldValues, 2);
      if (val !== undefined) {
        nextFieldValues[fName] = val;
        patchApplied[fName] = val;
      }
    }

    if (Object.keys(patchApplied).length > 0) {
      return {
        patchedBlueprint: {
          ...blueprint,
          fieldValues: nextFieldValues,
        },
        patchApplied,
        note: 'Patched field values referenced by Apex Trigger / Handler exception.',
      };
    }
  }

  return null;
}

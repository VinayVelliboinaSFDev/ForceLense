import { describe, it, expect } from 'vitest';
import {
  decodeValidForBitmask,
  extractFormulaIdentifiers,
  parseApexGuardDetails,
} from '../src/features/test-data-studio/services/metadata-inspector';
import {
  buildCompositeRefId,
  buildDependencyGraph,
} from '../src/features/test-data-studio/services/dependency-graph-builder';
import { collectRequiredParentFields } from '../src/features/test-data-studio/services/parent-readiness-checker';
import {
  anonymizeSeedRecord,
  suggestSelfHealingPatch,
  synthesizeDeterministicBlueprint,
} from '../src/features/test-data-studio/services/constraint-synthesizer';
import { buildCompositeGraphPayload } from '../src/features/test-data-studio/services/composite-executor';
import {
  appendStudioSession,
  clearStudioSessions,
  getCachedConstraintProfile,
  getStudioSessions,
  markSessionRolledBack,
  saveCachedConstraintProfile,
} from '../src/features/test-data-studio/store/studio-storage';
import { getMockConstraintProfile } from '../src/features/test-data-studio/mock/studio-mock-data';

describe('Test Data Studio Engine', () => {
  it('decodes Salesforce Base64 validFor bitmasks accurately', () => {
    // 0x80 -> first bit (index 0); 0x40 -> second bit (index 1)
    expect(decodeValidForBitmask('gAAA')).toContain(0);
    expect(decodeValidForBitmask('QAAA')).toContain(1);
    expect(decodeValidForBitmask(null)).toEqual([]);
  });

  it('extracts formula fields, ISNEW() traps, and $Permission bypasses', () => {
    const known = new Set(['StageName', 'Amount', 'CloseDate']);
    const parsed = extractFormulaIdentifiers(
      "NOT($Permission.Bypass_Validation_Rules) && ISNEW() && ISPICKVAL(StageName, 'Closed Won') && ISBLANK(Amount)",
      known
    );

    expect(parsed.usesIsNew).toBe(true);
    expect(parsed.bypassPermissions).toEqual(['Bypass_Validation_Rules']);
    expect(parsed.referencedFields).toEqual(expect.arrayContaining(['StageName', 'Amount']));
  });

  it('parses Apex .addError() guards, Custom Settings, and junction queries', () => {
    const known = new Set(['CloseDate', 'FinServ__PrimaryOwner__c']);
    const body = `
      Bypass_Settings__c cfg = Bypass_Settings__c.getInstance();
      List<AccountContactRelation> acrs = [SELECT Id FROM AccountContactRelation WHERE FinServ__PrimaryGroup__c = true];
      if (opp.CloseDate < Date.today()) {
        opp.CloseDate.addError('Close Date cannot be in the past');
      }
    `;
    const guards = parseApexGuardDetails('OpportunityTriggerHandler.cls', body, known, 'OpportunityTrigger');
    expect(guards.length).toBe(1);
    expect(guards[0].errorMessage).toBe('Close Date cannot be in the past');
    expect(guards[0].requiredCustomSettings).toContain('Bypass_Settings__c');
    expect(guards[0].junctionRequirements[0]?.junctionObject).toBe('AccountContactRelation');
    expect(guards[0].referencedFields).toContain('CloseDate');
  });

  it('builds deterministic Composite Graph ref IDs and dependency chains with junctions', () => {
    expect(buildCompositeRefId('Account', 0)).toBe('tds_ref_Account_0');

    const profile = getMockConstraintProfile('Opportunity');
    profile.apexGuards.push({
      source: 'FinancialAccountTriggerHandler.cls',
      condition: 'SELECT Id FROM AccountContactRelation',
      errorMessage: 'Primary group required',
      referencedFields: [],
      requiredCustomSettings: [],
      requiredCustomMetadata: [],
      junctionRequirements: [
        {
          junctionObject: 'AccountContactRelation',
          parentField: 'AccountId',
          filterCondition: 'FinServ__PrimaryGroup__c = true',
          source: 'FinancialAccountTriggerHandler.cls',
        },
      ],
    });

    const nodes = buildDependencyGraph(profile, 'AUTO_CREATE');
    expect(nodes.some((n) => n.objectApiName === 'Account' && n.referenceId === 'tds_ref_Account_0')).toBe(true);
    expect(nodes.some((n) => n.objectApiName === 'Contact' && n.isJunction)).toBe(true);
  });

  it('collects required parent fields for Parent Readiness Checker', () => {
    const caseProfile = getMockConstraintProfile('Case');
    const fields = collectRequiredParentFields(caseProfile, 'Account', 'AccountId');
    expect(fields).toContain('Region__c');
  });

  it('strips system fields and anonymizes PII when seeding from a reference record', () => {
    const profile = getMockConstraintProfile('Opportunity');
    profile.fields.Email__c = {
      apiName: 'Email__c',
      label: 'Contact Email',
      type: 'email',
      required: false,
      createable: true,
      updateable: true,
      nillable: true,
      defaultedOnCreate: false,
    };
    profile.fields.Phone__c = {
      apiName: 'Phone__c',
      label: 'Phone',
      type: 'phone',
      required: false,
      createable: true,
      updateable: true,
      nillable: true,
      defaultedOnCreate: false,
    };

    const sanitized = anonymizeSeedRecord(
      {
        Id: '006xx0000012345',
        CreatedDate: '2026-01-01T00:00:00Z',
        SystemModstamp: '2026-01-01T00:00:00Z',
        Name: 'Sensitive Client Deal',
        Email__c: 'vip.client@secret.com',
        Phone__c: '415-555-9999',
        Amount: 75000,
      },
      profile.fields
    );

    expect(sanitized.Id).toBeUndefined();
    expect(sanitized.CreatedDate).toBeUndefined();
    expect(sanitized.SystemModstamp).toBeUndefined();
    expect(String(sanitized.Email__c)).not.toContain('secret.com');
    expect(String(sanitized.Phone__c)).not.toContain('9999');
    expect(sanitized.Amount).toBe(75000);
  });

  it('handles ISNEW() terminal stage transitions and Self-Healing DML patches', () => {
    const profile = getMockConstraintProfile('Opportunity');
    const bp = synthesizeDeterministicBlueprint(profile, {
      parentMode: 'AUTO_CREATE',
      enforceRulesAnyway: true,
      seededValues: {
        Name: 'TDS_Seed_Deal',
        StageName: 'Closed Won',
      },
    });

    expect(bp.fieldValues.StageName).toBe('Prospecting');
    expect(bp.postInsertTransitions).toHaveLength(1);
    expect(bp.postInsertTransitions[0].targetValue).toBe('Closed Won');

    // REQUIRED_FIELD_MISSING recovery
    const missingPatch = suggestSelfHealingPatch(
      profile,
      bp,
      'REQUIRED_FIELD_MISSING',
      'Required fields are missing: [CloseDate]',
      ['CloseDate']
    );
    expect(missingPatch?.patchedBlueprint.fieldValues.CloseDate).toBeDefined();

    // FIELD_FILTER_VALIDATION_EXCEPTION recovery
    const reuseBp = {
      ...bp,
      parentNodes: bp.parentNodes.map((n) => ({
        ...n,
        mode: 'REUSE_EXISTING' as const,
        existingRecordId: '001xx00000BADID',
      })),
    };
    const filterPatch = suggestSelfHealingPatch(
      profile,
      reuseBp,
      'FIELD_FILTER_VALIDATION_EXCEPTION',
      'Value does not exist or does not match filter criteria.',
      ['AccountId']
    );
    expect(filterPatch?.patchedBlueprint.parentNodes[0].mode).toBe('AUTO_CREATE');
    expect(filterPatch?.patchedBlueprint.fieldValues.AccountId).toBe('@{tds_ref_Account_0.id}');

    // Build Composite Graph payload clamped 1..5
    const graph = buildCompositeGraphPayload(bp, 3, 'v60.0');
    expect(graph.graphs[0].compositeRequest).toHaveLength(4); // 1 parent + 3 Opportunities

    // Ensure self-referential parent + target nodes never share duplicate referenceIds
    const selfRefBp = {
      ...bp,
      targetObject: 'Account',
      parentNodes: [
        {
          referenceId: 'tds_ref_Account_0',
          fieldApiName: 'ParentId',
          objectApiName: 'Account',
          relationshipLabel: 'Parent Account',
          required: true,
          mode: 'AUTO_CREATE' as const,
          fieldValues: { Name: 'Parent_Acc' },
        },
      ],
    };
    const selfRefGraph = buildCompositeGraphPayload(selfRefBp, 2, 'v60.0');
    const refIds = selfRefGraph.graphs[0].compositeRequest.map((r) => r.referenceId);
    expect(new Set(refIds).size).toBe(refIds.length);
  });

  it('ignores optional lookups where relationshipOrder is null', () => {
    const profile = getMockConstraintProfile('Opportunity');
    profile.objectApiName = 'Account';
    profile.validationRules = [];
    profile.flows = [];
    profile.apexGuards = [];
    profile.fields = {
      Name: {
        apiName: 'Name',
        label: 'Account Name',
        type: 'string',
        required: true,
        createable: true,
        updateable: true,
        nillable: false,
        defaultedOnCreate: false,
      },
      ParentId: {
        apiName: 'ParentId',
        label: 'Parent Account',
        type: 'reference',
        required: false,
        createable: true,
        updateable: true,
        nillable: true,
        defaultedOnCreate: false,
        referenceTo: ['Account'],
        relationshipOrder: null,
      },
      OperatingHoursId: {
        apiName: 'OperatingHoursId',
        label: 'Operating Hours',
        type: 'reference',
        required: false,
        createable: true,
        updateable: true,
        nillable: true,
        defaultedOnCreate: false,
        referenceTo: ['OperatingHours'],
        relationshipOrder: null,
      },
    };

    const nodes = buildDependencyGraph(profile, 'AUTO_CREATE');
    expect(nodes).toHaveLength(0);
  });

  it('manages ConstraintProfile cache TTL/modstamp and Session Ledger persistence', async () => {
    const profile = getMockConstraintProfile('Opportunity');
    const now = 1_700_000_000_000;
    await saveCachedConstraintProfile(profile, 60_000, now);

    const hit = await getCachedConstraintProfile(
      profile.orgId,
      'Opportunity',
      profile.recordTypeId,
      profile.maxMetadataModstamp,
      now + 10_000
    );
    expect(hit?.objectApiName).toBe('Opportunity');

    const modstampMiss = await getCachedConstraintProfile(
      profile.orgId,
      'Opportunity',
      profile.recordTypeId,
      '2026-12-31T00:00:00.000Z',
      now + 10_000
    );
    expect(modstampMiss).toBeNull();

    const expiredMiss = await getCachedConstraintProfile(
      profile.orgId,
      'Opportunity',
      profile.recordTypeId,
      profile.maxMetadataModstamp,
      now + 120_000
    );
    expect(expiredMiss).toBeNull();

    await clearStudioSessions(profile.orgId);
    await appendStudioSession(profile.orgId, {
      sessionId: 'tds_sess_1',
      timestamp: new Date(now).toISOString(),
      targetObject: 'Opportunity',
      recordsCreated: [
        { referenceId: 'tds_ref_Account_0', objectApiName: 'Account', recordId: '001xx1' },
        { referenceId: 'tds_ref_Opportunity_0', objectApiName: 'Opportunity', recordId: '006xx1' },
      ],
    });
    let sessions = await getStudioSessions(profile.orgId);
    expect(sessions).toHaveLength(1);

    sessions = await markSessionRolledBack(profile.orgId, 'tds_sess_1');
    expect(sessions[0].rolledBack).toBe(true);
  });
});

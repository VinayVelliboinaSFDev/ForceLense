import {
  ConstraintProfile,
  ExecutionResult,
  RecordBlueprint,
  ScanLayerProgress,
} from '../types/studio.types';
import { buildDependencyGraph } from '../services/dependency-graph-builder';
import { synthesizeDeterministicBlueprint } from '../services/constraint-synthesizer';

export const MOCK_STUDIO_SOBJECTS = [
  { name: 'Opportunity', label: 'Opportunity', custom: false },
  { name: 'Case', label: 'Case', custom: false },
  { name: 'Account', label: 'Account', custom: false },
  { name: 'Contact', label: 'Contact', custom: false },
  { name: 'Lead', label: 'Lead', custom: false },
  { name: 'FinServ__FinancialAccount__c', label: 'Financial Account', custom: true },
];

export const MOCK_SCAN_LAYERS_COMPLETE: ScanLayerProgress[] = [
  { layer: 1, label: 'Layer 1: Schema Describe, Picklists & User Bypasses', status: 'completed', detail: '42 fields evaluated' },
  { layer: 2, label: 'Layer 2: Parent Dependencies & Reference Models', status: 'completed', detail: '3 relationships mapped' },
  { layer: 3, label: 'Layer 3: Validation Rules & Triggered Flows', status: 'completed', detail: '2 VRs, 1 Flow' },
  { layer: 4, label: 'Layer 4: Apex Triggers & Handler Guards', status: 'completed', detail: '1 active trigger, 1 Apex guard' },
  { layer: 5, label: 'Layer 5: Parent Roll-Up Cascade Analysis', status: 'completed', detail: '1 parent roll-up rule inspected' },
];

export function getMockConstraintProfile(objectApiName = 'Opportunity'): ConstraintProfile {
  if (objectApiName === 'Case') {
    return {
      orgId: '00Dxx0000001234EAA',
      objectApiName: 'Case',
      objectLabel: 'Case',
      recordTypeId: '012000000000001AAA',
      recordTypeName: 'Enterprise Support',
      recordTypes: [
        { active: true, available: true, defaultRecordTypeMapping: true, developerName: 'Enterprise_Support', master: false, name: 'Enterprise Support', recordTypeId: '012000000000001AAA' },
      ],
      maxMetadataModstamp: '2026-11-23T10:00:00.000Z',
      scannedAt: new Date().toISOString(),
      environment: {
        orgId: '00Dxx0000001234EAA',
        isSandbox: true,
        organizationType: 'Developer Edition',
        createable: true,
        activeBypasses: ['Bypass_Validation_Rules'],
        customSettingBypasses: [],
      },
      fields: {
        Subject: { apiName: 'Subject', label: 'Subject', type: 'string', required: true, createable: true, updateable: true, nillable: false, defaultedOnCreate: false, length: 255 },
        Status: {
          apiName: 'Status',
          label: 'Status',
          type: 'picklist',
          required: true,
          createable: true,
          updateable: true,
          nillable: false,
          defaultedOnCreate: true,
          picklistValues: [
            { active: true, defaultValue: true, label: 'New', value: 'New' },
            { active: true, defaultValue: false, label: 'Working', value: 'Working' },
            { active: true, defaultValue: false, label: 'Escalated', value: 'Escalated' },
          ],
        },
        Origin: {
          apiName: 'Origin',
          label: 'Case Origin',
          type: 'picklist',
          required: true,
          createable: true,
          updateable: true,
          nillable: false,
          defaultedOnCreate: false,
          picklistValues: [
            { active: true, defaultValue: true, label: 'Web', value: 'Web' },
            { active: true, defaultValue: false, label: 'Email', value: 'Email' },
          ],
        },
        AccountId: {
          apiName: 'AccountId',
          label: 'Account Name',
          type: 'reference',
          required: true,
          createable: true,
          updateable: true,
          nillable: false,
          defaultedOnCreate: false,
          referenceTo: ['Account'],
        },
      },
      validationRules: [
        {
          id: '03dxx0000001AAA',
          name: 'VR_Case_No_Direct_Escalation',
          formula: "ISNEW() && ISPICKVAL(Status, 'Escalated')",
          errorDisplayField: 'Status',
          errorMessage: 'Cases cannot be created directly in Escalated status.',
          referencedFields: ['Status'],
          usesIsNew: true,
          bypassPermissions: ['Bypass_Validation_Rules'],
        },
      ],
      flows: [],
      apexGuards: [
        {
          source: 'CaseTriggerHandler.cls',
          triggerName: 'CaseTrigger',
          condition: "if (c.Account.Region__c == null) c.AccountId.addError('Parent Account missing Region__c');",
          errorMessage: 'Parent Account missing Region__c',
          referencedFields: ['AccountId', 'Account.Region__c'],
          requiredCustomSettings: [],
          requiredCustomMetadata: [],
          junctionRequirements: [],
        },
      ],
      rollUpCascades: [],
      stateCountryPicklistsEnabled: false,
    };
  }

  return {
    orgId: '00Dxx0000001234EAA',
    objectApiName: 'Opportunity',
    objectLabel: 'Opportunity',
    recordTypeId: '012000000000000AAA',
    recordTypeName: 'Enterprise Sales',
    recordTypes: [
      { active: true, available: true, defaultRecordTypeMapping: true, developerName: 'Enterprise_Sales', master: false, name: 'Enterprise Sales', recordTypeId: '012000000000000AAA' },
      { active: true, available: true, defaultRecordTypeMapping: false, developerName: 'Renewal', master: false, name: 'Renewal', recordTypeId: '012000000000002AAA' },
    ],
    maxMetadataModstamp: '2026-11-23T10:00:00.000Z',
    scannedAt: new Date().toISOString(),
    environment: {
      orgId: '00Dxx0000001234EAA',
      isSandbox: true,
      organizationType: 'Enterprise Edition (Sandbox)',
      createable: true,
      activeBypasses: ['Bypass_Validation_Rules'],
      customSettingBypasses: [],
    },
    fields: {
      Name: { apiName: 'Name', label: 'Opportunity Name', type: 'string', required: true, createable: true, updateable: true, nillable: false, defaultedOnCreate: false, length: 120 },
      StageName: {
        apiName: 'StageName',
        label: 'Stage',
        type: 'picklist',
        required: true,
        createable: true,
        updateable: true,
        nillable: false,
        defaultedOnCreate: false,
        picklistValues: [
          { active: true, defaultValue: true, label: 'Prospecting', value: 'Prospecting' },
          { active: true, defaultValue: false, label: 'Needs Analysis', value: 'Needs Analysis' },
          { active: true, defaultValue: false, label: 'Closed Won', value: 'Closed Won' },
        ],
      },
      CloseDate: { apiName: 'CloseDate', label: 'Close Date', type: 'date', required: true, createable: true, updateable: true, nillable: false, defaultedOnCreate: false },
      Amount: { apiName: 'Amount', label: 'Amount', type: 'currency', required: false, createable: true, updateable: true, nillable: true, defaultedOnCreate: false, precision: 18, scale: 2 },
      AccountId: {
        apiName: 'AccountId',
        label: 'Account Name',
        type: 'reference',
        required: true,
        createable: true,
        updateable: true,
        nillable: false,
        defaultedOnCreate: false,
        referenceTo: ['Account'],
        relationshipOrder: 0,
        filteredLookupInfo: { controllingFields: ['Type'], dependent: false, optionalFilter: false },
      },
      Description: { apiName: 'Description', label: 'Description', type: 'textarea', required: false, createable: true, updateable: true, nillable: true, defaultedOnCreate: false, length: 32000 },
    },
    validationRules: [
      {
        id: '03dxx0000002BBB',
        name: 'VR_Opp_Amount_Required_Analysis',
        formula: "ISPICKVAL(StageName, 'Needs Analysis') && ISBLANK(Amount)",
        errorDisplayField: 'Amount',
        errorMessage: 'Amount is required when stage is Needs Analysis.',
        referencedFields: ['StageName', 'Amount'],
        usesIsNew: false,
        bypassPermissions: ['Bypass_Validation_Rules'],
      },
      {
        id: '03dxx0000003CCC',
        name: 'VR_Opp_No_Direct_Close',
        formula: "ISNEW() && ISPICKVAL(StageName, 'Closed Won')",
        errorDisplayField: 'StageName',
        errorMessage: 'Opportunities cannot be inserted directly as Closed Won.',
        referencedFields: ['StageName'],
        usesIsNew: true,
        bypassPermissions: [],
      },
    ],
    flows: [
      {
        id: '301xx0000004DDD',
        label: 'Flow_Opp_BeforeSave',
        processType: 'AutoLaunchedFlow',
        triggerType: 'RecordBeforeSave',
        entryFilters: [{ field: 'StageName', operator: 'EqualTo', value: 'Prospecting' }],
        customErrors: [],
        referencedFields: ['StageName'],
      },
    ],
    apexGuards: [
      {
        source: 'OpportunityTriggerHandler.cls',
        triggerName: 'OpportunityTrigger',
        condition: "if (opp.CloseDate < Date.today()) opp.CloseDate.addError('Close Date cannot be in the past');",
        errorMessage: 'Close Date cannot be in the past',
        referencedFields: ['CloseDate'],
        requiredCustomSettings: [],
        requiredCustomMetadata: [],
        junctionRequirements: [],
      },
    ],
    rollUpCascades: [
      {
        parentObject: 'Account',
        relationshipField: 'AccountId',
        parentValidationRules: [
          {
            id: '03dxx0000009ZZZ',
            name: 'VR_Account_Total_Opp_Cap',
            formula: 'Total_Opp_Count__c > 500',
            errorMessage: 'Account cannot exceed 500 open opportunities.',
            referencedFields: ['Total_Opp_Count__c'],
            usesIsNew: false,
            bypassPermissions: [],
          },
        ],
        summaryNote: 'Child insert recalculates Account.Total_Opp_Count__c and fires 1 parent Validation Rule.',
      },
    ],
    stateCountryPicklistsEnabled: false,
  };
}

export function getMockBlueprint(objectApiName = 'Opportunity'): RecordBlueprint {
  const profile = getMockConstraintProfile(objectApiName);
  const parentNodes = buildDependencyGraph(profile, 'AUTO_CREATE');
  return synthesizeDeterministicBlueprint(profile, {
    parentMode: 'AUTO_CREATE',
    existingParents: parentNodes,
  });
}

export function getMockExecutionResult(blueprint: RecordBlueprint, dryRun: boolean, count: number): ExecutionResult {
  const payload = {
    graphs: [
      {
        graphId: 'graph_tds_execution_1',
        compositeRequest: [
          ...blueprint.parentNodes
            .filter((n) => n.mode === 'AUTO_CREATE')
            .map((n) => ({
              url: `/services/data/v60.0/sobjects/${n.objectApiName}`,
              method: 'POST',
              referenceId: n.referenceId,
              body: n.fieldValues,
            })),
          ...Array.from({ length: count }).map((_, idx) => ({
            url: `/services/data/v60.0/sobjects/${blueprint.targetObject}`,
            method: 'POST',
            referenceId: `tds_ref_${blueprint.targetObject}_${idx}`,
            body: blueprint.fieldValues,
          })),
        ],
      },
    ],
  };

  if (dryRun) {
    return {
      success: true,
      dryRun: true,
      graphPayloadJson: JSON.stringify(payload, null, 2),
      attempts: [
        {
          attempt: 1,
          status: 'success',
          note: 'Dry-Run Mode active — Composite Graph payload compiled without DML.',
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }

  return {
    success: true,
    dryRun: false,
    graphPayloadJson: JSON.stringify(payload, null, 2),
    attempts: [
      {
        attempt: 1,
        status: 'healed',
        errorCode: 'FIELD_CUSTOM_VALIDATION_EXCEPTION',
        errorMessage: 'Simulated VR conflict on initial attempt.',
        patchApplied: { Amount: 15000 },
        note: 'Self-Healing Patch applied: populated Amount = 15000.',
        timestamp: new Date().toISOString(),
      },
      {
        attempt: 2,
        status: 'success',
        note: `DML Succeeded on retry. Graph ID: graph_tds_execution_1 (${count} target record(s)).`,
        timestamp: new Date().toISOString(),
      },
    ],
    session: {
      sessionId: `tds_sess_mock_${Date.now()}`,
      timestamp: new Date().toISOString(),
      targetObject: blueprint.targetObject,
      recordsCreated: [
        ...blueprint.parentNodes
          .filter((n) => n.mode === 'AUTO_CREATE')
          .map((n, i) => ({
            referenceId: n.referenceId,
            objectApiName: n.objectApiName,
            recordId: `001xx0000088BB${i}`,
            isParent: true,
          })),
        ...Array.from({ length: count }).map((_, idx) => ({
          referenceId: `tds_ref_${blueprint.targetObject}_${idx}`,
          objectApiName: blueprint.targetObject,
          recordId: `006xx0000099AA${idx}`,
          isParent: false,
        })),
      ],
    },
  };
}

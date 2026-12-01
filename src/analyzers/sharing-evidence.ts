import { sfApi } from '../salesforce/api-client';
import { ShareRecord, GroupRecord, GroupMemberRecord } from '../salesforce/types';
import {
  EvidenceItem,
  SharingFinding,
  TargetUser,
  ProvenanceGrant,
  ProvenanceBlocker,
  ProvenanceSourceType,
  ObjectCRUDPermissions,
  RecordAccessFlags,
} from '../types';

export interface SharingEvidenceAnalyzerResult {
  findings: SharingFinding[];
  evidence: EvidenceItem[];
  warnings: string[];
  ownerId?: string;
  recordName?: string;
  recordTypeName?: string;
  owd?: string;
  provenanceGrants: ProvenanceGrant[];
  provenanceBlockers: ProvenanceBlocker[];
}

export interface GroupMembershipTarget {
  id: string;
  name: string;
  userRoleId?: string;
  userRoleName?: string;
}

export interface ResolvedGroupMembership {
  id: string;
  name: string;
  type: string;
  isMember: boolean;
  path: string[];
  relatedId?: string;
}

export interface ResolvedShareTableSchema {
  shareTable: string;
  fkField: string;
  accessLevelField: string;
  hasRowCause: boolean;
  hasUserOrGroupId: boolean;
  relatedAccessFields: string[];
}

// Built-in standard share definitions map as robust fallback knowledge
const STANDARD_SHARE_MAP: Record<string, { shareTable: string; fkField: string; accessLevelField: string; relatedAccessFields?: string[] }> = {
  Account: {
    shareTable: 'AccountShare',
    fkField: 'AccountId',
    accessLevelField: 'AccountAccessLevel',
    relatedAccessFields: ['OpportunityAccessLevel', 'CaseAccessLevel', 'ContactAccessLevel'],
  },
  Case: {
    shareTable: 'CaseShare',
    fkField: 'CaseId',
    accessLevelField: 'CaseAccessLevel',
  },
  Opportunity: {
    shareTable: 'OpportunityShare',
    fkField: 'OpportunityId',
    accessLevelField: 'OpportunityAccessLevel',
  },
  Contact: {
    shareTable: 'ContactShare',
    fkField: 'ContactId',
    accessLevelField: 'ContactAccessLevel',
  },
  Lead: {
    shareTable: 'LeadShare',
    fkField: 'LeadId',
    accessLevelField: 'LeadAccessLevel',
  },
  Campaign: {
    shareTable: 'CampaignShare',
    fkField: 'CampaignId',
    accessLevelField: 'CampaignAccessLevel',
  },
  User: {
    shareTable: 'UserShare',
    fkField: 'UserId',
    accessLevelField: 'UserAccessLevel',
  },
};

/**
 * Dynamically resolves and scans the share table schema for an object:
 * 1. Checks candidate share table name (e.g. AccountShare, Custom__Share)
 * 2. Scans the sObject describe to inspect actual field names
 * 3. Accurately identifies varying access fields (e.g. AccountAccessLevel vs CaseAccessLevel vs AccessLevel)
 * 4. Accurately identifies foreign key fields (e.g. AccountId vs CaseId vs ParentId)
 */
export async function resolveShareTableSchema(objectApiName: string): Promise<ResolvedShareTableSchema | null> {
  const clean = objectApiName.trim();
  const candidateTable = clean.endsWith('__c') ? clean.replace(/__c$/, '__Share') : `${clean}Share`;

  const fallback = STANDARD_SHARE_MAP[clean] || {
    shareTable: candidateTable,
    fkField: clean.endsWith('__c') ? 'ParentId' : `${clean}Id`,
    accessLevelField: clean.endsWith('__c') ? 'AccessLevel' : `${clean}AccessLevel`,
    relatedAccessFields: [],
  };

  try {
    const describe = await sfApi.describeSObject(candidateTable);
    if (!describe || !describe.fields) {
      return {
        shareTable: fallback.shareTable,
        fkField: fallback.fkField,
        accessLevelField: fallback.accessLevelField,
        hasRowCause: true,
        hasUserOrGroupId: true,
        relatedAccessFields: fallback.relatedAccessFields || [],
      };
    }

    const fieldNames = new Set(describe.fields.map((f) => f.name));
    const fieldNamesLower = new Map(describe.fields.map((f) => [f.name.toLowerCase(), f.name]));

    // 1. Resolve Parent/FK field
    let fkField = 'ParentId';
    const specificFk = `${clean}Id`.toLowerCase();
    if (fieldNamesLower.has(specificFk)) {
      fkField = fieldNamesLower.get(specificFk)!;
    } else if (fieldNamesLower.has('parentid')) {
      fkField = fieldNamesLower.get('parentid')!;
    } else {
      fkField = fallback.fkField;
    }

    // 2. Resolve AccessLevel field
    let accessLevelField = 'AccessLevel';
    const specificAccess = `${clean}AccessLevel`.toLowerCase();
    if (fieldNamesLower.has(specificAccess)) {
      accessLevelField = fieldNamesLower.get(specificAccess)!;
    } else if (fieldNamesLower.has('accesslevel')) {
      accessLevelField = fieldNamesLower.get('accesslevel')!;
    } else {
      for (const [lowerName, origName] of fieldNamesLower.entries()) {
        if (lowerName.endsWith('accesslevel')) {
          accessLevelField = origName;
          break;
        }
      }
    }

    const hasRowCause = fieldNamesLower.has('rowcause');
    const hasUserOrGroupId = fieldNamesLower.has('userorgroupid');

    // 3. Resolve any related access level fields (e.g. AccountShare: OpportunityAccessLevel, CaseAccessLevel, ContactAccessLevel)
    const relatedAccessFields: string[] = [];
    if (fallback.relatedAccessFields) {
      for (const relField of fallback.relatedAccessFields) {
        if (fieldNames.has(relField)) {
          relatedAccessFields.push(relField);
        }
      }
    }

    return {
      shareTable: candidateTable,
      fkField,
      accessLevelField,
      hasRowCause,
      hasUserOrGroupId,
      relatedAccessFields,
    };
  } catch {
    // If describe fails (e.g. offline/mock testing or describe not queryable):
    // Return standard fallback schema for standard and custom objects
    return {
      shareTable: fallback.shareTable,
      fkField: fallback.fkField,
      accessLevelField: fallback.accessLevelField,
      hasRowCause: true,
      hasUserOrGroupId: true,
      relatedAccessFields: fallback.relatedAccessFields || [],
    };
  }
}

export async function analyzeSharingEvidence(
  targetUser: TargetUser,
  recordId: string,
  objectApiName: string,
  objectPermissions?: ObjectCRUDPermissions,
  userRecordAccess?: RecordAccessFlags
): Promise<SharingEvidenceAnalyzerResult> {
  const findings: SharingFinding[] = [];
  const evidence: EvidenceItem[] = [];
  const warnings: string[] = [];
  const provenanceGrants: ProvenanceGrant[] = [];
  const provenanceBlockers: ProvenanceBlocker[] = [];

  // Resilient fallback to fetch UserRoleId & Feature Flags if not pre-populated
  if (!targetUser.userRoleId || targetUser.userPermissionsMarketingUser === undefined) {
    try {
      const userRec = await sfApi.getUserById(targetUser.id);
      if (userRec) {
        targetUser = {
          ...targetUser,
          userRoleId: userRec.userRoleId || targetUser.userRoleId,
          userRoleName: userRec.userRoleName || targetUser.userRoleName,
          userType: userRec.userType || targetUser.userType,
          userPermissionsMarketingUser:
            userRec.userPermissionsMarketingUser ?? targetUser.userPermissionsMarketingUser,
          userPermissionsSupportUser:
            userRec.userPermissionsSupportUser ?? targetUser.userPermissionsSupportUser,
          userPermissionsKnowledgeUser:
            userRec.userPermissionsKnowledgeUser ?? targetUser.userPermissionsKnowledgeUser,
        };
      }
    } catch {
      // Continue with provided targetUser
    }
  }

  // =========================================================================
  // STAGE 1: System & Object Bypasses
  // =========================================================================
  if (objectPermissions) {
    if (objectPermissions.modifyAll === true) {
      provenanceGrants.push({
        sourceType: 'MODIFY_ALL',
        accessLevel: 'All',
        label: 'System / Object Override: Modify All',
        chain: [
          `User: ${targetUser.name}`,
          `Object Permissions: Modify All on ${objectApiName}`,
          `Effective Record Access: All (bypasses record-level sharing)`,
        ],
        stage: 1,
      });

      findings.push({
        type: 'modify_all',
        label: 'Modify All Records (Object Permission)',
        accessLevel: 'All',
        rowCause: 'ModifyAllRecords',
        source: 'ObjectPermissions.PermissionsModifyAllRecords',
        status: 'confirmed',
        stage: 1,
      });

      evidence.push({
        id: `stage1-modifyall-${recordId}`,
        category: 'object',
        status: 'confirmed',
        title: 'Stage 1 Bypass: Modify All Records',
        explanation: `Target user has Modify All permission on ${objectApiName}. This grants Full (All) access to every record of this object, completely bypassing individual share table rows.`,
        source: 'ObjectPermissions / PermissionSet',
        retrievedAt: new Date().toISOString(),
        targetUserId: targetUser.id,
        recordId,
      });
    } else if (objectPermissions.viewAll === true) {
      provenanceGrants.push({
        sourceType: 'VIEW_ALL',
        accessLevel: 'Read',
        label: 'System / Object Override: View All',
        chain: [
          `User: ${targetUser.name}`,
          `Object Permissions: View All on ${objectApiName}`,
          `Effective Record Access: Read (bypasses record-level sharing)`,
        ],
        stage: 1,
      });

      findings.push({
        type: 'view_all',
        label: 'View All Records (Object Permission)',
        accessLevel: 'Read',
        rowCause: 'ViewAllRecords',
        source: 'ObjectPermissions.PermissionsViewAllRecords',
        status: 'confirmed',
        stage: 1,
      });

      evidence.push({
        id: `stage1-viewall-${recordId}`,
        category: 'object',
        status: 'confirmed',
        title: 'Stage 1 Bypass: View All Records',
        explanation: `Target user has View All permission on ${objectApiName}. This grants Read access to every record of this object, completely bypassing individual share table rows.`,
        source: 'ObjectPermissions / PermissionSet',
        retrievedAt: new Date().toISOString(),
        targetUserId: targetUser.id,
        recordId,
      });
    }
  }

  // =========================================================================
  // STAGE 2: Organization-Wide Defaults (OWD)
  // =========================================================================
  let internalSharingModel: string | undefined;
  let externalSharingModel: string | undefined;

  try {
    const owdResult = await checkOwdBaseline(objectApiName);
    if (owdResult) {
      internalSharingModel = owdResult.internalSharingModel;
      externalSharingModel = owdResult.externalSharingModel;

      if (internalSharingModel === 'ReadWrite' || internalSharingModel === 'Full') {
        provenanceGrants.push({
          sourceType: 'OWD',
          accessLevel: 'Edit',
          label: 'Organization-Wide Default: Public Read/Write',
          chain: [
            `EntityDefinition: ${objectApiName}`,
            `InternalSharingModel: Public Read/Write`,
            `Grants baseline Read/Write to all active internal users without individual share rows`,
          ],
          stage: 2,
        });

        findings.push({
          type: 'owd',
          label: 'OWD: Public Read/Write',
          accessLevel: 'Edit',
          source: 'EntityDefinition.InternalSharingModel',
          status: 'confirmed',
          stage: 2,
        });

        evidence.push({
          id: `share-owd-${recordId}`,
          category: 'sharing',
          status: 'confirmed',
          title: 'OWD Baseline: Public Read/Write',
          explanation: `Salesforce EntityDefinition confirms InternalSharingModel = Public Read/Write. All active internal users receive baseline Read and Edit access without requiring individual share records.`,
          source: 'EntityDefinition',
          retrievedAt: new Date().toISOString(),
          details: {
            internalSharingModel,
            externalSharingModel,
          },
        });
      } else if (internalSharingModel === 'ReadOnly' || internalSharingModel === 'Read') {
        provenanceGrants.push({
          sourceType: 'OWD',
          accessLevel: 'Read',
          label: 'Organization-Wide Default: Public Read Only',
          chain: [
            `EntityDefinition: ${objectApiName}`,
            `InternalSharingModel: Public Read Only`,
            `Grants baseline Read to all active internal users without individual share rows`,
          ],
          stage: 2,
        });

        findings.push({
          type: 'owd',
          label: 'OWD: Public Read Only',
          accessLevel: 'Read',
          source: 'EntityDefinition.InternalSharingModel',
          status: 'confirmed',
          stage: 2,
        });

        evidence.push({
          id: `share-owd-${recordId}`,
          category: 'sharing',
          status: 'confirmed',
          title: 'OWD Baseline: Public Read Only',
          explanation: `Salesforce EntityDefinition confirms InternalSharingModel = Public Read Only. All active internal users receive baseline Read access without requiring individual share records.`,
          source: 'EntityDefinition',
          retrievedAt: new Date().toISOString(),
          details: {
            internalSharingModel,
            externalSharingModel,
          },
        });
      } else if (internalSharingModel === 'Private') {
        evidence.push({
          id: `share-owd-${recordId}`,
          category: 'sharing',
          status: 'confirmed',
          title: 'OWD Baseline: Private',
          explanation: `Salesforce EntityDefinition confirms InternalSharingModel = Private. Access requires explicit record ownership, sharing rules, manual sharing, implicit cascade, or role hierarchy.`,
          source: 'EntityDefinition',
          retrievedAt: new Date().toISOString(),
          details: {
            internalSharingModel,
            externalSharingModel,
          },
        });
      } else if (internalSharingModel === 'ControlledByParent') {
        findings.push({
          type: 'controlled_by_parent',
          label: 'OWD: Controlled By Parent (Master-Detail)',
          accessLevel: 'Inherited',
          source: 'EntityDefinition.InternalSharingModel',
          status: 'confirmed',
          stage: 2,
        });

        evidence.push({
          id: `share-owd-${recordId}`,
          category: 'sharing',
          status: 'confirmed',
          title: 'OWD Baseline: Controlled by Parent (Master-Detail)',
          explanation: `Salesforce EntityDefinition confirms InternalSharingModel = ControlledByParent. Sharing is inherited directly from the parent record.`,
          source: 'EntityDefinition',
          retrievedAt: new Date().toISOString(),
        });

        // Deep Traversal: inspect parent record sharing
        try {
          const parentTraversal = await traverseParentSharing(objectApiName, recordId, targetUser.id);
          if (parentTraversal && parentTraversal.parentFinding && parentTraversal.parentEvidence) {
            findings.push(parentTraversal.parentFinding);
            evidence.push(parentTraversal.parentEvidence);

            provenanceGrants.push({
              sourceType: 'CONTROLLED_BY_PARENT',
              accessLevel: parentTraversal.parentFinding.accessLevel || 'Inherited',
              label: `Master-Detail Inheritance from ${parentTraversal.parentObject}`,
              entityId: parentTraversal.parentId,
              chain: [
                `Child Record: ${objectApiName} (${recordId})`,
                `Master Parent: ${parentTraversal.parentObject} (${parentTraversal.parentId})`,
                `Parent Access Level: ${parentTraversal.parentFinding.accessLevel}`,
              ],
              stage: 2,
            });
          }
        } catch {
          // Soft fail parent traversal
        }
      }
    }
  } catch {
    // Soft fail OWD
  }

  // =========================================================================
  // STAGE 3: Direct Record Ownership & Queue Ownership
  // =========================================================================
  let ownerId: string | undefined;
  let recordName: string | undefined;
  let recordTypeName: string | undefined;
  let recordAccountId: string | undefined;

  try {
    const candidateFields = ['Id', 'OwnerId'];
    if (['Case', 'Opportunity', 'Contact'].includes(objectApiName)) {
      candidateFields.push('AccountId');
    }
    if (objectApiName === 'Case') {
      candidateFields.push('CaseNumber', 'Subject');
    } else if (objectApiName === 'Contract') {
      candidateFields.push('ContractNumber');
    } else if (objectApiName === 'Solution') {
      candidateFields.push('SolutionName');
    } else {
      candidateFields.push('Name');
    }
    candidateFields.push('RecordTypeId', 'RecordType.Name');

    let recs: Record<string, unknown>[] = [];
    try {
      const ownerSoql = `
        SELECT ${candidateFields.join(', ')}
        FROM ${objectApiName}
        WHERE Id = '${recordId}'
        LIMIT 1
      `;
      recs = await sfApi.query<Record<string, unknown>>(ownerSoql);
    } catch {
      // Safe fallback if RecordType or Name doesn't exist on this SObject
      try {
        const fallbackFields = ['Id', 'OwnerId'];
        if (['Case', 'Opportunity', 'Contact'].includes(objectApiName)) {
          fallbackFields.push('AccountId');
        }
        if (objectApiName === 'Case') {
          fallbackFields.push('CaseNumber');
        } else {
          fallbackFields.push('Name');
        }
        const fallbackSoql = `
          SELECT ${fallbackFields.join(', ')}
          FROM ${objectApiName}
          WHERE Id = '${recordId}'
          LIMIT 1
        `;
        recs = await sfApi.query<Record<string, unknown>>(fallbackSoql);
      } catch {
        const minimalSoql = `
          SELECT Id, OwnerId
          FROM ${objectApiName}
          WHERE Id = '${recordId}'
          LIMIT 1
        `;
        recs = await sfApi.query<Record<string, unknown>>(minimalSoql);
      }
    }

    if (recs && recs.length > 0) {
      ownerId = String(recs[0].OwnerId || '');
      
      if (recs[0].Name) {
        recordName = String(recs[0].Name);
      } else if (recs[0].CaseNumber) {
        recordName = recs[0].Subject ? `${recs[0].CaseNumber}: ${recs[0].Subject}` : String(recs[0].CaseNumber);
      } else if (recs[0].ContractNumber) {
        recordName = String(recs[0].ContractNumber);
      } else if (recs[0].SolutionName) {
        recordName = String(recs[0].SolutionName);
      }

      const rt = recs[0].RecordType as { Name?: string } | undefined;
      if (rt?.Name) {
        recordTypeName = String(rt.Name);
      } else if (recs[0].RecordTypeId) {
        try {
          const rtRecs = await sfApi.query<{ Name: string }>(
            `SELECT Name FROM RecordType WHERE Id = '${recs[0].RecordTypeId}' LIMIT 1`
          );
          if (rtRecs && rtRecs.length > 0 && rtRecs[0].Name) {
            recordTypeName = rtRecs[0].Name;
          }
        } catch {
          // Ignore secondary query failure
        }
      }

      if (recs[0].AccountId) {
        recordAccountId = String(recs[0].AccountId);
      }

      if (ownerId === targetUser.id) {
        provenanceGrants.push({
          sourceType: 'OWNER',
          accessLevel: 'All',
          label: 'Direct Record Owner',
          chain: [
            `User: ${targetUser.name} (${targetUser.id})`,
            `Record OwnerId: ${ownerId}`,
            `Ownership grants Full (All) access under standard Salesforce sharing rules`,
          ],
          stage: 3,
        });

        findings.push({
          type: 'ownership',
          label: 'Direct Record Owner',
          accessLevel: 'All',
          rowCause: 'Owner',
          source: `${objectApiName}.OwnerId`,
          status: 'confirmed',
          stage: 3,
        });

        evidence.push({
          id: `share-owner-${recordId}`,
          category: 'sharing',
          status: 'confirmed',
          title: 'Target User is Record Owner',
          explanation: `Target user (${targetUser.name}) is the direct owner of this record. Ownership grants Full (All) access under standard Salesforce sharing rules.`,
          source: `${objectApiName}.OwnerId`,
          retrievedAt: new Date().toISOString(),
          targetUserId: targetUser.id,
          recordId,
        });
      } else if (ownerId.startsWith('00G')) {
        // Record is owned by a Queue!
        try {
          const queueResolution = await resolveGroupMemberships([ownerId], targetUser);
          const queueInfo = queueResolution.get(ownerId);
          if (queueInfo && queueInfo.isMember) {
            provenanceGrants.push({
              sourceType: 'OWNER',
              accessLevel: 'Read/Write',
              label: `Queue Member: ${queueInfo.name}`,
              chain: [
                `Queue Owner: ${queueInfo.name} (${ownerId})`,
                ...queueInfo.path,
                `Queue membership grants record access to members`,
              ],
              stage: 3,
            });

            findings.push({
              type: 'ownership',
              label: `Queue Member: ${queueInfo.name}`,
              accessLevel: 'Read/Write',
              rowCause: 'QueueOwner',
              path: queueInfo.path,
              source: `${objectApiName}.OwnerId -> Queue Member`,
              status: 'supported',
              stage: 3,
              details: {
                queueId: ownerId,
                queueName: queueInfo.name,
                path: queueInfo.path,
              },
            });

            evidence.push({
              id: `share-owner-queue-${recordId}`,
              category: 'sharing',
              status: 'supported',
              title: `Queue Owner Member: ${queueInfo.name}`,
              explanation: `Record is owned by Queue "${queueInfo.name}" (${ownerId}). Target user ${targetUser.name} is a member of this Queue via path: ${queueInfo.path.join(' -> ')}. Members of an owning queue receive record access.`,
              source: `${objectApiName}.OwnerId & GroupMember`,
              retrievedAt: new Date().toISOString(),
              targetUserId: targetUser.id,
              recordId,
              details: {
                queueId: ownerId,
                queueName: queueInfo.name,
                path: queueInfo.path,
              },
            });
          } else {
            const queueName = queueInfo?.name || ownerId;
            evidence.push({
              id: `share-owner-other-${recordId}`,
              category: 'sharing',
              status: 'confirmed',
              title: 'Record Owned by Queue',
              explanation: `Record is owned by Queue "${queueName}" (${ownerId}). Target user ${targetUser.name} is not a member of this Queue.`,
              source: `${objectApiName}.OwnerId`,
              retrievedAt: new Date().toISOString(),
              targetUserId: targetUser.id,
              recordId,
              details: { queueId: ownerId, queueName },
            });
          }
        } catch {
          evidence.push({
            id: `share-owner-other-${recordId}`,
            category: 'sharing',
            status: 'confirmed',
            title: 'Record Owner Identified',
            explanation: `Record is owned by Queue (${ownerId}). Target user is not the direct record owner.`,
            source: `${objectApiName}.OwnerId`,
            retrievedAt: new Date().toISOString(),
            targetUserId: targetUser.id,
            recordId,
          });
        }
      } else {
        evidence.push({
          id: `share-owner-other-${recordId}`,
          category: 'sharing',
          status: 'confirmed',
          title: 'Record Owner Identified',
          explanation: `Record is owned by user ID: ${ownerId}. Target user is not the record owner.`,
          source: `${objectApiName}.OwnerId`,
          retrievedAt: new Date().toISOString(),
          targetUserId: targetUser.id,
          recordId,
        });
      }
    }
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    warnings.push(`Could not query record owner: ${errorMsg}`);
  }

  // =========================================================================
  // STAGE 4: Direct & Indirect *Share Rows
  // =========================================================================
  if (internalSharingModel !== 'ControlledByParent') {
    const shareSchema = await resolveShareTableSchema(objectApiName);
    if (shareSchema) {
      try {
        const selectFields = ['Id', shareSchema.fkField, 'UserOrGroupId', shareSchema.accessLevelField];
        if (shareSchema.hasRowCause) selectFields.push('RowCause');
        if (shareSchema.relatedAccessFields.length > 0) {
          selectFields.push(...shareSchema.relatedAccessFields);
        }

        const shareSoql = `
          SELECT ${selectFields.join(', ')}
          FROM ${shareSchema.shareTable}
          WHERE ${shareSchema.fkField} = '${recordId}'
          LIMIT 200
        `;

        const shareRows = await sfApi.query<ShareRecord>(shareSoql);

        if (shareRows && shareRows.length > 0) {
          const candidateGroupIds = shareRows
            .map((r) => r.UserOrGroupId)
            .filter((id) => id.startsWith('00G') || id.startsWith('00E'));

          // Check Direct User Shares
          const directUserShares = shareRows.filter((r) => r.UserOrGroupId === targetUser.id);
          for (const row of directUserShares) {
            const rawAccessLevel = String(row[shareSchema.accessLevelField] || row.AccessLevel || 'Read');
            const rowCause = shareSchema.hasRowCause ? String(row.RowCause || 'Manual') : 'Manual';
            const sourceType: ProvenanceSourceType =
              rowCause === 'Rule'
                ? 'SHARE_RULE'
                : rowCause === 'Manual'
                ? 'SHARE_MANUAL'
                : rowCause.includes('Team')
                ? 'SHARE_TEAM'
                : rowCause.includes('Apex')
                ? 'SHARE_APEX'
                : 'SHARE_ROW';

            provenanceGrants.push({
              sourceType,
              accessLevel: rawAccessLevel,
              label: `Direct Share (${rowCause})`,
              chain: [
                `Share Table: ${shareSchema.shareTable}`,
                `User: ${targetUser.name} (${targetUser.id})`,
                `RowCause: ${rowCause}`,
                `Access Level: ${rawAccessLevel}`,
              ],
              stage: 4,
            });

            findings.push({
              type: 'share_row',
              label: `Direct Share (${rowCause})`,
              accessLevel: rawAccessLevel,
              rowCause,
              source: `${shareSchema.shareTable}.${shareSchema.accessLevelField}`,
              status: 'confirmed',
              stage: 4,
            });

            evidence.push({
              id: `share-row-${row.Id}`,
              category: 'sharing',
              status: 'confirmed',
              title: `Direct Share Row: ${rowCause}`,
              explanation: `Found explicit share record in ${shareSchema.shareTable} granting ${rawAccessLevel} access directly to user ${targetUser.name} (evaluated via field ${shareSchema.accessLevelField}).`,
              source: shareSchema.shareTable,
              retrievedAt: new Date().toISOString(),
              targetUserId: targetUser.id,
              recordId,
            });
          }

          // Check Group / Role Shares (including Queues and Roles)
          if (candidateGroupIds.length > 0) {
            try {
              const groupDetails = await resolveGroupMemberships(candidateGroupIds, targetUser);

              for (const row of shareRows) {
                const matchedGroup = groupDetails.get(row.UserOrGroupId);
                if (matchedGroup && matchedGroup.isMember) {
                  const rawAccessLevel = String(row[shareSchema.accessLevelField] || row.AccessLevel || 'Read');
                  const rowCause = shareSchema.hasRowCause ? String(row.RowCause || 'Manual') : 'Manual';

                  const isRole =
                    matchedGroup.type === 'Role' ||
                    matchedGroup.type === 'RoleAndSubordinates' ||
                    matchedGroup.type === 'RoleAndSubordinatesInternal';

                  let sourceType: ProvenanceSourceType = 'SHARE_ROW';
                  if (isRole) {
                    sourceType = 'ROLE_HIERARCHY';
                  } else if (rowCause.includes('Rule')) {
                    sourceType = 'SHARE_RULE';
                  } else if (rowCause.includes('Manual')) {
                    sourceType = 'SHARE_MANUAL';
                  }

                  let findingType: 'role' | 'group' = isRole ? 'role' : 'group';
                  let label = `Group Share: ${matchedGroup.name} (${rowCause})`;
                  if (matchedGroup.type.startsWith('RoleAndSubordinates')) {
                    label = `Role & Subordinates Share: ${matchedGroup.name} (${rowCause})`;
                  } else if (matchedGroup.type === 'Role') {
                    label = `Role Share: ${matchedGroup.name} (${rowCause})`;
                  } else if (matchedGroup.type === 'Queue') {
                    label = `Queue Share: ${matchedGroup.name} (${rowCause})`;
                  }

                  provenanceGrants.push({
                    sourceType,
                    accessLevel: rawAccessLevel,
                    label,
                    chain: [
                      `Share Table: ${shareSchema.shareTable}`,
                      ...matchedGroup.path,
                      `RowCause: ${rowCause}`,
                      `Access Level: ${rawAccessLevel}`,
                    ],
                    stage: 4,
                  });

                  findings.push({
                    type: findingType,
                    label,
                    accessLevel: rawAccessLevel,
                    rowCause,
                    path: matchedGroup.path,
                    source: `${shareSchema.shareTable} -> Group (${matchedGroup.type})`,
                    status: 'supported',
                    stage: 4,
                  });

                  evidence.push({
                    id: `share-group-${row.Id}`,
                    category: 'sharing',
                    status: 'supported',
                    title: `Access via ${matchedGroup.type}: ${matchedGroup.name}`,
                    explanation: `Share row grants ${rawAccessLevel} access to ${matchedGroup.type} "${matchedGroup.name}" (${row.UserOrGroupId}) via ${shareSchema.accessLevelField} (RowCause: ${rowCause}). Target user ${targetUser.name} is confirmed a member via path: ${matchedGroup.path.join(' -> ')}.`,
                    source: `${shareSchema.shareTable} & Group / GroupMember`,
                    retrievedAt: new Date().toISOString(),
                    targetUserId: targetUser.id,
                    recordId,
                  });
                }
              }
            } catch (grpErr) {
              warnings.push(`Group/Role membership resolution partial: ${grpErr instanceof Error ? grpErr.message : String(grpErr)}`);
            }
          }
        } else {
          evidence.push({
            id: `share-table-empty-${recordId}`,
            category: 'sharing',
            status: 'supported',
            title: `No Explicit Share Rows in ${shareSchema.shareTable}`,
            explanation: `Queried ${shareSchema.shareTable} (matching foreign key ${shareSchema.fkField} and access field ${shareSchema.accessLevelField}) but found 0 share records. Access may be governed by OWD, Role Hierarchy, Implicit sharing, or System permissions.`,
            source: shareSchema.shareTable,
            retrievedAt: new Date().toISOString(),
            targetUserId: targetUser.id,
            recordId,
          });
        }
      } catch (shareErr: unknown) {
        const errorMsg = shareErr instanceof Error ? shareErr.message : String(shareErr);
        warnings.push(`Share table query error (${shareSchema.shareTable}): ${errorMsg}`);
      }
    }
  }

  // Inspect Role Hierarchy Traversal above record owner (Manager Access)
  if (ownerId && ownerId.startsWith('005') && ownerId !== targetUser.id && targetUser.userRoleId) {
    try {
      const roleResult = await evaluateRoleHierarchy(ownerId, targetUser.userRoleId, targetUser.userRoleName || 'Target Role');
      if (roleResult && roleResult.isAncestor) {
        provenanceGrants.push({
          sourceType: 'ROLE_HIERARCHY',
          accessLevel: 'Read/Edit',
          label: 'Inherited via Role Hierarchy',
          chain: [
            `Target User Role: ${targetUser.userRoleName || 'Target Role'}`,
            ...roleResult.path,
            `Subordinate Owner Role: ${roleResult.ownerRoleName}`,
          ],
          stage: 4,
        });

        findings.push({
          type: 'hierarchy',
          label: 'Inherited via Role Hierarchy',
          accessLevel: 'Read/Edit',
          path: roleResult.path,
          source: 'UserRole Hierarchy',
          status: 'supported',
          stage: 4,
        });

        evidence.push({
          id: `share-role-hierarchy-${recordId}`,
          category: 'sharing',
          status: 'supported',
          title: 'Role Hierarchy Access Inherited',
          explanation: `Target user holds role "${targetUser.userRoleName}", which is an ancestor/manager of record owner's role "${roleResult.ownerRoleName}". In Salesforce, role hierarchy automatically grants managers access to records owned by subordinates.`,
          source: 'UserRole Hierarchy',
          retrievedAt: new Date().toISOString(),
          targetUserId: targetUser.id,
          recordId,
        });
      }
    } catch (roleErr) {
      warnings.push(`Role hierarchy inspection: ${roleErr instanceof Error ? roleErr.message : String(roleErr)}`);
    }
  }

  // =========================================================================
  // STAGE 5: Implicit Child Sharing (Case, Opportunity, Contact -> Account)
  // =========================================================================
  if (['Case', 'Opportunity', 'Contact'].includes(objectApiName)) {
    let accountId = recordAccountId;
    if (!accountId) {
      try {
        const parentQuery = `SELECT Id, AccountId FROM ${objectApiName} WHERE Id = '${recordId}' LIMIT 1`;
        const pRecs = await sfApi.query<{ Id: string; AccountId?: string }>(parentQuery);
        if (pRecs && pRecs.length > 0 && pRecs[0].AccountId) {
          accountId = pRecs[0].AccountId;
        }
      } catch {
        // Soft fail
      }
    }

    if (accountId) {
      try {
        const accAccessQuery = `
          SELECT RecordId, HasReadAccess, HasEditAccess, MaxAccessLevel
          FROM UserRecordAccess
          WHERE UserId = '${targetUser.id}' AND RecordId = '${accountId}'
          LIMIT 1
        `;
        const accAccess = await sfApi.query<{
          RecordId: string;
          HasReadAccess: boolean;
          HasEditAccess: boolean;
          MaxAccessLevel: string;
        }>(accAccessQuery);

        if (accAccess && accAccess.length > 0 && accAccess[0].HasReadAccess) {
          // Check AccountTeamMember for child overrides
          let teamChildAccess: string | undefined;
          try {
            const teamQuery = `
              SELECT Id, CaseAccessLevel, OpportunityAccessLevel
              FROM AccountTeamMember
              WHERE AccountId = '${accountId}' AND UserId = '${targetUser.id}'
              LIMIT 1
            `;
            const teamRows = await sfApi.query<Record<string, unknown>>(teamQuery);
            if (teamRows && teamRows.length > 0) {
              if (objectApiName === 'Case' && teamRows[0].CaseAccessLevel) {
                teamChildAccess = String(teamRows[0].CaseAccessLevel);
              } else if (objectApiName === 'Opportunity' && teamRows[0].OpportunityAccessLevel) {
                teamChildAccess = String(teamRows[0].OpportunityAccessLevel);
              }
            }
          } catch {
            // Soft fail AccountTeamMember check
          }

          const effectiveChildAccess = teamChildAccess || 'Read';
          const grant: ProvenanceGrant = {
            sourceType: 'IMPLICIT_CHILD',
            accessLevel: effectiveChildAccess,
            label: 'Implicit Child Sharing (via Parent Account)',
            entityId: accountId,
            chain: [
              `User: ${targetUser.name} (${targetUser.id})`,
              `Parent Account Access: ${accAccess[0].HasEditAccess ? 'Read/Write' : 'Read'} (${accountId})`,
              `Implicit Child Cascade: ${effectiveChildAccess} on ${objectApiName} (${recordId})${
                teamChildAccess ? ' [Account Team Override]' : ''
              }`,
            ],
            stage: 5,
          };
          provenanceGrants.push(grant);

          findings.push({
            type: 'implicit_child',
            label: `Implicit Child Sharing via Parent Account (${accountId})`,
            accessLevel: effectiveChildAccess,
            rowCause: 'ImplicitChild',
            source: 'Parent Account -> Implicit Child Sharing',
            status: 'confirmed',
            stage: 5,
            details: {
              parentAccountId: accountId,
              accountAccessLevel: accAccess[0].MaxAccessLevel,
              teamOverride: teamChildAccess || null,
            },
          });

          evidence.push({
            id: `stage5-implicit-child-${recordId}`,
            category: 'sharing',
            status: 'confirmed',
            title: 'Implicit Child Sharing via Parent Account',
            explanation: `In Salesforce, active Read or Edit access to parent Account (${accountId}) automatically cascades as Read access to child ${objectApiName} records. ${
              teamChildAccess
                ? `Account Team grants override access: ${teamChildAccess}.`
                : 'Standard cascade rule applies (Read only).'
            }`,
            source: 'Salesforce Core Architecture (ImplicitChild)',
            retrievedAt: new Date().toISOString(),
            targetUserId: targetUser.id,
            recordId,
            details: {
              parentAccountId: accountId,
              accountAccessLevel: accAccess[0].MaxAccessLevel,
              teamOverride: teamChildAccess || null,
            },
          });
        }
      } catch (impChildErr) {
        warnings.push(`Implicit child check: ${impChildErr instanceof Error ? impChildErr.message : String(impChildErr)}`);
      }
    }
  }

  // =========================================================================
  // STAGE 6: Implicit Parent Sharing (Account -> Child Case/Opp/Contact)
  // =========================================================================
  if (objectApiName === 'Account') {
    try {
      const [cases, opps, contacts] = await Promise.all([
        sfApi.query<{ Id: string }>(`SELECT Id FROM Case WHERE AccountId = '${recordId}' LIMIT 3`).catch(() => []),
        sfApi.query<{ Id: string }>(`SELECT Id FROM Opportunity WHERE AccountId = '${recordId}' LIMIT 3`).catch(() => []),
        sfApi.query<{ Id: string }>(`SELECT Id FROM Contact WHERE AccountId = '${recordId}' LIMIT 3`).catch(() => []),
      ]);

      const candidateChildren: Array<{ id: string; type: string }> = [
        ...cases.map((c) => ({ id: c.Id, type: 'Case' })),
        ...opps.map((o) => ({ id: o.Id, type: 'Opportunity' })),
        ...contacts.map((ct) => ({ id: ct.Id, type: 'Contact' })),
      ];

      if (candidateChildren.length > 0) {
        const idList = candidateChildren.map((c) => `'${c.id}'`).join(',');
        const childAccessQuery = `
          SELECT RecordId, HasReadAccess
          FROM UserRecordAccess
          WHERE UserId = '${targetUser.id}' AND RecordId IN (${idList})
        `;
        const childAccessRows = await sfApi.query<{ RecordId: string; HasReadAccess: boolean }>(childAccessQuery);
        const accessibleChild = childAccessRows.find((r) => r.HasReadAccess);

        if (accessibleChild) {
          const match = candidateChildren.find((c) => c.id === accessibleChild.RecordId);
          const childType = match ? match.type : 'Child Record';
          const childId = accessibleChild.RecordId;

          const grant: ProvenanceGrant = {
            sourceType: 'IMPLICIT_PARENT',
            accessLevel: 'Read',
            label: `Implicit Parent Sharing (from Child ${childType})`,
            entityId: childId,
            chain: [
              `User: ${targetUser.name} (${targetUser.id})`,
              `Child ${childType} Access: Read (${childId})`,
              `Implicit Parent Cascade: Read Only on Parent Account (${recordId})`,
            ],
            stage: 6,
          };
          provenanceGrants.push(grant);

          findings.push({
            type: 'implicit_parent',
            label: `Implicit Parent Sharing (from Child ${childType})`,
            accessLevel: 'Read',
            rowCause: 'ImplicitParent',
            source: `${childType} -> Implicit Parent Sharing`,
            status: 'confirmed',
            stage: 6,
            details: {
              childId,
              childType,
            },
          });

          evidence.push({
            id: `stage6-implicit-parent-${recordId}`,
            category: 'sharing',
            status: 'confirmed',
            title: `Implicit Parent Sharing from Child ${childType}`,
            explanation: `In Salesforce, having access to a child ${childType} (${childId}) automatically grants implicit baseline Read access to its parent Account without requiring an AccountShare record.`,
            source: 'Salesforce Core Architecture (ImplicitParent)',
            retrievedAt: new Date().toISOString(),
            targetUserId: targetUser.id,
            recordId,
            details: { childId, childType },
          });
        }
      }
    } catch (impParentErr) {
      warnings.push(`Implicit parent check: ${impParentErr instanceof Error ? impParentErr.message : String(impParentErr)}`);
    }
  }

  // =========================================================================
  // STAGE 7: Feature License / User Flag Caps
  // =========================================================================
  if (objectApiName === 'Campaign') {
    if (targetUser.userPermissionsMarketingUser === false) {
      provenanceBlockers.push({
        capability: 'Edit',
        reason: 'FEATURE_LICENSE_CAP',
        detail:
          'User lacks the "Marketing User" feature license on their User record. Campaign Edit is capped to Read even if Profile CRUD and Sharing rules grant Edit.',
      });

      evidence.push({
        id: `stage7-feature-license-campaign-${recordId}`,
        category: 'restriction',
        status: 'confirmed',
        title: 'Feature License Cap: Marketing User Missing',
        explanation:
          'In Salesforce, creating or editing Campaigns strictly requires the "Marketing User" checkbox on the User record. Even if Profile CRUD and record sharing grant Edit, user cannot edit Campaigns.',
        source: 'User.UserPermissionsMarketingUser',
        retrievedAt: new Date().toISOString(),
        targetUserId: targetUser.id,
        recordId,
      });
    }
  }

  // =========================================================================
  // Blockers Calculation & Grants Sorting
  // =========================================================================
  const ACCESS_LEVEL_WEIGHT: Record<string, number> = {
    All: 50,
    Full: 50,
    'Read/Write': 40,
    Edit: 40,
    Read: 30,
    'Read Only': 30,
    Inherited: 25,
    None: 10,
  };

  provenanceGrants.sort((a, b) => {
    const weightA = ACCESS_LEVEL_WEIGHT[a.accessLevel] || 0;
    const weightB = ACCESS_LEVEL_WEIGHT[b.accessLevel] || 0;
    if (weightB !== weightA) {
      return weightB - weightA;
    }
    return a.stage - b.stage;
  });

  const highestGrant = provenanceGrants[0];
  const hasEditGrant = provenanceGrants.some((g) =>
    ['All', 'Full', 'Read/Write', 'Edit'].includes(g.accessLevel)
  );

  if (objectPermissions) {
    if (objectPermissions.edit === false) {
      provenanceBlockers.push({
        capability: 'Edit',
        reason: 'OBJECT_CRUD_LACKING',
        detail: `Profile/Permission Set lacks Object-level Edit permission on ${objectApiName}.`,
      });
    } else if (objectPermissions.edit === true && !hasEditGrant) {
      provenanceBlockers.push({
        capability: 'Edit',
        reason: 'SHARING_CEILING',
        detail: `Object CRUD grants Edit (true), but highest record-level grant is Read (${
          highestGrant ? highestGrant.label : 'No Edit share found'
        }). Record sharing does not grant Edit.`,
      });
    }

    if (objectPermissions.delete === false) {
      const isOwner = ownerId === targetUser.id;
      if (!isOwner) {
        provenanceBlockers.push({
          capability: 'Delete',
          reason: 'OBJECT_CRUD_AND_OWNERSHIP',
          detail: `Profile/Permission Set lacks Object Delete (false) AND user is not Record Owner.`,
        });
      } else {
        provenanceBlockers.push({
          capability: 'Delete',
          reason: 'OBJECT_CRUD_LACKING',
          detail: `User is Record Owner, but Profile/Permission Set lacks Object Delete permission.`,
        });
      }
    }
  }

  if (userRecordAccess && userRecordAccess.read === false) {
    provenanceBlockers.push({
      capability: 'Read',
      reason: 'NO_SHARING_GRANT',
      detail: `Record is not shared with the user. OWD is ${
        internalSharingModel || 'Private'
      } and no matching Sharing Rule, Manual Share, Team Member, or Hierarchy path grants access.`,
    });
  }

  // Document Known Limitations (Restriction Rules & Dynamic Forms)
  evidence.push({
    id: `restriction-rule-note-${recordId}`,
    category: 'restriction',
    status: 'unavailable',
    title: 'Restriction Rules & UI Dynamic Forms',
    explanation:
      'Restriction Rules and Lightning Dynamic Forms / Component Visibility rules are evaluated at user runtime. Because ForceLens executes via the connected admin identity and does not impersonate the target user, UI filters cannot be guaranteed.',
    source: 'Salesforce Platform Security Architecture',
    retrievedAt: new Date().toISOString(),
    limitation: 'Simulating target user UI filter expressions requires session impersonation which is out of scope.',
  });

  return {
    findings,
    evidence,
    warnings,
    ownerId,
    recordName,
    recordTypeName,
    owd: internalSharingModel,
    provenanceGrants,
    provenanceBlockers,
  };
}

/**
 * Known parent relationship mappings for common standard master-detail / controlled child objects
 */
export const CONTROLLED_CHILD_MAP: Record<string, { parentObject: string; foreignKey: string }> = {
  OpportunityLineItem: { parentObject: 'Opportunity', foreignKey: 'OpportunityId' },
  CaseComment: { parentObject: 'Case', foreignKey: 'ParentId' },
  AccountContactRole: { parentObject: 'Account', foreignKey: 'AccountId' },
  OpportunityContactRole: { parentObject: 'Opportunity', foreignKey: 'OpportunityId' },
  CampaignMember: { parentObject: 'Campaign', foreignKey: 'CampaignId' },
  OrderItem: { parentObject: 'Order', foreignKey: 'OrderId' },
  QuoteLineItem: { parentObject: 'Quote', foreignKey: 'QuoteId' },
};

/**
 * Deep Traversal for ControlledByParent child records:
 * Resolves the parent record ID and inspects parent share table access for target user.
 */
export async function traverseParentSharing(
  childObjectApiName: string,
  childRecordId: string,
  targetUserId: string
): Promise<{
  parentObject: string;
  parentId: string;
  parentFinding?: SharingFinding;
  parentEvidence?: EvidenceItem;
} | null> {
  try {
    let parentObject = '';
    let fkField = '';

    const known = CONTROLLED_CHILD_MAP[childObjectApiName];
    if (known) {
      parentObject = known.parentObject;
      fkField = known.foreignKey;
    } else {
      const describe = await sfApi.describeSObject(childObjectApiName);
      if (describe && describe.fields) {
        const mdField =
          describe.fields.find(
            (f) =>
              (f.relationshipOrder !== undefined || f.cascadeDelete) &&
              f.referenceTo &&
              f.referenceTo.length > 0
          ) ||
          describe.fields.find(
            (f) => f.name.toLowerCase() === 'parentid' && f.referenceTo && f.referenceTo.length > 0
          );

        if (mdField && mdField.referenceTo && mdField.referenceTo[0]) {
          parentObject = mdField.referenceTo[0];
          fkField = mdField.name;
        }
      }
    }

    if (!parentObject || !fkField) return null;

    const childRec = await sfApi.query<Record<string, unknown>>(
      `SELECT Id, ${fkField} FROM ${childObjectApiName} WHERE Id = '${childRecordId}' LIMIT 1`
    );
    if (!childRec || childRec.length === 0 || !childRec[0][fkField]) return null;

    const parentId = String(childRec[0][fkField]);
    const parentSchema = await resolveShareTableSchema(parentObject);
    let parentAccessLevel = 'Inherited';
    let rowCause = 'Parent Master-Detail Rule';

    if (parentSchema) {
      try {
        const parentShareQuery = `
          SELECT Id, ${parentSchema.fkField}, UserOrGroupId, ${parentSchema.accessLevelField}${
          parentSchema.hasRowCause ? ', RowCause' : ''
        }
          FROM ${parentSchema.shareTable}
          WHERE ${parentSchema.fkField} = '${parentId}'
            AND (UserOrGroupId = '${targetUserId}' OR UserOrGroupId IN (SELECT GroupId FROM GroupMember WHERE UserOrGroupId = '${targetUserId}'))
          LIMIT 5
        `;
        const pRows = await sfApi.query<ShareRecord>(parentShareQuery);
        if (pRows && pRows.length > 0) {
          parentAccessLevel = String(
            pRows[0][parentSchema.accessLevelField] || pRows[0].AccessLevel || 'Read'
          );
          rowCause = pRows[0].RowCause || 'Parent Share Rule';
        }
      } catch {
        // Soft fail parent share row query
      }
    }

    const parentFinding: SharingFinding = {
      type: 'special',
      label: `Master-Detail Inheritance from ${parentObject}`,
      accessLevel: parentAccessLevel,
      rowCause,
      source: `${parentObject}Share -> ${childObjectApiName}`,
      path: [
        `Child: ${childObjectApiName} (${childRecordId})`,
        `Parent: ${parentObject} (${parentId})`,
      ],
      status: 'confirmed',
    };

    const parentEvidence: EvidenceItem = {
      id: `share-parent-${childRecordId}`,
      category: 'sharing',
      status: 'confirmed',
      title: `Master-Detail Deep Traversal: Parent ${parentObject}`,
      explanation: `${childObjectApiName} is ControlledByParent. Traversed foreign key ${fkField} to parent ${parentObject} (${parentId}). Parent sharing confirms access level: ${parentAccessLevel}.`,
      source: `${parentObject}Share`,
      retrievedAt: new Date().toISOString(),
      targetUserId,
      recordId: childRecordId,
      details: {
        parentObject,
        parentId,
        foreignKeyField: fkField,
        parentAccessLevel,
      },
    };

    return {
      parentObject,
      parentId,
      parentFinding,
      parentEvidence,
    };
  } catch {
    return null;
  }
}

/**
 * Checks OWD baseline via EntityDefinition query
 */
async function checkOwdBaseline(objectApiName: string): Promise<{ internalSharingModel: string; externalSharingModel?: string } | null> {
  try {
    const soql = `
      SELECT QualifiedApiName, InternalSharingModel, ExternalSharingModel
      FROM EntityDefinition
      WHERE QualifiedApiName = '${objectApiName}'
      LIMIT 1
    `;
    const res = await sfApi.query<{ QualifiedApiName: string; InternalSharingModel: string; ExternalSharingModel?: string }>(soql);
    if (res && res.length > 0 && res[0].InternalSharingModel) {
      return {
        internalSharingModel: res[0].InternalSharingModel,
        externalSharingModel: res[0].ExternalSharingModel,
      };
    }
    return null;
  } catch {
    return null;
  }
}

let cachedRoleMap: Map<string, { name: string; parentRoleId?: string }> | null = null;

export function clearRoleHierarchyCache(): void {
  cachedRoleMap = null;
}

export async function getRoleHierarchyMap(): Promise<Map<string, { name: string; parentRoleId?: string }>> {
  if (cachedRoleMap) return cachedRoleMap;
  try {
    const rolesQuery = `
      SELECT Id, Name, ParentRoleId
      FROM UserRole
      LIMIT 1000
    `;
    const roles = await sfApi.query<{ Id: string; Name: string; ParentRoleId?: string }>(rolesQuery);
    const roleMap = new Map<string, { name: string; parentRoleId?: string }>();
    for (const r of roles) {
      roleMap.set(r.Id, { name: r.Name, parentRoleId: r.ParentRoleId });
    }
    cachedRoleMap = roleMap;
    return roleMap;
  } catch {
    return new Map();
  }
}

export async function getAncestorRoleIds(
  userRoleId?: string
): Promise<{ ancestorIds: string[]; roleChain: string[] }> {
  if (!userRoleId) return { ancestorIds: [], roleChain: [] };

  const roleMap = await getRoleHierarchyMap();
  const ancestorIds: string[] = [userRoleId];
  const roleChain: string[] = [];
  const visited = new Set<string>();

  let currentId: string | undefined = userRoleId;
  const startNode = roleMap.get(userRoleId);
  if (startNode) {
    roleChain.push(startNode.name);
  }

  while (currentId && !visited.has(currentId) && visited.size < 50) {
    visited.add(currentId);
    const node = roleMap.get(currentId);
    if (!node || !node.parentRoleId) break;

    ancestorIds.push(node.parentRoleId);
    const parentNode = roleMap.get(node.parentRoleId);
    if (parentNode) {
      roleChain.push(parentNode.name);
    }
    currentId = node.parentRoleId;
  }

  return { ancestorIds, roleChain };
}

async function checkRoleIsSubordinate(
  subordinateRoleId: string,
  ancestorRoleId: string
): Promise<{ isSubordinate: boolean; path: string[] }> {
  if (subordinateRoleId === ancestorRoleId) {
    return { isSubordinate: true, path: [] };
  }

  const roleMap = await getRoleHierarchyMap();
  let currentId: string | undefined = subordinateRoleId;
  const visited = new Set<string>();
  const reversedPath: string[] = [];

  const subNode = roleMap.get(subordinateRoleId);
  if (subNode) {
    reversedPath.push(subNode.name);
  }

  while (currentId && !visited.has(currentId) && visited.size < 50) {
    visited.add(currentId);
    const node = roleMap.get(currentId);
    if (!node || !node.parentRoleId) break;

    const parentNode = roleMap.get(node.parentRoleId);
    const parentName = parentNode?.name || node.parentRoleId;
    reversedPath.push(parentName);

    if (node.parentRoleId === ancestorRoleId) {
      return {
        isSubordinate: true,
        path: reversedPath.reverse(),
      };
    }
    currentId = node.parentRoleId;
  }

  return { isSubordinate: false, path: [] };
}

/**
 * Evaluates whether target user's role is an ancestor of record owner's role in the hierarchy
 */
async function evaluateRoleHierarchy(
  ownerUserId: string,
  targetUserRoleId: string,
  targetUserRoleName: string
): Promise<{ isAncestor: boolean; ownerRoleName: string; path: string[] } | null> {
  try {
    const ownerQuery = `
      SELECT Id, UserRoleId, UserRole.Name
      FROM User
      WHERE Id = '${ownerUserId}'
      LIMIT 1
    `;
    const ownerRecs = await sfApi.query<{ Id: string; UserRoleId?: string; UserRole?: { Name: string } }>(ownerQuery);
    if (!ownerRecs || ownerRecs.length === 0 || !ownerRecs[0].UserRoleId) {
      return null;
    }

    const ownerRoleId = ownerRecs[0].UserRoleId;
    const ownerRoleName = ownerRecs[0].UserRole?.Name || 'Owner Role';

    if (ownerRoleId === targetUserRoleId) {
      return {
        isAncestor: false,
        ownerRoleName,
        path: [ownerRoleName],
      };
    }

    const roleMap = await getRoleHierarchyMap();
    let currentId: string | undefined = ownerRoleId;
    const visited = new Set<string>();
    const path: string[] = [ownerRoleName];
    let isAncestor = false;

    while (currentId && !visited.has(currentId) && visited.size < 50) {
      visited.add(currentId);
      const node = roleMap.get(currentId);
      if (!node || !node.parentRoleId) break;

      const parentNode = roleMap.get(node.parentRoleId);
      const parentName = parentNode?.name || node.parentRoleId;
      path.push(parentName);

      if (node.parentRoleId === targetUserRoleId) {
        isAncestor = true;
        break;
      }
      currentId = node.parentRoleId;
    }

    return {
      isAncestor,
      ownerRoleName,
      path: isAncestor ? path.reverse() : path,
    };
  } catch {
    return null;
  }
}

/**
 * Resolves group and role membership recursively with cycle prevention and depth limit.
 * Explicitly supports:
 * - Direct Role Groups (Type = 'Role', RelatedId = UserRole.Id)
 * - Role & Subordinates Groups (Type = 'RoleAndSubordinates', RelatedId = UserRole.Id)
 * - Role & Subordinates Internal Groups (Type = 'RoleAndSubordinatesInternal', RelatedId = UserRole.Id, Standard User)
 * - Queues (Type = 'Queue') containing users OR role groups
 * - Public Groups (Type = 'Regular') containing users, nested groups, or role groups
 * - Organization Groups (Type = 'Organization')
 */
export async function resolveGroupMemberships(
  groupIds: string[],
  targetUser: TargetUser | GroupMembershipTarget,
  maxDepth = 3,
  visitedGroupIds = new Set<string>()
): Promise<Map<string, ResolvedGroupMembership>> {
  const result = new Map<string, ResolvedGroupMembership>();
  if (groupIds.length === 0) return result;

  // Cycle prevention: filter out groups already visited in this resolution chain
  const unvisitedIds = groupIds.filter((id) => !visitedGroupIds.has(id));
  if (unvisitedIds.length === 0) return result;
  for (const id of unvisitedIds) {
    visitedGroupIds.add(id);
  }

  const idList = unvisitedIds.map((id) => `'${id}'`).join(',');
  const groupQuery = `
    SELECT Id, Name, DeveloperName, Type, RelatedId
    FROM Group
    WHERE Id IN (${idList})
  `;
  const groups = await sfApi.query<GroupRecord>(groupQuery);
  for (const g of groups) {
    result.set(g.Id, {
      id: g.Id,
      name: g.Name || g.DeveloperName || g.Id,
      type: g.Type || 'Regular',
      isMember: false,
      path: [],
      relatedId: g.RelatedId,
    });
  }

  // Pre-fetch target user's ancestor role IDs for Role & RoleAndSubordinates evaluation
  let ancestorRoleIds: string[] = [];
  if (targetUser.userRoleId) {
    const roleInfo = await getAncestorRoleIds(targetUser.userRoleId);
    ancestorRoleIds = roleInfo.ancestorIds;
  }

  const isStandardUser =
    !('userType' in targetUser) || !targetUser.userType || targetUser.userType === 'Standard';

  // 1. Evaluate Direct Role & Organization Group Membership
  // Note: Salesforce NEVER creates rows in GroupMember for Role or RoleAndSubordinates groups.
  // Membership is evaluated dynamically via User.UserRoleId == Group.RelatedId or ancestor role inclusion.
  for (const g of groups) {
    const entry = result.get(g.Id);
    if (!entry) continue;

    if (g.Type === 'Role' && targetUser.userRoleId && g.RelatedId === targetUser.userRoleId) {
      entry.isMember = true;
      entry.path = [`Role: ${entry.name}`, targetUser.name || targetUser.id];
    } else if (g.Type === 'RoleAndSubordinates' && targetUser.userRoleId) {
      if (g.RelatedId === targetUser.userRoleId) {
        entry.isMember = true;
        entry.path = [`Role & Subordinates: ${entry.name}`, targetUser.name || targetUser.id];
      } else if (g.RelatedId && ancestorRoleIds.includes(g.RelatedId)) {
        const subCheck = await checkRoleIsSubordinate(targetUser.userRoleId, g.RelatedId);
        if (subCheck.isSubordinate) {
          entry.isMember = true;
          const displayRoleChain = subCheck.path.filter((name) => name !== entry.name);
          entry.path = [`Role & Subordinates: ${entry.name}`, ...displayRoleChain, targetUser.name || targetUser.id];
        }
      }
    } else if (g.Type === 'RoleAndSubordinatesInternal' && targetUser.userRoleId) {
      if (isStandardUser) {
        if (g.RelatedId === targetUser.userRoleId) {
          entry.isMember = true;
          entry.path = [`Role & Subordinates Internal: ${entry.name}`, targetUser.name || targetUser.id];
        } else if (g.RelatedId && ancestorRoleIds.includes(g.RelatedId)) {
          const subCheck = await checkRoleIsSubordinate(targetUser.userRoleId, g.RelatedId);
          if (subCheck.isSubordinate) {
            entry.isMember = true;
            const displayRoleChain = subCheck.path.filter((name) => name !== entry.name);
            entry.path = [`Role & Subordinates Internal: ${entry.name}`, ...displayRoleChain, targetUser.name || targetUser.id];
          }
        }
      }
    } else if (g.Type === 'Organization') {
      entry.isMember = true;
      entry.path = [entry.name || 'All Internal Users', targetUser.name || targetUser.id];
    }
  }

  // 2. Query GroupMember for Container Groups (Queues, Public Groups)
  const containerGroupIds = groups
    .filter(
      (g) =>
        g.Type === 'Queue' ||
        g.Type === 'Regular' ||
        !['Role', 'RoleAndSubordinates', 'RoleAndSubordinatesInternal', 'Organization'].includes(g.Type)
    )
    .map((g) => `'${g.Id}'`);

  if (containerGroupIds.length > 0) {
    const memberQuery = `
      SELECT Id, GroupId, UserOrGroupId
      FROM GroupMember
      WHERE GroupId IN (${containerGroupIds.join(',')})
    `;
    const members = await sfApi.query<GroupMemberRecord>(memberQuery);

    const nestedGroupIds: string[] = [];

    for (const m of members || []) {
      if (!m || !m.UserOrGroupId) continue;

      if (m.UserOrGroupId === targetUser.id) {
        const g = result.get(m.GroupId);
        if (g && !g.isMember) {
          g.isMember = true;
          const prefix = g.type === 'Queue' ? 'Queue: ' : g.type === 'Regular' ? 'Group: ' : '';
          g.path = [`${prefix}${g.name}`, targetUser.name || targetUser.id];
        }
      } else if (m.UserOrGroupId.startsWith('00G') && maxDepth > 0) {
        nestedGroupIds.push(m.UserOrGroupId);
      }
    }

    // 3. Recursively resolve nested groups (nested Public Groups, Queues, OR Role Groups!)
    if (nestedGroupIds.length > 0 && maxDepth > 0) {
      try {
        const nestedResults = await resolveGroupMemberships(
          nestedGroupIds,
          targetUser,
          maxDepth - 1,
          visitedGroupIds
        );
        for (const m of members || []) {
          if (m && m.UserOrGroupId && m.UserOrGroupId.startsWith('00G')) {
            const nested = nestedResults.get(m.UserOrGroupId);
            if (nested && nested.isMember) {
              const g = result.get(m.GroupId);
              if (g && !g.isMember) {
                g.isMember = true;
                const prefix = g.type === 'Queue' ? 'Queue: ' : g.type === 'Regular' ? 'Group: ' : '';
                g.path = [`${prefix}${g.name}`, ...nested.path];
              }
            }
          }
        }
      } catch {
        // Soft fail nested recursion
      }
    }
  }

  return result;
}

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { analyzeSharingEvidence, clearRoleHierarchyCache } from '../src/analyzers/sharing-evidence';
import { sfApi } from '../src/salesforce/api-client';
import { TargetUser, ObjectCRUDPermissions, RecordAccessFlags } from '../src/types';

describe('7-Stage Access Provenance Engine', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearRoleHierarchyCache();
  });

  const baseUser: TargetUser = {
    id: '005User00001',
    name: 'Tamara Budinski',
    username: 'tamara@acme.com',
    isActive: true,
    profileId: '00eProfile001',
    profileName: 'Standard User',
    userRoleId: '00ERole001',
    userRoleName: 'Support Agent',
    userType: 'Standard',
  };

  const fullCrud: ObjectCRUDPermissions = {
    read: true,
    create: true,
    edit: true,
    delete: true,
    viewAll: false,
    modifyAll: false,
  };

  const readOnlyCrud: ObjectCRUDPermissions = {
    read: true,
    create: false,
    edit: false,
    delete: false,
    viewAll: false,
    modifyAll: false,
  };

  const readAccess: RecordAccessFlags = {
    read: true,
    edit: false,
    delete: false,
    transfer: false,
    maxAccessLevel: 'Read',
  };

  const editAccess: RecordAccessFlags = {
    read: true,
    edit: true,
    delete: false,
    transfer: false,
    maxAccessLevel: 'Edit',
  };

  it('Stage 1: detects ViewAllData / ModifyAllData administrative bypasses', async () => {
    const adminUser: TargetUser = {
      ...baseUser,
      profileName: 'System Administrator',
    };

    const sysAdminCrud: ObjectCRUDPermissions = {
      read: true,
      create: true,
      edit: true,
      delete: true,
      viewAll: true,
      modifyAll: true,
    };

    // Composite mock returning empty share/owd/record
    vi.spyOn(sfApi, 'composite').mockResolvedValue([
      { body: { InternalSharingModel: 'Private' }, httpStatusCode: 200, referenceId: 'owdQuery' },
      { body: { OwnerId: '005OtherUser', Id: '500Case001' }, httpStatusCode: 200, referenceId: 'recordQuery' },
      { body: { totalSize: 0, records: [] }, httpStatusCode: 200, referenceId: 'shareQuery' },
    ]);

    const result = await analyzeSharingEvidence(
      adminUser,
      '500Case001',
      'Case',
      undefined,
      sysAdminCrud,
      { read: true, edit: true, delete: true, transfer: true, maxAccessLevel: 'All' }
    );

    const modifyAllGrant = result.provenanceGrants.find((g) => g.sourceType === 'MODIFY_ALL');
    expect(modifyAllGrant).toBeDefined();
    expect(modifyAllGrant?.accessLevel).toBe('All');
    expect(modifyAllGrant?.stage).toBe(1);
  });

  it('Stage 2: detects Organization-Wide Defaults (Public Read Only / Public Read Write)', async () => {
    vi.spyOn(sfApi, 'composite').mockResolvedValue([
      { body: { InternalSharingModel: 'Read' }, httpStatusCode: 200, referenceId: 'owdQuery' },
      { body: { OwnerId: '005OtherUser', Id: '500Case002' }, httpStatusCode: 200, referenceId: 'recordQuery' },
      { body: { totalSize: 0, records: [] }, httpStatusCode: 200, referenceId: 'shareQuery' },
    ]);

    const result = await analyzeSharingEvidence(
      baseUser,
      '500Case002',
      'Case',
      undefined,
      fullCrud,
      readAccess
    );

    expect(result.owd).toBe('Read');
    const owdGrant = result.provenanceGrants.find((g) => g.sourceType === 'OWD');
    expect(owdGrant).toBeDefined();
    expect(owdGrant?.accessLevel).toBe('Read');
    expect(owdGrant?.stage).toBe(2);
  });

  it('Stage 3: resolves Direct Record Ownership', async () => {
    vi.spyOn(sfApi, 'composite').mockResolvedValue([
      { body: { InternalSharingModel: 'Private' }, httpStatusCode: 200, referenceId: 'owdQuery' },
      { body: { OwnerId: baseUser.id, Id: '500Case003' }, httpStatusCode: 200, referenceId: 'recordQuery' },
      { body: { totalSize: 0, records: [] }, httpStatusCode: 200, referenceId: 'shareQuery' },
    ]);

    const result = await analyzeSharingEvidence(
      baseUser,
      '500Case003',
      'Case',
      undefined,
      fullCrud,
      editAccess
    );

    const ownerGrant = result.provenanceGrants.find((g) => g.sourceType === 'OWNER');
    expect(ownerGrant).toBeDefined();
    expect(ownerGrant?.accessLevel).toBe('All');
    expect(ownerGrant?.stage).toBe(3);
  });

  it('Stage 4: resolves RoleAndSubordinatesInternal only for Standard internal users', async () => {
    vi.spyOn(sfApi, 'composite').mockResolvedValue([
      { body: { InternalSharingModel: 'Private' }, httpStatusCode: 200, referenceId: 'owdQuery' },
      { body: { OwnerId: '005OtherUser', Id: '500Case004' }, httpStatusCode: 200, referenceId: 'recordQuery' },
      {
        body: {
          totalSize: 1,
          records: [
            {
              Id: '00SShare01',
              UserOrGroupId: '00GRoleSubInternal',
              CaseAccessLevel: 'Read',
              RowCause: 'Rule',
            },
          ],
        },
        httpStatusCode: 200,
        referenceId: 'shareQuery',
      },
    ]);

    vi.spyOn(sfApi, 'query').mockImplementation(async (q: string) => {
      if (q.includes('FROM Group') && q.includes('00GRoleSubInternal')) {
        return [
          {
            Id: '00GRoleSubInternal',
            Name: 'Support Executive and Subordinates Internal',
            Type: 'RoleAndSubordinatesInternal',
            RelatedId: '00EAncestorRole',
          },
        ] as any;
      }
      if (q.includes('FROM UserRole')) {
        return [
          { Id: '00EAncestorRole', Name: 'Support Executive', ParentRoleId: undefined },
          { Id: '00ERole001', Name: 'Support Agent', ParentRoleId: '00EAncestorRole' },
        ] as any;
      }
      return [] as any;
    });

    const result = await analyzeSharingEvidence(
      baseUser,
      '500Case004',
      'Case',
      undefined,
      fullCrud,
      readAccess
    );

    const roleGrant = result.provenanceGrants.find((g) => g.sourceType === 'ROLE_HIERARCHY');
    expect(roleGrant).toBeDefined();
    expect(roleGrant?.chain).toContain('Role And Subordinates (Internal): Support Executive and Subordinates Internal');
  });

  it('Stage 5: detects Implicit Child Sharing on Case via Parent Account', async () => {
    const parentAccountId = '001ParentAcct001';

    vi.spyOn(sfApi, 'composite').mockResolvedValue([
      { body: { InternalSharingModel: 'Private' }, httpStatusCode: 200, referenceId: 'owdQuery' },
      { body: { OwnerId: '005OtherUser', Id: '500Case005', AccountId: parentAccountId }, httpStatusCode: 200, referenceId: 'recordQuery' },
      { body: { totalSize: 0, records: [] }, httpStatusCode: 200, referenceId: 'shareQuery' },
    ]);

    vi.spyOn(sfApi, 'query').mockImplementation(async (q: string) => {
      if (q.includes('FROM UserRecordAccess') && q.includes(parentAccountId)) {
        return [
          {
            RecordId: parentAccountId,
            HasReadAccess: true,
            HasEditAccess: true,
            MaxAccessLevel: 'Edit',
          },
        ] as any;
      }
      return [] as any;
    });

    const result = await analyzeSharingEvidence(
      baseUser,
      '500Case005',
      'Case',
      undefined,
      fullCrud,
      readAccess
    );

    const childGrant = result.provenanceGrants.find((g) => g.sourceType === 'IMPLICIT_CHILD');
    expect(childGrant).toBeDefined();
    expect(childGrant?.accessLevel).toBe('Read');
    expect(childGrant?.entityId).toBe(parentAccountId);
    expect(childGrant?.chain[1]).toContain(parentAccountId);
  });

  it('Stage 6: detects Implicit Parent Sharing on Account from accessible Child Case', async () => {
    const accountRecordId = '001Account001';

    vi.spyOn(sfApi, 'composite').mockResolvedValue([
      { body: { InternalSharingModel: 'Private' }, httpStatusCode: 200, referenceId: 'owdQuery' },
      { body: { OwnerId: '005OtherUser', Id: accountRecordId }, httpStatusCode: 200, referenceId: 'recordQuery' },
      { body: { totalSize: 0, records: [] }, httpStatusCode: 200, referenceId: 'shareQuery' },
    ]);

    vi.spyOn(sfApi, 'query').mockImplementation(async (q: string) => {
      if (q.includes('FROM Case') && q.includes(accountRecordId)) {
        return [{ Id: '500ChildCase001' }] as any;
      }
      if (q.includes('FROM UserRecordAccess') && q.includes('500ChildCase001')) {
        return [
          {
            RecordId: '500ChildCase001',
            HasReadAccess: true,
            HasEditAccess: false,
            MaxAccessLevel: 'Read',
          },
        ] as any;
      }
      return [] as any;
    });

    const result = await analyzeSharingEvidence(
      baseUser,
      accountRecordId,
      'Account',
      undefined,
      fullCrud,
      readAccess
    );

    const parentGrant = result.provenanceGrants.find((g) => g.sourceType === 'IMPLICIT_PARENT');
    expect(parentGrant).toBeDefined();
    expect(parentGrant?.accessLevel).toBe('Read');
    expect(parentGrant?.chain).toContain('Child Case: 500ChildCase001 (HasReadAccess = true)');
  });

  it('Stage 7: detects Feature License caps (Campaign requires Marketing User flag)', async () => {
    const nonMarketingUser: TargetUser = {
      ...baseUser,
      userPermissionsMarketingUser: false,
    };

    vi.spyOn(sfApi, 'composite').mockResolvedValue([
      { body: { InternalSharingModel: 'Private' }, httpStatusCode: 200, referenceId: 'owdQuery' },
      { body: { OwnerId: nonMarketingUser.id, Id: '701Campaign001' }, httpStatusCode: 200, referenceId: 'recordQuery' },
      { body: { totalSize: 0, records: [] }, httpStatusCode: 200, referenceId: 'shareQuery' },
    ]);

    const result = await analyzeSharingEvidence(
      nonMarketingUser,
      '701Campaign001',
      'Campaign',
      undefined,
      fullCrud,
      readAccess
    );

    const marketingBlocker = result.provenanceBlockers.find(
      (b) => b.reason === 'FEATURE_LICENSE_CAP' && b.capability === 'Edit'
    );
    expect(marketingBlocker).toBeDefined();
    expect(marketingBlocker?.detail).toContain('Marketing User');
  });

  it('calculates SHARING_CEILING and OBJECT_CRUD_AND_OWNERSHIP blockers accurately', async () => {
    vi.spyOn(sfApi, 'composite').mockResolvedValue([
      { body: { InternalSharingModel: 'Private' }, httpStatusCode: 200, referenceId: 'owdQuery' },
      { body: { OwnerId: '005OtherUser', Id: '500Case008' }, httpStatusCode: 200, referenceId: 'recordQuery' },
      {
        body: {
          totalSize: 1,
          records: [
            {
              Id: '00SShare08',
              UserOrGroupId: baseUser.id,
              CaseAccessLevel: 'Read',
              RowCause: 'Manual',
            },
          ],
        },
        httpStatusCode: 200,
        referenceId: 'shareQuery',
      },
    ]);

    // User has Object Edit = true, but record access is Read
    const result = await analyzeSharingEvidence(
      baseUser,
      '500Case008',
      'Case',
      undefined,
      { ...readOnlyCrud, read: true, edit: true, delete: false },
      readAccess
    );

    // Blocker for Edit: SHARING_CEILING
    const editCeiling = result.provenanceBlockers.find(
      (b) => b.capability === 'Edit' && b.reason === 'SHARING_CEILING'
    );
    expect(editCeiling).toBeDefined();

    // Blocker for Delete: OBJECT_CRUD_AND_OWNERSHIP
    const deleteBlocker = result.provenanceBlockers.find(
      (b) => b.capability === 'Delete' && b.reason === 'OBJECT_CRUD_AND_OWNERSHIP'
    );
    expect(deleteBlocker).toBeDefined();
  });
});

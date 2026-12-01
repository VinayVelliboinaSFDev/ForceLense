import React, { useEffect, useState } from 'react';
import { AlertTriangle, GitBranch, SlidersHorizontal } from 'lucide-react';
import { OrgConnection, SalesforceRecordContext } from '../../../types';
import { sfApi } from '../../../salesforce/api-client';
import { detectObjectFromUrl } from '../../../content/record-detector';
import {
  ConstraintProfile,
  ExecutionResult,
  ParentDependencyNode,
  ParentHandlingMode,
  RecordBlueprint,
  ScanLayerProgress,
  SelfHealingAttempt,
  StudioSession,
  StudioStage,
  StudioTabId,
} from '../types/studio.types';
import {
  getStudioSessions,
  markSessionRolledBack,
} from '../store/studio-storage';
import { inspectObjectConstraints } from '../services/metadata-inspector';
import { buildDependencyGraph } from '../services/dependency-graph-builder';
import {
  seedBlueprintFromRecordId,
  synthesizeBlueprintWithAi,
  synthesizeDeterministicBlueprint,
} from '../services/constraint-synthesizer';
import {
  executeBlueprintWithHealing,
  rollbackStudioSession,
} from '../services/composite-executor';
import {
  getMockBlueprint,
  getMockConstraintProfile,
  getMockExecutionResult,
  MOCK_SCAN_LAYERS_COMPLETE,
  MOCK_STUDIO_SOBJECTS,
} from './mock/studio-mock-data';
import { SObjectOption, StudioHeaderBar } from './components/StudioHeaderBar';
import { MetadataScanBanner } from './components/MetadataScanBanner';
import { RecordBuilderTab } from './components/RecordBuilderTab';
import { RecordCreationFlowTab } from './components/RecordCreationFlowTab';
import { StudioActionFooter } from './components/StudioActionFooter';
import { SelfHealingLogDrawer } from './components/SelfHealingLogDrawer';

interface TestDataStudioWorkspaceProps {
  connection: OrgConnection | null;
  recordContext: SalesforceRecordContext | null;
  isMockMode: boolean;
}

export const TestDataStudioWorkspace: React.FC<TestDataStudioWorkspaceProps> = ({
  connection,
  recordContext,
  isMockMode,
}) => {
  const [stage, setStage] = useState<StudioStage>('IDLE');
  const [activeTab, setActiveTab] = useState<StudioTabId>('builder');

  const [objects, setObjects] = useState<SObjectOption[]>(MOCK_STUDIO_SOBJECTS);
  const [selectedObject, setSelectedObject] = useState<string>('');
  const [selectedRecordTypeId, setSelectedRecordTypeId] = useState<string>('012000000000000AAA');
  const [seedRecordId, setSeedRecordId] = useState<string>('');
  const [recordCount, setRecordCount] = useState<number>(1);
  const [parentMode, setParentMode] = useState<ParentHandlingMode>('AUTO_CREATE');
  const [enforceRulesAnyway, setEnforceRulesAnyway] = useState<boolean>(false);
  const [dryRun, setDryRun] = useState<boolean>(false);

  const [scanLayers, setScanLayers] = useState<ScanLayerProgress[]>([]);
  const [profile, setProfile] = useState<ConstraintProfile | null>(null);
  const [blueprint, setBlueprint] = useState<RecordBlueprint | null>(null);
  const [attempts, setAttempts] = useState<SelfHealingAttempt[]>([]);
  const [lastExecution, setLastExecution] = useState<ExecutionResult | null>(null);
  const [recentSessions, setRecentSessions] = useState<StudioSession[]>([]);
  const [studioError, setStudioError] = useState<string | null>(null);

  const [isSeeding, setIsSeeding] = useState(false);
  const [isRollingBack, setIsRollingBack] = useState(false);
  const [isLogDrawerOpen, setIsLogDrawerOpen] = useState(false);

  const orgId = connection?.orgId || (isMockMode ? '00Dxx0000001234EAA' : 'unknown_org');

  // Load SObject list & recent sessions when org connection changes
  useEffect(() => {
    if (isMockMode) {
      setObjects(MOCK_STUDIO_SOBJECTS);
      setRecentSessions([]);
      return;
    }

    if (connection) {
      sfApi
        .listSObjects()
        .then((list) => {
          const createable = list
            .filter((o) => o.createable && o.queryable)
            .sort((a, b) => a.label.localeCompare(b.label))
            .map((o) => ({ name: o.name, label: o.label, custom: o.custom }));
          if (createable.length > 0) setObjects(createable);
        })
        .catch(() => {
          // Keep default common objects if global describe fails
        });
    }

    getStudioSessions(orgId).then(setRecentSessions).catch(() => {});
  }, [connection?.orgId, isMockMode]);

  // Auto-select object & seed ID from active Salesforce record/URL context
  useEffect(() => {
    if (!selectedObject && recordContext) {
      const detectedObj =
        recordContext.objectApiName && !recordContext.objectApiName.startsWith('Unknown')
          ? recordContext.objectApiName
          : detectObjectFromUrl(recordContext.url) || '';
      if (detectedObj) {
        setSelectedObject(detectedObj);
      }
      if (recordContext.recordId) {
        setSeedRecordId(recordContext.recordId);
      }
    }
  }, [recordContext, selectedObject]);

  const runMetadataScan = async (
    objName: string,
    rtId?: string,
    forceRefresh = false
  ) => {
    if (!objName) return;
    setStudioError(null);
    setStage('SCANNING');
    setActiveTab('builder');
    setLastExecution(null);
    setAttempts([]);

    if (isMockMode) {
      setScanLayers(MOCK_SCAN_LAYERS_COMPLETE);
      const mockProf = getMockConstraintProfile(objName);
      const mockBp = getMockBlueprint(objName);
      setProfile(mockProf);
      setSelectedRecordTypeId(mockProf.recordTypeId);
      setBlueprint(mockBp);
      setStage('BLUEPRINT_READY');
      return;
    }

    try {
      const inspected = await inspectObjectConstraints({
        orgId,
        objectApiName: objName,
        recordTypeId: rtId,
        forceRefresh,
        onProgress: (layers) => setScanLayers(layers),
      });
      setProfile(inspected);
      setSelectedRecordTypeId(inspected.recordTypeId);

      const parentNodes = buildDependencyGraph(inspected, parentMode);
      const synthesized = await synthesizeBlueprintWithAi(inspected, {
        parentMode,
        enforceRulesAnyway,
      });
      setBlueprint({ ...synthesized, parentNodes: synthesized.parentNodes.length ? synthesized.parentNodes : parentNodes });
      setStage('BLUEPRINT_READY');
    } catch (err: unknown) {
      setStudioError(err instanceof Error ? err.message : 'Metadata scan failed');
      setStage('IDLE');
    }
  };

  // Trigger scan when object changes
  const handleSelectObject = (objName: string) => {
    setSelectedObject(objName);
    if (objName) {
      runMetadataScan(objName, undefined, false);
    } else {
      setStage('IDLE');
      setProfile(null);
      setBlueprint(null);
      setScanLayers([]);
    }
  };

  const handleSelectRecordType = (rtId: string) => {
    setSelectedRecordTypeId(rtId);
    if (selectedObject) {
      runMetadataScan(selectedObject, rtId, true);
    }
  };

  const handleParentModeChange = (mode: ParentHandlingMode) => {
    setParentMode(mode);
    if (!profile || !blueprint) return;
    const updatedParents = blueprint.parentNodes.map((n) => ({
      ...n,
      mode: n.isJunction ? ('AUTO_CREATE' as ParentHandlingMode) : mode,
    }));
    const nextBp = synthesizeDeterministicBlueprint(profile, {
      parentMode: mode,
      enforceRulesAnyway,
      existingParents: updatedParents,
    });
    setBlueprint(nextBp);
  };

  const handleEnforceRulesChange = (enforce: boolean) => {
    setEnforceRulesAnyway(enforce);
    if (!profile || !blueprint) return;
    const nextBp = synthesizeDeterministicBlueprint(profile, {
      parentMode,
      enforceRulesAnyway: enforce,
      existingParents: blueprint.parentNodes,
    });
    setBlueprint(nextBp);
  };

  const handleSeedFromRecord = async () => {
    if (!profile || !seedRecordId.trim()) return;
    setIsSeeding(true);
    setStudioError(null);
    try {
      if (isMockMode) {
        const seededBp = synthesizeDeterministicBlueprint(profile, {
          parentMode,
          enforceRulesAnyway,
          seededValues: {
            Name: `TDS_Seed_${profile.objectApiName}_Anon`,
            Amount: 42000,
          },
        });
        setBlueprint(seededBp);
      } else {
        const seededBp = await seedBlueprintFromRecordId(
          profile,
          seedRecordId,
          parentMode,
          enforceRulesAnyway
        );
        setBlueprint(seededBp);
      }
    } catch (err: unknown) {
      setStudioError(err instanceof Error ? err.message : 'Failed to seed from reference record ID');
    } finally {
      setIsSeeding(false);
    }
  };

  const handleUpdateParentNode = (index: number, updated: ParentDependencyNode) => {
    if (!blueprint) return;
    const nextParents = [...blueprint.parentNodes];
    nextParents[index] = updated;
    const nextFields = { ...blueprint.fieldValues };
    if (!updated.isJunction) {
      nextFields[updated.fieldApiName] =
        updated.mode === 'REUSE_EXISTING' && updated.existingRecordId
          ? updated.existingRecordId
          : `@{${updated.referenceId}.id}`;
    }
    setBlueprint({
      ...blueprint,
      parentNodes: nextParents,
      fieldValues: nextFields,
    });
  };

  const handleToggleFlowNodeMode = (index: number) => {
    if (!blueprint) return;
    const node = blueprint.parentNodes[index];
    if (!node) return;
    const nextMode: ParentHandlingMode =
      node.mode === 'AUTO_CREATE' ? 'REUSE_EXISTING' : 'AUTO_CREATE';
    handleUpdateParentNode(index, { ...node, mode: nextMode });
  };

  const handleExecute = async () => {
    if (!profile || !blueprint) return;
    setStage('CREATING');
    setStudioError(null);
    setAttempts([]);

    if (isMockMode) {
      setTimeout(() => {
        const res = getMockExecutionResult(blueprint, dryRun, recordCount);
        setAttempts(res.attempts);
        setLastExecution(res);
        if (res.session) {
          setRecentSessions((prev) => [res.session!, ...prev]);
        }
        setStage('CREATED');
      }, 450);
      return;
    }

    try {
      const res = await executeBlueprintWithHealing({
        orgId,
        profile,
        blueprint,
        count: recordCount,
        dryRun,
        onAttemptLog: (att) => setAttempts((prev) => [...prev, att]),
      });
      setLastExecution(res);
      if (!res.success && res.error) {
        setStudioError(res.error);
      }
      const sessions = await getStudioSessions(orgId);
      setRecentSessions(sessions);
      setStage(res.success ? 'CREATED' : 'BLUEPRINT_READY');
    } catch (err: unknown) {
      setStudioError(err instanceof Error ? err.message : 'Execution failed');
      setStage('BLUEPRINT_READY');
    }
  };

  const handleRollbackSession = async (session: StudioSession) => {
    setIsRollingBack(true);
    setStudioError(null);
    try {
      if (isMockMode) {
        setRecentSessions((prev) =>
          prev.map((s) => (s.sessionId === session.sessionId ? { ...s, rolledBack: true } : s))
        );
        if (lastExecution?.session?.sessionId === session.sessionId) {
          setLastExecution({
            ...lastExecution,
            session: { ...lastExecution.session, rolledBack: true },
          });
        }
      } else {
        const res = await rollbackStudioSession(orgId, session);
        if (res.errors.length > 0) {
          setStudioError(`Partial rollback error: ${res.errors.join('; ')}`);
        } else {
          await markSessionRolledBack(orgId, session.sessionId);
        }
        const refreshed = await getStudioSessions(orgId);
        setRecentSessions(refreshed);
        if (lastExecution?.session?.sessionId === session.sessionId && res.errors.length === 0) {
          setLastExecution({
            ...lastExecution,
            session: { ...lastExecution.session, rolledBack: true },
          });
        }
      }
    } catch (err: unknown) {
      setStudioError(err instanceof Error ? err.message : 'Rollback failed');
    } finally {
      setIsRollingBack(false);
    }
  };

  const isFlowTabVisible =
    stage === 'BLUEPRINT_READY' || stage === 'CREATING' || stage === 'CREATED';
  const flowStepCount =
    (blueprint?.parentNodes.length || 0) +
    (profile?.validationRules.length || 0) +
    (profile?.flows.length || 0) +
    (profile?.apexGuards.length || 0);

  return (
    <div className="space-y-3.5 pb-8">
      <StudioHeaderBar
        objects={objects}
        selectedObject={selectedObject}
        onSelectObject={handleSelectObject}
        recordTypes={profile?.recordTypes || []}
        selectedRecordTypeId={selectedRecordTypeId}
        onSelectRecordType={handleSelectRecordType}
        seedRecordId={seedRecordId}
        onSeedRecordIdChange={setSeedRecordId}
        onSeedFromRecord={handleSeedFromRecord}
        isSeeding={isSeeding}
        recordCount={recordCount}
        onRecordCountChange={setRecordCount}
        parentMode={parentMode}
        onParentModeChange={handleParentModeChange}
        enforceRulesAnyway={enforceRulesAnyway}
        onEnforceRulesChange={handleEnforceRulesChange}
        isSandbox={profile?.environment.isSandbox ?? (connection?.orgType !== 'production')}
        activeBypasses={profile?.environment.activeBypasses || []}
        isScanning={stage === 'SCANNING'}
        onRescan={() => runMetadataScan(selectedObject, selectedRecordTypeId, true)}
      />

      {scanLayers.length > 0 && (
        <MetadataScanBanner layers={scanLayers} isScanning={stage === 'SCANNING'} />
      )}

      {studioError && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg p-3 text-xs flex items-start space-x-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{studioError}</span>
        </div>
      )}

      {/* Two-Tab Architecture (Tab 2 hidden until BLUEPRINT_READY) */}
      {profile && blueprint && (
        <div className="space-y-3">
          <div className="flex border-b border-slate-200 bg-white rounded-t-xl px-3 pt-2 space-x-2 text-xs shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab('builder')}
              className={`px-3 py-2 font-bold border-b-2 inline-flex items-center transition-colors ${
                activeTab === 'builder'
                  ? 'border-indigo-600 text-indigo-700 bg-indigo-50/50 rounded-t-md'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 mr-1.5" />
              Record Builder
            </button>

            {isFlowTabVisible && (
              <button
                type="button"
                onClick={() => setActiveTab('flow')}
                className={`px-3 py-2 font-bold border-b-2 inline-flex items-center transition-colors ${
                  activeTab === 'flow'
                    ? 'border-teal-600 text-teal-700 bg-teal-50/50 rounded-t-md'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5 mr-1.5" />
                Record Creation Flow • {flowStepCount} Steps
              </button>
            )}
          </div>

          {activeTab === 'builder' && (
            <RecordBuilderTab
              profile={profile}
              blueprint={blueprint}
              isMockMode={isMockMode}
              onUpdateParentNode={handleUpdateParentNode}
              onChangeFieldValue={(fieldApiName, value) =>
                setBlueprint((prev) =>
                  prev
                    ? { ...prev, fieldValues: { ...prev.fieldValues, [fieldApiName]: value } }
                    : prev
                )
              }
              onAddOptionalField={(fieldApiName) =>
                setBlueprint((prev) =>
                  prev
                    ? {
                        ...prev,
                        optionalVisibleFields: Array.from(
                          new Set([...prev.optionalVisibleFields, fieldApiName])
                        ),
                      }
                    : prev
                )
              }
              onRemoveOptionalField={(fieldApiName) =>
                setBlueprint((prev) => {
                  if (!prev) return prev;
                  const nextFields = { ...prev.fieldValues };
                  delete nextFields[fieldApiName];
                  return {
                    ...prev,
                    fieldValues: nextFields,
                    optionalVisibleFields: prev.optionalVisibleFields.filter(
                      (f) => f !== fieldApiName
                    ),
                  };
                })
              }
            />
          )}

          {activeTab === 'flow' && isFlowTabVisible && (
            <RecordCreationFlowTab
              profile={profile}
              blueprint={blueprint}
              enforceRulesAnyway={enforceRulesAnyway}
              attempts={attempts}
              onToggleParentNodeMode={handleToggleFlowNodeMode}
              onOpenHealingDrawer={() => setIsLogDrawerOpen(true)}
            />
          )}

          <StudioActionFooter
            recordCount={recordCount}
            isSandbox={profile.environment.isSandbox}
            dryRun={dryRun}
            onDryRunChange={setDryRun}
            isExecuting={stage === 'CREATING'}
            isRollingBack={isRollingBack}
            canExecute={stage === 'BLUEPRINT_READY' || stage === 'CREATED'}
            instanceUrl={connection?.instanceUrl}
            lastExecution={lastExecution}
            recentSessions={recentSessions}
            onExecute={handleExecute}
            onRollbackSession={handleRollbackSession}
            onOpenLogDrawer={() => setIsLogDrawerOpen(true)}
          />
        </div>
      )}

      {/* IDLE Empty State */}
      {stage === 'IDLE' && !selectedObject && (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center space-y-2">
          <h3 className="text-sm font-bold text-slate-800">
            Select a Salesforce Object to Launch 5-Layer Inspection
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Test Data Studio inspects Schema Describe, dependent picklists, Validation Rules,
            Flows, Apex triggers, and Master-Detail Roll-Up rules before assembling an atomic Composite Graph payload.
          </p>
        </div>
      )}

      <SelfHealingLogDrawer
        isOpen={isLogDrawerOpen}
        onClose={() => setIsLogDrawerOpen(false)}
        attempts={attempts}
        graphPayloadJson={lastExecution?.graphPayloadJson}
      />
    </div>
  );
};

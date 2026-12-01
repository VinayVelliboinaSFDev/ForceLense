import React, { useState } from 'react';
import { RecordContextCard } from './RecordContextCard';
import { TargetUserSelector } from './TargetUserSelector';
import { NarrativeSummaryCard } from './NarrativeSummaryCard';
import { AiExplainerTab } from './AiExplainerTab';
import { EvidenceCard } from './EvidenceCard';
import { FieldPermissionsTable } from './FieldPermissionsTable';
import { SharingEvidenceList } from './SharingEvidenceList';
import { UserDiffView } from './UserDiffView';
import { MOCK_TARGET_USERS, MOCK_ANALYSIS_RESULT } from './MockData';
import {
  SalesforceRecordContext,
  OrgConnection,
  TargetUser,
  AnalysisResult,
  SharingFinding,
} from '../types';
import { runFullAnalysis } from '../analyzers/orchestrator';
import {
  Play,
  Loader2,
  AlertTriangle,
  Layers,
  Lock,
  Share2,
  AlertCircle,
  FileSearch,
  Sparkles,
  GitCompare,
} from 'lucide-react';

interface AccessExplainerWorkspaceProps {
  connection: OrgConnection | null;
  recordContext: SalesforceRecordContext | null;
  onRecordContextChange: React.Dispatch<React.SetStateAction<SalesforceRecordContext | null>>;
  onRefreshContext: () => void;
  isMockMode: boolean;
  onOpenSettings: () => void;
  analysisResult: AnalysisResult | null;
  onAnalysisResultChange: (res: AnalysisResult | null) => void;
  selectedUser: TargetUser | null;
  onSelectUser: (user: TargetUser | null) => void;
  activeTab: 'ai' | 'diff' | 'fields' | 'sharing' | 'evidence' | 'limitations';
  onActiveTabChange: (tab: 'ai' | 'diff' | 'fields' | 'sharing' | 'evidence' | 'limitations') => void;
}

export const AccessExplainerWorkspace: React.FC<AccessExplainerWorkspaceProps> = ({
  connection,
  recordContext,
  onRecordContextChange,
  onRefreshContext,
  isMockMode,
  onOpenSettings,
  analysisResult,
  onAnalysisResultChange,
  selectedUser,
  onSelectUser,
  activeTab,
  onActiveTabChange,
}) => {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  // User Diff Mode State
  const [userB, setUserB] = useState<TargetUser | null>(null);
  const [resultB, setResultB] = useState<AnalysisResult | null>(null);
  const [isLoadingB, setIsLoadingB] = useState(false);
  const [candidateUsers] = useState<TargetUser[]>(MOCK_TARGET_USERS);

  const handleRunAnalysis = async () => {
    if (!recordContext) {
      setAnalysisError('Please open or specify a Salesforce record context.');
      return;
    }
    if (!selectedUser) {
      setAnalysisError('Please select a target Salesforce user to evaluate.');
      return;
    }

    setAnalysisError(null);
    setIsAnalyzing(true);

    if (isMockMode) {
      setTimeout(() => {
        onAnalysisResultChange({
          ...MOCK_ANALYSIS_RESULT,
          recordId: recordContext.recordId,
          objectApiName: recordContext.objectApiName,
          recordName: recordContext.recordName || MOCK_ANALYSIS_RESULT.recordName,
          recordTypeName: recordContext.recordTypeName || MOCK_ANALYSIS_RESULT.recordTypeName,
          targetUserId: selectedUser.id,
          targetUserName: selectedUser.name,
        });
        setIsAnalyzing(false);
      }, 600);
      return;
    }

    try {
      const res = await runFullAnalysis({
        orgId: connection?.orgId || 'unknown_org',
        recordId: recordContext.recordId,
        objectApiName: recordContext.objectApiName,
        targetUser: selectedUser,
      });
      onAnalysisResultChange(res);
      if (res.recordName || res.recordTypeName) {
        onRecordContextChange((prev) =>
          prev
            ? {
                ...prev,
                recordName: res.recordName || prev.recordName,
                recordTypeName: res.recordTypeName || prev.recordTypeName,
              }
            : prev
        );
      }
    } catch (err: unknown) {
      setAnalysisError(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSelectUserB = async (targetB: TargetUser) => {
    setUserB(targetB);
    if (!recordContext) return;
    setIsLoadingB(true);
    try {
      if (isMockMode) {
        const isContractor =
          targetB.id.includes('Contractor') ||
          targetB.profileName?.toLowerCase().includes('vendor') ||
          targetB.profileName?.toLowerCase().includes('limited');

        let recAccess = {
          read: true,
          edit: true,
          delete: true,
          maxAccessLevel: 'All',
        };
        let objPerm = {
          read: true as boolean | 'unknown',
          create: true as boolean | 'unknown',
          edit: true as boolean | 'unknown',
          delete: true as boolean | 'unknown',
          viewAll: true as boolean | 'unknown',
          modifyAll: true as boolean | 'unknown',
        };
        let sharingFinds: SharingFinding[] = [
          {
            type: 'ownership',
            label: `Direct Record Owner (${targetB.name})`,
            accessLevel: 'All',
            rowCause: 'Owner',
            source: `${recordContext.objectApiName}.OwnerId`,
            status: 'confirmed',
          },
        ];

        if (isContractor) {
          recAccess = {
            read: true,
            edit: false,
            delete: false,
            maxAccessLevel: 'Read',
          };
          objPerm = {
            read: true,
            create: false,
            edit: false,
            delete: false,
            viewAll: false,
            modifyAll: false,
          };
          sharingFinds = [
            {
              type: 'group',
              label: 'Vendor Public Group Share (Contractors Tier 1)',
              accessLevel: 'Read',
              rowCause: 'Rule',
              source: `${recordContext.objectApiName}Share -> GroupMember`,
              status: 'supported',
            },
          ];
        }

        const mockDiff: AnalysisResult = {
          ...MOCK_ANALYSIS_RESULT,
          targetUserId: targetB.id,
          targetUserName: targetB.name,
          targetUserProfileName: targetB.profileName,
          targetUserRoleName: targetB.userRoleName,
          recordAccess: recAccess,
          objectPermissions: objPerm,
          sharingFindings: sharingFinds,
          fieldPermissions: MOCK_ANALYSIS_RESULT.fieldPermissions.map((f) => {
            if (isContractor) {
              const isBasic = f.fieldApiName === 'CaseNumber' || f.fieldApiName === 'Subject';
              return {
                ...f,
                readable: isBasic,
                editable: false,
                source: isBasic ? `Profile: ${targetB.profileName}` : 'Restricted / Denied',
              };
            }
            return {
              ...f,
              readable: true,
              editable: true,
              source: `Profile: ${targetB.profileName}`,
            };
          }),
        };
        setResultB(mockDiff);
      } else {
        const resB = await runFullAnalysis({
          orgId: connection?.orgId || 'current_session',
          recordId: recordContext.recordId,
          objectApiName: recordContext.objectApiName,
          targetUser: targetB,
        });
        setResultB(resB);
      }
    } catch (err) {
      console.error('Failed to analyze User B:', err);
    } finally {
      setIsLoadingB(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Record Context Card */}
      <RecordContextCard
        context={recordContext}
        onRefresh={onRefreshContext}
        onManualContextChange={(ctx) => onRecordContextChange(ctx)}
      />

      {/* Target User Selector */}
      <TargetUserSelector
        selectedUser={selectedUser}
        onSelectUser={(u) => onSelectUser(u)}
        isMockMode={isMockMode}
      />

      {/* Analyze Action Bar */}
      <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm flex items-center justify-between">
        <div className="text-xs text-slate-600">
          {recordContext && selectedUser ? (
            <span>
              Ready to explain access for <strong className="text-slate-900">{selectedUser.name}</strong>
            </span>
          ) : (
            <span className="text-slate-400">Select both a record and user to start analysis</span>
          )}
        </div>
        <button
          onClick={handleRunAnalysis}
          disabled={!recordContext || !selectedUser || isAnalyzing}
          className="px-4 py-2 font-bold text-xs text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-md shadow flex items-center transition-all"
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
              Analyzing Access...
            </>
          ) : (
            <>
              <Play className="w-4 h-4 mr-1.5 fill-current" />
              Analyze Access
            </>
          )}
        </button>
      </div>

      {/* Error Notice */}
      {analysisError && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-start space-x-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div>
            <strong className="block">Analysis Interrupted</strong>
            <span>{analysisError}</span>
          </div>
        </div>
      )}

      {/* Analysis Results View */}
      {analysisResult && (
        <div className="space-y-3 pb-6">
          <NarrativeSummaryCard
            result={analysisResult}
            onOpenAiTab={() => onActiveTabChange('ai')}
          />

          <div className="flex border-b border-slate-200 bg-white rounded-t-xl px-2 pt-1.5 space-x-1 text-xs overflow-x-auto shadow-sm">
            <button
              onClick={() => onActiveTabChange('ai')}
              className={`px-2.5 py-2 font-bold border-b-2 transition-all flex items-center whitespace-nowrap shrink-0 ${
                activeTab === 'ai'
                  ? 'border-indigo-600 text-indigo-700 bg-indigo-50/50 rounded-t-md'
                  : 'border-transparent text-indigo-600 hover:text-indigo-800'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 mr-1 text-amber-500 fill-current animate-pulse" />
              AI Explainer
            </button>

            <button
              onClick={() => onActiveTabChange('diff')}
              className={`px-2.5 py-2 font-bold border-b-2 transition-all flex items-center whitespace-nowrap shrink-0 ${
                activeTab === 'diff'
                  ? 'border-purple-600 text-purple-700 bg-purple-50/50 rounded-t-md'
                  : 'border-transparent text-purple-600 hover:text-purple-800'
              }`}
            >
              <GitCompare className="w-3.5 h-3.5 mr-1" />
              Diff Mode
            </button>

            <button
              onClick={() => onActiveTabChange('fields')}
              className={`px-2.5 py-2 font-semibold border-b-2 transition-all flex items-center whitespace-nowrap shrink-0 ${
                activeTab === 'fields'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Lock className="w-3.5 h-3.5 mr-1" />
              FLS ({analysisResult.fieldPermissions.length})
            </button>

            <button
              onClick={() => onActiveTabChange('sharing')}
              className={`px-2.5 py-2 font-semibold border-b-2 transition-all flex items-center whitespace-nowrap shrink-0 ${
                activeTab === 'sharing'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Share2 className="w-3.5 h-3.5 mr-1" />
              Sharing ({analysisResult.sharingFindings.length})
            </button>

            <button
              onClick={() => onActiveTabChange('evidence')}
              className={`px-2.5 py-2 font-semibold border-b-2 transition-all flex items-center whitespace-nowrap shrink-0 ${
                activeTab === 'evidence'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5 mr-1" />
              Evidence ({analysisResult.evidence.length})
            </button>

            <button
              onClick={() => onActiveTabChange('limitations')}
              className={`px-2.5 py-2 font-semibold border-b-2 transition-all flex items-center whitespace-nowrap shrink-0 ${
                activeTab === 'limitations'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5 mr-1" />
              Limits ({analysisResult.limitations.length})
            </button>
          </div>

          <div className={activeTab === 'ai' ? 'block' : 'hidden'}>
            <AiExplainerTab
              result={analysisResult}
              onOpenSettings={onOpenSettings}
              isMockMode={isMockMode}
            />
          </div>

          <div className={activeTab === 'diff' ? 'block' : 'hidden'}>
            {selectedUser && (
              <UserDiffView
                userA={selectedUser}
                resultA={analysisResult}
                userB={userB}
                resultB={resultB}
                candidateUsers={isMockMode ? MOCK_TARGET_USERS : candidateUsers}
                onSelectUserB={handleSelectUserB}
                isLoadingB={isLoadingB}
                isMockMode={isMockMode}
                onOpenSettings={onOpenSettings}
              />
            )}
          </div>

          {activeTab === 'fields' && (
            <FieldPermissionsTable fields={analysisResult.fieldPermissions} />
          )}

          {activeTab === 'sharing' && (
            <SharingEvidenceList
              findings={analysisResult.sharingFindings}
              objectApiName={analysisResult.objectApiName}
              provenanceGrants={analysisResult.provenanceGrants}
              provenanceBlockers={analysisResult.provenanceBlockers}
              owd={analysisResult.owd}
            />
          )}

          {activeTab === 'evidence' && (
            <div className="space-y-2.5">
              {analysisResult.evidence.map((ev) => (
                <EvidenceCard key={ev.id} evidence={ev} />
              ))}
            </div>
          )}

          {activeTab === 'limitations' && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center space-x-2 text-slate-900 font-bold text-xs">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <span>Coverage & Platform Boundaries</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Per the ForceLens technical specification, we explicitly distinguish confirmed
                Salesforce API results from unavailable evidence so that no false conclusions are drawn.
              </p>
              <ul className="space-y-2 text-xs">
                {analysisResult.limitations.map((lim, idx) => (
                  <li
                    key={idx}
                    className="p-2.5 bg-amber-50 border border-amber-200/80 rounded-lg text-amber-900 leading-relaxed"
                  >
                    <strong>Limitation {idx + 1}:</strong> {lim}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Empty state when no analysis performed yet */}
      {!analysisResult && !isAnalyzing && (
        <div className="bg-white p-6 rounded-lg border border-dashed border-slate-300 text-center space-y-2">
          <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
            <FileSearch className="w-5 h-5" />
          </div>
          <h3 className="text-xs font-bold text-slate-800">Evidence-Backed Access Analysis</h3>
          <p className="text-xs text-slate-500 max-w-xs mx-auto">
            ForceLens independently checks effective record flags, object-level CRUD,
            field-level security, and sharing rows to explain why a user can or cannot see a record.
          </p>
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Filter,
  Link2,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  ConstraintProfile,
  ParentDependencyNode,
  ParentHandlingMode,
} from '../types/studio.types';
import {
  ExistingParentCandidate,
  searchExistingParentRecords,
} from '../services/dependency-graph-builder';
import { checkExistingParentReadiness } from '../services/parent-readiness-checker';

interface LookupDependencyPillProps {
  node: ParentDependencyNode;
  profile: ConstraintProfile;
  isMockMode: boolean;
  onUpdateNode: (updated: ParentDependencyNode) => void;
}

export const LookupDependencyPill: React.FC<LookupDependencyPillProps> = ({
  node,
  profile,
  isMockMode,
  onUpdateNode,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [candidates, setCandidates] = useState<ExistingParentCandidate[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isCheckingReadiness, setIsCheckingReadiness] = useState(false);

  const handleModeChange = (mode: ParentHandlingMode) => {
    onUpdateNode({
      ...node,
      mode,
      readiness: mode === 'AUTO_CREATE' ? undefined : node.readiness,
    });
  };

  const handleSearch = async () => {
    setIsSearching(true);
    try {
      if (isMockMode) {
        setCandidates([
          { id: '001xx000003DGA2', name: `Global Enterprise ${node.objectApiName} (Missing Region__c)` },
          { id: '001xx000003DGB9', name: `Ready ${node.objectApiName} Corp` },
        ]);
      } else {
        const rows = await searchExistingParentRecords(
          node.objectApiName,
          searchTerm,
          node.filterWhereClause
        );
        setCandidates(rows);
      }
    } catch {
      setCandidates([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectCandidate = async (candidate: ExistingParentCandidate) => {
    setIsCheckingReadiness(true);
    try {
      let readiness;
      if (isMockMode) {
        const isMissing = candidate.id === '001xx000003DGA2';
        readiness = {
          checked: true,
          ready: !isMissing,
          parentId: candidate.id,
          parentObject: node.objectApiName,
          missingFields: isMissing ? ['Region__c', 'ServiceTier__c'] : [],
          warningMessage: isMissing
            ? `Selected Parent missing required field(s): Region__c, ServiceTier__c`
            : undefined,
        };
      } else {
        readiness = await checkExistingParentReadiness(profile, node, candidate.id);
      }

      onUpdateNode({
        ...node,
        mode: 'REUSE_EXISTING',
        existingRecordId: candidate.id,
        existingRecordName: candidate.name,
        readiness,
      });
    } finally {
      setIsCheckingReadiness(false);
    }
  };

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center space-x-2">
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-100 text-teal-800 uppercase">
            LOOKUP
          </span>
          <span className="text-xs font-bold text-slate-900">
            {node.fieldApiName} &rarr; {node.objectApiName}
          </span>
          {node.isJunction && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800">
              Junction Dependency
            </span>
          )}
        </div>

        <select
          value={node.mode}
          onChange={(e) => handleModeChange(e.target.value as ParentHandlingMode)}
          className="px-2 py-1 text-xs font-semibold border border-slate-300 rounded bg-white focus:ring-1 focus:ring-teal-500 focus:outline-none"
        >
          <option value="AUTO_CREATE">Auto-Create ({node.referenceId})</option>
          <option value="REUSE_EXISTING">Pick Existing {node.objectApiName}</option>
        </select>
      </div>

      {node.filterSummary && (
        <div className="flex items-center space-x-1.5 text-[11px] text-teal-800 bg-teal-50 border border-teal-200 rounded px-2 py-1">
          <Filter className="w-3 h-3 shrink-0" />
          <span>Filter-Aware Lookup: {node.filterSummary}</span>
        </div>
      )}

      {node.mode === 'AUTO_CREATE' ? (
        <div className="flex items-center justify-between text-[11px] text-slate-600 bg-white border border-slate-200 rounded px-2.5 py-1.5">
          <span className="inline-flex items-center">
            <Sparkles className="w-3.5 h-3.5 text-indigo-500 mr-1.5" />
            Atomic parent node <code className="mx-1 font-mono text-indigo-700">{node.referenceId}</code> will be inserted first.
          </span>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex space-x-1.5">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`Search existing ${node.objectApiName} by name or ID...`}
              className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white focus:ring-1 focus:ring-teal-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSearch}
              disabled={isSearching}
              className="inline-flex items-center px-2.5 py-1.5 text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white rounded"
            >
              {isSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5 mr-1" />}
              Find
            </button>
          </div>

          {candidates.length > 0 && (
            <div className="max-h-32 overflow-y-auto border border-slate-200 rounded bg-white divide-y divide-slate-100">
              {candidates.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelectCandidate(c)}
                  className={`w-full text-left px-2.5 py-1.5 text-xs hover:bg-teal-50 flex items-center justify-between ${
                    node.existingRecordId === c.id ? 'bg-teal-50 font-bold text-teal-800' : 'text-slate-700'
                  }`}
                >
                  <span className="truncate">{c.name}</span>
                  <span className="font-mono text-[10px] text-slate-400 ml-2">{c.id}</span>
                </button>
              ))}
            </div>
          )}

          {isCheckingReadiness && (
            <div className="text-[11px] text-slate-500 flex items-center">
              <Loader2 className="w-3 h-3 mr-1.5 animate-spin" />
              Running Parent Readiness Verification...
            </div>
          )}

          {node.existingRecordId && !isCheckingReadiness && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] bg-white border border-slate-200 rounded px-2.5 py-1.5">
                <span className="inline-flex items-center font-medium text-slate-800">
                  <Link2 className="w-3.5 h-3.5 text-teal-600 mr-1.5" />
                  Selected: {node.existingRecordName || node.existingRecordId}
                </span>
                <span className="font-mono text-[10px] text-slate-400">{node.existingRecordId}</span>
              </div>

              {node.readiness && !node.readiness.ready && (
                <div className="bg-amber-50 border border-amber-300 rounded p-2 text-[11px] text-amber-900 flex items-start justify-between gap-2">
                  <div className="flex items-start space-x-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <span>{node.readiness.warningMessage}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleModeChange('AUTO_CREATE')}
                    className="px-2 py-0.5 bg-amber-600 hover:bg-amber-700 text-white rounded text-[10px] font-bold shrink-0"
                  >
                    Switch to Auto-Create
                  </button>
                </div>
              )}

              {node.readiness && node.readiness.ready && (
                <div className="flex items-center space-x-1.5 text-[11px] text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Parent Readiness Check Passed</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

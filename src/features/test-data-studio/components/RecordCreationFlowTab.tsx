import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  FileCode2,
  GitBranch,
  Layers,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  ConstraintProfile,
  ParentDependencyNode,
  RecordBlueprint,
  SelfHealingAttempt,
} from '../types/studio.types';

interface RecordCreationFlowTabProps {
  profile: ConstraintProfile;
  blueprint: RecordBlueprint;
  enforceRulesAnyway: boolean;
  attempts: SelfHealingAttempt[];
  onToggleParentNodeMode: (index: number) => void;
  onOpenHealingDrawer: () => void;
}

export const RecordCreationFlowTab: React.FC<RecordCreationFlowTabProps> = ({
  profile,
  blueprint,
  enforceRulesAnyway,
  attempts,
  onToggleParentNodeMode,
  onOpenHealingDrawer,
}) => {
  const [expandedRuleId, setExpandedRuleId] = useState<string | null>(null);

  const toggleRule = (id: string) => {
    setExpandedRuleId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="space-y-3">
      {/* Card 1: Environment & User Gatekeepers */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm space-y-2">
        <div className="flex items-center space-x-2 text-xs font-bold text-slate-900 uppercase tracking-wider">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          <span>1. Environment &amp; User Gatekeepers</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
            <span className="text-[10px] font-semibold text-slate-400 uppercase block">Org Context</span>
            <span className={`font-bold ${profile.environment.isSandbox ? 'text-emerald-700' : 'text-red-700'}`}>
              {profile.environment.isSandbox ? 'Sandbox (IsSandbox = true)' : 'Production (IsSandbox = false)'}
            </span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
            <span className="text-[10px] font-semibold text-slate-400 uppercase block">Create Permission</span>
            <span className={`font-bold ${profile.environment.createable ? 'text-emerald-700' : 'text-red-700'}`}>
              {profile.environment.createable ? 'Granted (Createable)' : 'Denied'}
            </span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
            <span className="text-[10px] font-semibold text-slate-400 uppercase block">Active Bypasses</span>
            {profile.environment.activeBypasses.length > 0 ? (
              <span className="font-bold text-amber-700 inline-flex items-center">
                <AlertTriangle className="w-3.5 h-3.5 mr-1 shrink-0" />
                {profile.environment.activeBypasses.join(', ')}
                {enforceRulesAnyway ? ' (Enforced)' : ''}
              </span>
            ) : (
              <span className="font-medium text-slate-600">None detected</span>
            )}
          </div>
        </div>
      </div>

      <div className="flex justify-center">
        <ArrowDown className="w-4 h-4 text-slate-400" />
      </div>

      {/* Card 2: Parent & Junction Dependency Chain */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2 text-xs font-bold text-slate-900 uppercase tracking-wider">
            <GitBranch className="w-4 h-4 text-teal-600" />
            <span>2. Parent &amp; Junction Dependency Chain</span>
          </div>
          <span className="text-[11px] text-slate-400">Click node mode badge to toggle</span>
        </div>

        {blueprint.parentNodes.length === 0 ? (
          <div className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3">
            No mandatory parent or junction prerequisites required.
          </div>
        ) : (
          <div className="space-y-2">
            {blueprint.parentNodes.map((node: ParentDependencyNode, idx: number) => (
              <React.Fragment key={node.referenceId}>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 flex items-center justify-between flex-wrap gap-2">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-slate-900">
                      Node {idx + 1}: {node.objectApiName}{' '}
                      <span className="font-normal text-slate-500">({node.relationshipLabel})</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      Ref: {node.referenceId} • Field: {node.fieldApiName}
                    </div>
                    {node.filterSummary && (
                      <div className="text-[10px] text-teal-700 font-medium">{node.filterSummary}</div>
                    )}
                    {node.readiness && !node.readiness.ready && (
                      <div className="text-[10px] text-amber-800 font-semibold flex items-center">
                        <AlertTriangle className="w-3 h-3 mr-1" />
                        {node.readiness.warningMessage}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleParentNodeMode(idx)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-colors ${
                      node.mode === 'AUTO_CREATE'
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                        : 'bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100'
                    }`}
                  >
                    Mode: {node.mode}
                  </button>
                </div>
                {idx < blueprint.parentNodes.length - 1 && (
                  <div className="flex justify-center">
                    <ArrowDown className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      <div className="flex justify-center">
        <ArrowDown className="w-4 h-4 text-slate-400" />
      </div>

      {/* Card 3: Target Object Assembly */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm space-y-2.5">
        <div className="flex items-center space-x-2 text-xs font-bold text-slate-900 uppercase tracking-wider">
          <Layers className="w-4 h-4 text-purple-600" />
          <span>3. Target Object Assembly ({blueprint.targetObject})</span>
        </div>

        <div className="space-y-1.5">
          {/* Validation Rules */}
          {profile.validationRules.map((vr) => {
            const isExpanded = expandedRuleId === `vr_${vr.id}`;
            return (
              <div key={vr.id} className="border border-purple-200/80 bg-purple-50/40 rounded-lg p-2 text-xs">
                <button
                  type="button"
                  onClick={() => toggleRule(`vr_${vr.id}`)}
                  className="w-full flex items-center justify-between text-left"
                >
                  <div className="flex items-center space-x-2 min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold">
                      VR
                    </span>
                    <span className="font-semibold text-slate-800 truncate">{vr.name}</span>
                  </div>
                  <div className="flex items-center space-x-1.5 shrink-0">
                    <span className="text-[10px] font-bold text-emerald-700">[COMPLIANT]</span>
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </div>
                </button>
                {isExpanded && (
                  <div className="mt-2 pt-2 border-t border-purple-200/60 space-y-1">
                    <div className="text-[11px] text-slate-600">{vr.errorMessage}</div>
                    <pre className="text-[10px] font-mono bg-slate-900 text-purple-200 p-2 rounded overflow-x-auto">
                      {vr.formula}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}

          {/* Flows */}
          {profile.flows.map((fl) => {
            const isExpanded = expandedRuleId === `flow_${fl.id}`;
            return (
              <div key={fl.id} className="border border-amber-200/80 bg-amber-50/40 rounded-lg p-2 text-xs">
                <button
                  type="button"
                  onClick={() => toggleRule(`flow_${fl.id}`)}
                  className="w-full flex items-center justify-between text-left"
                >
                  <div className="flex items-center space-x-2 min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                      FLOW
                    </span>
                    <span className="font-semibold text-slate-800 truncate">{fl.label}</span>
                  </div>
                  <div className="flex items-center space-x-1.5 shrink-0">
                    <span className="text-[10px] font-bold text-emerald-700">[SATISFIED]</span>
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </div>
                </button>
                {isExpanded && (
                  <pre className="mt-2 text-[10px] font-mono bg-slate-900 text-amber-200 p-2 rounded overflow-x-auto">
                    {JSON.stringify(fl.entryFilters, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}

          {/* Apex Guards */}
          {profile.apexGuards.map((ag, idx) => {
            const isExpanded = expandedRuleId === `apex_${idx}`;
            return (
              <div key={`${ag.source}_${idx}`} className="border border-orange-200/80 bg-orange-50/40 rounded-lg p-2 text-xs">
                <button
                  type="button"
                  onClick={() => toggleRule(`apex_${idx}`)}
                  className="w-full flex items-center justify-between text-left"
                >
                  <div className="flex items-center space-x-2 min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 text-[10px] font-bold inline-flex items-center">
                      <Code2 className="w-3 h-3 mr-0.5" />
                      APEX
                    </span>
                    <span className="font-semibold text-slate-800 truncate">{ag.source}</span>
                  </div>
                  <div className="flex items-center space-x-1.5 shrink-0">
                    <span className="text-[10px] font-bold text-emerald-700">[GUARDED]</span>
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </div>
                </button>
                {isExpanded && (
                  <pre className="mt-2 text-[10px] font-mono bg-slate-900 text-orange-200 p-2 rounded overflow-x-auto">
                    {ag.condition}
                  </pre>
                )}
              </div>
            );
          })}

          {profile.validationRules.length === 0 &&
            profile.flows.length === 0 &&
            profile.apexGuards.length === 0 && (
              <div className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-2.5 flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>No blocking declarative or Apex rules found on {blueprint.targetObject}.</span>
              </div>
            )}
        </div>
      </div>

      <div className="flex justify-center">
        <ArrowDown className="w-4 h-4 text-slate-400" />
      </div>

      {/* Card 4: Post-Create Cascade & Live Attempt Log */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2 text-xs font-bold text-slate-900 uppercase tracking-wider">
            <Terminal className="w-4 h-4 text-slate-700" />
            <span>4. Post-Create Cascade &amp; Attempt Log</span>
          </div>
          <button
            type="button"
            onClick={onOpenHealingDrawer}
            className="inline-flex items-center px-2 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded border border-indigo-200"
          >
            <FileCode2 className="w-3.5 h-3.5 mr-1" />
            Open Execution Drawer
          </button>
        </div>

        {profile.rollUpCascades.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-xs text-amber-900 space-y-1">
            {profile.rollUpCascades.map((rc) => (
              <div key={rc.relationshipField}>
                <strong>Parent Roll-Up Check ({rc.parentObject}):</strong> {rc.summaryNote}
              </div>
            ))}
          </div>
        )}

        {attempts.length === 0 ? (
          <div className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-2.5">
            Ready to execute. Click Create Record below to stream live Composite Graph &amp; Self-Healing attempts.
          </div>
        ) : (
          <div className="space-y-1.5">
            {attempts.map((att) => (
              <div
                key={att.attempt}
                className={`p-2 rounded-lg border text-xs ${
                  att.status === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : att.status === 'healed'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                <div className="font-bold">
                  [Attempt {att.attempt}] {att.status.toUpperCase()} — {att.note}
                </div>
                {att.errorMessage && (
                  <div className="text-[11px] opacity-90 mt-0.5">{att.errorMessage}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

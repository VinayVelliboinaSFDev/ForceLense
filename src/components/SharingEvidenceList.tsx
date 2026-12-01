import React from 'react';
import {
  UserCheck,
  Users,
  GitBranch,
  Shield,
  KeyRound,
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Layers,
  ShieldCheck,
  AlertTriangle,
  Workflow,
  Globe,
} from 'lucide-react';
import { SharingFinding, ProvenanceGrant, ProvenanceBlocker } from '../types';

interface SharingEvidenceListProps {
  findings: SharingFinding[];
  objectApiName: string;
  provenanceGrants?: ProvenanceGrant[];
  provenanceBlockers?: ProvenanceBlocker[];
  owd?: string;
}

export const SharingEvidenceList: React.FC<SharingEvidenceListProps> = ({
  findings,
  objectApiName,
  provenanceGrants = [],
  provenanceBlockers = [],
  owd,
}) => {
  const getIcon = (type: SharingFinding['type']) => {
    switch (type) {
      case 'ownership':
        return <UserCheck className="w-4 h-4 text-emerald-600" />;
      case 'share_row':
        return <KeyRound className="w-4 h-4 text-blue-600" />;
      case 'group':
        return <Users className="w-4 h-4 text-purple-600" />;
      case 'hierarchy':
      case 'role':
        return <GitBranch className="w-4 h-4 text-amber-600" />;
      case 'implicit_child':
        return <ArrowDownRight className="w-4 h-4 text-indigo-600" />;
      case 'implicit_parent':
        return <ArrowUpRight className="w-4 h-4 text-cyan-600" />;
      case 'controlled_by_parent':
        return <Layers className="w-4 h-4 text-teal-600" />;
      case 'view_all':
      case 'modify_all':
        return <ShieldCheck className="w-4 h-4 text-rose-600" />;
      case 'owd':
        return <Globe className="w-4 h-4 text-emerald-600" />;
      default:
        return <Shield className="w-4 h-4 text-slate-500" />;
    }
  };

  const getStageBadgeColor = (stage?: number) => {
    switch (stage) {
      case 1:
        return 'bg-rose-100 text-rose-800 border-rose-200';
      case 2:
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 3:
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 4:
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 5:
        return 'bg-indigo-100 text-indigo-800 border-indigo-200';
      case 6:
        return 'bg-cyan-100 text-cyan-800 border-cyan-200';
      case 7:
        return 'bg-amber-100 text-amber-800 border-amber-200';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  return (
    <div className="space-y-3">
      {/* 1. Unified Sharing Architecture & Provenance Overview */}
      <div className="bg-gradient-to-br from-slate-900 to-indigo-950 text-white rounded-xl p-3.5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Workflow className="w-4 h-4 text-amber-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Sharing Architecture & Access Provenance
            </h3>
          </div>
          {owd && (
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800/80 text-blue-200 border border-blue-400/30">
              OWD: {owd}
            </span>
          )}
        </div>

        {/* Overview Stats Grid */}
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="p-2 bg-white/10 rounded-lg border border-white/10">
            <span className="text-[10px] font-semibold text-slate-300 uppercase tracking-wider block">
              OWD Baseline
            </span>
            <span className="font-mono font-bold text-white text-[11px]">
              {owd || 'Private'}
            </span>
          </div>

          <div className="p-2 bg-white/10 rounded-lg border border-white/10">
            <span className="text-[10px] font-semibold text-slate-300 uppercase tracking-wider block">
              Verified Share Rows
            </span>
            <span className="font-mono font-bold text-blue-200 text-[11px]">
              {findings.length} Evaluated
            </span>
          </div>

          <div className="p-2 bg-white/10 rounded-lg border border-white/10">
            <span className="text-[10px] font-semibold text-slate-300 uppercase tracking-wider block">
              Active Caps / Blockers
            </span>
            <span
              className={`font-mono font-bold text-[11px] ${
                provenanceBlockers.length > 0 ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              {provenanceBlockers.length > 0
                ? `${provenanceBlockers.length} Restrictive Caps`
                : 'None (Uncapped)'}
            </span>
          </div>
        </div>

        {/* Primary / Highest Evaluated Grant */}
        {provenanceGrants.length > 0 && (
          <div className="bg-black/30 rounded-lg p-2.5 border border-white/10 text-xs">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] uppercase font-bold text-amber-300">
                Primary Access Grant (Tier {provenanceGrants[0].stage})
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-400 text-slate-950">
                {provenanceGrants[0].accessLevel}
              </span>
            </div>
            <p className="font-semibold text-slate-100 text-xs">
              {provenanceGrants[0].label}
            </p>
            {provenanceGrants[0].chain.length > 0 && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1 font-mono text-[10px]">
                <span className="text-[9px] text-slate-300 uppercase font-semibold mr-1">
                  Primary Path:
                </span>
                {provenanceGrants[0].chain.map((c, i) => (
                  <React.Fragment key={i}>
                    <span className="bg-white/15 text-blue-100 px-1.5 py-0.2 rounded border border-white/10">
                      {c}
                    </span>
                    {i < provenanceGrants[0].chain.length - 1 && (
                      <span className="text-amber-400">→</span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. Active Provenance Blockers & Restrictive Caps */}
      {provenanceBlockers.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2">
          <div className="flex items-center space-x-1.5 text-amber-900 font-bold text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Active Access Blockers & Caps ({provenanceBlockers.length})</span>
          </div>
          <div className="space-y-1.5">
            {provenanceBlockers.map((b, i) => (
              <div key={i} className="text-xs text-amber-800 bg-white p-2 rounded border border-amber-200/60">
                <div className="flex items-center justify-between font-semibold mb-0.5">
                  <span className="text-rose-700 uppercase text-[10px] tracking-wider">
                    {b.capability} Blocked: {b.reason}
                  </span>
                </div>
                <p className="text-[11px] text-slate-700 leading-snug">{b.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Consolidated Sharing Grants & Explicit Assignment Rows */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center space-x-1.5">
            <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Evaluated Sharing Grants & Share Table Evidence ({findings.length})
            </h4>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">
            {objectApiName}Share
          </span>
        </div>

        {findings.length > 0 ? (
          findings.map((f, idx) => {
            // Find corresponding provenance grant for chain / entity ID if available
            const matchingProv = provenanceGrants.find(
              (g) => g.label === f.label || g.accessLevel === f.accessLevel
            );
            const pathItems = f.path && f.path.length > 0 ? f.path : matchingProv?.chain || [];

            return (
              <div
                key={idx}
                className="bg-white rounded-lg border border-slate-200 p-3 shadow-sm hover:border-slate-300 transition-colors space-y-2"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start space-x-2">
                    <div className="p-1.5 rounded-md bg-slate-100 shrink-0 mt-0.5">
                      {getIcon(f.type)}
                    </div>
                    <div>
                      <div className="flex items-center space-x-1.5">
                        <h4 className="text-xs font-bold text-slate-900">{f.label}</h4>
                        {f.stage && (
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${getStageBadgeColor(
                              f.stage
                            )}`}
                          >
                            Stage {f.stage}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center space-x-2 text-[11px] text-slate-500 mt-0.5 font-mono">
                        <span>
                          Access: <strong className="text-slate-800">{f.accessLevel}</strong>
                        </span>
                        {f.rowCause && (
                          <span>
                            • RowCause: <strong className="text-slate-800">{f.rowCause}</strong>
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                        Table: {f.source}
                        {matchingProv?.entityId && ` · Entity: ${matchingProv.entityId}`}
                      </div>
                    </div>
                  </div>

                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                    {f.status}
                  </span>
                </div>

                {/* Unified Provenance Resolution Pathway */}
                {pathItems.length > 0 && (
                  <div className="bg-slate-50 p-2 rounded border border-slate-100 text-[11px]">
                    <span className="font-semibold text-slate-700 block mb-1 text-[10px] uppercase tracking-wider">
                      Access Resolution Pathway:
                    </span>
                    <div className="flex flex-wrap items-center gap-1 font-mono text-[10px] text-slate-600">
                      {pathItems.map((step, pIdx) => (
                        <React.Fragment key={pIdx}>
                          <span className="bg-white px-1.5 py-0.5 rounded border border-slate-200 text-slate-700">
                            {step}
                          </span>
                          {pIdx < pathItems.length - 1 && (
                            <span className="text-slate-400 font-bold">→</span>
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="bg-slate-50 p-4 rounded-lg border border-dashed border-slate-200 text-center">
            <AlertCircle className="w-5 h-5 text-slate-400 mx-auto mb-1.5" />
            <p className="text-xs font-medium text-slate-700">No explicit share rows found.</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Record visibility for {objectApiName} may be granted via Organization-Wide Defaults,
              Role Hierarchy, or System Administrator permissions.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

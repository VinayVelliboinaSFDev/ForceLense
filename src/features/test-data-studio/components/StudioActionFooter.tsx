import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { ExecutionResult, StudioSession } from '../types/studio.types';

interface StudioActionFooterProps {
  recordCount: number;
  isSandbox: boolean;
  dryRun: boolean;
  onDryRunChange: (val: boolean) => void;
  isExecuting: boolean;
  isRollingBack: boolean;
  canExecute: boolean;
  instanceUrl?: string;
  lastExecution: ExecutionResult | null;
  recentSessions: StudioSession[];
  onExecute: () => void;
  onRollbackSession: (session: StudioSession) => void;
  onOpenLogDrawer: () => void;
}

export const StudioActionFooter: React.FC<StudioActionFooterProps> = ({
  recordCount,
  isSandbox,
  dryRun,
  onDryRunChange,
  isExecuting,
  isRollingBack,
  canExecute,
  instanceUrl,
  lastExecution,
  recentSessions,
  onExecute,
  onRollbackSession,
  onOpenLogDrawer,
}) => {
  const [showProdModal, setShowProdModal] = useState(false);
  const [prodConfirmText, setProdConfirmText] = useState('');

  const handlePrimaryClick = () => {
    if (!isSandbox && !dryRun) {
      setProdConfirmText('');
      setShowProdModal(true);
      return;
    }
    onExecute();
  };

  const handleConfirmProd = () => {
    if (prodConfirmText.trim() !== 'CONFIRM-CREATE') return;
    setShowProdModal(false);
    onExecute();
  };

  const activeSession = lastExecution?.session;
  const cleanInstance = (instanceUrl || '').replace(/\/+$/, '');

  return (
    <div className="space-y-3">
      {/* Post-Create / Dry-Run Result Drawer */}
      {lastExecution && (
        <div
          className={`rounded-xl border p-3.5 space-y-2.5 ${
            lastExecution.success
              ? 'bg-emerald-50 border-emerald-200'
              : 'bg-red-50 border-red-200'
          }`}
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center space-x-2">
              <CheckCircle2
                className={`w-4 h-4 ${
                  lastExecution.success ? 'text-emerald-600' : 'text-red-600'
                }`}
              />
              <span className="text-xs font-bold text-slate-900">
                {lastExecution.dryRun
                  ? 'Dry-Run Graph Compiled Successfully'
                  : lastExecution.success
                  ? `Created ${activeSession?.recordsCreated.length || 0} Record(s) via Composite Graph`
                  : `Execution Failed: ${lastExecution.error}`}
              </span>
            </div>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={onOpenLogDrawer}
                className="inline-flex items-center px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded hover:bg-slate-50 text-slate-700"
              >
                <Eye className="w-3.5 h-3.5 mr-1" />
                View Graph / Logs
              </button>

              {activeSession && !activeSession.rolledBack && (
                <button
                  type="button"
                  disabled={isRollingBack}
                  onClick={() => onRollbackSession(activeSession)}
                  className="inline-flex items-center px-2.5 py-1 text-[11px] font-bold bg-red-600 hover:bg-red-700 text-white rounded disabled:opacity-50"
                >
                  {isRollingBack ? (
                    <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5 mr-1" />
                  )}
                  Undo Session ({activeSession.recordsCreated.length} Records)
                </button>
              )}
            </div>
          </div>

          {activeSession && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {activeSession.recordsCreated.map((rec) => (
                <div
                  key={rec.recordId}
                  className="bg-white border border-emerald-200/80 rounded px-2.5 py-1.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-800">{rec.objectApiName}</span>
                    {rec.isParent && (
                      <span className="ml-1.5 px-1 py-0.2 text-[9px] font-bold bg-teal-100 text-teal-800 rounded">
                        Parent
                      </span>
                    )}
                    <span className="block font-mono text-[10px] text-slate-500">
                      {rec.recordId}
                    </span>
                  </div>
                  {cleanInstance && (
                    <a
                      href={`${cleanInstance}/${rec.recordId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center text-[11px] font-semibold text-blue-600 hover:underline"
                    >
                      Open
                      <ExternalLink className="w-3 h-3 ml-0.5" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Recent Session History Ledger */}
      {recentSessions.some((s) => !s.rolledBack && s.sessionId !== activeSession?.sessionId) && (
        <div className="bg-white rounded-lg border border-slate-200 p-2.5 flex items-center justify-between flex-wrap gap-2 text-xs">
          <span className="text-slate-600 font-medium">
            Previous Unrolled Sessions:{' '}
            <strong>
              {recentSessions.filter((s) => !s.rolledBack && s.sessionId !== activeSession?.sessionId).length}
            </strong>
          </span>
          <div className="flex flex-wrap gap-1.5">
            {recentSessions
              .filter((s) => !s.rolledBack && s.sessionId !== activeSession?.sessionId)
              .slice(0, 3)
              .map((sess) => (
                <button
                  key={sess.sessionId}
                  type="button"
                  disabled={isRollingBack}
                  onClick={() => onRollbackSession(sess)}
                  className="inline-flex items-center px-2 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-red-50 hover:text-red-700 border border-slate-200 rounded"
                >
                  <RotateCcw className="w-3 h-3 mr-1" />
                  Undo {sess.targetObject} ({sess.recordsCreated.length})
                </button>
              ))}
          </div>
        </div>
      )}

      {/* Sticky Footer CTA */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-4 py-3 flex items-center justify-between flex-wrap gap-3">
        <label className="inline-flex items-center space-x-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={dryRun}
            onChange={(e) => onDryRunChange(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span>Dry-Run Mode (Preview Composite Graph JSON without DML)</span>
        </label>

        <button
          type="button"
          disabled={!canExecute || isExecuting}
          onClick={handlePrimaryClick}
          className="px-4 py-2 font-bold text-xs text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow flex items-center transition-colors"
        >
          {isExecuting ? (
            <>
              <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
              Executing Composite Graph...
            </>
          ) : (
            <>
              <Play className="w-4 h-4 mr-1.5 fill-current" />
              {dryRun
                ? `Preview ${recordCount} Record${recordCount > 1 ? 's' : ''} (Dry-Run)`
                : `Create ${recordCount} Record${recordCount > 1 ? 's' : ''} (Composite Graph)`}
            </>
          )}
        </button>
      </div>

      {/* Production Safety Gate Modal */}
      {showProdModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-red-300 shadow-2xl max-w-md w-full p-5 space-y-3">
            <div className="flex items-center space-x-2 text-red-700">
              <ShieldAlert className="w-5 h-5" />
              <h3 className="text-sm font-bold">Production Org DML Confirmation</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              You are connected to a <strong>Production Salesforce Org</strong> (`IsSandbox = false`).
              To proceed with creating test records, type{' '}
              <code className="px-1.5 py-0.5 bg-red-50 text-red-700 font-mono font-bold rounded">
                CONFIRM-CREATE
              </code>{' '}
              below:
            </p>
            <input
              type="text"
              value={prodConfirmText}
              onChange={(e) => setProdConfirmText(e.target.value)}
              placeholder="Type CONFIRM-CREATE"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md focus:ring-1 focus:ring-red-500 focus:outline-none"
            />
            <div className="flex justify-end space-x-2 pt-1">
              <button
                type="button"
                onClick={() => setShowProdModal(false)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={prodConfirmText.trim() !== 'CONFIRM-CREATE'}
                onClick={handleConfirmProd}
                className="px-3 py-1.5 text-xs font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-40 rounded-md"
              >
                Confirm &amp; Execute
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

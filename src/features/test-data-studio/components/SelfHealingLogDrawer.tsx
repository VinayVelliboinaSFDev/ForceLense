import React from 'react';
import { CheckCircle2, Copy, RefreshCw, Terminal, X, XCircle } from 'lucide-react';
import { SelfHealingAttempt } from '../types/studio.types';

interface SelfHealingLogDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  attempts: SelfHealingAttempt[];
  graphPayloadJson?: string;
}

export const SelfHealingLogDrawer: React.FC<SelfHealingLogDrawerProps> = ({
  isOpen,
  onClose,
  attempts,
  graphPayloadJson,
}) => {
  if (!isOpen) return null;

  const handleCopyJson = () => {
    if (graphPayloadJson && typeof navigator !== 'undefined') {
      navigator.clipboard.writeText(graphPayloadJson);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex justify-end">
      <div className="w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-2">
            <Terminal className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Self-Healing Execution &amp; Composite Graph Log
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <section className="space-y-2">
            <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
              DML Retry &amp; Recovery Timeline ({attempts.length})
            </h4>
            {attempts.length === 0 ? (
              <p className="text-xs text-slate-400">No execution attempts recorded yet.</p>
            ) : (
              attempts.map((att) => (
                <div
                  key={att.attempt}
                  className={`rounded-lg border p-3 text-xs space-y-1.5 ${
                    att.status === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : att.status === 'healed'
                      ? 'bg-amber-50 border-amber-200 text-amber-950'
                      : 'bg-red-50 border-red-200 text-red-950'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold inline-flex items-center">
                      {att.status === 'success' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                      ) : att.status === 'healed' ? (
                        <RefreshCw className="w-3.5 h-3.5 mr-1 text-amber-600" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 mr-1 text-red-600" />
                      )}
                      Attempt #{att.attempt} ({att.status.toUpperCase()})
                    </span>
                    <span className="text-[10px] font-mono opacity-75">
                      {new Date(att.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="font-medium">{att.note}</p>
                  {att.errorCode && (
                    <div className="text-[11px] font-mono">
                      Error: {att.errorCode} — {att.errorMessage}
                    </div>
                  )}
                  {att.patchApplied && (
                    <pre className="text-[10px] font-mono bg-slate-900 text-amber-200 p-2 rounded overflow-x-auto">
                      Patch: {JSON.stringify(att.patchApplied, null, 2)}
                    </pre>
                  )}
                </div>
              ))
            )}
          </section>

          {graphPayloadJson && (
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                  Composite Graph Payload
                </h4>
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="inline-flex items-center px-2 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded"
                >
                  <Copy className="w-3 h-3 mr-1" />
                  Copy JSON
                </button>
              </div>
              <pre className="text-[11px] font-mono bg-slate-900 text-slate-100 p-3 rounded-lg overflow-x-auto max-h-80">
                {graphPayloadJson}
              </pre>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { CheckCircle2, Loader2, Circle, AlertTriangle } from 'lucide-react';
import { ScanLayerProgress } from '../types/studio.types';

interface MetadataScanBannerProps {
  layers: ScanLayerProgress[];
  isScanning: boolean;
}

export const MetadataScanBanner: React.FC<MetadataScanBannerProps> = ({
  layers,
  isScanning,
}) => {
  if (!layers || layers.length === 0) return null;

  const completedCount = layers.filter((l) => l.status === 'completed').length;

  return (
    <div className="bg-slate-900 text-slate-100 rounded-xl border border-slate-800 px-3.5 py-2.5 shadow-sm space-y-2">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-bold uppercase tracking-wider text-indigo-300">
          5-Layer Metadata &amp; Logic Scan ({completedCount}/{layers.length})
        </span>
        <span className="text-slate-400">
          {isScanning ? 'Inspecting Salesforce REST & Tooling APIs...' : 'Blueprint Ready'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-5 gap-1.5">
        {layers.map((layer) => {
          const icon =
            layer.status === 'completed' ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : layer.status === 'running' ? (
              <Loader2 className="w-3.5 h-3.5 text-indigo-400 animate-spin shrink-0" />
            ) : layer.status === 'warning' ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            ) : (
              <Circle className="w-3.5 h-3.5 text-slate-600 shrink-0" />
            );

          return (
            <div
              key={layer.layer}
              title={layer.detail || layer.label}
              className={`rounded-lg px-2 py-1.5 border text-[11px] flex items-start space-x-1.5 ${
                layer.status === 'completed'
                  ? 'bg-slate-800/80 border-emerald-500/30 text-slate-100'
                  : layer.status === 'running'
                  ? 'bg-indigo-950/60 border-indigo-500/50 text-indigo-100'
                  : 'bg-slate-800/40 border-slate-700/60 text-slate-400'
              }`}
            >
              {icon}
              <div className="min-w-0">
                <div className="font-semibold truncate">
                  L{layer.layer}: {layer.label.replace(/^Layer \d:\s*/, '')}
                </div>
                {layer.detail && (
                  <div className="text-[10px] text-slate-400 truncate">{layer.detail}</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

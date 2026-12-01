import React, { useState } from 'react';
import {
  AlertTriangle,
  Database,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { RecordTypeInfoDescribe } from '../../../salesforce/types';
import { ParentHandlingMode } from '../types/studio.types';

export interface SObjectOption {
  name: string;
  label: string;
  custom?: boolean;
}

interface StudioHeaderBarProps {
  objects: SObjectOption[];
  selectedObject: string;
  onSelectObject: (obj: string) => void;
  recordTypes: RecordTypeInfoDescribe[];
  selectedRecordTypeId: string;
  onSelectRecordType: (rtId: string) => void;
  seedRecordId: string;
  onSeedRecordIdChange: (id: string) => void;
  onSeedFromRecord: () => void;
  isSeeding?: boolean;
  recordCount: number;
  onRecordCountChange: (count: number) => void;
  parentMode: ParentHandlingMode;
  onParentModeChange: (mode: ParentHandlingMode) => void;
  enforceRulesAnyway: boolean;
  onEnforceRulesChange: (enforce: boolean) => void;
  isSandbox: boolean;
  activeBypasses: string[];
  isScanning: boolean;
  onRescan: () => void;
}

export const StudioHeaderBar: React.FC<StudioHeaderBarProps> = ({
  objects,
  selectedObject,
  onSelectObject,
  recordTypes,
  selectedRecordTypeId,
  onSelectRecordType,
  seedRecordId,
  onSeedRecordIdChange,
  onSeedFromRecord,
  isSeeding = false,
  recordCount,
  onRecordCountChange,
  parentMode,
  onParentModeChange,
  enforceRulesAnyway,
  onEnforceRulesChange,
  isSandbox,
  activeBypasses,
  isScanning,
  onRescan,
}) => {
  const [objectFilter, setObjectFilter] = useState('');

  const filteredObjects = objectFilter.trim()
    ? objects.filter(
        (o) =>
          o.name.toLowerCase().includes(objectFilter.toLowerCase()) ||
          o.label.toLowerCase().includes(objectFilter.toLowerCase())
      )
    : objects;

  return (
    <div className="space-y-2.5">
      {/* Persistent Production Environment Warning Header */}
      {!isSandbox && (
        <div className="bg-red-600 text-white px-3.5 py-2 rounded-lg shadow-sm flex items-center justify-between text-xs font-bold">
          <div className="flex items-center space-x-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>PRODUCTION ENVIRONMENT DETECTED — Live DML requires CONFIRM-CREATE verification</span>
          </div>
          <span className="px-2 py-0.5 bg-red-800 rounded text-[10px] uppercase tracking-wider">
            Prod Guard Active
          </span>
        </div>
      )}

      {/* Main Control Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3.5 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 leading-tight">Test Data Studio</h2>
              <p className="text-[11px] text-slate-500">
                5-Layer Metadata Inspection &amp; Composite Graph Builder
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                isSandbox
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-red-100 text-red-700'
              }`}
            >
              {isSandbox ? 'Org: Sandbox' : 'Org: Production'}
            </span>
            <button
              type="button"
              onClick={onRescan}
              disabled={!selectedObject || isScanning}
              className="inline-flex items-center px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-md disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1 ${isScanning ? 'animate-spin' : ''}`} />
              {isScanning ? 'Scanning...' : 'Scan Metadata'}
            </button>
          </div>
        </div>

        {/* Selectors Row */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          {/* Object Selector */}
          <div className="md:col-span-2 space-y-1">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
              Target Object
            </label>
            <div className="flex space-x-1.5">
              <input
                type="text"
                placeholder="Filter objects..."
                value={objectFilter}
                onChange={(e) => setObjectFilter(e.target.value)}
                className="w-28 px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none"
              />
              <select
                value={selectedObject}
                onChange={(e) => onSelectObject(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-md bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none"
              >
                <option value="">-- Select Salesforce Object --</option>
                {filteredObjects.map((obj) => (
                  <option key={obj.name} value={obj.name}>
                    {obj.label} ({obj.name})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Record Type Selector */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
              Record Type
            </label>
            <select
              value={selectedRecordTypeId}
              onChange={(e) => onSelectRecordType(e.target.value)}
              disabled={recordTypes.length === 0}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white disabled:bg-slate-100 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
            >
              {recordTypes.length === 0 ? (
                <option value="012000000000000AAA">Master / Default</option>
              ) : (
                recordTypes.map((rt) => (
                  <option key={rt.recordTypeId} value={rt.recordTypeId}>
                    {rt.name}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Count Stepper (1-5) */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
              Record Count (1–5)
            </label>
            <div className="flex items-center border border-slate-300 rounded-md overflow-hidden bg-white h-[30px]">
              <button
                type="button"
                onClick={() => onRecordCountChange(Math.max(1, recordCount - 1))}
                className="px-2.5 h-full text-xs font-bold text-slate-600 hover:bg-slate-100 border-r border-slate-200"
              >
                -
              </button>
              <span className="flex-1 text-center text-xs font-bold text-slate-800">
                {recordCount}
              </span>
              <button
                type="button"
                onClick={() => onRecordCountChange(Math.min(5, recordCount + 1))}
                className="px-2.5 h-full text-xs font-bold text-slate-600 hover:bg-slate-100 border-l border-slate-200"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* Seed Reference ID + Global Toggles Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1 border-t border-slate-100">
          <div className="flex items-center space-x-1.5">
            <input
              type="text"
              value={seedRecordId}
              onChange={(e) => onSeedRecordIdChange(e.target.value)}
              placeholder="Seed from Reference ID (e.g. 006xx...)"
              className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={onSeedFromRecord}
              disabled={!seedRecordId.trim() || !selectedObject || isSeeding}
              title="Fetch fields from reference ID and anonymize PII locally"
              className="inline-flex items-center px-2.5 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-900 text-white rounded-md disabled:opacity-40 transition-colors shrink-0"
            >
              <Wand2 className="w-3.5 h-3.5 mr-1" />
              {isSeeding ? 'Seeding...' : 'Seed'}
            </button>
          </div>

          <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1">
            <span className="text-[11px] font-semibold text-slate-600">Parents:</span>
            <div className="inline-flex rounded bg-slate-200 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => onParentModeChange('AUTO_CREATE')}
                className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                  parentMode === 'AUTO_CREATE'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Auto-Create
              </button>
              <button
                type="button"
                onClick={() => onParentModeChange('REUSE_EXISTING')}
                className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                  parentMode === 'REUSE_EXISTING'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Reuse Existing
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1">
            <div className="flex items-center space-x-1 text-[11px] font-semibold text-slate-600">
              {activeBypasses.length > 0 && (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              )}
              <span>Rules:</span>
            </div>
            <button
              type="button"
              onClick={() => onEnforceRulesChange(!enforceRulesAnyway)}
              className={`px-2.5 py-0.5 rounded text-[11px] font-bold transition-colors flex items-center ${
                enforceRulesAnyway
                  ? 'bg-purple-600 text-white'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Sparkles className="w-3 h-3 mr-1" />
              {enforceRulesAnyway ? 'Enforce Rules (Ignore Bypass)' : 'Respect User Bypasses'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

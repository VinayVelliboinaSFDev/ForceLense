import React, { useState } from 'react';
import { Plus, RefreshCw, Search, X } from 'lucide-react';
import {
  ConstraintProfile,
  RecordBlueprint,
  RuleBadgeType,
} from '../types/studio.types';
import { generateDeterministicFieldValue } from '../services/constraint-synthesizer';

interface BlueprintFieldListProps {
  profile: ConstraintProfile;
  blueprint: RecordBlueprint;
  onChangeFieldValue: (fieldApiName: string, value: unknown) => void;
  onAddOptionalField: (fieldApiName: string) => void;
  onRemoveOptionalField: (fieldApiName: string) => void;
}

const BADGE_STYLES: Record<RuleBadgeType, string> = {
  REQ: 'bg-blue-100 text-blue-800 border-blue-200',
  VR: 'bg-purple-100 text-purple-800 border-purple-200',
  FLOW: 'bg-amber-100 text-amber-800 border-amber-200',
  APEX: 'bg-orange-100 text-orange-800 border-orange-200',
  LOOKUP: 'bg-teal-100 text-teal-800 border-teal-200',
};

export const BlueprintFieldList: React.FC<BlueprintFieldListProps> = ({
  profile,
  blueprint,
  onChangeFieldValue,
  onAddOptionalField,
  onRemoveOptionalField,
}) => {
  const [optionalSearch, setOptionalSearch] = useState('');
  const [showOptionalPicker, setShowOptionalPicker] = useState(false);

  const visibleFieldNames = Array.from(
    new Set([
      ...Object.values(profile.fields)
        .filter(
          (f) =>
            f.createable &&
            (!f.referenceTo || f.referenceTo.length === 0) &&
            f.apiName !== 'RecordTypeId' &&
            (f.required || f.apiName === 'Name' || f.apiName === 'Subject' || blueprint.fieldValues[f.apiName] !== undefined)
        )
        .map((f) => f.apiName),
      ...blueprint.optionalVisibleFields,
    ])
  ).filter((name) => profile.fields[name]);

  const optionalCandidates = Object.values(profile.fields)
    .filter(
      (f) =>
        f.createable &&
        (!f.referenceTo || f.referenceTo.length === 0) &&
        f.apiName !== 'RecordTypeId' &&
        !visibleFieldNames.includes(f.apiName) &&
        (!optionalSearch.trim() ||
          f.apiName.toLowerCase().includes(optionalSearch.toLowerCase()) ||
          f.label.toLowerCase().includes(optionalSearch.toLowerCase()))
    )
    .slice(0, 20);

  const handleRegenerateField = (fieldName: string) => {
    const meta = profile.fields[fieldName];
    if (!meta) return;
    const randomSeed = Math.floor(Math.random() * 50) + 1;
    const newVal = generateDeterministicFieldValue(
      meta,
      profile.objectApiName,
      blueprint.fieldValues,
      randomSeed
    );
    if (newVal !== undefined) {
      onChangeFieldValue(fieldName, newVal);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
          Field Configuration ({visibleFieldNames.length} Active)
        </h3>
        <span className="text-[10px] text-slate-400">
          Hover RuleBadge for rule provenance
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        {visibleFieldNames.map((fieldName) => {
          const meta = profile.fields[fieldName];
          if (!meta) return null;
          const ruleInfo = blueprint.ruleExplanations[fieldName];
          const val = blueprint.fieldValues[fieldName];
          const isOptional = !meta.required && blueprint.optionalVisibleFields.includes(fieldName);

          // Resolve dependent picklist options if applicable
          let picklistOptions = (meta.picklistValues || []).filter((p) => p.active);
          if (meta.dependentPicklist && meta.controllerName && meta.validForMap) {
            const ctrlVal = String(blueprint.fieldValues[meta.controllerName] ?? '');
            const allowed = meta.validForMap[ctrlVal];
            if (allowed) {
              picklistOptions = picklistOptions.filter((o) => allowed.includes(o.value));
            }
          }

          return (
            <div
              key={fieldName}
              className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1.5 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center space-x-1.5 min-w-0">
                  <span className="text-xs font-bold text-slate-800 truncate" title={meta.label}>
                    {meta.label}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 truncate">
                    ({meta.apiName})
                  </span>
                  {ruleInfo && (
                    <span
                      title={`${ruleInfo.ruleName}: ${ruleInfo.text}`}
                      className={`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase cursor-help shrink-0 ${
                        BADGE_STYLES[ruleInfo.badge]
                      }`}
                    >
                      {ruleInfo.badge}
                    </span>
                  )}
                </div>

                <div className="flex items-center space-x-1 shrink-0">
                  <span className="text-[10px] text-slate-400 font-mono">{meta.type}</span>
                  <button
                    type="button"
                    onClick={() => handleRegenerateField(fieldName)}
                    title="Regenerate field value"
                    className="p-1 text-slate-400 hover:text-indigo-600 rounded hover:bg-indigo-50"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                  {isOptional && (
                    <button
                      type="button"
                      onClick={() => onRemoveOptionalField(fieldName)}
                      title="Remove optional field"
                      className="p-1 text-slate-400 hover:text-red-600 rounded hover:bg-red-50"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Field Value Editor */}
              {meta.type === 'picklist' || meta.type === 'multipicklist' ? (
                <select
                  value={String(val ?? '')}
                  onChange={(e) => onChangeFieldValue(fieldName, e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                >
                  <option value="">-- Select {meta.label} --</option>
                  {picklistOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              ) : meta.type === 'boolean' ? (
                <label className="inline-flex items-center space-x-2 text-xs text-slate-700 py-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(val)}
                    onChange={(e) => onChangeFieldValue(fieldName, e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>{Boolean(val) ? 'True' : 'False'}</span>
                </label>
              ) : meta.type === 'date' ? (
                <input
                  type="date"
                  value={String(val ?? '')}
                  onChange={(e) => onChangeFieldValue(fieldName, e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                />
              ) : meta.type === 'int' || meta.type === 'double' || meta.type === 'currency' || meta.type === 'percent' ? (
                <input
                  type="number"
                  step={meta.type === 'int' ? '1' : '0.01'}
                  value={val === undefined || val === null ? '' : String(val)}
                  onChange={(e) =>
                    onChangeFieldValue(
                      fieldName,
                      e.target.value === '' ? undefined : Number(e.target.value)
                    )
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                />
              ) : (
                <input
                  type="text"
                  value={String(val ?? '')}
                  maxLength={meta.length || undefined}
                  onChange={(e) => onChangeFieldValue(fieldName, e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-slate-50 focus:bg-white focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                />
              )}

              {ruleInfo && (
                <p className="text-[10px] text-slate-500 leading-snug">{ruleInfo.text}</p>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Optional Field Search */}
      <div className="pt-1">
        {!showOptionalPicker ? (
          <button
            type="button"
            onClick={() => setShowOptionalPicker(true)}
            className="inline-flex items-center px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            Add Optional Field Search
          </button>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2">
            <div className="flex items-center space-x-2">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={optionalSearch}
                onChange={(e) => setOptionalSearch(e.target.value)}
                placeholder="Search any createable field by label or API name..."
                className="flex-1 text-xs border-none focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setShowOptionalPicker(false);
                  setOptionalSearch('');
                }}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 border-t border-slate-100">
              {optionalCandidates.map((cand) => (
                <button
                  key={cand.apiName}
                  type="button"
                  onClick={() => {
                    onAddOptionalField(cand.apiName);
                    setOptionalSearch('');
                    setShowOptionalPicker(false);
                  }}
                  className="w-full text-left px-2 py-1.5 text-xs hover:bg-indigo-50 flex items-center justify-between"
                >
                  <span className="font-medium text-slate-800">{cand.label}</span>
                  <span className="font-mono text-[10px] text-slate-400">{cand.apiName}</span>
                </button>
              ))}
              {optionalCandidates.length === 0 && (
                <div className="p-2 text-[11px] text-slate-400 text-center">
                  No matching optional fields found.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

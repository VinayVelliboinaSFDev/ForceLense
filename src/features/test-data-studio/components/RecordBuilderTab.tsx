import React from 'react';
import { ArrowRightLeft, GitBranch } from 'lucide-react';
import {
  ConstraintProfile,
  ParentDependencyNode,
  RecordBlueprint,
} from '../types/studio.types';
import { LookupDependencyPill } from './LookupDependencyPill';
import { BlueprintFieldList } from './BlueprintFieldList';

interface RecordBuilderTabProps {
  profile: ConstraintProfile;
  blueprint: RecordBlueprint;
  isMockMode: boolean;
  onUpdateParentNode: (index: number, updated: ParentDependencyNode) => void;
  onChangeFieldValue: (fieldApiName: string, value: unknown) => void;
  onAddOptionalField: (fieldApiName: string) => void;
  onRemoveOptionalField: (fieldApiName: string) => void;
}

export const RecordBuilderTab: React.FC<RecordBuilderTabProps> = ({
  profile,
  blueprint,
  isMockMode,
  onUpdateParentNode,
  onChangeFieldValue,
  onAddOptionalField,
  onRemoveOptionalField,
}) => {
  return (
    <div className="space-y-4">
      {/* Two-step ISNEW() lifecycle callout */}
      {blueprint.postInsertTransitions.length > 0 && (
        <div className="bg-purple-50 border border-purple-200 rounded-lg p-3 text-xs text-purple-900 flex items-start space-x-2">
          <ArrowRightLeft className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
          <div>
            <strong className="block">Two-Step Lifecycle Transition Scheduled</strong>
            <span>
              {blueprint.postInsertTransitions
                .map(
                  (t) =>
                    `${t.fieldApiName}: insert as "${String(t.initialValue)}" then PATCH to "${String(t.targetValue)}" (${t.reasonRule})`
                )
                .join(' • ')}
            </span>
          </div>
        </div>
      )}

      {/* Parent & Junction Dependencies */}
      {blueprint.parentNodes.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-700 uppercase tracking-wider">
            <GitBranch className="w-3.5 h-3.5 text-teal-600" />
            <span>Parent &amp; Junction Dependencies ({blueprint.parentNodes.length})</span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {blueprint.parentNodes.map((node, idx) => (
              <LookupDependencyPill
                key={node.referenceId}
                node={node}
                profile={profile}
                isMockMode={isMockMode}
                onUpdateNode={(updated) => onUpdateParentNode(idx, updated)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Interactive Blueprint Fields */}
      <BlueprintFieldList
        profile={profile}
        blueprint={blueprint}
        onChangeFieldValue={onChangeFieldValue}
        onAddOptionalField={onAddOptionalField}
        onRemoveOptionalField={onRemoveOptionalField}
      />
    </div>
  );
};

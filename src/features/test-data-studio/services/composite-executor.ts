import { sfApi } from '../../../salesforce/api-client';
import {
  CompositeGraphRequest,
  CompositeGraphSubRequest,
} from '../../../salesforce/types';
import {
  appendStudioSession,
  markSessionRolledBack,
} from '../store/studio-storage';
import {
  ConstraintProfile,
  CreatedRecordEntry,
  ExecutionResult,
  RecordBlueprint,
  SelfHealingAttempt,
  StudioSession,
} from '../types/studio.types';
import { buildCompositeRefId } from './dependency-graph-builder';
import { suggestSelfHealingPatch } from './constraint-synthesizer';

export const MAX_HEALING_ATTEMPTS = 3;

/**
 * Builds a Salesforce Composite Graph API payload for the blueprint and requested count (1-5).
 */
export function buildCompositeGraphPayload(
  blueprint: RecordBlueprint,
  count = 1,
  apiVersion = 'v60.0'
): CompositeGraphRequest {
  const safeCount = Math.min(Math.max(count, 1), 5);
  const compositeRequest: CompositeGraphSubRequest[] = [];

  // 1. Add AUTO_CREATE parent & junction nodes once per graph
  const usedRefIds = new Set<string>();
  for (const node of blueprint.parentNodes) {
    if (node.mode !== 'AUTO_CREATE') continue;
    usedRefIds.add(node.referenceId);
    compositeRequest.push({
      url: `/services/data/${apiVersion}/sobjects/${node.objectApiName}`,
      method: 'POST',
      referenceId: node.referenceId,
      body: { ...node.fieldValues },
    });
  }

  // 2. Add target object records (1..5), ensuring referenceIds never collide with parent nodes
  let targetIndexOffset = 0;
  for (let i = 0; i < safeCount; i++) {
    let refId = buildCompositeRefId(blueprint.targetObject, i + targetIndexOffset);
    while (usedRefIds.has(refId)) {
      targetIndexOffset += 1;
      refId = buildCompositeRefId(blueprint.targetObject, i + targetIndexOffset);
    }
    usedRefIds.add(refId);

    const body: Record<string, unknown> = { ...blueprint.fieldValues };
    if (safeCount > 1 && typeof body.Name === 'string') {
      body.Name = `${body.Name}_${i + 1}`;
    }
    if (safeCount > 1 && typeof body.Subject === 'string') {
      body.Subject = `${body.Subject}_${i + 1}`;
    }

    compositeRequest.push({
      url: `/services/data/${apiVersion}/sobjects/${blueprint.targetObject}`,
      method: 'POST',
      referenceId: refId,
      body,
    });
  }

  return {
    graphs: [
      {
        graphId: 'graph_tds_execution_1',
        compositeRequest,
      },
    ],
  };
}

function extractCompositeError(
  nodes: Array<{
    body: unknown;
    httpStatusCode: number;
    referenceId: string;
  }>
): { errorCode: string; errorMessage: string; failingFields: string[]; referenceId?: string } {
  let fallbackError: { errorCode: string; errorMessage: string; failingFields: string[]; referenceId?: string } | null = null;

  for (const node of nodes) {
    if (node.httpStatusCode >= 400 && Array.isArray(node.body) && node.body.length > 0) {
      const firstErr = node.body[0] as {
        errorCode?: string;
        message?: string;
        fields?: string[];
      };
      const extracted = {
        errorCode: firstErr.errorCode || 'DML_ERROR',
        errorMessage: firstErr.message || `HTTP ${node.httpStatusCode} on ${node.referenceId}`,
        failingFields: Array.isArray(firstErr.fields) ? firstErr.fields : [],
        referenceId: node.referenceId,
      };

      // Skip rolled-back PROCESSING_HALTED nodes so we report & heal the actual root cause
      if (extracted.errorCode !== 'PROCESSING_HALTED') {
        return extracted;
      }
      if (!fallbackError) {
        fallbackError = extracted;
      }
    }
  }

  return (
    fallbackError || {
      errorCode: 'COMPOSITE_GRAPH_ERROR',
      errorMessage: 'Composite Graph execution returned an unsuccessful status.',
      failingFields: [],
    }
  );
}

export interface ExecuteBlueprintOptions {
  orgId: string;
  profile: ConstraintProfile;
  blueprint: RecordBlueprint;
  count?: number;
  dryRun?: boolean;
  onAttemptLog?: (attempt: SelfHealingAttempt) => void;
}

/**
 * Executes a RecordBlueprint atomically via Composite Graph API with a
 * 3-attempt Self-Healing DML Retry Loop, post-insert ISNEW() transitions,
 * and Session Ledger registration.
 */
export async function executeBlueprintWithHealing(
  options: ExecuteBlueprintOptions
): Promise<ExecutionResult> {
  const { orgId, profile, count = 1, dryRun = false, onAttemptLog } = options;
  let currentBlueprint = options.blueprint;
  const apiVersion = await sfApi.getApiVersion().catch(() => 'v60.0');

  if (dryRun) {
    const dryPayload = buildCompositeGraphPayload(currentBlueprint, count, apiVersion);
    const attempt: SelfHealingAttempt = {
      attempt: 1,
      status: 'success',
      note: 'Dry-Run Mode active — Composite Graph payload compiled without committing DML.',
      timestamp: new Date().toISOString(),
    };
    onAttemptLog?.(attempt);
    return {
      success: true,
      dryRun: true,
      graphPayloadJson: JSON.stringify(dryPayload, null, 2),
      attempts: [attempt],
    };
  }

  const attempts: SelfHealingAttempt[] = [];
  let lastPayloadJson = '';

  for (let attemptNum = 1; attemptNum <= MAX_HEALING_ATTEMPTS; attemptNum++) {
    const payload = buildCompositeGraphPayload(currentBlueprint, count, apiVersion);
    lastPayloadJson = JSON.stringify(payload, null, 2);

    try {
      const response = await sfApi.compositeGraph(payload);
      const graphResult = response.graphs?.[0];

      if (graphResult?.isSuccessful) {
        const nodes = graphResult.graphResponse?.compositeResponse || [];
        const recordsCreated: CreatedRecordEntry[] = [];

        for (const node of nodes) {
          const bodyObj = node.body as { id?: string; success?: boolean };
          if (bodyObj?.id) {
            const isParent = currentBlueprint.parentNodes.some(
              (p) => p.referenceId === node.referenceId
            );
            const matchedParent = currentBlueprint.parentNodes.find(
              (p) => p.referenceId === node.referenceId
            );
            recordsCreated.push({
              referenceId: node.referenceId,
              objectApiName: matchedParent?.objectApiName || currentBlueprint.targetObject,
              recordId: bodyObj.id,
              isParent,
            });
          }
        }

        // Execute any ISNEW() post-insert lifecycle transitions in a follow-up transaction
        if (currentBlueprint.postInsertTransitions.length > 0) {
          const patchBody: Record<string, unknown> = {};
          for (const tr of currentBlueprint.postInsertTransitions) {
            patchBody[tr.fieldApiName] = tr.targetValue;
          }
          const targetRecords = recordsCreated.filter((r) => !r.isParent);
          for (const rec of targetRecords) {
            await sfApi.updateRecord(currentBlueprint.targetObject, rec.recordId, patchBody);
          }
        }

        const session: StudioSession = {
          sessionId: `tds_sess_${Date.now()}`,
          timestamp: new Date().toISOString(),
          targetObject: currentBlueprint.targetObject,
          recordsCreated,
        };
        await appendStudioSession(orgId, session);

        const successAttempt: SelfHealingAttempt = {
          attempt: attemptNum,
          status: 'success',
          note: `DML Succeeded (${recordsCreated.length} record(s) created via ${payload.graphs[0].graphId}).`,
          timestamp: new Date().toISOString(),
        };
        attempts.push(successAttempt);
        onAttemptLog?.(successAttempt);

        return {
          success: true,
          dryRun: false,
          graphPayloadJson: lastPayloadJson,
          session,
          attempts,
        };
      }

      const { errorCode, errorMessage, failingFields } = extractCompositeError(
        graphResult?.graphResponse?.compositeResponse || []
      );

      if (attemptNum < MAX_HEALING_ATTEMPTS) {
        const patchResult = suggestSelfHealingPatch(
          profile,
          currentBlueprint,
          errorCode,
          errorMessage,
          failingFields
        );

        if (patchResult) {
          currentBlueprint = patchResult.patchedBlueprint;
          const healedAttempt: SelfHealingAttempt = {
            attempt: attemptNum,
            status: 'healed',
            errorCode,
            errorMessage,
            failingFields,
            patchApplied: patchResult.patchApplied,
            note: `Self-Healing Patch applied: ${patchResult.note}`,
            timestamp: new Date().toISOString(),
          };
          attempts.push(healedAttempt);
          onAttemptLog?.(healedAttempt);
          continue;
        }
      }

      const failedAttempt: SelfHealingAttempt = {
        attempt: attemptNum,
        status: 'failed',
        errorCode,
        errorMessage,
        failingFields,
        note: `Execution halted: ${errorMessage}`,
        timestamp: new Date().toISOString(),
      };
      attempts.push(failedAttempt);
      onAttemptLog?.(failedAttempt);

      return {
        success: false,
        dryRun: false,
        graphPayloadJson: lastPayloadJson,
        attempts,
        error: `${errorCode}: ${errorMessage}`,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const errAttempt: SelfHealingAttempt = {
        attempt: attemptNum,
        status: 'failed',
        errorCode: 'API_ERROR',
        errorMessage: msg,
        note: `API request error: ${msg}`,
        timestamp: new Date().toISOString(),
      };
      attempts.push(errAttempt);
      onAttemptLog?.(errAttempt);

      return {
        success: false,
        dryRun: false,
        graphPayloadJson: lastPayloadJson,
        attempts,
        error: msg,
      };
    }
  }

  return {
    success: false,
    dryRun: false,
    graphPayloadJson: lastPayloadJson,
    attempts,
    error: 'Max self-healing retries reached.',
  };
}

/**
 * Deletes session-created records in reverse order of creation (children before parents)
 * to preserve referential integrity.
 */
export async function rollbackStudioSession(
  orgId: string,
  session: StudioSession
): Promise<{ deletedCount: number; errors: string[] }> {
  const reversedIds = [...session.recordsCreated]
    .reverse()
    .map((r) => r.recordId)
    .filter(Boolean);

  if (reversedIds.length === 0) {
    return { deletedCount: 0, errors: [] };
  }

  const results = await sfApi.deleteRecords(reversedIds, false);
  const errors: string[] = [];
  let deletedCount = 0;

  for (const res of results) {
    if (res.success) {
      deletedCount += 1;
    } else if (res.errors?.length) {
      errors.push(res.errors.map((e) => e.message || e.statusCode).join('; '));
    }
  }

  if (errors.length === 0) {
    await markSessionRolledBack(orgId, session.sessionId);
  }

  return { deletedCount, errors };
}

import { ConstraintProfile, StudioSession } from '../types/studio.types';

export const DEFAULT_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

export interface CachedProfileEntry {
  orgId: string;
  objectApiName: string;
  maxMetadataModstamp: string;
  ttlTimestamp: number;
  profile: ConstraintProfile;
}

export interface SessionLedgerEntry {
  orgId: string;
  sessions: StudioSession[];
}

// In-memory fallback for environments without chrome.storage or localStorage (e.g. unit tests)
const memoryStorage = new Map<string, unknown>();

export function buildProfileCacheKey(orgId: string, objectApiName: string): string {
  return `fl_tds_profile_${orgId}_${objectApiName}`;
}

export function buildSessionLedgerKey(orgId: string): string {
  return `fl_tds_sessions_${orgId}`;
}

async function readStorageValue<T>(key: string): Promise<T | null> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const res = await chrome.storage.local.get([key]);
      return (res?.[key] as T) ?? null;
    }
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    }
  } catch {
    // Fallback to in-memory
  }
  return (memoryStorage.get(key) as T) ?? null;
}

async function writeStorageValue<T>(key: string, value: T): Promise<void> {
  memoryStorage.set(key, value);
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [key]: value });
    } else if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Keep memory copy if browser storage fails
  }
}

async function removeStorageValue(key: string): Promise<void> {
  memoryStorage.delete(key);
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.remove([key]);
    } else if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}

export async function getCachedConstraintProfile(
  orgId: string,
  objectApiName: string,
  recordTypeId?: string,
  currentModstamp?: string,
  nowMs = Date.now()
): Promise<ConstraintProfile | null> {
  const key = buildProfileCacheKey(orgId, objectApiName);
  const entry = await readStorageValue<CachedProfileEntry>(key);
  if (!entry || !entry.profile) return null;

  if (entry.ttlTimestamp <= nowMs) {
    return null;
  }

  if (recordTypeId && entry.profile.recordTypeId !== recordTypeId) {
    return null;
  }

  if (currentModstamp && entry.maxMetadataModstamp !== currentModstamp) {
    return null;
  }

  // Invalidate profiles cached before relationshipOrder: null normalization fix
  const hasStaleNullRelationshipOrder = Object.values(entry.profile.fields || {}).some(
    (f) => f.relationshipOrder === null
  );
  if (hasStaleNullRelationshipOrder) {
    return null;
  }

  return entry.profile;
}

export async function saveCachedConstraintProfile(
  profile: ConstraintProfile,
  ttlMs = DEFAULT_CACHE_TTL_MS,
  nowMs = Date.now()
): Promise<void> {
  const key = buildProfileCacheKey(profile.orgId, profile.objectApiName);
  const entry: CachedProfileEntry = {
    orgId: profile.orgId,
    objectApiName: profile.objectApiName,
    maxMetadataModstamp: profile.maxMetadataModstamp,
    ttlTimestamp: nowMs + ttlMs,
    profile,
  };
  await writeStorageValue(key, entry);
}

export async function invalidateConstraintProfile(
  orgId: string,
  objectApiName: string
): Promise<void> {
  await removeStorageValue(buildProfileCacheKey(orgId, objectApiName));
}

export async function getStudioSessions(orgId: string): Promise<StudioSession[]> {
  const key = buildSessionLedgerKey(orgId);
  const ledger = await readStorageValue<SessionLedgerEntry>(key);
  return ledger?.sessions || [];
}

export async function appendStudioSession(
  orgId: string,
  session: StudioSession
): Promise<StudioSession[]> {
  const key = buildSessionLedgerKey(orgId);
  const existing = await getStudioSessions(orgId);
  const updated = [session, ...existing].slice(0, 25);
  await writeStorageValue<SessionLedgerEntry>(key, {
    orgId,
    sessions: updated,
  });
  return updated;
}

export async function markSessionRolledBack(
  orgId: string,
  sessionId: string
): Promise<StudioSession[]> {
  const key = buildSessionLedgerKey(orgId);
  const existing = await getStudioSessions(orgId);
  const updated = existing.map((s) =>
    s.sessionId === sessionId ? { ...s, rolledBack: true } : s
  );
  await writeStorageValue<SessionLedgerEntry>(key, {
    orgId,
    sessions: updated,
  });
  return updated;
}

export async function clearStudioSessions(orgId: string): Promise<void> {
  await removeStorageValue(buildSessionLedgerKey(orgId));
}

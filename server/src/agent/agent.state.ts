import type {
  AgentAccountMetricSample,
  AgentMemoryEntry,
  AgentMemoryState,
  AgentMetricState,
  AgentObservationSnapshot,
  AgentPostMetricSample,
} from "./agent.types";

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function numberOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function recordOrNull(value: unknown): UnknownRecord | null {
  return isRecord(value) ? value : null;
}

/**
 * Reads the observation snapshots stored on an AgentTask result. Both the
 * current shape (`{ stats: { observations: [...] } }`) and a flat legacy shape
 * (`{ observations: [...] }`) are accepted so old queued tasks remain readable.
 */
export function readObservationSnapshots(
  result: unknown,
): AgentObservationSnapshot[] {
  const root = isRecord(result) ? result : null;
  const stats = root && isRecord(root.stats) ? root.stats : null;
  const raw = stats && Array.isArray(stats.observations)
    ? stats.observations
    : root && Array.isArray(root.observations)
      ? root.observations
      : [];

  return raw.flatMap((item) => {
    if (!isRecord(item)) return [];

    const key = stringOrNull(item.key);
    const platform = stringOrNull(item.platform);
    const externalId = stringOrNull(item.externalId);
    if (!key || !platform || !externalId) return [];

    return [{
      key,
      platform,
      kind: stringOrNull(item.kind) ?? "mention",
      externalId,
      author: stringOrNull(item.author),
      authorHandle: stringOrNull(item.authorHandle),
      text: stringOrNull(item.text),
      url: stringOrNull(item.url),
      observedAt: stringOrNull(item.observedAt) ?? new Date(0).toISOString(),
      sourcePublishedAt: stringOrNull(item.sourcePublishedAt),
      metrics: recordOrNull(item.metrics),
      payload: recordOrNull(item.payload),
    }];
  });
}

function readPostMetricSample(item: unknown): AgentPostMetricSample | null {
  if (!isRecord(item)) return null;

  const platform = stringOrNull(item.platform);
  const externalPostId = stringOrNull(item.externalPostId);
  if (!platform || !externalPostId) return null;

  return {
    platform,
    externalPostId,
    publicationId: stringOrNull(item.publicationId),
    body: stringOrNull(item.body) ?? "",
    capturedAt: stringOrNull(item.capturedAt) ?? new Date(0).toISOString(),
    impressions: numberOrZero(item.impressions),
    likes: numberOrZero(item.likes),
    replies: numberOrZero(item.replies),
    reposts: numberOrZero(item.reposts),
    quotes: numberOrZero(item.quotes),
    shares: numberOrZero(item.shares),
    engagements: numberOrZero(item.engagements),
    raw: recordOrNull(item.raw),
  };
}

function readAccountMetricSample(
  item: unknown,
): AgentAccountMetricSample | null {
  if (!isRecord(item)) return null;

  const platform = stringOrNull(item.platform);
  const accountHandle = stringOrNull(item.accountHandle);
  if (!platform || !accountHandle) return null;

  return {
    platform,
    accountHandle,
    socialAccountId: stringOrNull(item.socialAccountId) ?? "",
    capturedAt: stringOrNull(item.capturedAt) ?? new Date(0).toISOString(),
    followers: numberOrZero(item.followers),
    following: numberOrZero(item.following),
    posts: numberOrZero(item.posts),
    raw: recordOrNull(item.raw),
  };
}

export function readMetricState(value: unknown): AgentMetricState {
  const root = isRecord(value) ? value : {};

  const posts: Record<string, AgentPostMetricSample> = {};
  if (isRecord(root.posts)) {
    for (const [key, item] of Object.entries(root.posts)) {
      const sample = readPostMetricSample(item);
      if (sample) posts[key] = sample;
    }
  }

  const accounts: Record<string, AgentAccountMetricSample> = {};
  if (isRecord(root.accounts)) {
    for (const [key, item] of Object.entries(root.accounts)) {
      const sample = readAccountMetricSample(item);
      if (sample) accounts[key] = sample;
    }
  }

  const snapshots: Record<string, Record<string, unknown>> = {};
  if (isRecord(root.snapshots)) {
    for (const [key, item] of Object.entries(root.snapshots)) {
      if (isRecord(item)) snapshots[key] = item;
    }
  }

  const platformsObservedAt: Record<string, string> = {};
  if (isRecord(root.platformsObservedAt)) {
    for (const [key, value] of Object.entries(root.platformsObservedAt)) {
      const timestamp = stringOrNull(value);
      if (timestamp) platformsObservedAt[key] = timestamp;
    }
  }

  return { posts, accounts, snapshots, platformsObservedAt };
}

export function readMemoryState(value: unknown): AgentMemoryState {
  const root = isRecord(value) ? value : {};
  const memory: AgentMemoryState = {};

  for (const [key, item] of Object.entries(root)) {
    if (!isRecord(item)) continue;

    const entry: AgentMemoryEntry = {
      kind: stringOrNull(item.kind) ?? "insight",
      key: stringOrNull(item.key) ?? key,
      value: recordOrNull(item.value) ?? {},
      confidence: numberOrZero(item.confidence),
      evidenceCount: numberOrZero(item.evidenceCount),
      source: stringOrNull(item.source) ?? "agent",
      expiresAt: stringOrNull(item.expiresAt),
      updatedAt: stringOrNull(item.updatedAt) ?? new Date(0).toISOString(),
    };

    memory[key] = entry;
  }

  return memory;
}

/** Drops metric samples older than the retention window while keeping the
 * rolling snapshots that were already captured. */
export function pruneMetricState(
  state: AgentMetricState,
  now: Date,
  maxAgeMs: number,
): AgentMetricState {
  const cutoff = now.getTime() - maxAgeMs;
  const isRecent = (value: string): boolean => {
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) && timestamp >= cutoff;
  };

  return {
    posts: Object.fromEntries(
      Object.entries(state.posts).filter(([, sample]) =>
        isRecent(sample.capturedAt)
      ),
    ),
    accounts: Object.fromEntries(
      Object.entries(state.accounts).filter(([, sample]) =>
        isRecent(sample.capturedAt)
      ),
    ),
    snapshots: state.snapshots,
    platformsObservedAt: Object.fromEntries(
      Object.entries(state.platformsObservedAt ?? {}).filter(([, value]) =>
        isRecent(value)
      ),
    ),
  };
}

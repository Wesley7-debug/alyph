import { readMemoryState, readMetricState } from "./agent.state";
import type { AgentMemoryState } from "./agent.types";

const LEARNING_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const MEMORY_LIFETIME_MS = 45 * 24 * 60 * 60 * 1000;
const MIN_POSTS_FOR_LEARNING = 8;

interface LearningPost {
  platform: string;
  body: string;
  engagementRate: number;
}

function features(body: string): Set<string> {
  const text = body.trim();
  const lines = text.split(/\r?\n/).filter(Boolean);
  const result = new Set<string>();

  if (text.length <= 180) result.add("concise_copy");
  if (/^(what|how|why|when|where|who)\b|\?/.test(text.toLowerCase())) {
    result.add("question_led");
  }
  if (lines.length >= 3 || /(?:^|\s)[-•]\s/m.test(text)) {
    result.add("structured_copy");
  }
  if ((text.match(/#[\p{L}\p{N}_]+/gu) ?? []).length > 0) {
    result.add("uses_hashtags");
  }

  return result;
}

/**
 * Learns a small set of attributable content patterns from real post metrics.
 * It compares the top quartile with the full sample and stores only patterns
 * with enough posts and a meaningful lift. It does not infer causation.
 *
 * Metric samples and learned insights live in AgentPolicy JSON, so no separate
 * metric or memory tables are needed.
 */
export async function learnFromPostPerformance(
  now: Date,
  metrics: unknown,
  memory: unknown,
): Promise<{
  postsReviewed: number;
  memoriesUpdated: number;
  memory: AgentMemoryState;
}> {
  const metricState = readMetricState(metrics);
  const memoryState = readMemoryState(memory);
  const cutoff = now.getTime() - LEARNING_WINDOW_MS;
  const latestByPost = new Map<string, LearningPost>();

  for (const sample of Object.values(metricState.posts)) {
    const capturedAt = Date.parse(sample.capturedAt);
    if (!Number.isFinite(capturedAt) || capturedAt < cutoff) continue;
    if (sample.impressions <= 0) continue;

    const postKey = `${sample.platform}:${sample.externalPostId}`;
    if (latestByPost.has(postKey)) continue;

    const body = sample.body.trim();
    if (!body) continue;

    latestByPost.set(postKey, {
      platform: sample.platform,
      body,
      engagementRate: sample.engagements / sample.impressions,
    });
  }

  const posts = [...latestByPost.values()];
  if (posts.length < MIN_POSTS_FOR_LEARNING) {
    return { postsReviewed: posts.length, memoriesUpdated: 0, memory: memoryState };
  }

  const ranked = [...posts].sort(
    (left, right) => right.engagementRate - left.engagementRate,
  );
  const top = ranked.slice(0, Math.max(2, Math.ceil(ranked.length * 0.25)));
  const topRate =
    top.reduce((sum, post) => sum + post.engagementRate, 0) / top.length;
  const allRate =
    posts.reduce((sum, post) => sum + post.engagementRate, 0) / posts.length;
  const patterns = [
    "concise_copy",
    "question_led",
    "structured_copy",
    "uses_hashtags",
  ];
  let memoriesUpdated = 0;

  for (const pattern of patterns) {
    const allCount = posts.filter((post) =>
      features(post.body).has(pattern)
    ).length;
    const topCount = top.filter((post) =>
      features(post.body).has(pattern)
    ).length;
    const allShare = allCount / posts.length;
    const topShare = topCount / top.length;

    if (topCount < 2 || topShare < allShare + 0.2 || topRate <= allRate) {
      continue;
    }

    const lift = allRate > 0 ? topRate / allRate : 1;
    const confidence = Math.min(
      0.9,
      0.5 + Math.min(posts.length, 24) / 80 + Math.min(lift - 1, 1) * 0.15,
    );
    const value = {
      pattern,
      note: `${pattern.replaceAll("_", " ")} appeared in ${Math.round(topShare * 100)}% of the top-performing posts, compared with ${Math.round(allShare * 100)}% of the full sample.`,
      sampleSize: posts.length,
      topQuartileSize: top.length,
      averageEngagementRate: Number(allRate.toFixed(5)),
      topQuartileEngagementRate: Number(topRate.toFixed(5)),
      measuredAt: now.toISOString(),
    };

    const key = `content-pattern:${pattern}`;
    memoryState[`insight:${key}`] = {
      kind: "insight",
      key,
      value,
      confidence,
      evidenceCount: allCount,
      source: "post_metrics",
      expiresAt: new Date(now.getTime() + MEMORY_LIFETIME_MS).toISOString(),
      updatedAt: now.toISOString(),
    };
    memoriesUpdated += 1;
  }

  return { postsReviewed: posts.length, memoriesUpdated, memory: memoryState };
}

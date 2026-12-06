/**
 * Derives the logical post status from its per-account deliveries.
 *
 * A post with any delivery still pending stays in an active state. Ambiguous
 * outcomes win over partial success because they require a human check.
 */
export function derivePostStatus(
  statuses: string[],
  fallback: string,
): string {
  if (statuses.length === 0) return fallback;

  if (statuses.some((status) => status === "PUBLISHING")) {
    return "PUBLISHING";
  }

  if (statuses.every((status) => status === "PUBLISHED")) {
    return "PUBLISHED";
  }

  if (
    statuses.some((status) => status === "PENDING") &&
    statuses.some((status) => status === "PUBLISHED")
  ) {
    return "PUBLISHING";
  }

  if (statuses.some((status) => status === "NEEDS_REVIEW")) {
    return "NEEDS_REVIEW";
  }

  if (statuses.some((status) => status === "PUBLISHED")) {
    return "PARTIAL";
  }

  if (statuses.some((status) => status === "FAILED")) {
    return "FAILED";
  }

  if (statuses.every((status) => status === "CANCELLED")) {
    return "CANCELLED";
  }

  return fallback;
}

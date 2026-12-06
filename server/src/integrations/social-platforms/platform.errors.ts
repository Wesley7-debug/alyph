export interface PublishErrorOptions {
  code: string;
  retryable: boolean;
  /** The request may have succeeded even though the provider call failed. */
  ambiguous?: boolean;
  providerStatus?: number;
  retryAfterMs?: number;
  cause?: unknown;
}

/**
 * Typed failure returned by platform publishers. `retryable` is intentionally
 * conservative: only failures with a definitive transient outcome should be
 * retried automatically. Ambiguous network outcomes belong in NEEDS_REVIEW.
 */
export class PublishError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly ambiguous: boolean;
  readonly providerStatus?: number;
  readonly retryAfterMs?: number;

  constructor(message: string, options: PublishErrorOptions) {
    super(message, { cause: options.cause });
    this.name = "PublishError";
    this.code = options.code;
    this.retryable = options.retryable;
    this.ambiguous = options.ambiguous ?? false;
    this.providerStatus = options.providerStatus;
    this.retryAfterMs = options.retryAfterMs;
  }
}

export function toPublishError(
  error: unknown,
  fallback: Omit<PublishErrorOptions, "cause"> & { message: string },
): PublishError {
  if (error instanceof PublishError) return error;

  return new PublishError(fallback.message, {
    code: fallback.code,
    retryable: fallback.retryable,
    ambiguous: fallback.ambiguous,
    providerStatus: fallback.providerStatus,
    retryAfterMs: fallback.retryAfterMs,
    cause: error,
  });
}

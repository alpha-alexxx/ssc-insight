import type { StorageErrorCode } from "@/features/storage/errors";

/**
 * Turning a failed bucket response into an honest app error.
 *
 * Every non-2xx used to become `STORAGE_UNAVAILABLE — "not responding right
 * now"`. That sentence is right for a timeout and wrong for everything else: a
 * rejected signature, a revoked key and a mistyped bucket all arrived as
 * "network problem", which sends an operator to the wrong place entirely.
 *
 * S3-compatible providers answer failures with a small XML document:
 *
 *   <Error><Code>SignatureDoesNotMatch</Code><Message>…</Message></Error>
 *
 * The `Code` is the only part worth trusting, so it is all this reads. Pure, so
 * every verdict is a unit test rather than an experiment against a live bucket.
 */

export type StorageFailure = {
  code: StorageErrorCode;
  status: number;
  message: string;
  /** The provider's own code, when it gave one — for the server log only. */
  providerCode: string | null;
};

/** Codes meaning "we know who you claim to be, and it is not right". */
const CREDENTIAL_CODES = new Set([
  "SignatureDoesNotMatch",
  "InvalidAccessKeyId",
  "InvalidAccessKeyID",
  "AccessDenied",
  "AccessDeniedException",
  "Unauthorized",
  "AuthorizationHeaderMalformed",
  "InvalidToken",
  "ExpiredToken",
  "RequestTimeTooSkewed",
]);

const BUCKET_CODES = new Set([
  "NoSuchBucket",
  "NoSuchKey",
  "InvalidBucketName",
  "PermanentRedirect",
  "AuthorizationQueryParametersError",
  "IllegalLocationConstraintException",
]);

/** The provider's `<Code>`, or null when the body is not an S3 error. */
export function providerErrorCode(body: string): string | null {
  const match = /<Code>\s*([^<\s]{1,80})\s*<\/Code>/i.exec(body);
  return match ? match[1] : null;
}

/**
 * Bounded retry policy for the four idempotent S3 calls
 * (`client.ts` PUT/GET/HEAD/DELETE).
 *
 * Those verbs are safe to repeat against S3: a PUT writes the same bytes to
 * the same key or nothing, and a DELETE that already happened 404s and
 * succeeds. Only transient failures retry — network errors (a fetch throw,
 * including the per-attempt timeout) and 5xx/429 responses. A 4xx is a real
 * answer (credentials, permissions, a missing key) and returns immediately so
 * `classifyStorageFailure` can say what it means.
 */
export const STORAGE_RETRY_ATTEMPTS = 3;
const RETRY_BASE_MS = 250;

/** What a retryable status looks like: throttling, or a sick upstream. */
export function isRetryableStorageStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

/** Backoff before attempt N (2nd and 3rd): 250ms, then 500ms. */
export function retryDelayMs(attempt: number): number {
  return RETRY_BASE_MS * 2 ** (attempt - 2);
}

export function classifyStorageFailure(input: { status: number; body?: string }): StorageFailure {
  const providerCode = input.body ? providerErrorCode(input.body) : null;
  const status = input.status;

  if (providerCode && CREDENTIAL_CODES.has(providerCode)) {
    return {
      code: "STORAGE_CREDENTIALS_REJECTED",
      status: 502,
      message:
        `The storage bucket rejected these credentials (${providerCode}). ` +
        "Check STORAGE_KEY_ID and STORAGE_APPLICATION_KEY are a matching pair, " +
        "that the key still exists, and that it may read and write this bucket. " +
        "Run `npm run check:storage` to test them without uploading anything.",
      providerCode,
    };
  }

  if (providerCode && BUCKET_CODES.has(providerCode)) {
    return {
      code: "STORAGE_BUCKET_NOT_FOUND",
      status: 502,
      message:
        `Cloud storage could not open the bucket (${providerCode}). ` +
        "Check STORAGE_BUCKET and STORAGE_REGION against the bucket page, and " +
        "that the endpoint is the S3 endpoint for that region.",
      providerCode,
    };
  }

  // 401/403 without a parseable body is still an authorisation problem.
  if (status === 401 || status === 403) {
    return {
      code: "STORAGE_CREDENTIALS_REJECTED",
      status: 502,
      message:
        "The storage bucket refused this request. Check STORAGE_KEY_ID, " +
        "STORAGE_APPLICATION_KEY and the key's capabilities. " +
        "Run `npm run check:storage` to test them without uploading anything.",
      providerCode,
    };
  }

  return {
    code: "STORAGE_UNAVAILABLE",
    status: 503,
    message:
      status >= 500
        ? "The storage provider is having trouble. Try again shortly."
        : "Cloud storage is not responding right now. Try again shortly.",
    providerCode,
  };
}

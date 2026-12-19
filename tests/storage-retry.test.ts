import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isRetryableStorageStatus,
  retryDelayMs,
  STORAGE_RETRY_ATTEMPTS,
} from "../src/features/storage/s3-error";

/**
 * The bounded retry policy for the four idempotent S3 calls. The rule that
 * matters: transient sickness (throttle, 5xx) gets another chance; a real
 * answer (4xx) is never retried, because retrying "bad credentials" is just
 * three more failures with a delay.
 */

test("throttling and 5xx responses retry", () => {
  assert.equal(isRetryableStorageStatus(429), true);
  assert.equal(isRetryableStorageStatus(500), true);
  assert.equal(isRetryableStorageStatus(502), true);
  assert.equal(isRetryableStorageStatus(503), true);
  assert.equal(isRetryableStorageStatus(507), true);
});

test("success and every client error return immediately", () => {
  assert.equal(isRetryableStorageStatus(200), false);
  assert.equal(isRetryableStorageStatus(204), false);
  assert.equal(isRetryableStorageStatus(301), false);
  assert.equal(isRetryableStorageStatus(400), false);
  assert.equal(isRetryableStorageStatus(403), false);
  assert.equal(isRetryableStorageStatus(404), false);
  assert.equal(isRetryableStorageStatus(409), false);
});

test("attempts are bounded and the backoff grows but stays small", () => {
  assert.equal(STORAGE_RETRY_ATTEMPTS, 3);
  assert.equal(retryDelayMs(2), 250);
  assert.equal(retryDelayMs(3), 500);
  // Total added latency across all retries stays under a second.
  let total = 0;
  for (let attempt = 2; attempt <= STORAGE_RETRY_ATTEMPTS; attempt += 1) {
    total += retryDelayMs(attempt);
  }
  assert.ok(total < 1000, `total backoff ${total}ms should stay under 1s`);
});

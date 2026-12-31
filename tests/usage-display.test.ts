import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clientUsageLimits,
  personalLimitsConfig,
  USER_KEY_SAFETY_LIMITS,
} from "../src/features/ai/resolve-core";
import { coachUsageLine, usageLimitRows } from "../src/features/ai/usage-display";
import type { AiUsageSummary } from "../src/features/ai/client-types";

const resetAt = "2027-01-01T18:30:00.000Z";

function usage(overrides: Partial<AiUsageSummary> = {}): AiUsageSummary {
  return {
    day: "2026-12-31",
    requests: 5,
    tokens: 1_234,
    limits: { requests: null, tokens: null },
    resetAt,
    retryAfterSeconds: 3600,
    ...overrides,
  };
}

test("personal-key usage rows show counts with no cap and no reset countdown", () => {
  const rows = usageLimitRows(usage());
  assert.deepEqual(
    rows.map((row) => ({
      id: row.id,
      label: row.label,
      used: row.used,
      limit: row.limit,
      unit: row.unit,
      hasReset: row.resetsAt !== undefined,
    })),
    [
      {
        id: "requests",
        label: "Requests today",
        used: 5,
        limit: null,
        unit: "requests",
        hasReset: false,
      },
      {
        id: "tokens",
        label: "Tokens today",
        used: 1_234,
        limit: null,
        unit: "tokens",
        hasReset: false,
      },
    ],
  );
  assert.deepEqual(usageLimitRows(null), []);
});

test("shared-key usage rows keep caps and reset timestamps", () => {
  const rows = usageLimitRows(
    usage({ requests: 3, tokens: 1_200, limits: { requests: 50, tokens: 800_000 } }),
  );
  assert.equal(rows[0]!.limit, 50);
  assert.equal(rows[1]!.limit, 800_000);
  assert.ok(rows[0]!.resetsAt instanceof Date);
  assert.equal(rows[0]!.resetsAt!.toISOString(), resetAt);
  assert.equal(rows[1]!.resetsAt!.toISOString(), resetAt);
});

test("coach usage line uses No daily cap for personal keys and ratios for shared keys", () => {
  assert.equal(coachUsageLine(usage()), "Today: 5 requests · 1,234 tokens charged · No daily cap");
  assert.equal(
    coachUsageLine(
      usage({ requests: 3, tokens: 1_200, limits: { requests: 50, tokens: 800_000 } }),
    ),
    "Today: 3 / 50 requests · 1,200 tokens charged",
  );
});

test("personal quotas are unlimited end-to-end and serialize as null limits", () => {
  assert.deepEqual(USER_KEY_SAFETY_LIMITS, { requests: Infinity, tokens: Infinity });
  assert.deepEqual(personalLimitsConfig(), {
    dailyRequestLimit: Infinity,
    dailyTokenLimit: Infinity,
  });
  assert.deepEqual(clientUsageLimits({ requests: Infinity, tokens: Infinity }), {
    requests: null,
    tokens: null,
  });
  assert.deepEqual(clientUsageLimits({ requests: 50, tokens: 800_000 }), {
    requests: 50,
    tokens: 800_000,
  });
  assert.deepEqual(clientUsageLimits({ requests: Infinity, tokens: 800_000 }), {
    requests: null,
    tokens: 800_000,
  });
});

test("the resolved personal config no longer carries a stale 400 request cap", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const root = join(import.meta.dirname, "..");
  const resolve = readFileSync(join(root, "src/features/ai/resolve.ts"), "utf8");
  assert.match(resolve, /personalLimitsConfig\(\)/);
  assert.doesNotMatch(resolve, /dailyRequestLimit:\s*400\b/);
  const embedding = readFileSync(join(root, "src/features/ai/embedding-resolve.ts"), "utf8");
  assert.match(embedding, /personalLimitsConfig\(\)/);
  assert.doesNotMatch(embedding, /dailyRequestLimit\s*\?\?\s*400\b/);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  describeShareExpiry,
  expiresAtFor,
  expirySecondsFor,
  isShareExpired,
  isValidShareToken,
  sharePreviewMode,
  shareUrlFor,
  SHARE_DEFAULT_EXPIRY,
  SHARE_EXPIRY_OPTIONS,
  isShareExpiryId,
} from "../src/lib/storage/share-core";

/**
 * The share-link rules, tested as pure functions.
 *
 * A share token is the one credential in the app that a stranger holds, so the
 * decisions worth asserting are the ones that could go wrong silently: whether a
 * link has expired, whether a token shape is plausible, and whether a kind can
 * be shown in a browser. None of these touch the database, so every verdict here
 * is an experiment-free unit test.
 */

const NOW = new Date("2026-12-03T10:00:00.000Z");

test("the default expiry is a week", () => {
  assert.equal(SHARE_DEFAULT_EXPIRY, "7d");
  assert.equal(expirySecondsFor(SHARE_DEFAULT_EXPIRY), 7 * 24 * 60 * 60);
});

test("every preset maps to its own window, and only 'never' has no expiry", () => {
  const expected: Record<string, number | null> = {
    "24h": 24 * 60 * 60,
    "7d": 7 * 24 * 60 * 60,
    "30d": 30 * 24 * 60 * 60,
    never: null,
  };
  for (const option of SHARE_EXPIRY_OPTIONS) {
    assert.equal(
      expirySecondsFor(option.id),
      expected[option.id],
      `${option.id} should be ${expected[option.id]}`,
    );
  }
});

test("an unknown expiry id falls back to the week default, never to forever", () => {
  // The safe direction matters: a typo must not mint a permanent link.
  assert.equal(expirySecondsFor("nonsense"), 7 * 24 * 60 * 60);
  assert.notEqual(expiresAtFor("nonsense", NOW), null);
});

test("expiresAtFor adds the window to the given instant", () => {
  const sevenDays = expiresAtFor("7d", NOW);
  assert.ok(sevenDays);
  assert.equal(
    sevenDays.getTime() - NOW.getTime(),
    7 * 24 * 60 * 60 * 1000,
  );
});

test("'never' produces no expiry instant at all", () => {
  assert.equal(expiresAtFor("never", NOW), null);
});

test("isShareExpiryId accepts the presets and rejects anything else", () => {
  for (const option of SHARE_EXPIRY_OPTIONS) {
    assert.equal(isShareExpiryId(option.id), true, option.id);
  }
  assert.equal(isShareExpiryId("1y"), false);
  assert.equal(isShareExpiryId(""), false);
});

test("a link with no expiry is never expired", () => {
  assert.equal(isShareExpired(null, NOW), false);
});

test("a link past its instant is expired, and the boundary counts as expired", () => {
  assert.equal(isShareExpired(new Date(NOW.getTime() - 1), NOW), true);
  assert.equal(isShareExpired(new Date(NOW.getTime()), NOW), true);
  assert.equal(isShareExpired(new Date(NOW.getTime() + 1), NOW), false);
});

test("an unreadable expiry date fails closed", () => {
  // Refusing a link whose clock we cannot read is safe; honouring it is not.
  assert.equal(isShareExpired(new Date(Number.NaN), NOW), true);
});

test("a token must look like 32 random bytes in base64url", () => {
  assert.equal(isValidShareToken("a".repeat(43)), true);
  assert.equal(isValidShareToken("A-Z_a-z0-9".padEnd(43, "x")), true);
  // Too short, too long, and characters base64url cannot produce.
  assert.equal(isValidShareToken("short"), false);
  assert.equal(isValidShareToken("a".repeat(20)), false);
  assert.equal(isValidShareToken("a".repeat(65)), false);
  assert.equal(isValidShareToken("a".repeat(20) + "/" + "a".repeat(22)), false);
  assert.equal(isValidShareToken("a".repeat(20) + "+" + "a".repeat(22)), false);
  assert.equal(isValidShareToken(""), false);
});

test("a share URL is absolute and lives under /s/", () => {
  assert.equal(
    shareUrlFor("https://example.com", "abc123"),
    "https://example.com/s/abc123",
  );
  // A trailing slash on the origin must not become a double slash.
  assert.equal(
    shareUrlFor("https://example.com/", "abc123"),
    "https://example.com/s/abc123",
  );
});

test("expiry reads in whole units a person would say", () => {
  const in30m = new Date(NOW.getTime() + 30 * 60_000);
  const in5h = new Date(NOW.getTime() + 5 * 3600_000);
  const in3d = new Date(NOW.getTime() + 3 * 86400_000);
  assert.equal(describeShareExpiry(in30m, NOW), "Expires in 30 minutes");
  assert.equal(describeShareExpiry(in5h, NOW), "Expires in 5 hours");
  assert.equal(describeShareExpiry(in3d, NOW), "Expires in 3 days");
  assert.equal(describeShareExpiry(null, NOW), "Never expires");
  assert.equal(
    describeShareExpiry(new Date(NOW.getTime() - 1000), NOW),
    "Expired",
  );
});

test("singular units are not pluralised", () => {
  assert.equal(
    describeShareExpiry(new Date(NOW.getTime() + 60_000), NOW),
    "Expires in 1 minute",
  );
  assert.equal(
    describeShareExpiry(new Date(NOW.getTime() + 3600_000), NOW),
    "Expires in 1 hour",
  );
});

test("only genuinely viewable kinds preview inline", () => {
  assert.equal(sharePreviewMode("image"), "image");
  assert.equal(sharePreviewMode("video"), "video");
  assert.equal(sharePreviewMode("audio"), "audio");
  assert.equal(sharePreviewMode("pdf"), "pdf");
  // Everything else downloads: this app never opens an archive or office file.
  for (const kind of ["archive", "doc", "sheet", "text", "other"]) {
    assert.equal(sharePreviewMode(kind), "download", kind);
  }
});

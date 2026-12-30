import { test } from "node:test";
import assert from "node:assert/strict";
import { completeDecision, presignDecision } from "../src/features/storage/presign-core";
import { objectKeyPrefix } from "../src/features/storage/keys-core";
import { DOCUMENT_LIMITS } from "../src/features/plans/documents-core";

/**
 * The presign path's refusals. Everything here is decided BEFORE a byte moves,
 * which is the whole point of asking first: a doomed upload must never reach
 * the bucket.
 */

const LIMITS = {
  quotaBytes: 1000,
  quotaFiles: 3,
  maxUploadBytes: 500,
};
const EMPTY = { usedBytes: 0, usedFiles: 0 };

test("a presign within every limit is allowed", () => {
  assert.deepEqual(
    presignDecision({
      byteSize: 400,
      contentType: "video/mp4",
      source: "library",
      usage: EMPTY,
      limits: LIMITS,
    }),
    { ok: true },
  );
});

test("over the per-file ceiling is refused with the number", () => {
  const decision = presignDecision({
    byteSize: 501,
    contentType: "video/mp4",
    source: "library",
    usage: EMPTY,
    limits: LIMITS,
  });
  assert.equal(decision.ok, false);
  if (decision.ok) return;
  assert.equal(decision.code, "TOO_LARGE");
  // The ceiling is quoted in the units it actually has (500 bytes here, 100 MB
  // in a real deployment), so the message never lies about the number.
  assert.match(decision.message, /up to 500 B/);
});

test("Ask documents accept exactly 50 MiB, while general storage keeps its configured ceiling", () => {
  const limits = { ...LIMITS, maxUploadBytes: 100 * 1024 * 1024, quotaBytes: 150 * 1024 * 1024 };
  const within = {
    byteSize: 50 * 1024 * 1024,
    contentType: "application/pdf",
    source: "chat" as const,
    usage: EMPTY,
    limits,
  };
  assert.equal(presignDecision(within).ok, true);
  assert.equal(presignDecision({ ...within, byteSize: within.byteSize + 1 }).ok, false);
  assert.equal(
    presignDecision({ ...within, source: "library" as const, byteSize: 60 * 1024 * 1024 }).ok,
    true,
  );
});

test("the declared type must be allowed for the source", () => {
  // The bytes have not arrived yet, so this checks the claim — File.type.
  const video = presignDecision({
    byteSize: 400,
    contentType: "video/mp4",
    source: "chat",
    usage: EMPTY,
    limits: LIMITS,
  });
  assert.equal(video.ok, false);
  if (!video.ok) assert.equal(video.code, "UNSUPPORTED");

  const document = presignDecision({
    byteSize: 400,
    contentType: "application/pdf",
    source: "schedule",
    usage: EMPTY,
    limits: LIMITS,
  });
  assert.equal(document.ok, true);
});

test("schedule presigns are held to the same 3 MiB document ceiling as completion", () => {
  const limits = {
    quotaBytes: 200 * 1024 * 1024,
    quotaFiles: 50,
    maxUploadBytes: 100 * 1024 * 1024,
  };
  const within = presignDecision({
    byteSize: DOCUMENT_LIMITS.bytes,
    contentType: "application/pdf",
    source: "schedule",
    usage: EMPTY,
    limits,
  });
  assert.equal(within.ok, true);
  // `complete` downloads and refuses anything over DOCUMENT_LIMITS.bytes, so a
  // presign for a larger schedule document only wastes an upload.
  const over = presignDecision({
    byteSize: DOCUMENT_LIMITS.bytes + 1,
    contentType: "application/pdf",
    source: "schedule",
    usage: EMPTY,
    limits,
  });
  assert.equal(over.ok, false);
  if (!over.ok) {
    assert.equal(over.code, "TOO_LARGE");
    assert.match(over.message, /3\.0 MB/);
  }
});

test("quota is refused before any byte is requested", () => {
  const fullBytes = presignDecision({
    byteSize: 400,
    contentType: "video/mp4",
    source: "library",
    usage: { usedBytes: 700, usedFiles: 1 },
    limits: LIMITS,
  });
  assert.equal(fullBytes.ok, false);
  if (!fullBytes.ok) assert.equal(fullBytes.code, "QUOTA_BYTES");

  const fullFiles = presignDecision({
    byteSize: 400,
    contentType: "video/mp4",
    source: "library",
    usage: { usedBytes: 100, usedFiles: 3 },
    limits: LIMITS,
  });
  assert.equal(fullFiles.ok, false);
  if (!fullFiles.ok) assert.equal(fullFiles.code, "QUOTA_FILES");
});

test("a zero-byte presign is refused", () => {
  const decision = presignDecision({
    byteSize: 0,
    contentType: "video/mp4",
    source: "library",
    usage: EMPTY,
    limits: LIMITS,
  });
  assert.equal(decision.ok, false);
  if (!decision.ok) assert.equal(decision.code, "TOO_LARGE");
});

test("complete only accepts a key this server issued for this account", () => {
  const prefix = objectKeyPrefix("user-a");
  // The prefix must match objectKey's real shape: v1/<16 hex of the owner>/.
  assert.match(prefix, /^v1\/[0-9a-f]{16}\/$/);
  assert.deepEqual(
    completeDecision({
      objectKey: `${prefix}some-uuid`,
      expectedPrefix: prefix,
      declaredSize: 100,
      actualSize: 100,
    }),
    { ok: true },
  );

  const foreign = completeDecision({
    objectKey: "v1/other-owner-hex/uuid",
    expectedPrefix: prefix,
    declaredSize: 100,
    actualSize: 100,
  });
  assert.equal(foreign.ok, false);
  if (!foreign.ok) assert.equal(foreign.code, "FOREIGN_KEY");

  // A forged path with the raw user id in it fails the prefix check.
  const forged = completeDecision({
    objectKey: "v1/user-a/secret.png",
    expectedPrefix: prefix,
    declaredSize: 100,
    actualSize: 100,
  });
  assert.equal(forged.ok, false);
  if (!forged.ok) assert.equal(forged.code, "FOREIGN_KEY");
});

test("an abandoned upload claims nothing", () => {
  const decision = completeDecision({
    objectKey: `${objectKeyPrefix("user-a")}uuid`,
    expectedPrefix: objectKeyPrefix("user-a"),
    declaredSize: 100,
    actualSize: null,
  });
  assert.equal(decision.ok, false);
  if (!decision.ok) assert.equal(decision.code, "NOT_UPLOADED");
});

test("a truncated upload is refused even though the object exists", () => {
  const decision = completeDecision({
    objectKey: `${objectKeyPrefix("user-a")}uuid`,
    expectedPrefix: objectKeyPrefix("user-a"),
    declaredSize: 100,
    actualSize: 42,
  });
  assert.equal(decision.ok, false);
  if (!decision.ok) assert.equal(decision.code, "SIZE_MISMATCH");
});

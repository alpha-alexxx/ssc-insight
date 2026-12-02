import { test } from "node:test";
import assert from "node:assert/strict";
import {
  allowedForSource,
  contentHash,
  kindForMime,
  objectKey,
  sanitiseFileName,
  sniffMime,
} from "../src/lib/storage/keys-core";

/**
 * Upload guards. Every one of these runs before a byte is written, so a wrong
 * answer here is either a bucket full of garbage or a rejected valid document.
 */

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => new TextEncoder().encode(text);

const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0);
const WEBP = new Uint8Array([
  ...ascii("RIFF"),
  0, 0, 0, 0,
  ...ascii("WEBP"),
  0,
]);
const PDF = ascii("%PDF-1.7\n");
const ZIP = bytes(0x50, 0x4b, 0x03, 0x04, 0, 0);

test("object keys carry no user id, name or email", () => {
  const key = objectKey("user_2abcDEFghi", "8f14e45f-ea0a-4b7c-9c1d-2b1a9f0e5d3c");
  assert.match(key, /^v1\/[0-9a-f]{16}\/[0-9a-f-]{36}$/);
  assert.ok(!key.includes("user_2abcDEFghi"));
  // Deterministic per account, so listing a prefix is cheap and failure-free.
  assert.equal(key.split("/")[1], objectKey("user_2abcDEFghi", "x").split("/")[1]);
  assert.notEqual(
    objectKey("someone-else", "id").split("/")[1],
    objectKey("user_2abcDEFghi", "id").split("/")[1],
  );
});

test("images are identified by content, not by their extension", () => {
  assert.equal(sniffMime(PNG, "shot.png"), "image/png");
  assert.equal(sniffMime(JPEG, "shot.jpg"), "image/jpeg");
  assert.equal(sniffMime(WEBP, "shot.webp"), "image/webp");
  // A PDF named .png is a PDF.
  assert.equal(sniffMime(PDF, "shot.png"), "application/pdf");
});

test("OOXML containers are told apart by name; any other zip is refused", () => {
  assert.equal(
    sniffMime(ZIP, "plan.docx"),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  assert.equal(
    sniffMime(ZIP, "plan.xlsx"),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  assert.equal(sniffMime(ZIP, "plan.zip"), null);
  assert.equal(sniffMime(ZIP, "plan"), null);
});

test("plain text is accepted only when it really looks like text", () => {
  assert.equal(sniffMime(ascii("day,subject\n1,quant\n"), "plan.csv"), "text/csv");
  assert.equal(sniffMime(ascii("Day 1: quant"), "plan.txt"), "text/plain");
  // A NUL byte inside the first half-kilobyte is the "not text" signal; the
  // same unknown bytes with a .csv name must still be refused.
  assert.equal(sniffMime(bytes(1, 2, 0, 4), "plan.csv"), null);
  assert.equal(sniffMime(bytes(1, 2, 3, 4), "plan.csv"), null);
  assert.equal(sniffMime(bytes(1, 2, 3, 4), "plan.bin"), null);
  assert.equal(sniffMime(bytes(), "empty.txt"), null);
});

test("each flow accepts only what it can actually use", () => {
  for (const mime of ["image/png", "image/jpeg", "image/webp"]) {
    assert.equal(allowedForSource("chat", mime), true, mime);
    assert.equal(allowedForSource("schedule", mime), false, mime);
  }
  for (const mime of [
    "application/pdf",
    "text/csv",
    "text/plain",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ]) {
    assert.equal(allowedForSource("schedule", mime), true, mime);
    assert.equal(allowedForSource("chat", mime), false, mime);
  }
  // The vision contract's own four types, plus anything unrecognised.
  assert.equal(allowedForSource("chat", "image/gif"), false);
  assert.equal(allowedForSource("schedule", "application/zip"), false);
});

test("kind is derived from the mime, and unknown types stay other", () => {
  assert.equal(kindForMime("image/jpeg; charset=binary"), "image");
  assert.equal(kindForMime("application/pdf"), "pdf");
  assert.equal(kindForMime("text/csv"), "text");
  assert.equal(kindForMime("application/zip"), "other");
});

test("file names are made safe, bounded and never empty", () => {
  assert.equal(sanitiseFileName("mock scorecard.png"), "mock scorecard.png");
  // Path separators and shell-ish characters become spaces, not a traversal.
  assert.equal(sanitiseFileName("../../etc/passwd"), "etc passwd");
  assert.equal(sanitiseFileName("a\\b:c*d?e\"f<g>h|i"), "a b c d e f g h i");
  // The shared character policy strips control, bidi and zero-width marks, and
  // a name that was nothing but those marks has no leading dot left to keep.
  assert.equal(sanitiseFileName("sc\u202Eore.png"), "score.png");
  assert.equal(sanitiseFileName("\u0000\u0007.png"), "png");
  assert.equal(sanitiseFileName("   "), "Untitled jpg");
  assert.equal(sanitiseFileName("", "pdf"), "Untitled pdf");
  assert.equal(sanitiseFileName("x".repeat(400)).length, 200);
});

test("content hash is the dedupe identity", () => {
  assert.equal(contentHash(ascii("same")), contentHash(ascii("same")));
  assert.notEqual(contentHash(ascii("same")), contentHash(ascii("different")));
  assert.match(contentHash(ascii("same")), /^[0-9a-f]{64}$/);
});

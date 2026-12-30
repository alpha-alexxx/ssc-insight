import { test } from "node:test";
import assert from "node:assert/strict";
import {
  allowedForSource,
  contentHash,
  kindForMime,
  objectKey,
  sanitiseFileName,
  sniffMime,
} from "../src/features/storage/keys-core";

/**
 * Upload guards. Every one of these runs before a byte is written, so a wrong
 * answer here is either a bucket full of garbage or a rejected valid document.
 */

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => new TextEncoder().encode(text);

const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0);
const WEBP = new Uint8Array([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP"), 0]);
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

test("OOXML containers and plain archives share magic bytes, split by name", () => {
  assert.equal(
    sniffMime(ZIP, "plan.docx"),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  assert.equal(
    sniffMime(ZIP, "plan.xlsx"),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  // A plain archive is now storable — and explicitly never opened in the app.
  assert.equal(sniffMime(ZIP, "plan.zip"), "application/zip");
  // ZIP and OOXML share the same leading bytes. `sniffMime` returns an archive
  // for other extensions; this flow never stores one as a document.
  assert.equal(sniffMime(ZIP, "plan"), "application/zip");
  assert.equal(sniffMime(ZIP, "plan.exe"), "application/zip");
});

test("video, audio and archives are recognised by their own signatures", () => {
  const MP4 = new Uint8Array([0, 0, 0, 0x20, ...ascii("ftypisom"), 0, 0, 0, 0]);
  const WEBM = bytes(0x1a, 0x45, 0xdf, 0xa3, 0, 0);
  const OGG = new Uint8Array([...ascii("OggS"), 0, 2, 0, 0]);
  const WAV = new Uint8Array([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WAVE"), 0, 0]);
  const MP3_TAG = new Uint8Array([...ascii("ID3"), 3, 0, 0, 0, 0, 0, 0]);
  const MP3_FRAME = bytes(0xff, 0xfb, 0x90, 0x00);
  const RAR = new Uint8Array([...ascii("Rar!"), 0, 0]);

  assert.equal(sniffMime(MP4, "clip.mp4"), "video/mp4");
  assert.equal(sniffMime(WEBM, "clip.webm"), "video/webm");
  assert.equal(sniffMime(OGG, "note.ogg"), "audio/ogg");
  assert.equal(sniffMime(WAV, "note.wav"), "audio/wav");
  assert.equal(sniffMime(MP3_TAG, "song.mp3"), "audio/mpeg");
  assert.equal(sniffMime(MP3_FRAME, "song.mp3"), "audio/mpeg");
  assert.equal(sniffMime(RAR, "bundle.rar"), "application/vnd.rar");
  // A WebP is a RIFF too: the bytes at offset 8 are what keep them apart.
  assert.equal(sniffMime(WEBP, "shot.webp"), "image/webp");
  assert.equal(sniffMime(WAV, "shot.webp"), "audio/wav");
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

test("plain text is recognised when the 512-byte probe splits a UTF-8 character", () => {
  // The head probe stops at byte 512. With 511 ASCII bytes first, the lead byte
  // of the next multi-byte character sits at index 511, so a fatal decode of
  // the raw slice throws even though the file is valid UTF-8 text.
  const txt = ascii(`${"a".repeat(511)}é`);
  const csv = ascii(`${"a".repeat(511)}é,1`);
  const json = ascii(JSON.stringify({ text: `${"a".repeat(502)}é` }));
  assert.equal(sniffMime(txt, "notes.txt"), "text/plain");
  assert.equal(sniffMime(csv, "notes.csv"), "text/csv");
  assert.equal(sniffMime(json, "notes.json"), "application/json");
  // Garbage inside the probe still reads as binary, not as a sliced character.
  const bad = new Uint8Array(600).fill(0x61);
  bad[10] = 0xff;
  assert.equal(sniffMime(bad, "notes.txt"), null);
});

test("each flow accepts only what it can actually use", () => {
  // The composer sends images to a vision model, so nothing else belongs there.
  for (const mime of ["image/png", "image/jpeg", "image/webp"]) {
    assert.equal(allowedForSource("chat", mime), true, mime);
    assert.equal(allowedForSource("schedule", mime), false, mime);
    assert.equal(allowedForSource("library", mime), true, mime);
  }
  // The importer parses documents.
  for (const mime of [
    "application/pdf",
    "text/csv",
    "text/plain",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ]) {
    assert.equal(allowedForSource("schedule", mime), true, mime);
    assert.equal(allowedForSource("chat", mime), true, mime);
    assert.equal(allowedForSource("library", mime), true, mime);
  }
  // Only the plain file store takes media and archives.
  for (const mime of [
    "video/mp4",
    "video/webm",
    "audio/mpeg",
    "audio/wav",
    "application/zip",
    "application/vnd.rar",
  ]) {
    assert.equal(allowedForSource("library", mime), true, mime);
    assert.equal(allowedForSource("chat", mime), false, mime);
    assert.equal(allowedForSource("schedule", mime), false, mime);
  }
  assert.equal(allowedForSource("library", "image/gif"), true);
  assert.equal(allowedForSource("library", "application/x-msdownload"), false);
});

test("kind is derived from the mime, and unknown types stay other", () => {
  assert.equal(kindForMime("image/jpeg; charset=binary"), "image");
  assert.equal(kindForMime("application/pdf"), "pdf");
  assert.equal(kindForMime("text/csv"), "text");
  assert.equal(kindForMime("video/mp4"), "video");
  assert.equal(kindForMime("audio/mpeg"), "audio");
  assert.equal(kindForMime("application/zip"), "archive");
  assert.equal(kindForMime("application/x-msdownload"), "other");
});

test("file names are made safe, bounded and never empty", () => {
  assert.equal(sanitiseFileName("mock scorecard.png"), "mock scorecard.png");
  // Path separators and shell-ish characters become spaces, not a traversal.
  assert.equal(sanitiseFileName("../../etc/passwd"), "etc passwd");
  assert.equal(sanitiseFileName('a\\b:c*d?e"f<g>h|i'), "a b c d e f g h i");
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

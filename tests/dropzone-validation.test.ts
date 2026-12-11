import assert from "node:assert/strict";
import test from "node:test";

import { validateDropzoneFiles } from "../src/components/hyperblur/dropzone";

function file(name: string, size: number, type: string, lastModified: number) {
  return new File([new Uint8Array(size)], name, { type, lastModified });
}

test("rejects unsupported, oversized, and exact duplicate files", () => {
  const existing = file("report.pdf", 8, "application/pdf", 100);
  const result = validateDropzoneFiles(
    [
      file("report.pdf", 8, "application/pdf", 100),
      file("report.pdf", 8, "application/pdf", 101),
      file("notes.txt", 4, "text/plain", 200),
      file("large.pdf", 11, "application/pdf", 300),
    ],
    {
      accept: ".pdf,application/pdf",
      maxSize: 10,
      maxFiles: 10,
      existingFiles: [existing],
    },
  );

  assert.deepEqual(
    result.accepted.map((entry) => entry.lastModified),
    [101],
  );
  assert.deepEqual(
    result.rejected.map(({ name }) => name),
    ["report.pdf", "notes.txt", "large.pdf"],
  );
  assert.match(result.rejected[0].reason, /already added/);
  assert.match(result.rejected[1].reason, /type is not accepted/);
  assert.match(result.rejected[2].reason, /10 B limit/);
});

test("counts existing and incoming files toward the total cap", () => {
  const result = validateDropzoneFiles(
    [file("second.png", 1, "image/png", 2), file("third.png", 1, "image/png", 3)],
    { maxFiles: 2, existingFiles: [file("first.png", 1, "image/png", 1)] },
  );

  assert.deepEqual(
    result.accepted.map((entry) => entry.name),
    ["second.png"],
  );
  assert.deepEqual(result.rejected, [{ name: "third.png", reason: "Only 2 files are allowed." }]);
});

test("zero maxFiles rejects every file", () => {
  const result = validateDropzoneFiles([file("first.png", 1, "image/png", 1)], {
    maxFiles: 0,
  });

  assert.deepEqual(result.accepted, []);
  assert.deepEqual(result.rejected, [{ name: "first.png", reason: "Only 0 files are allowed." }]);
});

test("single-file selection can replace a different existing file", () => {
  const oldFile = file("old.pdf", 1, "application/pdf", 1);
  const result = validateDropzoneFiles([file("new.pdf", 1, "application/pdf", 2)], {
    maxFiles: 6,
    multiple: false,
    existingFiles: [oldFile],
  });

  assert.deepEqual(
    result.accepted.map((entry) => entry.name),
    ["new.pdf"],
  );
  assert.deepEqual(result.rejected, []);
});

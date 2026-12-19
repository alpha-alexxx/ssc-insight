import assert from "node:assert/strict";
import { test } from "node:test";
import { createUploadQueue, type UploadTransfer } from "../src/features/storage/upload-queue";
import type { CloudFileUploadResult } from "../src/features/storage/file-view";

const stored = (id: string): CloudFileUploadResult => ({
  file: {
    id,
    name: `${id}.txt`,
    kind: "text",
    source: "library",
    contentType: "text/plain",
    byteSize: 4,
    folderId: null,
    createdAt: "2026-12-06T08:00:00.000Z",
    deleteAfter: null,
    hoursLeft: null,
    url: null,
    downloadUrl: null,
  },
  deduped: false,
  usage: { usedFiles: 1, usedBytes: 4, quotaFiles: 500, quotaBytes: 1000000000 },
});
const options = { source: "library" as const, folderId: "folder-a", origin: "/storage" };
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

// A route unsubscribing must never cancel a transfer owned by the workspace.
test("unsubscribing a page preserves its transfer and captured destination", async () => {
  let finish!: (result: CloudFileUploadResult) => void;
  let request!: Parameters<UploadTransfer>[0];
  const saved: string[] = [];
  const queue = createUploadQueue(
    (input) => {
      request = input;
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
    (result) => saved.push(result.file.id),
  );
  const unsubscribe = queue.subscribe(() => undefined);
  const batch = queue.enqueue([new File(["test"], "test.txt")], options);
  await tick();
  unsubscribe();
  assert.equal(request.signal.aborted, false);
  assert.equal(request.folderId, "folder-a");
  request.onProgress(0.4);
  assert.equal(queue.getSnapshot()[0].progress, 0.4);
  request.onProgress(1);
  assert.equal(
    queue.getSnapshot()[0].status,
    "saving",
    "bytes sent does not mean the file was saved",
  );
  finish(stored("first"));
  assert.deepEqual(
    (await batch.result).map((file) => file.id),
    ["first"],
  );
  assert.deepEqual(saved, ["first"]);
  assert.equal(queue.getSnapshot()[0].status, "done");
});

test("a failed file does not skip queued files or their refresh notifications", async () => {
  const seen: string[] = [];
  const queue = createUploadQueue(
    async ({ file }) => {
      if (file.name === "bad.txt") throw new Error("Connection failed");
      return stored(file.name);
    },
    (result) => seen.push(result.file.id),
  );
  const batch = queue.enqueue(
    [new File(["bad"], "bad.txt"), new File(["good"], "good.txt")],
    options,
  );
  await assert.rejects(batch.result, /Connection failed/);
  assert.deepEqual(seen, ["good.txt"]);
  assert.deepEqual(
    queue.getSnapshot().map((job) => job.status),
    ["error", "done"],
  );
});

test("cancelling a queued job never transfers it; retry uses a new signal", async () => {
  let finish!: (result: CloudFileUploadResult) => void;
  const transferred: string[] = [];
  const queue = createUploadQueue(
    ({ file }) => {
      transferred.push(file.name);
      if (transferred.length === 1)
        return new Promise((resolve) => {
          finish = resolve;
        });
      return Promise.resolve(stored(file.name));
    },
    () => undefined,
  );
  const batch = queue.enqueue([new File(["a"], "a.txt"), new File(["b"], "b.txt")], options);
  const failure = assert.rejects(batch.result, /cancelled/i);
  await tick();
  queue.cancel(batch.ids[1]);
  finish(stored("a"));
  await failure;
  assert.deepEqual(transferred, ["a.txt"]);
  await queue.retry(batch.ids[1]);
  assert.deepEqual(transferred, ["a.txt", "b.txt"]);
  assert.equal(queue.getSnapshot()[1].status, "done");
});

test("progress stays monotonic and same-name jobs are independent", async () => {
  const queue = createUploadQueue(
    async ({ onProgress, file }) => {
      onProgress(0.8);
      onProgress(0.2);
      onProgress(Number.NaN);
      assert.equal(queue.getSnapshot().find((job) => job.size === file.size)?.progress, 0.8);
      return stored(String(file.size));
    },
    () => undefined,
  );
  const batch = queue.enqueue(
    [new File(["a"], "same.txt"), new File(["bbb"], "same.txt")],
    options,
  );
  assert.notEqual(batch.ids[0], batch.ids[1]);
  assert.deepEqual(
    (await batch.result).map((file) => file.id),
    ["1", "3"],
  );
});

test("session reset aborts active uploads and releases all file rows", async () => {
  let signal!: AbortSignal;
  const queue = createUploadQueue(
    (input) => {
      signal = input.signal;
      return new Promise((_, reject) =>
        input.signal.addEventListener("abort", () => reject(new Error("cancelled")), {
          once: true,
        }),
      );
    },
    () => undefined,
  );
  const batch = queue.enqueue([new File(["a"], "a.txt")], options);
  const failure = assert.rejects(batch.result, /cancelled/i);
  await tick();
  queue.reset();
  await failure;
  assert.equal(signal.aborted, true);
  assert.deepEqual(queue.getSnapshot(), []);
});

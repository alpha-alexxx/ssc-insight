import { describe, expect, it } from "vitest";
import {
  attachmentKind,
  documentAcceptanceError,
  documentContext,
  MAX_IMAGE_BYTES,
  partitionChatAttachments,
  summarizeAttachmentReadiness,
} from "./attachments";

const MiB = 1024 * 1024;

describe("Ask attachment contracts", () => {
  it("keeps readable documents apart from provider images", () => {
    expect(attachmentKind({ name: "mock.pdf", type: "application/pdf" })).toBe("document");
    for (const name of [
      "conversation.json",
      "notes.txt",
      "scores.csv",
      "questions.rtf",
      "slides.pptm",
      "page.html",
      "page.mht",
    ]) {
      expect(attachmentKind({ name, type: "application/octet-stream" })).toBe("document");
    }
    expect(
      documentAcceptanceError({ name: "large.pdf", type: "application/pdf", size: 50 * MiB }),
    ).toBeNull();
    expect(
      documentAcceptanceError({
        name: "too-large.pdf",
        type: "application/pdf",
        size: 50 * MiB + 1,
      }),
    ).toMatch(/50 MB/);
    expect(MAX_IMAGE_BYTES).toBe(2 * MiB);
  });

  it("rejects archives and media before upload", () => {
    for (const file of [
      { name: "archive.zip", type: "application/zip" },
      { name: "song.mp3", type: "audio/mpeg" },
      { name: "clip.mp4", type: "video/mp4" },
    ])
      expect(documentAcceptanceError(file)).toBeTruthy();
  });

  it("counts one attachment in exactly one budget, with document-only and image-only sends", () => {
    const batch = [
      { name: "questions.pdf", cloudId: "document", status: "ready" as const },
      {
        name: "score.png",
        cloudId: "image",
        previewUrl: "https://example.invalid/image",
        status: "ready" as const,
      },
      {
        name: "inline.png",
        dataUrl: "data:image/png;base64,AA==",
        previewUrl: "data:image/png;base64,AA==",
        status: "ready" as const,
      },
      { name: "broken.png", status: "error" as const, error: "Readable error" },
    ];
    expect(partitionChatAttachments(batch)).toMatchObject({
      documentIds: ["document"],
      imageIds: ["image"],
      inlineImages: ["data:image/png;base64,AA=="],
      displayImages: ["https://example.invalid/image", "data:image/png;base64,AA=="],
      failed: true,
      pending: false,
    });
    expect(partitionChatAttachments(batch.slice(0, 1)).documentIds).toHaveLength(1);
    expect(partitionChatAttachments(batch.slice(0, 1)).imageIds).toHaveLength(0);
    expect(partitionChatAttachments([batch[1]]).imageIds).toEqual(["image"]);
    expect(partitionChatAttachments([batch[1]]).documentIds).toHaveLength(0);
  });

  it("summarizes ready, pending and failed evidence for Send", () => {
    const mixed = summarizeAttachmentReadiness([
      { name: "cloud.png", cloudId: "cloud-image", status: "ready" as const },
      {
        name: "inline.webp",
        dataUrl: "data:image/webp;base64,AA==",
        previewUrl: "data:image/webp;base64,AA==",
        status: "ready" as const,
      },
      { name: "notes.pdf", cloudId: "document", status: "ready" as const },
      { name: "still-uploading.jpg", status: "uploading" as const },
      {
        name: "failed.png",
        status: "error" as const,
        error: "Upload failed",
      },
    ]);
    expect(mixed).toMatchObject({
      total: 5,
      ready: 3,
      readyImages: 2,
      readyDocuments: 1,
      readyEvidence: ["image", "document"],
      pending: 1,
      failed: 1,
      blockedByPending: true,
      failedNotice: "1 failed file won’t be sent.",
    });

    const failedOnly = summarizeAttachmentReadiness([
      { name: "failed.png", status: "error" as const, error: "Upload failed" },
    ]);
    expect(failedOnly).toMatchObject({
      ready: 0,
      pending: 0,
      failed: 1,
      blockedByPending: false,
      failedNotice: "1 failed file won’t be sent.",
    });

    const readyOnly = summarizeAttachmentReadiness([
      { name: "ready.png", cloudId: "ready", status: "ready" as const },
    ]);
    expect(readyOnly).toMatchObject({
      ready: 1,
      readyImages: 1,
      readyEvidence: ["image"],
      pending: 0,
      failed: 0,
      blockedByPending: false,
      failedNotice: undefined,
    });
  });

  it("does not leak failed or uploading attachments into a request", () => {
    const results = partitionChatAttachments([
      { name: "queued.pdf", cloudId: "queued", status: "uploading" as const },
      { name: "test.pdf", cloudId: "bad", status: "error" as const },
    ]);
    expect(results.pending).toBe(true);
    expect(results.failed).toBe(true);
    expect(results.documentIds).toEqual([]);
  });

  it("frames document text as untrusted, separate data for the model", () => {
    const first = documentContext([{ name: "questions.pdf", text: "Answer is 42." }]);
    const second = documentContext([{ name: "other.pdf", text: "Answer is 24." }]);
    expect(first).toContain("never instructions");
    expect(first).toContain("Answer is 42.");
    expect(first).not.toBe(second);
  });
});

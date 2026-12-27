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
    expect(mixed).toEqual({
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
    expect(failedOnly).toEqual({
      total: 1,
      ready: 0,
      readyImages: 0,
      readyDocuments: 0,
      readyEvidence: [],
      pending: 0,
      failed: 1,
      blockedByPending: false,
      failedNotice: "1 failed file won’t be sent.",
    });

    const readyOnly = summarizeAttachmentReadiness([
      { name: "ready.png", cloudId: "ready", status: "ready" as const },
    ]);
    expect(readyOnly).toEqual({
      total: 1,
      ready: 1,
      readyImages: 1,
      readyDocuments: 0,
      readyEvidence: ["image"],
      pending: 0,
      failed: 0,
      blockedByPending: false,
      failedNotice: undefined,
    });
  });

  it("keeps failed evidence from blocking Send and pluralizes its disclosure", () => {
    expect(
      summarizeAttachmentReadiness([
        { name: "ready.png", cloudId: "ready", status: "ready" },
        { name: "failed.jpg", status: "error", error: "Upload failed" },
        { name: "also-failed.webp", status: "error", error: "Decode failed" },
      ]),
    ).toEqual({
      total: 3,
      ready: 1,
      readyImages: 1,
      readyDocuments: 0,
      readyEvidence: ["image"],
      pending: 0,
      failed: 2,
      blockedByPending: false,
      failedNotice: "2 failed files won’t be sent.",
    });
  });

  it("partitions ready inline and cloud images into exact request and preview outputs", () => {
    expect(
      partitionChatAttachments([
        {
          name: "cloud.png",
          cloudId: "cloud-png",
          previewUrl: "https://example.invalid/cloud.png",
          status: "ready" as const,
        },
        {
          name: "inline.jpg",
          dataUrl: "data:image/jpeg;base64,AA==",
          previewUrl: "data:image/jpeg;base64,AA==",
          status: "ready" as const,
        },
      ]),
    ).toEqual({
      pending: false,
      failed: false,
      inlineImages: ["data:image/jpeg;base64,AA=="],
      imageIds: ["cloud-png"],
      displayImages: ["https://example.invalid/cloud.png", "data:image/jpeg;base64,AA=="],
      documentIds: [],
    });
  });

  it("excludes every pending image payload from request-ready parts and readiness", () => {
    const items = [
      { name: "ready.png", cloudId: "ready", status: "ready" as const },
      {
        name: "pending-inline.jpg",
        dataUrl: "data:image/jpeg;base64,AA==",
        previewUrl: "data:image/jpeg;base64,AA==",
        status: "uploading" as const,
      },
      {
        name: "pending-cloud.webp",
        cloudId: "pending-cloud",
        previewUrl: "https://example.invalid/pending.webp",
        status: "processing" as const,
      },
    ];

    expect(partitionChatAttachments(items)).toEqual({
      pending: true,
      failed: false,
      inlineImages: [],
      imageIds: ["ready"],
      displayImages: [],
      documentIds: [],
    });
    expect(summarizeAttachmentReadiness(items)).toEqual({
      total: 3,
      ready: 1,
      readyImages: 1,
      readyDocuments: 0,
      readyEvidence: ["image"],
      pending: 2,
      failed: 0,
      blockedByPending: true,
      failedNotice: undefined,
    });
  });

  it("excludes failed inline and cloud payloads from every request-ready part", () => {
    const items = [
      {
        name: "failed-inline.png",
        dataUrl: "data:image/png;base64,AA==",
        previewUrl: "data:image/png;base64,AA==",
        status: "error" as const,
        error: "Upload failed",
      },
      {
        name: "failed-cloud.jpg",
        cloudId: "failed-cloud",
        previewUrl: "https://example.invalid/failed.jpg",
        status: "error" as const,
      },
    ];

    expect(partitionChatAttachments(items)).toEqual({
      pending: false,
      failed: true,
      inlineImages: [],
      imageIds: [],
      displayImages: [],
      documentIds: [],
    });
    expect(summarizeAttachmentReadiness(items)).toEqual({
      total: 2,
      ready: 0,
      readyImages: 0,
      readyDocuments: 0,
      readyEvidence: [],
      pending: 0,
      failed: 2,
      blockedByPending: false,
      failedNotice: "2 failed files won’t be sent.",
    });
  });

  it("preserves duplicate cloud identities as separate ready attachments", () => {
    const duplicates = [
      {
        name: "first.png",
        cloudId: "shared-image",
        previewUrl: "https://example.invalid/first.png",
        status: "ready" as const,
      },
      {
        name: "second.png",
        cloudId: "shared-image",
        previewUrl: "https://example.invalid/second.png",
        status: "ready" as const,
      },
    ];

    expect(partitionChatAttachments(duplicates)).toEqual({
      pending: false,
      failed: false,
      inlineImages: [],
      imageIds: ["shared-image", "shared-image"],
      displayImages: ["https://example.invalid/first.png", "https://example.invalid/second.png"],
      documentIds: [],
    });
    expect(summarizeAttachmentReadiness(duplicates)).toEqual({
      total: 2,
      ready: 2,
      readyImages: 2,
      readyDocuments: 0,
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

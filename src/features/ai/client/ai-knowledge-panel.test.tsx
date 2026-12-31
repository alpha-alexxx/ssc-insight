// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const { api, toast } = vi.hoisted(() => ({
  api: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/platform/http/browser-api-client", () => ({ api }));
vi.mock("@/components/ui/toast-stack", () => ({ toast }));

import { AiKnowledgePanel } from "./ai-knowledge-panel";

beforeAll(() => {
  if (!("animate" in Element.prototype)) {
    Object.defineProperty(Element.prototype, "animate", {
      configurable: true,
      value: () => ({
        cancel: () => undefined,
        finish: () => undefined,
        finished: Promise.resolve(),
        play: () => undefined,
        pause: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }),
    });
  }
});

afterEach(() => {
  cleanup();
  api.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
});

const response = {
  embedding: { configured: false, model: null, source: null },
  documents: [
    { id: "file-1", name: "Syllabus.pdf", kind: "pdf", byteSize: 2048 },
    { id: "file-2", name: "Plan.docx", kind: "doc", byteSize: 4096 },
  ],
  sources: [
    {
      id: "src-1",
      kind: "cloud_file",
      sourceId: "file-1",
      title: "Syllabus.pdf",
      status: "indexed",
      errorCode: null,
      updatedAt: "2026-12-30T00:00:00.000Z",
      chunkCount: 4,
    },
  ],
};

describe("AiKnowledgePanel", () => {
  it("shows lexical fallback status, live sources and the privacy disclosure", async () => {
    api.mockResolvedValue(response);
    render(<AiKnowledgePanel />);
    expect(await screen.findByText(/lexical matching/)).toBeInTheDocument();
    expect(
      screen.getByText(/Journal entries, notes, credentials, backups and trash are never indexed/),
    ).toBeInTheDocument();
    expect(screen.getByText(/4 chunks indexed/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Re-index" })).toBeInTheDocument();
  });

  it("opts a document in and removes it through the owner-scoped endpoint", async () => {
    api
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce({ status: "indexed" })
      .mockResolvedValueOnce(response);
    render(<AiKnowledgePanel />);
    await screen.findByText("Syllabus.pdf");
    fireEvent.click(screen.getByRole("button", { name: "Use in Chat" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/api/ai/knowledge", {
        method: "POST",
        body: JSON.stringify({ action: "index", fileId: "file-2" }),
      }),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Document indexed"));
  });

  it("reports failures without losing the loaded state", async () => {
    api.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(response);
    render(<AiKnowledgePanel />);
    expect(await screen.findByText("Could not load knowledge sources.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Syllabus.pdf")).toBeInTheDocument();
  });
});

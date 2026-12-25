import { describe, expect, it } from "vitest";
import { chatRequestBody } from "./chat-request";

const messages = [{ role: "user" as const, content: "Summarise this" }];

describe("chat request payload", () => {
  it("allows an owned cloud document without images or a vision payload", () => {
    expect(chatRequestBody({ messages, documentIds: ["doc-1", "doc-2"] })).toEqual({
      messages,
      documentIds: ["doc-1", "doc-2"],
    });
  });

  it("keeps mixed image/document channels disjoint", () => {
    expect(
      chatRequestBody({
        messages,
        documentIds: ["doc-1"],
        imageIds: ["cloud-image"],
        images: ["data:image/png;base64,AA=="],
      }),
    ).toEqual({
      messages,
      documentIds: ["doc-1"],
      imageIds: ["cloud-image"],
      images: ["data:image/png;base64,AA=="],
    });
  });
});

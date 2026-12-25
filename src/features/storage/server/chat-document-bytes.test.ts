import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { readStoredChatDocumentMime } from "./chat-document-bytes";

const pdfMime = "application/pdf";
const docxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const docxKind = {
  name: "study.docx",
  contentType: docxMime,
};

describe("stored Chat document byte verification", () => {
  it("reads required Office parts and checks the full archive CRC", async () => {
    const zip = new JSZip();
    zip.file("[Content_Types].xml", "<Types />");
    zip.file("word/document.xml", "<w:document>reduced motion</w:document>");
    const bytes = await zip.generateAsync({ type: "uint8array" });
    await expect(
      readStoredChatDocumentMime({ ...docxKind, byteSize: bytes.length }, bytes),
    ).resolves.toBe(docxMime);

    const damaged = bytes.slice();
    const content = new TextEncoder().encode("reduced motion");
    const offset = damaged.findIndex((_, index) =>
      content.every((byte, cursor) => damaged[index + cursor] === byte),
    );
    damaged[offset] = 88;
    await expect(
      readStoredChatDocumentMime({ ...docxKind, byteSize: damaged.length }, damaged),
    ).resolves.toBeNull();
  });

  it("requires the relevant Office document, sheet and slide parts", async () => {
    for (const [name, contentType] of [
      ["empty.docx", docxMime],
      ["empty.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
      ["empty.pptm", "application/vnd.ms-powerpoint.presentation.macroenabled.12"],
    ]) {
      const archive = new JSZip();
      archive.file("[Content_Types].xml", "<Types />");
      const bytes = await archive.generateAsync({ type: "uint8array" });
      await expect(
        readStoredChatDocumentMime({ name, contentType, byteSize: bytes.length }, bytes),
      ).resolves.toBeNull();
    }
  });

  it("rejects a truncated PDF before invoking a heavyweight parser", async () => {
    const bytes = new TextEncoder().encode("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\n");
    await expect(
      readStoredChatDocumentMime(
        { name: "corrupt.pdf", contentType: pdfMime, byteSize: bytes.length },
        bytes,
      ),
    ).resolves.toBeNull();
  });

  it("does not trust the row byte count or let a PDF masquerade as plain text", async () => {
    const bytes = new TextEncoder().encode("%PDF-1.4\n%%EOF");
    await expect(
      readStoredChatDocumentMime(
        { name: "notes.txt", contentType: "text/plain", byteSize: bytes.length },
        bytes,
      ),
    ).resolves.toBeNull();
    await expect(
      readStoredChatDocumentMime(
        { name: "corrupt.pdf", contentType: pdfMime, byteSize: bytes.length + 1 },
        bytes,
      ),
    ).resolves.toBeNull();
  });
});

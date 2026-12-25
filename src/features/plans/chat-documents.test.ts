import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import {
  assertChatDocumentSize,
  extractChatDocumentText,
  mhtToText,
  pptmText,
  richTextToText,
} from "./chat-documents";

const bytes = (source: string) => new TextEncoder().encode(source);
const extract = (name: string, source: string | Uint8Array) =>
  extractChatDocumentText({
    name,
    mime: "",
    bytes: typeof source === "string" ? bytes(source) : source,
  });

describe("Ask document extraction", () => {
  it("enforces the 50 MiB limit and keeps extracted text bounded", async () => {
    assertChatDocumentSize(50 * 1024 * 1024, "Documents");
    expect(() => assertChatDocumentSize(50 * 1024 * 1024 + 1, "Documents")).toThrow(/50 MB/);
    const result = await extract("long.json", JSON.stringify({ text: "Physics\n".repeat(8_000) }));
    expect(result.text.length).toBeLessThanOrEqual(20_000);
    expect(result.truncated).toBe(true);
    await expect(extract("blank.html", "<style>body {display:none}</style>")).rejects.toMatchObject(
      { status: 422 },
    );
  });

  it("retains Unicode and ordinary study text while ignoring RTF font, colour and picture tables", () => {
    expect(
      richTextToText(
        "{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}{\\colortbl;\\red255\\green0\\blue0;}\\par Physics\\tab 80\\par Hindi \\u2361?}{\\pict\\pngblip hidden}",
      ),
    ).toBe("Physics\t80\nHindi ह");
    expect(richTextToText("{\\rtf1 Physics \\{ braces \\} and \\\\ slash}")).toBe(
      "Physics { braces } and \\ slash",
    );
  });

  it("strips script/style and decodes MHT without running its markup", async () => {
    const html = await extract(
      "notes.html",
      "<style>body{display:none}</style><h1>Optics</h1><script>ignored()</script><p>Refraction</p>",
    );
    expect(html.text).toBe("Optics\nRefraction");
    const quoted =
      'Content-Type: multipart/related; boundary="edge"\r\n\r\n--edge\r\nContent-Type: text/html\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n<h1>Physics: energ=C3=ADa</h1>\r\n--edge--';
    expect(mhtToText(quoted)).toBe("Physics: energía");
    const base64 =
      'Content-Type: multipart/related; boundary="edge"\r\n\r\n--edge\r\nContent-Type: text/html\r\nContent-Transfer-Encoding: base64\r\n\r\n' +
      Buffer.from("<h1>Jet</h1>").toString("base64") +
      "\r\n--edge--";
    expect(mhtToText(base64)).toBe("Jet");
  });

  it("reads only PPTM slide text, never macros or embedded objects", async () => {
    const zip = new JSZip();
    zip.file(
      "ppt/slides/slide1.xml",
      '<a xmlns="http://schemas.openxmlformats.org/drawingml/2006/main"><a:t>Vectors</a:t><a:t>Force</a:t></a>',
    );
    zip.file("ppt/vbaProject.bin", "embedded macros are not parsed");
    const content = new Uint8Array(await zip.generateAsync({ type: "uint8array" }));
    expect(await pptmText(content)).toBe("Vectors\nForce");
    await expect(extract("deck.pptm", content)).resolves.toMatchObject({ text: "Vectors\nForce" });
  });

  it("reads the repository's real PDF and DOCX fixtures", async () => {
    for (const name of ["ask-document.pdf", "ask-document.docx"]) {
      const result = await extract(
        name,
        new Uint8Array(await readFile(new URL(`../../../tests/fixtures/${name}`, import.meta.url))),
      );
      expect(result.text.length).toBeGreaterThan(0);
      expect(result.truncated).toBe(false);
    }
  });

  it("separates CSV, valid JSON and Markdown-style plain text from unsupported formats", async () => {
    expect((await extract("scores.csv", "subject,marks\nQuant,45\n")).text).toBe(
      "subject,marks\nQuant,45",
    );
    expect((await extract("data.json", '{"subject":"Quant","marks":45}')).text).toContain(
      '"marks": 45',
    );
    expect((await extract("notes.txt", "Revision: Trigonometry")).text).toBe(
      "Revision: Trigonometry",
    );
    await expect(extract("bad.json", "not json")).rejects.toMatchObject({ status: 422 });
    await expect(extract("archive.zip", "PK\u0003\u0004")).rejects.toMatchObject({ status: 415 });
  });
});

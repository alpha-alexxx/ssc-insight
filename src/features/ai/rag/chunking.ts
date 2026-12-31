export type KnowledgeChunkDraft = {
  ordinal: number;
  content: string;
  tokenCount: number;
};

const DEFAULT_MAX_CHARS = 3_200;
const DEFAULT_OVERLAP = 400;

/** Split extracted text into bounded chunks, preferring heading/paragraph
 * boundaries and preserving a small overlap so answers keep context across
 * boundaries. Deterministic for a given input. */
export function chunkText(
  text: string,
  options: { maxChars?: number; overlap?: number } = {},
): KnowledgeChunkDraft[] {
  const maxChars = Math.max(200, options.maxChars ?? DEFAULT_MAX_CHARS);
  const overlap = Math.max(0, Math.min(options.overlap ?? DEFAULT_OVERLAP, maxChars - 100));
  const normalized = text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim();
  if (!normalized) return [];

  const paragraphs = normalized.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = "";
  const push = () => {
    const trimmed = current.trim();
    if (!trimmed) return;
    chunks.push(trimmed);
    current = overlap > 0 ? trimmed.slice(-overlap).trimStart() : "";
  };
  for (const paragraph of paragraphs) {
    const piece = paragraph.trim();
    if (!piece) continue;
    if (piece.length > maxChars) {
      if (current.trim()) push();
      let start = 0;
      while (start < piece.length) {
        const end = Math.min(piece.length, start + maxChars);
        const content = piece.slice(start, end).trim();
        if (content) chunks.push(content);
        if (end >= piece.length) {
          current = overlap > 0 ? content.slice(-overlap).trimStart() : "";
          break;
        }
        start = Math.max(start + 1, end - overlap);
      }
      continue;
    }
    if (current && current.length + 2 + piece.length > maxChars) push();
    current = current ? `${current}\n\n${piece}` : piece;
  }
  if (current.trim()) push();

  return chunks.map((content, ordinal) => ({
    ordinal,
    content,
    tokenCount: Math.ceil(content.length / 4),
  }));
}

export function checksumText(text: string): string {
  // FNV-1a 64-bit style two-lane hash keeps this module pure/client-safe.
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = Math.imul(b ^ (code + index), 0x85ebca6b) >>> 0;
  }
  return `${a.toString(16).padStart(8, "0")}${b.toString(16).padStart(8, "0")}`;
}

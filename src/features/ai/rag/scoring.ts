/** Pure lexical scoring helpers shared by retrieval and its tests. */
const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "have",
  "what",
  "which",
  "your",
  "about",
  "into",
  "when",
  "where",
  "will",
  "would",
  "should",
  "could",
  "there",
  "their",
  "them",
  "then",
  "than",
  "have",
  "been",
  "were",
  "was",
  "are",
  "is",
  "of",
  "to",
  "in",
  "on",
  "a",
  "an",
  "or",
  "it",
  "be",
  "as",
  "by",
  "at",
  "my",
  "me",
  "i",
  "you",
  "we",
  "they",
  "do",
  "does",
  "did",
]);

export function queryTokens(query: string): string[] {
  return [
    ...new Set(
      query
        .toLowerCase()
        .split(/[^a-z0-9\u0900-\u097f]+/)
        .filter((token) => token.length >= 3 && !STOP_WORDS.has(token)),
    ),
  ].slice(0, 16);
}

export function lexicalScore(content: string, tokens: string[]): number {
  if (!tokens.length) return 0;
  const lower = content.toLowerCase();
  let score = 0;
  for (const token of tokens) {
    const occurrences = lower.split(token).length - 1;
    if (occurrences > 0) score += 1 + Math.min(1, occurrences / 5);
  }
  return score / tokens.length;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let index = 0; index < a.length; index += 1) {
    const x = a[index] ?? 0;
    const y = b[index] ?? 0;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function citationLabels(content: string): string[] {
  const labels: string[] = [];
  for (const match of content.matchAll(/\[([^\[\]\n]{1,200})\]/g)) {
    const label = match[1]?.trim();
    if (label) labels.push(label.toLowerCase());
  }
  return [...new Set(labels)];
}

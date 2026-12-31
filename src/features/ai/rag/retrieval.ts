import "server-only";
import { getPlanDays } from "@/features/study-plan/plan";
import { loadIndexedChunks } from "./repository";
import { embedTexts } from "./embeddings";
import { audit } from "@/platform/audit";
import { cosineSimilarity, lexicalScore, queryTokens } from "./scoring";

export { queryTokens } from "./scoring";

import type { KnowledgeRetrieval, RetrievedChunk } from "./retrieval-pure";
export { citedKnowledge } from "./retrieval-pure";

function snippetFor(content: string, tokens: string[]): string {
  const lower = content.toLowerCase();
  let at = -1;
  for (const token of tokens) {
    const index = lower.indexOf(token);
    if (index >= 0 && (at < 0 || index < at)) at = index;
  }
  const start = at > 180 ? at - 160 : 0;
  const end = Math.min(content.length, start + 560);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < content.length ? "…" : "";
  return `${prefix}${content.slice(start, end).trim()}${suffix}`;
}

function asVector(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  if (!value.length || !value.every((part) => typeof part === "number" && Number.isFinite(part)))
    return null;
  return value as number[];
}

function planMatches(query: string, tokens: string[], limit: number): RetrievedChunk[] {
  if (!tokens.length) return [];
  const matches: RetrievedChunk[] = [];
  for (const day of getPlanDays()) {
    day.tasks.forEach((task, index) => {
      const text = `Day ${day.day} ${day.date} ${day.weekday} ${task.name} ${task.type} ${task.questions} questions ${task.marks} marks`;
      const score = lexicalScore(text, tokens);
      if (score <= 0) return;
      matches.push({
        id: `study_plan:d${day.day}:${index}`,
        sourceId: `study_plan:${day.day}`,
        title: `Study plan · Day ${day.day}: ${task.name.slice(0, 120)}`,
        snippet: text.slice(0, 420),
        kind: "study_plan",
        score,
      });
    });
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Retrieve bounded, owner-scoped knowledge chunks for the latest question.
 * Embedding failure or absence silently falls back to lexical retrieval. */
export async function retrieveKnowledge(
  userId: string,
  query: string,
  options: { limit?: number } = {},
): Promise<KnowledgeRetrieval> {
  const limit = Math.min(Math.max(1, options.limit ?? 4), 8);
  const text = query.trim();
  if (!text) return { chunks: [], mode: "lexical" };
  const tokens = queryTokens(text);
  let queryEmbedding: number[] | null = null;
  try {
    const embedded = await embedTexts(userId, [text]);
    queryEmbedding = embedded?.[0] ?? null;
  } catch {
    queryEmbedding = null;
  }

  const rows = await loadIndexedChunks(userId).catch(() => []);
  const scored = rows.map((row) => {
    const lexical = lexicalScore(row.content, tokens);
    const vector = queryEmbedding ? asVector(row.embedding) : null;
    const semantic =
      vector && queryEmbedding ? Math.max(0, cosineSimilarity(queryEmbedding, vector)) : 0;
    const score = queryEmbedding && vector ? lexical * 0.45 + semantic * 0.55 : lexical;
    return { row, score };
  });
  const chunks: RetrievedChunk[] = scored
    .filter(({ score }) => score > 0.02)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ row, score }) => ({
      id: row.id,
      sourceId: row.sourceId,
      title: row.source.title,
      snippet: snippetFor(row.content, tokens),
      kind: "cloud_file" as const,
      score,
    }));
  const planChunks = planMatches(text, tokens, Math.max(0, limit - chunks.length));
  const all = [...chunks, ...planChunks].sort((a, b) => b.score - a.score).slice(0, limit);
  const mode = queryEmbedding ? "hybrid" : "lexical";
  audit("ai.rag.retrieve", userId, { meta: { results: all.length, mode } });
  return { chunks: all, mode };
}

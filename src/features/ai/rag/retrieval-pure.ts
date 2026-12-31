import { citationLabels } from "./scoring";

export type RetrievedChunk = {
  id: string;
  sourceId: string;
  title: string;
  snippet: string;
  kind: "cloud_file" | "study_plan";
  score: number;
};

export type KnowledgeRetrieval = {
  chunks: RetrievedChunk[];
  mode: "hybrid" | "lexical";
};

/** Validate model citations against the retrieved chunk titles only. */
export function citedKnowledge(
  content: string,
  chunks: readonly {
    id: string;
    title: string;
    sourceId: string;
    snippet: string;
    kind: "cloud_file" | "study_plan";
    score: number;
  }[],
): RetrievedChunk[] {
  if (!chunks.length) return [];
  const labels = new Set(citationLabels(content));
  if (!labels.size) return [];
  const seen = new Set<string>();
  const cited: RetrievedChunk[] = [];
  for (const chunk of chunks) {
    const title = chunk.title.trim();
    if (!labels.has(title.toLowerCase())) continue;
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cited.push({ ...chunk, title });
  }
  return cited.slice(0, 6);
}

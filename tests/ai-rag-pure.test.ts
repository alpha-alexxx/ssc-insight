import assert from "node:assert/strict";
import { test } from "node:test";
import { checksumText, chunkText } from "../src/features/ai/rag/chunking";
import {
  citationLabels,
  cosineSimilarity,
  lexicalScore,
  queryTokens,
} from "../src/features/ai/rag/scoring";
import { citedKnowledge } from "../src/features/ai/rag/retrieval-pure";

test("chunking splits long text into bounded deterministic chunks with overlap", () => {
  const text = `${"Alpha paragraph about quant.\n\n".repeat(40)}${"Beta ".repeat(900)}`;
  const first = chunkText(text, { maxChars: 500, overlap: 80 });
  const second = chunkText(text, { maxChars: 500, overlap: 80 });
  assert.deepEqual(first, second);
  assert.ok(first.length > 2);
  for (const chunk of first) {
    assert.ok(chunk.content.length > 0 && chunk.content.length <= 500);
    assert.ok(chunk.tokenCount > 0);
  }
  assert.deepEqual(
    first.map((chunk) => chunk.ordinal),
    first.map((_, index) => index),
  );
  assert.deepEqual(chunkText("   \n\n  "), []);
  assert.equal(checksumText("same"), checksumText("same"));
  assert.notEqual(checksumText("a"), checksumText("b"));
});

test("tokenization, lexical relevance and cosine similarity are deterministic", () => {
  assert.deepEqual(queryTokens("What is the Quant strategy for Algebra?"), [
    "quant",
    "strategy",
    "algebra",
  ]);
  assert.ok(lexicalScore("quant algebra practice", ["quant", "algebra"]) > 0);
  assert.equal(lexicalScore("english comprehension", ["quant"]), 0);
  assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([1], [1, 0]), 0);
  assert.deepEqual(citationLabels("Use [Quant Notes] and [Quant Notes] plus [Plan]."), [
    "quant notes",
    "plan",
  ]);
});

test("citedKnowledge validates bracket citations against retrieved titles only", () => {
  const chunks = [
    {
      id: "1",
      sourceId: "a",
      title: "Quant Notes",
      snippet: "x",
      kind: "cloud_file" as const,
      score: 0.8,
    },
    {
      id: "2",
      sourceId: "b",
      title: "Daily Plan",
      snippet: "y",
      kind: "study_plan" as const,
      score: 0.4,
    },
  ];
  assert.deepEqual(
    citedKnowledge("See [Quant Notes] and [Invented Source].", chunks).map((chunk) => chunk.id),
    ["1"],
  );
  assert.deepEqual(citedKnowledge("No citations here.", chunks), []);
  assert.deepEqual(
    citedKnowledge("[quant notes] [Quant Notes]", chunks).map((c) => c.id),
    ["1"],
  );
});

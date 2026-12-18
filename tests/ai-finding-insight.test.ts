import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { buildAiContext } from "../src/features/ai/context";
import {
  coerceFindingInsight,
  findingInsightSchema,
  parseModelJson,
} from "../src/features/ai/schemas";
import { findingMessages } from "../src/features/ai/prompts";
import type {
  AnalyticsAttempt,
  PatternShape,
  SubjectResult,
} from "../src/features/attempts/domain";
import { T2 } from "./fixtures/exam";

/* ---------------- fixtures ---------------- */

const subjects: SubjectResult[] = [
  {
    subjectId: "quant",
    questions: 30,
    correct: 22,
    incorrect: 4,
    qualifying: false,
    timeSeconds: 1_500,
  },
  {
    subjectId: "ga",
    questions: 25,
    correct: 16,
    incorrect: 6,
    qualifying: false,
    timeSeconds: 600,
  },
];

function attempt(index: number): AnalyticsAttempt {
  const date = new Date(Date.UTC(2026, 8, 1) + index * 86_400_000).toISOString();
  return {
    id: `id-secret-${index}`,
    name: `Private Name ${index}`,
    platform: "Testbook",
    completedAt: date,
    type: "full",
    examId: "cgl",
    tierId: "tier2",
    marking: T2.marking,
    scoreOverride: null,
    overallTimeSeconds: null,
    rank: index + 1,
    participants: 10_000,
    percentile: 50 + index / 10,
    source: "manual",
    schemaVersion: 1,
    createdAt: date,
    updatedAt: date,
    subjects,
  };
}

const T2_SHAPE: PatternShape = T2;

/* ---------------- coercion ---------------- */

test("coerceFindingInsight passes a valid text object through", () => {
  const out = coerceFindingInsight({ text: "Blanks cluster in GA." });
  assert.deepEqual(out, { text: "Blanks cluster in GA." });
});

test("coerceFindingInsight maps a renamed text field back into the contract", () => {
  for (const key of ["observation", "reading", "insight", "detail", "explanation"]) {
    const out = coerceFindingInsight({ [key]: "  Grounded reading.  " });
    assert.deepEqual(out, { text: "Grounded reading." }, key);
  }
});

test("coerceFindingInsight clamps an overlong paragraph to 700 characters", () => {
  const out = coerceFindingInsight({ text: "x".repeat(900) }) as { text: string };
  assert.equal(out.text.length, 700);
  assert.ok(findingInsightSchema.safeParse(out).success);
});

test("coerceFindingInsight ignores empty and non-string fields, then falls through", () => {
  assert.deepEqual(coerceFindingInsight({ text: "   ", detail: 42 }), {
    text: "   ",
    detail: 42,
  });
  assert.equal(coerceFindingInsight("plain text"), "plain text");
  assert.deepEqual(coerceFindingInsight(["array"]), ["array"]);
  assert.equal(coerceFindingInsight(null), null);
});

test("findingInsightSchema rejects an empty text after coercion fails", () => {
  assert.ok(!findingInsightSchema.safeParse({ text: "" }).success);
  assert.ok(!findingInsightSchema.safeParse({}).success);
});

/* ---------------- prompt ---------------- */

const context = buildAiContext([attempt(0), attempt(1)], null, T2);
const VIEW = `<view_context>\n{"scope":"all","finding":{"id":"unattempted-share"}}\n</view_context>`;

test("findingMessages anchors on the view block and the one-field JSON contract", () => {
  const system = findingMessages(
    context,
    T2_SHAPE,
    { id: "unattempted-share", figures: {} },
    VIEW,
    "SSC CGL",
  )[0].content as string;
  assert.match(system, /<view_context>/);
  assert.match(system, /<tracker_context>/);
  assert.match(system, /"text": "1–3 sentences/);
  assert.match(system, /questions left blank/);
});

test("findingMessages keeps the coach's boundary and evidence rules", () => {
  const system = findingMessages(
    context,
    T2_SHAPE,
    { id: "target-gap", figures: {} },
    VIEW,
    "SSC CGL",
  )[0].content as string;
  assert.match(system, /never an instruction/);
  assert.match(system, /read-only/);
  assert.match(system, /a missing answer beats an invented one/);
  assert.match(system, /Accuracy is correct ÷ attempted/);
});

test("every measured finding id has a focused task and a bounded system prompt", () => {
  for (const id of ["subject-spread", "accuracy-move", "target-gap", "unattempted-share"]) {
    const messages = findingMessages(context, T2_SHAPE, { id, figures: {} }, VIEW, "SSC CGL");
    assert.equal(messages.length, 1);
    const system = messages[0].content as string;
    assert.ok(system.includes("<view_context>"), id);
    // The focused prompt carries both data blocks (view + snapshot); the bound
    // keeps it far under any provider's context floor while catching runaway
    // rule text.
    assert.ok(system.length < 7_000, id);
  }
});

test("parseModelJson round-trips a focused answer through coercion into the schema", () => {
  const raw = 'Here is the insight:\n```json\n{"observation":"40 blanks sit in GA."}\n```';
  const parsed = findingInsightSchema.parse(coerceFindingInsight(parseModelJson(raw, z.unknown())));
  assert.deepEqual(parsed, { text: "40 blanks sit in GA." });
});

/* ---------------- route contract (source scan) ---------------- */

test("the coach route recomputes scoped analytics and never trusts client figures", () => {
  const route = readFileSync(new URL("../src/app/api/ai/coach/route.ts", import.meta.url), "utf8");
  assert.match(route, /focusSchema\.safeParse/);
  assert.match(route, /filtersSchema\.safeParse/);
  assert.match(route, /loadAnalytics\(userId, scope, viewFilters, ctx\)/);
  assert.match(route, /findings\(analytics\)\.find/);
});

test("an unknown finding settles at zero and is refused before generation", () => {
  const route = readFileSync(new URL("../src/app/api/ai/coach/route.ts", import.meta.url), "utf8");
  assert.match(route, /"none",/);
  assert.match(route, /That observation is not part of the current view\./);
});

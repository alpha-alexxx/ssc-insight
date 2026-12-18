import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyMockSetup,
  type MockReviewSetup,
} from "../src/components/shared/ai/mock-review-setup";
import type { ExtractionDraft } from "../src/lib/ai/extraction";

const setup: MockReviewSetup = {
  name: "Saved form name",
  platform: "RBE",
  platformChoice: "RBE",
  date: "2026-12-01",
  type: "subject",
  examId: "cgl",
  tierId: "tier2",
};

function draft(overrides: Partial<ExtractionDraft> = {}): ExtractionDraft {
  return {
    name: "AI mock name",
    platform: "Testbook",
    date: "2026-12-14",
    type: "full",
    subjects: [],
    rank: null,
    participants: null,
    percentile: null,
    modelWarnings: [],
    issues: [],
    confidence: "high",
    ...overrides,
  };
}

test("AI-extracted mock details take precedence over hidden setup defaults", () => {
  const next = applyMockSetup(draft(), setup);
  assert.equal(next.name, "AI mock name");
  assert.equal(next.platform, "Testbook");
  assert.equal(next.date, "2026-12-14");
  assert.equal(next.type, "full");
});

test("saved setup fills only mock details the extraction left empty", () => {
  const next = applyMockSetup(draft({ name: "  ", platform: null, date: "", type: null }), setup);
  assert.equal(next.name, "Saved form name");
  assert.equal(next.platform, "RBE");
  assert.equal(next.date, "2026-12-01");
  assert.equal(next.type, "subject");
});

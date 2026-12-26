import { describe, expect, it } from "vitest";
import {
  composerCommandMatchAt,
  rankComposerCommands,
  type ComposerCommandCandidate,
} from "./composer-commands";

const commands: ComposerCommandCandidate[] = [
  {
    id: "plan-todo",
    label: "Plan Todo",
    description: "Turn your prompt into dated tasks",
    keywords: ["plan", "todo", "task"],
    scopeSummary: "Date range",
    compatibility: { evidence: [], rejection: "Plan Todo doesn’t accept files" },
  },
  {
    id: "chat",
    label: "Chat",
    description: "Ask about your preparation",
    keywords: ["ask", "coach"],
    scopeSummary: "No extra settings",
    compatibility: { evidence: ["image", "document"], boost: 0 },
  },
  {
    id: "add-mock",
    label: "Add Mock",
    description: "Read a scorecard into a draft",
    keywords: ["mock", "scorecard"],
    scopeSummary: "No extra setup",
    compatibility: { evidence: ["image"], boost: 2 },
  },
  {
    id: "locked",
    label: "Locked tool",
    description: "Unavailable in this state",
    scopeSummary: "None",
    disabled: true,
    compatibility: { evidence: ["image"], boost: 9 },
  },
];

describe("composer command matching", () => {
  it("matches slash and @ triggers only at the start or after whitespace", () => {
    expect(composerCommandMatchAt("/", 1)).toEqual({
      trigger: "/",
      query: "",
      start: 0,
      end: 1,
    });
    expect(composerCommandMatchAt("Review /plan", 12)).toEqual({
      trigger: "/",
      query: "plan",
      start: 7,
      end: 12,
    });
    expect(composerCommandMatchAt("@notes", 6)).toEqual({
      trigger: "@",
      query: "notes",
      start: 0,
      end: 6,
    });
    expect(composerCommandMatchAt("email a@b", 9)).toBeNull();
    expect(composerCommandMatchAt("Review /plan next", 17)).toBeNull();
  });
});

describe("composer command ranking", () => {
  it("sorts compatible commands first with deterministic explanations and scope previews", () => {
    const ranked = rankComposerCommands(commands, "", {
      readyEvidence: ["image"],
      readyCount: 1,
      pendingCount: 0,
      failedCount: 0,
    });
    expect(ranked.map((command) => command.id)).toEqual([
      "add-mock",
      "chat",
      "plan-todo",
      "locked",
    ]);
    expect(ranked[0]).toMatchObject({
      bestMatch: true,
      matchReason: "Uses 1 ready image",
      scopeSummary: "No extra setup",
    });
    expect(ranked[1]).toMatchObject({
      bestMatch: false,
      matchReason: "Uses 1 ready image",
      scopeSummary: "No extra settings",
    });
    expect(ranked[2]).toMatchObject({
      bestMatch: false,
      matchReason: "Plan Todo doesn’t accept files",
      scopeSummary: "Date range",
    });
    expect(ranked[3]).toMatchObject({ disabled: true, bestMatch: false });
  });

  it("never boosts pending or failed evidence", () => {
    const ranked = rankComposerCommands(commands, "", {
      readyEvidence: [],
      readyCount: 0,
      pendingCount: 1,
      failedCount: 1,
    });
    expect(ranked.map((command) => command.id)).toEqual([
      "plan-todo",
      "chat",
      "add-mock",
      "locked",
    ]);
    expect(ranked.every((command) => !command.bestMatch)).toBe(true);
    expect(ranked.every((command) => command.matchReason === undefined)).toBe(true);
  });

  it("filters by label, description, and keywords without losing the scope summary", () => {
    const mock = rankComposerCommands(commands, "scorecard", {
      readyEvidence: ["image"],
      readyCount: 2,
      pendingCount: 0,
      failedCount: 0,
    });
    expect(mock).toHaveLength(1);
    expect(mock[0]).toMatchObject({
      id: "add-mock",
      bestMatch: true,
      matchReason: "Uses 2 ready images",
      scopeSummary: "No extra setup",
    });

    const todo = rankComposerCommands(commands, "date", {
      readyEvidence: ["image"],
      readyCount: 1,
      pendingCount: 0,
      failedCount: 0,
    });
    expect(todo[0]?.id).toBe("plan-todo");
    expect(todo[0]?.scopeSummary).toBe("Date range");
  });

  it("uses a document reason when only document evidence is ready", () => {
    const ranked = rankComposerCommands(commands, "", {
      readyEvidence: ["document"],
      readyCount: 1,
      pendingCount: 0,
      failedCount: 0,
    });
    expect(ranked[0]).toMatchObject({
      id: "chat",
      bestMatch: true,
      matchReason: "Uses 1 ready document",
    });
  });
});

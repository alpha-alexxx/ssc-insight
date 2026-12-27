import { describe, expect, it, vi } from "vitest";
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

  it("uses the token at the caret even when text follows it", () => {
    expect(composerCommandMatchAt("Review /PLAN next", 12)).toEqual({
      trigger: "/",
      query: "plan",
      start: 7,
      end: 12,
    });
    expect(composerCommandMatchAt("Ask\t@cloud now", 10)).toEqual({
      trigger: "@",
      query: "cloud",
      start: 4,
      end: 10,
    });
  });

  it("rejects email-like triggers and carets beyond the active token", () => {
    expect(composerCommandMatchAt("Contact person@example.com", 15)).toBeNull();
    expect(composerCommandMatchAt("Contact person@example.com", 26)).toBeNull();
    expect(composerCommandMatchAt("Review /plan next", 17)).toBeNull();
    expect(composerCommandMatchAt("/plan", 0)).toBeNull();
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

  it("uses declaration order to break compatibility and boost ties", () => {
    const tied: ComposerCommandCandidate[] = [
      {
        id: "first",
        label: "First image reader",
        scopeSummary: "First scope",
        compatibility: { evidence: ["image"], boost: 2 },
      },
      {
        id: "second",
        label: "Second image reader",
        scopeSummary: "Second scope",
        compatibility: { evidence: ["image"], boost: 2 },
      },
      {
        id: "third",
        label: "Third image reader",
        scopeSummary: "Third scope",
        compatibility: { evidence: ["image"], boost: 2 },
      },
    ];
    expect(
      rankComposerCommands(tied, "", {
        readyEvidence: ["image"],
        readyCount: 2,
        pendingCount: 0,
        failedCount: 0,
      }),
    ).toEqual([
      {
        ...tied[0],
        bestMatch: true,
        matchReason: "Uses 2 ready images",
      },
      {
        ...tied[1],
        bestMatch: false,
        matchReason: "Uses 2 ready images",
      },
      {
        ...tied[2],
        bestMatch: false,
        matchReason: "Uses 2 ready images",
      },
    ]);
  });

  it("never selects a disabled compatible command even with the highest boost", () => {
    expect(
      rankComposerCommands([commands[0], commands[3]], "", {
        readyEvidence: ["image"],
        readyCount: 1,
        pendingCount: 0,
        failedCount: 0,
      }),
    ).toEqual([
      {
        ...commands[0],
        bestMatch: false,
        matchReason: "Plan Todo doesn’t accept files",
      },
      {
        ...commands[3],
        bestMatch: false,
        matchReason: "Uses 1 ready image",
      },
    ]);
  });

  it("matches and ranks without selecting, submitting, or mutating inputs", () => {
    const onSelect = vi.fn();
    const onSubmit = vi.fn();
    const candidates = [
      {
        id: "image-reader",
        label: "Image reader",
        scopeSummary: "Image scope",
        compatibility: { evidence: ["image"] as const, boost: 1 },
        onSelect,
        onSubmit,
      },
    ];
    const evidence = {
      readyEvidence: ["image"] as const,
      readyCount: 1,
      pendingCount: 0,
      failedCount: 0,
    };

    expect(composerCommandMatchAt("/image", 6)).toEqual({
      trigger: "/",
      query: "image",
      start: 0,
      end: 6,
    });
    expect(rankComposerCommands(candidates, "image", evidence)).toEqual([
      {
        ...candidates[0],
        bestMatch: true,
        matchReason: "Uses 1 ready image",
      },
    ]);
    expect(candidates).toEqual([
      {
        id: "image-reader",
        label: "Image reader",
        scopeSummary: "Image scope",
        compatibility: { evidence: ["image"] as const, boost: 1 },
        onSelect,
        onSubmit,
      },
    ]);
    expect(evidence).toEqual({
      readyEvidence: ["image"],
      readyCount: 1,
      pendingCount: 0,
      failedCount: 0,
    });
    expect(onSelect).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("repeats ready-image ranking and explanations deterministically", () => {
    const evidence = {
      readyEvidence: ["image"] as const,
      readyCount: 3,
      pendingCount: 0,
      failedCount: 0,
    };
    const first = rankComposerCommands(commands, "mock", evidence);
    const second = rankComposerCommands(commands, "mock", evidence);

    expect(first).toEqual([
      {
        ...commands[2],
        bestMatch: true,
        matchReason: "Uses 3 ready images",
      },
    ]);
    expect(second).toEqual(first);
  });
});

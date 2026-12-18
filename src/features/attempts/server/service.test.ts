import { describe, expect, it, vi } from "vitest";
import { T2 } from "../../../../tests/fixtures/exam";
import type { Attempt, AttemptInput, PatternShape } from "@/features/attempts/domain";
import { createAttemptCommands } from "./service";

const ownerId = "owner-a";
const attemptId = "fd3841ca-196e-4c0a-a4a4-0f6d14e0a313";

function attemptInput(pattern: PatternShape): AttemptInput {
  return {
    name: "Weekend practice",
    platform: "Testbook",
    completedAt: "2026-12-18T05:30:00.000Z",
    type: "full",
    examId: pattern.examId,
    tierId: pattern.tierId,
    marking: pattern.marking,
    subjects: pattern.subjects.map((subject) => ({
      subjectId: subject.subjectId,
      questions: subject.questions,
      correct: subject.questions,
      incorrect: 0,
      qualifying: subject.qualifying,
    })),
    notes: "",
    source: "manual",
  };
}

function storedAttempt(input: AttemptInput): Attempt {
  return {
    ...input,
    id: attemptId,
    createdAt: "2026-12-18T06:00:00.000Z",
    updatedAt: "2026-12-18T06:00:00.000Z",
    schemaVersion: 2,
  };
}

describe("attempt commands", () => {
  it("resolves the owner's pattern and validates before creating an owned attempt", async () => {
    const input = attemptInput(T2);
    const created = storedAttempt(input);
    const store = {
      create: vi.fn(async (owner: string, input: AttemptInput, pattern: PatternShape) => {
        void owner;
        void input;
        void pattern;
        return created;
      }),
      replace: vi.fn(),
      softDelete: vi.fn(),
    };
    const resolvePattern = vi.fn(async () => T2);
    const commands = createAttemptCommands({ store, resolvePattern });

    const result = await commands.create(ownerId, {
      ...input,
      userId: "forged-owner",
    });

    expect(result).toEqual(created);
    expect(resolvePattern).toHaveBeenCalledWith(ownerId, {
      examId: "cgl",
      tierId: "tier2",
    });
    expect(store.create).toHaveBeenCalledWith(ownerId, input, T2);
    expect(store.create.mock.calls[0]?.[1]).not.toHaveProperty("userId");
  });

  it("rejects a marking scheme that differs from the owner's resolved pattern", async () => {
    const input = attemptInput(T2);
    input.marking = { correct: 99, incorrect: 1 };
    const store = {
      create: vi.fn(),
      replace: vi.fn(),
      softDelete: vi.fn(),
    };
    const commands = createAttemptCommands({
      store,
      resolvePattern: async () => T2,
    });

    await expect(commands.create(ownerId, input)).rejects.toThrow(
      "Marking scheme does not match the selected exam tier",
    );
    expect(store.create).not.toHaveBeenCalled();
  });

  it("applies the authenticated owner to replacements and rejects malformed ids first", async () => {
    const input = attemptInput(T2);
    const replaced = storedAttempt(input);
    const store = {
      create: vi.fn(),
      replace: vi.fn(async () => replaced),
      softDelete: vi.fn(),
    };
    const resolvePattern = vi.fn(async () => T2);
    const commands = createAttemptCommands({ store, resolvePattern });

    await expect(commands.replace(ownerId, attemptId, input)).resolves.toEqual(replaced);
    expect(store.replace).toHaveBeenCalledWith(ownerId, attemptId, input, T2);

    await expect(commands.replace(ownerId, "not-an-id", input)).rejects.toThrow();
    expect(resolvePattern).toHaveBeenCalledTimes(1);
  });

  it("passes only the verified owner and parsed id to a soft-delete", async () => {
    const store = {
      create: vi.fn(),
      replace: vi.fn(),
      softDelete: vi.fn(async () => ({ id: attemptId })),
    };
    const commands = createAttemptCommands({
      store,
      resolvePattern: vi.fn(),
    });

    await expect(commands.remove(ownerId, attemptId)).resolves.toEqual({ id: attemptId });
    expect(store.softDelete).toHaveBeenCalledWith(ownerId, attemptId);
  });
});

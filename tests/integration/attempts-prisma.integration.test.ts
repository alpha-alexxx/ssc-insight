import { afterAll, afterEach, describe, expect, it } from "vitest";
import { T2 } from "../fixtures/exam";
import type { AttemptInput } from "@/features/attempts/domain";
import { primaryDb } from "@/platform/db";
import { prismaAttemptStore } from "@/features/attempts/server/prisma-store";
import { configureDisposableTestDatabase } from "../setup/database";

const owners = ["integration-owner-a", "integration-owner-b"];
configureDisposableTestDatabase();

function input(name: string): AttemptInput {
  return {
    name,
    platform: "Testbook",
    completedAt: "2026-12-18T05:30:00.000Z",
    type: "full",
    examId: T2.examId,
    tierId: T2.tierId,
    marking: T2.marking,
    subjects: T2.subjects.map((subject) => ({
      subjectId: subject.subjectId,
      questions: subject.questions,
      correct: subject.questions,
      incorrect: 0,
      qualifying: subject.qualifying,
      timeSeconds: 60,
    })),
    scoreOverride: null,
    overallTimeSeconds: 3600,
    percentile: 88,
    notes: "Initial notes",
    source: "manual",
  };
}

afterEach(async () => {
  await primaryDb().mockAttempt.deleteMany({ where: { userId: { in: owners } } });
});

afterAll(async () => {
  await primaryDb().$disconnect();
});

describe("Prisma attempt writes", () => {
  it("replaces subjects and ownership atomically, without changing another owner's record", async () => {
    const created = await prismaAttemptStore.create(owners[0], input("Before"), T2);
    const replacement = input("After");
    replacement.subjects = replacement.subjects.map((subject) => ({
      ...subject,
      correct: subject.questions - 1,
      incorrect: 1,
    }));

    await expect(
      prismaAttemptStore.replace(owners[1], created.id, replacement, T2),
    ).rejects.toThrow();

    const unchanged = await primaryDb().mockAttempt.findUniqueOrThrow({
      where: { id: created.id },
      include: { subjects: { orderBy: { position: "asc" } } },
    });
    expect(unchanged.userId).toBe(owners[0]);
    expect(unchanged.name).toBe("Before");
    expect(unchanged.subjects.map((subject) => subject.correct)).toEqual(
      T2.subjects.map((subject) => subject.questions),
    );

    const replaced = await prismaAttemptStore.replace(owners[0], created.id, replacement, T2);
    expect(replaced.name).toBe("After");
    expect(replaced.subjects.map((subject) => subject.incorrect)).toEqual(T2.subjects.map(() => 1));
  });

  it("rolls back child deletion when replacement cannot commit", async () => {
    const created = await prismaAttemptStore.create(owners[0], input("Original"), T2);
    const broken = input("Would corrupt");
    broken.subjects[1] = { ...broken.subjects[0] };

    await expect(prismaAttemptStore.replace(owners[0], created.id, broken, T2)).rejects.toThrow();

    const stored = await primaryDb().mockAttempt.findUniqueOrThrow({
      where: { id: created.id },
      include: { subjects: { orderBy: { position: "asc" } } },
    });
    expect(stored.name).toBe("Original");
    expect(stored.subjects).toHaveLength(T2.subjects.length);
    expect(stored.subjects.map((subject) => subject.questions)).toEqual(
      T2.subjects.map((subject) => subject.questions),
    );
  });

  it("hides trashed and foreign records behind the same 404 and keeps subjects for restore", async () => {
    const created = await prismaAttemptStore.create(owners[0], input("Recoverable"), T2);

    await expect(prismaAttemptStore.softDelete(owners[1], created.id)).rejects.toMatchObject({
      status: 404,
      message: "Mock not found",
    });
    await expect(prismaAttemptStore.softDelete(owners[0], created.id)).resolves.toEqual({
      id: created.id,
    });
    await expect(prismaAttemptStore.softDelete(owners[0], created.id)).rejects.toMatchObject({
      status: 404,
      message: "Mock not found",
    });

    const trashed = await primaryDb().mockAttempt.findUniqueOrThrow({
      where: { id: created.id },
      include: { subjects: true },
    });
    expect(trashed.deletedAt).not.toBeNull();
    expect(trashed.subjects).toHaveLength(T2.subjects.length);
  });
});

import "server-only";
import { randomUUID } from "node:crypto";
import { RequestError } from "@/platform/http/server-http";
import {
  attemptData,
  attemptInclude,
  toAttempt,
} from "@/features/attempts/server/attempt-persistence";
import { primaryDb } from "@/platform/db";
import type { AttemptWriteStore } from "./service";

/**
 * Prisma implementation of the attempt write boundary.
 *
 * Ownership and liveness appear in each write condition. Replacing nested
 * subjects in one update keeps removal and recreation atomic. Soft deletion
 * preserves those children for Trash and restore.
 */
export const prismaAttemptStore: AttemptWriteStore = {
  async create(ownerId, input, pattern) {
    const row = await primaryDb().mockAttempt.create({
      data: { id: randomUUID(), ...attemptData(input, pattern), userId: ownerId },
      include: attemptInclude,
    });
    return toAttempt(row);
  },

  async replace(ownerId, attemptId, input, pattern) {
    const data = attemptData(input, pattern);
    const row = await primaryDb().mockAttempt.update({
      where: { id: attemptId, userId: ownerId, deletedAt: null },
      data: {
        ...data,
        subjects: { deleteMany: {}, create: data.subjects.create },
      },
      include: attemptInclude,
    });
    return toAttempt(row);
  },

  async softDelete(ownerId, attemptId) {
    const result = await primaryDb().mockAttempt.updateMany({
      where: { id: attemptId, userId: ownerId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (result.count === 0) {
      throw new RequestError("Mock not found", 404);
    }
    return { id: attemptId };
  },
};

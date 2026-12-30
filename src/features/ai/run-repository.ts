import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { AiRun } from "@/generated/prisma/client";
import { database } from "@/platform/db";
import {
  AI_RUN_ACTIVE_TIMEOUT_MS,
  AI_RUN_LOCAL_LIMIT,
  AI_RUN_MAX_RESULT_CHARS,
  AI_RUN_RESULT_RETENTION_MS,
  type AiRunFeature,
  type AiRunStatus,
} from "@/features/ai/runs";

const ACTIVE: AiRunStatus[] = ["queued", "running"];

export type CreateAiRunInput = {
  feature: AiRunFeature;
  usageId: string | null;
  conversationKey?: string | null;
  assistantMessageKey?: string | null;
};

function expiryFrom(now = new Date()) {
  return new Date(now.getTime() + AI_RUN_RESULT_RETENTION_MS);
}

function activeDeadlineFrom(now = new Date()) {
  return new Date(now.getTime() - AI_RUN_ACTIVE_TIMEOUT_MS);
}

/** Create the owner-scoped row before the workflow is enqueued. */
export async function createQueuedRun(userId: string, input: CreateAiRunInput): Promise<AiRun> {
  return database().aiRun.create({
    data: {
      userId,
      feature: input.feature,
      status: "queued",
      usageId: input.usageId,
      conversationKey: input.conversationKey?.slice(0, 80) || null,
      assistantMessageKey: input.assistantMessageKey?.slice(0, 80) || null,
    },
  });
}

/** Store the server-only workflow handle after `start()` returns. */
export async function attachWorkflowRun(
  id: string,
  userId: string,
  workflowRunId: string,
): Promise<boolean> {
  const result = await database().aiRun.updateMany({
    where: { id, userId, status: { in: ACTIVE } },
    data: { workflowRunId: workflowRunId.slice(0, 200) },
  });
  return result.count > 0;
}

export async function markRunRunning(id: string, userId: string): Promise<boolean> {
  const result = await database().aiRun.updateMany({
    where: { id, userId, status: { in: ACTIVE } },
    data: { status: "running" },
  });
  return result.count > 0;
}

export async function recordRunStage(id: string, userId: string, stage: string): Promise<boolean> {
  const result = await database().aiRun.updateMany({
    where: { id, userId, status: { in: ACTIVE } },
    data: { stage: stage.slice(0, 32) },
  });
  return result.count > 0;
}

/** Store the bounded final payload and mark the run completed, unless it was cancelled/expired. */
export async function completeRun(id: string, userId: string, result: unknown): Promise<boolean> {
  const serialized = JSON.stringify(result ?? null);
  if (serialized.length > AI_RUN_MAX_RESULT_CHARS) return false;
  const now = new Date();
  const updated = await database().aiRun.updateMany({
    where: { id, userId, status: { in: ACTIVE } },
    data: {
      status: "completed",
      result: result as Prisma.InputJsonValue,
      errorCode: null,
      errorMessage: null,
      completedAt: now,
      expiresAt: expiryFrom(now),
    },
  });
  return updated.count > 0;
}

export async function failRun(
  id: string,
  userId: string,
  errorCode: string,
  errorMessage: string,
): Promise<boolean> {
  const now = new Date();
  const updated = await database().aiRun.updateMany({
    where: { id, userId, status: { in: ACTIVE } },
    data: {
      status: "failed",
      result: Prisma.DbNull,
      errorCode: errorCode.slice(0, 64),
      errorMessage: errorMessage.slice(0, 512),
      completedAt: now,
      expiresAt: expiryFrom(now),
    },
  });
  return updated.count > 0;
}

/**
 * Mark an active run cancelled. Returns the row before the update so the caller
 * can cancel the matching workflow and release its pending usage reservation.
 */
export async function cancelActiveRun(
  id: string,
  userId: string,
): Promise<{ changed: boolean; row: AiRun | null }> {
  const db = database();
  const row = await db.aiRun.findFirst({
    where: { id, userId, status: { in: ACTIVE } },
  });
  if (!row) {
    return { changed: false, row: null };
  }
  const now = new Date();
  const updated = await db.aiRun.updateMany({
    where: { id, userId, status: { in: ACTIVE } },
    data: {
      status: "cancelled",
      result: Prisma.DbNull,
      errorCode: "AI_ABORTED",
      errorMessage: "The AI request was cancelled.",
      completedAt: now,
      expiresAt: expiryFrom(now),
    },
  });
  return { changed: updated.count > 0, row };
}

/** Clear the stored result after the client has durably merged it locally. */
export async function claimRun(id: string, userId: string): Promise<boolean> {
  const result = await database().aiRun.updateMany({
    where: { id, userId },
    data: { claimedAt: new Date(), result: Prisma.DbNull },
  });
  return result.count > 0;
}

export async function getOwnedRun(userId: string, id: string): Promise<AiRun | null> {
  return database().aiRun.findFirst({ where: { id, userId } });
}

export async function listOwnedRuns(
  userId: string,
  options: { limit?: number; activeOnly?: boolean } = {},
): Promise<AiRun[]> {
  const limit = Math.min(Math.max(1, options.limit ?? AI_RUN_LOCAL_LIMIT), 50);
  const now = new Date();
  return database().aiRun.findMany({
    where: {
      userId,
      ...(options.activeOnly
        ? { status: { in: ACTIVE } }
        : {
            OR: [{ status: { in: ACTIVE } }, { expiresAt: { gt: now } }],
          }),
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

export type AiRunCleanupResult = {
  cancelledActive: Array<{
    id: string;
    userId: string;
    workflowRunId: string | null;
    usageId: string | null;
  }>;
  finishedForDataDeletion: Array<{ id: string; workflowRunId: string | null }>;
  deletedRows: number;
};

/**
 * One bounded cleanup pass: expire stale active runs, return terminal rows that
 * still carry workflow data handles, and delete rows past their 24h retention.
 */
export async function cleanupAiRuns(now = new Date(), limit = 100): Promise<AiRunCleanupResult> {
  const db = database();
  const staleActive = await db.aiRun.findMany({
    where: { status: { in: ACTIVE }, createdAt: { lt: activeDeadlineFrom(now) } },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  const cancelledActive: AiRunCleanupResult["cancelledActive"] = [];
  for (const row of staleActive) {
    const updated = await db.aiRun.updateMany({
      where: { id: row.id, userId: row.userId, status: { in: ACTIVE } },
      data: {
        status: "expired",
        result: Prisma.DbNull,
        errorCode: "AI_TIMEOUT",
        errorMessage: "The background AI run expired before it finished.",
        completedAt: now,
        expiresAt: now,
      },
    });
    if (updated.count > 0) {
      cancelledActive.push({
        id: row.id,
        userId: row.userId,
        workflowRunId: row.workflowRunId,
        usageId: row.usageId,
      });
    }
  }

  const finishedForDataDeletion = await db.aiRun.findMany({
    where: {
      status: { in: ["completed", "failed", "cancelled", "expired"] },
      workflowRunId: { not: null },
      completedAt: { lt: new Date(now.getTime() - 60 * 60 * 1000) },
      claimedAt: { not: null },
    },
    select: { id: true, workflowRunId: true },
    take: limit,
  });

  const expiredRows = await db.aiRun.findMany({
    where: {
      status: { in: ["completed", "failed", "cancelled", "expired"] },
      OR: [{ expiresAt: { lte: now } }, { claimedAt: { not: null }, expiresAt: { lte: now } }],
    },
    select: { id: true, workflowRunId: true },
    take: limit,
  });

  const deleted = await db.aiRun.deleteMany({
    where: { id: { in: expiredRows.map((row) => row.id) } },
  });

  return {
    cancelledActive,
    finishedForDataDeletion: [
      ...finishedForDataDeletion,
      ...expiredRows
        .filter(
          (row) => row.workflowRunId && !finishedForDataDeletion.some((item) => item.id === row.id),
        )
        .map((row) => ({ id: row.id, workflowRunId: row.workflowRunId })),
    ],
    deletedRows: deleted.count,
  };
}

export async function clearWorkflowHandle(id: string): Promise<void> {
  await database().aiRun.updateMany({ where: { id }, data: { workflowRunId: null } });
}

export function toAiRunSummary(row: AiRun) {
  return {
    id: row.id,
    feature: row.feature as AiRunFeature,
    status: row.status as AiRunStatus,
    stage: row.stage,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    hasResult: row.result != null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt?.toISOString() ?? null,
  };
}

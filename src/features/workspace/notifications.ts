import "server-only";

import { z } from "zod";
import { RequestError } from "@/platform/http/server-http";
import { database } from "@/platform/db";
import { ALL_TIERS_ID } from "@/platform/exams";
import {
  activeResolved,
  loadExamContext,
  targetForActive,
  type ExamContext,
  type ReminderPreferences,
} from "@/platform/exam-settings";
import { latestFullAttempt } from "@/features/attempts/server/attempt-repository";
import { totals } from "@/features/attempts/domain";
import { istTodayIso } from "@/features/study-plan/view-model";
import type {
  ActivityOutcome,
  NotificationAttentionItem,
  NotificationCenter,
  NotificationMutation,
} from "@/features/workspace/notifications-types";

export type {
  ActivityOutcome,
  NotificationActivityItem,
  NotificationAttentionItem,
  NotificationCenter,
  NotificationMutation,
} from "@/features/workspace/notifications-types";

const ACTIVITY_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
const ATTENTION_LIMIT = 8;

const activityInputSchema = z.object({
  sourceKey: z.string().trim().min(1).max(200),
  kind: z.string().trim().min(1).max(32),
  outcome: z.enum(["success", "error", "info"]),
  title: z.string().trim().min(1).max(160),
  detail: z.string().trim().max(320).optional(),
  contextLabel: z.string().trim().max(120).optional(),
  href: z
    .string()
    .max(240)
    .refine((value) => value.startsWith("/") && !value.startsWith("//"), {
      message: "Notification destinations must stay inside the workspace",
    })
    .optional(),
});

export const notificationMutationSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mark-read"), id: z.string().uuid() }),
  z.object({ action: z.literal("mark-all-read") }),
  z.object({ action: z.literal("dismiss"), id: z.string().uuid() }),
]) satisfies z.ZodType<NotificationMutation>;

type ActivityInput = z.infer<typeof activityInputSchema>;

/**
 * Current work is derived on every read. Its stable key follows the source
 * record and its current state, so an item cannot create a second receipt
 * after a refresh or an exam/tier switch.
 */
async function loadAttention(
  userId: string,
  today: string,
  preferences: ReminderPreferences,
  context: ExamContext,
  contextLabel?: string,
): Promise<NotificationAttentionItem[]> {
  if (!preferences.overdueEmphasis && !preferences.mockDueToday && !preferences.targetGap) {
    return [];
  }

  const [overdueTasks, dueTasks, duePlanItems, latestAttempt] = await Promise.all([
    preferences.overdueEmphasis
      ? database().personalTask.findMany({
          where: {
            userId,
            deletedAt: null,
            status: { not: "completed" },
            dueDate: { lt: today },
          },
          orderBy: [{ dueDate: "asc" }, { updatedAt: "desc" }],
          take: ATTENTION_LIMIT,
          select: { id: true, title: true, dueDate: true },
        })
      : [],
    preferences.overdueEmphasis
      ? database().personalTask.findMany({
          where: {
            userId,
            deletedAt: null,
            status: { not: "completed" },
            dueDate: today,
          },
          orderBy: { updatedAt: "desc" },
          take: ATTENTION_LIMIT,
          select: { id: true, title: true },
        })
      : [],
    preferences.mockDueToday
      ? database().planItem.findMany({
          where: {
            userId,
            date: today,
            completed: false,
            kind: "mock",
            plan: { userId, deletedAt: null },
          },
          orderBy: [{ startMinute: "asc" }, { position: "asc" }],
          take: ATTENTION_LIMIT,
          select: { id: true, title: true, kind: true },
        })
      : [],
    preferences.targetGap && context.activeTierId !== ALL_TIERS_ID
      ? latestFullAttempt(userId, context.activeExamId, context.activeTierId)
      : null,
  ]);

  const items: NotificationAttentionItem[] = [
    ...overdueTasks.map((task) => ({
      key: `task:${task.id}:overdue:${task.dueDate}`,
      kind: "overdue" as const,
      title: task.title,
      detail: `Overdue since ${task.dueDate}`,
      href: "/my-tasks",
    })),
    ...dueTasks.map((task) => ({
      key: `task:${task.id}:today:${today}`,
      kind: "due-today" as const,
      title: task.title,
      detail: "Personal task due today",
      href: "/my-tasks",
    })),
    ...duePlanItems.map((item) => ({
      key: `plan:${item.id}:today:${today}`,
      kind: "due-today" as const,
      title: item.title,
      detail: "Mock scheduled today",
      href: "/plans",
    })),
  ];

  const target = targetForActive(context);
  const latestScore = latestAttempt ? totals(latestAttempt).score : null;
  if (
    target?.marks != null &&
    latestAttempt &&
    latestScore != null &&
    context.activeTierId !== ALL_TIERS_ID &&
    latestScore < target.marks
  ) {
    const gap = target.marks - latestScore;
    items.unshift({
      key: `target:${context.activeExamId}:${context.activeTierId}:${latestAttempt.id}:${target.marks}`,
      kind: "target-gap",
      title: `${gap.toFixed(1)} marks below target`,
      detail: `Latest full mock · ${target.marks.toFixed(1)} mark target`,
      href: "/performance",
      contextLabel,
    });
  }

  return items.slice(0, ATTENTION_LIMIT);
}

export async function getNotificationCenter(userId: string): Promise<NotificationCenter> {
  const now = new Date();
  const today = istTodayIso();
  const since = new Date(now.getTime() - ACTIVITY_WINDOW_MS);

  const context = await loadExamContext(userId);
  const active = activeResolved(context);
  const currentContext = active
    ? {
        examId: context.activeExamId,
        tierId: context.activeTierId,
        label: `${active.exam?.name ?? context.activeExamId} · ${active.tier.label}`,
      }
    : undefined;
  const [rows, unreadActivityCount, attention] = await Promise.all([
    database().workspaceNotification.findMany({
      where: { userId, dismissedAt: null, createdAt: { gte: since } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: 100,
      select: {
        id: true,
        kind: true,
        outcome: true,
        title: true,
        detail: true,
        contextLabel: true,
        href: true,
        createdAt: true,
        readAt: true,
      },
    }),
    database().workspaceNotification.count({
      where: {
        userId,
        dismissedAt: null,
        readAt: null,
        createdAt: { gte: since },
      },
    }),
    loadAttention(userId, today, context.preferences, context, currentContext?.label),
  ]);

  return {
    currentContext,
    attention,
    activity: rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      outcome: row.outcome as ActivityOutcome,
      title: row.title,
      detail: row.detail ?? undefined,
      contextLabel: row.contextLabel ?? undefined,
      href: row.href ?? undefined,
      occurredAt: row.createdAt.toISOString(),
      read: row.readAt !== null,
    })),
    attentionCount: attention.length,
    unreadActivityCount,
  };
}

/**
 * Called only by canonical server services after an operation reaches a
 * durable outcome. Notification delivery is best-effort: a failure to write
 * this receipt must never make an otherwise successful import fail or expose
 * a different error to the member.
 */
export async function publishWorkspaceActivity(
  userId: string,
  input: ActivityInput,
): Promise<void> {
  const value = activityInputSchema.parse(input);
  try {
    await database().workspaceNotification.upsert({
      where: { userId_sourceKey: { userId, sourceKey: value.sourceKey } },
      create: { userId, ...value },
      update: {},
    });
  } catch {
    // The underlying operation already has its own durable result. Receipt
    // delivery must not turn that success into a misleading write failure.
  }
}

export async function mutateNotificationCenter(
  userId: string,
  mutation: NotificationMutation,
): Promise<void> {
  const now = new Date();
  if (mutation.action === "mark-all-read") {
    await database().workspaceNotification.updateMany({
      where: { userId, dismissedAt: null, readAt: null },
      data: { readAt: now },
    });
    return;
  }

  const result = await database().workspaceNotification.updateMany({
    where: { id: mutation.id, userId, dismissedAt: null },
    data: mutation.action === "dismiss" ? { dismissedAt: now, readAt: now } : { readAt: now },
  });
  if (result.count === 0) throw new RequestError("Notification not found", 404);
}

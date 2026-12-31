import { z } from "zod";
import type { MockAnalysisResult } from "@/features/ai/mock-analysis";

/**
 * Client-safe contracts for background AI runs.
 *
 * A run starts in Postgres, executes provider work in a durable workflow, and
 * streams through a reconnectable endpoint. These schemas are shared by the
 * routes, the workflow steps and the browser client so both sides reject the
 * same malformed state.
 */

export const AI_RUN_FEATURES = ["chat", "analyse", "todos", "extract"] as const;
export type AiRunFeature = (typeof AI_RUN_FEATURES)[number];

export const AI_RUN_STATUSES = [
  "queued",
  "running",
  "completed",
  "failed",
  "cancelled",
  "expired",
] as const;
export type AiRunStatus = (typeof AI_RUN_STATUSES)[number];

export const AI_RUN_ACTIVE_STATUSES = [
  "queued",
  "running",
] as const satisfies readonly AiRunStatus[];
export const AI_RUN_FINISHED_STATUSES = [
  "completed",
  "failed",
  "cancelled",
  "expired",
] as const satisfies readonly AiRunStatus[];

/** Unclaimed completed results and finished workflow data remain readable for 24 hours. */
export const AI_RUN_RESULT_RETENTION_MS = 24 * 60 * 60 * 1000;
/** An active run that never reaches a terminal state is expired after 10 minutes. */
export const AI_RUN_ACTIVE_TIMEOUT_MS = 10 * 60 * 1000;
/** Maximum local run descriptors kept on one device. */
export const AI_RUN_LOCAL_LIMIT = 20;
/** Maximum serialized result bytes stored for reconnect. */
export const AI_RUN_MAX_RESULT_CHARS = 256 * 1024;

export const aiRunFeatureSchema = z.enum(AI_RUN_FEATURES);
export const aiRunStatusSchema = z.enum(AI_RUN_STATUSES);

export const aiRunSummarySchema = z.object({
  id: z.string().uuid(),
  feature: aiRunFeatureSchema,
  status: aiRunStatusSchema,
  stage: z.string().nullable(),
  errorCode: z.string().nullable(),
  errorMessage: z.string().nullable(),
  hasResult: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  completedAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
});

export type AiRunSummary = z.infer<typeof aiRunSummarySchema>;

export const aiRunStatusResponseSchema = z.object({
  run: aiRunSummarySchema,
  result: z.unknown().nullable().optional(),
});

export type AiRunStatusResponse = z.infer<typeof aiRunStatusResponseSchema>;

export const aiRunStartEnvelopeSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("run"),
    runId: z.string().uuid(),
    status: z.enum(["queued", "running"]),
    resumePath: z.string().min(1),
  }),
  z.object({
    kind: z.literal("result"),
    data: z.unknown(),
  }),
]);

export type AiRunStartEnvelope = z.infer<typeof aiRunStartEnvelopeSchema>;

export const aiRunListSchema = z.object({
  runs: z.array(aiRunSummarySchema),
});

export type AiRunListResponse = z.infer<typeof aiRunListSchema>;

/** Chat's final payload, stored in AiRun.result for reconnect after completion. */
export type ChatRunResult = {
  kind: "chat";
  content: string;
  reasoning: string;
  reasoningSeconds: number | null;
  truncated: boolean;
  toolCalls?: Array<{
    id: string;
    name: string;
    status: "running" | "done" | "error";
    input?: unknown;
    output?: unknown;
    code?: string;
    message?: string;
  }>;
  sources?: Array<{ name: string; href?: string }>;
  usage: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    estimated: boolean;
    providerCalls: number;
  };
};

export type TodoRunResult = {
  needsDates: boolean;
  question?: string;
  operations: unknown[];
  before?: Record<string, unknown>;
  contextTruncated?: boolean;
  usage?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    estimated: boolean;
    providerCalls: number;
  };
};

export type MockRunResult = {
  draft: unknown;
  usage?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    estimated: boolean;
    providerCalls: number;
  };
};

export type AiRunResultPayload = ChatRunResult | MockAnalysisResult | TodoRunResult | MockRunResult;

/** One workflow stream chunk carries zero or more existing wire events. */
export type AiRunWireEvent = Record<string, unknown> & { type: string };

export type AiRunBatchEvent = {
  type: "batch";
  cursor: number;
  events: AiRunWireEvent[];
};

export type AiRunSnapshotEvent = {
  type: "snapshot";
  status: "completed" | "failed" | "cancelled" | "expired";
  result?: unknown;
  code?: string;
  message?: string;
};

export type AiRunStatusEvent = {
  type: "status";
  runId: string;
  status: AiRunStatus;
  stage?: string | null;
};

export type AiRunEndEvent = {
  type: "end";
  status: AiRunStatus;
};

export type AiRunStreamEvent =
  | AiRunBatchEvent
  | AiRunSnapshotEvent
  | AiRunStatusEvent
  | AiRunEndEvent
  | { type: "ping" }
  | { type: "error"; code: string; message: string; retryAfter?: number };

export function runFeatureLabel(feature: AiRunFeature): string {
  switch (feature) {
    case "chat":
      return "Study chat";
    case "analyse":
      return "Analyse Mocks";
    case "todos":
      return "Plan Todo";
    case "extract":
      return "Add Mock";
  }
}

export function isActiveRunStatus(status: AiRunStatus): boolean {
  return status === "queued" || status === "running";
}

export function runExpiryFor(status: AiRunStatus, now = new Date()): Date | null {
  if (status === "completed" || status === "failed" || status === "cancelled") {
    return new Date(now.getTime() + AI_RUN_RESULT_RETENTION_MS);
  }
  return null;
}

export function runActiveDeadline(now = new Date()): Date {
  return new Date(now.getTime() + AI_RUN_ACTIVE_TIMEOUT_MS);
}

/** Coalesce wire events into one workflow stream chunk string. */
export function encodeRunBatch(events: AiRunWireEvent[]): string {
  return JSON.stringify({ events });
}

export function parseRunBatch(raw: string): AiRunWireEvent[] | null {
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const events = (value as { events?: unknown }).events;
    if (!Array.isArray(events)) return null;
    return events.filter(
      (event): event is AiRunWireEvent =>
        Boolean(event) &&
        typeof event === "object" &&
        !Array.isArray(event) &&
        typeof (event as { type?: unknown }).type === "string",
    );
  } catch {
    return null;
  }
}

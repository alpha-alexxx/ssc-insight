import type { AiRunFeature } from "@/features/ai/runs";

/** Input passed by a start route into the durable AI workflow. */
export type AiRunWorkflowInput = {
  runId: string;
  userId: string;
  feature: AiRunFeature;
  /** Tokens reserved by the start route; settlement uses this on unknown failures. */
  reservedTokens: number;
  /** Pending AiUsage row id, settled or released by the step. */
  usageId: string;
  /** Validated feature request; no credentials, owner id, or secrets are included. */
  request: unknown;
};

export type AiRunWorkflowOutcome = {
  ok: boolean;
  code?: string;
  message?: string;
};

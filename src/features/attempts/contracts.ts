import { z } from "zod";
import { attemptSchemaFor, type AttemptInput, type PatternShape } from "@/features/attempts/domain";

/**
 * Client-safe contracts for saving a mock attempt.
 *
 * The pattern owns scoring and subject rules, so the request and stored
 * response share its parser instead of maintaining a second description of
 * the attempt shape. The server still resolves the pattern from the owner's
 * saved settings. A client cannot select a broader or different pattern by
 * claiming it in the request.
 */
export const attemptIdSchema = z.uuid();

export function savedAttemptSchemaFor(pattern: PatternShape) {
  return attemptSchemaFor(pattern).extend({
    id: attemptIdSchema,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    schemaVersion: z.union([z.literal(1), z.literal(2)]),
  });
}

export const deletedAttemptSchema = z.object({ id: attemptIdSchema });

export type AttemptToSave = AttemptInput;

export function attemptClaim(body: unknown) {
  if (body == null || typeof body !== "object" || Array.isArray(body)) {
    return {};
  }

  const examId = Reflect.get(body, "examId");
  const tierId = Reflect.get(body, "tierId");
  return {
    examId: typeof examId === "string" ? examId : undefined,
    tierId: typeof tierId === "string" ? tierId : undefined,
  };
}

import { z } from "zod";

/**
 * The target-edit write contract, in one place.
 *
 * It started life inside `PATCH /api/settings`, which is still its primary
 * caller. The MCP `set_targets` tool needs exactly the same four edit kinds, and
 * two copies of a discriminated union is how a bot ends up able to send an edit
 * the browser cannot — so it lives here and both import it.
 *
 * The rules the kinds encode:
 *   - `override` pins a marks value to one `examId:tierId`, validated against
 *     that tier's own maximum by the caller.
 *   - `inherit` removes the pin, so the tier falls back to its structure
 *     default. `null` is a meaningful override (an explicit "no target"), which
 *     is why `inherit` exists separately.
 *   - `default` writes the value shared by every tier with the same paper.
 *   - `percentile` is a goal percentile per exam — never converted from marks.
 */

export const targetEditSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("inherit"), tierKey: z.string().min(3).max(81) }),
  z.object({
    kind: z.literal("override"),
    tierKey: z.string().min(3).max(81),
    marks: z.number().finite().min(0).max(100_000).nullable(),
  }),
  z.object({
    kind: z.literal("default"),
    signature: z.string().min(8).max(400),
    marks: z.number().finite().min(0).max(100_000).nullable(),
  }),
  z.object({
    kind: z.literal("percentile"),
    examId: z.string().min(1).max(40),
    percentile: z.number().finite().min(0).max(100).nullable(),
  }),
]);

export type TargetEditInput = z.infer<typeof targetEditSchema>;

export const targetPatchSchema = z
  .object({ edits: z.array(targetEditSchema).min(1).max(50) })
  .strict();

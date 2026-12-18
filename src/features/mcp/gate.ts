import {
  CONFIRM_PHRASE,
  confirmationExpiry,
  matchesConfirmPhrase,
  payloadHash,
  signConfirmation,
  verifyConfirmation,
} from "@/features/mcp/confirm-core";
import { stripConfirmation, type ConfirmationArgs } from "@/features/mcp/input";
import { fail } from "@/features/mcp/result";
import type { ToolContext, ToolResult } from "@/features/mcp/contracts";

/**
 * The write gate.
 *
 * One function, called before every write handler, in two halves:
 *
 *   Call 1 — no phrase        → return a prompt. Nothing was written. The prompt
 *                              carries a summary, the payload hash, the phrase
 *                              itself and a signed token bound to both.
 *   Call 2 — phrase + token    → verify the phrase, then verify the token against
 *                              the payload being submitted NOW. Only then run.
 *
 * The order matters: an unconfirmed call never reaches a handler, so a model
 * that "forgets" cannot mutate anything by omission, and a model that obeys
 * still cannot substitute a different payload after the human agreed.
 *
 * A phrase that is PRESENT but wrong is its own failure, not a missing one: a
 * silent re-prompt would leave the person believing they confirmed something
 * when the server had merely asked again.
 */

/** What a person is asked to type, quoted verbatim in the prompt. */
export const CONFIRM_INSTRUCTION = `Show this summary to the user. Only if they approve, call this tool again with the SAME arguments plus confirm: "${CONFIRM_PHRASE}" and the confirmationToken from this response.`;

export function gateWrite(params: {
  ctx: ToolContext;
  tool: string;
  /** Human sentence describing exactly what will happen. */
  summary: (payload: Record<string, unknown>) => string;
  input: ConfirmationArgs & Record<string, unknown>;
}): ToolResult | null {
  const { ctx, tool } = params;
  const payload = stripConfirmation(params.input) as Record<string, unknown>;
  const hash = payloadHash(payload);
  const presented = params.input.confirm;

  // Present but wrong: say so. Treating this as "unconfirmed" would re-prompt
  // forever and never tell the user their phrase was refused.
  if (
    typeof presented === "string" &&
    presented.trim() !== "" &&
    !matchesConfirmPhrase(presented)
  ) {
    return fail(
      "CONFIRMATION_PHRASE_MISMATCH",
      `The confirmation phrase must be exactly "${CONFIRM_PHRASE}". Nothing was changed. Ask the user to confirm, then repeat the call with the identical arguments plus that phrase and the confirmationToken from the unconfirmed response.`,
      { confirmPhrase: CONFIRM_PHRASE },
    );
  }

  if (!matchesConfirmPhrase(presented)) {
    const expiresAt = confirmationExpiry();
    return {
      kind: "confirmation",
      prompt: {
        status: "confirmation_required",
        tool,
        summary: params.summary(payload),
        payloadHash: hash,
        confirmPhrase: CONFIRM_PHRASE,
        confirmationToken: signConfirmation({
          key: ctx.confirmKey,
          userId: ctx.userId,
          tool,
          hash,
          expiresAt,
        }),
        expiresAt: new Date(expiresAt).toISOString(),
        instruction: CONFIRM_INSTRUCTION,
      },
    };
  }

  if (
    !verifyConfirmation({
      key: ctx.confirmKey,
      userId: ctx.userId,
      tool,
      hash,
      token: params.input.confirmationToken,
    })
  ) {
    // The phrase was right but the binding was not: no `confirmationToken`, an
    // expired one, one minted for a different tool/user, or — the case this
    // exists for — a payload that changed since the summary was shown.
    return fail(
      "CONFIRMATION_INVALID",
      "That confirmation does not match this call. Nothing was changed. Start again from the unconfirmed call so the user sees the current summary.",
      { payloadHash: hash },
    );
  }

  return null;
}

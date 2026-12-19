import { z } from "zod";
import { CONFIRM_PHRASE } from "@/features/mcp/phrase";

/**
 * Input schemas for MCP tools.
 *
 * `writeInput` exists so "every write takes a confirmation" is a property of the
 * type system rather than a convention someone has to remember. A write tool
 * built from anything else fails review by inspection: there is exactly one
 * place that adds these fields.
 */

/** The two fields the confirmation round trip uses. */
export const confirmationFields = {
  confirm: z
    .string()
    .max(200)
    .optional()
    .describe(
      `Type exactly "${CONFIRM_PHRASE}" — case-sensitive — to authorise this change. Omit on the first call: the server then answers with a summary, the phrase and a confirmationToken and changes nothing. Any other value is refused with CONFIRMATION_PHRASE_MISMATCH.`,
    ),
  confirmationToken: z
    .string()
    .max(400)
    .optional()
    .describe(
      "The confirmationToken from the confirmation_required response to the FIRST call. Required alongside the phrase. It is bound to that exact payload, so it is invalid if anything changed.",
    ),
};

export type ConfirmationArgs = {
  confirm?: string;
  confirmationToken?: string;
};

/**
 * A write tool's schema: the tool's own shape plus the confirmation fields.
 * The phrase and token stay optional in the SCHEMA (the first call has neither);
 * the gate below is what makes them required *for execution*.
 */
export function writeInput<S extends z.ZodRawShape>(shape: S) {
  return z.object({ ...shape, ...confirmationFields });
}

/** The payload a confirmation binds to: the input minus the confirmation itself. */
export function stripConfirmation<T extends ConfirmationArgs>(
  input: T,
): Omit<T, keyof ConfirmationArgs> {
  const copy: Record<string, unknown> = { ...input };
  delete copy.confirm;
  delete copy.confirmationToken;
  return copy as Omit<T, keyof ConfirmationArgs>;
}

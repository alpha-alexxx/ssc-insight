/**
 * The confirmation phrase — the ONE definition of it.
 *
 * Deliberately free of imports and of `server-only`: the Settings panel is a
 * client component, and `confirm-core.ts` pulls in `node:crypto`, so anything
 * that needs to *display* the phrase could not reach the constant through it.
 * That is how the literal ended up copied into the panel, the tool schemas, the
 * server instructions and the docs — seven places to forget. This module exists
 * so there is one.
 *
 * ## The rule
 *
 * The phrase is matched **exactly**, case and punctuation included, after outer
 * whitespace is trimmed and internal whitespace runs are collapsed. So
 * `"  I  CONFIRM "` passes and `"I confirm"`, `"i confirm"`, `"I CONFIRM!"` and
 * `"I confirm to do it"` do not.
 *
 * The capitals are the point: `I confirm` is an ordinary sentence an assistant
 * writes while narrating, so folding case would let prose authorise a write.
 * The phrase forces a human-facing step; the HMAC binding in `confirm-core.ts`
 * is what actually guarantees the change is the one the person was shown.
 */

/** The exact phrase a person types back. Never compare against a copy of this. */
export const CONFIRM_PHRASE = "I CONFIRM";

/**
 * Case-sensitive, whitespace-normalised comparison.
 *
 * Whitespace is forgiven because a copy-paste across a client can add a newline;
 * capitalisation is not, because it is the only thing separating a deliberate
 * confirmation from a sentence the model would write anyway. A near miss is
 * answered with `CONFIRMATION_PHRASE_MISMATCH`, which quotes this value, so a
 * caller corrects itself in one step instead of guessing.
 */
export function matchesConfirmPhrase(value: string | null | undefined): boolean {
  if (typeof value !== "string") return false;
  return value.trim().replace(/\s+/g, " ") === CONFIRM_PHRASE;
}

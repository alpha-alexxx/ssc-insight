/**
 * The presign-intent ledger's decisions, pure (ADR-004).
 *
 * The mint/claim/reap flow's rules live here so the routes, the cron and the
 * tests all ask the same questions — the same discipline as
 * `lifecycle-core.ts` for the file sweep. The database and bucket walking
 * stays in `intents.ts` (server-only); every branch it takes is decided here.
 */

/**
 * How long past its URL expiry an intent stays untouchable.
 *
 * A presigned URL lives minutes; a slow-but-live upload (retrying queue,
 * flaky connection) can legitimately finish `complete` a while after the PUT.
 * Anything claiming an object inside this window is assumed alive — the
 * reaper only takes what is a full day past any possible claim.
 */
export const INTENT_GRACE_MS = 24 * 60 * 60 * 1000;

export type UploadIntentState = {
  /** Null while pending; a set value means the upload was claimed. */
  completedAt: Date | null;
  /** When the presigned URL stopped working. */
  expiresAt: Date;
};

/** The reaper's candidate rule — the SQL `WHERE` must agree with this. */
export function intentDueForReap(intent: UploadIntentState, now: Date): boolean {
  return (
    intent.completedAt === null && intent.expiresAt.getTime() + INTENT_GRACE_MS <= now.getTime()
  );
}

/** What the reaper found when it looked for the object's owner row. */
export type ReapFinding = {
  /** A `CloudFile` row already owns this object key. */
  claimedByFile: boolean;
};

export type ReapAction =
  /** Delete the object (a 404 is the desired end state), then the intent row. */
  | { action: "delete-object" }
  /** The upload completed but never marked its intent — heal the intent only. */
  | { action: "heal-intent" }
  /** Not actually due (the SQL and the rule disagreed); leave everything. */
  | { action: "skip" };

/**
 * What to do with one expired candidate.
 *
 * The claimed-row check is the safety interlock: `complete` marks its intent
 * best-effort AFTER inserting the file row, so a completed upload can reach
 * the reaper with a pending intent. Deleting that object would destroy a live
 * file — healing the intent is the only correct move.
 */
export function reapActionFor(
  intent: UploadIntentState,
  finding: ReapFinding,
  now: Date,
): ReapAction {
  if (!intentDueForReap(intent, now)) return { action: "skip" };
  if (finding.claimedByFile) return { action: "heal-intent" };
  return { action: "delete-object" };
}

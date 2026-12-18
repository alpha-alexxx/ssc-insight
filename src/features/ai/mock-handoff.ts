import type { AttemptInput } from "@/features/attempts/domain";

/**
 * The reviewed mock draft, carried from the `/ask` composer to the Add Mock
 * form through THIS DEVICE'S STORAGE.
 *
 * Why storage and not the UI store: the hand-off has to survive the
 * navigation it triggers. A reviewed scorecard is a paragraph of parsed
 * numbers, and a full page load (a hard refresh, a back/forward restore, a
 * mobile browser discarding the tab) used to lose everything the model had
 * just read. Written here, the draft is still waiting when `/add` mounts, and
 * the form applies it through the same `applyExtracted` merge a paste-import
 * uses — so `/add` stays the sole save path either way.
 *
 * Why storage and not a URL parameter: the draft is user content. In `?mock=`
 * it would land in browser history, in any proxy log, and in a pasted link.
 * The rule is unchanged; only the transport moved.
 *
 * Declared structurally, like `stores/ui-store.ts` used to do, so this module
 * never imports a component (that would pull the whole AI panel into every
 * consumer's graph). `LogMockPayload` is assignable to `MockHandoff`.
 */

/** A reviewed mock draft: the fields the form merges, plus its own date. */
export type MockHandoff = {
  values: Partial<AttemptInput>;
  /**
   * Required, not optional: `LogMockPayload` always carries one (the reviewed
   * date the form prefills from), so a record without it is malformed rather
   * than merely incomplete — and `readMockHandoff` discards it.
   */
  date: string;
};

type StoredMockHandoff = {
  version: 1;
  savedAt: number;
  values: Partial<AttemptInput>;
  date: string;
};

/**
 * Its own key, deliberately: the form persists an in-progress draft under
 * `ssc.add.draft.v2`, and a hand-off must never be confused with one — the
 * hand-off is applied once and then deleted, the draft is saved every keystroke.
 */
export const MOCK_HANDOFF_KEY = "ssc.add.prefill.v1";

/**
 * A hand-off is a moment, not a draft. Long enough to survive a refresh or a
 * slow sign-in bounce; far shorter than the form draft's week, because a stale
 * scorecard applied silently days later is worse than an empty form.
 */
export const MOCK_HANDOFF_TTL_MS = 30 * 60 * 1000;

function safeStorage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Store the reviewed draft for the form to pick up. Never throws: a full or
 * disabled storage must not stop the navigation the user just asked for — the
 * form then simply opens blank, which is the pre-existing behaviour.
 */
export function writeMockHandoff(payload: MockHandoff): void {
  const storage = safeStorage();
  if (!storage) return;
  const record: StoredMockHandoff = {
    version: 1,
    savedAt: Date.now(),
    values: payload.values,
    date: payload.date,
  };
  try {
    storage.setItem(MOCK_HANDOFF_KEY, JSON.stringify(record));
  } catch {
    // Storage is full or denied; the navigation still happens.
  }
}

/**
 * Read the stored draft. A rejected entry — stale, corrupt, or from another
 * version — is removed rather than returned, so a bad record self-heals
 * instead of reappearing on every visit.
 *
 * A VALID entry is deliberately left in place: the consumer clears it with
 * `clearMockHandoff` only after the form has actually merged it. Deleting on
 * read would lose the draft irrecoverably if the form never got that far
 * (a Suspense re-mount, a failed load) — the exact bug the old in-memory
 * hand-off documented, and the reason `onConsumePrefill` exists.
 */
export function readMockHandoff(): MockHandoff | null {
  const storage = safeStorage();
  if (!storage) return null;
  let raw: string | null;
  try {
    raw = storage.getItem(MOCK_HANDOFF_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  const discard = () => {
    try {
      storage.removeItem(MOCK_HANDOFF_KEY);
    } catch {
      // Unavailable: nothing else to clean up.
    }
  };

  let parsed: StoredMockHandoff;
  try {
    parsed = JSON.parse(raw) as StoredMockHandoff;
  } catch {
    discard();
    return null;
  }

  if (
    !parsed ||
    parsed.version !== 1 ||
    typeof parsed.savedAt !== "number" ||
    !parsed.values ||
    typeof parsed.values !== "object" ||
    typeof parsed.date !== "string" ||
    !parsed.date ||
    Date.now() - parsed.savedAt > MOCK_HANDOFF_TTL_MS
  ) {
    discard();
    return null;
  }

  return { values: parsed.values, date: parsed.date };
}

/** Drop the draft — after the form has merged it, or when it is abandoned. */
export function clearMockHandoff(): void {
  const storage = safeStorage();
  if (!storage) return;
  try {
    storage.removeItem(MOCK_HANDOFF_KEY);
  } catch {
    // Unavailable: nothing to clean up.
  }
}

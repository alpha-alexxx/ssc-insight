import type { AttemptInput } from "@/features/attempts/domain";

const DRAFT_KEY = "ssc.add.draft.v2";
const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type MockFormDraft = {
  version: 2;
  savedAt: number;
  values: AttemptInput;
  date: string;
  platformChoice: string;
};

export function readMockFormDraft(): MockFormDraft | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MockFormDraft;
    if (
      parsed?.version !== 2 ||
      typeof parsed.savedAt !== "number" ||
      Date.now() - parsed.savedAt > DRAFT_TTL_MS
    ) {
      window.localStorage.removeItem(DRAFT_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeMockFormDraft(draft: MockFormDraft | null): void {
  try {
    if (typeof window === "undefined") return;
    if (draft) window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Storage full or unavailable: the form keeps working without persistence.
  }
}

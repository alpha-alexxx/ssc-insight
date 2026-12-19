import { Button } from "@/components/ui/button";
import { useJournal } from "./use-journal-workspace";

/**
 * Side-by-side conflict comparison for an entry or daily check-in.
 *
 * Both versions are read-only so the user can copy work before choosing which
 * version replaces the saved one.
 */
export function ConflictReview() {
  const { writing, daily, entryConflict, other, problem, compare, show, resolve } = useJournal();
  if (!other)
    return problem ? (
      <>
        <p>{problem}</p>
        <Button onClick={() => void compare()}>Retry comparison</Button>
      </>
    ) : (
      <p role="status">Loading saved version…</p>
    );
  const current = entryConflict ? writing.value : daily.value;
  const saved = entryConflict ? other.entry : other.checkin;
  function display(value: typeof current | null | undefined) {
    if (!value) return "No saved content";
    return "thoughts" in value
      ? [value.title, value.thoughts, value.prompt?.text, value.answer, value.tags?.join(", ")]
          .filter(Boolean)
          .join("\n")
      : [
          value.mood,
          value.rating,
          value.sleep,
          value.energy,
          value.factors.join(", "),
          value.gratitude,
        ]
          .filter((item) => item != null)
          .join("\n");
  }
  return (
    <div className="stack">
      <p>
        Another device changed this {entryConflict ? "entry" : "check-in"}. Copy your draft before
        choosing a version.
      </p>
      <label>
        Saved version
        <textarea rows={4} readOnly value={display(saved)} />
      </label>
      <label>
        My draft
        <textarea
          rows={4}
          readOnly
          onFocus={(event) => event.target.select()}
          value={display(current)}
        />
      </label>
      <Button
        disabled={entryConflict && other.trashed}
        onClick={() => {
          resolve(true);
          show(null);
        }}
      >
        Replace saved version with my draft
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          resolve(false);
          show(null);
        }}
      >
        Discard draft and load saved version
      </Button>
    </div>
  );
}

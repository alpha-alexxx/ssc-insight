import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

/** Comments describe behavior but must not satisfy a code contract. */
function code(text: string) {
  return text
    .split("\n")
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join("\n");
}

const todos = code(source("src/components/shared/tasks/ai-composer.tsx"));
const mock = code(source("src/components/shared/ai/log-mock-flow.tsx"));
const dialog = code(source("src/components/dialog.tsx"));
const panels = code(source("src/app/(workspace)/ask/_ask/ask-tool-panels.tsx"));
const parent = code(
  source("src/app/(workspace)/ask/_ask/ask-view-hairline.tsx"),
);

test("TodoAiComposer seeds every suggestion field into editable review state", () => {
  assert.match(todos, /initialSuggestion\?: InitialSuggestion/);
  assert.match(todos, /title: string/);
  assert.match(todos, /dueDate\?: string/);
  assert.match(todos, /priority\?: "low" \| "normal" \| "high"/);
  assert.match(todos, /status\?: "todo" \| "in_progress" \| "completed"/);
  assert.match(todos, /groupName\?: string/);
  assert.match(todos, /useState\(initialSuggestion\?\.title \?\? ""\)/);
  assert.match(todos, /useState\(initialSuggestion\?\.dueDate \?\? ""\)/);
  assert.match(todos, /suggestionDraft\(initialSuggestion\)/);
  assert.match(todos, /priority: suggestion\.priority \?\? "normal"/);
  assert.match(todos, /notes: suggestion\.notes \?\? ""/);
  assert.match(todos, /useState\(Boolean\(initialSuggestion\)\)/);
  assert.match(todos, /label="Priority"/);
  assert.match(todos, /label="Status"/);
  assert.match(todos, /label="Notes"/);
  /* A suggested group name rides in the draft as a hint to resolve —
     never as a fabricated id. */
  assert.match(todos, /suggestedGroupName: suggestion\.groupName/);
  assert.match(todos, /Suggested group:/);
});

test("todo dirty state follows unsaved work and clears on reset", () => {
  assert.match(todos, /onDirtyChange\?: \(dirty: boolean\) => void/);
  assert.match(todos, /const dirty = Boolean\(prompt \|\| date \|\| endDate \|\| draft\)/);
  assert.match(todos, /onDirtyChange\?\.\(dirty\)/);
  const reset = todos.match(/function reset\(\) \{([\s\S]*?)\n  \}/)?.[1];
  assert.ok(reset, "the clean reset exists");
  for (const field of ["Prompt", "Date", "EndDate", "Draft", "Reviewing", "Selected"]) {
    assert.match(reset, new RegExp(`set${field}\\(`));
  }
  assert.match(todos, /onClick=\{reset\}/, "Discard uses the clean reset");
});

test("AI todo planning uses a timezone-safe Hairline range without changing the API", () => {
  assert.match(todos, /import \{[\s\S]{0,200}?DateRangePicker/);
  assert.match(todos, /function isoToCalendarDate\(iso: string\)/);
  assert.match(todos, /new Date\(Number\(match\[1\]\), Number\(match\[2\]\) - 1, Number\(match\[3\]\)\)/);
  assert.match(todos, /function calendarDateToIso\(date: Date\)/);
  assert.match(todos, /date\.getFullYear\(\)/);
  assert.ok(!/new Date\(`\$\{iso\}T00:00:00Z`\)|toISOString\(\)/.test(todos));
  assert.match(todos, /label: `Next \$\{days\} days`/);
  assert.match(todos, /setDate\(calendarDateToIso\(range\.start\)\)/);
  assert.match(todos, /setEndDate\(calendarDateToIso\(range\.end\)\)/);
  assert.match(todos, /Planning dates \(optional\)/);
  assert.match(todos, /disabled=\{busy\}/);
  assert.match(todos, /portal/);
  // A clarifying answer re-asks with the range it just picked, so the request
  // body still carries exactly the two fields the route's schema accepts.
  assert.match(todos, /date: askDate \|\| undefined/);
  assert.match(todos, /endDate: askEndDate \|\| undefined/);
});

test("todo apply remains server-confirmed and retains stale-write protection", () => {
  const apply = todos.match(/async function apply\(\) \{([\s\S]*?)\n  \}/)?.[1];
  assert.ok(apply, "the tool owns Apply");
  assert.match(apply, /api\("\/api\/todos\/apply"/);
  assert.match(apply, /idempotencyKey: token\.current/);
  assert.match(apply, /operations: picked/, "only the checked rows are sent");
  assert.ok(
    apply.indexOf("await invalidateTodos()") < apply.indexOf("onApplied?.("),
    "the callback fires only after server success and cache invalidation",
  );
  assert.ok(
    apply.indexOf("onApplied?.(") < apply.indexOf("reset()"),
    "a failed request cannot clean the draft",
  );
  assert.match(todos, /version\?: number/);
  assert.ok(
    !parent.includes("/api/todos/apply"),
    "the parent never writes todo operations itself",
  );
});

test("LogMockFlow reports paste, images, and review edits until clean handoff or discard", () => {
  assert.match(mock, /onDirtyChange\?: \(dirty: boolean\) => void/);
  assert.match(mock, /const dirty = Boolean\(paste \|\| images\.length \|\| draft\)/);
  assert.match(mock, /onDirtyChange\?\.\(dirty\)/);
  const reset = mock.match(/function reset\(\) \{([\s\S]*?)\n  \}/)?.[1];
  assert.ok(reset, "the clean reset exists");
  for (const field of ["Paste", "Images", "Draft", "Reviewing"]) {
    assert.match(reset, new RegExp(`set${field}\\(`));
  }
  assert.match(mock, /onDiscard=\{reset\}/);
  assert.ok((mock.match(/onHandoff\?\.\(\);\s*reset\(\)/g) ?? []).length >= 2);
});

test("the composer panel is the only vertical scroll owner", () => {
  // The tools own no scroll region of their own: the panel host in
  // _ask/ask-tool-panels.tsx bounds and scrolls the body, so the transcript
  // above it (ChatScroll) stays the only other scroller on the page.
  for (const [name, flow] of [["todos", todos], ["mock", mock]] as const) {
    assert.ok(!/overflow-y-auto/.test(flow), `${name} has no inner vertical scroller`);
    assert.ok(!/flex min-h-0 flex-1 flex-col/.test(flow), `${name} roots do not stretch`);
    assert.ok(!/min-h-0 flex-1/.test(flow), `${name} has no competing flex scroll region`);
  }
  assert.match(panels, /overflow-y-auto overscroll-contain/, "the panel host scrolls");
  // Bounded against the viewport, not its own content: measured, an unbounded
  // panel pushed the mode switcher below the fold at 375x812 and 1024x768.
  assert.match(
    panels,
    /max-h-\[min\(calc\(100dvh-24rem\),520px\)\]/,
    "the panel is capped by the space the dock actually has",
  );
  assert.match(panels, /pb-\[max\(12px,env\(safe-area-inset-bottom\)\)\]/, "the panel respects the gesture-nav inset");
  // The tools are hosted, not dialogs: no dialog body and no dialog footer.
  assert.ok(!/bodyClassName/.test(parent), "the view no longer builds dialog bodies");
  assert.ok(!/<Dialog/.test(parent), "the mode tools are not dialogs any more");
});

test("dialog visible title is opt-in and preserves the accessible title id", () => {
  assert.match(dialog, /showTitle\?: boolean/);
  assert.match(dialog, /showTitle = false/);
  assert.match(dialog, /aria-labelledby=\{titleId\}/);
  assert.match(dialog, /<h2\s+id=\{titleId\}/);
  assert.match(dialog, /showTitle \? "font-serif text-\[22px\]/);
  assert.match(dialog, /: "sr-only"/);
  assert.match(dialog, /\[@media\(pointer:coarse\)\]:size-11/);
});

test("mock extraction still only hands a reviewed draft to the real form", () => {
  assert.match(mock, /onLogMock\(reviewed\)/);
  assert.match(mock, /onLogMock\(\{\s*values: parsed\.values/);
  assert.ok(!/api\([^\n]*mock|\/api\/attempts|method: "(?:PUT|PATCH|DELETE)"/.test(mock));
});

test("tool files contain no parent approval, receipt, or navigation logic", () => {
  for (const flow of [todos, mock, dialog]) {
    assert.ok(
      !/setPendingDraft|setApprovalStatus|ApprovalCard|requestMockPrefill|useRouter|router\.(?:push|replace)|onApprove/.test(flow),
      "the parent remains the sole owner of approval and navigation",
    );
  }
});

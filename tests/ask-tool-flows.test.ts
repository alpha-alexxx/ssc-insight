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

const todos = code(source("src/features/tasks/client/ai-composer.tsx"));
const mock = code(source("src/features/ai/client/log-mock-flow.tsx"));
const dialog = code(source("src/components/ui/dialog.tsx"));
const panels = code(source("src/app/(workspace)/ask/_ask/ask-tool-panels.tsx"));
const schedule = code(source("src/app/(workspace)/ask/_ask/todo-schedule-picker.tsx"));
const parent = code(source("src/app/(workspace)/ask/_ask/ask-view.tsx"));
const analysisFlow = code(source("src/features/ai/client/mock-analysis-flow.tsx"));
const picker = code(source("src/app/(workspace)/ask/_ask/analysis-data-picker.tsx"));

test("TodoAiComposer seeds every suggestion field into editable review state", () => {
  assert.match(todos, /initialSuggestion\?: InitialSuggestion/);
  assert.match(todos, /title: string/);
  assert.match(todos, /dueDate\?: string/);
  assert.match(todos, /priority\?: "low" \| "normal" \| "high"/);
  assert.match(todos, /status\?: "todo" \| "in_progress" \| "completed"/);
  assert.match(todos, /groupName\?: string/);
  assert.match(todos, /useState\(saved\?\.prompt \?\? initialSuggestion\?\.title \?\? ""\)/);
  assert.match(todos, /date: saved\?\.date \?\? initialSuggestion\?\.dueDate \?\? ""/);
  assert.match(todos, /suggestionDraft\(initialSuggestion\)/);
  assert.match(todos, /priority: suggestion\.priority \?\? "normal"/);
  assert.match(todos, /notes: suggestion\.notes \?\? ""/);
  assert.match(todos, /initialSuggestions\?: InitialSuggestion\[\]/);
  assert.match(todos, /suggestionsDraft\(initialSuggestions\)/);
  assert.match(
    todos,
    /Boolean\(saved\?\.draft \|\| initialSuggestions\?\.length \|\| initialSuggestion\)/,
  );
  assert.match(todos, /initialSuggestions\.map\(\(_, index\) => index\)/);
  // The review row keeps every field editable — that is the one place a draft
  // is corrected by hand, so priority and status stay there.
  assert.match(todos, /label="Priority"/);
  assert.match(todos, /label="Status"/);
  assert.match(todos, /label="Notes"/);
  /* A suggested group name rides in the draft as a hint to resolve —
     never as a fabricated id. */
  assert.match(todos, /suggestedGroupName: suggestion\.groupName/);
  assert.match(todos, /Suggested group:/);
  // Analyse Mocks can seed several editable rows at once; the single chat
  // suggestion still uses the one-suggestion draft path above.
  assert.match(todos, /function suggestionsDraft\(suggestions: InitialSuggestion\[\]\)/);
  assert.match(todos, /operations: suggestions\.map\(suggestionOperation\)/);
  assert.match(panels, /suggestions\?: TaskSuggestion\[\] \| null/);
  assert.match(panels, /initialSuggestions=\{initialSuggestions\}/);
});

test("todo dirty state follows unapplied review work and clears on reset", () => {
  assert.match(todos, /onDirtyChange\?: \(dirty: boolean\) => void/);
  // In the /ask panel the prompt and the window belong to the composer, so the
  // only thing a mode switch could lose is the parsed draft.
  assert.match(
    todos,
    /const dirty = panel \? Boolean\(draft\) : Boolean\(prompt \|\| date \|\| endDate \|\| draft\)/,
  );
  assert.match(todos, /onDirtyChange\?\.\(dirty\)/);
  const reset = todos.match(/function reset\(\) \{([\s\S]*?)\n  \}/)?.[1];
  assert.ok(reset, "the clean reset exists");
  for (const field of ["Prompt", "Window", "Draft", "Reviewing", "Selected"]) {
    assert.match(reset, new RegExp(`set${field}\\(`));
  }
  assert.match(todos, /onDiscard=\{reset\}/, "Discard uses the clean reset");
  assert.match(todos, /onClick=\{onDiscard\}/, "the ledger invokes the discard callback");
});

test("AI todo planning uses a timezone-safe Hairline range without changing the API", () => {
  assert.match(todos, /import \{[\s\S]{0,200}?DateRangePicker/);
  assert.match(todos, /function isoToCalendarDate\(iso: string\)/);
  assert.match(
    todos,
    /new Date\(Number\(match\[1\]\), Number\(match\[2\]\) - 1, Number\(match\[3\]\)\)/,
  );
  assert.match(todos, /function calendarDateToIso\(date: Date\)/);
  assert.match(todos, /date\.getFullYear\(\)/);
  assert.ok(!/new Date\(`\$\{iso\}T00:00:00Z`\)|toISOString\(\)/.test(todos));
  assert.match(todos, /label: `Next \$\{days\} days`/);
  // One writer for the window: the pill above the composer and the engine
  // never disagree, and a picked range is reported back to the host.
  assert.match(todos, /function setWindow\(next: TodoWindow\) \{/);
  assert.match(todos, /date: calendarDateToIso\(picked\.start\)/);
  assert.match(todos, /endDate: calendarDateToIso\(picked\.end\)/);
  assert.match(todos, /onRangeChange\?\.\(next\)/);
  assert.match(todos, /const date = range\?\.date \|\| ownWindow\.date/);
  assert.match(todos, /Planning window/, "the standalone planner labels its range");
  assert.match(schedule, /placeholder="Plan dates"/);
  assert.match(schedule, /presets=\{PLANNING_DATE_PRESETS\}/);
  assert.match(todos, /disabled=\{busy\}/);
  assert.match(todos, /portal/);
  // A clarifying answer re-asks with the range it just picked, so the request
  // body still carries exactly the two fields the route's schema accepts.
  assert.match(todos, /date: askDate \|\| undefined/);
  assert.match(todos, /endDate: askEndDate \|\| undefined/);
  assert.match(todos, /prompt: askPrompt/, "a run's prompt travels with the call");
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
  assert.ok(!parent.includes("/api/todos/apply"), "the parent never writes todo operations itself");
});

test("LogMockFlow reports its unapplied draft until clean handoff or discard", () => {
  assert.match(mock, /onDirtyChange\?: \(dirty: boolean\) => void/);
  // The paste box and the screenshots moved to the composer, so the draft is
  // the only thing this flow could lose.
  assert.match(mock, /const dirty = Boolean\(draft\)/);
  assert.match(mock, /onDirtyChange\?\.\(dirty\)/);
  const reset = mock.match(/function reset\(\) \{([\s\S]*?)\n  \}/)?.[1];
  assert.ok(reset, "the clean reset exists");
  for (const field of ["Draft", "EditorOpen", "DetailView"]) {
    assert.match(reset, new RegExp(`set${field}\\(`));
  }
  // Discard is now confirmed before resetting an unapplied draft; the hand-off
  // after an explicit Apply still resets cleanly without a prompt.
  assert.match(mock, /onDiscard=\{\(\) => \{\s*if \(confirmDiscard\(\)\) reset\(\);\s*\}\}/);
  assert.match(mock, /onLogMock\(reviewed\);\s*reset\(\);/, "a hand-off cleans the flow");
  assert.match(
    mock,
    /onBack=\{\(\) => \{\s*if \(confirmDiscard\(\)\) reset\(\);\s*\}\}/,
    "the roster's Discard confirms before resetting",
  );
});

test("the transcript is the only scroller; the tools own none", () => {
  // The tools render inside the conversation column, so nothing may create a
  // second scroll region — not a flex region, not an overflow region, not a
  // capped panel body.
  for (const [name, flow] of [
    ["todos", todos],
    ["mock", mock],
  ] as const) {
    assert.ok(!/overflow-y-auto/.test(flow), `${name} has no inner vertical scroller`);
    assert.ok(!/flex min-h-0 flex-1 flex-col/.test(flow), `${name} roots do not stretch`);
    assert.ok(!/min-h-0 flex-1/.test(flow), `${name} has no competing flex scroll region`);
  }
  assert.ok(!/overflow-y-auto/.test(panels), "the panel host scrolls nothing");
  assert.ok(!/max-h-\[/.test(panels), "and caps nothing: the transcript owns the height");
  assert.ok(!/NO_SCROLLBAR/.test(panels), "no hidden scrollbar helper is needed any more");
  // The tools are hosted, not dialogs: no dialog body and no dialog footer.
  assert.ok(!/bodyClassName/.test(parent), "the view no longer builds dialog bodies");
  assert.ok(!/<Dialog/.test(parent), "the mode tools are not dialogs any more");
  assert.match(
    parent,
    /const toolCard = toolSurface \? \(/,
    "the run's output is one card, not one per transcript state",
  );
  assert.equal(
    (parent.match(/\{toolCard\}/g) ?? []).length,
    1,
    "one transcript card serves empty and populated conversations",
  );
});

test("dialog title is always visible and preserves the accessible title id", () => {
  // Composed API: hosts render DialogTitle inside DialogHeader, so every
  // dialog shows its title. The opt-in `showTitle` and its sr-only title went
  // away with the root-prop API.
  assert.doesNotMatch(dialog, /showTitle/);
  assert.match(dialog, /aria-labelledby=\{titleId\}/);
  assert.match(dialog, /<h2\s+id=\{titleId\}/);
  assert.match(dialog, /font-serif text-xl font-medium/);
  assert.doesNotMatch(dialog, /sr-only/);
  // The floating close control keeps the phone touch floor.
  assert.match(dialog, /pointer-coarse:size-11/);
});

test("mock extraction still only hands a reviewed draft to the real form", () => {
  assert.match(mock, /onLogMock\(reviewed\)/);
  assert.match(mock, /extractionToAttempt\(reviewShape, draft, ""\)/);
  assert.match(mock, /examId: next\.setup\.examId,\s*tierId: next\.setup\.tierId/);
  assert.match(mock, /applyMockSetup\(result\.draft, next\.setup\)/);
  assert.ok(!/api\([^\n]*mock|\/api\/attempts|method: "(?:PUT|PATCH|DELETE)"/.test(mock));
});

test("tool files contain no parent approval, receipt, or navigation logic", () => {
  for (const flow of [todos, mock, dialog]) {
    assert.ok(
      !/setPendingDraft|setApprovalStatus|ApprovalCard|requestMockPrefill|useRouter|router\.(?:push|replace)|onApprove/.test(
        flow,
      ),
      "the parent remains the sole owner of approval and navigation",
    );
  }
});

test("the reviewed mock draft crosses through device storage, not the flow", () => {
  // The hand-off belongs to the parent: the flow reports the draft, and the
  // view stores it and navigates. Keeping the write out of `log-mock-flow.tsx`
  // is what stops the tool growing a second navigation path.
  assert.ok(
    !/localStorage|writeMockHandoff|sessionStorage/.test(mock),
    "the tool never touches storage itself",
  );
  assert.match(
    parent,
    /writeMockHandoff\(draft\)/,
    "the view stores the reviewed draft before it navigates",
  );
  assert.match(
    parent,
    /import \{ writeMockHandoff \} from "@\/features\/ai\/mock-handoff"/,
    "through the one hand-off module",
  );
  assert.ok(!/requestMockPrefill/.test(parent), "the in-memory store hand-off is retired");
  // Order matters: store first, then clean the mode, then navigate.
  const handoff = parent.slice(parent.indexOf("onLogMock={(draft) => {"));
  const writeAt = handoff.indexOf("writeMockHandoff(draft)");
  const navigateAt = handoff.indexOf('router.push("/add")');
  assert.ok(writeAt >= 0 && navigateAt > writeAt, "the write precedes the push");
});

test("the page-side hand-off is read once and cleared only after the merge", () => {
  const addRoute = code(source("src/app/(workspace)/add/_add/add-route.tsx"));
  assert.match(
    addRoute,
    /import \{ clearMockHandoff, readMockHandoff \} from "@\/features\/ai\/mock-handoff"/,
    "the page reads the same module the view wrote",
  );
  assert.match(
    addRoute,
    /useState\(\(\) => readMockHandoff\(\)\)/,
    "the draft is read once, in a lazy initializer",
  );
  assert.match(addRoute, /prefill=\{prefill\}/, "and handed to the form");
  assert.match(
    addRoute,
    /onConsumePrefill=\{clearMockHandoff\}/,
    "cleared only through the form's applied callback",
  );
  assert.ok(!/useUiStore|mockPrefill/.test(addRoute), "the Zustand prefill path is gone");
});

test("both tool runs show a live reasoning trace and server stage checkpoints", () => {
  for (const [name, flow] of [
    ["todos", todos],
    ["mock", mock],
  ] as const) {
    assert.match(
      flow,
      /onReasoning: \(text\) => \{[\s\S]{0,140}?reasoningRef\.current \+= text;[\s\S]{0,140}?setReasoning\(reasoningRef\.current\);/,
      `${name} accumulates reasoning deltas in run order`,
    );
    assert.match(flow, /onStage: \(stage\) =>/, `${name} consumes real stage checkpoints`);
    assert.match(flow, /stagePlanFor\(\s*"(?:todos|mock)",\s*stages,/);
    assert.match(flow, /stagesRef\.current\.includes\(stage\.id\)/);
    assert.match(flow, /stagesRef\.current = \[\.\.\.stagesRef\.current, stage\.id\]/);
    assert.match(flow, /<ThinkingTrace/, `${name} renders the trace`);
    assert.match(flow, /steps=\{reasoningSteps\(reasoning\)\}/, `${name} turns the text into rows`);
    // A run that settles keeps its trace, so the reader can still open it.
    assert.match(
      flow,
      /status=\{busy \? "running" : (?:aiFailed|genFailed) \? "error" : "done"\}/,
      `${name} reports running/done/error rather than only rendering mid-run`,
    );
  }
  assert.match(analysisFlow, /onStage: \(stage\) =>/);
  assert.match(analysisFlow, /stagePlanFor\("analyse", stages/);
});

test("the extraction review edits through house controls, never raw fields", () => {
  const review = code(source("src/features/attempts/client/extraction-review.tsx"));
  // One surface for every control: raw inputs/selects/labels would each
  // re-implement the focus ring, hint, error and shake by hand.
  for (const raw of ["<input", "<select", "<textarea", "<label", "<details"]) {
    assert.ok(!review.includes(raw), `extraction review uses no ${raw}`);
  }
  assert.match(review, /import \{ Input \} from "@\/components\/ui\/input"/);
  assert.match(review, /import \{ Select \} from "@\/components\/ui\/select"/);
  assert.match(review, /import \{ Collapsible \} from "@\/components\/ui\/collapsible"/);
  assert.match(review, /import \{ Badge \} from "@\/components\/ui\/badge"/);
  // Wrapping a control that already owns its Field double-labels it and points
  // the outer <label> at an id the inner input never receives.
  assert.ok(
    !/<Field\s[\s\S]{0,400}?<(?:Input|Select)\b/.test(review),
    "no control is wrapped in a second Field",
  );
  assert.ok(!/text-danger\b/.test(review), "tokens, not stale utility names");
  assert.ok(!/tabular(?!-nums)/.test(review), "tabular-nums, not a bare class");
});

test("an idle tool never paints an empty card, and each mode has its own first screen", () => {
  const empty = code(source("src/app/(workspace)/ask/_ask/ask-empty-state.tsx"));

  // Both engines render null until a run reports something, which leaves the
  // card childless. `empty:` collapses that card, so entering Todo or Mock on a
  // fresh transcript shows the mode's first screen instead of a blank strip.
  assert.match(
    parent,
    /className="min-w-0 \[&:has\(>div:empty\)\]:hidden"/,
    "the unboxed transcript item collapses while its panel has nothing to say",
  );

  // Every mode splits its explanation around the same centered composer.
  assert.match(
    parent,
    /\{mode === "chat" \? \([\s\S]{0,500}?<AskEmptyState[\s\S]{0,700}?: mode === "todos" \? \([\s\S]{0,200}?<TodoWorkspace part="lead" \/>[\s\S]{0,200}?<MockWorkspace visionEnabled=\{visionEnabled\} part="lead" \/>/,
    "an empty transcript puts each mode's explanation above the shared field",
  );
  assert.match(
    parent,
    /part="support"/,
    "starter prompts and tool guidance render below the shared field",
  );
  assert.match(
    parent,
    /data-conversation=\{hasConversation \? "active" : "empty"\}/,
    "the one composer surface changes between centered and docked layouts",
  );

  // The two tool screens explain, and hold no control of their own: the field,
  // the window pill and the clip all belong to the composer below them.
  const todoStart = empty.indexOf("export function TodoWorkspace(");
  const mockStart = empty.indexOf("export function MockWorkspace(");
  assert.ok(todoStart > 0 && mockStart > todoStart, "both workspaces are exported");
  for (const [name, body] of [
    ["Todo", empty.slice(todoStart, mockStart)],
    ["Mock", empty.slice(mockStart)],
  ] as const) {
    assert.ok(
      !/onClick|<button|<a\b|href=|api\(|router/.test(body),
      `${name}'s first screen writes nothing and navigates nowhere`,
    );
    assert.match(body, /<Stages steps=\{/, `${name} lists its stages in order`);
    assert.match(body, /<Facts\b/, `${name} closes on the facts that matter`);
  }
  // Screenshots are the one fact that follows the provider's vision gate.
  assert.match(
    empty,
    /visionEnabled\s*\?\s*`Screenshots on — up to \$\{MAX_ATTACHED_IMAGES\}`\s*:\s*"Screenshots off — paste the text instead"/,
    "Mock says whether screenshots are available instead of promising them",
  );
  // Analyse has its own first screen and no composer-duplicating control.
  assert.match(empty, /export function AnalysisWorkspace\(/);
  const analysisStart = empty.indexOf("export function AnalysisWorkspace(");
  const analysisBody = empty.slice(analysisStart);
  assert.ok(!/onClick|<button|<a\b|href=|api\(|router/.test(analysisBody));
  assert.match(analysisBody, /<Stages steps=\{ANALYSIS_STEPS\}/);
  assert.match(analysisBody, /<Facts label="What this mode does" facts=\{ANALYSIS_FACTS\}/);
  assert.match(parent, /mode === "analyse"\s*\?\s*\(\s*<AnalysisWorkspace part="lead" \/>/);
  assert.match(parent, /mode === "analyse"\s*\?\s*\(\s*<AnalysisWorkspace part="support" \/>/);
});

test("Analyse Mocks is a read-only transcript run that hands suggestions to Plan Todo review", () => {
  assert.match(
    parent,
    /const \[analysisRun, setAnalysisRun\] = React\.useState<MockAnalysisRun \| null>\(null\)/,
  );
  assert.match(
    parent,
    /const \[analysisWindow, setAnalysisWindow\] = React\.useState<MockAnalysisWindow>/,
  );
  assert.match(
    parent,
    /<AnalysisDataPicker[\s\S]{0,250}?value=\{analysisWindow\}[\s\S]{0,250}?onValueChange=\{setAnalysisWindow\}[\s\S]{0,250}?open=\{analysisScopeOpen\}/,
  );
  assert.match(parent, /mode === "analyse" \? \(\s*<AnalysisDataPicker/);
  assert.match(parent, /mode === "analyse" \? \(\s*<AnalyseToolPanel/);
  assert.match(parent, /onReviewTodos=\{reviewAnalysisTodos\}/);
  assert.match(
    parent,
    /setToolSuggestions\(suggestions\.map\(analysisTodoSuggestionToTaskSuggestion\)\)/,
  );
  assert.match(parent, /setMode\("todos"\)/);
  assert.match(parent, /analysisRun !== null/);
  assert.match(
    parent,
    /mode === "analyse"\s*\?\s*\(analysisRun\?\.id \?\? restoredTool\?\.id \?\? lastUser\?\.id\)/,
  );
  assert.match(parent, /mode === "todos" \|\| mode === "analyse" \? undefined/);
  assert.match(parent, /mode === "todos" \|\| mode === "analyse"\s*\?\s*undefined/);
  assert.match(analysisFlow, /startAiRun\(\s*"\/api\/ai\/analyse"/);
  assert.match(analysisFlow, /\{ prompt: next\.prompt, window: next\.window \}/);
  assert.match(analysisFlow, /mockAnalysisResultSchema\.parse\(streamedResult\)/);
  assert.match(analysisFlow, /onBusyChange\(busy\)/);
  assert.match(analysisFlow, /abortRef\.current\?\.abort\(\)/);
  assert.match(analysisFlow, /onReviewTodos=\{onReviewTodos\}/);
  for (const forbidden of [
    /api\("\/api\/todos\/apply"/,
    /api\("\/api\/mock-attempts"/,
    /method:\s*"(?:PUT|PATCH|DELETE)"/,
    /localStorage|sessionStorage/,
    /overflow-y-auto/,
  ]) {
    assert.ok(!forbidden.test(analysisFlow), `analysis flow must not contain ${forbidden}`);
    assert.ok(!forbidden.test(picker), `analysis picker must not contain ${forbidden}`);
  }
  assert.match(picker, /role="radiogroup"/);
  assert.match(picker, /MOCK_ANALYSIS_WINDOWS\.map/);
  assert.match(picker, /Active exam and tier only\. Names, notes and IDs are never sent/);
});

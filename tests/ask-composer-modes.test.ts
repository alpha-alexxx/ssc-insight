import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/**
 * Contract for the /ask composer's three modes.
 *
 * Every assertion names a defect the old build had, so a later edit cannot
 * quietly bring one back:
 *
 *   1. Picking Todos or Mock opened a centered Dialog, so the composer — the
 *      thing you were typing in — vanished behind a modal. A later pass folded
 *      a tool panel into the composer instead, which still took the field and
 *      the Send button away; one field now serves every mode.
 *   2. Chat took no attachments at all: the paperclip did not exist and
 *      `send()` was called with two arguments, so a screenshot could never
 *      ride with a question even though the route accepts two.
 *   3. Todos (a planning tool) offered a paperclip that did nothing.
 *   4. Mock carried its own textarea, its own attach button and a rule-based
 *      parser picker, so one screenshot could be attached in two places and two
 *      readings of one scorecard could disagree. It is the AI panel only.
 *   5. Switching tools threw an unapplied draft away without asking.
 *   6. A long generation showed a bare spinner: no phase, no timer, no cancel.
 *   7. A missing date was a warning paragraph instead of a question you answer.
 *   8. Todos asked the person to choose a priority and a status for every run,
 *      on top of a date range: the model picks a new todo's priority and a new
 *      todo is always a to-do, so the date window is the only input control.
 */

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

/** Strip line comments so prose about a pattern cannot satisfy an assertion. */
function code(text: string) {
  return text
    .split("\n")
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join("\n");
}

const view = code(source("src/app/(workspace)/ask/_ask/ask-view.tsx"));
const panels = code(source("src/app/(workspace)/ask/_ask/ask-tool-panels.tsx"));
const composer = code(source("src/components/prompt-composer.tsx"));
const todos = code(source("src/components/shared/tasks/ai-composer.tsx"));
const mock = code(source("src/components/shared/ai/log-mock-flow.tsx"));
const answer = code(source("src/app/(workspace)/ask/_ask/ask-message.tsx"));
const rewrite = code(source("src/app/api/ai/rewrite/route.ts"));

test("one composer, one field, one Send, for every mode", () => {
  // The field is never swapped for a tool: a mode adds a `leading` row above
  // it and reports its run in the transcript.
  assert.match(composer, /leading\?: React\.ReactNode/, "the composer takes a leading slot");
  assert.equal(
    (composer.match(/\{toolbar \? \(/g) ?? []).length,
    1,
    "the composer renders one toolbar and moves that element responsively",
  );
  assert.match(composer, /@container relative/, "the composer adapts to its own width");
  assert.match(composer, /@\[30rem\]:row-start-1/, "a narrow toolbar moves above the field");
  assert.ok(
    !/panel\?: React\.ReactNode/.test(composer),
    "no tool panel slot: it replaced the field",
  );
  assert.ok(!/\bhasPanel\b/.test(composer), "the panel's guards left with it");
  assert.ok(!/\bStage\b/.test(composer), "the panel's fold is gone");
  assert.match(view, /value=\{text\}/, "the view owns the one field's value");
  assert.match(view, /toolbar=\{modeChips\}/, "the view feeds the toolbar slot");
  assert.match(view, /leading=\{todoWindowSlot\}/, "a mode's own controls ride `leading`");
  assert.equal(
    (view.match(/<PromptComposer/g) ?? []).length,
    1,
    "the page renders exactly one composer",
  );
  assert.ok(!/panel=\{panel\}/.test(view), "no mode takes the field away");
  assert.ok(!/onSubmit=\{\(text\) => void send\(text\)\}/.test(view), "the submit seam is shared");
  assert.ok(!/<Dialog/.test(view), "no mode tool opens a dialog");
  assert.ok(!/toolSheet/.test(view), "the dialog's open state is gone");
});

test("the mode switch is Hairline's LiquidTabs in the composer's toolbar", () => {
  assert.match(
    view,
    /import \{ LiquidTabs \} from "@\/components\/liquid-tabs"/,
    "the mode control is the house LiquidTabs strip",
  );
  assert.match(
    view,
    /<LiquidTabs[\s\S]{0,200}?label="Assistant mode"/,
    "the strip is the labelled mode row",
  );
  assert.match(view, /<LiquidTabs[\s\S]{0,80}?size="md"/, "the strip keeps its native 40px size");
  assert.doesNotMatch(
    view,
    /className="[^"]*\[&_\[role='tab'\]\]:h-/,
    "the Ask layout does not reach into the tab component to change its height",
  );
  assert.match(view, /label: on \? item\.label : null/, "only the active tab shows its name");
  assert.match(view, /ariaLabel: item\.label/, "an icon-only tab keeps its accessible name");
  assert.match(
    view,
    /icon: <ModeIcon size=\{16\} active=\{on\} \/>/,
    "the active tab's icon fills in",
  );
  assert.match(
    view,
    /onValueChange=\{\(next\) => requestModeChange\(next as ComposerMode\)\}/,
    "picking a mode asks the seam before it switches",
  );
  assert.match(view, /const requestModeChange = /, "a mode change goes through one seam");
  assert.ok(!/ModeSwitcher/.test(view), "the pill-throw switcher is retired on this surface");
  assert.ok(!/ModelPicker/.test(view), "no model picker joins the row");
  assert.ok(!/PillSelect/.test(view), "the house select pill is gone");
  // The old toolbar wrapped; the rebuilt one must not.
  assert.ok(!/flex w-full min-w-0 flex-wrap/.test(view), "the toolbar never wraps to a second row");
});

test("Chat sends attachments; Mock reads them; Todos takes no files", () => {
  // Chat: the paperclip exists and the images ride on the turn.
  assert.match(
    view,
    /mode === "todos"\s*\?\s*undefined\s*:\s*\(files\) => void acceptFiles\(files\)/,
    "only Todos is denied a file handler",
  );
  assert.match(
    view,
    /accept="image\/png,image\/jpeg,image\/webp"/,
    "the accepted formats are the ones the server carries",
  );
  assert.match(
    view,
    /readyImages\.length \? readyImages : undefined/,
    "the images ride with the turn, or are omitted entirely",
  );
  assert.match(
    view,
    /allowEmpty=\{[\s\S]{0,100}?mode !== "todos"[\s\S]{0,150}?readyImages\.length \+ readyImageIds\.length > 0/s,
    "inline and cloud images can send outside Todos",
  );
  // The chips are the Hairline attachment chip, not a bespoke row.
  assert.match(view, /import \{ AttachmentChip \} from "@\/components\/attachment-chip"/);
  assert.match(view, /<AttachmentChip/, "selected files render as Hairline chips");
  assert.match(view, /attachments=\{attachmentsSlot\}/, "and ride the composer slot");
  // Todos: no handler, so the composer renders no paperclip, no paste, no drop.
  assert.match(
    composer,
    /\{onFilesSelected && \(/,
    "the paperclip only exists when a mode hands over a file handler",
  );
  // Mock: the same list is the run's screenshots — one place to attach.
  assert.match(view, /images: readyImages,/, "the mock run reads the composer's images");
  assert.match(panels, /run=\{run\}/, "the panel is handed the run, not a file picker");
});

test("Todo's input adds a date window and nothing else; Mock adds nothing", () => {
  // The one control a mode may add above the shared field.
  assert.match(
    view,
    /id="todo-window-label"[\s\S]{0,1400}?placeholder="Pick a window"/,
    "the Todo window pill is the only Todo input control",
  );
  assert.match(
    view,
    /aria-labelledby="todo-window-label"/,
    "and the pill carries the visible label as its group name",
  );
  assert.match(view, /presets=\{PLANNING_DATE_PRESETS\}/, "it offers the planning presets");
  assert.ok(!/label="Default priority"/.test(todos), "the priority default select is gone");
  assert.ok(!/label="Default status"/.test(todos), "the status default select is gone");
  assert.ok(!/priority: defaultPriority/.test(todos), "the model picks a new todo's priority");
  assert.match(
    todos,
    /status: "todo" as TaskDraft\["status"\]/,
    "a new todo always starts as a to-do",
  );
  assert.match(todos, /if \(panel\) \{/, "the panel variant renders the run, not a form");
  assert.ok(!/id="ai-todo-prompt"/.test(panels), "the panel owns no prompt field of its own");
  // Mock is the AI panel only.
  assert.match(mock, /"\/api\/ai\/extract"/, "the extraction still goes through the route");
  assert.ok(!/Attach screenshot/.test(mock), "no second attach control");
  assert.ok(!/type="file"/.test(mock), "no hidden file input");
  assert.ok(!/label="Parser"/.test(mock), "no parser picker");
  assert.ok(!/Standard parser/.test(mock), "no rule-based fallback");
  assert.ok(!/<Textarea/.test(mock), "no field of its own");
  assert.match(mock, /phases=\{\["Reading the report", "Arranging the scores"\]\}/);
});

test("switching away from unapplied work asks in place, with the ApprovalCard", () => {
  assert.match(view, /if \(toolDirty\) \{\s*setPendingMode\(next\);/, "the switch is held");
  assert.match(view, /import \{ ApprovalCard \} from "@\/components\/approval-card"/);
  assert.match(view, /<ApprovalCard/, "the confirmation is the Hairline approval card");
  assert.match(view, /approveLabel="Discard"/, "Discard is the sensitive action");
  assert.match(view, /denyLabel="Keep editing"/, "and the safe path keeps the draft");
  assert.match(view, /\n\s+destructive\n/, "Approve is marked destructive");
  assert.ok(!/Discard this unapplied draft\?<\/p>/.test(view), "the old footer sentence is gone");
});

test("a tool's output renders in the transcript, never over the field", () => {
  assert.match(view, /const toolSurface =/, "the run output is a transcript item");
  assert.match(
    view,
    /aria-label=\{`\$\{activeMode\.label\} tool`\}/,
    "it is named for the mode that produced it",
  );
  assert.match(
    view,
    /className="min-w-0 rounded-xl bg-card\/70 p-3 shadow-\[inset_0_0_0_1px_var\(--border\)\] empty:hidden sm:p-3\.5"/,
    "and reads as one card in the conversation column",
  );
  assert.match(view, /followKey=\{[\s\S]{0,200}?todoRun\?\.id/, "the transcript follows the run");
});

test("the agent lifecycle parts are fed live state, not decoration", () => {
  // A missing date is a question with answers, not a warning paragraph.
  assert.match(todos, /import \{ ClarifyingQuestion \}/);
  assert.match(todos, /<ClarifyingQuestion/, "the model asks; the options answer");
  assert.match(todos, /onAnswer=\{\(chosen\) => \{/, "picking a range re-asks");
  assert.match(todos, /skippedText="Using today"/, "skipping states the default it uses");
  assert.match(
    todos,
    /onRangeChange/,
    "a window picked in the tool reports back to the composer's pill",
  );
  // A long generation is a timed, cancellable progress card.
  assert.match(todos, /import \{ TaskProgress \}/);
  assert.match(todos, /phases=\{\["Reading your request", "Drafting changes"\]\}/);
  assert.match(todos, /startedAt=\{startedAt \?\? undefined\}/, "the timer is a real start time");
  assert.match(
    todos,
    /onCancel=\{[\s\S]{0,80}abortRef\.current\?\.abort\(\)/,
    "Cancel aborts the request",
  );
  assert.match(mock, /<TaskProgress/, "the extraction reports real phases too");
  // The proposal is a plan; the applied receipt is the same plan, settled.
  assert.match(todos, /<Plan/, "the ledger summarises the proposal as a plan");
  assert.match(todos, /title="Proposed changes"/);
  assert.match(view, /title="Applied to My Tasks"/, "and the transcript shows what landed");
  assert.match(view, /appliedPlan\.tasks/, "fed the labels the tool applied");
});

test("a run is one object the host submits and can abort", () => {
  assert.match(todos, /export type TodoToolRun = \{/, "the todo run type is exported");
  assert.match(todos, /run\?: TodoToolRun \| null/, "the engine takes a run");
  assert.match(todos, /signal\?: AbortSignal/, "with the host's abort signal");
  assert.match(todos, /onBusyChange\?: \(busy: boolean\) => void/, "and reports its busy state");
  assert.match(mock, /export type MockToolRun = \{/, "the mock run type is exported");
  assert.match(mock, /run\?: MockToolRun \| null/);
  assert.match(mock, /signal\?: AbortSignal/);
  // The host owns Stop: it aborts the controller the run carries.
  assert.match(view, /toolAbort\.current = controller/, "the view creates the run's abort");
  assert.match(view, /toolBusy[\s\S]{0,120}?toolAbort\.current\?\.abort\(\)/, "and Stop aborts it");
});

test("selection actions rewrite one passage through a real route", () => {
  assert.match(answer, /import \{\s+SelectionActions,/, "the answer imports the selection pill");
  assert.match(
    answer,
    /onValueChange=\{\(next\) => ai\.chat\.updateAnswer\(/,
    "Keep is a real edit",
  );
  assert.match(answer, /const proseOnly = /, "offered where the answer is one prose block");
  assert.match(rewrite, /resolveAiConfig/, "the route resolves the per-user config");
  assert.match(rewrite, /feature: "chat"/, "it books the chat feature, no new enum value");
  assert.match(rewrite, /ROUTE_AI_DEADLINE_MS/, "it owns a deadline under maxDuration");
  assert.match(rewrite, /classifyDeadlineError/, "and classifies a deadline apart from an abort");
  assert.match(rewrite, /await readBody\(request, 64 \* 1024\)/, "the body is bounded");
  assert.match(rewrite, /return ok\(\{ text \}\)/, "one passage comes back");
  assert.ok(
    !/prisma|repository|database\(\)/.test(rewrite),
    "a rewrite never touches the database",
  );
});

test("the transcript receipt never claims a write the server did not confirm", () => {
  // onApplied fires after invalidateTodos, and the view only then shows a plan.
  const apply = todos.match(/async function apply\(\) \{([\s\S]*?)\n  \}/)?.[1] ?? "";
  assert.ok(
    apply.indexOf("await invalidateTodos()") < apply.indexOf("onApplied?.("),
    "the receipt follows server success",
  );
  assert.match(view, /onApplied=\{\(count, labels\) => \{/, "labels come from the tool");
  assert.ok(!/api\/todos\/apply/.test(view), "the view never writes todo operations itself");
});

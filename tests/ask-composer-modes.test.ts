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
 *   6. A long generation showed a bare spinner: no live plan, no retry, no cancel.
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
const schedule = code(source("src/app/(workspace)/ask/_ask/todo-schedule-picker.tsx"));
const panels = code(source("src/app/(workspace)/ask/_ask/ask-tool-panels.tsx"));
const composer = code(source("src/features/ai/client/prompt-composer.tsx"));
const corner = code(source("src/app/(workspace)/ask/_ask/tool-corner-tab.tsx"));
const attachmentTray = code(source("src/app/(workspace)/ask/_ask/attachment-tray.tsx"));
const rangePicker = code(source("src/components/ui/date-range-picker.tsx"));
const todos = code(source("src/features/tasks/client/ai-composer.tsx"));
const mock = code(source("src/features/ai/client/log-mock-flow.tsx"));
const analysisFlow = code(source("src/features/ai/client/mock-analysis-flow.tsx"));
const toolStages = code(source("src/features/ai/tool-stages.ts"));
const answer = code(source("src/app/(workspace)/ask/_ask/ask-message.tsx"));
const rewrite = code(source("src/app/api/ai/rewrite/route.ts"));
const datePicker = code(source("src/components/ui/date-picker.tsx"));
const floating = code(source("src/components/ui/floating.ts"));

test("one composer, one field, one Send, for every mode", () => {
  // The field is never swapped for a tool: a command adds a removable chip and
  // reports its run in the transcript.
  assert.doesNotMatch(composer, /\bcontrols\?:/, "the retired tool-controls slot must not return");
  assert.match(
    composer,
    /rightAction\?: React\.ReactNode/,
    "tool scope joins the right Send action",
  );
  assert.doesNotMatch(composer, /\bleading\?:/, "the old leading slot is gone");
  assert.doesNotMatch(composer, /\btoolbar\?:/, "the old responsive toolbar hack is gone");
  assert.match(composer, /commands\?: readonly PromptComposerCommand\[\]/);
  assert.match(composer, /contextChip\?: PromptComposerContextChip/);
  assert.match(
    composer,
    /label: searchableMenu \? "Composer tools" : "Cloud files"/,
    "the command button opens the shared tools menu",
  );
  assert.doesNotMatch(composer, /absolute right-related top-related/, "Expand leaves the field");
  assert.ok(
    composer.indexOf("aria-label={expanded ?") < composer.indexOf("{rightAction}"),
    "the shared utilities stay left of the Send control",
  );
  assert.doesNotMatch(
    composer,
    /pr-11 pointer-coarse:pr-14/,
    "the textarea reclaims the old top-right control's padding",
  );
  assert.match(
    composer,
    /px-related pb-related pt-attached/,
    "the bottom row uses compact shared spacing",
  );
  assert.match(composer, /@container relative/, "the composer adapts to its own width");
  assert.ok(
    !/panel\?: React\.ReactNode/.test(composer),
    "no tool panel slot: it replaced the field",
  );
  assert.ok(!/\bhasPanel\b/.test(composer), "the panel's guards left with it");
  assert.ok(!/\bStage\b/.test(composer), "the panel's fold is gone");
  assert.match(view, /value=\{text\}/, "the view owns the one field's value");
  assert.match(
    composer,
    /rightAction\?: React\.ReactNode/,
    "tool scope joins the right Send action",
  );
  assert.match(
    view,
    /rightAction=\{composerRightAction\}/,
    "the view supplies its typed right action",
  );
  assert.doesNotMatch(
    view,
    /controls=\{composerControls\}/,
    "the old left tool-control slot is retired",
  );
  assert.match(view, /commands=\{composerCommands\}/, "the composer receives its slash tools");
  assert.match(view, /contextChip=\{contextChip\}/, "the active tool rides as a removable chip");
  assert.match(
    view,
    /placeholder=\{ASK_COMPOSER_PLACEHOLDER\}/,
    "one guide placeholder serves every tool",
  );
  assert.match(view, /Ask the agent, \/ for commands, @ for files/);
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

test("Expand appears only after the twentieth word", () => {
  assert.match(
    composer,
    /function countDraftWords\(text: string\): number \{\s*return text\.trim\(\)\.split\(\/\\s\+\/\)\.filter\(Boolean\)\.length/,
    "whitespace-separated draft words are counted, not placeholders or attachments",
  );
  assert.match(composer, /const wordCount = countDraftWords\(text\)/);
  assert.match(composer, /const expandVisible = expandable && wordCount > 20/);
  assert.match(composer, /\{expandVisible && \(\s*<IconDriveButton/);
  assert.match(composer, /if \(countDraftWords\(next\) <= 20\) setExpanded\(false\)/);
  assert.match(
    composer,
    /const nextHeight = isExpanded \? maximum : Math\.min\(naturalHeight, maximum\)/,
    "losing eligibility also collapses the field on a controlled-value update",
  );
  assert.match(composer, /data-expanded=\{isExpanded \? "true" : undefined\}/);
});

test("tools are summoned with slash commands and removed with their chips", () => {
  assert.doesNotMatch(view, /LiquidTabs/, "the tool tabs are retired");
  assert.match(view, /label: "Plan Todo"/);
  assert.match(view, /label: "Add Mock"/);
  assert.match(view, /label: "Analyse Mocks"/);
  assert.doesNotMatch(view, /Review Mock/);
  assert.match(view, /commands=\{composerCommands\}/);
  assert.match(view, /contextChip=\{contextChip\}/);
  assert.match(composer, /commandMatch\?\.trigger === "\/"/);
  assert.match(view, /renderToolCorner=\{\(tool\) =>/, "the route renders the actual tool tab");
  assert.match(
    corner,
    /aria-label=\{`Remove \$\{label\} tool`\}/,
    "Remove belongs to the corner tab, with its real tool label",
  );
  assert.match(
    corner,
    /aria-label=\{`Open \$\{label\} tool options`\}/,
    "the primary tab opens tool options independently of Remove",
  );
  assert.match(view, /onRemove: \(\) => requestModeChange\("chat"\)/);
  assert.match(
    view,
    /onSelect: \(\) => requestModeChange\("todos"\)/,
    "picking Plan Todo asks the one mode seam before switching",
  );
  assert.match(
    view,
    /id: "add-mock"[\s\S]{0,500}?onSelect: \(\) => requestModeChange\("mock"\)/,
    "Add Mock uses the same mode seam",
  );
  assert.match(
    view,
    /id: "analyse-mocks"[\s\S]{0,700}?onSelect: \(\) => requestModeChange\("analyse"\)/,
    "Analyse Mocks uses the same mode seam",
  );
  assert.match(view, /const requestModeChange = /, "a mode change goes through one seam");
});

test("Chat sends attachments; Mock reads them; Todos takes no files", () => {
  // Chat: the paperclip exists and the images ride on the turn.
  assert.match(
    view,
    /mode === "todos" \|\| mode === "analyse"\s*\?\s*undefined\s*:\s*\(files\) => void acceptFiles\(files\)/,
    "Todo and Analyse are denied a file handler; Chat and Mock keep it",
  );
  assert.match(
    view,
    /accept=\{CHAT_ATTACHMENT_ACCEPT\}/,
    "the accepted formats are the ones the server carries",
  );
  assert.match(
    view,
    /readyImages\.length \? readyImages : undefined/,
    "the images ride with the turn, or are omitted entirely",
  );
  assert.match(
    view,
    /allowEmpty=\{[\s\S]{0,100}?mode === "analyse"[\s\S]{0,160}?mode !== "todos"[\s\S]{0,150}?readyImages\.length \+ readyImageIds\.length \+ readyCloudDocumentIds\.length > 0/s,
    "Analyse sends with an optional empty focus field; other non-Todo modes can send images or inline-readable cloud documents",
  );
  // The chips are the Hairline attachment chip, not a bespoke row.
  assert.match(view, /import \{ AttachmentChip \} from "@\/components\/ui\/attachment-chip"/);
  assert.match(view, /<AttachmentChip/, "selected files render as Hairline chips");
  assert.match(view, /attachments=\{attachmentsSlot\}/, "and ride the composer slot");
  // Todos renders no file control at all. Other unavailable-file states retain
  // their useful disabled button and explanation.
  assert.doesNotMatch(
    view,
    /filesDisabledReason=/,
    "Plan Todo receives no unavailable-file reason",
  );
  assert.match(
    composer,
    /fileControlVisible = Boolean\(onFilesSelected \|\| filesDisabledReason\)/,
  );
  assert.match(composer, /fileControlUnavailable \? \(/);
  assert.match(
    composer,
    /aria-disabled="true"/,
    "other unavailable attachment states retain their explanation",
  );
  assert.match(composer, /<Icon name="paperclip"/, "the attachment trigger uses a paperclip");
  assert.match(composer, /id="ask-add-attachments"/, "the paperclip owns the tray disclosure");
  assert.match(
    composer,
    /aria-controls=\{trayOpen \? trayId : undefined\}/,
    "the disclosure names its real tray",
  );
  assert.match(composer, /aria-label="Attachment sources"/);
  assert.match(composer, /\{attachmentTray\}/);
  assert.match(
    view,
    /attachmentTray=\{\s*mode === "todos" \|\| mode === "analyse" \? undefined : \(/,
    "Todo and Analyse remain attachment-free while the other modes use the direct tray",
  );
  assert.doesNotMatch(
    attachmentTray,
    /useCloudFiles|CloudFileManager|useUploadSurface|presentation="recent"/,
    "the tray no longer fetches or lists recent cloud files inline",
  );
  assert.doesNotMatch(
    attachmentTray,
    /onAdd|preparedCloudIds|\.slice\(0, 3\)|\$\{selectedFiles\.length\} selected files/,
    "no inline cloud selection or preparation plumbing remains in the tray",
  );
  assert.match(
    attachmentTray,
    /label="Upload files"[\s\S]*?aria-label="Cloud files"/,
    "only the two source chips remain, in one row",
  );
  const tray = view.match(/<AttachmentTray([\s\S]{0,1100}?)\/>/);
  assert.ok(tray, "the quick-selection tray is mounted at the real Composer seam");
  assert.match(
    tray[1],
    /onOpenCloud=\{storageEnabled \? \(\) => setCloudPickerOpen\(true\) : undefined\}/,
    "Cloud files opens the full picker instead of an inline recent list",
  );
  assert.match(tray[1], /onFilesSelected=\{\(files\) => void acceptFiles\(files\)\}/);
  assert.doesNotMatch(tray[1], /onAdd=|preparedCloudIds=/);
  assert.doesNotMatch(view, /const preparedCloudIds =/);
  assert.match(view, /status: "processing" as const/, "preparation is pending before completion");
  assert.match(
    view,
    /status: failure \? \("error" as const\) : \("ready" as const\)/,
    "per-file failures retain their truthful error state",
  );
  assert.match(
    view,
    /<CloudPickerSheet[\s\S]{0,180}?onAdd=\{addCloudFiles\}/,
    "the original full picker retains the same preparation seam",
  );
  // Mock: the same list is the run's screenshots — one place to attach.
  assert.match(view, /images: readyImages,/, "the mock run reads the composer's images");
  assert.match(panels, /run=\{run\}/, "the panel is handed the run, not a file picker");
});

test("Plan Todo schedules only draft dates; Mock adds no composer fields", () => {
  assert.match(schedule, /placeholder="Plan dates"/, "the date picker uses a short placeholder");
  assert.match(schedule, /rounded-full/, "the calendar matches the composer's circular icons");
  assert.match(
    schedule,
    /h-7\b[\s\S]{0,150}?rounded-full/,
    "the date selector keeps a 28px visual height",
  );
  assert.match(
    schedule,
    /pointer-coarse:after:-inset-2/,
    "Calendar retains its independent 44px touch area",
  );
  assert.match(view, /<TodoSchedulePicker/);
  assert.match(
    view,
    /<TodoSchedulePicker\s+value=\{todoWindow\}\s+onValueChange=\{setTodoWindow\}\s+disabled=\{toolBusy\}\s+open=\{todoScopeOpen\}/,
    "the real picker shares the draft dates and controlled corner-tab visibility",
  );
  assert.match(view, /onOpenChange=\{setTodoScopeOpen\}/);
  assert.match(schedule, /onOpenChange=\{handleOpenChange\}/);
  assert.match(
    rangePicker,
    /triggerRef\.current\?\.focus\(\)/,
    "the mounted scheduling selector retains its native focus return",
  );
  assert.match(view, /rightAction=\{composerRightAction\}/);
  assert.doesNotMatch(view, /Todo window/, "no extra label is rendered beside the date picker");
  assert.doesNotMatch(schedule, /id="todo-window-label"/);
  assert.match(schedule, /presets=\{PLANNING_DATE_PRESETS\}/, "it offers the planning presets");
  assert.doesNotMatch(view, /MockReviewSetupFields/, "mock setup fields leave the composer");
  assert.match(mock, /MockReviewSetupFields/, "the AI draft dialog owns mock details");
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
  assert.match(mock, /stagePlanFor\("mock", stages/, "the extraction is a live plan");
  assert.match(toolStages, /Reading the scorecard/);
  assert.match(toolStages, /Matching subjects and marks/);
});

test("switching away from unapplied work asks in place, with the ApprovalCard", () => {
  assert.match(view, /if \(toolDirty\) \{\s*setPendingMode\(next\);/, "the switch is held");
  assert.match(view, /import \{ ApprovalCard \} from "@\/components\/ui\/approval-card"/);
  assert.match(
    source("src/components/ui/approval-card.tsx"),
    /^\/\/ Hairline UI · approval-card · MIT License/,
  );
  assert.match(
    source("src/components/ui/clarifying-question.tsx"),
    /^\/\/ Hairline UI · clarifying-question · MIT License/,
  );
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
    /className="min-w-0 \[&:has\(>div:empty\)\]:hidden"/,
    "the transcript item stays unboxed like Chat and collapses when its panel is idle",
  );
  assert.match(view, /followKey=\{[\s\S]{0,200}?todoRun\?\.id/, "the transcript follows the run");
});

test("the agent lifecycle parts are fed live state, not decoration", () => {
  // A missing date is a question with answers, not a warning paragraph.
  assert.match(
    todos,
    /import \{ ClarifyingQuestion \} from "@\/components\/ui\/clarifying-question"/,
    "the Todo run uses the Hairline clarifying question",
  );
  assert.match(todos, /<ClarifyingQuestion/, "the model asks; the options answer");
  assert.match(todos, /onAnswer=\{answer\}/, "the question receives the live answer handler");
  assert.match(
    todos,
    /const answer = \(chosen: \{ ids: string\[\] \}\) => \{[\s\S]{0,600}?void generate\(\{ date: nextDate, endDate: nextEnd \}\);/,
    "picking a range re-asks with the chosen window",
  );
  assert.match(todos, /skippedText="Using today"/, "skipping states the default it uses");
  assert.match(
    todos,
    /onRangeChange/,
    "a window picked in the tool reports back to the composer's pill",
  );
  // A long generation is a live Hairline Plan, never a progress stepper.
  assert.match(todos, /import \{ Plan \} from "@\/components\/ui\/plan"/);
  assert.match(todos, /import \{ stagePlanFor \} from "@\/features\/ai\/tool-stages"/);
  assert.match(todos, /stagePlanFor\("todos", stages/);
  assert.match(todos, /stages: string\[\]/);
  assert.match(todos, /Nothing is saved until you apply the draft\./);
  assert.match(todos, /<Plan title=\{title\} tasks=\{tasks\} \/>/);
  assert.match(
    todos,
    /<Button[\s\S]{0,160}?onClick=\{onCancel\}[\s\S]{0,80}?Cancel/,
    "Cancel aborts the request",
  );
  assert.match(
    todos,
    /<Button[\s\S]{0,220}?onClick=\{onRetry\}[\s\S]{0,80}?Retry/,
    "a failed run keeps its classified retry",
  );
  assert.match(mock, /import \{ Plan \} from "@\/components\/ui\/plan"/);
  assert.match(mock, /import \{ stagePlanFor \} from "@\/features\/ai\/tool-stages"/);
  assert.match(mock, /<Plan title="Reading your mock report" tasks=\{tasks\} \/>/);
  assert.match(mock, /stagePlanFor\("mock", stages/);
  assert.match(analysisFlow, /stagePlanFor\("analyse", stages/);
  assert.match(toolStages, /Reading your request and current tasks/);
  assert.match(toolStages, /Drafting proposed changes/);
  assert.match(
    mock,
    /function cancelActiveRun\(\)[\s\S]{0,220}?cancelAiRun\(activeId\)[\s\S]{0,120}?abortRef\.current\?\.abort\(\)/,
    "Cancel cancels the server run and detaches the reader",
  );
  assert.match(mock, /onClick=\{cancelActiveRun\}/, "Cancel button uses the explicit stop");
  assert.match(mock, /onClick=\{retry\}/, "a failed extraction can retry");
  assert.doesNotMatch(todos, /TaskProgress/, "the progress stepper is gone from the Todo tool");
  assert.doesNotMatch(mock, /TaskProgress/, "the progress stepper is gone from Mock");
  // The proposal is an editable review ledger; the applied receipt is a plan.
  assert.match(todos, /function ReviewLedger\(/, "the ledger summarises the proposal");
  assert.match(todos, /aria-label="Review proposed todos"/);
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

test("Add Mock keeps its editable setup inside the AI draft dialog", () => {
  assert.match(mock, /<Dialog\b/, "a completed extraction opens the shared responsive dialog");
  assert.match(mock, /<DialogContent size="lg"/);
  assert.match(mock, /<DialogHeader>/);
  assert.match(mock, /<DialogBody/);
  assert.match(mock, /<DialogFooter>/);
  assert.match(mock, /<MockReviewSetupFields/, "date, platform, name, and type live in the window");
  assert.match(mock, /Edit all details/);
  assert.match(mock, /Back to summary/);
  assert.match(mock, /applyMockSetup\(result\.draft, next\.setup\)/);
  assert.match(mock, /data-mock-draft-card/, "closing the window leaves a persistent draft card");
  assert.match(mock, /Open draft/, "the retained draft can be reopened");
  assert.match(mock, /returnFocus\.current = true/);
  assert.match(mock, /openDraftRef\.current\?\.focus\(\)/);
  assert.match(mock, /Continue to Add Mock/);
  assert.match(mock, /onLogMock\(reviewed\)/, "the reviewed draft uses the existing handoff");
});

test("floating pickers stay in the dialog top layer and consume Escape", () => {
  assert.match(datePicker, /findFloatingPortal\(anchor\.current\)/);
  assert.match(datePicker, /createPortal\([\s\S]*?portalEl,\s*\)/);
  assert.match(
    floating,
    /if \(e\.key !== "Escape"\) return;[\s\S]{0,220}?e\.preventDefault\(\);[\s\S]{0,80}?e\.stopPropagation\(\);/,
    "closing a nested picker must not cancel its parent dialog",
  );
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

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
 *      thing you were typing in — vanished behind a modal.
 *   2. Chat took no attachments at all: the paperclip did not exist and
 *      `send()` was called with two arguments, so a screenshot could never
 *      ride with a question even though the route accepts two.
 *   3. Todos (a planning tool) offered a paperclip that did nothing.
 *   4. Switching tools threw an unapplied draft away without asking.
 *   5. A long generation showed a bare spinner: no phase, no timer, no cancel.
 *   6. A missing date was a warning paragraph instead of a question you answer.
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

const view = code(source("src/app/(workspace)/ask/_ask/ask-view-hairline.tsx"));
const panels = code(source("src/app/(workspace)/ask/_ask/ask-tool-panels.tsx"));
const composer = code(source("src/components/prompt-composer.tsx"));
const todos = code(source("src/components/shared/tasks/ai-composer.tsx"));
const mock = code(source("src/components/shared/ai/log-mock-flow.tsx"));
const answer = code(source("src/app/(workspace)/ask/_ask/AskMessage.tsx"));
const rewrite = code(source("src/app/api/ai/rewrite/route.ts"));

test("the composer has one expanding panel slot instead of a dialog", () => {
  assert.match(composer, /panel\?: React\.ReactNode/, "the composer takes a panel");
  assert.match(composer, /const hasPanel = panel !== undefined/, "a panel replaces the field");
  assert.match(composer, /<Stage show=\{hasPanel\}/, "the panel folds open in place");
  assert.match(composer, /<Fold show=\{!hasPanel\}/, "and the field folds shut under it");
  assert.match(
    composer,
    /!hasPanel && maxLength !== undefined/,
    "the field's counter leaves with the field",
  );
  // One composer, one switcher: the panel is a slot, never a second surface.
  assert.match(view, /panel=\{panel\}/, "the view feeds the panel slot");
  assert.equal(
    (view.match(/<PromptComposer/g) ?? []).length,
    1,
    "the page renders exactly one composer",
  );
  assert.ok(!/<Dialog/.test(view), "no mode tool opens a dialog");
  assert.ok(!/toolSheet/.test(view), "the dialog's open state is gone");
});

test("the mode switcher is the composer's toolbar in every mode", () => {
  assert.match(view, /toolbar=\{modeChips\}/, "the switcher rides the toolbar slot");
  assert.match(
    composer,
    /\{toolbar && \(/,
    "the toolbar row is outside the field's fold, so it survives a panel",
  );
  assert.match(view, /const requestModeChange = /, "a mode change goes through one seam");
});

test("Chat sends attachments; Mock attaches; Todos takes no files", () => {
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
    /ai\.chat\.send\(text, screen, false, images\.length \? images : undefined\)/,
    "the images ride with the turn, or are omitted entirely",
  );
  assert.match(view, /allowEmpty=\{chatAttachments\.some\(/, "an image-only turn can send");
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
  // Mock: the paperclip's images reach the panel.
  assert.match(view, /onImagesChange=\{setMockImages\}/, "the panel reports its screenshots");
  assert.match(panels, /initialImages=\{images\}/, "and the composer's files seed the panel");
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

test("the agent lifecycle parts are fed live state, not decoration", () => {
  // A missing date is a question with answers, not a warning paragraph.
  assert.match(todos, /import \{ ClarifyingQuestion \}/);
  assert.match(todos, /<ClarifyingQuestion/, "the model asks; the options answer");
  assert.match(todos, /onAnswer=\{\(chosen\) => \{/, "picking a range re-asks");
  assert.match(todos, /skippedText="Using today"/, "skipping states the default it uses");
  // A long generation is a timed, cancellable progress card.
  assert.match(todos, /import \{ TaskProgress \}/);
  assert.match(todos, /phases=\{\["Reading your request", "Drafting changes"\]\}/);
  assert.match(todos, /startedAt=\{startedAt \?\? undefined\}/, "the timer is a real start time");
  assert.match(todos, /onCancel=\{[\s\S]{0,80}abortRef\.current\?\.abort\(\)/, "Cancel aborts the request");
  assert.match(mock, /<TaskProgress/, "the extraction reports real phases too");
  // The proposal is a plan; the applied receipt is the same plan, settled.
  assert.match(todos, /<Plan/, "the ledger summarises the proposal as a plan");
  assert.match(todos, /title="Proposed changes"/);
  assert.match(view, /title="Applied to My Tasks"/, "and the transcript shows what landed");
  assert.match(view, /appliedPlan\.tasks/, "fed the labels the tool applied");
});

test("selection actions rewrite one passage through a real route", () => {
  assert.match(answer, /import \{ SelectionActions/, "the answer renders the pill");
  assert.match(answer, /onValueChange=\{\(next\) => ai\.chat\.updateAnswer\(/, "Keep is a real edit");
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
  assert.ok(
    !/api\/todos\/apply/.test(view),
    "the view never writes todo operations itself",
  );
});

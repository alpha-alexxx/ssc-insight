import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/**
 * Contract for the /ask mobile composer — the phone rebuild of March's
 * "conjusted" surface. Every assertion names a defect that shipped before it:
 *
 *   1. The root was sized `100dvh − 52px − 2rem` while the real chrome is
 *      56px header + 16px×2 wrapper padding = 5.5rem, so the page — not the
 *      conversation — scrolled, and the Android keyboard pushed it further.
 *      (The where-you-are strip later added 2rem here; it moved into the
 *      header row, so 5.5rem is the whole chrome again.)
 *   2. Three mode chips (Chat/Todos/Mock) plus the ring plus the model badge
 *      wrapped across two rows inside a 375px composer.
 *   3. The context panel had no Sheet below lg: the popover-only regression
 *      failed tests/ask-context-panel.test.ts.
 *   4. The header's "+" was a labelled `sm` Button rendering icon-only on
 *      phones — a 28px lozenge, not a square, beside a 36px history button.
 *   5. The composer field was one dense row (~32px) and the send button 32px —
 *      under every touch minimum.
 *   6. The four-part disclaimer wrapped to two lines on phones.
 *
 * Rebuilt on the shared PageHeader: one compact line, both header actions a
 * 44px phone target, the empty field at 44px (still 16px text), and the
 * accuracy caveat with its approval promise beside every answer. These
 * assertions pin the replacement, not the old numbers.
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
const composer = code(source("src/components/prompt-composer.tsx"));
const answer = code(source("src/app/(workspace)/ask/_ask/AskMessage.tsx"));
const page = code(source("src/app/(workspace)/ask/page.tsx"));

test("the root is sized by the real chrome, not a guessed header height", () => {
  // 56px sticky header — which now carries the where-you-are trail in its own
  // row, so there is no strip beneath it — plus the TWO nested py-4 wrappers
  // (SidebarInset's main and .workspace-content) = 5.5rem on phones; md:py-5
  // twice = 6rem from md. The strip used to add another 2rem here; it is gone.
  assert.match(
    view,
    /h-\[calc\(100dvh-5\.5rem\)\]/,
    "mobile root height = 56px header + top wrapper padding; the bottom padding is returned via -mb-8",
  );
  assert.match(
    view,
    /md:h-\[calc\(100dvh-6rem\)\]/,
    "md: the height adds the returned bottom padding back (3.5+2.5)",
  );
  assert.ok(
    !/app-header-h/.test(view),
    "the phantom --app-header-h variable is gone (it was never defined)",
  );
});

test("the modes are one LiquidTabs strip on every breakpoint", () => {
  assert.match(
    view,
    /import \{ LiquidTabs \} from "@\/components\/liquid-tabs"/,
    "the mode control is the house LiquidTabs strip",
  );
  assert.match(
    view,
    /<LiquidTabs[\s\S]{0,400}?label="Assistant mode"/,
    "the strip is the labelled mode row",
  );
  // Only the active tab carries its name, so the row stays narrow enough for a
  // phone; the rest are icons with their own accessible names.
  assert.match(view, /label: on \? item\.label : null/);
  assert.match(view, /ariaLabel: item\.label/);
  // The strip serves phones too, so no select-menu picker and no
  // breakpoint-hidden second UI.
  assert.ok(!/ModelPicker/.test(view), "the select-menu picker is gone");
  assert.ok(!/ModeSwitcher/.test(view), "the pill-throw switcher is retired here");
  assert.ok(!/PillSelect/.test(view), "the house select pill is gone");
  // Both tools drive the same seam.
  assert.match(
    view,
    /onValueChange=\{\(next\) => requestModeChange\(next as ComposerMode\)\}/,
    "picking a mode asks the seam before it switches",
  );
  // The old toolbar wrapped; the rebuilt one must not.
  assert.ok(
    !/flex w-full min-w-0 flex-wrap/.test(view),
    "the toolbar never wraps to a second row",
  );
});

test("the context ring opens a Popover on lg+ and a bottom Sheet below lg", () => {
  assert.match(view, /<Popover\b/, "the desktop Popover stays");
  const sheets = view.match(/<Sheet\b[\s\S]*?<\/Sheet>/g) ?? [];
  assert.ok(
    sheets.some((block) => /Context window & plan limits/.test(block)),
    "below lg the same body opens in a Sheet (ask-context-panel.test.ts)",
  );
  const ringSheet = view.match(
    /aria-label="Open context window[^"]*"[\s\S]{0,300}?className="([^"]*)"/g,
  );
  assert.ok(ringSheet, "a second ring trigger exists for the Sheet");
  assert.ok(
    ringSheet.some((cls) => /lg:hidden/.test(cls)),
    "the Sheet trigger is mobile-only",
  );
});

test("the header's actions clear the touch minimum on phones", () => {
  assert.match(
    view,
    /aria-label="New chat"/,
    "the + button is a real icon button with its own label",
  );
  assert.match(
    view,
    /aria-label="Conversation history"/,
    "history is the other header action",
  );
  // One shared PageHeader, and both icon actions are 44px on a phone and
  // shrink from sm — never a wide text-width "+" lozenge. (The icon glyph has
  // its own `size-*` class, so match the button's coarse-pointer rule.)
  assert.match(
    view,
    /aria-label="New chat"[\s\S]{0,400}?\[@media\(pointer:coarse\)\]:size-11 sm:size-9/,
    "the new-chat target is 44px on phones and 36px from sm",
  );
  assert.match(
    view,
    /aria-label="Conversation history"[\s\S]{0,400}?\[@media\(pointer:coarse\)\]:size-11 lg:hidden/,
    "the history target is 44px on phones and lg-gated",
  );
  assert.ok(
    !/className="inline-flex md:hidden"/.test(view),
    "the old md-gated pill pair is gone",
  );
  assert.match(
    view,
    /<PageHeader[\s\S]{0,200}?density="compact"/,
    "the header is the shared compact PageHeader",
  );
});

test("the composer field and send button clear the touch minimum on phones", () => {
  assert.match(
    composer,
    /min-h-12[\s\S]{0,400}?sm:min-h-10/,
    "the empty field clears 48px on phones and keeps 40px on desktop",
  );
  assert.match(
    composer,
    /text-\[16px\][\s\S]{0,400}?sm:text-\[14px\]/,
    "the field stays 16px on phones so iOS never zooms on focus",
  );
  const send = composer.match(
    /type=\{action === "send" \? "submit" : "button"\}[\s\S]{0,600}?className=\{`([^`]*)`\}/,
  );
  assert.ok(send, "the send button class is found");
  assert.match(send[1], /size-10/, "40px send on phones");
  assert.match(send[1], /sm:size-8/, "desktop keeps the 32px send");
  assert.match(
    composer,
    /flex min-h-11 items-center[\s\S]{0,80}?sm:min-h-10/,
    "the action row is a 44px touch row on phones and 40px from desktop",
  );
});

test("the accuracy caveat and the approval promise sit beside answers", () => {
  assert.match(answer, /AI can be wrong/, "the caveat is stated plainly");
  assert.match(
    answer,
    /Changes need your approval/,
    "the approval promise rides with the caveat it qualifies",
  );
  assert.match(
    answer,
    /\{hasAnswer \? \([\s\S]{0,500}?AI can be wrong[\s\S]{0,500}?\{hasAnswer && !live \?/,
    "every visible answer carries its own always-visible caveat before actions",
  );
  assert.ok(
    !/Changes need your approval/.test(view),
    "the composer no longer carries the approval line",
  );
  assert.ok(
    !/AI can be wrong/.test(view),
    "the input no longer carries an answer-accuracy warning",
  );
  assert.ok(
    !/Read-only/.test(view),
    "the blanket read-only claim is gone: reviewed todos do write",
  );
});

test("the page pins the keyboard behavior with interactiveWidget", () => {
  assert.match(
    page,
    /interactiveWidget: "resizes-content"/,
    "the Android keyboard resizes dvh instead of sliding the page up",
  );
});

test("the conversation column contains its scroll on phones", () => {
  assert.match(
    view,
    /overscroll-contain/,
    "rubber-banding never chains to the page scroller",
  );
});

test("a tool's output rides the transcript, not a second scroller", () => {
  // The tools used to open in a centered Dialog whose body scrolled, then in a
  // panel that replaced the composer field. Now one field serves every mode and
  // the run's output is one more item in the conversation column, so the page
  // still has exactly one scroll region.
  const panels = code(source("src/app/(workspace)/ask/_ask/ask-tool-panels.tsx"));
  assert.ok(!/<Dialog/.test(view), "no mode tool opens in a dialog");
  assert.ok(!/bodyClassName/.test(view), "the view builds no dialog body");
  assert.ok(!/panel=\{panel\}/.test(view), "no mode takes the composer's field");
  assert.match(
    view,
    /leading=\{todoWindowSlot\}/,
    "a mode's own controls ride the composer's leading slot",
  );
  assert.ok(
    !/max-h-\[min\(calc\(100dvh-24rem\),520px\)\]/.test(panels),
    "the panel is no longer capped against the dock's budget",
  );
  assert.ok(
    !/overflow-y-auto/.test(panels),
    "and it owns no scroll region: the transcript scrolls",
  );
  const flow = code(
    source("src/components/shared/ai/log-mock-flow.tsx"),
  );
  const stretchRoots = flow.match(/flex min-h-0 flex-1 flex-col/g) ?? [];
  assert.equal(
    stretchRoots.length,
    0,
    "LogMockFlow step roots hug their content; the transcript owns scrolling",
  );
});

test("the composer dock reaches the screen edge", () => {
  // The workspace's two nested py-4 wrappers left a 32px (40px md) void under
  // the disclaimer; the root gives that padding back with a negative margin
  // and adds it to the column height instead.
  assert.match(view, /-mb-8/, "cancels the wrappers' 2×16px bottom padding");
  assert.match(view, /md:-mb-10/, "and 2×20px from md");
  assert.match(
    view,
    /h-\[calc\(100dvh-5\.5rem\)\]/,
    "the column height adds the returned padding back",
  );
});

test("the tool footers read as sentences, not squeezed slivers", () => {
  const todos = code(source("src/components/shared/tasks/ai-composer.tsx"));
  // The footer row stacks on phones, so the info sentence keeps its measure
  // and the buttons get their own row.
  assert.match(
    todos,
    /flex flex-col gap-2\.5 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between/,
    "the todos footer stacks below sm and splits inline from sm",
  );
  assert.ok(
    !/flex min-w-0 flex-1 items-start gap-2 text-xs/.test(todos),
    "the info paragraph is no longer a squeezed flex-1 sliver",
  );
  assert.match(
    todos,
    /<DateRangePicker[\s\S]{0,500}?aria-labelledby="ai-todo-dates-label"/,
    "the single planning-range control keeps its own visible label",
  );
  // The mock footer's parser note must not truncate mid-word.
  const flow = code(source("src/components/shared/ai/log-mock-flow.tsx"));
  const note = flow.match(/Cross-checked against your exam pattern\./)?.[0] ?? "";
  assert.ok(note, "the parser note text is present");
  assert.ok(
    !/className="truncate"\s*>\s*\{aiEnabled/.test(flow),
    "the mock footer note is not truncated",
  );
});

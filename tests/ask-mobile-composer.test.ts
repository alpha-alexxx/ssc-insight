import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/** Contracts for the viewport-bounded chat, accessible composer controls,
 * and inline tool reviews. Layout geometry is also verified in-browser. */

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
const composer = code(source("src/features/ai/client/prompt-composer.tsx"));
const answer = code(source("src/app/(workspace)/ask/_ask/ask-message.tsx"));
const page = code(source("src/app/(workspace)/ask/page.tsx"));

test("the root fills the viewport below the app header", () => {
  assert.match(
    view,
    /h-\[calc\(100svh-var\(--app-header-h\)\)\]/,
    "the app header token is the only outer height",
  );
  assert.match(
    view,
    /-my-4[\s\S]{0,180}?md:-my-5/,
    "the frame reclaims the single main wrapper's vertical padding",
  );
  // --app-header-h was once a phantom (referenced, never defined); it is now a
  // real Level 3 token. Guard both sides: used here, defined in globals.css.
  assert.match(
    code(source("src/app/globals.css")),
    /--app-header-h:\s*var\(--space-12\)/,
    "--app-header-h is defined (48px) in globals.css",
  );
});

test("tools use the same slash-command composer on phones", () => {
  assert.doesNotMatch(view, /LiquidTabs/, "the tool tabs are removed on every breakpoint");
  assert.match(view, /label: "Plan Todo"/);
  assert.match(view, /label: "Add Mock"/);
  assert.doesNotMatch(view, /Review Mock/);
  assert.match(view, /commands=\{composerCommands\}/);
  assert.match(view, /contextChip=\{contextChip\}/);
  assert.match(composer, /commandMenuOpen/);
  assert.match(composer, /commandMatch\?\.trigger === "@"/);
  assert.match(
    view,
    /onSelect: \(\) => requestModeChange\("mock"\)/,
    "picking Add Mock uses the same mode seam",
  );
});

test("the context ring opens a Popover when the header has room and a Sheet when it does not", () => {
  assert.match(view, /<Popover\b/, "the desktop Popover stays");
  const sheets = view.match(/<Sheet\b[\s\S]*?<\/Sheet>/g) ?? [];
  assert.ok(
    sheets.some((block) => /Context window & plan limits/.test(block)),
    "below lg the same body opens in a Sheet (ask-context-panel.test.ts)",
  );
  assert.ok(
    /const narrowUsageTrigger[\s\S]{0,600}?@\[30rem\]:hidden/.test(view),
    "the same ring switches to the Sheet when the Ask canvas is narrower than 30rem",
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
    /aria-label="Open conversation history"/,
    "history is the other header action when the rail is unavailable",
  );
  // One shared PageHeader, and both icon actions are 44px on a phone and
  // shrink from sm — never a wide text-width "+" lozenge. (The icon glyph has
  // its own `size-*` class, so match the button's coarse-pointer rule.)
  assert.match(
    view,
    /aria-label="New chat"[\s\S]{0,400}?\[@media\(pointer:coarse\)\]:size-11 sm:size-8/,
    "the new-chat target is 44px on phones and 32px from sm",
  );
  assert.match(
    view,
    /aria-label="Open conversation history"[\s\S]{0,400}?\[@media\(pointer:coarse\)\]:size-11 sm:size-8/,
    "the history target is 44px on phones and 32px at wider sizes",
  );
  assert.ok(!/className="inline-flex md:hidden"/.test(view), "the old md-gated pill pair is gone");
  assert.match(
    view,
    /<PageHeader[\s\S]{0,200}?density="ask"/,
    "the header uses the compact Ask variant of the shared PageHeader",
  );
});

test("the composer field and send button clear the touch minimum on phones", () => {
  assert.match(
    composer,
    /min-h-12[\s\S]{0,400}?sm:min-h-10/,
    "the empty field clears 48px on phones and uses the denser desktop field",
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
  assert.match(send[1], /size-10/, "the phone send target is 40px");
  assert.match(send[1], /rounded-full/, "the action control is circular");
  assert.match(send[1], /sm:size-9/, "desktop uses a compact 36px icon button");
  assert.match(send[1], /pointer-coarse:size-11/, "coarse pointers retain the 44px floor");
  assert.match(
    composer,
    /aria-label=\{action === "stop" \? "Stop" : action === "wait" \? "Sending" : "Send"\}/,
    "the icon button keeps its accessible action name",
  );
  assert.doesNotMatch(composer, /text-\[13px\] font-medium sm:inline/, "no visible Send label");
  assert.match(
    composer,
    /flex min-h-12 flex-wrap items-end[\s\S]{0,100}?sm:min-h-11/,
    "the action row is a 48px touch row on phones and 44px from desktop",
  );
});

test("the composer has no advisory sentence below the field", () => {
  assert.doesNotMatch(
    view,
    /AI can make mistakes|Review generated changes before saving them/,
    "the composer ends with its controls",
  );
  assert.doesNotMatch(
    answer,
    /AI can be wrong/,
    "settled answers keep their action row uncluttered",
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
  assert.match(view, /overscroll-contain/, "rubber-banding never chains to the page scroller");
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
    /controls=\{composerControls\}/,
    "a mode's own controls ride the composer's bottom control slot",
  );
  assert.ok(
    !/max-h-\[min\(calc\(100dvh-24rem\),520px\)\]/.test(panels),
    "the panel is no longer capped against the dock's budget",
  );
  assert.ok(
    !/overflow-y-auto/.test(panels),
    "and it owns no scroll region: the transcript scrolls",
  );
  const flow = code(source("src/features/ai/client/log-mock-flow.tsx"));
  const stretchRoots = flow.match(/flex min-h-0 flex-1 flex-col/g) ?? [];
  assert.equal(
    stretchRoots.length,
    0,
    "LogMockFlow step roots hug their content; the transcript owns scrolling",
  );
  assert.match(flow, /<Dialog\b/, "a completed draft opens in the shared responsive dialog");
});

test("the composer dock sits at the screen edge with safe-area padding", () => {
  assert.match(view, /data-composer-dock/);
  assert.match(view, /pb-\[calc\(16px\+env\(safe-area-inset-bottom,0px\)\)\]/);
  assert.match(
    view,
    /h-\[calc\(100svh-var\(--app-header-h\)\)\]/,
    "the dock shares the full-height route frame",
  );
});

test("the ask composer expands in place and retains one field", () => {
  assert.match(view, /<PromptComposer[\s\S]{0,120}?expandable/);
  assert.match(composer, /expandable\?: boolean/);
  assert.match(composer, /aria-expanded=\{expanded\}/);
  assert.equal((composer.match(/<textarea\b/g) ?? []).length, 1);
  assert.match(composer, /el\.setSelectionRange\(\.\.\.selection\)/);
  assert.match(composer, /el\.style\.overflowY = hasOverflow \? "auto" : "hidden"/);
  assert.match(composer, /maximum = Math\.max\(48, Math\.min\(maximum, available\)\)/);
  assert.match(composer, /const observer = new ResizeObserver/);
});

test("conversation history uses a remembered desktop rail and a narrow left sheet", () => {
  assert.match(view, /\[historySheet, setHistorySheet\] = React\.useState\(false\)/);
  assert.match(view, /ASK_RAIL_STORAGE_KEY/);
  assert.match(view, /ASK_RAIL_MIN_WIDTH = 960/);
  assert.match(view, /const railOpen = mounted && wideCanvas && !railCollapsed/);
  assert.match(view, /<aside\b[\s\S]{0,180}?data-history-rail/);
  assert.match(view, /side="left"/);
  assert.match(view, /presentation=\{railOpen \? "rail" : "sheet"\}/);
});

test("the shared textarea measurement layer cannot extend dialog scrolling", () => {
  const textarea = code(source("src/components/ui/textarea.tsx"));
  assert.match(textarea, /absolute inset-0 overflow-clip/);
  assert.match(textarea, /ref=\{mirror\}/);
  assert.match(textarea, /el\.offsetHeight/);
  assert.match(textarea, /overflowY: overflows \? "auto" : "hidden"/);
});

test("the tool footers read as sentences, not squeezed slivers", () => {
  const todos = code(source("src/features/tasks/client/ai-composer.tsx"));
  // The footer row stacks on phones, so the info sentence keeps its measure
  // and the buttons get their own row.
  assert.match(
    todos,
    /flex shrink-0 flex-col gap-2\.5 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between/,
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
  const flow = code(source("src/features/ai/client/log-mock-flow.tsx"));
  const note = flow.match(/Cross-checked against your exam pattern\./)?.[0] ?? "";
  assert.ok(note, "the parser note text is present");
  assert.ok(
    !/className="truncate"\s*>\s*\{aiEnabled/.test(flow),
    "the mock footer note is not truncated",
  );
});

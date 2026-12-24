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
const shell = code(source("src/components/agent-composer.tsx"));

test("the root fills the workspace frame without creating an outer scroller", () => {
  assert.match(view, /className="@container\/ask flex h-full min-h-0/, "Ask fills its frame");
  const shell = code(source("src/features/workspace/client/app-shell.tsx"));
  const chrome = code(source("src/app/(workspace)/_shell/workspace-chrome.tsx"));
  const route = code(source("src/app/(workspace)/ask/_ask/ask-route.tsx"));
  assert.match(
    shell,
    /view === "ask" && "h-dvh min-h-0 lg:h-dvh overflow-hidden"/,
    "the shell pins Ask",
  );
  assert.match(
    shell,
    /view === "ask"[\s\S]{0,180}?min-h-0 min-w-0 flex-1 flex-col overflow-hidden/,
    "main gives Ask the remaining height and owns no scrolling",
  );
  assert.match(
    shell,
    /\? "mx-auto flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"/,
    "the mobile and desktop main establishes the actual flex axis",
  );
  assert.match(
    chrome,
    /view === "journal" \|\| view === "storage" \|\| view === "ask"[\s\S]{0,120}?flex min-h-0 w-full flex-1 flex-col/,
    "the workspace wrapper passes the frame height through to Ask on phones",
  );
  assert.match(
    route,
    /mx-auto flex h-full min-h-0 w-full max-w-\[97\.5rem\] flex-1 flex-col/,
    "the Ask route keeps the height chain intact",
  );
  assert.match(
    code(source("src/app/globals.css")),
    /--app-header-h:\s*var\(--space-12\)/,
    "--app-header-h stays a real token",
  );
});

test("tools use the same slash-command composer on phones", () => {
  assert.doesNotMatch(view, /LiquidTabs/, "the tool tabs are removed on every breakpoint");
  assert.match(view, /label: "Plan Todo"/);
  assert.match(view, /label: "Add Mock"/);
  assert.doesNotMatch(view, /Review Mock/);
  assert.match(view, /commands=\{composerCommands\}/);
  assert.match(view, /activeId: mode/, "the strip reflects the mode on phones too");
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
    /const narrowUsageTrigger[\s\S]{0,600}?@\[30rem\]\/composer:hidden/.test(view),
    "the same ring switches to the Sheet when its composer is narrower than 30rem",
  );
});

test("the header's actions clear the touch minimum on phones", () => {
  assert.match(
    view,
    /aria-label="New chat"/,
    "the + button is a real icon button with its own label",
  );
  // The shared PageHeader keeps the new-chat action touch-sized without a
  // second history control; conversation history lives in the workspace sidebar.
  assert.match(
    view,
    /aria-label="New chat"[\s\S]{0,500}?pointer-coarse:size-11 sm:size-9/,
    "the new-chat target is 44px on coarse pointers and 36px from sm",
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
    /min-h-14[\s\S]{0,400}?sm:min-h-12/,
    "the 56px text field clears the touch minimum on phones",
  );
  assert.match(
    composer,
    /text-base leading-6[\s\S]{0,400}?sm:text-ask-body/,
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
    shell,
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

test("the workspace shell gives Ask a viewport-bound flex column", () => {
  const shell = source("src/features/workspace/client/app-shell.tsx");
  const gallery = source("scripts/review/design/ask-gallery.tsx");
  const desktopFrame = shell.includes('view === "ask" && "h-dvh min-h-0 lg:h-dvh overflow-hidden"');
  assert.ok(desktopFrame, "Ask owns the live viewport height instead of a growing minimum height");
  assert.match(
    shell,
    /view === "ask"\s*\?\s*"mx-auto flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"/,
  );
  assert.ok(
    shell.includes(
      'view === "ask"\n                      ? "mx-auto flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"',
    ),
    "the shared desktop and phone main establishes a real flex column",
  );
  assert.ok(
    gallery.includes('className="workspace-content flex min-h-0 w-full flex-1 flex-col"'),
    "the gallery includes the real route's shrink-constrained wrapper",
  );
  assert.match(
    gallery,
    /className="workspace-content[^"]*min-h-0[^"]*flex-1[^"]*">\s*<AskView/,
    "the gallery mounts Ask directly under the route's shrink-constrained wrapper",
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
    /controls=\{composerControls\}/,
    "a mode's own controls ride the selected-tool tray above the field",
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
  assert.match(view, /pb-\[calc\(0\.5rem\+env\(safe-area-inset-bottom,0rem\)\)\]/);
  assert.match(view, /flex h-full min-h-0/, "the dock shares the full-height route frame");
});

test("the ask composer expands in place and retains one field", () => {
  assert.match(view, /<PromptComposer[\s\S]{0,120}?expandable/);
  assert.match(composer, /expandable\?: boolean/);
  assert.match(composer, /aria-expanded=\{expanded\}/);
  assert.equal((composer.match(/<textarea\b/g) ?? []).length, 1);
  assert.match(composer, /aria-label=\{ariaLabel \?\? "Message"\}/);
  assert.match(composer, /el\.setSelectionRange\(\.\.\.selection\)/);
  assert.match(composer, /el\.style\.overflowY = hasOverflow \? "auto" : "hidden"/);
  assert.match(composer, /maximum = Math\.max\(48, Math\.min\(maximum, available\)\)/);
  assert.match(
    composer,
    /if \(placement === "docked"\)/,
    "only the docked field shares the frame budget",
  );
  assert.match(
    composer,
    /frame\.querySelector<HTMLElement>\("\[data-ask-main\] > header"\)/,
    "the header height comes from the Ask header, not the whole main column",
  );
  assert.match(composer, /const observer = new ResizeObserver/);
});

test("conversation history uses the shared workspace sidebar", () => {
  assert.match(view, /setAskSidebarPanel\(\{ view: "ask", content: historyPanel \}\)/);
  assert.match(view, /searchable/);
  assert.match(view, /presentation="rail"/);
  assert.doesNotMatch(view, /ASK_RAIL_STORAGE_KEY|historySheet|data-history-rail/);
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

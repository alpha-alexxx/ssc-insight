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
const shell = code(source("src/components/ui/agent-composer.tsx"));
const answer = code(source("src/app/(workspace)/ask/_ask/ask-message.tsx"));
const page = code(source("src/app/(workspace)/ask/page.tsx"));

test("the root fills the workspace frame without creating an outer scroller", () => {
  assert.match(view, /className="@container\/ask flex h-full min-h-0/, "Ask fills its frame");
  const shell = code(source("src/features/workspace/client/app-shell.tsx"));
  const chrome = code(source("src/app/(workspace)/_shell/workspace-chrome.tsx"));
  const route = code(source("src/app/(workspace)/ask/_ask/ask-route.tsx"));
  assert.match(shell, /view === "ask" && "h-svh overflow-hidden"/, "the shell pins Ask");
  assert.match(
    shell,
    /view === "ask"[\s\S]{0,180}?min-h-0 min-w-0 flex-1 flex-col overflow-hidden/,
    "main gives Ask the remaining height and owns no scrolling",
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
  assert.match(
    view,
    /commands=\{composerCommands\.map/,
    "the shared phone field receives the real mode commands",
  );
  assert.match(view, /modePicker=\{modePicker\}/);
  assert.match(composer, /syncTypedMenu\(next, caret\)/);
  assert.match(composer, /composerCommandMatchAt\(next, caret\)/);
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
  // The shared PageHeader keeps the new-chat action touch-sized without a
  // second history control; conversation history lives in the workspace sidebar.
  assert.match(
    view,
    /aria-label="New chat"[\s\S]{0,400}?\[@media\(pointer:coarse\)\]:size-11 sm:size-8/,
    "the new-chat target is 44px on phones and 32px from sm",
  );
  assert.ok(!/className="inline-flex md:hidden"/.test(view), "the old md-gated pill pair is gone");
  assert.match(
    view,
    /<PageHeader[\s\S]{0,200}?density="ask"/,
    "the header uses the compact Ask variant of the shared PageHeader",
  );
});

test("the composer field and action controls retain accessible phone targets", () => {
  assert.match(
    composer,
    /min-h-11[\s\S]{0,400}?sm:min-h-10/,
    "the field uses the integrated 44px phone and 40px desktop heights",
  );
  assert.match(
    composer,
    /text-\[16px\][\s\S]{0,400}?sm:text-\[14px\]/,
    "the field stays 16px on phones so iOS never zooms on focus",
  );
  const send = composer.match(
    /type=\{action === "send" \? "submit" : "button"\}[\s\S]{0,800}?className="([^"]*)"/,
  );
  assert.ok(send, "the shared Send/Stop control is present");
  assert.match(send[1], /size-10/, "Send/Stop has a 40px pointer target");
  assert.match(send[1], /pointer-coarse:size-11/, "coarse pointers get a 44px target");
  assert.match(send[1], /rounded-full/, "Send is circular");
  assert.match(send[1], /bg-primary/, "Send and Stop retain the primary surface");
  assert.match(
    composer,
    /aria-label=\{action === "stop" \? "Stop" : action === "wait" \? "Sending" : "Send"\}/,
    "the icon button keeps its accessible action name",
  );
  assert.match(
    composer,
    /aria-label="Open tools"[\s\S]{0,700}?flex size-9[\s\S]{0,200}?rounded-full[\s\S]{0,250}?pointer-coarse:size-11/,
    "the discover opener retains a 44px coarse-pointer target",
  );
  assert.match(
    composer,
    /aria-label="Add files"[\s\S]{0,350}?pointer-coarse:size-11/,
    "the attachment opener gets the same touch target",
  );
  assert.match(
    shell,
    /data-agent-composer-dock=""[\s\S]{0,180}?min-h-12[\s\S]{0,180}?pointer-coarse:min-h-14[\s\S]{0,100}?sm:min-h-11/,
    "the shared dock supplies the phone touch row and compact desktop row",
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
    /scope=\{composerScope\}/,
    "Todo's real date scope rides the composer's right capsule",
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

test("the ask composer expands in place for longer drafts and retains one field", () => {
  assert.match(
    view,
    /\s+expandable\s*/,
    "Ask opts the shared field into viewport-bounded expansion",
  );
  assert.match(composer, /expandable\?: boolean/);
  assert.match(composer, /const expandVisible = expandable && wordCount > 20/);
  assert.match(composer, /aria-expanded=\{expanded\}/);
  assert.equal((composer.match(/<textarea\b/g) ?? []).length, 1);
  assert.match(
    composer,
    /el\?\.setSelectionRange\(selection\.current\.start, selection\.current\.end\)/,
  );
  assert.match(composer, /el\.style\.overflowY = hasOverflow \? "auto" : "hidden"/);
  assert.match(composer, /maximum = Math\.max\(48, Math\.min\(maximum, available\)\)/);
  assert.match(
    composer,
    /if \(placement === "docked"\)/,
    "only the docked field shares the frame budget",
  );
  assert.match(
    composer,
    /const frame = el\.closest<HTMLElement>\("\[data-ask-frame\]"\)/,
    "docked measurement starts at the actual Ask frame",
  );
  assert.match(
    composer,
    /const dock = el\.closest<HTMLElement>\("\[data-composer-dock\]"\)/,
    "the real dock supplies the composition overhead",
  );
  assert.match(
    composer,
    /const available = bottom - \(bounds\?\.top \?\? top\) - overhead/,
    "the field uses the remaining frame budget rather than a synthetic wrapper",
  );
  assert.doesNotMatch(
    composer,
    /data-ask-main\] > header/,
    "no obsolete header wrapper is required",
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

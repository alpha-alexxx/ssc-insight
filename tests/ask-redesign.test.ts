import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const view = source("src/app/(workspace)/ask/_ask/ask-view.tsx");
const message = source("src/app/(workspace)/ask/_ask/ask-message.tsx");
const action = source("src/app/(workspace)/ask/_ask/ask-action-block.tsx");
const history = source("src/features/ai/client/chat-history.tsx");
const markdown = source("src/app/(workspace)/ask/_ask/ask-markdown.tsx");
const composer = source("src/features/ai/client/prompt-composer.tsx");
const shell = source("src/components/ui/agent-composer.tsx");
const messageEdit = source("src/components/ui/message-edit.tsx");
const beamHook = source("src/features/ai/client/use-composer-beam.ts");
const schedule = source("src/features/ai/client/todo-schedule-picker.tsx");
const datePicker = source("src/components/ui/date-range-picker.tsx");

test("Plan Todo applies draft dates without scheduling generation or writes", () => {
  assert.match(
    view,
    /<TodoSchedulePicker[\s\S]{0,200}?value=\{todoWindow\}[\s\S]{0,160}?onValueChange=\{setTodoWindow\}[\s\S]{0,160}?disabled=\{toolBusy\}/,
  );
  assert.match(schedule, /<DateRangePicker[\s\S]{0,3000}?onOpenChange=\{setOpen\}/);
  assert.match(schedule, /panelLabel="Schedule task"/);
  assert.doesNotMatch(
    schedule,
    /<a\b|In-app only|evenly-coloured/,
    "no reminders strip, only the reminder policy comment",
  );
  assert.doesNotMatch(schedule, /function ReminderRow/);
  assert.match(schedule, /px-2 py-1\.5|gap-1\.5 text-left/);
  assert.match(datePicker, /@min-\[24\.375rem\]:grid-cols-\[7rem_1fr\]/);
  assert.match(schedule, /grid grid-cols-2 gap-2/);
  assert.match(schedule, /<DraftDate[\s\S]{0,200}?\/>/);
  assert.match(
    datePicker,
    /max-h-\[calc\(100dvh-var\(--space-4\)\)\]/,
    "portaled panels fit a short phone viewport",
  );
  assert.match(
    schedule,
    /Apply keeps these dates with your prompt; it does not generate or save tasks/,
  );
  assert.match(
    datePicker,
    /const apply = \(\) => \{[\s\S]*?onValueChange\?\.\(draft\);[\s\S]*?request\(false\);/,
  );
  assert.match(
    datePicker,
    /const begin = \(\) => \{\s*setDraft\(committed && order\(committed\.start, committed\.end\)\)/,
  );
  assert.match(datePicker, /focusGrid\.current = true/);
  assert.match(datePicker, /triggerRef\.current\?\.focus\(\)/);
  assert.doesNotMatch(
    schedule,
    /setInterval|navigator\.serviceWorker|Notification\.requestPermission/,
  );
});

test("the Ask history is registered into the shared workspace sidebar", () => {
  assert.match(view, /setAskSidebarPanel\(\{ view: "ask", content: historyPanel \}\)/);
  assert.match(view, /searchable/);
  assert.match(view, /presentation="rail"/);
  assert.doesNotMatch(view, /ASK_RAIL_STORAGE_KEY|historySheet|data-history-rail/);
});

test("one keyed composer moves between the centered empty state and the dock", () => {
  assert.equal((view.match(/<PromptComposer/g) ?? []).length, 1);
  assert.match(view, /key="ask-composer"/);
  assert.match(view, /key="ask-composer-dock"/);
  assert.match(view, /placement=\{hasConversation \? "docked" : "center"\}/);
  assert.match(view, /data-conversation=\{hasConversation \? "active" : "empty"\}/);
  assert.match(view, /part="lead"/);
  assert.match(view, /part="support"/);
});

test("action blocks only render controls supplied by known Ask records", () => {
  assert.match(
    action,
    /export type AskActionKind = "proposal" \| "confirmation" \| "receipt" \| "blocked"/,
  );
  assert.match(action, /action\?: ReactNode/);
  assert.ok(!/dangerouslySetInnerHTML/.test(action));
  assert.ok(!/<a\b|href=/.test(action), "prose cannot become an executable link");
  assert.match(message, /<AskActionBlock[\s\S]{0,400}?kind="proposal"/);
  assert.match(message, /onClick=\{\(\) => onReviewTask\(suggestion\)\}/);
  assert.match(view, /presentation="dock"[\s\S]{0,700}?approveLabel="Discard"/);
  assert.match(view, /presentation="receipt"[\s\S]{0,200}?appliedPlan\.tasks/);
});

test("the rail keeps device-local history searchable and gives rows a compact excerpt", () => {
  assert.match(history, /presentation\?: "sheet" \| "rail"/);
  assert.match(history, /New conversation/);
  assert.match(history, /Search chats/);
  assert.match(history, /chat\.messages[\s\S]{0,180}?slice\(0, 96\)/);
  assert.match(history, /showExcerpt=\{presentation === "rail"\}/);
  assert.match(history, /group-focus-within\/row:opacity-100/);
});

test("Ask keeps a 12px readable floor with compact tool chips while phone inputs stay zoom-safe", () => {
  assert.match(markdown, /text-ask/);
  assert.match(composer, /text-base[\s\S]{0,300}?sm:text-sm/);
  assert.match(
    composer,
    /placeholder:text-sm placeholder:text-muted-foreground[\s\S]{0,160}?sm:placeholder:text-xs/,
    "all composer modes retain readable placeholder copy while phone input remains zoom-safe",
  );
  assert.match(composer, /placement\?: "embedded" \| "center" \| "docked"/);
  assert.match(view, /const usageTriggerContent[\s\S]{0,350}?variant="ring"/);
  assert.match(view, /dailyAllowance \?[\s\S]{0,200}?\{dailyAllowance\}/);
  const css = source("src/app/globals.css");
  assert.match(css, /--ask-body-size:\s*var\(--type-sm\)/, "12px UI floor");
  assert.doesNotMatch(css, /--ask-body-size:\s*var\(--type-2xs\)/, "no 10px phone copy");
  assert.match(css, /--ask-title-sm-size:\s*var\(--type-base\)/, "14px small titles");
  assert.match(css, /--ask-title-size:\s*var\(--type-lg\)/, "16px titles");
  assert.match(css, /--ask-display-size:\s*1\.25rem/, "20px phone display");
  assert.match(css, /--ask-display-size:\s*1\.5rem/, "24px desktop display");
  assert.match(composer, /id=\{textareaId\}/);
  assert.match(view, /const activeMode = MODES\.find\(\(item\) => item\.id === mode\)/);
  assert.equal(
    (view.match(/contextChip=/g) ?? []).length,
    0,
    "Ask supplies only the mode picker, not a duplicate tool chip",
  );
  assert.match(messageEdit, /text-ask leading-\[1\.6\]/, "sent user copy matches the answer scale");
  assert.doesNotMatch(messageEdit, /text-\[14px\] leading-\[1\.5\]/, "no larger user bubble copy");
});

test("the composer separates circular actions from its 44px coarse-pointer targets", () => {
  assert.match(
    shell,
    /data-agent-composer=""[\s\S]{0,450}?rounded-\[var\(--radius-ask\)\]/,
    "the one AgentComposer owns the rounded shell",
  );
  assert.match(
    shell,
    /data-agent-composer-capsule=""[\s\S]{0,200}?rounded-full/,
    "scope and Send share one capsule, not a nested toolbar row",
  );
  const send = composer.match(
    /type=\{action === "send" \? "submit" : "button"\}[\s\S]{0,800}?className="([^"]*)"/,
  );
  assert.ok(send, "the send button class is found");
  assert.match(send[1], /size-10/, "Send and Stop keep a circular action target");
  assert.match(send[1], /pointer-coarse:size-11/, "coarse pointers retain 44px controls");
  assert.doesNotMatch(
    send[1],
    /before:/,
    "the integrated action has no overlapping pseudo-element",
  );
  assert.match(
    composer,
    /aria-label="Open tools"[\s\S]{0,700}?flex size-9[\s\S]{0,200}?rounded-full[\s\S]{0,250}?pointer-coarse:size-11/,
    "the discovery control stays compact with an accessible phone target",
  );
  assert.match(shell, /data-agent-composer-dock=""[\s\S]{0,200}?pointer-coarse:min-h-14/);
});

test("attachment chips restore Hairline geometry without shrinking their touch target", () => {
  const chip = source("src/components/ui/attachment-chip.tsx");
  assert.doesNotMatch(
    composer,
    /const COMPOSER_ICON_BUTTON|before:size-7 before:rounded-full before:bg-secondary/,
    "the old overlapping icon pseudo-elements cannot return with the attached chip",
  );
  assert.match(chip, /h-12 w-auto min-w-0 max-w-full shrink-0 items-center gap-2 overflow-hidden/);
  assert.match(chip, /relative flex size-9 shrink-0 items-center justify-center/);
  const remove = chip.match(
    /aria-label=\{`Remove \$\{name\}`\}[\s\S]{0,1600}?className=\{`([^`]*)`\}/,
  );
  assert.ok(remove, "the remove control is present");
  assert.match(
    remove[1],
    /absolute inset-y-0 right-0 flex size-11/,
    "the 44px corner target stays inside the responsive chip",
  );
  assert.match(
    remove[1],
    /focus-visible:opacity-100/,
    "keyboard focus reveals the compact control",
  );
  assert.match(
    chip,
    /flex size-5 items-center justify-center rounded-full/,
    "the hit area does not enlarge the 20px visual control",
  );
  assert.match(
    remove[1],
    /\[@media\(hover:none\)\]:opacity-100/,
    "touch keeps the original visible",
  );
});

test("the integrated composer keeps the approved green prompt beam accessible", () => {
  const beam = shell.slice(shell.indexOf("export function AgentComposerBeam"));
  assert.ok(beam, "the shared AgentComposer owns the single prompt ring");
  assert.match(beam, /colorVariant="mono"/, "the library uses its monochrome configuration");
  assert.match(
    beam,
    /background: conic-gradient\([\s\S]*?var\(--ask-beam\)/,
    "the library ring keeps the app's approved green token in its actual gradient",
  );
  assert.match(shell, /data-composer-beam-effect=""/);
  assert.match(shell, /active=\{active && !reduced\}/);
  assert.match(shell, /data-composer-beam-static=""/);
  assert.match(composer, /<AgentComposerBeam active=\{borderBeam\}>/);
  assert.match(view, /borderBeam=\{composerBeam\}/);
  assert.ok(
    composer.indexOf('aria-label="Open tools"') > composer.indexOf("id={textareaId}"),
    "the command button follows the message field in the one dock",
  );
  assert.match(composer, /const chip = modePicker \? null : contextChip/);
  assert.match(beamHook, /COMPOSER_BEAM_IDLE_MS = 20_000/);
  assert.doesNotMatch(
    beamHook,
    /"input",/,
    "capture-phase input must not race the controlled field",
  );
  assert.match(beamHook, /current\.active === active && current\.quietKey === ownedKey/);
});

test("Ask loads Instrument Sans and exposes its app font through Tailwind", () => {
  const css = source("src/app/globals.css");
  assert.match(css, /--ask-beam:\s*oklch\(0\.405 0\.078 165\)/, "the light racing green");
  assert.match(css, /--ask-beam:\s*oklch\(0\.79 0\.082 163\)/, "the dark racing green");
  const rootLayout = source("src/app/layout.tsx");
  assert.ok(
    rootLayout.includes('import "@fontsource-variable/instrument-sans/index.css";'),
    "the root layout loads the app face rather than silently falling back to Roboto",
  );
  const theme = css.match(/@theme inline\s*\{([\s\S]*?)\n}/);
  assert.ok(theme, "the Tailwind v4 inline theme is present");
  assert.match(theme[1], /^\s*--font-ask: var\(--font-ask\);$/m);
});

test("the Ask header stays fixed and both states scroll without a visible scrollbar", () => {
  assert.match(view, /<PageHeader[\s\S]{0,3200}?hasConversation \?/);
  assert.match(view, /<PageHeader[\s\S]{0,4200}?<ChatScroll/);
  assert.doesNotMatch(view, /border-t border-border\/60 bg-gradient-to-t/);
  assert.doesNotMatch(view, /from-background via-background to-background\/88/);
  assert.match(view, /\[scrollbar-width:none\]/);
  assert.match(view, /\[&::-webkit-scrollbar\]:hidden/);
  assert.doesNotMatch(view, /scrollbar-width:thin|scrollbar-gutter:stable_both-edges/);
  assert.match(view, /scrollerClassName=\{ASK_SCROLLBAR\}/);
  assert.match(
    view,
    /"relative min-h-0 flex-1 overflow-y-auto[\s\S]{0,220}?ASK_SCROLLBAR/,
    "empty dock shares the bar",
  );
  assert.match(view, /const composerBeam = useComposerBeam/);
  assert.match(view, /disabled: !enabled \|\| limitHit/);
  assert.match(view, /replying: streaming \|\| toolBusy/);
});

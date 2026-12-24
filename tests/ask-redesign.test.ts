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
const messageEdit = source("src/components/ui/message-edit.tsx");
const empty = source("src/app/(workspace)/ask/_ask/ask-empty-state.tsx");
const beamHook = source("src/features/ai/client/use-composer-beam.ts");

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

test("the rail keeps device-local history searchable and its rows compact and title-first", () => {
  assert.match(history, /presentation\?: "sheet" \| "rail"/);
  assert.match(history, /New conversation/);
  assert.match(history, /Search chats/);
  assert.match(history, /chat\.messages[\s\S]{0,180}?slice\(0, 96\)/);
  assert.match(history, /showExcerpt=\{false\}/);
  assert.match(history, /h-9 pointer-coarse:h-11/);
  assert.match(history, /group-focus-within\/row:opacity-100/);
});

test("Ask uses responsive inputs and a readable active-tool tray", () => {
  assert.match(markdown, /text-ask/);
  assert.match(composer, /text-base leading-6[\s\S]{0,200}?sm:text-ask-body/);
  assert.match(composer, /placement\?: "embedded" \| "center" \| "docked"/);
  assert.match(view, /const usageTriggerContent[\s\S]{0,350}?variant="ring"/);
  assert.match(view, /dailyAllowance \?[\s\S]{0,200}?\{dailyAllowance\}/);
  const css = source("src/app/globals.css");
  assert.match(css, /--ask-body-size:\s*var\(--type-sm\)/, "12px UI floor");
  assert.doesNotMatch(css, /--ask-body-size:\s*var\(--type-2xs\)/, "no 10px phone copy");
  assert.match(
    css,
    /--ask-title-sm-size:\s*var\(--type-base\)/,
    "small Ask titles retain the shared compact heading token",
  );
  assert.match(css, /--font-body: "Roboto Variable"/, "other routes retain Roboto");
  assert.match(css, /--text-ask-hero:\s*1\.75rem/, "28px phone greeting");
  assert.match(empty, /sm:text-\[2rem\]/, "32px desktop greeting");
  assert.match(messageEdit, /sm:text-ask-body/, "sent user copy matches the answer scale");
});

test("the Hairline shell owns one rounded surface and the always-visible strip", () => {
  const shell = source("src/components/agent-composer.tsx");
  assert.match(composer, /role="group"/);
  assert.match(composer, /data-composer-mode=\{activeMode\.id\}/);
  assert.match(composer, /aria-label=\{`Remove \$\{activeMode\.label\} tool`\}/);
  assert.match(composer, /topStrip=\{modeStrip\}/);
  assert.match(composer, /trailingStrip=\{stripTrailing\}/);
  assert.doesNotMatch(composer, /data-composer-writing-surface/);
  assert.doesNotMatch(composer, /focus-within:border-primary\/40/);
  assert.doesNotMatch(composer, /Fold show=\{Boolean\(modePicker/);
  assert.match(shell, /@container\/composer relative rounded-\[var\(--radius-ask\)\] bg-card/);
  assert.match(shell, /focus-within:shadow-/);
  assert.match(shell, /data-agent-composer-strip/);
  assert.match(shell, /h-8 min-w-0[\s\S]*pointer-coarse:h-11/);
  assert.ok(
    shell.indexOf("data-agent-composer-strip") < shell.indexOf("{children}"),
    "the mode strip precedes the writing field without moving it",
  );
  assert.match(shell, /data-composer-writing-area/);
  assert.match(composer, /data-composer-tool-controls/);
  assert.match(view, /modes: composerModes/);
  assert.match(view, /onClear: mode === "chat" \? undefined : \(\) => requestModeChange\("chat"\)/);
  assert.match(composer, /import \{ BorderBeam \} from "border-beam"/);
  assert.match(composer, /data-composer-beam-effect/);
  assert.match(composer, /active=\{borderBeam && !reduced\}/);
  assert.match(composer, /strength=\{1\}/, "beam is not dimmed below full strength");
  assert.match(
    composer,
    /opacity: var\(--beam-opacity-\{id\}, 1\) !important/,
    "beam overrides the package's faint light-mode stroke opacity",
  );
  assert.match(composer, /color-mix\(in oklab, var\(--ask-beam\)/);
  assert.match(
    composer,
    /mask:\s*linear-gradient\(#fff 0 0\) content-box,[\s\S]{0,100}?linear-gradient\(#fff 0 0\);/,
    "the beam overrides the package mask with a content-box ring",
  );
  assert.match(composer, /mask-composite: exclude;/);
  assert.match(composer, /data-composer-beam-static/);
  assert.match(beamHook, /COMPOSER_BEAM_IDLE_MS = 1_500/);
  assert.doesNotMatch(
    beamHook,
    /"input",/,
    "capture-phase input must not race the controlled field",
  );
  assert.match(
    beamHook,
    /current\.active === active && current\.hasConversation === hasConversation/,
  );
});

test("the Ask header is outside the scroller and both scroll states share one bar", () => {
  assert.match(view, /<PageHeader[\s\S]{0,3200}?hasConversation \?/);
  assert.match(view, /<PageHeader[\s\S]{0,4200}?<ChatScroll/);
  assert.doesNotMatch(view, /border-t border-border\/60 bg-gradient-to-t/);
  assert.doesNotMatch(view, /from-background via-background to-background\/88/);
  assert.doesNotMatch(view, /INVISIBLE_TRANSCRIPT_BAR/);
  assert.match(view, /scrollbar-gutter:stable_both-edges/);
  assert.match(view, /scrollerClassName=\{ASK_SCROLLBAR\}/);
  assert.match(
    view,
    /"ask-empty-relative relative min-h-0 flex-1 overflow-y-auto[\s\S]{0,420}?ASK_SCROLLBAR/,
    "empty dock shares the bar",
  );
  assert.match(view, /const composerBeam = useComposerBeam/);
  assert.match(view, /suppressed: streaming \|\| toolBusy \|\| !enabled \|\| limitHit/);
});

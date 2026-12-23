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

test("Ask owns a compact responsive type scale while phone inputs stay readable", () => {
  assert.match(markdown, /text-ask/);
  assert.match(composer, /text-\[16px\][\s\S]{0,200}?sm:text-\[14px\]/);
  assert.match(composer, /placement\?: "embedded" \| "center" \| "docked"/);
  assert.match(view, /const usageTriggerContent[\s\S]{0,350}?variant="ring"/);
  assert.match(view, /dailyAllowance \?[\s\S]{0,200}?\{dailyAllowance\}/);
  const css = source("src/app/globals.css");
  assert.match(css, /--ask-body-size:\s*var\(--type-2xs\)/, "phones use 10px UI text");
  assert.match(css, /--ask-body-size:\s*var\(--type-sm\)/, "desktop raises it to 12px");
  assert.match(composer, /text-\[0\.5rem\][\s\S]{0,120}?sm:text-\[0\.75rem\]/, "tool chip scale");
});

test("the Ask composer uses the Hairline badge and a quiet, themed beam", () => {
  assert.match(composer, /import \{ Badge \} from "@\/components\/ui\/badge"/);
  assert.match(composer, /data-composer-command-chip=\{contextChip\.id\}[\s\S]{0,500}?trailing=\{/);
  assert.ok(
    composer.indexOf('aria-label="Open tools"') <
      composer.indexOf("data-composer-command-chip={contextChip.id}"),
    "the active tool chip follows the command button in the bottom row",
  );
  assert.ok(
    composer.indexOf("id={textareaId}") <
      composer.indexOf("data-composer-command-chip={contextChip.id}"),
    "the active tool chip is not placed above the prompt",
  );
  assert.match(composer, /tone="primary"[\s\S]{0,160}?size="sm"/);
  assert.match(composer, /text-\[0\.5rem\][\s\S]{0,120}?sm:text-\[0\.75rem\]/);
  assert.match(composer, /import \{ BorderBeam \} from "border-beam"/);
  assert.match(composer, /data-composer-beam-effect/);
  assert.match(composer, /active=\{borderBeam && !reduced\}/);
  assert.match(composer, /color-mix\(in oklab, var\(--primary\)/);
  assert.match(composer, /data-composer-beam-static/);
});

test("the Ask header is outside the transcript scroller and the dock has no carpet", () => {
  assert.match(view, /<PageHeader[\s\S]{0,3200}?hasConversation \?/);
  assert.match(view, /<PageHeader[\s\S]{0,4200}?<ChatScroll/);
  assert.doesNotMatch(view, /border-t border-border\/60 bg-gradient-to-t/);
  assert.doesNotMatch(view, /from-background via-background to-background\/88/);
  assert.match(view, /const composerBeam = useComposerBeam/);
  assert.match(view, /suppressed: streaming \|\| toolBusy \|\| !enabled \|\| limitHit/);
});

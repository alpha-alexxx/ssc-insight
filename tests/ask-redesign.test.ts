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

test("the history rail follows the Ask canvas and remembers collapse locally", () => {
  assert.match(view, /ASK_RAIL_MIN_WIDTH = 960/);
  assert.match(view, /new ResizeObserver\(measure\)/);
  assert.match(view, /frame\.clientWidth >= ASK_RAIL_MIN_WIDTH/);
  assert.match(view, /localStorage\.getItem\(ASK_RAIL_STORAGE_KEY\)/);
  assert.match(view, /localStorage\.setItem\(ASK_RAIL_STORAGE_KEY, collapsed \? "1" : "0"\)/);
  assert.match(view, /presentation=\{railOpen \? "rail" : "sheet"\}/);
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

test("answer rhythm is dense while phone inputs keep their accessible size", () => {
  assert.match(markdown, /text-\[14px\] leading-\[1\.55\]/);
  assert.match(composer, /text-\[16px\][\s\S]{0,200}?sm:text-\[14px\]/);
  assert.match(composer, /placement\?: "embedded" \| "center" \| "docked"/);
  assert.match(view, /const usageTriggerContent[\s\S]{0,350}?variant="ring"/);
  assert.match(view, /dailyAllowance \?[\s\S]{0,200}?\{dailyAllowance\}/);
});

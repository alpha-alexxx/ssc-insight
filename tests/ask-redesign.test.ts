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
const beamHook = source("src/features/ai/client/use-composer-beam.ts");
const schedule = source("src/app/(workspace)/ask/_ask/todo-schedule-picker.tsx");
const datePicker = source("src/components/ui/date-range-picker.tsx");

test("Plan Todo applies draft dates without scheduling generation or writes", () => {
  assert.match(
    view,
    /<TodoSchedulePicker[\s\S]{0,200}?value=\{todoWindow\}[\s\S]{0,160}?onValueChange=\{setTodoWindow\}[\s\S]{0,160}?disabled=\{toolBusy\}/,
  );
  assert.match(schedule, /<DateRangePicker[\s\S]{0,2200}?onOpenChange=\{setOpen\}/);
  assert.match(schedule, /panelLabel="Schedule task"/);
  assert.match(schedule, /href="\/settings\?section=reminders"/);
  assert.match(
    schedule,
    /Apply keeps these dates with your prompt; it does not generate or save tasks/,
  );
  assert.match(schedule, /In-app only; no push or scheduled runs/);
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
  assert.match(composer, /text-\[16px\][\s\S]{0,300}?sm:text-\[14px\]/);
  assert.match(
    composer,
    /placeholder:text-xs placeholder:text-muted-foreground/,
    "all composer modes share a 12px placeholder while typed phone input remains zoom-safe",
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
  assert.match(
    composer,
    /data-composer-command-chip=\{contextChip\.id\}[\s\S]{0,900}?h-auto min-h-5[\s\S]{0,220}?text-\[0\.5rem\] leading-3 font-semibold/,
    "selected tool chip uses compact 8px copy",
  );
  assert.doesNotMatch(
    composer,
    /data-composer-command-chip=\{contextChip\.id\}[\s\S]{0,900}?pointer-coarse:min-h-11/,
    "selected tool chip stays compact on mobile",
  );
  assert.match(messageEdit, /text-ask leading-\[1\.6\]/, "sent user copy matches the answer scale");
  assert.doesNotMatch(messageEdit, /text-\[14px\] leading-\[1\.5\]/, "no larger user bubble copy");
});

test("composer icons are 28px circles with a separated 44px coarse-pointer hit area", () => {
  assert.match(composer, /rounded-\[var\(--radius-2xl\)\] border bg-card/);
  assert.match(
    composer,
    /const COMPOSER_BUTTON =\s*\n\s*"relative isolate flex size-7 shrink-0 items-center justify-center rounded-full"/,
  );
  assert.match(composer, /before:size-7 before:rounded-full before:bg-secondary/);
  assert.match(
    composer,
    /pointer-coarse:after:-inset-2/,
    "a 44px touch area does not enlarge the visible circle",
  );
  assert.match(
    composer,
    /className="flex shrink-0 items-center gap-related pointer-coarse:gap-4"/,
    "adjacent coarse-pointer hit areas do not overlap",
  );
  assert.match(composer, /before:bg-primary/, "Send and Stop preserve their primary circle");
  assert.match(composer, /className="relative px-related pt-attached"/);
  assert.match(
    composer,
    /const COMPOSER_INNER_RADIUS = "rounded-\[calc\(var\(--radius-2xl\)-var\(--space-related\)\)\]"/,
  );
  assert.match(composer, /className="relative px-related pt-attached"/);
  assert.match(
    composer,
    /className="flex min-h-12 flex-wrap items-end gap-related px-related pb-related pt-attached sm:min-h-11"/,
  );
  assert.match(composer, /min-h-5 gap-attached \$\{COMPOSER_INNER_RADIUS\} px-attached py-0/);
});

test("attachment chips restore Hairline geometry without shrinking their touch target", () => {
  const chip = source("src/components/ui/attachment-chip.tsx");
  assert.match(
    composer,
    /const COMPOSER_ICON_BUTTON =[^;\n]*before:size-7 before:rounded-full before:bg-secondary/,
    "icon surfaces stay circular and secondary rather than enlarging their box",
  );
  assert.match(chip, /h-12 max-w-65 items-center gap-2\.5 rounded-xl/);
  assert.match(chip, /relative flex size-9 shrink-0 items-center justify-center/);
  const remove = chip.match(
    /aria-label=\{`Remove \$\{name\}`\}[\s\S]{0,1600}?className=\{`([^`]*)`\}/,
  );
  assert.ok(remove, "the remove control is present");
  assert.match(
    remove[1],
    /-right-1\.5 -top-1\.5 flex size-5/,
    "Hairline's original 20px corner button",
  );
  assert.match(remove[1], /after:absolute after:-inset-3/, "its independent hit area is 44px");
  assert.doesNotMatch(
    remove[1],
    /size-7|size-11/,
    "the hit area does not enlarge the visible glyph surface",
  );
  assert.match(
    remove[1],
    /\[@media\(hover:none\)\]:opacity-100/,
    "touch keeps the original visible",
  );
});

test("the Ask composer uses the Hairline badge and a visible, themed beam", () => {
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
  assert.match(
    composer,
    /data-composer-command-chip=\{contextChip\.id\}[\s\S]{0,900}?text-\[0\.5rem\] leading-3 font-semibold/,
  );
  assert.match(composer, /import \{ BorderBeam \} from "border-beam"/);
  assert.match(composer, /data-composer-beam-effect/);
  assert.match(composer, /active=\{borderBeam && !reduced\}/);
  assert.match(composer, /strength=\{1\}/, "beam is not dimmed below full strength");
  assert.match(
    composer,
    /opacity: calc\(var\(--beam-opacity-\{id\}, 1\) \* 0\.9\) !important/,
    "beam overrides the package's faint light-mode stroke opacity",
  );
  assert.match(composer, /color-mix\(in oklab, var\(--primary\)/);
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
  assert.match(view, /suppressed: streaming \|\| toolBusy \|\| !enabled \|\| limitHit/);
});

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
const corner = source("src/app/(workspace)/ask/_ask/tool-corner-tab.tsx");

test("Plan Todo applies draft dates without scheduling generation or writes", () => {
  assert.match(
    view,
    /<TodoSchedulePicker[\s\S]{0,200}?value=\{todoWindow\}[\s\S]{0,160}?onValueChange=\{setTodoWindow\}[\s\S]{0,160}?disabled=\{toolBusy\}/,
  );
  assert.match(schedule, /<DateRangePicker[\s\S]{0,3000}?onOpenChange=\{handleOpenChange\}/);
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
    /max-h-\[calc\(100dvh-1rem\)\]/,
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
  assert.match(view, /<ApprovalCard[\s\S]{0,700}?approveLabel="Discard"/);
  assert.match(view, /<Plan[\s\S]{0,120}?appliedPlan\.tasks/);
  assert.doesNotMatch(view, /presentation="receipt"/, "the applied plan stays unboxed like Chat");
});

test("the rail keeps device-local history searchable and gives rows a compact excerpt", () => {
  assert.match(history, /presentation\?: "sheet" \| "rail"/);
  assert.match(history, /New conversation/);
  assert.match(history, /Search chats/);
  assert.match(history, /<SearchInput/, "the history search uses the shared Hairline field");
  assert.doesNotMatch(history, /type="search"/, "no route-private search input");
  assert.match(history, /chat\.messages[\s\S]{0,180}?slice\(0, 96\)/);
  assert.match(history, /showExcerpt=\{presentation === "rail"\}/);
  assert.match(history, /group-focus-within\/row:opacity-100/);
});

test("Ask keeps a 12px readable floor with compact tool chips while phone inputs stay zoom-safe", () => {
  assert.match(markdown, /text-ask/);
  assert.match(composer, /text-\[1rem\][\s\S]{0,300}?sm:text-\[0\.875rem\]/);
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
  assert.match(corner, /data-composer-command-chip=\{id\}/);
  assert.match(corner, /text-\[0\.5rem\]/, "the compact chip keeps its 8px label");
  assert.match(corner, /aria-label=\{`Open \$\{label\} tool options`\}/);
  assert.match(corner, /aria-haspopup=\{popup\}/);
  assert.match(
    view,
    /popup=\{\s*tool.id === "plan-todo" \|\| tool.id === "analyse-mocks" \? "dialog" : "menu"\s*\}/,
  );
  assert.match(corner, /pointer-coarse:after:-top-3/, "only the coarse hit area grows");
  assert.match(view, /if \(toolDirty\)[\s\S]{0,160}?setPendingMode\(next\)/);
  assert.doesNotMatch(
    composer,
    /data-composer-command-chip=\{contextChip\.id\}/,
    "the floating corner replaces the permanent second bottom tool chip",
  );
  assert.match(messageEdit, /text-ask leading-\[1\.6\]/, "sent user copy matches the answer scale");
  assert.doesNotMatch(messageEdit, /text-\[14px\] leading-\[1\.5\]/, "no larger user bubble copy");
});

test("composer icons are 28px circles with a separated 44px coarse-pointer hit area", () => {
  assert.match(composer, /rounded-\[var\(--radius-2xl\)\] border bg-card/);
  assert.match(
    composer,
    /const COMPOSER_BUTTON = "relative isolate flex shrink-0 items-center justify-center rounded-full"/,
  );
  assert.match(composer, /before:size-7 before:rounded-full before:bg-secondary/);
  assert.match(
    composer,
    /const COMPOSER_TOUCH_TARGET =\s*\n\s*"after:absolute after:inset-0 after:content-\[''\] pointer-coarse:after:-inset-2"/,
    "a 44px touch area does not enlarge the visible circle",
  );
  assert.match(
    composer,
    /className="flex min-h-12 flex-wrap items-end gap-related px-related pb-related pt-attached sm:min-h-11"/,
  );
  assert.match(composer, /before:bg-primary/, "Send and Stop preserve their primary circle");
  assert.match(composer, /className="relative px-related pt-attached"/);
  const tray = source("src/app/(workspace)/ask/_ask/attachment-tray.tsx");
  assert.match(tray, /rounded-\[calc\(var\(--radius-2xl\)-var\(--space-related\)\)\]/);
  assert.match(tray, /flex items-center gap-2 text-xs/, "the two source chips share one row");
  assert.match(
    tray,
    /min-h-11 min-w-0 flex-1 basis-0 cursor-pointer items-center justify-center gap-1\.5[^"]*whitespace-nowrap/,
    "each chip grows to fill its half of the row on a single line",
  );
  assert.match(
    tray,
    /label="Upload files"[\s\S]*?aria-label="Cloud files"/,
    "the row offers Upload files then Cloud files",
  );
  assert.match(
    composer,
    /<Fold\s+show=\{trayOpen\}\s+reduced=\{reduced\}[\s\S]{0,260}?aria-label="Attachment sources"/,
    "the paperclip tray folds open and shut instead of popping",
  );
  assert.doesNotMatch(
    tray,
    /label="Photo"|label="Document"|Browse more|Upload from device|label="Camera"|capture="environment"/,
    "the retired camera option, split tiles and browse-more card stay gone",
  );
  assert.match(composer, /className="relative px-related pt-attached"/);
  assert.match(
    composer,
    /className="flex min-h-12 flex-wrap items-end gap-related px-related pb-related pt-attached sm:min-h-11"/,
  );
  assert.match(
    corner,
    /import \{ Badge \} from "@\/components\/ui\/badge"/,
    "the tool corner reuses the shared themed Badge",
  );
  assert.match(corner, /<Badge[\s\S]*?tone="primary"/, "the chip takes the active palette");
  assert.match(
    corner,
    /\[background:color-mix\(in_oklab,var\(--primary\)_12%,var\(--card\)\)\]/,
    "the badge fill is opaque and theme-tinted",
  );
  assert.match(corner, /h-5 max-w-full min-w-0/, "the badge keeps its compact 20px pill");
  assert.match(corner, /gap-0\.5 overflow-visible/, "the badge clip stays visible");
  assert.match(corner, /border-0/, "the badge has no border");
  assert.match(
    corner,
    /rounded-\[7px\][\s\S]*?\[corner-shape:squircle\]|\[corner-shape:squircle\][\s\S]*?rounded-\[7px\]/,
    "the compact chip is a squircle, not a stretched pill",
  );
  assert.match(
    corner,
    /px-0 py-0 text-primary/,
    "the chip adds no outer padding beyond icon, label and control",
  );
  assert.doesNotMatch(corner, /pointer-coarse:gap-/, "touch keeps the compact gap");
  assert.match(
    corner,
    /const TOUCH_TARGET = "after:absolute after:inset-0 after:content-\[''\]"/,
    "a 44px touch area does not enlarge the visible pill",
  );
  assert.match(corner, /flex h-5 min-w-0 items-center/, "the pill action stays 20px on touch");
  assert.match(corner, /pl-1\.5/, "the leading icon sits in its own 6px inset");
  assert.match(corner, /grid size-5 shrink-0 place-items-center/, "remove stays a 20px control");
  assert.match(corner, /pointer-coarse:after:-top-3/, "coarse hits grow vertically");
  assert.match(corner, /pointer-coarse:after:-right-6/, "remove grows into the trailing gutter");
  assert.match(
    corner,
    /font-sans text-\[0\.5rem\] leading-3 font-medium tracking-\[0\.1em\] uppercase/,
    "the chip uses the universal sans face, not mono",
  );
  assert.doesNotMatch(corner, /font-mono/, "the chip label leaves the mono face behind");
  assert.match(
    composer,
    /function ToolCornerSlot/,
    "the composer's corner slot owns the chip's entrance and exit",
  );
  assert.match(
    composer,
    /translate: shown \|\| reduced \? "0 -50%" : "0 calc\(-50% \+ 4px\)"/,
    "the chip rises out of the composer border instead of popping on top of it",
  );
  assert.match(
    composer,
    /const \{ mounted, shown: entered \} = usePresence\(open, exitMs\)/,
    "the chip stays mounted through its exit so removal sinks back into the border",
  );
  assert.doesNotMatch(
    composer,
    /animate-\[ui-pop-in/,
    "no part of the Ask chrome bounces in with the shared drop keyframe",
  );
  assert.doesNotMatch(
    corner,
    /border-(?:2|dashed|current|foreground)/,
    "the chip draws no outline or dashed keyline",
  );
  assert.doesNotMatch(
    corner,
    /pointer-coarse:(?:min-h-11|size-11|ml-4)/,
    "touch no longer bloats the visible chip",
  );
  assert.match(view, /rightAction=\{composerRightAction\}/);
  assert.match(view, /key="ask-composer"/);
  assert.match(composer, /data-composer-scope-capsule/);
  assert.match(
    composer,
    /className="absolute top-0 right-4 z-10 flex max-w-\[calc\(100%-var\(--space-12\)\)\]"/,
    "the pill slot straddles the composer border inside its corner radius",
  );
  assert.match(
    composer,
    /gridTemplateColumns: expanded \? "minmax\(0,1fr\)" : "minmax\(0,0fr\)"/,
    "the scoped control grows out from behind Send",
  );
  assert.match(
    composer,
    /grid-template-columns \$\{expanded \? "200ms var\(--ease-out-soft\)" : "140ms var\(--ease-in-soft\)"\}/,
    "one leftward morph: faster enter, faster collapse home",
  );
  assert.match(composer, /<Reveal reduced=\{reduced\}>\{rightAction\}<\/Reveal>/);
  assert.match(
    composer,
    /function ActionGlyph/,
    "Send, the spinner and Stop share one face and crossfade without remounting",
  );
  assert.match(
    source("src/components/ui/mention-menu.tsx"),
    /surfaceStyle\(shown, reduced, \{ lift: 4, scale: 0\.97, blur: 4, enterMs: 200, exitMs \}\)/,
    "the tool menu rises from its trigger and sinks back on exit",
  );
  assert.match(
    source("src/components/ui/mention-menu.tsx"),
    /usePresence\(open, reduced \? 0 : exitMs\)/,
    "the menu stays mounted while it animates out",
  );
});

test("attachment chips restore Hairline geometry without shrinking their touch target", () => {
  const chip = source("src/components/ui/attachment-chip.tsx");
  assert.match(
    composer,
    /const COMPOSER_ICON_BUTTON =[^;\n]*before:size-7 before:rounded-full before:bg-secondary/,
    "icon surfaces stay circular and secondary rather than enlarging their box",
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
  assert.match(
    chip,
    /function stem\(name: string\)/,
    "the title drops the extension the sub-line already shows",
  );
  assert.match(
    chip,
    /max-w-\[15ch\] truncate[^"]*sm:max-w-\[20ch\] lg:max-w-\[26ch\]/,
    "names shorten with the device width",
  );
  assert.match(chip, /useIconDrive\(\)/, "the whole chip drives the animated file glyph");
  assert.match(
    chip,
    /const imagePreview =\s*mime\.startsWith\("image\/"\) \|\|/,
    "only an image MIME may paint the thumbnail",
  );
  assert.match(
    chip,
    /const thumbnail =\s*imagePreview && previewUrl && failedPreview !== previewUrl \? previewUrl : undefined/,
    "a signed document URL or a failed image load falls back to the type glyph",
  );
  assert.match(
    chip,
    /onError=\{\(\) => setFailedPreview\(thumbnail\)\}/,
    "an expired signed URL drops to the glyph instead of a broken image",
  );
  assert.doesNotMatch(
    view,
    /previewUrl: result\.url \?\? undefined/,
    "a document upload never hands its signed PDF URL to the chip as a thumbnail",
  );
  const fileGlyphs = [...chip.matchAll(/<Icon name="(image|fileText|table|fileCode|file)"/g)].map(
    (match) => match[1],
  );
  assert.deepEqual(
    [...new Set(fileGlyphs)].sort(),
    ["file", "fileCode", "fileText", "image", "table"],
    "every file meaning stays on the animated icon facade",
  );
});

test("attachment file glyphs resolve to Huge animated icons", () => {
  const facade = source("src/components/ui/icon.tsx");
  assert.match(facade, /fileText: toIcon\(GoogleDocIcon\)/);
  assert.match(facade, /fileCode: toIcon\(CodeXmlIcon\)/);
  assert.match(facade, /table: toIcon\(TableIcon\)/);
  assert.match(facade, /file: toIcon\(File01Icon\)/);
  assert.match(facade, /image: toIcon\(Image01Icon\)/);
  const hugeBlock = facade.match(/import \{[^}]*\} from "@animateicons\/react\/huge";/)?.[0] ?? "";
  const lucideBlock =
    facade.match(/import \{[^}]*\} from "@animateicons\/react\/lucide";/)?.[0] ?? "";
  for (const glyph of ["GoogleDocIcon", "CodeXmlIcon", "TableIcon", "File01Icon", "Image01Icon"])
    assert.match(hugeBlock, new RegExp(`\\b${glyph}\\b`), `${glyph} comes from the Huge barrel`);
  assert.doesNotMatch(lucideBlock, /\bFileTextIcon\b/, "no lucide file glyph remains");
});

test("attachment chips show the real upload fraction while bytes are in flight", () => {
  assert.match(
    view,
    /const reportUploadProgress = React\.useCallback\(\(id: string, fraction: number\)/,
    "AskView owns the fraction-to-percent report",
  );
  assert.match(view, /progress=\{chip\.progress\}/, "the chip receives its upload fraction");
  const reports = view.match(/onProgress: \(fraction\) => reportUploadProgress\(/g) ?? [];
  assert.equal(reports.length, 3, "images, documents and cloud re-uploads all report progress");
});

test("the Ask composer has one floating tool corner and a monochrome pulse", () => {
  assert.match(corner, /data-composer-command-chip=\{id\}/);
  assert.match(corner, /aria-label=\{`Open \$\{label\} tool options`\}/);
  assert.match(corner, /aria-label=\{`Remove \$\{label\} tool`\}/);
  assert.match(corner, /onClick=\{onOpen\}/);
  assert.match(corner, /onClick=\{onRemove\}/);
  assert.match(
    corner,
    /trailing=\{[\s\S]*?aria-label=\{`Remove \$\{label\} tool`\}[\s\S]*?<Tooltip content=\{`Open \$\{label\} tool options`\}>/,
    "Remove is the badge's trailing action beside the independent primary button",
  );
  assert.match(
    view,
    /const contextChip: PromptComposerContextChip \| undefined =[\s\S]{0,1000}?: undefined/,
    "Chat contributes no tool corner; only the current Todo or Mock tool is active",
  );
  assert.match(view, /id: "plan-todo",\s+label: "Plan Todo"/);
  assert.match(view, /id: "add-mock",\s+label: "Add Mock"/);
  assert.match(
    view,
    /id: "plan-todo",\s+label: "Plan Todo",[\s\S]{0,200}?onOpen: \(\) => setTodoScopeOpen\(true\)/,
  );
  assert.match(
    composer,
    /contextChip\?\.label === "Add Mock"\s*\n\s*\? openPaletteFromCorner\s*\n\s*: \(contextChip\?\.onOpen \?\? openPalette\)/,
    "Mock uses the real shared tool palette from the floating corner",
  );
  assert.match(composer, /import \{ BorderBeam \} from "border-beam"/);
  assert.match(composer, /data-composer-beam-effect/);
  assert.match(composer, /active=\{borderBeam && !reduced\}/);
  assert.match(composer, /strength=\{0\.7\}/);
  assert.match(composer, /size="pulse-inner"/);
  assert.match(composer, /colorVariant="mono"/);
  assert.doesNotMatch(
    composer,
    /css=\{`/,
    "pulse-inner retains the package's monochrome effect instead of a themed conic beam",
  );
  assert.match(composer, /data-composer-beam-static/);
  assert.match(beamHook, /COMPOSER_BEAM_IDLE_MS = 20_000/);
  assert.doesNotMatch(
    beamHook,
    /"input",/,
    "capture-phase input must not race the controlled field",
  );
  assert.match(beamHook, /current\.active === active && current\.quietKey === ownedKey/);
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

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { transformSync } from "esbuild";
import { addIsoDays, istTodayIso } from "../src/features/study-plan/view-model";

const view = readFileSync("src/app/(workspace)/ask/_ask/ask-view.tsx", "utf8");
const composer = readFileSync("src/features/ai/client/prompt-composer.tsx", "utf8");
const schedule = readFileSync("src/app/(workspace)/ask/_ask/todo-schedule-picker.tsx", "utf8");
const datePicker = readFileSync("src/components/ui/date-range-picker.tsx", "utf8");
const todos = readFileSync("src/features/tasks/client/ai-composer.tsx", "utf8");

function section(source: string, from: string | string[], to: string) {
  const start = (Array.isArray(from) ? from : [from])
    .map((candidate) => source.indexOf(candidate))
    .filter((index) => index >= 0)
    .sort((a, b) => a - b)[0];
  const stop = source.indexOf(to, start);
  assert.ok(start >= 0 && stop > start, `${from} must remain a distinct host seam`);
  return source.slice(start, stop);
}

// Execute the exported pure date helpers without loading the component's CSS or React tree.
const helpersSource = todos.slice(
  todos.indexOf("export function isoToCalendarDate"),
  todos.indexOf("const DATE_CHOICES"),
);
const helpers = new Function(
  "istTodayIso",
  "addIsoDays",
  transformSync(helpersSource.replace(/^export /gm, ""), { loader: "ts" }).code +
    "return { isoToCalendarDate, calendarDateToIso, PLANNING_DATE_PRESETS };",
)(() => istTodayIso(), addIsoDays);

test("Todo defaults derive from IST helpers across the UTC midnight boundary", (context) => {
  const runtimeBoundary = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date("2025-01-01T18:29:59.000Z"));
  if (runtimeBoundary !== "2025-01-02") {
    context.skip(`Host Intl ignores Asia/Kolkata date: ${runtimeBoundary}, expected 2025-01-02`);
    return;
  }
  const host = section(view, "function initialTodoWindow", "export function AskView");
  assert.match(host, /const today = istTodayIso\(\)/);
  assert.match(host, /return \{ date: today, endDate: addIsoDays\(today, 6\) \}/);
  assert.match(view, /React\.useState<TodoWindow>\(initialTodoWindow\)/);
  context.mock.timers.enable({ apis: ["Date"], now: new Date("2025-01-01T18:29:59.000Z") });
  // 2025-01-02T00:00:59+05:30, still January 1 in UTC.
  const today = istTodayIso();
  assert.equal(today, "2025-01-02");
  assert.equal(addIsoDays(today, 6), "2025-01-08");
  const localToday = helpers.isoToCalendarDate(today);
  const preset = helpers.PLANNING_DATE_PRESETS.find(
    ({ label }: { label: string }) => label === "Next 7 days",
  );
  assert.ok(preset);
  const range = preset.range(localToday);
  assert.deepEqual(
    { start: helpers.calendarDateToIso(range.start), end: helpers.calendarDateToIso(range.end) },
    { start: today, end: addIsoDays(today, 6) },
  );
});

test("scope selection is independent from Send, with draft-only Apply and focus-restoring Cancel", () => {
  assert.match(schedule, /type="button"[\s\S]{0,450}?aria-label=\{rangeLabelText\}/);
  assert.match(schedule, /disabled=\{disabled\}[\s\S]{0,350}?pointer-coarse:after:-inset-2/);
  assert.match(schedule, /presets=\{PLANNING_DATE_PRESETS\}/);
  assert.match(
    schedule,
    /Apply keeps these dates with your prompt; it does not generate or save tasks/,
  );
  assert.match(
    datePicker,
    /const apply = \(\) => \{[\s\S]*?onValueChange\?\.\(draft\);[\s\S]*?request\(false\);/,
  );
  assert.match(datePicker, /triggerRef\.current\?\.focus\(\)/);
  assert.doesNotMatch(schedule, /fetch\(|api\(|setInterval|Notification/);
  assert.match(composer, /<Reveal[^>]*>\{rightAction\}<\/Reveal>\s*\{sendControl\}/);
  assert.match(composer, /type=\{action === "send" \? "submit" : "button"\}/);
  const stop = section(composer, 'if (action === "stop")', "        }");
  assert.ok(stop.indexOf("event.preventDefault();") >= 0);
  assert.ok(stop.indexOf("event.preventDefault();") < stop.indexOf("onStop?.();"));
});

test("the host draft survives tool arm, removal and dirty-tool guard decisions", () => {
  const mode = section(view, "const changeMode", "const reviewTask");
  assert.match(mode, /if \(toolDirty\)/);
  assert.match(mode, /setPendingMode\(next\)/);
  assert.doesNotMatch(mode, /setText\(""\)|setText\(/);
  const guard = section(view, 'title="Discard this unapplied draft?"', "<PromptComposer");
  assert.match(guard, /setPendingMode\(null\)/);
  assert.doesNotMatch(guard, /setText\(/);
  assert.match(view, /value=\{text\}\s*onValueChange=\{setText\}/);
});

test("only Send snapshots the prompt and both dates into the existing tool-run seam", () => {
  const send = section(view, "const send = React.useCallback", "const historyPanel");
  const branch = section(send, 'if (mode === "todos")', 'if (mode === "mock")');
  assert.match(branch, /prompt: value/);
  assert.match(branch, /date: todoWindow\.date/);
  assert.match(branch, /endDate: todoWindow\.endDate/);
  assert.match(branch, /signal: controller\.signal/);
  const analyse = section(
    send,
    'if (mode === "analyse")',
    "// Prepared screenshots ride with the turn",
  );
  assert.match(analyse, /prompt: value/);
  assert.match(analyse, /window: analysisWindow/);
  assert.match(analyse, /signal: controller\.signal/);
  assert.match(analyse, /setAnalysisRun\(/);
  assert.match(analyse, /setText\(""\)/);
  assert.match(
    view,
    /const \[analysisWindow, setAnalysisWindow\] = React\.useState<MockAnalysisWindow>\(/,
  );
  assert.match(view, /rightAction=\{composerRightAction\}/);
  assert.match(
    view,
    /<TodoSchedulePicker[\s\S]{0,180}?value=\{todoWindow\}[\s\S]{0,180}?onValueChange=\{setTodoWindow\}[\s\S]{0,180}?disabled=\{toolBusy\}/,
  );
  assert.match(view, /open=\{todoScopeOpen\}\s+onOpenChange=\{setTodoScopeOpen\}/);
  assert.match(view, /const \[todoScopeOpen, setTodoScopeOpen\] = React\.useState\(false\)/);
  assert.match(
    todos,
    /startAiRun\(\s*"\/api\/ai\/todos",[\s\S]{0,450}?prompt: askPrompt,[\s\S]{0,120}?date: askDate \|\| undefined,[\s\S]{0,120}?endDate: askEndDate \|\| undefined/,
  );
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

function cssBlock(css: string, selector: RegExp, label: string) {
  const match = css.match(selector);
  assert.ok(match?.[1], `missing ${label} CSS block`);
  return match[1];
}

const globalsSource = source("src/app/globals.css");
const themeToggleSource = source("src/components/theme-toggle.tsx");
const pageHeaderSource = source("src/components/page-header.tsx");
const mastheadSource = source("src/components/landing/masthead.tsx");
const signInSource = source("src/components/auth/sign-in-form.tsx");
const signUpSource = source("src/components/auth/sign-up-form.tsx");
const forgotSource = source("src/components/auth/forgot-form.tsx");
const examsSource = source("src/app/(workspace)/settings/_settings/exams-panel.tsx");
const dataPanelSource = source("src/app/(workspace)/settings/_settings/data-panel.tsx");
const securitySource = source("src/app/(workspace)/settings/_settings/security-panel.tsx");
const targetsSource = source("src/app/(workspace)/settings/_settings/targets-panel.tsx");
const remindersSource = source("src/app/(workspace)/settings/_settings/reminders-panel.tsx");
const mockFormSource = source("src/app/(workspace)/add/_add/mock-form.tsx");
const calendarViewSource = source(
  "src/app/(workspace)/calendar/_calendar/calendar-view.tsx",
);
const calendarToolbarSource = source(
  "src/app/(workspace)/calendar/_calendar/calendar/calendar-toolbar.tsx",
);
const calendarEventSource = source(
  "src/app/(workspace)/calendar/_calendar/event-dialog.tsx",
);
const calendarDayLedgerSource = source(
  "src/app/(workspace)/calendar/_calendar/calendar/day-ledger.tsx",
);
const calendarSurfaceSource = source(
  "src/app/(workspace)/calendar/_calendar/calendar/calendar-surface.tsx",
);
const calendarHeatmapSource = source(
  "src/app/(workspace)/calendar/_calendar/calendar/year-heatmap.tsx",
);
const calendarDayPanelSource = source(
  "src/app/(workspace)/calendar/_calendar/calendar/day-drawer.tsx",
);
const calendarLayersSource = source(
  "src/app/(workspace)/calendar/_calendar/calendar/layer-toggles.tsx",
);
const calendarEntriesSource = source(
  "src/app/(workspace)/calendar/_calendar/calendar/entry-rows.tsx",
);
const calendarPeriodSource = source(
  "src/app/(workspace)/calendar/_calendar/calendar/period-nav.tsx",
);
const calendarMonthSource = source(
  "src/app/(workspace)/calendar/_calendar/calendar/month-grid.tsx",
);
const calendarWeekSource = source(
  "src/app/(workspace)/calendar/_calendar/calendar/week-view.tsx",
);
const boardKanbanSource = source(
  "src/app/(workspace)/my-tasks/_tasks/board-kanban.tsx",
);
const myTasksViewSource = source(
  "src/app/(workspace)/my-tasks/_tasks/my-tasks-view.tsx",
);
const calendarRailSource = source(
  "src/app/(workspace)/my-tasks/_tasks/calendar-rail.tsx",
);
const taskToolbarSource = source(
  "src/app/(workspace)/my-tasks/_tasks/task-toolbar.tsx",
);
const aiDialogSource = source(
  "src/app/(workspace)/my-tasks/_tasks/ai-dialog.tsx",
);

const task5d1Sources = [
  ["board", boardKanbanSource],
  ["my tasks view", myTasksViewSource],
  ["calendar rail", calendarRailSource],
  ["task toolbar", taskToolbarSource],
] as const;

const task5c1Sources = [
  ["event dialog", calendarEventSource],
  ["day ledger", calendarDayLedgerSource],
  ["calendar surface", calendarSurfaceSource],
  ["year heatmap", calendarHeatmapSource],
  ["day panel", calendarDayPanelSource],
  ["layer toggles", calendarLayersSource],
  ["entry rows", calendarEntriesSource],
  ["period navigation", calendarPeriodSource],
  ["month grid", calendarMonthSource],
  ["week view", calendarWeekSource],
] as const;

const task5bSources = [
  ["exams", examsSource],
  ["data", dataPanelSource],
  ["security", securitySource],
  ["targets", targetsSource],
  ["reminders", remindersSource],
  ["add mock", mockFormSource],
] as const;

function classTokenCount(component: string, token: string) {
  let count = 0;
  for (const match of component.matchAll(/className="([^"]*)"/g)) {
    count += match[1].split(/\s+/).filter((entry) => entry === token).length;
  }
  return count;
}

function assertDeclarations(block: string, declarations: readonly RegExp[]) {
  for (const declaration of declarations) assert.match(block, declaration);
}







test("landing mobile menu trigger composes the shared ghost icon Button", () => {
  const start = mastheadSource.indexOf("MOBILE_NAV_TRIGGER");
  const trigger = mastheadSource.slice(
    start,
    mastheadSource.indexOf("</Button>", start) + "</Button>".length,
  );
  assert.match(trigger, /<Button/);
  assert.match(trigger, /variant="ghost"/);
  assert.match(trigger, /size="icon"/);
  assert.match(trigger, /type="button"/);
  assert.match(trigger, /aria-label="Open navigation"/);
  assert.match(trigger, /md:hidden/);
  assert.match(trigger, /<Icon name="menu"/);
  assert.doesNotMatch(trigger, /\bsize-9\b/);
  assert.doesNotMatch(trigger, /<button\b/);
});

/**
 * The phone bar is logo · theme · hamburger. Packing Log in / Sign up beside
 * the trigger pushed it past the viewport (21px clipped at 360px, 61px at
 * 320px, i.e. unreachable), so below `sm` the auth pair moves into the drawer
 * with the section links. The trigger itself must keep `md:hidden` so phones
 * never lose their only route to the sections.
 */
test("landing phone bar keeps the hamburger reachable and puts auth in the drawer", () => {
  // The bar's auth wrapper is hidden below `sm` and returns as a flex row.
  const wrapper = mastheadSource.match(
    /<div className="hidden items-center gap-3 sm:flex">([\s\S]*?)<\/div>/,
  );
  assert.ok(wrapper, "the bar's auth pair must sit in a `hidden … sm:flex` wrapper");
  assert.match(wrapper[1], /href="\/sign-in"/);
  assert.match(wrapper[1], /href="\/sign-up"/);

  // The theme toggle and the trigger column never shrink, so nothing can push
  // the hamburger out of the viewport.
  assert.match(mastheadSource, /flex shrink-0 items-center/);
  assert.match(mastheadSource, /className="shrink-0"/);

  // The drawer carries both auth destinations — always rendered, never gated
  // by a build flag (a method the provider has not enabled fails honestly at
  // the wire, so there is no disabled fallback to pin).
  assert.match(mastheadSource, /className=\{cn\(LINK_BUTTON\.primary, "w-full justify-center"\)\}/);
  assert.match(mastheadSource, /className=\{cn\(LINK_BUTTON\.ghost, "w-full justify-center"\)\}/);
  assert.match(mastheadSource, /href="\/sign-up"[\s\S]{0,200}Start For Free/);
  assert.match(mastheadSource, /href="\/sign-in"[\s\S]{0,220}I already have an account/);
  assert.doesNotMatch(mastheadSource, /Sign-in unavailable/);

  // Section links still close the sheet, and the section list is still shared.
  assert.match(mastheadSource, /onClick=\{close\}/);
  assert.match(mastheadSource, /\[\.\.\.NAV, \{ href: "#faq", label: "Questions" \}\]/);
});

test("auth CTAs inherit Button height while preserving width, states, and labels", () => {
  for (const [name, component, expectedButtons] of [
    ["sign in", signInSource, 5],
    ["sign up", signUpSource, 2],
    ["forgot password", forgotSource, 3],
  ] as const) {
    assert.doesNotMatch(component, /\bh-11\b/, `${name} retains h-11`);
    assert.equal(
      component.match(/className="w-full justify-center"/g)?.length,
      expectedButtons,
      `${name} full-width CTA count`,
    );
  }

  for (const fragment of [
    "disabled={form.formState.isSubmitting}",
    "disabled={requestForm.formState.isSubmitting}",
    "disabled={code.length !== 6 || status === \"verifying\"}",
    "Signing in…",
    "Sending…",
    "Verifying…",
    "Email me the code",
    "Verify and sign in",
  ]) {
    assert.ok(signInSource.includes(fragment), `sign-in contract lost: ${fragment}`);
  }
  for (const fragment of [
    "disabled={form.formState.isSubmitting}",
    "Creating account…",
    "Create account",
  ]) {
    assert.ok(signUpSource.includes(fragment), `sign-up contract lost: ${fragment}`);
  }
  for (const fragment of [
    "disabled={busy}",
    "Sending…",
    "Saving…",
    "Email me a reset code",
    "Set new password",
    '<Link href="/sign-in" className="w-full justify-center">',
    "Go to sign in",
    "onClick={onBack}",
  ]) {
    assert.ok(forgotSource.includes(fragment), `forgot contract lost: ${fragment}`);
  }
});

test("decorative plates and OTP/password compound control exceptions stay intact", () => {
  const authShell = source("src/components/auth/auth-shell.tsx");
  const brandPanel = source("src/components/auth/brand-panel.tsx");
  const authCard = source("src/components/auth/auth-card.tsx");
  const otp = source("src/components/code-input.tsx");
  const rails = source("src/components/auth/otp-rail.tsx");
  const password = source("src/components/password-input.tsx");
  const forgotPlate = source("src/components/auth/plates/forgot-plate.tsx");
  const signInPlate = source("src/components/auth/plates/sign-in-plate.tsx");

  // The brand plate keeps its tone-inverted eyebrow, and the split stage keeps
  // all three readings in the rotation (the task's own leads).
  assert.match(
    brandPanel,
    /aria-hidden="true"[\s\S]*?uppercase tracking-\[0\.14em\] text-primary-foreground\/70/,
  );
  for (const plate of ["SignInPlateArt", "SignUpPlateArt", "ForgotPlateArt"]) {
    assert.ok(authShell.includes(`<${plate} />`), `auth shell lost ${plate}`);
  }
  // The tilt surface stays decorative-only: its layers are hidden, the form is not.
  assert.match(authCard, /aria-hidden="true"/);
  assert.doesNotMatch(authCard, /aria-hidden="true"[^>]*>\s*\{children\}/);
  // The auth rail is one native input under a rail — never six fields.
  assert.equal(rails.match(/<input/g)?.length, 1);
  assert.match(rails, /autoComplete="one-time-code"/);
  assert.ok(otp.includes("h-10"));
  assert.ok(otp.includes("@min-[22rem]:h-11"));
  assert.ok(password.includes("size-7"));
  assert.ok(password.includes("aria-pressed"));
  assert.ok(forgotPlate.includes("tracking-[0.14em] text-primary-foreground/70"));
  assert.ok(forgotPlate.includes("font-serif text-2xl"));
  assert.ok(signInPlate.includes("text-[0.6875rem]"));
  assert.ok(signInPlate.includes("tracking-[0.14em] text-primary-foreground/70"));
});

test("Task 5B consumers use readable typography tokens", () => {
  const banned = /text-(?:\[10px\]|\[11px\]|\[0\.625rem\]|\[0\.6875rem\])(?=[\s"'])/;
  for (const [name, component] of task5bSources) {
    assert.doesNotMatch(component, banned, `${name} retains sub-floor visible type`);
  }

  for (const component of task5bSources.map(([, sourceText]) => sourceText)) {
    assert.match(
      component,
      /text-(?:xs|sm|\[13px\]|\[length:var\(--type-(?:label|secondary)\)\])/,
      "Task 5B consumer is missing its role-based typography token",
    );
  }
});

test("Task 5B Buttons inherit shared control sizing and the exam target action uses Button semantics", () => {
  for (const [name, component] of task5bSources) {
    assert.doesNotMatch(component, /\bh-(?:7|9)\b/, `${name} retains a fixed Button height`);
  }

  const targetAction = examsSource.slice(
    examsSource.lastIndexOf("<", examsSource.indexOf("aria-pressed={isTargeted}")),
    examsSource.indexOf("</", examsSource.indexOf("aria-pressed={isTargeted}")) + 80,
  );
  assert.match(targetAction, /^<Button/);
  assert.match(targetAction, /type="button"/);
  assert.match(targetAction, /size="sm"/);
  assert.match(targetAction, /variant=\{isTargeted \? "secondary" : "outline"\}/);
  assert.match(targetAction, /aria-pressed=\{isTargeted\}/);
  assert.match(targetAction, /disabled=\{busy \|\| enabledKeys\.length === 0 \|\| isTargeted\}/);
  assert.match(targetAction, /onClick=\{onTargeted\}/);
  // Hairline rebuild: the targeted state is the primary tone (was accent ink).
  assert.match(targetAction, /isTargeted[\s\S]*?text-primary/);
  assert.match(targetAction, /enabledKeys\.length === 0[\s\S]*?text-muted-foreground/);
  assert.match(targetAction, /Enable a tier first/);
  assert.match(targetAction, /This is the exam the workspace follows/);
  assert.match(targetAction, /Make this the exam the workspace follows/);
  assert.doesNotMatch(targetAction, /px-\d|py-\d|text-\[0\./);
});

test("Task 5B action clusters and stacked footers use their audited roles", () => {
  // Hairline rebuild: the legacy .action-row/.action-row-stack roles are gone
  // from every settings panel; clusters are plain token classes now.
  for (const [name, component] of task5bSources) {
    assert.doesNotMatch(
      component,
      /action-row(?:-stack)?/,
      `${name} retains a legacy action-row class`,
    );
  }
  // Exams keeps one phone-full-width primary action (create custom exam).
  assert.match(examsSource, /max-sm:w-full/);
  // The import actions keep a wrapping, phone-safe cluster.
  assert.match(dataPanelSource, /mt-4 flex flex-wrap items-center gap-2 sm:justify-start/);
  // Security's confirmations ride Hairline Dialog footers: one dialog per
  // auth action, each with a destructive left of its cancel.
  assert.equal(securitySource.match(/<Dialog\b/g)?.length ?? 0, 5);
  assert.equal(securitySource.match(/variant="destructive"/g)?.length ?? 0, 3);
  // Mock form (Hairline rebuild): the sticky footer keeps a wrapping,
  // phone-safe actions cluster instead of the legacy .action-row-stack role.
  assert.match(
    mockFormSource,
    /sticky bottom-0[\s\S]*?className="flex flex-wrap gap-3 sm:w-auto"/,
  );
  // …and the import actions keep a wrapping row instead of .action-row.
  assert.match(mockFormSource, /className="mt-5 flex flex-wrap gap-3"/);
});

test("Task 5B mixed input, slider, time, and score rows stay role-appropriate", () => {
  const targetMarks = targetsSource.indexOf("Target marks");
  const tierTargetControls = targetsSource.slice(
    targetsSource.lastIndexOf("<div", targetMarks),
    targetsSource.indexOf("</li>", targetMarks),
  );
  const goalPercentile = targetsSource.indexOf("Goal percentile");
  const percentileControls = targetsSource.slice(
    targetsSource.lastIndexOf("<div", goalPercentile),
    targetsSource.indexOf("</li>", goalPercentile),
  );
  const quietHoursStart = remindersSource.indexOf('name="quietHours.start"');
  const quietHours = remindersSource.slice(
    remindersSource.lastIndexOf("<RevealItem", quietHoursStart),
    remindersSource.indexOf("{formState.errors.quietHours"),
  );
  const scoreSummary = mockFormSource.slice(
    mockFormSource.indexOf('className="sticky bottom-0'),
    mockFormSource.indexOf(
      'className="flex flex-wrap gap-3 sm:w-auto"',
      mockFormSource.indexOf('className="sticky bottom-0'),
    ),
  );

  assert.match(tierTargetControls, /flex flex-wrap items-end/);
  assert.match(percentileControls, /flex flex-wrap items-center/);
  assert.match(quietHours, /flex flex-wrap items-end/);
  assert.match(scoreSummary, /flex flex-wrap items-center justify-between/);
  for (const mixedRow of [tierTargetControls, percentileControls, quietHours, scoreSummary]) {
    assert.doesNotMatch(mixedRow, /action-row(?:-stack)?/);
  }
});

test("Task 5B presentation edits preserve audited handlers, conditions, and labels", () => {
  for (const fragment of [
    "onClick={onTargeted}",
    "disabled={busy || enabledKeys.length === 0 || isTargeted}",
    '{isTargeted ? "Your exam" : "Set as your exam"}',
  ]) {
    assert.ok(examsSource.includes(fragment), `exam contract lost: ${fragment}`);
  }
  for (const fragment of [
    "onClick={onDownloadSafety}",
    "onClick={onOpenReplace}",
    "onClick={onReset}",
    "disabled={busy || !safetyDownloaded}",
  ]) {
    assert.ok(dataPanelSource.includes(fragment), `data contract lost: ${fragment}`);
  }
  for (const fragment of [
    "onClick={() => setRegenerateOpen(true)}",
    "onClick={() => setDisableOpen(true)}",
    "onClick={() => setEnrollOpen(true)}",
    "onSubmit={resetForm.handleSubmit",
  ]) {
    assert.ok(securitySource.includes(fragment), `security contract lost: ${fragment}`);
  }
  for (const fragment of [
    "onValueChange={([next]) => onChange(String(next))}",
    "disabled={pending || invalid}",
    `title="Remove this tier's own target and use the structure default"`,
  ]) {
    assert.ok(targetsSource.includes(fragment), `target contract lost: ${fragment}`);
  }
  for (const fragment of [
    'name="quietHours.start"',
    'name="quietHours.end"',
    "onCheckedChange={field.onChange}",
  ]) {
    assert.ok(remindersSource.includes(fragment), `reminder contract lost: ${fragment}`);
  }
  for (const fragment of [
    "onClick={importPaste}",
    "onClick={() => void importWithAi()}",
    "onSubmit={save}",
    "loading={busy}",
    '"Saving…"',
  ]) {
    assert.ok(mockFormSource.includes(fragment), `mock form contract lost: ${fragment}`);
  }
});

test("Task 5C1 Calendar prose uses readable role tokens with only the documented decorative numeral exception", () => {
  const decorativeTodayNumeral =
    /<span className="font-serif text-\[11px\] font-semibold text-primary" aria-hidden="true">[\s\S]*?<\/span>/;
  assert.match(calendarMonthSource, decorativeTodayNumeral);

  /* Hairline rebuild: the readable floor is 11px (Hairline's own type
     scale), so only sub-11px visible type is banned. */
  const banned =
    /text-(?:\[9px\]|\[10px\]|\[0\.625rem\]|\[0\.6875rem\])(?=[\s"'])/;
  for (const [name, component] of task5c1Sources) {
    const visibleSource =
      name === "month grid" ? component.replace(decorativeTodayNumeral, "") : component;
    assert.doesNotMatch(
      visibleSource,
      banned,
      `${name} retains ordinary sub-floor visible type`,
    );
  }

  for (const [name, component] of task5c1Sources) {
    /* Hairline rebuild: period navigation's only own copy (the "Any date
       works…" hint) is owned by the Hairline DatePicker's Field, so its type
       sizes live in that component rather than in this source. The day panel
       likewise owns no copy of its own — its visible type is the ledger's and
       the Sheet chrome's, and its only literal is sr-only. */
    if (name === "period navigation" || name === "day panel") continue;
    assert.match(
      component,
      /text-\[(?:11|12|13)(?:\.\d+)?px\]/,
      `${name} is missing readable typography sizes`,
    );
  }
});

test("Task 5C1 Calendar controls consume shared target and field contracts", () => {
  /* Hairline rebuild: the date jump is the Hairline DatePicker (typed or
     picked, plain YYYY-MM-DD values) rather than a raw Input type="date". */
  assert.match(calendarPeriodSource, /import\s+\{\s*DatePicker\s*\}/);
  assert.match(
    calendarPeriodSource,
    /<DatePicker[\s\S]*?value=\{selected\}[\s\S]*?onValueChange=\{\(value\) => \{[\s\S]*?onSelect\(value\)/,
  );
  assert.doesNotMatch(calendarPeriodSource, /<input\b|\bh-9\b/);

  /* Hairline rebuild: the close affordance and the checkbox glyphs are owned
     by the Hairline Dialog and Checkbox components. */
  assert.match(calendarEventSource, /<Dialog[\s\S]*?open=\{!!task\}/);
  const checkboxControls = [...calendarEventSource.matchAll(/<Checkbox/g)].length;
  assert.equal(checkboxControls, 2);
  for (const match of [...calendarEventSource.matchAll(/<Checkbox[\s\S]*?aria-label=\{`Mark/g)]) {
    assert.ok(match[0].length > 0, "Hairline checkbox missing its accessible name");
  }
  assert.match(calendarDayLedgerSource, /onClick=\{onMarkAllDone\}/);

  /* The redesign's two new surfaces carry the same contracts: the heatmap's
     cells are real (focusable, selectable) controls, and the day panel is the
     house Sheet with one edge per breakpoint. */
  assert.match(
    calendarHeatmapSource,
    /tabIndex=\{d\.idx === tabIdx \? 0 : -1\}/,
    "heatmap cells are not focusable controls",
  );
  assert.match(
    calendarHeatmapSource,
    /onClick=\{\(\) => !future && onCellSelect\?\.\(dateIso\)\}/,
    "heatmap cells are missing the shared activation target",
  );
  assert.match(
    calendarDayPanelSource,
    /side=\{isMobile \? "bottom" : "right"\}/,
    "the day panel must peek from the right on desktop and sheet up on phones",
  );
  assert.match(
    calendarDayPanelSource,
    /<DayLedger \{\.\.\.ledger\} \/>/,
    "the day panel body must be the one DayLedger",
  );
  /* The drawer's header IS the ledger's margin header: the Sheet runs
     headerless (✕ floats over that row) and the ledger is a full-bleed body
     — no nested card, no default Sheet gutter. */
  assert.match(
    calendarDayPanelSource,
    /\bheaderless\b/,
    "the day panel must not render the Sheet's built-in header row",
  );
  assert.match(
    calendarDayPanelSource,
    /contentClassName="min-h-0 flex-1 overflow-y-auto overscroll-contain/,
    "the day panel content must be full-bleed (no Sheet gutter padding)",
  );
  assert.doesNotMatch(
    calendarDayLedgerSource,
    /rounded-2xl bg-card/,
    "the ledger must be the drawer's full-bleed body, not a nested card",
  );
  assert.match(
    calendarDayLedgerSource,
    /gap-y-1 pr-10/,
    "the ledger header must reserve room for the floating close button",
  );

  for (const [name, component] of task5c1Sources) {
    /* Hairline rebuild: min-h-9 (36px) is the shared touch floor, so only the
       old fixed heights and custom halos are banned. */
    assert.doesNotMatch(
      component,
      /\bmin-h-10\b|after:-inset-/,
      `${name} retains fixed or custom target geometry`,
    );
  }
});

test("Task 5C1 Calendar action groups use their audited intrinsic and stacked roles", () => {
  /* Hairline rebuild: the overlays own their footers (Dialog/Sheet footer
     props), so the legacy action-row roles no longer appear in the calendar
     sources; the day ledger's actions are plain wrapping flex rows. */
  assert.equal(classTokenCount(calendarHeatmapSource, "action-row-stack"), 0);
  assert.equal(classTokenCount(calendarHeatmapSource, "action-row"), 0);
  assert.equal(classTokenCount(calendarDayPanelSource, "action-row-stack"), 0);
  assert.equal(classTokenCount(calendarDayPanelSource, "action-row"), 0);
  assert.equal(classTokenCount(calendarEventSource, "action-row-stack"), 0);
  assert.equal(classTokenCount(calendarEventSource, "action-row"), 0);
  assert.equal(classTokenCount(calendarDayLedgerSource, "action-row"), 0);
  assert.equal(classTokenCount(calendarDayLedgerSource, "action-row-stack"), 0);
});

test("Task 5C1 presentation edits preserve Calendar callbacks, labels, and selection semantics", () => {
  for (const fragment of [
    "if (!open) onClose()",
    "onToggleRevision(",
    "!day.revisionDone.includes(String(revisionIndex))",
    "onToggleChecklist(day, item.id, !item.done)",
    "onClick={() => onOpenPlanDay(task.date)}",
    "onClick={() => onToggleComplete(task)}",
  ]) {
    assert.ok(calendarEventSource.includes(fragment), `event contract lost: ${fragment}`);
  }
  for (const fragment of [
    "onClick={onMarkAllDone}",
    "onAddPersonal(date)",
    "onAddMock(date)",
    "href={`/plan/${date}`}",
  ]) {
    assert.ok(calendarDayLedgerSource.includes(fragment), `ledger contract lost: ${fragment}`);
  }
  for (const fragment of [
    "heatmapValues(index)",
    "onCellSelect?.(dateIso)",
    "tabIndex={d.idx === tabIdx ? 0 : -1}",
  ]) {
    assert.ok(calendarHeatmapSource.includes(fragment), `heatmap contract lost: ${fragment}`);
  }
  for (const [component, fragments] of [
    [calendarLayersSource, ["onClick={() => onToggle(layer, !active)}", "aria-pressed={active}"]],
    [calendarPeriodSource, ["onClick={() => onStep(-1)}", "onClick={() => onStep(1)}", "if (value) onSelect(value)"]],
    [
      calendarMonthSource,
      [
        "aria-label={label}",
        "onClick={onSelect}",
        "tabIndex={isTabStop ? 0 : -1}",
        "<ProgressRing progress={ring} size={12} />",
        "const ring = progressFraction(units)",
      ],
    ],
    [
      calendarWeekSource,
      [
        "aria-label={label}",
        "onClick={onSelect}",
        "aria-pressed={isSelected}",
        "const ring = progressFraction(units)",
        "istTimeLabel(now)",
      ],
    ],
    [calendarDayPanelSource, ["side={isMobile ? \"bottom\" : \"right\"}"]],
    [
      calendarViewSource,
      [
        'mode === "month"',
        "onCellSelect={selectDay}",
        "open={dayDrawerOpen}",
      ],
    ],
  ] as const) {
    for (const fragment of fragments) {
      assert.ok(component.includes(fragment), `Calendar contract lost: ${fragment}`);
    }
  }
});

test("Task 5C2 Calendar local folds query their named containers", () => {
  assert.match(
    calendarViewSource,
    /className="[^"]*@container\/cal-page"/,
  );
  /* The KPI summary and year progress sit above the calendar on every
     breakpoint: plain DOM order, no order utilities, no container-gated
     flips. The surface region must stay free of viewport-order hacks. */
  for (const fragment of [
    'className="cal-strip"',
    'className="cal-heatmap mt-4"',
    'className="cal-toolbar-slot mt-4"',
    'className="cal-surface mt-4 min-w-0"',
    "cal-heatmap mt-4",
  ]) {
    assert.ok(calendarViewSource.includes(fragment), `Calendar section order missing: ${fragment}`);
  }
  assert.doesNotMatch(calendarViewSource, /order-\d/);
  const surfaceStart = calendarViewSource.indexOf(
    '<div className="cal-surface mt-4',
  );
  const drawerStart = calendarViewSource.indexOf("<DayDrawer", surfaceStart);
  assert.notEqual(surfaceStart, -1, "missing Calendar surface region");
  assert.notEqual(drawerStart, -1, "missing day panel region");
  const surfaceBody = calendarViewSource.slice(surfaceStart, drawerStart);
  assert.doesNotMatch(surfaceBody, /\b(?:md|xl):/);
  assert.ok(calendarViewSource.includes("open={dayDrawerOpen}"));
  assert.ok(calendarViewSource.includes("onCellSelect={selectDay}"));
  assert.ok(calendarViewSource.includes('mode === "month" ?'));

  assert.match(
    calendarToolbarSource,
    /className="[^"]*@container\/cal-toolbar/,
  );
  const titleNavStart = calendarToolbarSource.indexOf(
    '<div className="flex flex-col gap-2',
  );
  const titleNavEnd = calendarToolbarSource.indexOf("<PeriodNav", titleNavStart);
  assert.notEqual(titleNavStart, -1, "missing toolbar title/navigation region");
  assert.notEqual(titleNavEnd, -1, "missing toolbar period navigation");
  const titleNavigation = calendarToolbarSource.slice(titleNavStart, titleNavEnd);
  for (const fragment of [
    "@lg/cal-toolbar:flex-row",
    "@lg/cal-toolbar:items-center",
    "@lg/cal-toolbar:justify-between",
    "@lg/cal-toolbar:text-[1.25rem]",
    "@lg/cal-toolbar:justify-end",
  ]) {
    assert.ok(titleNavigation.includes(fragment), `Title/navigation fold missing: ${fragment}`);
  }
  assert.doesNotMatch(titleNavigation, /\bsm:/);
  assert.ok(titleNavigation.includes('aria-live="polite"'));

  const modeLayersStart = calendarToolbarSource.indexOf(
    '<div className="mt-2 flex flex-col gap-2',
  );
  const modeLayersEnd = calendarToolbarSource.indexOf(
    "<LayerToggles",
    modeLayersStart,
  );
  assert.notEqual(modeLayersStart, -1, "missing toolbar mode/layers region");
  assert.notEqual(modeLayersEnd, -1, "missing toolbar layer controls");
  const modeLayers = calendarToolbarSource.slice(modeLayersStart, modeLayersEnd);
  for (const fragment of [
    "@lg/cal-toolbar:flex-row",
    "@lg/cal-toolbar:flex-wrap",
    "@lg/cal-toolbar:items-center",
    "@lg/cal-toolbar:justify-between",
    "@lg/cal-toolbar:w-auto",
    "@lg/cal-toolbar:flex-none",
  ]) {
    assert.ok(modeLayers.includes(fragment), `Mode/layers fold missing: ${fragment}`);
  }
  assert.doesNotMatch(modeLayers, /\bsm:/);
  assert.ok(modeLayers.includes("max-[359px]:hidden"));
  assert.ok(modeLayers.includes('label="Calendar view"'));

  /* Four layers do not fit one 375px row: the group folds to a 2x2 block on a
     narrow toolbar and becomes one inline row from `lg`. */
  const layerGroupStart = calendarLayersSource.indexOf(
    'className="grid w-full grid-cols-2',
  );
  const layerGroupEnd = calendarLayersSource.indexOf('"\n    >', layerGroupStart);
  assert.notEqual(layerGroupStart, -1, "missing LayerToggles group class");
  assert.notEqual(layerGroupEnd, -1, "missing LayerToggles group class end");
  const layerGroupClass = calendarLayersSource.slice(layerGroupStart, layerGroupEnd);
  for (const fragment of [
    "@min-[420px]:grid-cols-4",
    "@lg/cal-toolbar:inline-flex",
    "@lg/cal-toolbar:w-auto",
    "@lg/cal-toolbar:[&>button]:flex-none",
  ]) {
    assert.ok(layerGroupClass.includes(fragment), `Layer fold missing: ${fragment}`);
  }
  assert.doesNotMatch(layerGroupClass, /\bsm:/);

  /* Hairline rebuild: the event dialog is the Hairline Dialog; its revision
     matrix folds on the viewport sm breakpoint instead of a named container
     (the dialog sizes itself). */
  assert.match(
    calendarEventSource,
    /<Dialog[\s\S]*?open=\{!!task\}/,
  );
  const revisionStart = calendarEventSource.indexOf('<dl className="mt-4');
  const revisionEnd = calendarEventSource.indexOf("</dl>", revisionStart);
  assert.notEqual(revisionStart, -1, "missing event revision matrix");
  assert.notEqual(revisionEnd, -1, "missing event revision matrix end");
  const revisionMatrix = calendarEventSource.slice(revisionStart, revisionEnd);
  assert.ok(revisionMatrix.includes("sm:grid-cols-3"));
  assert.doesNotMatch(revisionMatrix, /@sm\/event-dialog/);
});

test("Task 5D1 My Tasks prose uses readable role tokens with only the documented board initial exception", () => {
  /* The board's link-host initial is decorative and aria-hidden — the one
     documented exception. Strip it before scanning. */
  const visible = (name: string, component: string) =>
    name === "board" ? component.replace("text-[8px]", "") : component;

  /* Hairline rebuild: the readable floor is 11px (Hairline's own type
     scale), so only sub-11px visible type is banned. */
  const banned =
    /text-(?:\[8px\]|\[9px\]|\[10px\]|\[0\.5625rem\]|\[0\.625rem\]|\[0\.6875rem\])(?=[\s"'])/;
  for (const [name, component] of task5d1Sources) {
    assert.match(
      boardKanbanSource,
      /bg-muted text-\[8px\] font-semibold uppercase/,
      "the documented board initial exception must exist for the strip to be honest",
    );
    assert.doesNotMatch(
      visible(name, component),
      banned,
      `${name} retains ordinary sub-floor visible type`,
    );
  }

  for (const [name, component] of task5d1Sources) {
    assert.match(
      component,
      /text-\[(?:11|12|13)(?:\.\d+)?px\]/,
      `${name} is missing readable typography sizes`,
    );
  }
});

test("Task 5D1 route controls inherit shared target and control contracts", () => {
  const filterChipRegion = myTasksViewSource.slice(
    myTasksViewSource.indexOf("activeEntries.length > 0"),
    myTasksViewSource.indexOf("{selecting &&"),
  );
  assert.match(
    filterChipRegion,
    /rounded-full bg-primary\/10[\s\S]*?min-h-8/,
  );
  const clearAllStart = filterChipRegion.indexOf("Clear all");
  const clearAllButton = filterChipRegion.slice(
    Math.max(0, filterChipRegion.lastIndexOf("<button", clearAllStart)),
    filterChipRegion.indexOf("</button>", clearAllStart),
  );
  assert.match(clearAllButton, /min-h-8/);
  assert.match(clearAllButton, /text-\[11px\]/);

  /* Phone controls keep the 44px floor; the calendar trigger is its own
     labeled button. */
  const triggerLabel = taskToolbarSource.indexOf('aria-label="Open the task calendar"');
  const calendarTrigger = taskToolbarSource.slice(
    Math.max(0, taskToolbarSource.lastIndexOf("<Button", triggerLabel)),
    taskToolbarSource.indexOf("</Button>", triggerLabel),
  );
  assert.match(calendarTrigger, /variant="outline"/);
  assert.match(calendarTrigger, /name="calendar"/);

  for (const [name, component] of task5d1Sources) {
    assert.doesNotMatch(
      component,
      /\bh-7\b/,
      `${name} retains a fixed control height`,
    );
    assert.doesNotMatch(component, /text-\[0\.8125rem\]/);
  }
});

test("Task 5D1 footers use their audited stacked and wrapping roles", () => {
  /* Hairline rebuild: the overlays own their footers (the Dialog footer
     prop), so the legacy action-row roles no longer appear in these
     sources; the remaining footers are plain wrapping flex rows. */
  assert.equal(classTokenCount(myTasksViewSource, "action-row-stack"), 0);
  assert.equal(classTokenCount(myTasksViewSource, "action-row"), 0);
  assert.equal(classTokenCount(boardKanbanSource, "action-row"), 0);

  const taskFooter = myTasksViewSource.slice(
    myTasksViewSource.indexOf("Move to Trash?"),
    myTasksViewSource.indexOf("</Dialog>", myTasksViewSource.indexOf("Move to Trash?")),
  );
  assert.match(taskFooter, /footer=\{/);
  assert.match(taskFooter, /variant="ghost"[\s\S]*?Cancel/);

  const rescheduleFooter = myTasksViewSource.slice(
    myTasksViewSource.indexOf("<DatePicker"),
    myTasksViewSource.indexOf("</form>"),
  );
  assert.match(rescheduleFooter, /className="flex justify-end gap-2"/);
  assert.match(rescheduleFooter, /<Button[\s\S]*?variant="ghost"[\s\S]*?disabled=\{busy\}[\s\S]*?Cancel/);
  assert.match(
    rescheduleFooter,
    /<Button disabled=\{busy \|\| !newDate\}>Reschedule<\/Button>/,
  );

  /* The AI dialog's discard guard lives in its own footer — never a nested
     modal. */
  assert.ok(aiDialogSource.includes("Discard this unapplied draft?"));
  assert.ok(aiDialogSource.includes("Keep editing"));
  assert.ok(aiDialogSource.includes('variant="page"'));
  assert.ok(aiDialogSource.includes('size="lg"'));
});

test("Task 5D1 local folds query named containers", () => {
  const pageRegion = myTasksViewSource.slice(
    myTasksViewSource.indexOf('aria-label="My tasks"'),
    myTasksViewSource.indexOf("</aside>"),
  );
  assert.match(
    pageRegion,
    /className="personal-workspace min-w-0 @container\/mt-page"/,
  );
  assert.ok(pageRegion.includes("@5xl/mt-page:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]"));
  assert.ok(pageRegion.includes("@5xl/mt-page:col-start-2"));
  assert.ok(pageRegion.includes("@5xl/mt-page:col-start-1"));
  assert.ok(pageRegion.includes("@5xl/mt-page:row-start-1"));
  /* The rail is sticky on wide containers, via container queries only. */
  assert.ok(pageRegion.includes("@5xl/mt-page:sticky"));
  assert.doesNotMatch(pageRegion, /\blg:/);

  /* The board is the adapted Hyperblur grouped list: fixed sections, WIP
     limit on In progress, Done collapsed by default. */
  assert.ok(boardKanbanSource.includes('aria-label="Task board"'));
  assert.ok(boardKanbanSource.includes('defaultCollapsed={["completed"]}'));
  assert.ok(boardKanbanSource.includes('accent="var(--primary)"'));
  const sections = boardKanbanSource.slice(
    boardKanbanSource.indexOf("const SECTIONS"),
    boardKanbanSource.indexOf("function sectionOf"),
  );
  const order = [
    "overdue",
    "todo",
    "in_progress",
    "completed",
    "undated",
  ].map((id) => sections.indexOf(`id: "${id}"`));
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
    "board sections must stay in work order: Overdue, To do, In progress, Done, Undated",
  );
  assert.match(sections, /id: "in_progress"[\s\S]*?limit: 5/);
  assert.match(sections, /id: "overdue"[\s\S]*?color: "var\(--destructive\)"/);
  assert.match(sections, /id: "completed"[\s\S]*?done: true/);

  const toolbarDesktop = taskToolbarSource.slice(
    taskToolbarSource.indexOf('<div className="hidden items-center gap-2 @lg/tasks-toolbar:flex">'),
    taskToolbarSource.indexOf('<div className="flex items-center gap-2 @lg/tasks-toolbar:hidden">'),
  );
  assert.match(
    toolbarDesktop,
    /className="hidden items-center gap-2 @lg\/tasks-toolbar:flex"/,
  );
  assert.ok(toolbarDesktop.includes("DropdownMenu"));
  assert.ok(toolbarDesktop.includes('variant="outline"'));
  assert.doesNotMatch(toolbarDesktop, /\bmd:/);
  const toolbarPhone = taskToolbarSource.slice(
    taskToolbarSource.indexOf('<div className="flex items-center gap-2 @lg/tasks-toolbar:hidden">'),
    taskToolbarSource.indexOf("{viewSegment}"),
  );
  assert.ok(toolbarPhone.includes("@lg/tasks-toolbar:hidden"));
  assert.doesNotMatch(toolbarPhone, /\bmd:/);
});

test("Task 5D1 presentation edits preserve route handlers and state contracts", () => {
  for (const fragment of [
    "patchFilters({ [entry.key]: \"all\" } as Partial<TaskFilters>)",
    "clearFilters();",
    "onClick={() => setGroupsOpen(true)}",
    "onPatchFilters({ priority: value })",
    "onPatchFilters({ group: group.id })",
    "onPatchFilters({ sort: value })",
    "onClick={() => setSheetOpen(true)}",
    'onStatus(task, "todo")',
    'onStatus(task, "in_progress")',
    'onStatus(task, "completed")',
    "onEdit(task)",
    "void bulkRescheduleApply()",
    "dueDate: newDate",
    "void board.fetchNextPage()",
    "<CalendarRail",
    "<BoardKanban",
    "<KpiStrip",
    "<DayList",
  ]) {
    assert.ok(
      myTasksViewSource.includes(fragment) ||
        boardKanbanSource.includes(fragment) ||
        taskToolbarSource.includes(fragment),
      `route contract lost: ${fragment}`,
    );
  }
  assert.ok(myTasksViewSource.includes('aria-label="Task calendar"'));
  /* The status contract: every board move goes through the version-checked
     status PATCH — never a derived boolean. */
  assert.ok(boardKanbanSource.includes('onStatus(task, done ? "todo" : "completed")'));
});

/* ---------------- Task 5E: the shared metric-strip family ---------------- */

const metricStripSource = source("src/components/metric-strip.tsx");
const kpiStripSource = source(
  "src/app/(workspace)/my-tasks/_tasks/kpi-strip.tsx",
);
const calendarMetricsSource = source(
  "src/app/(workspace)/calendar/_calendar/calendar/calendar-metrics.tsx",
);
const scoreMetricsSource = source(
  "src/app/(workspace)/performance/_performance/score-metrics.tsx",
);
const previewBandSource = source("src/components/performance-preview.tsx");
const planSectionsSource = source(
  "src/app/(workspace)/dashboard/_dashboard/dashboard-plan-sections.tsx",
);
const compareViewSource = source(
  "src/app/(workspace)/compare/_compare/compare-view.tsx",
);

test("Task 5E every KPI strip renders the shared metric band", () => {
  // The shared cell carries the band grammar: rolling figures, the ring slot,
  // the aria override, and custom column spans for the 5-cell plans.
  assert.match(metricStripSource, /export function MetricCell/);
  assert.match(metricStripSource, /export function MetricBand/);
  assert.match(metricStripSource, /ring\?: ReactNode/);
  assert.match(metricStripSource, /aria\?: string/);
  assert.match(metricStripSource, /className\?: string/);
  assert.match(metricStripSource, /NumberRoll/);

  // No surface keeps a private MetricCell clone; every strip imports the
  // shared family. The dashboard preview is deliberately not a strip any more:
  // it renders one trend plus a ruled readings row, so the figures it shows are
  // never a second KPI band beside the current-view strip above it.
  const consumers = [
    ["my-tasks kpi strip", kpiStripSource],
    ["calendar metrics", calendarMetricsSource],
    ["performance score band", scoreMetricsSource],
    ["today's plan sections", planSectionsSource],
    ["compare head cards", compareViewSource],
  ] as const;
  for (const [name, component] of consumers) {
    assert.match(
      component,
      /metric-strip"/,
      `${name} must import the shared metric family`,
    );
    assert.doesNotMatch(
      component,
      /function MetricCell\(/,
      `${name} must not keep a MetricCell clone`,
    );
  }

  // The group labels survive the consolidation.
  assert.match(kpiStripSource, /aria-label="Task overview"/);
  assert.match(calendarMetricsSource, /aria-label="Calendar overview"/);
  assert.match(scoreMetricsSource, /aria-label="Score summary"/);
  assert.match(planSectionsSource, /md:grid-cols-3/);

  // The dashboard preview is one trend with quiet readings, never a band.
  assert.match(previewBandSource, /Sparkline/);
  assert.match(previewBandSource, /<dl /);
  assert.doesNotMatch(previewBandSource, /MetricBand/);
  assert.doesNotMatch(previewBandSource, /MetricCell/);

  // The compare heads keep their slot letters and the baseline note.
  assert.match(compareViewSource, /SLOT_LETTERS\[index\]/);
  assert.match(compareViewSource, /Baseline · /);
});

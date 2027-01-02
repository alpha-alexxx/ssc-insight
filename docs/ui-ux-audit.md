# UI/UX audit — `auth/better-auth`

Static, ten-reviewer audit of every UI surface in SSC Insight, run with the
`ui-ux-pro-max` skill (`.agents/skills/ui-ux-pro-max`) against commit `c23b768`
on `auth/better-auth`, before the fixes in this branch.

- **Method:** read-only source review, contrast math from the OKLCH tokens in
  `src/app/globals.css`, and targeted `ui-ux-pro-max` searches (accessibility,
  forms, focus, icons, typography, motion, charts, Next.js). No browser or
  screen-reader session was run during the audit itself; rendered behaviour
  needs browser verification after the fixes.
- **Direction (owner decision):** preserve the Orbit Zone / Hairline identity.
  Fix defects, accessibility, contrast, consistency and "AI slop" tells — do
  not replace the visual language.
- **Totals:** 191 findings across 10 areas (5 critical, ~58 high, rest medium/low).
  Findings are tracked by area prefix; full detail lives in the audit threads.

## Reviewers

| #   | Area                               | Model               | Prefix   | Findings |
| --- | ---------------------------------- | ------------------- | -------- | -------- |
| 1   | Design system & shared primitives  | Claude Opus 5.6     | `DS-`    | 17       |
| 2   | Landing & public pages             | Gemini 4 Neon       | `LP-`    | 18       |
| 3   | Auth & onboarding                  | GPT-6.3 Astra       | `AUTH-`  | 17       |
| 4   | Workspace shell & settings         | Claude Opus 5.6     | `SHELL-` | 20       |
| 5   | Analytics views                    | Gemini 4 Neon       | `ANL-`   | 18       |
| 6   | Planner & tasks                    | GPT-6.3 Astra       | `PT-`    | 20       |
| 7   | Ask & AI UI                        | Kimi K3.1 Pro       | `ASK-`   | 17       |
| 8   | Storage, journal & recovery        | Gemini 4 Neon       | `SJR-`   | 19       |
| 9   | Accessibility & ARIA (WCAG 2.2 AA) | GPT-6.3 Astra       | `A11Y-`  | 25       |
| 10  | AI-slop, copy, consistency, perf   | DeepSeek V4.1 Flash | `F`      | 20       |

## Fix-first findings

### Data loss, false success, blocked actions

- **PT-01** Add / Create group / Reschedule buttons omit `type="submit"`, so
  primary form actions do nothing.
- **PT-02** Calendar task editor silently drops group, resource label and
  subtasks on save.
- **PT-03 / PT-04** Result editor and day notes announce "saved" before the
  write succeeds; failed or superseded writes still show success.
- **PT-07** Schedule rows are permanently deleted on one click with no
  confirmation or Undo.
- **SHELL-04** "Set from dashboard value" button is a no-op (`saveTarget`
  returns `true`).
- **SHELL-05** Quiet hours are saved but never applied to toasts.
- **SHELL-06** Backup and CSV exports fail silently; no busy state.
- **SHELL-08** Saving one target row resets unsaved edits in the other rows.
- **SJR-01** Storage usage dialog's "Empty Trash" purges permanently on one
  click with primary styling and no confirmation.
- **SJR-02** Mobile Trash cards nest a button inside a disabled button and hide
  all row actions.
- **SJR-08** Picker deletion runs from `Backspace`/`Delete` with no confirmation
  or Undo, and swallows errors.
- **PT-08** Single task deletion always shows success even when the request
  failed.
- **ASK-01 / ASK-02** Sent images are dropped from turns and from edit/retry;
  editing an earlier message silently erases later messages.
- **ANL-01 / ANL-02** Compare page sums subject percentages into a unitless
  hero figure; `ThresholdLine` says high-scoring mocks are red "alerts" that
  "would fire".

### Accessibility blockers (names, keyboard, focus, contrast)

- **SHELL-01 / A11Y-01** Collapsed sidebar links have no accessible name.
- **A11Y-02** Study-plan tree keydown handler steals Enter/Space from nested
  links and buttons.
- **A11Y-03** Command palette traps Tab and unreachable Retry.
- **A11Y-04** Global single-key shortcuts cannot be disabled; no modal guard.
- **A11Y-05** Score/sleep steppers cannot be typed into by keyboard and lack
  spinbutton semantics.
- **A11Y-07** Video player hides focusable controls and overrides Space on
  child buttons.
- **DS-03 / SJR-03** Dialogs that unmount on close skip focus return; at least
  13 call sites affected.
- **DS-04 / A11Y-11** `Select` does not forward id/`aria-invalid`/describedby
  to `PillSelect`.
- **DS-01** `Button` loading text defaults to "Saving" for delete, revoke,
  retry and other non-save actions.
- **DS-02** Toasts render beneath native dialog top layers, so in-dialog
  validation errors are dimmed, inert and unclickable.
- **DS-05 / A11Y-22** 76+ focus rings use `ring-ring/40-50` (≈1.8–2.4:1) instead
  of the shared solid ring.
- **SHELL-13 / DS-06 / AUTH-09** Light `--warning` and dark `--destructive`
  text sit at ≈3.2–3.5:1 across all six palettes.
- **DS-10** Resting field outlines ≈1.27–1.46:1; placeholders below AA.
- **SHELL-16 / A11Y-17** Skip link comes after the whole desktop sidebar.
- **SHELL-14** 2FA backup-code dialog is dismissible and loses the codes.
- **ASK-03 / A11Y-19** Streaming answer completion is not announced.
- **ASK-05** `--success` used as text is ≈2:1 on light surfaces.
- **AUTH-02/03/04** OTP errors vanish after 620 ms, resend failures are
  swallowed, reset rate-limit reasons are never shown.
- **AUTH-01** Two-factor sign-in has no backup-code path although Settings
  issues them.
- **AUTH-05** Competing auth methods can race while a request is pending.
- **LP-01** Public 404 calls authenticated `/api/search`, links to workspace
  routes, has no `<h1>`, inlines 193 KB of sprite base64.
- **LP-02** Landing forces `.dark` on SSR → full-page dark flash for light-mode
  visitors and stuck dark for no-JS light users.
- **LP-03** Dark-mode hero moon icons ≈2.02–2.89:1.
- **LP-06** Closing CTA outside `<main>`, skip link skips hero, FAQ nests `<h3>`.
- **LP-07** 940 ms mobile menu blocks link taps for ~580 ms; no-JS FAQ duplicates.
- **LP-08 / LP-09 / PT-18 / SJR-10 / DS-09** Touch targets below the 44 px
  coarse-pointer floor across public routes, demo selects (also 13–14 px iOS
  zoom), planner, storage, auth secondary actions.

### "AI slop", consistency and craft

- **F01** 80 raw Tailwind palette classes (violet/blue/emerald/orange AI
  colours, red/amber status utilities) bypass the six-palette tokens.
- **F02 / SJR-19** Video/track player chrome hardcodes zinc/white/amber and
  blur; journal search strip has blur without a backing fill.
- **F03** 5 of 21 route error boundaries reimplement `RouteError` and drift.
- **F04 / F05 / F06 / F07** Dashboard error leaks an internal cause; AI feature
  has three names (AI Coach / Ask AI / Chat); Orbit Zone vs SSC Insight brand
  mix; hero slogan is generic.
- **DS-12** Hardcoded status colours in nine UI primitives; token gate only
  runs `--dangling-only`.
- **DS-13** Motion longer/bouncier/blurrier than the written 140–200 ms policy;
  no `.tsx` uses `--dur-*`.
- **DS-14** Pills and 8 px corners mix in the same action rows.
- **DS-15 / F10** Fractional px text (12.5/13.5) and micro type (7–11 px)
  below the 12 px floor.
- **DS-16 / ANL-18** Every KPI card stacks radial wash, dot grid and chart
  stroke behind its figure; dashboard stacks three KPI bands.
- **DS-17** Overlay portals/z-index forked (`document.body` vs
  `findFloatingPortal`); duplicate helper copies.
- **SHELL-10 / SHELL-11 / A11Y-20** Command palette misses Dashboard/Settings,
  miscounts matches, loses focus on close, has no phone close button, and its
  input has no stable label.
- **SHELL-12** Notification inbox reports failures as "all caught up" and
  reloads the page on open.
- **SHELL-07** Leaving Settings discards unsaved changes without asking;
  **SHELL-09** phone settings drawer stays covering the selected section.
- **SJR-05 / SJR-06 / SJR-07 / SJR-12 / SJR-14** Journal mobile toolbar
  sub-32 px, invalid grid/table ARIA, promised Undo not implemented, Trash copy
  omits files/journal/letters, journal editor line length 115–145ch.
- **ASK-04** Transcript body is 12 px on desktop too.
- **ASK-08** Attachment preparation makes all composer stop conditions say
  "Running…".
- **ASK-07 / ASK-06** No preview for composer attachments; over-limit edits
  fail at route level and lose the draft.
- **ANL-03 / ANL-04 / ANL-11** `/performance` has no error state (infinite
  skeleton); `StepsForm` errors never clear while typing; `/add?id=` edit
  flashes a blank create form.
- **ANL-05 / A11Y-06 / A11Y-14 / A11Y-15 / A11Y-16 / SJR-15 / SJR-16** Charts
  and date grids lack keyboard/screen-reader data tables; video timeline
  arrows change volume.
- **AUTH-06/07/08/11/14/15/16/17** Resend timing ignores server waits, OTP
  paste truncates formatted codes, "Change code" restarts the flow, reset
  omits the 128-char cap, step transitions drop focus, the top Back skips
  internal steps, mobile secondary targets small, 1.1 s decorative wait.
- **PT-05 / PT-06 / PT-09 / PT-10 / PT-12 / PT-13 / PT-14 / PT-15 / PT-16 /
  PT-17 / PT-19 / PT-20** Board drag writes before drop; overdue tasks cannot
  advance to done; mobile import review removes editing; counts stop at page
  limits; invalid typed dates keep old value; calendar grid keyboard/ARIA;
  "nothing scheduled" on schedule-only days; board selection mode; AI date
  presets mix timezones; import correction accepts bad time; result counts
  validated against marks; terminology drift.
- **SHELL-02 / SJR-04** MCP token Revoke is `opacity-0 group-hover` — invisible
  on touch and keyboard.
- **SHELL-17 / SJR-09** Token scope/expiry buttons lack radio semantics; default
  expiry is "Never".
- **SHELL-15** Session list lacks "This device"; highlights the oldest session.
- **SHELL-18** Links use `?tab=ai` / bare `/settings`, landing on Exams again.
- **SHELL-19** Settings sections mix h1/h2, nested cards and a mismatched
  skeleton.
- **SHELL-20** Status colours raise false alarms at zero; developer copy.
- **LP-10 / LP-11 / LP-12 / LP-13 / LP-14 / LP-15 / LP-16 / LP-17 / LP-18**
  Missing robots/sitemap; doubled 404 title; canonical on noindex share;
  25 KB dead Fibre CSS; stacked blur/chromatic menus; workspace-only share
  error boundary; moon tooltip clipping; video without SSR poster; repeated
  "Watch demo"; maintenance/share copy and IST date; demo scroll-jump focus.
- **F08–F20** Missing `/settings` h1; duplicated Storage header; 619
  `text-[Npx]`; mixed date locales; sparkle icon overuse; 431+ backdrop blurs
  (sticky chrome); settings bundle pulls every panel; 2,150-line AI composer
  eagerly bundled; large filter/combobox/tag modules; pill density; Journal
  tabs each own `<h1>`; demo naming drift; schedules vs custom schedules copy.

## Remediation waves

1. **Wave 1 — correctness, safety and accessibility blockers** (all P0/P1
   above; shared primitives first: modal focus, toasts top layer, Button
   pending label, Select wiring, focus ring, contrast tokens, touch floor).
2. **Wave 2 — area fixes** (shell/settings, landing/public, auth, analytics,
   planner/tasks, storage/journal, Ask/AI): data-loss bugs, labels, keyboard,
   responsive and copy corrections.
3. **Wave 3 — slop and consistency** (raw palette → semantic tokens, error
   boundaries → `RouteError`, type scale, redundant blur/sparkle, copy naming).

## Remediation status (implemented on `auth/better-auth`)

Eight parallel fix workers implemented the findings on this branch while
preserving the Orbit Zone / Hairline identity (owner decision). Highlights:

- **Design system:** Button keeps its own loading label (no default "Saving");
  toasts render inside an open modal; modals restore focus on unmount; `Select`
  wires label/aria-invalid/describedby; solid focus ring; new
  `--warning-text`/`--destructive-text`/`--success-text` ink tokens and a
  stronger `--input` outline; shared `--field-height` (36/40/44 Roomy/phone)
  with `hit-area` utilities; 12px type floor (Ask 14px desktop); quieter
  high-frequency motion; KPI cards lose the wash/dot grid and blur-on-click;
  stepper is a typeable spinbutton; image viewer pans with keys/buttons and
  reduced motion jumps.
- **Shell & Settings:** collapsed sidebar labels, skip link first, MCP token
  revoke always visible with radio scope/expiry (default 90 days), honest
  session guard copy, dead target button removed, backup export feedback and
  error/retry, Settings leave guard on in-app navigation, row save keeps dirty
  sibling values, phone drawer closes on section pick, palette finds
  Dashboard/Settings and restores focus with a Close button, notification
  inbox error/retry and client navigation, non-dismissible backup codes with
  download, "This device" session marker, token dialog, settings deep links,
  scope-free Status/Storage, status colour tone, single-key shortcut guard +
  preference, quiet-hours control hidden until the toast stack honours it.
- **Landing & public:** anonymous-safe 404 with `<h1>` and lazy artwork;
  no SSR `.dark` flash; dark moon contrast fixed; WebGL skipped under reduced
  motion/saveData; closing CTA in `<main>` and skip link to main; faster mobile
  menu; ≥44px touch targets; 16px demo selects and ≥12px demo type; robots.ts
  - sitemap.ts; 404 title/canonical fixes; dead Fibre CSS trimmed; reduced
    blur/beam/will-change; public-safe error boundaries; moon tooltip placement;
    SSR poster; closing CTAs; maintenance/share copy and IST dates.
- **Auth:** backup-code sign-in, persistent OTP errors and surfaced resend
  failures, rate-limit errors shown, one attempt coordinator (pending/disabled
  states, stale response guard), deadline/Retry-After resend countdown, paste
  normalization + caret sync, Change code vs Change email, shared reset schema
  (8–128 + confirm), step focus/back/touch targets, prompt navigation without
  the 1.1s decorative hold.
- **Analytics:** compare average hero + `%` units + `Subject` table header and
  default two-mock comparison; threshold line uses success tone and
  "mocks above the cut-off" wording; `/performance` error state with retry and
  working isFetching refresh; inline form errors/Step 1 platform validation;
  accessible keyboard + sr-only tables on charts; subject deep-dive trigger
  without nested interactive sparkline; history mobile cards, overflow-scroll
  table and real open button; labelled mobile preview link with `%` suffix;
  add-mock edit loading/error gate and readable review; 44px touch targets;
  12px floor; sticky header opacity; deduped Clear; unattempted slice contrast;
  skeleton parity; dashboard nested KPI cards replaced by a quiet ruled strip.
- **Planner & tasks:** explicit submit buttons; full calendar task payload;
  awaited result save; snapshot-accurate day notes; drag previews commit only
  on drop and cancel cleanly; status transitions from stored status with
  overdue as an independent IST indicator; schedule-row delete confirmation;
  delete success only on true result with retention copy; mobile import review
  edit controls; authoritative totals/pagination; row-swipe vs day navigation;
  invalid typed dates block save; date grid rows/cells + roving focus and
  calendar aria labels incl. schedule/revision counts; board selection;
  IST dates in AI composer/range picker; import date/time validation; 44px
  targets; result-count validation by questions; terminology/week labels;
  work-tree keydown scoped; interactive year heatmap semantics; nested `<main>`
  removed.
- **Storage, journal, recovery:** confirmed Empty Trash; mobile Trash cards with
  actions; kept-mounted dialogs; 44px journal/Storage targets; valid grid/table
  ARIA; truthful folder-delete copy; confirmed picker delete + Undo + error
  surfacing; radio semantics for token dialog (in Settings); roving radiogroups;
  all Trash kinds named; FileStage reduced motion/Escape rename; journal line
  measure + persisted typeface; insights roving bars and 44px calendar days;
  video/audio keyboard/volume/HUD fixes; themed journal leave dialog and focus
  timer; explicit button types/focus rings and scrollable subject table;
  journal search strip surface and semantic media chrome.
- **Ask/AI:** images preserved in turns and retry/edit; confirm before
  replacing later messages; lifecycle live announcements; edit limit feedback;
  composer attachment previews; truthful preparing state; retained payload
  retry and extraction retry/discard confirmation; compact tool summary;
  quota roster permission-gated; readable history actions; non-selection edit
  entry point; 44px transcript controls; interrupted runs not labelled
  Completed; alert tone preserved.

### Skipped or deferred

- **Product decisions:** brand naming (Orbit Zone vs SSC Insight) and the
  generic hero subhead were left unchanged; unified copy is proposed in the
  landing worker's report.
- **Cross-owner follow-ups left open:** some translucent `ring-ring/30–50`
  focus classes remain in ~35 files outside the design-system scope;
  in-dialog validation for `plan-item-editor`, `plan-import-dialog` and
  `connections-panel` still reports via toast (now visible above modals);
  older duplicate helpers in `src/components/` (`status-button`, `text-morph`,
  `number-roll`, `relative-time`, `use-row-motion`) still serve
  notifications; `swipe-actions.tsx` raw red classes; quiet hours awaits
  toast-stack support (control hidden meanwhile); mobile Ask transcript stays
  12px per existing `ask-redesign` test; chip remove buttons stay 20px to avoid
  chip overlap; nine files keep longer motion/blur on charts, code input, tag
  input and approval cards.
- **Not runtime-verified here:** no browser/screen-reader sweep was run after
  the fixes beyond the existing suites; physical touch targets, IME, and
  cross-browser behavior remain for a manual pass. Graphify CLI was unavailable.

## Verification limits

Static review + token math only; contrast values are computed, not sampled.
After implementation, re-run typecheck, lint, CSS/px/token contracts, tests,
build, and browser checks for the touched journeys. Physical devices, hardware
IME, screen readers and non-Chromium engines remain unverified unless run.

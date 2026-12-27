# Synthetic design review

The design gallery is an **offline review surface**, not a production route and not screen approval. It uses synthetic people, prompts, files, dates and usage values only. It does not read an account, enable an AI provider, call a storage service or prove a durable upload.

## Build and open

```sh
npm ci
npm run preview:design
```

Open `output/design-review/index.html` in a local browser. The page loads local JavaScript, fonts and data-image fixtures through a restrictive Content Security Policy. No app server is needed.

The Ask composer study appears below the shared control samples. Its **Ask palette** buttons select Graphite, Terracotta, Blue, Lime, Violet or Rose; **Light / Dark** changes the current review surface. A separate matrix shows all six palettes in both modes with the same shared shell.

## Ask composer verification

```sh
npm run preview:design
node scripts/review/design/verify-ask.mjs
```

Set `CHROMIUM_PATH` when Chromium is not installed at `/usr/bin/chromium`.

The verifier writes `output/design-review/ask-composer/report.json` and desktop/phone PNG comparisons. It covers 20 default/interaction states and the 12 palette samples, including:

- Chat empty and ready-without-text, Plan Todo with a real `DateRangePicker` range, and Add Mock with no invented scope;
- the usage-only top strip, one bottom mode home, pointer and typed command discovery, match explanations and scope previews;
- one horizontal row of ready/uploading/failed image chips, removal, retry-to-pending without fake success, mixed-evidence disclosure and pending-upload Send blocking;
- focused/long/expanded text, streaming Stop, unconfigured, quota, vision-off and narrow bottom Sheet states;
- desktop and 390/320px coarse-pointer geometry, keyboard/focus restoration, no nested composer scrollers, light/dark, reduced-motion static green beam, and browser/network error capture.

Retry deliberately stops at **Uploading**. The fixture never claims an upload completed, an AI answer arrived, a task applied or a Mock saved. Selecting a command changes synthetic mode/scope state only; it never auto-submits. `@` records a request for the existing Cloud Files entry and does not open an external account.

## Real production PromptComposer · offline integration review

The `ask-production` preview mounts the actual
`src/features/ai/client/prompt-composer.tsx` at the current integration revision, **not**
the R1 `SyntheticComposer`. `production-composer-gallery.tsx` supplies only
synthetic host state, one owned `data-ask-frame` scroller and in-memory event
records. The real mode picker, `UsageMeter`, `TodoSchedulePicker`, shared
MentionMenu mapping, `AttachmentChip`, and source prompt guardrails are under test.

```sh
npm run preview:design
node scripts/review/design/verify-production-composer.mjs
```

The verifier uses the already-installed Chromium/Playwright (`CHROMIUM_PATH`
may select another binary), and never installs dependencies. It opens only the
built `file://` preview and writes `output/design-review/ask-production/`
(`report.md`, `report.json`, and numbered PNG captures). The JSON records
page/console errors, requests, exact in-memory events, dock/frame geometry,
media queries and coarse-pointer targets. A non-`file`/`data`/`blob` request
fails the review. Read the generated report for actual pass/error totals.

The verifier preserves existing artifacts rather than deleting the capture folder between runs. Its current report lists the exact current captures and source commits. Preserve failed JSON/report evidence separately before comparing a new integration.

### Scope and synthetic differences

- Desktop 1440, phone 390 with a fine pointer, phone 320/coarse, a separate 640/coarse
  control, light/dark and reduced-motion contexts cover Chat, attachment
  readiness, streaming Stop, over-length text, Enter/Shift+Enter, Chromium IME,
  expand/collapse, commands, current Todo range interaction, Cloud callbacks,
  and Sheet focus. Width `(max-width: 639px)` alone selects Sheet behavior;
  coarse pointer alone does not.
- `@` only invokes `onOpenCloud`; the paperclip's rendered Cloud Storage action
  uses the same synthetic opener. Commands never auto-submit or provision
  storage. Retry, Remove, Stop and submit are callback events, not backend work.
- A failed attachment with text is blocked in the review fixture by an explicit
  **synthetic host gate**, not a claim about the live Ask host. Mixed-ready
  evidence can submit through the synthetic callback; the recorded failed
  exclusion does not prove live reconciliation or backend payload exclusion.
  No advancing upload percentage, upload completion or simulated upload success is used.
- The owned frame provides `data-ask-frame` and aliases the real dock's
  `data-composer-dock` required by the real measurement/focus wrapper. There
  are no CSS overrides for real menus or Sheets, and no production edits.
- `borderBeam` here is AgentComposer's **boolean** static-ring prop. Reduced
  motion proves that seam only. The external `useComposerBeam` activation
  conditions and active/replying lifecycle are not tested.
- All owned hosts use the real ThemeStyleProvider, at its document scope.
  The scene entering each isolated viewport applies the real public theme and
  color-mode setters (Lime/dark for the dark scene). This prevents sibling
  scenes from competing over the one document theme. No palette/context stub
  or host-scoped theme hack is used. No whole-gallery multi-theme or
  pixel-perfect R1 equivalence is claimed.
- At the assigned `cbab584` base, TodoSchedulePicker lived in Ask's route-private
  folder. Exact integration commit `4076fa8` includes its unchanged relocation to
  `@/features/ai/client/todo-schedule-picker`; this gallery now imports that shared path.

- Native Sheet-close focus restoration is checked alongside a phone-to-desktop
  breakpoint teardown, so a removed dialog cannot strand field focus. Keyboard
  reopening checks the actual next enabled option before Enter/Tab.
- Pointer command selection extends a mid-token match through the end of its
  complete token, preserving literal surrounding text. Mode selection does not
  apply command-token removal.

This is a shared-component browser integration review, **not** a mounted full
`/ask` route test. It does not test auth/account/providers/key/quota, server AI,
upload/readiness transitions, Cloud Storage, database, task/review generation
or save, attachment/file readers, real failure reconciliation, real payload
exclusion, host approval/abort, assistant responses/scrollback, real stream
abort, native OS IME, virtual keyboards, or any durable/network operation.

## Design approval boundary

The synthetic R1 gallery received explicit human approval before production Stages 5–8. These additional review files exercise the integrated `PromptComposer` offline; they do not introduce a second production composer or replace the approved design. A successful fixture run is evidence about shared component layout and synthetic interaction only; it is not production integration of `/ask` or proof of live authentication, providers, databases, object storage or mobile Safari.

For local verification, keep fixtures synthetic and offline. Do not enable auth bypass against a durable database or submit real prompts/files.

For a separate local Route reminder: do not point design or review scripts at a deployed account, enable auth bypass against a durable database, or submit real prompts/files.

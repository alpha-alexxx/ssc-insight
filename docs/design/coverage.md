# Design coverage

## SSC fibre landing — 13 December 2026

The user selected direct implementation on `page/landing`, adapted the supplied
Ambrel Grid brief to SSC Insight, retained the current fonts and selected palette,
and approved the four SSC copy moments. The homepage is the review surface. See
[the implementation record](fibre-landing.md). This exception is scoped to the landing.

Implemented and browser-verified locally: continuous fan/wall/brush/beam/hourglass/
tube/iris story, reverse scroll, four text moments, synthetic dashboard, authentic
sign-up/sign-in destinations, keyboard skip with focus transfer, pause/resume, theme
updates, reduced motion, no JavaScript, unavailable WebGL2, and context loss/restoration.
Auth route guards and OAuth error handling are preserved in source; live sign-in
and private-data flows were not exercised.

Observed sizes: 1440×900, 1440×810, 768×1024, 390×844 and 320×700. No document
horizontal overflow; phone dashboard stays within the viewport and its body can
scroll by keyboard if needed. Checked all six palettes in both color modes.
The final axe audit found zero violations on the desktop light and phone dark
dashboard; hero checks also found zero. Contrast involving the canvas and some
ARIA checks were incomplete in the automated audit, so this is not a full
accessibility certification. The WebGL renderer reported no GL errors.

Local visual evidence: `output/fibre-landing/` (hero variants, story checkpoints,
phone/tablet dashboards, reduced motion and no-JavaScript captures). These are
review artifacts, not production assets. Typecheck, lint and production build
passed. The full test suite reports eight unrelated failures in AI task contracts,
the deleted MCP-check script and the Windows token-check launcher; landing and
timing tests pass. Existing analytics-script CSP blocks and the missing favicon
were observed outside the landing implementation. No deployment was performed.

## Task editor — 12 December 2026

The user requested direct code changes instead of Figma. The selected scope keeps essential fields above Notes, Subtasks, and Resources tabs. It removes section descriptions, nested cards, and Save & add another. It adds tinted tabs, priority marks, subtask progress, and a named study resource. The dialog and calendar sheet share the form. Check create, edit, old links, errors, busy state, and the drawer form in the app. Browser verification is pending.

## Dialogs — 11 December 2026

Design source: the composed `src/components/dialog.tsx` (header, one scrolling body, footer; a bottom sheet on phones). Review surface: the running app, at the user's direction — Figma was unreachable this session. Scope was fixed in the chat plan; the three presentation decisions below were answered by the user there.

| Surface or state                                                              | Design status            | Integration status                       |
| ----------------------------------------------------------------------------- | ------------------------ | ---------------------------------------- |
| Dialog shell: sizes, phone sheet, scroll hairlines, primary-first footer      | User-authored primitive  | Integrated; browser verification pending |
| AI tasks, plan event, share file, new schedule, mock detail (+ trash confirm) | Plan approved 2026-12-11 | Integrated; browser verification pending |
| Error details, import schedule                                                | Plan approved 2026-12-11 | Integrated; browser verification pending |
| Confirm dialogs across tasks, plans, trash, settings, journal, error log      | Plan approved 2026-12-11 | Integrated; browser verification pending |
| Form dialogs whose form owns the footer (task editor, password, two-factor)   | Plan approved 2026-12-11 | Integrated; browser verification pending |
| Folder "Move to…" and "Delete folder", moved off the hand-rolled `<dialog>`   | Plan approved 2026-12-11 | Integrated; browser verification pending |

Decisions: review directly in the app; phones stack the primary action first (`flex-col-reverse`); share-dialog's Create / Revoke / Replace live in the footer. Out of scope: `Sheet` drawers, the command palette, the `file-stage.tsx` preview, popovers. No dialog changed its props, copy, confirm flow or API calls.

## Journal redesign — 9 December 2026

Design reference: the user-provided `online_viewer_net.htm`. Review surface: local browser preview using synthetic data; Figma is excluded from this task at the user's request.

| Surface or state                             | Design status | Integration status                       |
| -------------------------------------------- | ------------- | ---------------------------------------- |
| Today, formatting, templates and focus       | R1 approved   | Integrated; live data QA pending         |
| Shared check-in, prompt browser and calendar | R1 approved   | Integrated; live data QA pending         |
| Timeline, search and collection management   | R1 approved   | Integrated; live data QA pending         |
| Insights, sparse data and empty states       | R1 approved   | Integrated; live data QA pending         |
| Letters, compose, sealed, due and opened     | R1 approved   | Integrated; live data QA pending         |
| Loading, save error and conflict             | R1 approved   | Integrated; live data QA pending         |
| Desktop, tablet and phone; light/dark        | R1 approved   | Integrated; prior preview evidence below |

Functional decisions were approved in the chat plan. The R1 browser preview was subsequently approved on 10 December 2026; see the integration record below.

## Browser review revision R1 — 10 December 2026

Review surface: `npm run preview:journal` → `http://127.0.0.1:4174`. The standalone entry at `scripts/journal-preview/app.tsx` mounts the real `AppFrame`, sidebar, theme providers, fonts and stylesheet around `JournalPreview`. Network data access is refused; writes use synthetic in-memory fixtures. Reload resets changes. No production route or database was switched to the replacement.

Available scenarios: default, `filled`, `empty`, `letter-due`, `loading`, `error`, `save-error`, `conflict` via the `scenario` query parameter. Save-error and conflict scenarios activate on editing and saving.

Observed verification:

- Desktop at 1440px, phone at 390px and 320px, and tablet at 768px. No document horizontal overflow at 320, 390 or 768px. Light and dark captures inspected; phone tools open as a drawer.
- Edited title and Markdown, saved, then found the saved entry in Timeline. Insights, Letters and letter composition render. Failed saves retain the draft and offer Retry save; conflicts retain the draft and offer Copy drafts. Load-error Retry returns to the default fixture.
- Screenshots in `output/journal-preview/`: `desktop-light.png`, `phone-light.png`, `phone-dark.png`, `phone-320.png`, `tablet-dark.png`, `phone-tools-dark.png`, `insights-desktop.png`, `save-error.png`, `conflict.png`. These are local evidence, not committed production assets.
- No JavaScript page errors reported in the exercised flows. Axe found one contrast failure on the existing sidebar's `.text-[8px]` brand caption, with additional incomplete checks requiring manual review. This is not a full accessibility pass.
- Typecheck passed; all 1,023 tests passed; lint completed with zero errors and 14 existing warnings outside the preview. The Impeccable detector returned no findings for the preview entry and scenario fixture. Code graph updated.

Approval status: **R1 explicitly approved by the user on 10 December 2026** ("i approve", following the request to integrate R1 into `/journal`). Scope: the existing R1 journal screens and workspace presentation.

Integration: `journal/page.tsx` now renders `JournalRouteV2`, parses date/collection/view links using the shared location parser, and prefetches the selected day, collections, letters, and both summary ranges using client query keys. `workspace-chrome.tsx` enables the existing immersive `AppFrame` for Journal and removes its ordinary width wrapper. Journal is exempt from exam selection gating. Its route loading boundary follows the new canvas geometry. Preview fixture data is never mounted in the authenticated route.

Remaining verification includes all six palettes, full keyboard/reduced-motion coverage, collection CRUD, complete letter lifecycle, and authenticated service/migration checks on a disposable QA branch. The configured Neon database was unreachable during integration verification (`prisma migrate status`: P1001), so no migration or data change was applied. Local browser requests without a session redirected to sign-in. These environment limits do not imply live data verification or deployment.

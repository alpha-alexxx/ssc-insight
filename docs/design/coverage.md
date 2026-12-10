# Design coverage

## Journal redesign — 9 December 2026

Design reference: the user-provided `online_viewer_net.htm`. Review surface: local browser preview using synthetic data; Figma is excluded from this task at the user's request.

| Surface or state | Design status | Integration status |
| --- | --- | --- |
| Today, formatting, templates and focus | Draft browser preview | Pending screen review |
| Shared check-in, prompt browser and calendar | Draft browser preview | Pending screen review |
| Timeline, search and collection management | Draft browser preview | Pending screen review |
| Insights, sparse data and empty states | Draft browser preview | Pending screen review |
| Letters, compose, sealed, due and opened | Draft browser preview | Pending screen review |
| Loading, save error and conflict | Draft browser preview | Pending screen review |
| Desktop, tablet and phone; light/dark | Draft browser preview | Pending screen review |

Functional decisions are approved in the chat plan. No journal screen revision has been approved yet. Backend work may proceed independently. Final comparison evidence and approval scope belong here before production integration is marked complete.

## Browser review revision R1 — 10 December 2026

Review surface: `npm run preview:journal` → `http://127.0.0.1:4174`. The standalone entry at `scripts/journal-preview/app.tsx` mounts the real `AppFrame`, sidebar, theme providers, fonts and stylesheet around `JournalPreview`. Network data access is refused; writes use synthetic in-memory fixtures. Reload resets changes. No production route or database was switched to the replacement.

Available scenarios: default, `filled`, `empty`, `letter-due`, `loading`, `error`, `save-error`, `conflict` via the `scenario` query parameter. Save-error and conflict scenarios activate on editing and saving.

Observed verification:

- Desktop at 1440px, phone at 390px and 320px, and tablet at 768px. No document horizontal overflow at 320, 390 or 768px. Light and dark captures inspected; phone tools open as a drawer.
- Edited title and Markdown, saved, then found the saved entry in Timeline. Insights, Letters and letter composition render. Failed saves retain the draft and offer Retry save; conflicts retain the draft and offer Copy drafts. Load-error Retry returns to the default fixture.
- Screenshots in `output/journal-preview/`: `desktop-light.png`, `phone-light.png`, `phone-dark.png`, `phone-320.png`, `tablet-dark.png`, `phone-tools-dark.png`, `insights-desktop.png`, `save-error.png`, `conflict.png`. These are local evidence, not committed production assets.
- No JavaScript page errors reported in the exercised flows. Axe found one contrast failure on the existing sidebar's `.text-[8px]` brand caption, with additional incomplete checks requiring manual review. This is not a full accessibility pass.
- Typecheck passed; all 1,023 tests passed; lint completed with zero errors and 14 existing warnings outside the preview. The Impeccable detector returned no findings for the preview entry and scenario fixture. Code graph updated.

Approval status: **R1 ready for screen review; not approved for production integration**. Remaining verification includes all six palettes, full keyboard/reduced-motion coverage, collection CRUD, complete letter lifecycle, and authenticated service/migration checks on a disposable QA branch. Backend changes inherited from the previous task have not been deployed or applied to a database by this continuation.

# Notebook Studio R2 · Journal review

15 December 2026 · SSC Insight · Option B selected and integrated at `/journal`

## Interactive review

Open `index.html` from the review package or run `npm run preview:studio` and open `output/notebook-studio/index.html`. The standalone file uses the same NotebookStudio components and sidebar as the app. All entries and letters are synthetic. Changes stay in memory until reload. Use **Preview settings** in the top bar to change the palette, simulate slow, failed or conflicting saves, or reset the fixture.

- Pick a notebook in Overview. Select a date in the week and continue writing. Use the Journal chevron to collapse its links or open the submenu from the narrow rail.
- In Today, change the typeface, format a paragraph and enter focus mode. Escape returns to the workspace. Switch sections and return to the same document to check the editor state.
- Search Timeline, combine notebook, tag and mood filters, and reveal one excerpt. Load another page, open an entry and return to Timeline at the same scroll position.
- Choose 90 days in Insights, then 30. Focus a day to see its rating or select a mood to see matching entries.
- Open a due letter. Start a new one, dismiss it and choose **Continue letter**. A sealed envelope shows its title, dates and countdown. Its body stays unavailable until an eligible reader explicitly opens it.

## Service measurements

The writing view met both work targets on the same 90-day fixture. It needed four database reads and two decryptions. Loading both analytics ranges on every visit previously accounted for 240 extra decryptions. Overview incurs its own work for activity, collection totals and three recent titles.

| Service operation                                                 | Reads | Decryptions |   Median | 95th percentile |
| ----------------------------------------------------------------- | ----: | ----------: | -------: | --------------: |
| Previous initial loads, including letters and both summary ranges |    15 |         242 | 6.707 ms |        8.667 ms |
| Today, selected day and collections                               |     4 |           2 | 0.850 ms |        2.700 ms |
| Overview, including activity and collections                      |     6 |           7 | 1.198 ms |        2.698 ms |
| Timeline, first 20 summaries                                      |     — |           — | 1.680 ms |        2.144 ms |
| Timeline, text and mood search                                    |     — |           — | 3.299 ms |        3.630 ms |
| Versioned entry save                                              |     — |           — | 0.947 ms |        1.509 ms |

**Timing method.** The service ran on Node 22.23.3 with Prisma and a disposable PostgreSQL 17 database on loopback. A new owner had 90 encrypted Personal entries with a short repeated passage, 90 paired check-ins and no custom collections or letters. The synthetic end date was 15 December 2000. Measurements used 10 warm-ups per operation followed by 100 samples, alternating the order of the read operations. Writes ran separately. Search matched the word “practice” and the Calm mood. The previous workload uses the original combination of service calls on the same code and data. Timings exclude authentication, remote network latency, page rendering and client work. Hosted response times and a 100× speed claim remain unverified.

**Work counts.** Run `npx tsx --test --test-name-pattern='writing-only prefetch' tests/journal.test.ts` for the independent in-memory instrumentation of service reads and decryptions. This test checks day and collection equivalence and enforces the writing limits. Dashes mark operations without separate counts. Results vary with data, including legacy encryption and archived collections.

**Request checks.** Chromium connected to a local Next.js development server and the disposable database using local development authentication. Each fresh view issued zero duplicate Journal GETs after hydration. One ordinary writing autosave issued one successful PUT and zero GETs. The earlier browser baseline was seven GETs after hydration and seven after each save. A second tab received a 409 on a stale version. The draft remained available for comparison with the saved version. Local checks also covered Back and Forward, canceling navigation, sharing a rating of zero across notebooks, creating collections, attaching a prompt and sealing a letter.

## Implementation and privacy

The route hydrates the active view using shared query keys. Today skips letter and analytics requests. Overview loads its displayed library prompt, grouped totals, week and month activity, recent titles and a shared check-in. Insights reuses compatible 90-day data when recalculating 30-day results. The two-second save queues update the affected data in memory and defer refreshing derived views until needed.

Timeline returns summary fields under `projection=list`. The server applies combined filters and advances the cursor through nonmatches. Encrypted text searches still require bounded server decryption. The eye action requests one owner-scoped excerpt of up to 160 characters. Letter summaries exclude bodies. The server verifies ownership and the Asia/Kolkata release date on explicit opens. Existing encryption, Trash, backup format and migrations remain in place.

## Verification

- `npm run verify:studio` covered the five screens at 320, 390, 768, 1280 and 1440 CSS pixels, each in light and dark mode. All 50 layouts fit horizontally. The writer started within the first third of the viewport. The package includes 20 screenshots at 390 and 1440 pixels plus `checks.json`.
- Chromium also exercised keyboard and touch navigation, reduced motion, palette switching across six palettes, multiline typing, line spacing, scrolling, focus, templates, undo, older answers, save recovery, conflict resolution, archive and restore, filters, pagination and letter states. Physical phones and Safari remain untested.
- All 53 Journal tests passed. Type checking and the production build passed. ESLint reported 15 existing warnings and zero errors. The complete test run passed 1,057 of 1,065 tests. The eight failures matched the baseline in Ask and AI task UI, footer layout checks and missing MCP and token check scripts.
- The original five-design comparison remains isolated under `npm run preview:journal`. Its separate browser suite passed 126 layout checks. Only Notebook Studio ships on the Journal route.

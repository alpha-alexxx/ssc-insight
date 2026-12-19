# Private journal

The journal is a private account workspace, separate from exam scope and planner day notes.
Its encryption protects database-only disclosure. The application holds the keys and can decrypt after sign-in.
Do not describe this as zero-knowledge or end-to-end encryption.
See [backup and recovery](backup-and-recovery.md) for explicit export/import choices.

## Current model and sources

- `/journal` is a Server Component workspace route with safe prefetch. Private UI lives in `journal/_journal/`.
- `src/features/journal/service.ts` is the owner-scoped service layer.
- `src/features/journal/core.ts` owns client-safe schemas, check-ins and trend calculations. `dates.ts` and `location.ts` handle calendar arithmetic and view links.
- `src/features/journal/queries.ts` owns query keys and options. Content stays in memory, with immediate unused-cache collection.
- `JournalEntry` is unique on owner, collection, and IST date, not owner/date alone.
- Collections group entries. A daily check-in is shared across collections for that date.
- Letters have independent identities. Do not restore the old one-letter-per-entry/day restriction.

The collection migration follows the original private-journal migration.
It preserves existing ciphertext and converts the old daily model to the Personal collection.
Apply migrations through the reviewed deployment procedure, not a build command.

## Content contracts

Entries allow a 120-character title, six distinct tags of up to 24 characters, thoughts up to 20,000 characters, and answers up to 4,000.
A prompt snapshot carries text, source, and intent identity.
Future daily entry dates are refused by the server; dates use Asia/Kolkata.

A check-in includes:

- one optional mood from the eight named moods;
- an optional integer rating from 0 to 10;
- optional low/steady/high energy;
- optional sleep from 0 to 24 hours, in half-hour steps;
- gratitude up to 140 characters;
- distinct factors from the shared allowlist.

Unset is not zero. Preserve that distinction in forms, charts, and backups.
Use `core.ts` schemas rather than repeat limits in new validators.
Collection names, colors, archives, and entry identities also use that shared contract.

## Encryption and privacy

`JOURNAL_ENCRYPTION_KEYS` is a dedicated active/key-map JSON ring.
It is separate from the AI credential secret.
AES-256-GCM protects content; HKDF separates owner and purpose.
Authenticated data binds record identity, dates, and collection where the current envelope specifies it.
Legacy ciphertext retains its original binding so migration does not destroy readability.

- Keep keys and decrypted content server-only.
- Missing keys, unknown old keys, and corrupted envelopes fail closed with generic errors.
- Keep old keys after rotation. Losing a key can make records and letter backups unrecoverable.
- Never log thoughts, answers, mood, rating, letter text, or decrypted payloads.
- Do not add journal content to MCP, global search, ordinary coach context, or diagnostic payloads.
- Metadata-only reads must not decrypt future letters into a response.
- Do not persist journal drafts in localStorage, a query persistence plugin, or editor storage.

The application can enforce a letter's release date for normal clients.
It cannot promise secrecy from an administrator who controls application keys.

## Daily questions

`JournalQuestion` assignments use generic reflection intents and normalized wording.
The library has 400 intents; assignment excludes the last 365 assignment days.
Only generic intent text enters AI. No entry, check-in, letter, exam context, or account identity enters that request.
Use the shared AI configuration, usage ledger, and rate class with feature `journal`.

Per-owner PostgreSQL advisory locks protect reservation and finalization across tabs.
A pending reservation owns one fallback intent. Another tab waits; recovery uses library wording after 60 seconds.
Prompt assignment survives entry deletion and restore.
Label library wording honestly. Similarity/relevance checks are best effort, not proof of unique or useful model output.
When the library is exhausted or AI fails, entry editing remains usable.
Current prompt snapshots and historical assignment records have different purposes; preserve both contracts.

## Letters and release

A letter carries a date, future `opensOn`, title up to 80 characters, and text up to 10,000 characters.
Sealed content and its release date are immutable.
The server compares release to today's IST date; the browser clock is not authority.
A due letter still needs explicit Open letter.
Entries and letters can be deleted and restored independently.

The postbox shows titles, written dates and release dates, including for sealed letters. `listCapsules` excludes letter bodies. Trash uses generic metadata.
Backup envelopes authenticate release metadata inside a deployment-purpose envelope.
Restore authenticates the source and re-encrypts for the verified destination owner.
Do not expose a future letter because a backup field or client flag claims it is due.

## Save queue and navigation

`src/features/journal/save-queue.ts` exports `JournalSaveQueue`.
Serialize writes and keep edits made while an earlier request is pending.
Use optimistic versions; a conflict stops the queue rather than overwrite another tab's work.
A failed save retains the latest draft in memory and reports the true state.
Restore bumps entry versions so an old editor cannot silently replace restored content.

Link navigation and unload use unsaved-work guards.
Command navigation also emits the synchronous `ssc:before-navigation` cancellation event.
Date and collection changes must pass the same guard.
Do not silently discard a draft after a conflict or a cancelled navigation.

## Routing and reads

The plain `/journal` route opens Overview. The shared `readJournalLocation` parser accepts `view`, `date` and `collection`. Dated links without a view open the diary. The sidebar Today action uses the current IST date in the selected notebook. Back and Forward restore the selected day, notebook and view. Timeline holds its filters, loaded pages and scroll position within the mounted workspace.

The page prefetches collections plus the active view using the same query keys as the client. Successful queries stay fresh for 30 seconds, with immediate collection when unused. HTTP responses remain private and uncached. The entry and check-in queues update matching in-memory records and mark affected derived queries stale without triggering immediate background reads.

- Overview uses `loadJournalOverview` for counts, the selected entry summary, up to three recent titles and a check-in. `loadJournalActivity` groups writing dates in the visible month and selected week. The displayed library prompt is available on first render.
- Today uses `/api/journal?projection=writer` with a date and collection. It skips letter queries. The calendar and prompt browser load on demand.
- Timeline uses `/api/journal/timeline?projection=list`. `loadJournalList` returns ID, collection, title, date, update time, mood and pagination metadata. The service combines text, tag, mood and collection filters. Scans stop at 200 rows per request. The eye action calls `projection=excerpt&id=<uuid>`. `loadJournalExcerpt` checks ownership and Trash and returns at most 160 Unicode code points from thoughts or the answer. Requests without projections retain the existing API contracts.
- Insights uses `loadJournalTrends` for 30 or 90 days. A fresh 90-day result ending on the same date can supply the shorter range. Recompute observations from the filtered days.
- Letters loads summaries only. The explicit open action calls `openCapsule` and the server checks release eligibility.

## UI lifetime

Notebook Studio uses the workspace sidebar, Hairline controls, semantic tokens and fonts. [Design coverage](design/coverage.md) records the review scope.

- Keep the document editor mounted across tab changes. Do not duplicate or unmount it for an animation.
- The route-local `_journal/journal-editor.tsx` dynamically imports OverType and owns one editor instance for the active document identity.
- Destroy that instance when its document changes or the adapter unmounts.
- Persist only Markdown source through the save queue, not rendered HTML.
- Disable uploads, remote media, editor persistence, and custom processors.
- Match native textarea, rendered text, and placeholder metrics. Use proportional-font mode to prevent cursor drift.
- When initialization fails, retain a labelled native textarea with the same content and save path.
- The toolbar supports bold, italic, headings, lists, quotes, and explicit source mode.
- Keep unsealed letter drafts in the mounted workspace when the dialog closes or the selected day changes.
- Native mood choices use one radio group and an explicit clear action.
- Daily check-in opens beside the writing page on larger screens and as a bottom sheet on phones. Every field is optional. Rating uses whole steps from 0–10, sleep uses half-hour steps, and energy has an explicit unset choice. The sheet reports the check-in queue's own save state and preserves the existing conflict flow.
- Entry tags use a staged chip editor. Starter suggestions are Study, Reflection, Wins, Challenges and Rest. They are fixed client vocabulary and do not read other entries. Applying tags updates the page draft through the normal save queue, while closing the editor discards its staged changes.
- Templates show their exact Markdown before insertion. Applying one preserves existing prose, adds only the required line breaks, records one undo step, and focuses the first blank answer.
- A suggested prompt is offered on Today. Choosing it attaches the prompt and opens its answer inline. Once an answer exists, the prompt stays attached. Rotation only changes an unanswered suggestion and does not call an AI provider with Journal content.
- Insights uses real saved data, a fixed 0–10 rating scale, gaps for missing values, and categorical mood counts.
- The spiral binding and page rules remain decorative. The paper uses the editor line height and compact binding on phones.

The synthetic preview uses memory-only writes and disables account navigation/network reads.
It proves UI states, not hosted auth, PostgreSQL locking, or deployment encryption.
See the journal setup and preview procedures in [README](../README.md).

## Backup and Trash

Format 8 carries collections, entries, shared check-ins, and opaque letter envelopes.
Format 7 is the legacy daily-journal model; `migrateLegacyJournal` preserves it in the current shape.
Formats 1–6 remain importable without invented journal data.

- Export excludes journal data unless the user opts in.
- Import has a separate journal opt-in. A tracker Replace does not erase journal records.
- Ordinary opted-in entry/check-in fields are readable JSON. Explain this before download.
- Letters remain authenticated encrypted envelopes and need the retained deployment keys.
- Merge uses current record identities and preserves existing records, including trashed identities.
- Exports exclude Trash and refuse an opted-in backup that cannot fit the import ceiling.
- Journal entries and letters use the shared 15-day retention and bounded cleanup.
- Prompt history survives deletion; Trash must not expose encrypted content as a preview.

## Verification

Read the `tests/journal*.test.ts` suite for service, crypto, backup, save-queue, question, and UI contracts.
`tests/journal-markdown.test.ts` checks executable links, HTML, and remote media against the installed parser.
Use a disposable database branch for live migration, advisory-lock, and cross-account checks.
Verify date/collection changes, save errors, conflicts, unsaved navigation, keyboard mood input, editor fallback, and explicit letter opening.

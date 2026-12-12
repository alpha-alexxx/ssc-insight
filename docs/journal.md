# Private journal

The journal is a private account workspace, separate from exam scope and planner day notes.
Its encryption protects database-only disclosure. The application holds the keys and can decrypt after sign-in.
Do not describe this as zero-knowledge or end-to-end encryption.
See [backup and recovery](backup-and-recovery.md) for explicit export/import choices.

## Current model and sources

- `/journal` is a Server Component workspace route with safe prefetch. Private UI lives in `journal/_journal/`.
- `src/lib/journal/service.ts` is the owner-scoped service layer.
- `src/lib/journal/core.ts` owns client-safe schemas, dates, check-ins, and view types.
- `src/lib/queries/journal.ts` owns query keys and options. Content stays in memory, with immediate unused-cache collection.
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

Normal pre-release reads and Trash show generic metadata, never a text preview.
Backup envelopes authenticate release metadata inside a deployment-purpose envelope.
Restore authenticates the source and re-encrypts for the verified destination owner.
Do not expose a future letter because a backup field or client flag claims it is due.

## Save queue and navigation

`src/lib/journal/save-queue.ts` exports `JournalSaveQueue`.
Serialize writes and keep edits made while an earlier request is pending.
Use optimistic versions; a conflict stops the queue rather than overwrite another tab's work.
A failed save retains the latest draft in memory and reports the true state.
Restore bumps entry versions so an old editor cannot silently replace restored content.

Link navigation and unload use unsaved-work guards.
Command navigation also emits the synchronous `ssc:before-navigation` cancellation event.
Date and collection changes must pass the same guard.
Do not silently discard a draft after a conflict or a cancelled navigation.

## UI lifetime

The approved browser preview replaces the earlier Write/Insights-only layout with Today, Timeline, Insights, Letters, and collections.
It reuses the existing workspace sidebar, Tailwind CSS, Hairline controls, semantic tokens, and fonts.
The old editorial workbench description is historical, not a reason to revert the current route.
Approval scope and remaining live-data checks are recorded in [design coverage](design/coverage.md).

- Keep the document editor mounted across tab changes. Do not duplicate or unmount it for an animation.
- The route-local `writing-editor.tsx` dynamically imports OverType and owns one editor instance for the active document identity.
- Destroy that instance when its document changes or the adapter unmounts.
- Persist only Markdown source through the save queue, not rendered HTML.
- Disable uploads, remote media, editor persistence, and custom processors.
- Match native textarea, rendered text, and placeholder metrics. Use proportional-font mode to prevent cursor drift.
- When initialization fails, retain a labelled native textarea with the same content and save path.
- The toolbar supports bold, italic, headings, lists, quotes, and explicit source mode.
- Keep future-letter drafts in the mounted journal editor when a dialog closes.
- Native mood choices use one radio group and an explicit clear action.
- Insights uses real saved data, a fixed 0–10 rating scale, gaps for missing values, and categorical mood counts.
- Wide document/support layouts preserve the approved container-dependent geometry. Phone controls remain usable below the document.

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

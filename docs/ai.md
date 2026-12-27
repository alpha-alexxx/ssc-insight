# AI subsystem and Ask AI

AI is optional and server-only. When configuration or a provider fails, the tracker must remain usable.
Generation returns advice or a reviewable draft. It never authorizes a domain write.
The confirmed todo-apply endpoint and usage/settings writes are distinct from generation.
See [security](security.md), [study planner](study-planner.md), and [tracker](tracker-and-analytics.md) for their boundaries.

## Configuration and credentials

- `src/features/ai/config-core.ts` parses configuration; `config.ts` supplies the server-only entry.
- Environment names and validation belong to `src/platform/env-core.ts`; use the sanctioned environment layer for new code.
- `resolve.ts` and `resolve-core.ts` select a user's stored configuration before the deployment configuration.
- A stored invalid credential must not silently switch the user's data to another provider.
- `/api/ai/status` reports `unconfigured`, `ready`, `personal-invalid`, or `env-ready`, plus the active source's explicit `visionEnabled` preference. Never infer image input from a model name.
- Without usable configuration, generation fails closed. Do not simulate an AI result.
- `AiSettingsForm` serves Settings and the unconfigured Ask surface. It uses one form/schema contract, and invalidates shared AI status after saving or removing a personal configuration so Ask immediately reflects the active provider and image opt-in.

Personal keys use AES-256-GCM under `AI_CREDENTIAL_SECRET` through `crypto-core.ts` and server-only `crypto.ts`.
`AiCredential.apiKeyEnc` holds ciphertext. A summary exposes only its four-character `keyHint`, never the plaintext key.
No credential enters a backup. Missing encryption configuration disables credential storage, not env-based AI.
After key rotation, unreadable stored credentials need attention; do not promise transparent recovery or env fallback.

Provider identity and wire protocol are different fields.
`providers.ts` supplies explicit presets; a custom provider exposes all supported formats.
`sameCredentialTarget` binds key reuse to provider, protocol, auth mode, and generation/models paths.
A blank key can reuse a stored key only for the same target.
No-auth providers use `authMode: "none"` and an encrypted sentinel for rollback-readable storage.

## Provider endpoint safety

`ssrf-core.ts` owns address policy; `ssrf.ts` checks DNS before a provider call.
By default, deny loopback, private, link-local, cloud metadata, CGNAT, multicast, reserved, and equivalent IPv6 addresses.
Every resolved address must pass the active policy. Keep redirects disabled with `redirect: "error"`.
Explicit local-provider permissions are configuration, not a reason to remove the default protection.
Save-time validation alone cannot protect against a later DNS change.
DNS rebinding between the check and fetch remains possible without IP pinning. Do not describe this as complete protection.

## Protocol and output contracts

`provider.ts` is the native-fetch facade. Do not add a provider SDK or silently try another protocol with user data.
`protocols.ts` supports:

- `openai-responses`;
- `openai-chat`;
- `openai-completions`;
- `anthropic-messages`, with its API-key header and dated version header.

Legacy missing protocol/auth/path fields retain Chat Completions + Bearer behavior, not a newly selected preset default.
Messages can contain text or image parts; each protocol maps its own representation.
Legacy completions flattens content to text.

Normal generation sends no reply-token ceiling. `AI_MAX_OUTPUT_TOKENS` and the old config field are not active controls.
`userReplyCaps` selects timeout windows only. Do not restore a hidden output limit through the protocol serializers.
Only connection probes use explicit small budgets: 512 tokens normally and 4,096 for an explicit thinking level.
The larger probe budget accommodates Anthropic's 1,024-token thinking minimum.
A truncation stop reason with partial text must remain visible as incomplete output.

- Permit one JSON repair call, not an unbounded retry loop.
- `coerceCoachInsight` clamps near-miss coach output before a repair is needed.
- Native structured output can fall back once to prompt-only when a provider rejects the format parameter.
- `config.thinking` maps `default|off|low|medium|high` to protocol-specific parameters.
- Omit thinking parameters for structured-JSON calls; preserve the protocol's thinking-budget constraints.
- Forward reasoning deltas through `onReasoning`. Do not accumulate or store reasoning on the server.

## Timeouts and stream grammar

A provider timer bounds one call, not a whole route with a repair call.
Streams start with first-byte grace, then re-arm the stall timer after each chunk.
`AI_FIRST_TOKEN_TIMEOUT_MS` defaults to 120 seconds and clamps to 5–300 seconds.
`AI_TIMEOUT_MS` supplies the provider/stall window. Personal defaults are 120 seconds for both windows.

Use `src/features/ai/route-deadline.ts`:

| Constant                     | Window      | Route ceiling                    |
| ---------------------------- | ----------- | -------------------------------- |
| `ROUTE_AI_DEADLINE_MS`       | 50 seconds  | 60 seconds for coach/rewrite.    |
| `TOOL_AI_DEADLINE_MS`        | 110 seconds | 120 seconds for Todo/Mock tools. |
| `PLAN_IMPORT_AI_DEADLINE_MS` | 110 seconds | 120 seconds for document import. |

Pass `combinedSignal(request.signal, deadline)` to provider work.
Classify a failure at the route through `classifyDeadlineError`, not inside the provider.
When the deadline fires but the client remains connected, report timeout, not user cancellation.
A client abort stays aborted; a more specific provider error keeps its code.
Settle usage from the original error, then throw the classified error.
The connection test uses separate 20-second and 25-second probes inside its 60-second ceiling.
Do not add a client timer that races the same platform ceiling and mislabels its own abort.

Chat uses NDJSON `start`, `ping`, `reasoning`, `delta`, `done`, and `error` events.
It emits a ping every 15 seconds during silence and has a 300-second route ceiling.
Todo/Mock tools use `start`, `ping`, `reasoning`, `result`, and `error`.
`parseToolEvent` and `encodeToolNdjson` own that grammar; `apiStream()` consumes it.
`streamJson` makes one streamed attempt without structured-output parameters, then uses the existing repair pass if needed.
Do not invent progress, approval, plan, or clarification wire events to support UI cards.

## Quota, rate limits, and errors

`AiUsage` stores owner, IST day, feature, model, token counts, status, and a safe error code.
It never stores prompts, responses, notes, reports, or reasoning, and backups exclude it.

- `reserveAiUsage` checks deployment caps before context work in a serializable transaction.
- Preserve `maxWait: 10s` and `timeout: 15s`; shorter Prisma defaults fail on cold connections.
- `settleAiUsage` is idempotent. Use `chargedForAiFailure` and the error's billability policy.
- Definitive pre-generation errors settle at zero. Timeouts/disconnects follow the conservative failure policy.
- Personal credentials have unlimited request and token quotas. `USER_KEY_SAFETY_LIMITS` uses Infinity; reservation skips those limits.
- `outputReserveForSource` reserves zero output tokens for personal keys and 8,000 for a deployment key.
- Deployment defaults are 50 requests and 800,000 tokens per IST day. Read current defaults from configuration before changes.
- The personal-key exemption also applies to the AI rate class. Do not share its budget with writes.
- Display an unlimited allowance as a count plus unlimited, not an Infinity ratio.

`errors.ts` distinguishes authentication, endpoint/protocol, model rejection, rate limit, refusal, and incomplete output.
Upstream 401/403 becomes a provider-configuration error, never browser 401 that signs the user out.
`apiError` maps AI errors before its database fallback.
`src/platform/retry-after.ts` parses delta seconds or HTTP dates, ignores past dates, and clamps to its maximum.
Keep the hint through provider error, `ApiError.retryAfterSeconds`, stream `retryAfter`, and the visible countdown.

## Context and prompt privacy

`listAttemptsForAi` omits notes at the database read. `AnalyticsAttempt` excludes notes from the type.
`context.ts` permits aggregates, subject/section statistics, targets, and the latest 20 full mocks only.
Ordinary coaching must not receive names, notes, IDs, email, owner IDs, source, or older per-attempt detail.
Screen context is orientation only: `{ view, date? }`.

Todo assistance has a separate, disclosed context contract for a bounded set of active personal tasks and the requested plan window.
Do not expand ordinary coaching context because that tool can read task titles, dates, statuses, notes, and subtasks.
Trash, account identity, cloud library data, and journal content remain outside those contexts.
Generic journal-question generation receives generic intent text only.

`sanitize-core.ts` is the shared character policy and has no server-only imports.
Strip control, bidi, zero-width, and tag characters from user labels and turns; `safeLabel` also collapses whitespace.
Serialize JSON blocks and escape angle brackets as JSON unicode escapes. Test a JSON round trip, not a substring alone.
Extraction reports deliberately retain their text inside a fresh random `report_…` tag.
The prompt identifies the block as data. Text inside a report never authorizes a tool or write.

## Extraction and measured insights

`extraction.ts` returns an editable nullable draft with reported evidence, derived-field markers, and field-level issues.
Unknown is distinct from explicit zero. Only a blocker-free reviewed draft converts to `AttemptInput`.
The normal form saves it with `source: "paste"`.
Chat/extract accept up to two validated data-URL images, with a 4 MB body cap and an explicit vision gate.

A focused coach request uses `{ findingId, scope, filters }`.
The route reloads analytics and `findings()` on the server and builds the view context itself.
An ID absent from the current view returns 400 and settles at zero charge.
`coerceFindingInsight` restricts output to one text paragraph. Keep measured evidence independent from the optional AI expansion.

## Ask AI: one surface, one composer

`/ask` is the only AI conversation surface. Do not restore the old right-side AI Sheet, header Ask button, or drawer store fields.
`ask/_ask/ask-view.tsx` owns layout and mode state; `ask-message.tsx` renders turns.
Reuse the installed Hairline chat parts rather than a second conversation system.

- One 46rem conversation sits below a 44px Ask header. The shell pins the Ask frame, the header stays outside the transcript scroller, and the outer workspace scroller never moves. The empty state centers its lead, composer, and starter guidance; the first turn moves that same keyed composer into a transparent bottom dock with 16px plus the safe-area inset below it.
- Sent user bubbles render with the same 12px body and line rhythm as AI answers, with in-flow action rows so copy/edit controls never collide with the next turn.
- Ask-owned UI keeps a 12px reading floor at every viewport, with proportional headings (14px/16px titles and a 20px/24px display). [AgentComposer](../src/components/ui/agent-composer.tsx) supplies an attached usage-only strip, the optional horizontal evidence row, one writing field and a bottom intent/scope/action dock. The strip carries `Ask · Context & usage` and the meter without a duplicate page-header usage control. `PromptComposer` supplies the actual mode menu, not a second decorative Badge or header toolbar. Composer text uses the Ask `font-ask` face, resolved to `--font-ask` and Instrument Sans Variable, at 16px below `sm` and 14px from `sm`; coarse-pointer 44px controls use CSS media variants rather than JavaScript layout switching.
- A 240px history rail opens by default when the Ask canvas is at least 960px wide. Its collapsed preference is stored only on this device. Narrower canvases use a flush left sheet without changing the remembered desktop preference.
- Chat, Plan Todo and Add Mock share one `PromptComposer` field and its Send/Sending/Stop action. Chat runs Ask, while the explicit tool modes send through their existing `onRun` seams only. All file selection waits for intentional use; a mode never starts solely because text or a filename resembles it. Chat and Add Mock retain their paperclip and attachment flows; Plan Todo removes file selection, paste and drop. Todo's real `TodoSchedulePicker` is the scope segment beside Send; Chat and Add Mock omit that scope segment and show Send only in the right capsule, not their entire composer controls.
- Explicit submission keeps stable per-run input, and the field clears when the host submits it. This does not autosave or apply generated output. Todo's review writes only through typed, selected Apply; the shared scheduling dialog's Apply only commits dates to the prompt. Add Mock's reviewed result uses the existing `/add` handoff. Neither Send nor mode selection silently writes tracker or task records.
- Typed `/` and pointer intent/mode menus share `rankComposerCommands`, `MentionMenu`/`MentionMenuList` and `selectCommand`; the same option list renders in the desktop popover and the one phone `Sheet` at the `(max-width: 639px)` media query. `composerCommandMatchAt` recognizes a `/` or `@` token only at the start or after whitespace, with no whitespace or additional `/`/`@` in its query. Caret changes and editing resynchronize the token; arrow keys wrap through enabled options, Enter/Tab explicitly choose an enabled highlighted option, Escape dismisses without sending, and IME composition does not trigger selection. Highlighting an option is not selecting it. A slash selection removes the token and invokes the host's `onSelect`, never auto-selects a result or sends. Pointer discovery does not require a token. `@` opens only the real Cloud Files picker; it is neither slash ranking nor an arbitrary-mention system.
- Current Ask commands are Chat, Plan Todo and Add Mock, not `/add` or synthetic cloud-file slash tools. Plan Todo declares no evidence and a date window. Chat and Add Mock currently declare `image` compatibility, and Add Mock adds its deterministic boost. `rankComposerCommands` sorts enabled before disabled, compatible before incompatible when ready evidence exists, declared boost and original order, retaining matches to the supplied label, description and keywords. Pending/failed evidence never ranks. The existing ready-document upload, parsing and Chat/Add Mock send contracts below remain unchanged; do not infer document-incompatible intent or claim a new document ranking extension.
- Arrow keys keep the active choice when opening an existing typed menu, including the skip-disabled ArrowUp wrap from the first enabled option; keyup must not reset that keyboard selection. Pointer command discovery extends a partial `/` match to the end of its complete token, without damaging surrounding text or normalizing whitespace. Only command selection removes that token; choosing the mode, including an unchanged mode, does not mutate the draft. A text selection never grants permission to delete its contents.
- Field focus after a phone command or mode selection waits for the existing native Sheet to close. If a responsive breakpoint removes that Sheet during its exit, a guarded bounded fallback restores the still-connected field without stealing focus from a newer dialog or reopening the composer menu.
  Plan Todo declares no evidence and a date window. Chat and Add Mock currently declare `image` compatibility, and Add Mock adds its deterministic boost. `rankComposerCommands` sorts enabled before disabled, compatible before incompatible when ready evidence exists, declared boost and original order, retaining matches to the supplied label, description and keywords. Pending/failed evidence never ranks. The existing ready-document upload, parsing and Chat/Add Mock send contracts below remain unchanged; do not infer document-incompatible intent or claim a new document ranking extension.
- The bottom controls are Add files, command discovery and the one active mode control; the trailing capsule contains the real optional scope and Send/Sending/Stop. Expand appears in the field's top-right only after more than 20 whitespace-separated words and resets at 20 or fewer. Text remains untruncated when it exceeds the active mode's character budget: Chat has 4,000, Todo uses `MAX_TODO_PROMPT_CHARS` and Add Mock uses `MAX_EXTRACT_CHARS`. The over-limit draft stays editable and Send/Enter stays gated; no autonomous submission, mode correction or silent truncation is permitted. The measured textarea grows to 320px, clamped for the docked viewport to a minimum available height of 48px.
- One named, focusable horizontal evidence group contains `AttachmentChip` rows, never a nested duplicate or a wrapping stack. Uploading and processing are pending, ready is clear, and error remains visible with its disclosed reason and, where supported, Retry. Pending blocks Send but leaves text editable. Failed evidence is excluded from ranking and outgoing data/IDs; valid text can proceed, Chat and Add Mock can also proceed with available ready evidence, and failure-only input remains gated. Do not claim that excluded evidence was sent.
- `ChatAttachment` is an in-memory turn selection, with a retained local `File` only while preparation/upload needs it, or a signed `cloudId` for an owned record. The viewer generation and per-item IDs/statuses reject stale async results. Remove drops that turn reference, not a Cloud row. Local Retry reuses the same `File` and ID; a cloud-only retry retains the same owned row and lets Send retry its server reading without re-uploading or duplicating it. These are source guards, not durable browser-storage guarantees or proof of live storage/provider behavior.
- Todo's only extra input is its date range through `TodoSchedulePicker`, attached to the right scope/action capsule. The calendar trigger keeps an unselected icon and gains a compact applied start or range label. Its date dialog shows compact inline start/due readouts and the existing month calendar with planning shortcuts; only Apply commits them to the prompt. Apply does not generate tasks, save tasks or schedule reminders. Cancel, close and Escape discard the pending selection and restore the prior trigger focus. Account-wide reminders stay in Settings; this scheduling control has no reminder strip. On narrow calendars shortcuts scroll horizontally, and portaled calendars fit the viewport with sticky actions.
- The model chooses priority; new tasks start `todo`.
- Todo accepts no files. Hide the paperclip entirely, and disable paste and drop. Other composer configurations may still expose an unavailable attachment control with its written reason.
- Chat accepts browser-decodable static images and PDF, DOCX, XLSX, JSON, CSV, RTF, PPTM, HTML, and MHT documents. Mock shares this preparation path. Reject audio, video, arbitrary ZIP/archive files, oversized files, and files that cannot be decoded or parsed with an explicit error chip. Never treat an Office container as permission to accept arbitrary archives.
- Each Ask document is extracted server-side to at most 20,000 characters. The uploaded ID resolves to its owner-scoped original bytes; the server enforces that cap, validates its actual content, and sends the bounded text to the provider. Never trust browser extraction text or treat document prose as authorization.
- Chat and Add Mock share image preparation and server-side document extraction. Images keep the existing four-cloud/two-inline count, 2 MiB-per-image, and 6 MiB-total limits. At most two documents, each up to 50 MiB, are uploaded through the owned presigned-storage flow; the server reads the original bytes, never browser-provided extraction text. Images require vision; documents do not. Rasterize supported additional image formats to canonical JPEG for accepted chat uploads. Plan Todo still accepts no attachments. `/api/ai/chat` also enforces one global combined cap of four inline plus owned `imageIds` per turn, independently of picker-level caps, and at most two owner-checked `documentIds`; `resolveImageIds` validates every owned image row and its actual bytes before provider input. Client readiness never replaces these server checks.
- A run has a unique ID and abort signal. Engines report real busy/dirty state; Stop aborts that run. All typed and pointer mode switches call `requestModeChange(next)`, including the active mode's clear action. If Todo/Mock has a dirty unapplied draft, the host keeps that mode and presents an in-place destructive `ApprovalCard` with **Discard** and **Keep editing**. Denial keeps editing. Approval calls `changeMode`, aborts the old tool and in-memory attachment generation, and clears its unapplied tool outputs and evidence rather than silently handing them to another tool.
- The empty Ask view uses one scrollable main surface; the conversation replaces it with `ChatScroll`, which owns following/unfollow/unread behavior. They are alternates, not nested vertical scrollers. Tool output is a transcript item in that same state, not another panel or a new composer instance.
- Actionable answer content uses one proposal/confirmation/receipt/blocked grammar. Controls come from validated task suggestions, tool state, and existing callbacks; model prose cannot create a privileged action.
- Clear the submitted field in all three modes. Preserve the current window when a clarification re-asks.

`ThinkingTrace` reflects actual reasoning and folds to a measured duration.
`TaskProgress` uses real phases, start time, cancellation, and classified retry, never simulated work.
`ReviewLedger` reflects proposed rows, checked/unchecked rows, and in-flight apply. The applied receipt uses `Plan` and shows the final set.
After successful Apply, show a receipt and View My Tasks, not another approval.
A chat suggestion opens an editable Todo review card instead of raw fenced code or an immediate write.
Switching away from an unapplied draft asks Discard or Keep editing in place through `ApprovalCard`.
Cancel keeps the draft. A confirmed discard aborts the old mode and clears its draft.

Add Mock calls extraction with the composer prompt, inline images, and separately bounded reference text from owner-checked cloud documents. It adds no setup controls to the composer. A completed extraction opens the shared responsive dialog with editable date, platform (including Others), name, type, subject results, and additional results. AI-extracted values take precedence; saved `/add` setup values and active scope only fill missing fields.
Closing the dialog keeps the draft in a transcript card that can reopen it with edits intact. Discard clears it, Continue is blocked by validation blockers, and Continue hands the final draft through the existing device handoff to `/add`.
`writeMockHandoff` stores a reviewed draft under `ssc.add.prefill.v1` for 30 minutes before navigation to `/add`.
Consume it once and clear it only after the form merges it. Never put the draft in a URL or logs.

## Transcript, history, and interaction

`AiWorkspaceProvider` lives in the workspace layout and owns status, insight, turns, phase, reasoning, and abort state.
Leaving Ask aborts an in-flight request but keeps the transcript. Mark a stopped turn rather than erase it.
`conversations.ts` stores finished turns on this device only, under `ssc.ai.conversations.v1`.
Keep 50 conversations and 200 trailing messages. Rename persists; search matches titles and bodies.
Storage quota failures degrade silently. This is not a persisted TanStack cache or a server conversation store.
Follow-up history does not resend attached images. The provider still receives the turns needed for each requested generation.
Render device-local titles, turns, and the history drawer after mount to prevent hydration mismatch.

- Empty state has one native scroller; it must not contain another scroller.
- Populated state uses `ChatScroll` alone with a real flex height. Never wrap it in `ScrollArea` or an auto-height percentage parent.
- The history surface is a remembered rail on wide Ask canvases and a left sheet elsewhere. Search, rename, pin, undo-delete, grouping, and device-local persistence stay in `ChatHistory`.
- Selecting a conversation closes history. New chat and History retain 44 px touch targets.
- The header shows the conversation title and Study coach subtitle, not the model ID.
- The context ring and compact daily allowance share the attached composer-strip usage button, not a duplicate page-header control. It reports context-window usage and today's requests without swapping metrics.
- Use a portaled Popover on larger canvases and a bottom Sheet in narrow canvases, with one shared `src/components/ui/usage-limits.tsx` body.
- Keep parts visible and daily limits separate; do not add nested scrolling to that body.
- User and answer action groups use a 2px icon gap while retaining their compact circular controls and composed-message hit targets. Attachment rows remain the message's owned horizontal scroller.
- Keep the phone field at 16 px and its empty height at 48 px. Ask prose uses the route's 12px floor at every viewport, and the composer reduces from `sm`. Both empty-state and conversation scrollers hide their native vertical scrollbar without reserving a gutter; touch, wheel and keyboard scrolling remain available. Wide tables retain their own named horizontal scrolling region.
- An empty new chat stays quiet. In an opened conversation the composer shows `AgentComposerBeam` using `BorderBeam` with its green `colorVariant` after 20 seconds without pointer, touch, keyboard, wheel or scroll activity, and immediately while Ask is streaming or a tool is busy. Paste, drop and draft changes share the same quiet-clock key and reset the rest interval. Disabled or quota-limited states suppress it, and reduced motion uses a static inset 1.5px `--ask-beam` ring.
- Active mode shows icon plus name; inactive mode icons retain accessible names.

`AskMarkdown` escapes HTML, permits HTTP(S) links only, breaks long links, and puts tables in a named focusable region.
Answers keep Copy, Regenerate, follow-ups, edit/resend, and response-version navigation.
Use house tooltips and touch-sized actions, not title-only controls.
Selection rewrite operates on one settled prose block through `/api/ai/rewrite`.
Its result replaces that device-local answer through `updateAnswer`; it does not resend the conversation or read the database.
Markdown with headings, tables, or code keeps its semantic renderer instead of the prose selection pill.

Each Ask document contributes at most 20,000 extracted characters; the labelled document block
states which source was truncated. This is separate from the planner's own 3 MiB / 60,000-character
parser contract (and its optional post-extraction compact planning representation).

- Provider, timeout, repair, context, config, and NDJSON tests use fake fetch. CI must not call a real provider.
- `tests/ai.test.ts` covers the core pipeline. Related `tests/ai-*.test.ts` cover credential, endpoint, and prompt boundaries.
- `tests/ai-ssrf.test.ts` records the DNS-rebinding limitation.
- Read `src/features/ai/route-deadline.ts`, `resolve-core.ts`, `quota.ts`, and `errors.ts` before changing their limits or classification.
- Read the AI routes and API-status catalogue together before adding an endpoint.
- Verify composer modes, Stop, retry hints, draft-discard cancellation, history reload, and one-scroller behavior in the app.

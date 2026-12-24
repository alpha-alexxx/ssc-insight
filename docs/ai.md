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
- `/api/ai/status` reports `unconfigured`, `ready`, `personal-invalid`, or `env-ready`.
- Without usable configuration, generation fails closed. Do not simulate an AI result.
- `AiSettingsForm` serves Settings and the unconfigured Ask surface. It uses one form/schema contract.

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

- One centered 45rem conversation sits below a single 56px Ask header. The shell pins the Ask frame, keeps the header outside the transcript scroller, and retains one vertical scroller per empty or populated state. The same keyed composer moves from the empty-state composition to the bottom dock after the first turn.
- Sent user turns are restrained right-aligned outlined bubbles. Assistant answers stay unboxed and use 15px desktop prose. Copy/edit actions remain in flow rather than colliding with the next turn.
- Ask uses Instrument Sans, a 12px reading floor, 12px mode-strip text, 13px controls/history/meta, and 15px desktop composer text. The phone composer stays at 16px to prevent iOS focus zoom. Greetings are 28px on phones and 32px on desktop; no text is reduced to the former 8px chip exception.
- A 17rem desktop history rail retains its device-local collapsed preference and collapses to zero rather than an icon rail. The phone retains the shared, focus-managed left Sheet without changing the remembered desktop preference.
- Chat, Todo, and Mock share one `PromptComposer` field, paperclip, Send/Stop button, and draft value. New chat retains the selected tool and its empty state and unsent draft through the existing callback.
- `/` opens the slash command palette. The always-visible composer strip also selects Chat, Todo, or Mock through a dropdown on wide composers and a focus-managed bottom Sheet on narrow composers. It shows the current mode, keeps × inside the mode group, and routes selection and clearing through the existing guarded mode seam. The strip, writing area, and lower controls share one rounded Hairline `AgentComposer` surface; do not nest a second bordered writing card. Footer groups wrap within their available width rather than hiding controls, shrinking targets or covering Send.
- The paperclip opens Local Files and Cloud Storage, while `@` continues to target cloud files. Expand sits beside the field and Send at the bottom-right. One guide placeholder serves every mode: `Ask the agent, / for commands, @ for files`.
- Todo's only extra input is its date range. The model chooses priority; new tasks start `todo`.
- Todo accepts no files. Keep the paperclip visible but disabled with its written reason, and disable paste and drop.
- Chat and Mock share `prepareImages`: at most two PNG/JPEG/WebP screenshots, downscaled before upload.
- Invalid type or disabled vision produces an error chip rather than an invalid send.
- A run has a unique ID and abort signal. Engines report real busy/dirty state; Stop aborts that run.
- Tool output is the last transcript item, not a second scrollable panel.
- Actionable answer content uses one proposal/confirmation/receipt/blocked grammar. Controls come from validated task suggestions, tool state, and existing callbacks; model prose cannot create a privileged action.
- Clear the submitted field in all three modes. Preserve the current window when a clarification re-asks.

`ThinkingTrace` reflects actual reasoning and folds to a measured duration.
`TaskProgress` uses real phases, start time, cancellation, and classified retry, never simulated work.
`ReviewLedger` reflects proposed rows, checked/unchecked rows, and in-flight apply. The applied receipt uses `Plan` and shows the final set.
After successful Apply, show a receipt and View My Tasks, not another approval.
A chat suggestion opens an editable Todo review card instead of raw fenced code or an immediate write.
Switching away from an unapplied draft asks Discard or Keep editing in place through `ApprovalCard`.
Cancel keeps the draft. A confirmed discard aborts the old mode and clears its draft.

Add Mock calls extraction with the composer prompt and its screenshots. It adds no setup controls to the composer. A completed extraction opens the shared responsive dialog with editable date, platform (including Others), name, type, subject results, and additional results. AI-extracted values take precedence; saved `/add` setup values and active scope only fill missing fields.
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
- The header shows the conversation title when one exists, not a Study coach subtitle or a model selector.
- The context-window ring and its percentage live at the right of the composer strip. It reports context-window usage without swapping metrics; the shared usage panel retains separate daily limits.
- Use a portaled Popover on wide composers and a bottom Sheet on narrow composers, with one shared `src/components/ui/usage-limits.tsx` body. Escape and outside dismissal retain focus on their trigger.
- Keep parts visible and daily limits separate; do not add nested scrolling to that body.
- Keep the phone field at 16 px and its empty height at 48 px. The workspace shell and `main` give Ask a shrink-constrained column using the live viewport height; only the transcript or empty-state support scrolls, while the composer stays inside the frame. Selected tools sit in the outer composer's header, above an inset writing
  surface. The single shell keeps the field, attachments, and mode-specific lower controls together.
  Todo keeps `ParseTodos`' real `DateRangePicker` as `controls`; Mock adds no
  invented configuration. Preserve the `modePicker` and `controls` contracts,
  prompt recovery, dirty-switch confirmation, and Review/Apply flow. The mode
  selector, date range, and Send must wrap without overlapping at a real 320px
  coarse-pointer viewport.
- Ask prose uses the route's 12px reading floor and 15px body on desktop; the composer reduces to 16px on phones and its supporting controls use 13px. Both scrollers retain the same thin themed scrollbar with symmetric stable gutters so the 45rem column stays aligned over the composer.
- On an untouched new chat the composer shows its green beam immediately. In an existing chat it arms after 1.5 seconds without pointer, touch, keyboard, input, wheel, or scroll activity; streaming and disabled states suppress it, and any activity resets the quiet interval. Reduced motion uses a stationary 1.5px green ring. The composer owns the racing-green tokens (`oklch(0.405 0.078 165)` light and `oklch(0.79 0.082 163)` dark) rather than the selected portfolio accent, plus an explicit isolating layer and a content-box ring mask. It does not rely on the installed package's faint stroke or compiled compositing rule.
- Active mode has an explicit `aria-label="Message"` writing field and an attached, labelled tool tray for its inputs; inactive mode icons retain accessible names. New-chat support scrolls but never pushes the composer out of the live viewport.

`AskMarkdown` escapes HTML, permits HTTP(S) links only, breaks long links, and puts tables in a named focusable region.
Answers keep Copy, Regenerate, follow-ups, edit/resend, and response-version navigation.
Use house tooltips and touch-sized actions, not title-only controls.
Selection rewrite operates on one settled prose block through `/api/ai/rewrite`.
Its result replaces that device-local answer through `updateAnswer`; it does not resend the conversation or read the database.
Markdown with headings, tables, or code keeps its semantic renderer instead of the prose selection pill.

## Sources and verification

- Provider, timeout, repair, context, config, and NDJSON tests use fake fetch. CI must not call a real provider.
- `tests/ai.test.ts` covers the core pipeline. Related `tests/ai-*.test.ts` cover credential, endpoint, and prompt boundaries.
- `tests/ai-ssrf.test.ts` records the DNS-rebinding limitation.
- Read `src/features/ai/route-deadline.ts`, `resolve-core.ts`, `quota.ts`, and `errors.ts` before changing their limits or classification.
- Read the AI routes and API-status catalogue together before adding an endpoint.
- Verify composer modes, Stop, retry hints, draft-discard cancellation, history reload, and one-scroller behavior in the app.

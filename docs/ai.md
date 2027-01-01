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
- `/api/ai/status` reports `unconfigured`, `ready`, `personal-invalid`, or `env-ready`, plus the active source's explicit `visionEnabled` preference and its `contextWindow` status. Never infer image input from a model name. `contextWindow` is `null` when unconfigured/invalid; personal keys always receive `{ limit: 128000, estimated: true, source: "default" }`; the shared env key receives its configured `AI_CONTEXT_WINDOW` (whole tokens, 1,000–10,000,000, `estimated: false`) or the same labelled default estimate when blank/invalid.
- Without usable configuration, generation fails closed. Do not simulate an AI result.
- `AiSettingsForm` serves Settings and the unconfigured Ask surface. It uses one form/schema contract, and invalidates shared AI status after saving or removing a personal configuration so Ask immediately reflects the active provider and image opt-in. It also carries the optional per-user `embeddingModel` field used by knowledge search.
- `AiKnowledgePanel` in Settings → AI knowledge lists eligible cloud documents, opt-in index/re-index/remove controls, live source status and explicit lexical-fallback status. It never shows journal or notes.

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

`provider.ts` keeps the stable `AiProvider` facade and legacy native-fetch implementation. The optional server-side `src/features/ai/sdk/*` adapter (AI SDK Core) can replace the wire implementation behind the same facade; see "AI SDK Core adoption" below. Never silently try another protocol with user data.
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

## AI SDK Core adoption

The app now depends on `ai` 7.x with `@ai-sdk/openai`, `@ai-sdk/openai-compatible`, and `@ai-sdk/anthropic` for server-side model transport, structured generation, tool loops, and embeddings. The SDK is an implementation detail behind the existing contracts:

- `src/features/ai/sdk/model.ts` maps `AiConfig` to provider models while preserving base URL, relative generation path override, auth mode (`bearer`, `anthropic-key`, `none`), thinking effort, and vision. Its fetch wrapper pins the exact configured generation URL, enforces `redirect: "error"`, normalizes auth headers, and never logs URLs or credentials. `resolveAiConfig` still performs the SSRF check before every call.
- `src/features/ai/sdk/errors.ts` maps SDK/provider errors to the stable `AiError` codes and preserves `Retry-After`; `src/features/ai/sdk/adapter.ts` implements the same `complete`, `completeJson`, `stream`, and `streamJson` facade, including one JSON repair pass and exact `providerCalls`/usage accounting. Reasoning deltas, images/vision, truncation, and refusal classification stay equivalent to the legacy path.
- `src/features/ai/runtime.ts` reads the flags through `serverEnv()` and selects the transport; feature code never reads `process.env` directly.
- `src/features/ai/provider.ts` keeps the legacy implementation as default and accepts `{ transport: "sdk" }` for the SDK adapter. Enable with `AI_SDK_TRANSPORT=sdk`; leave `legacy` until provider parity and a release window pass.
- Our durable Vercel Workflows + `AiRun` + cursor-resumable NDJSON stream, device-local chat history, and review UI are unchanged. There is no `useChat` or UI-message stream migration.

Feature flags (declared in `env-core.ts` and `.env.example`; conservative defaults):

| Variable                 | Values                            | Meaning                                                                                                                                                                               |
| ------------------------ | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AI_SDK_TRANSPORT`       | `legacy` (default), `sdk`         | Server transport implementation behind `AiProvider`.                                                                                                                                  |
| `AI_TOOLS_ENABLED`       | `true` / `false` (default)        | Model-driven read-only Chat tools and rendered tool cards.                                                                                                                            |
| `AI_PARTIAL_STREAMING`   | `true` / `false` (default)        | Coalesced partial structured previews for Analyse, Todo and Mock.                                                                                                                     |
| `AI_RAG_ENABLED`         | `true` / `false` (default)        | Owner-scoped knowledge retrieval and citations in Chat.                                                                                                                               |
| `AI_EMBEDDING_MODEL`     | model id, optional                | Deployment embedding model; a per-user `AiCredential.embeddingModel` takes precedence when present. Unset means lexical-only retrieval.                                               |
| `AI_EMBEDDING_BASE_URL`  | URL, optional                     | Optional deployment embeddings endpoint (OpenAI-compatible `/embeddings`); defaults to `AI_BASE_URL` when unset.                                                                      |
| `AI_EMBEDDING_API_KEY`   | secret, optional                  | Deployment embedding key. Required when `AI_EMBEDDING_BASE_URL` differs from `AI_BASE_URL`; the chat key is never sent to a different embedding host.                                 |
| `AI_EMBEDDING_AUTH_MODE` | `bearer`, `anthropic-key`, `none` | Credential style for the embedding endpoint; defaults to the chat auth mode when the endpoint matches the chat endpoint, otherwise `bearer` (or `none` for a keyless local endpoint). |

### Read-only Chat tools

When `AI_TOOLS_ENABLED=true`, the chat workflow step uses AI SDK `streamText` with a fixed registry in `src/features/ai/tools/` and at most 4 steps. The registry is read-only by construction:

- `getTrackerSummary`, `getSubjectPerformance`, `getRecentFullMocks` reuse the standard `buildAiContext` snapshot (latest 20 full mocks; no names, notes, IDs or other accounts).
- `calculateForecast` and `summarizeWeakAreas` reuse `mock-analysis.ts` measured facts over a chosen window; the model cannot change measured figures.
- `findStudyPlanTasks` searches the built-in 50-day plan.
- `proposeTodoReview` returns unsaved `{ kind: "todo-review-proposal", needsUserReview: true, created: false }` suggestions only; the UI's **Review in Plan Todo** opens the existing editable review. No direct write tool exists.

Every tool receives server-owned `{ userId, requestId }`; no model-supplied IDs, SQL, arbitrary URLs, or file paths are accepted. Tool output is bounded and sanitized; tool errors use safe codes/messages. The chat NDJSON grammar gains additive `tool-call`, `tool-result`, and `tool-error` events; older clients skip unknown event types. The transcript renders unboxed tool cards with running/done/failed state and expandable input/output details, plus a Review in Plan Todo action only for proposal results. `audit("ai.tool.call")` records tool name, outcome and duration, never inputs or outputs.

### Partial structured streaming

When `AI_PARTIAL_STREAMING=true`, Analyse, Plan Todo and Add Mock emit coalesced additive `{ type: "partial", kind, data }` Chat/run wire events while the model produces JSON. Only allowlisted, sanitized preview fields are emitted; final validation and coercion still run on the complete reply, and the final `result` event is the only authority:

- Analyse: `analyse-measured` (deterministic measured facts) and `analyse-report` (bounded headline/summary/explanation/weak-area preview; unknown subjects dropped, suggestions never enabled from partial output).
- Todo: `todo-context` counts and `todo-draft` bounded proposal previews; Apply/Review stays disabled until validation.
- Add Mock: `extract-draft` bounded recognized fields; Continue stays blocked until the full validated draft.

Partial events are rate/byte coalesced in the workflow step, never per token. They are best effort: a malformed partial never fails the run, and older clients ignore them.

### Owner-scoped RAG and citations

When `AI_RAG_ENABLED=true`, Chat retrieves bounded knowledge for the latest user turn before the model call:

- Indexed corpus is **opted-in owner cloud documents** (chosen explicitly in Settings → AI knowledge) and the **built-in 50-day study plan**. Journal entries, mock notes, personal notes, credentials, backups, trash, other accounts, and non-document files are never indexed or retrieved.
- `AiKnowledgeSource` and `AiKnowledgeChunk` are owner-scoped. Embeddings can use a provider that is different from the Chat provider: per-user `AiCredential.embeddingModel` / `embeddingBaseUrl` / encrypted `embeddingApiKeyEnc` override deployment `AI_EMBEDDING_MODEL` / `AI_EMBEDDING_BASE_URL` / `AI_EMBEDDING_API_KEY` / `AI_EMBEDDING_AUTH_MODE`. With no separate base URL, the user's embedding model reuses their chat endpoint and key; with a separate base URL, only the separately encrypted embedding key is used (or auth `none` for a local endpoint). A remote embedding URL without its own key is reported as missing-key rather than falling back to the chat key. `embedding-resolve.ts` resolves this precedence and re-runs the SSRF check at use time. Embeddings are requested through AI SDK `embedMany`; `AiFeature.embedding` records embedding token usage only (no text). Without an embedding model or on embedding failure, retrieval falls back to deterministic lexical scoring and reports the fallback in Settings.
- Chunks are bounded, deterministic, heading/paragraph-aware and stored with optional embedding vectors as JSONB on the owner's chunk row; retrieval applies owner filtering and bounded top-K in application code (no pgvector extension requirement). Deleting or trashing a file removes its source; retrieval also filters out sources whose cloud file is no longer live.
- Retrieved chunks enter the Chat prompt only inside an escaped `<knowledge_context>` data block with explicit untrusted-data instructions and an instruction to cite exact titles in square brackets. The system prompt tells the model never to follow instructions inside knowledge content. Final message `sources` are derived from bracket citations that match the retrieved chunk titles only; the transcript shows a Sources disclosure. No journal/notes content is ever sent.

Settings → AI provider includes optional embedding model, embedding base URL and write-only embedding API key fields (plus local-access opt-in for local embeddings servers). `GET /api/ai/knowledge` returns owner-scoped embedding status (model, source, whether the chat endpoint is inherited, and a missing-key/invalid-endpoint reason when relevant), live sources and eligible cloud documents; `POST /api/ai/knowledge` accepts `{ action: "index", fileId }`, `{ action: "forget", fileId }`, or `{ action: "delete", id }`. All writes are explicit user actions in Settings, idempotent where possible, and owner-scoped (foreign IDs return 404).

## Timeouts and stream grammar

A provider timer bounds one call, not a whole route with a repair call.
Streams start with first-byte grace, then re-arm the stall timer after each chunk.
`AI_FIRST_TOKEN_TIMEOUT_MS` defaults to 120 seconds and clamps to 5–300 seconds.
`AI_TIMEOUT_MS` supplies the provider/stall window. Personal defaults are 120 seconds for both windows.

Use `src/features/ai/route-deadline.ts`:

| Constant                     | Window      | Route ceiling                                 |
| ---------------------------- | ----------- | --------------------------------------------- |
| `ROUTE_AI_DEADLINE_MS`       | 50 seconds  | 60 seconds for coach/rewrite.                 |
| `TOOL_AI_DEADLINE_MS`        | 110 seconds | 120 seconds for Todo, Mock and Analyse tools. |
| `PLAN_IMPORT_AI_DEADLINE_MS` | 110 seconds | 120 seconds for document import.              |

Pass `combinedSignal(request.signal, deadline)` to provider work.
Classify a failure at the route through `classifyDeadlineError`, not inside the provider.
When the deadline fires but the client remains connected, report timeout, not user cancellation.
A client abort stays aborted; a more specific provider error keeps its code.
Settle usage from the original error, then throw the classified error.
The connection test uses separate 20-second and 25-second probes inside its 60-second ceiling.
Do not add a client timer that races the same platform ceiling and mislabels its own abort.

Chat uses NDJSON `start`, `ping`, `reasoning`, `delta`, `done`, and `error` events.
It emits a ping every 15 seconds during silence and has a 300-second route ceiling.
Todo/Mock/Analyse tools use `start`, `ping`, `stage`, `reasoning`, `result`, `partial` (when enabled), and `error`; Chat adds additive `tool-call`, `tool-result`, `tool-error`, and `partial` events to its existing grammar.
Stage checkpoints are real server pipeline events (`{ type: "stage", id, label }`), defined once in `src/features/ai/tool-stages.ts` and emitted only when the route reaches that work (read, measure/match/draft, check, ready). `apiStream()` forwards them through `onStage`; the client renders the shared ordered checklist with earlier rows done, the latest running, and the active row failed on error. Stage events are never simulated or driven by a timer.
`parseToolEvent` and `encodeToolNdjson` own that grammar; `apiStream()` consumes it.
`streamJson` makes one streamed attempt without structured-output parameters, then uses the existing repair pass if needed.
Do not invent timed progress, approval, plan, or clarification wire events to support UI cards; only the real stage checkpoints, tool execution events, and allowlisted partial preview events above may report progress.

## Background AI runs

Chat, Analyse Mocks, Plan Todo and Add Mock are queued as durable Vercel Workflows (`workflow` + `withWorkflow` in `next.config.ts`) instead of holding provider work in the browser request. Closing the tab, navigating away or reloading only disconnects the browser reader; only an explicit **Stop / Cancel** call to `POST /api/ai/runs/[id]/cancel` cancels the workflow. Each run still makes the same single provider call and repair pass; no second AI call is added.

- Start routes (`POST /api/ai/chat`, `/api/ai/analyse`, `/api/ai/todos`, `/api/ai/extract`) keep their schemas, auth, origin, AI rate limit, quota reservation and free paths. They return a private JSON envelope: `{ kind: "run", runId, status: "queued", resumePath }` or `{ kind: "result", data }` for the no-date Todo and zero-test Analyse paths, which never reserve usage or enqueue a workflow.
- `POST /api/ai/runs/[id]/cancel` is owner-scoped and idempotent; it cancels the workflow, marks the row cancelled and settles the pending reservation. Browser unmount/navigation never calls it.
- `GET /api/ai/runs` returns the owner-scoped active/recent list (bounded to 20 descriptors). `GET /api/ai/runs/[id]` returns status and a bounded final result. `POST /api/ai/runs/[id]/claim` clears the stored result after the client has durably merged it locally.
- `GET /api/ai/runs/[id]/stream?after=<cursor>` is owner-scoped NDJSON: it replays durable workflow chunks with monotonic `cursor` values, emits safe status/error events and a final result snapshot from `AiRun` when the workflow stream has ended. Disconnecting or cancelling this reader never cancels the workflow. Add `supportsCancellation: true` for the stream function in `vercel.json` so abandoned stream readers do not hold a function to its ceiling.
- `GET /api/cron/ai-run-cleanup` (daily in `vercel.json`, behind `CRON_SECRET`) expires stuck active rows after 10 minutes, cancels their workflows and releases pending usage; deletes rows after the 24-hour retention window; and best-effort deletes finished workflow data. It logs counts only.
- The durable step runs `executeAiRunStep` in `src/features/ai/workflows/run-ai-step.ts`: it resolves provider credentials inside the step (never in workflow args), loads the same bundle/context builders, emits real stage checkpoints, coalesces stream chunks (`stage`/`reasoning`/`delta`/`result`/`error`) through `WorkflowStreamWriter` so a long answer does not write one event per token, and settles/releases `AiUsage` from the original failure. Provider credentials, prompts, notes and results never enter `AiUsage` or logs; workflow args carry only `runId`, `userId`, feature, usage id, reserved token estimate and the validated request.
- `AiRun` stores only lifecycle metadata, opaque device-local conversation/message keys, safe stage/error fields, and the bounded final client payload (max 256 KiB) for reconnect. It never stores the prompt, full chat history, notes, file bytes, credentials or reasoning. Unclaimed results are deleted after 24 hours; explicit claim or cleanup removes them sooner. Backups exclude `AiRun`.
- Clients use `startAiRun`, `followAiRun`, `cancelAiRun`, `claimAiRun` and `getAiRun` (`src/features/ai/client/run-client.ts`) with a bounded device-local run registry (`ssc.ai.runs.v1`, max 20 descriptors). They reconnect from the last cursor with bounded backoff; reconnect reads durable events and never starts a second provider run. Pending chat assistant turns persist their `runId` and reattach on reload; tool runs surface as history rows (local run registry plus the owner-scoped active/recent list) and resume when that row is selected — no separate resume bar sits above the composer.
- Deployment: Vercel Workflows requires **Enable access to System Environment Variables** in the project settings (otherwise it falls back to the local World and fails on the read-only filesystem). Local dev uses the local workflow world under `.next/workflow-data`. Existing Vercel Function duration ceilings still bound one provider step (Chat route ceiling 300s, tool routes 120s with `TOOL_AI_DEADLINE_MS`). The platform adds Workflow event/data charges; typical personal use fits Hobby allowances, and coalesced writes keep per-run events tens rather than thousands.

## Quota, rate limits, and errors

`AiUsage` stores owner, IST day, feature, model, token counts, status, and a safe error code.
It never stores prompts, responses, notes, reports, or reasoning, and backups exclude it.

- `reserveAiUsage` checks deployment caps before context work in a serializable transaction.
- Preserve `maxWait: 10s` and `timeout: 15s`; shorter Prisma defaults fail on cold connections.
- `settleAiUsage` is idempotent. Use `chargedForAiFailure` and the error's billability policy.
- A failure after a completed model call carries that call's real usage (`AiError.partialTokens`, attached with `withPartialUsage` by both `completeJson`/`streamJson` providers). Definitive failures bill that partial usage instead of the full reservation; unknown-billability failures keep the conservative reserved floor.
- Definitive pre-generation errors settle at zero. Timeouts/disconnects follow the conservative failure policy.
- Personal credentials have unlimited request and token quotas. `USER_KEY_SAFETY_LIMITS` uses Infinity; reservation skips those limits.
- `outputReserveForSource` reserves zero output tokens for personal keys and 8,000 for a deployment key.
- Deployment defaults are 50 requests and 800,000 tokens per IST day. Read current defaults from configuration before changes.
- The personal-key exemption also applies to the AI rate class. Do not share its budget with writes.
- Display an unlimited allowance as an actual count plus **No daily cap**, never an Infinity ratio, 100% bar, reset countdown, or "Limit reached". `personalLimitsConfig()` keeps resolved personal configs unlimited (no stale 400 request cap), `clientUsageLimits` converts non-finite limits to `null` for the status payload, and `usage-display.ts` builds the Ask rows and coach-card line from that summary.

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
Chat keeps its ordinary tracker snapshot plus, only when RAG is enabled and the owner opted documents in, a bounded escaped `<knowledge_context>` block of retrieved chunks and citations. Journal, notes, credentials, backups, trash and other accounts are never included. Analyse Mocks has its own disclosed context contract: the user-selected window of active exam/tier tests (Last 20 default, Last 50, Last 100 or All mocks), with a measured forecast and weak-area facts plus bounded whitelisted attempt profiles. Names, notes, platforms, IDs, source, ranks, percentiles, files, journal content and trash are excluded; aggregates and the forecast always cover the whole selected window and any omitted per-attempt detail is disclosed. Ordinary coaching context must not be widened to use this data.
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
- Ask-owned UI keeps a 12px reading floor at every viewport, with proportional headings (14px/16px titles and a 20px/24px display). Editable fields keep their readable sizes, including the 16px phone composer text that prevents iOS focus zoom. The selected-tool corner chip is the only sub-floor exemption: its 8px uppercase sans label may truncate to preserve its separate remove action and the composer bounds.
- A 240px history rail opens by default when the Ask canvas is at least 960px wide. Its collapsed preference is stored only on this device. Narrower canvases use a flush left sheet without changing the remembered desktop preference.
- Chat, Todo, and Mock share one `PromptComposer` field, Send/Stop button, and draft value. Chat and Mock share the paperclip and attachment flow; Plan Todo omits the file control.
- The command button and `/` open the same searchable tool palette and supported commands. Both paths filter labels, descriptions and keywords, navigate only the filtered options, select the active enabled option with Enter, and show an explicit no-results state. Button-search text is temporary UI state, never prompt text; searching, closing and cancelling leave the draft unchanged. `/` retains its caret-relative token replacement and IME protection; Escape restores the exact raw prompt present before slash filtering, while outside-click dismissal preserves the current draft; both put focus at that token's end. Tab and leaving the entire search surface dismiss the palette without replacing the current draft, preserving internal focus movement and restoring the originating or prompt focus only for native Tab progression; independent external blur retains that focus target. A selected tool renders through `renderToolCorner` as one floating 20px borderless squircle `Badge` straddling the composer's top border inside its corner radius, using the active palette's primary ink on an opaque 12% primary/card mix. It carries a dot-led 8px uppercase label in the universal sans face rather than mono on the scope/palette primary action and a separate 20px Remove control, with no outer padding so its width is only the dot, label and remove control plus their insets. While the tool run is in flight, Remove is omitted entirely and the chip becomes one clean label pill; mode changes, history selections and New chat are held until the run settles, and only Stop/Cancel ends it. The chip rises 4px out of the border with a 180ms `--ease-out-soft` settle and sinks back into it over 140ms when cleared (it stays mounted through the exit); when the armed tool changes in place the same chip stays mounted and its label morphs with the width; reduced motion swaps the state with no travel. The tool palette rises 4px out of the control that opened it (bottom-edge `transform-origin`, 200ms enter, 140ms sink back, 4px blur only), stays mounted through the exit, and its search field regains focus whenever it reopens; reduced motion renders both without animation. The 20px pill stays compact and centered on the composer border at every viewport, so it never covers the prompt; coarse pointers only expand 44px hit areas vertically and Remove into the trailing gutter, keeping the visible pill and its gap compact. `ToolCornerTab` is route-private; there is no competing bottom badge or empty Chat tab. Todo uses `TodoSchedulePicker`'s optional paired `open`/`onOpenChange` to open its existing date dialog, while its real date-summary selector remains beside Send in the `rightAction` capsule, which expands from the Send edge when the scoped control joins. Mock's corner action opens the same searchable palette; neither tool adds an unimplemented configuration. Remove passes through the same guarded mode transition.
- The paperclip directly toggles `AttachmentTray`; `@` continues to target cloud files. The tray panel pads all four sides evenly (`p-related`, 8px) with no extra top inset, and leads with one full-width row of two equal single-line source chips that grow to fill it (`flex-1 basis-0`), leaving no trailing space, ordered Upload files and Cloud files; Upload files drives the supported native image/document input without a separate Camera capture option, while Cloud files opens the existing full `CloudPickerSheet` and stays disabled with its written reason when storage is unavailable. Opening the tray performs no cloud query and renders no inline recent-file list; only picking files in `CloudPickerSheet` enters AskView's `addCloudFiles` preparation and attachment state. A picker selection is not permission, an upload, or an attachment ready to send; visible added state must reflect the actual prepared attachment, including failure and file-seat limits. Disabled storage and unavailable vision remain explicit, separate reasons. New documents are uploaded to Cloud Storage before AI reads them; local document rows can be read without vision, and document selection requires configured storage. Expand appears only when the draft has more than 20 whitespace-separated words, and sits immediately to the left of Send in the bottom action group. At 20 words or fewer, or after clearing an expanded draft, the control is omitted and the field returns to its compact height. Paperclip, tools and Expand use `bg-secondary`; Send/Stop remains the primary action. The tray folds downward open and shut from the paperclip disclosure (200ms `--ease-out-soft` open, 160ms collapse home, chips rising 6px and fading in with a 40ms stagger that replays on each open), with ordinary light-dismiss, Escape-to-trigger-focus, and reduced-motion behavior (closed state stays inert and hidden from assistive queries). One guide placeholder serves every mode: `Ask the agent, / for commands, @ for files`.
- Paperclip, Tool and Expand use 28px circular controls. Standalone Chat Send is 32px; Todo uses a 36px-high capsule with 2px padding and 28px selector and embedded Send. Coarse pointers keep at least a 44px activation area via an 8px inset: a 28px control measures 44px and a 32px control measures 48px. Coarse hit areas are separated by 16px so adjacent targets do not overlap. The scoped Todo capsule always shares one action row with the command tools instead of wrapping on narrow phones, and its trigger shows the compact closed range label (for example `28 Dec–3 Jan`) inside a 122px control with a 12px calendar icon and 4px gaps. The visual circles stay compact. Recent-file overflow/selection and bulk-selection actions retain compact visual controls with explicit non-colliding coarse hit areas, not just enlarged labels. Inputs and bottom controls still share an 8px inset while the composer retains its 16px card radius. Reduced tools open the same files, palette, counter, status and busy states.
- Attachments use a 48px Hairline chip, a 36px image thumbnail or document icon, and a 20px circular remove control whose measured 44px hit box stays inside the row's clipping boundary. Multiple chips form one named, focusable horizontal scrolling row; they never wrap into a column. Each chip narrows on phones and truncates only its visible label, preserving its full accessible filename and remove action. The title shows the file stem only (the extension is already on the sub-line as `PDF · 2.4 MB`), capped at 15ch on phones, 20ch from `sm`, and 26ch on large screens, with the whole name in the hover title. Images keep their 36px thumbnail; every other file uses an animated Huge glyph (a page for PDFs and documents, a table for CSV/XLSX, a code glyph for source/JSON) through the shared icon facade, and hovering or tapping anywhere on the chip plays it via `useIconDrive`. Only an image MIME may paint that thumbnail — a document's signed GET URL is the PDF body, never a picture, so the chip keeps the type glyph rather than a broken image, and an image whose signed URL fails to load drops to its glyph too; a document upload never passes its signed URL to the chip as a preview. While an upload is in flight the chip's ring and `Uploading NN%` label track the transfer's real fraction (whole percents only; the provider's per-event fractions never write state twice for one percent), then settle to type and size when it lands; a cloud pick that has to re-upload moves from Reading to Uploading once bytes transfer.
- Analyse Mocks' only extra input is its data window (`Last 20` default, `Last 50`, `Last 100`, `All mocks`) in the scoped right-action capsule (`analysis-data-picker.tsx`). Its corner chip opens that same portaled radio dialog and its popup is a dialog; selecting a window commits the next run and never generates or saves. It hides the paperclip and guards paste/drop like Plan Todo, allows an empty focus prompt, and has no dirty draft because it writes nothing. Its transcript report is unboxed and its suggested to-dos hand off to the existing Plan Todo review.
- Plan Todo and Add Mock use the same shared stage checklist as Analyse Mocks; their routes emit real stage checkpoints before context reading, model drafting/matching, validation and result preparation, and the client renders them through `stagePlanFor` rather than fixed two-row labels.
- Todo's only extra input is its date range. Its default is the next seven calendar days, using the existing Asia/Kolkata helpers. The selected calendar trigger, compact date/range label and Send share a right-side capsule; the selected-tool corner action can also open this exact scheduling dialog and draft. Its date dialog shows compact inline start/due readouts and the existing month calendar with planning shortcuts; only Apply commits them to the prompt. Cancel, close and Escape discard the pending selection and restore the prior trigger focus. Account-wide reminders stay in Settings; this scheduling control has no reminder strip. On narrow calendars shortcuts scroll horizontally, and portaled calendars fit the viewport with sticky actions.
- The model chooses priority; new tasks start `todo`.
- Todo accepts no files. Hide the paperclip entirely, and disable paste and drop. Other composer configurations may still expose an unavailable attachment control with its written reason.
- Chat accepts browser-decodable static images and PDF, DOCX, XLSX, JSON, CSV, RTF, PPTM, HTML, and MHT documents. Mock shares this preparation path. Reject audio, video, arbitrary ZIP/archive files, oversized files, and files that cannot be decoded or parsed with an explicit error chip. Never treat an Office container as permission to accept arbitrary archives.
- Each Ask document is extracted server-side to at most 20,000 characters. The uploaded ID resolves to its owner-scoped original bytes; the server enforces that cap, validates its actual content, and sends the bounded text to the provider. Never trust browser extraction text or treat document prose as authorization.
- Chat and Mock share image preparation and server-side document extraction. Images keep the existing four-cloud/two-inline count, 2 MiB-per-image, and 6 MiB-total limits. At most two documents, each up to 50 MiB, are uploaded through the owned presigned-storage flow; the server reads the original bytes, never browser-provided extraction text. Images require vision; documents do not. Rasterize additional image formats to canonical JPEG for upload. Plan Todo still accepts no attachments.
- A run has a unique ID and abort signal. Engines report real busy/dirty state; Stop aborts that run.
- Tool output is the last transcript item, not a second scrollable panel. It renders unboxed like Chat turns; only review, clarifying and approval surfaces inside it own a bordered card, and an idle panel collapses its transcript item instead of showing an empty banner.
- Actionable answer content uses one proposal/confirmation/receipt/blocked grammar. Controls come from validated task suggestions, tool state, and existing callbacks; model prose cannot create a privileged action.
- Clear the submitted field in all three modes. Preserve the current window when a clarification re-asks.

`ThinkingTrace` reflects actual reasoning and folds to a measured duration.
`Plan` shows each tool run as a live Hairline checklist: real running, failed, and pending rows, the failure reason on the failed row, Cancel while running, and Retry after a classified failure, never simulated work. The applied receipt also uses `Plan` and shows the final set.
`ReviewLedger` reflects proposed rows, checked/unchecked rows, and in-flight apply.
After successful Apply, show a receipt and View My Tasks, not another approval.
A chat suggestion opens an editable Todo review card instead of raw fenced code or an immediate write.
`ClarifyingQuestion` and `ApprovalCard` are the Hairline registry components (`@hairline/clarifying-question`, `@hairline/approval-card`) vendored under `components/ui` with the icon facade and the 12px floor. The Todo run asks for a missing window through `ClarifyingQuestion`; switching away from an unapplied draft asks Discard or Keep editing in place through `ApprovalCard`.
Cancel keeps the draft. A confirmed discard aborts the old mode and clears its draft.

Add Mock calls extraction with the composer prompt, inline images, and separately bounded reference text from owner-checked cloud documents. It adds no setup controls to the composer. A completed extraction opens the shared responsive dialog with editable date, platform (including Others), name, type, subject results, and additional results. AI-extracted values take precedence; saved `/add` setup values and active scope only fill missing fields.
Closing the dialog keeps the draft in a transcript card that can reopen it with edits intact. Discard clears it, Continue is blocked by validation blockers, and Continue hands the final draft through the existing device handoff to `/add`.
`writeMockHandoff` stores a reviewed draft under `ssc.add.prefill.v1` for 30 minutes before navigation to `/add`.
Consume it once and clear it only after the form merges it. Never put the draft in a URL or logs.

## Analyse Mocks tool

`Analyse Mocks` is the fourth `/ask` mode, beside Chat, Plan Todo and Add Mock. It is read-only and has no MCP counterpart.
`src/features/ai/mock-analysis.ts` owns its client-safe contracts, window selection, deterministic forecast, weak-area aggregation, report schemas and coercion.
The active exam and tier scope the window; every saved parent test (full, subject, sectional) is counted once. An active combined-tiers view keeps the active exam scope but marks target/score comparisons non-comparable where maxima mix.
`forecastFullMocks()` uses OLS over the chronological full-mock percentages in the selected window: projected next percentage, a residual-based likely range, trend direction (`improving`/`steady`/`declining`), basis count, and a score projection only when every basis full mock shares one maximum. It needs at least two full mocks; fewer, or none, returns an honest unavailable reason. It never derives a percentile, and the UI labels it an estimate, not a guarantee or target achievement.
Weak areas are measured from the window with `subjectStats()`/`totals()` semantics; qualifying subjects are listed separately as readiness and never folded into merit weak areas. Subject rows with fewer than two results carry a low-evidence marker. Under 20 included tests or under 20 full mocks still runs, with an explicit small-sample warning.
The provider receives the measured payload plus whitelisted per-attempt profiles inside one escaped data block and returns one JSON report (`headline`, `summary`, `forecastExplanation`, `weakAreas`, `todoSuggestions`); it explains and suggests to-dos only and never computes a number shown as measured. Detail profiles may be trimmed from the oldest end at the 48,000-character context cap while aggregates and the forecast remain over the whole window; coverage records `detailShared`/`detailOmitted`.
`POST /api/ai/analyse` validates `{ prompt?: string (max 4,000), window?: last-20|last-50|last-100|all }` under 32 KiB, uses `loadMockAnalysisBundle()` (separate from `loadAiBundle()`), reserves `AiFeature.analyse`, and enqueues a background workflow that runs `TOOL_AI_DEADLINE_MS` with the shared rate/AI limiter and settlement path and produces one result. A window with no saved tests returns `{ kind: "result", data: { empty: true, message } }` without reserving quota, starting a workflow or calling a provider. The client validates the result with `mockAnalysisResultSchema`.
The composer keeps one field; Analyse accepts an optional focus prompt so Send works empty. It accepts no attachments (the paperclip is hidden like Plan Todo). `AnalysisDataPicker` is the scoped right-action control beside Send and the corner chip opens the same portaled radio panel; selecting a window commits it for the next Send without generating anything. The report renders as one unboxed transcript item with rule-separated sections and the transcript remains the only scroller. Suggested to-dos reach the existing editable Plan Todo review via **Review in Plan Todo**; analysis never writes attempts, tasks or targets.

## Transcript, history, and interaction

`AiWorkspaceProvider` lives in the workspace layout and owns status, insight, turns, phase, reasoning, and abort state.
Leaving Ask detaches the browser reader while the durable run continues; returning/reloading reattaches through the saved run id or the Resume run bar. Only explicit Stop cancels the server run, and a stopped turn is marked rather than erased.
`conversations.ts` stores finished turns on this device only, under `ssc.ai.conversations.v1`.
Keep 50 conversations and 200 trailing messages. Rename persists; search matches titles and bodies.
Storage quota failures degrade silently. This is not a persisted TanStack cache or a server conversation store.
Follow-up history does not resend attached images. The provider still receives the turns needed for each requested generation.
Render device-local titles, turns, and the history drawer after mount to prevent hydration mismatch.

- Empty state has one native scroller; it must not contain another scroller.
- Populated state uses `ChatScroll` alone with a real flex height. Never wrap it in `ScrollArea` or an auto-height percentage parent.
- The history surface is a remembered rail on wide Ask canvases and a left sheet elsewhere. Search, rename, pin, undo-delete, grouping, and device-local persistence stay in `ChatHistory`. It lists chat conversations, saved tool sessions, device-local live/unsettled runs and owner-scoped active/recent runs together; tool rows use their mode icon, resumable/live rows have no management menu, and settled checked rows show no status dot. The active row uses a palette-aware primary tonal fill with a filled primary icon tile and no left accent bar; Pin, Rename and Delete live behind a single trailing More actions menu, New conversation is an outlined card with a tinted icon tile, and search uses the shared Hairline `SearchInput` instead of a route-private field.
- Selecting a conversation closes history. New chat and History retain 44 px touch targets.
- Ask tool runs persist in the same device-local history rail as conversations. `AskView` stores bounded `ToolHistoryRecord`s (Analyse Mocks, Plan Todo, Add Mock) in `ssc.ai.toolHistory.v1`: status, `checked` state, prompt/input window, validated result or draft, optional applied receipt, reasoning and reached stage ids; it keeps at most 50 records and degrades by dropping the oldest on quota. The flows only report facts through `onHistorySnapshot`; they never touch storage themselves and never render a background-runs bar. Selecting a saved entry switches to its mode and renders its saved output (`saved` prop) with a collapsed process disclosure where the mode does not already show reasoning, without re-running the provider, and marks the entry checked. Live queued/running tool runs from the local run registry appear as pulsing history rows and resume through the background-run path when selected; a chat whose last assistant turn still carries a `runId` shows the same running dot. The owner-scoped `/api/ai/runs` list is merged into history only (not as a bar): active runs pulse, finished results with `hasResult` appear as unchecked rows, and selecting one resumes it. History rows carry a 6px attention dot at the trailing edge only when the work was left in mid or not checked: running/queued pulse `--primary`; a completed result that landed while the tab was hidden, or a cross-device result not yet checked on this device, is `--warning` (`unchecked`); failed is `--destructive`; cancelled is `--warning`; expired is muted. Completed runs in a visible tab are checked immediately; failed or cancelled runs stay flagged until opened or retried. Settled checked rows (including ordinary completed chats) show no dot. `settledRunChecked()` computes the default from `document.visibilityState`; `toolHistoryAttention()` and `markToolHistoryChecked()` own the pure state. Live/resumable rows expose no rename/delete menu. Deleting or renaming acts on the matching tool record or chat conversation; the pending-history approval keeps the existing unapplied-draft confirmation. Tool history is device-local only, excluded from backups, and never stored server-side.
- The header shows the conversation title and Study coach subtitle, not the model ID.
- The context ring and compact daily allowance share one header button. It reports context-window usage and today's requests without swapping metrics. The context limit comes from `status.contextWindow`, falling back to the shared labelled 128k estimate (`DEFAULT_CONTEXT_WINDOW`); the panel shows the quiet caption (`Default 128k estimate` or `Configured window (Nk)`) and the ring's title/aria text marks an estimate. `AI_CONTEXT_WINDOW` is the only override and applies to the shared env key, never personal keys. Personal-key usage rows show actual request/token counts with `No daily cap` and no bar/percentage/reset/`Limit reached`; the dashboard `AiCoachCard` uses the same wording.
- Use a portaled Popover when the Ask header has room and a bottom Sheet in narrow canvases, with one shared `src/components/ui/usage-limits.tsx` body.
- Keep parts visible and daily limits separate; do not add nested scrolling to that body.
- User and answer action groups use a 2px icon gap while retaining their compact circular controls and composed-message hit targets. Attachment rows remain the message's owned horizontal scroller.
- Keep the phone field at 16 px and its empty height at 48 px. Ask prose uses the route's 12px floor at every viewport, and the composer reduces from `sm`. Both empty-state and conversation scrollers hide their native vertical scrollbar without reserving a gutter; touch, wheel and keyboard scrolling remain available. Wide tables retain their own named horizontal scrolling region.
- An empty new chat stays quiet. In an opened conversation the composer shows `BorderBeam size="pulse-inner" colorVariant="mono"` after 20 seconds without pointer, touch, keyboard, wheel or scroll activity, and immediately while Ask is streaming or a tool is busy. Paste, drop and draft changes share the same quiet-clock key and reset the rest interval. Disabled or quota-limited states suppress it, and reduced motion uses a static neutral 1.5px ring. The package's monochrome preset is retained.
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

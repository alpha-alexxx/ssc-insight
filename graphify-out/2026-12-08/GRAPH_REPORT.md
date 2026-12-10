# Graph Report - ssc-insight  (2026-12-08)

## Corpus Check
- 866 files · ~757,180 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 4, .example 1, .toml 1)

## Summary
- 7181 nodes · 21647 edges · 226 communities (204 shown, 22 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 244 edges (avg confidence: 0.85)
- Token cost: 116,500 input · 41,800 output

## Graph Freshness
- Built from commit: `c4ce6cbc`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- lib/analytics.ts
- backup.ts
- lib/exams.ts
- lib/todos.ts
- live-qr.tsx
- ai-settings-form.tsx
- RequestError
- createSpring
- service.ts
- folders/route.ts
- coach/route.ts
- api.ts
- coo-art.ts
- plan-import/route.ts
- calendar-view.tsx
- NumberRoll
- tools/plan.ts
- requireUser
- documents.ts
- time-range-parse.ts
- package.json
- storage-view.tsx
- select.tsx
- fluted-footer.tsx
- tools/attempts.ts
- journal-route.tsx
- image-grains.ts
- light-surface.tsx
- ai.test.ts
- share-dialog.tsx
- live-qr-encode.ts
- sparkline.tsx
- trend-chart.tsx
- empty-state.tsx
- PlainIcon
- database
- toast-stack.tsx
- storage/store.ts
- mcp/types.ts
- exam-settings.ts
- env-core.ts
- Proxy
- rate-limit-core.ts
- data-table.tsx
- conversations.ts
- progress.ts
- sign-in-form.tsx
- video-player.tsx
- api-catalog.ts
- mock-form-v2.tsx
- extraction.ts
- Chameleon Hideengine
- study-plan.test.ts
- filter-bar.tsx
- RouteError
- next
- hide-art.ts
- api-catalog.ts
- serverEnv
- exam-settings.ts
- image-arrival.tsx
- search-core.ts
- workspace-sidebar.tsx
- proxy.ts
- collapsible.tsx
- kind-buckets.ts
- Core workflows
- .tmp-hp-command-palette.tsx
- Skeleton
- streaming-answer.tsx
- rate-limit-upstash.ts
- require-user.ts
- ImageViewer
- scope-scenes.tsx
- performance-view.tsx
- components/not-found.tsx
- workspace-chrome.tsx
- threshold-line.tsx
- sidebar-shell-contract.test.ts
- email-client.ts
- security-panel.tsx
- index.tsx
- compare-bars.tsx
- devDependencies
- trash-view.tsx
- ref_node_path
- credentials.ts
- AskMessage.tsx
- thinking-trace.tsx
- empty-state.tsx
- TextMorph
- clarifying-question.tsx
- queries/exams.ts
- explain-search.ts
- list-query.ts
- Filters Url
- react
- storage.tsx
- files.ts
- status/sweep.ts
- chat-history.tsx
- view-model.ts
- client-types.ts
- createUploadQueue
- Icon
- Hall Illustration
- plan-import-dialog.tsx
- auth-surface-contract.test.ts
- section-data.ts
- Rate Limiting
- approval-card.tsx
- app/layout.tsx
- services/status.ts
- mcp/types.ts
- error-log-table.tsx
- Six brand palettes (data-palette)
- Theme System
- liquid-tabs.tsx
- auth.ts
- fixtures.ts
- storage/status.ts
- api
- empty-state-scenes.ts
- Faq Accordion
- ws
- Hairline Dashboard
- result-editor.tsx
- Icon
- sigv4-core.ts
- settings-view.tsx
- compare-view.tsx
- useKeyboardShortcuts
- Button
- Feature Tabs
- redesigned-sections.tsx
- storage.tsx
- donut-chart.tsx
- masonry-grid.tsx
- DataTable
- chat-history.ts
- select.tsx
- filter-horizontal.tsx
- settings-view.tsx
- sign-in-form.tsx
- Slider
- mock-handoff.ts
- year-heatmap.tsx
- attachment-chip.tsx
- ws
- attempt-outcome-card.tsx
- error-capture.ts
- plan.tsx
- Handlers
- dropzone.tsx
- lib/trash.ts
- LruCache
- Spring
- chat-notice.tsx
- verify-ownership.mjs
- Checkmark Circle
- afterglow-light.ts
- time-brush.tsx
- command-palette.tsx
- confirm-core.ts
- chat-scroll.tsx
- useIsMobile
- app/page.tsx
- caching.md
- ref_node_crypto
- hero.tsx
- theme-toggle.tsx
- auth-shell.tsx
- TextMorph
- ListKanbanGrouped
- wallAt
- ai-composer.tsx
- shot.mjs
- AiProvider
- performance-metrics.ts
- use-ai-workspace.tsx
- kbd.tsx
- queries/attempts.ts
- targets-panel.tsx
- ChatHistoryApi
- PostgreSQL on Neon via Prisma
- ref_node_assert
- monotoneSegments
- faces.tsx
- dateWords
- TaskEditorProps
- DayActions
- TextMorph
- google-sign-in-button.tsx
- message-edit.tsx
- check-contrast.ts
- (workspace)/layout.tsx
- coo-fly-art.ts
- status-view.tsx
- diamond-grid.tsx
- plan-extraction.ts
- provider.ts
- noise-field.tsx
- Ink Lantern Plate Artwork
- cn
- proof-tilted-wall.tsx
- verify-backup-transfer.mjs
- verify-neon.mjs
- FiltersState
- DayLedgerProps
- mcp-check.mjs
- ask-view.tsx
- resp-probe.mjs
- notification-01.tsx
- wand-sparkles.tsx
- sparkles.tsx
- star.tsx
- trending-up.tsx
- user-round.tsx
- my-tasks-view.tsx
- .mcp.json
- workspace-chrome.tsx
- CloudFilesState
- workspace-command-palette.tsx

## God Nodes (most connected - your core abstractions)
1. `react` - 273 edges
2. `cn()` - 241 edges
3. `Button()` - 220 edges
4. `PlainIcon()` - 187 edges
5. `database()` - 161 edges
6. `Icon()` - 141 edges
7. `RequestError` - 126 edges
8. `api()` - 108 edges
9. `shortDate()` - 96 edges
10. `readBody()` - 95 edges

## Surprising Connections (you probably didn't know these)
- `Score Progress Metaphor` --conceptually_related_to--> `MockTrend()`  [INFERRED]
  public/landing/ink-trend.png → src/components/landing/mockups/data-parts.tsx
- `Ink Trend Brush Illustration` --conceptually_related_to--> `Landing()`  [AMBIGUOUS]
  public/landing/ink-trend.png → src/components/landing/index.tsx
- `fakeRequire()` --indirect_call--> `matchesConfirmPhrase()`  [INFERRED]
  tests/mcp.test.ts → src/lib/mcp/phrase.ts
- `promptFor()` --calls--> `gateWrite()`  [EXTRACTED]
  tests/mcp.test.ts → src/lib/mcp/gate.ts
- `contextWith()` --calls--> `buildAiContext()`  [EXTRACTED]
  tests/ai-prompt-security.test.ts → src/lib/ai/context.ts

## Import Cycles
- 2-file cycle: `src/components/shared/files/file-preview.tsx -> src/components/shared/files/file-stage.tsx -> src/components/shared/files/file-preview.tsx`

## Hyperedges (group relationships)
- **AI Read-Only Trust Messaging** — docs_ui_screenshots_hairline_final_ask_readonly_pledge, docs_ui_screenshots_hairline_final_ask_ask_route, docs_ui_screenshots_hairline_final_ask_conversation_rail, docs_ui_screenshots_hairline_final_ask_read_ledger, docs_ui_screenshots_hairline_final_ask_provider_setup_card [EXTRACTED 1.00]
- **AI subsystem guardrails** — agents_ai_subsystem, agents_context_privacy, agents_prompt_sanitization, agents_ai_quota, agents_ssrf_protection, agents_ai_credential_encryption [EXTRACTED 1.00]
- **Ask Page Three-Column Composition** — docs_ui_screenshots_hairline_final_ask_ask_route, docs_ui_screenshots_hairline_final_ask_three_column_grid, docs_ui_screenshots_hairline_final_ask_conversation_rail, docs_ui_screenshots_hairline_final_ask_read_ledger [EXTRACTED 1.00]
- **Ink Compass Still-Life Composition** — public_landing_ink_compass, public_landing_ink_compass_compass_motif, public_landing_ink_compass_ledger_scroll_motif, public_landing_ink_compass_wax_seal_motif [EXTRACTED 1.00]
- **Ink Hero Student Artwork** — public_landing_ink_hero_student_illustration, public_landing_ink_hero_student_student_writing, public_landing_ink_hero_student_book_stack, public_landing_ink_hero_student_red_disc, public_landing_ink_hero_student_ink_wash_aesthetic, public_landing_ink_hero_student_aspirant_practice_metaphor [EXTRACTED 1.00]
- **Scholar's Ascent Composition** — public_landing_ink_lantern_scholar_figure, public_landing_ink_lantern_glowing_lantern, public_landing_ink_lantern_stone_staircase, public_landing_ink_lantern_summit_flag [EXTRACTED 1.00]
- **Ink Trend Editorial Composition** — public_landing_ink_trend, public_landing_ink_trend_rising_trend_line, public_landing_ink_trend_plateau_dip_segment, public_landing_ink_trend_red_accent_dot, public_landing_ink_trend_gray_brush_baseline, public_landing_ink_trend_brush_stroke_medium [EXTRACTED 1.00]
- **Soft delete and /trash recovery pipeline** — agents_soft_delete, agents_trash_retention, agents_trash_uuid_cast, agents_trash_cron, claude_attempt_where_boundary, claude_prune_targets_for_exam, product_trash_page, readme_trash_retention_note [EXTRACTED 1.00]
- **Hairline Dashboard Loading Composition** — docs_ui_screenshots_hairline_final_dashboard_dashboard_loading_state, docs_ui_screenshots_hairline_final_dashboard_metric_strip_skeleton, docs_ui_screenshots_hairline_final_dashboard_plan_overview_section_head, docs_ui_screenshots_hairline_final_dashboard_personal_tasks_card [INFERRED 0.85]
- **Hairline Workspace Chrome Grammar** — docs_ui_screenshots_hairline_final_dashboard_workspace_shell_chrome, docs_ui_screenshots_hairline_final_dashboard_sidebar_navigation_groups, docs_ui_screenshots_hairline_final_dashboard_log_a_mock_cta [INFERRED 0.85]
- **Ink Hall Editorial Composition** — public_landing_ink_hall_illustration, public_landing_ink_hall_empty_exam_hall, public_landing_ink_hall_lone_candidate, public_landing_ink_hall_red_seal_stamp, public_landing_ink_hall_negative_space_composition, public_landing_ink_hall_ink_wash_aesthetic, public_landing_ink_hall_solo_aspirant_metaphor [INFERRED 0.85]
- **Monochrome Wash with Single Warm Accent** — public_landing_ink_lantern_glowing_lantern, public_landing_ink_lantern_ink_wash_style, public_landing_ink_lantern_scholar_figure [INFERRED 0.85]

## Communities (226 total, 22 thin omitted)

### Community 0 - "lib/analytics.ts"
Cohesion: 0.05
Nodes (52): analyze(), average(), buildWhereYouStand(), comparePoints(), deepDiveFor(), DeepDiveSubject, derivedSectionPoint(), explicitSectionPoint() (+44 more)

### Community 1 - "backup.ts"
Cohesion: 0.03
Nodes (76): assertSummary(), attemptFingerprint(), attemptLabel(), backfillLegacyQualifying(), BACKUP_FORMAT, BACKUP_FORMAT_VERSION, BACKUP_MAX_ATTEMPTS, BACKUP_MAX_BYTES (+68 more)

### Community 2 - "lib/exams.ts"
Cohesion: 0.04
Nodes (86): customExamInputSchema, customSubjectSchema, customTierSchema, DELETE, GET, runtime, GET, PATCH (+78 more)

### Community 3 - "lib/todos.ts"
Cohesion: 0.05
Nodes (71): createBody, DELETE, GET, maxDuration, POST, query, requireStorage(), runtime (+63 more)

### Community 4 - "live-qr.tsx"
Cohesion: 0.11
Nodes (39): aimScalar(), aimTrack(), applyBits(), arrive(), Box, clamp01(), createEngine(), draw() (+31 more)

### Community 5 - "ai-settings-form.tsx"
Cohesion: 0.06
Nodes (69): maxDuration, POST, runtime, maxDuration, POST, PROBE_MESSAGES, runtime, AI_THINKING_LEVELS (+61 more)

### Community 6 - "RequestError"
Cohesion: 0.04
Nodes (73): GET, maxDuration, POST, runtime, bearerToken(), GET, maxDuration, runtime (+65 more)

### Community 7 - "createSpring"
Cohesion: 0.17
Nodes (4): createSpring(), Running, springTick(), wakeSprings()

### Community 8 - "service.ts"
Cohesion: 0.05
Nodes (63): DELETE, GET, PUT, runtime, istDateKey(), assertJournalDate(), capsuleIsDue(), CapsuleSummary (+55 more)

### Community 9 - "folders/route.ts"
Cohesion: 0.13
Nodes (36): DELETE, idSchema, PATCH, patchSchema, requireStorage(), runtime, createSchema, GET (+28 more)

### Community 10 - "coach/route.ts"
Cohesion: 0.05
Nodes (63): COACH_FORMAT, FINDING_FORMAT, focusSchema, maxDuration, runtime, MAX_TODO_PROMPT_CHARS, AiContext, average() (+55 more)

### Community 11 - "api.ts"
Cohesion: 0.05
Nodes (53): zod, GET, runtime, DELETE, runtime, createBody, GET, POST (+45 more)

### Community 13 - "plan-import/route.ts"
Cohesion: 0.09
Nodes (67): bodySchema, maxDuration, POST(), runtime, POST(), bodySchema, maxDuration, POST() (+59 more)

### Community 14 - "calendar-view.tsx"
Cohesion: 0.04
Nodes (119): CalendarMetrics(), CalendarSurface(), CalendarToolbar(), categoryLabel(), LayerToggles(), CalendarLegend(), CellRow(), entryTickClass() (+111 more)

### Community 15 - "NumberRoll"
Cohesion: 0.10
Nodes (32): Column, columns(), Digit, NOTHING_NEW, NumberRoll(), NumberRollProps, Place(), STRIP (+24 more)

### Community 16 - "tools/plan.ts"
Cohesion: 0.07
Nodes (33): filterShape, getOverview, getPerformance, overviewSchema, performanceSchema, scopeSchema, getCalendar, getFileLink (+25 more)

### Community 17 - "requireUser"
Cohesion: 0.10
Nodes (59): @tanstack/react-query, GET, GET, GET, runtime, AddPage(), dynamic, CalendarPage() (+51 more)

### Community 18 - "documents.ts"
Cohesion: 0.15
Nodes (23): assertFileSize(), cellText(), decodeBase64(), decodeEntities(), decodeTextDocument(), DOCUMENT_LIMITS, documentKind(), ENTITIES (+15 more)

### Community 19 - "time-range-parse.ts"
Cohesion: 0.10
Nodes (24): addDays(), DAY, DAY_WORDS, DAYS, durationWords(), formatters, formatTimeRange(), time() (+16 more)

### Community 20 - "package.json"
Cohesion: 0.04
Nodes (61): dependencies, @animateicons/react@^0.13.1, @base-ui/react@^1.9.0, class-variance-authority@^0.7.1, clsx@^2.1.1, @hookform/resolvers@^5.9.2, lucide-react@^1.78.0, mammoth@^1.13.0 (+53 more)

### Community 21 - "storage-view.tsx"
Cohesion: 0.08
Nodes (29): StorageRecent(), StorageRecentProps, StorageStatusPill(), delay(), REASON_TEXT, StorageView(), UploadDock(), UploadDockProps (+21 more)

### Community 22 - "select.tsx"
Cohesion: 0.12
Nodes (21): Divider(), Edit, Fold(), HighlightClass(), isAsyncIterable(), Mode, offsetIn(), Registry (+13 more)

### Community 23 - "fluted-footer.tsx"
Cohesion: 0.10
Nodes (20): DefaultMark(), drawWordMask(), FlutedColumn, FlutedFooter(), FlutedFooterProps, FlutedLink, NO_COLUMNS, NO_LINKS (+12 more)

### Community 24 - "tools/attempts.ts"
Cohesion: 0.07
Nodes (23): typescript@^5.9.0, typescript, attemptListSchema, ConfirmationArgs, confirmationFields, writeInput(), getAttemptTool, getSchema (+15 more)

### Community 25 - "journal-route.tsx"
Cohesion: 0.08
Nodes (28): JournalEditor(), CapsuleReader(), JournalRoute(), MoodPicker(), ActivityHeatmap(), dayLabel(), month(), move() (+20 more)

### Community 26 - "image-grains.ts"
Cohesion: 0.08
Nodes (44): AwayOptions, clamp(), clamp01(), drawFitted(), drawGrains(), drawRemaining(), DURATION, elementPalette() (+36 more)

### Community 27 - "light-surface.tsx"
Cohesion: 0.05
Nodes (54): blend(), hex(), LACQUER, lacquer(), m(), LacquerTone, mixTone(), Rgb (+46 more)

### Community 28 - "ai.test.ts"
Cohesion: 0.09
Nodes (27): RFC-9110, parseExtraction(), retryAfterSeconds(), AiQuotaLimits, AiQuotaUsage, chargedOnFailure(), CONTEXT_TOKEN_ESTIMATE, planReservation() (+19 more)

### Community 29 - "share-dialog.tsx"
Cohesion: 0.07
Nodes (43): Dot(), dynamic, KIND_ICON, KIND_LABEL, SharedFilePage(), Shell(), shortDate(), StatusCard() (+35 more)

### Community 30 - "live-qr-encode.ts"
Cohesion: 0.11
Nodes (21): alignmentCentres(), blankSymbol(), BLOCKS, capacity(), capacityCache, checkBytes(), EC_PER_BLOCK, encodeQr() (+13 more)

### Community 31 - "sparkline.tsx"
Cohesion: 0.31
Nodes (6): parsePoint(), Sparkline(), SparklinePoint, SparklineProps, subscribeReduced(), useReducedMotion()

### Community 32 - "trend-chart.tsx"
Cohesion: 0.13
Nodes (21): ease(), formatDuration(), lerp(), lerpAll(), nextBucket(), niceTop(), sameBuckets(), Snapshot (+13 more)

### Community 33 - "empty-state.tsx"
Cohesion: 0.11
Nodes (26): box(), C, chart(), done(), at(), edge(), facingCircle(), inbox() (+18 more)

### Community 34 - "PlainIcon"
Cohesion: 0.09
Nodes (34): enter(), HeroArt(), onPointerMove(), layer(), DashboardScreen(), CHART, CHIP_TONES, ChipTone (+26 more)

### Community 35 - "database"
Cohesion: 0.06
Nodes (56): DELETE, POST, PUT, runtime, DELETE, idSchema, PATCH, runtime (+48 more)

### Community 36 - "toast-stack.tsx"
Cohesion: 0.09
Nodes (28): emit(), getNone(), getToasts(), Glyph(), GlyphSlot(), listeners, NO_TOASTS, POP (+20 more)

### Community 37 - "storage/store.ts"
Cohesion: 0.03
Nodes (148): bodySchema, POST, runtime, POST, DELETE, idSchema, PATCH, patchSchema (+140 more)

### Community 38 - "mcp/types.ts"
Cohesion: 0.27
Nodes (11): CONFIRM_INSTRUCTION, gateWrite(), stripConfirmation(), fail(), toToolError(), defaultSummary(), runTool(), AnyToolDefinition (+3 more)

### Community 39 - "exam-settings.ts"
Cohesion: 0.13
Nodes (22): GET, runtime, dashboardScopeSchema, ALL_TIERS_ID, activePrimaryShape, activeResolved(), activeShape(), DEFAULT_PREFERENCES (+14 more)

### Community 40 - "env-core.ts"
Cohesion: 0.05
Nodes (55): cspDev, cspProduction, nextConfig, productionHeaders, storageImage, storageOrigin, report, warnOnly (+47 more)

### Community 41 - "Proxy"
Cohesion: 0.08
Nodes (45): AlertIcon(), Box(), Check(), Chevron(), Combobox(), clear(), commit(), create() (+37 more)

### Community 42 - "rate-limit-core.ts"
Cohesion: 0.09
Nodes (38): aiRateLimiterFree, aiRateLimiterPersonal, apiRateLimiter, Bucket, BudgetState, budgetState(), checkBudget(), initialBudget() (+30 more)

### Community 43 - "data-table.tsx"
Cohesion: 0.08
Nodes (21): Box(), cellText(), cellValue(), compare(), Cursor, DataTableAction, DataTableProps, DataTableValue (+13 more)

### Community 44 - "conversations.ts"
Cohesion: 0.18
Nodes (17): CONVERSATIONS_STORAGE_KEY, isRole(), loadConversations(), MAX_CONVERSATION_MESSAGES, MAX_CONVERSATIONS, newConversationId(), parseAnswerVersion(), parseConversation() (+9 more)

### Community 45 - "progress.ts"
Cohesion: 0.12
Nodes (19): GET, GET, POST, runtime, schema, getStudyPlan(), createPersonalTask(), listPersonalTasks() (+11 more)

### Community 46 - "sign-in-form.tsx"
Cohesion: 0.04
Nodes (40): aiDialogSource, boardKanbanSource, calendarDayLedgerSource, calendarDayPanelSource, calendarEntriesSource, calendarEventSource, calendarHeatmapSource, calendarLayersSource (+32 more)

### Community 47 - "video-player.tsx"
Cohesion: 0.10
Nodes (29): useInteractionActivity(), audio(), burst(), noiseBuffer(), playSound(), tone(), UiSound, BAYER8 (+21 more)

### Community 48 - "api-catalog.ts"
Cohesion: 0.11
Nodes (25): COLUMNS, DEFAULT_SORT, Detail(), StatusTable, buildStatusRows(), PROBE_MEANING, ROUTE_HINTS, STATE_LABEL (+17 more)

### Community 49 - "mock-form-v2.tsx"
Cohesion: 0.07
Nodes (63): DurationInput(), change(), formatParts(), blankSubject(), defaultTierId(), fullMockSectionHeading(), Labeled(), meritSubjectIds() (+55 more)

### Community 50 - "extraction.ts"
Cohesion: 0.08
Nodes (37): ExtractionReview(), update(), updateSubject(), FieldIssues(), MOCK_TYPE_OPTIONS, NullableDuration(), optionalNumber(), reasoningSteps() (+29 more)

### Community 51 - "Chameleon Hideengine"
Cohesion: 0.06
Nodes (41): AfterglowOrigin, AfterglowProps, clamp(), createEngine(), dropCanvas(), ensureRenderer(), finish(), frame() (+33 more)

### Community 52 - "study-plan.test.ts"
Cohesion: 0.08
Nodes (24): SignUpPlateArt(), LANDING_PLAN, plan, buildLandingPlan(), category(), isMock(), LandingPlanDay, LandingPlanTask (+16 more)

### Community 53 - "filter-bar.tsx"
Cohesion: 0.08
Nodes (38): BeforeChange, Box, CheckBox(), DATE_PRESETS, dayLabel(), FilterBar(), addFilter(), choose() (+30 more)

### Community 54 - "RouteError"
Cohesion: 0.09
Nodes (22): ForgotPasswordError(), SignInError(), SignUpError(), AddError(), AskError(), CalendarError(), CompareError(), DashboardError() (+14 more)

### Community 55 - "next"
Cohesion: 0.08
Nodes (28): next, AddMockView(), AddRoute(), AddRouteInner(), CalendarRoute(), DashboardRoute(), NO_FILTERS, metadata (+20 more)

### Community 56 - "hide-art.ts"
Cohesion: 0.50
Nodes (3): HIDE_BODY, HIDE_BRANCH, HIDE_GEO

### Community 57 - "api-catalog.ts"
Cohesion: 0.13
Nodes (18): API_METHODS, API_ROUTE_BY_KEY, API_ROUTE_SPECS, API_SURFACE_ORDER, ApiProbe, ApiRouteSpec, RANKED_API_ROUTES, RankedApiRoute (+10 more)

### Community 58 - "serverEnv"
Cohesion: 0.18
Nodes (17): Context, devHandle(), handle(), privateNoStore, runtime, withServiceOrigin(), bearerToken(), GET (+9 more)

### Community 59 - "exam-settings.ts"
Cohesion: 0.11
Nodes (10): graphify knowledge graph (graphify-out/), Proposed --chart-1..5 aliases (decision 3), Component decision table, Density and motion tokens (:root), Type scale (--type-*), Agent tooling (neon-postgres plugin, MCP), Browser UI checks (headless Chrome CDP), Run locally (neon link/deploy, npm run dev) (+2 more)

### Community 60 - "image-arrival.tsx"
Cohesion: 0.11
Nodes (11): ArrivalPhase, GenerationStatus, ProgressTag(), RevealLabels, RevealProps, RGB, subscribeReduced(), useArrival() (+3 more)

### Community 61 - "search-core.ts"
Cohesion: 0.10
Nodes (37): collectCursors(), GET, runtime, attemptWhere(), escapeLike(), ATTEMPT_PHASES, attemptItem(), attemptPhaseWhere() (+29 more)

### Community 62 - "workspace-sidebar.tsx"
Cohesion: 0.19
Nodes (13): useIconDrive(), LiquidNav(), Tooltip(), ScrollArea(), ScrollBar(), ActiveExamLine(), CoachRow(), FOOTER_UTILITIES (+5 more)

### Community 63 - "proxy.ts"
Cohesion: 0.12
Nodes (27): GET(), AccessLogEvent, bypassesMaintenance(), canonicalCasePath(), classifyPath(), EnvLike, isAuthPage(), isCronPath() (+19 more)

### Community 64 - "collapsible.tsx"
Cohesion: 0.09
Nodes (15): AI env config (config-core.ts), Four AI wire protocols, AiUsage quota ledger (reserve/settle), Ask AI two surfaces (sheet + /ask), Device-local conversation history, NDJSON chat stream with 15s ping, User-configured AI provider (presets, formats, write-only key), /ask page with three mode chips (+7 more)

### Community 65 - "kind-buckets.ts"
Cohesion: 0.15
Nodes (26): StorageCategories(), tileTokenFor(), hueVar(), StorageMeterCard(), ActionStatus, KindTint, kindTint(), CloudKindSummary (+18 more)

### Community 66 - "Core workflows"
Cohesion: 0.08
Nodes (18): Backup format v5, buildCalendarIndex, /calendar unified 3-layer ledger, Personal tasks (/my-tasks), Soft delete and /trash recovery, 50-day study plan (static JSON), /api/cron/trash-cleanup, clampImportedDeletedAt (+10 more)

### Community 67 - ".tmp-hp-command-palette.tsx"
Cohesion: 0.10
Nodes (18): percentiles (goal percentile per exam), Settings eight sections, settings-guard.tsx dirty-state guard, 20261102000000_targets_and_preferences, tierTargets (per-tier override map), attemptWhere() soft-delete read boundary, CI pipeline (.github/workflows/ci.yml), ESLint mockAttempt boundary rule (+10 more)

### Community 68 - "Skeleton"
Cohesion: 0.09
Nodes (31): AuthPageLoading(), AuthPageLoading(), AuthPageLoading(), AddLoading(), AskLoading(), CalendarLoading(), CompareLoading(), DashboardLoading() (+23 more)

### Community 69 - "streaming-answer.tsx"
Cohesion: 0.12
Nodes (20): AnswerActions(), AnswerActionsProps, AnswerCitation, AnswerFeedback, AnswerSegment, AnswerStatus, Caret(), CitationChip() (+12 more)

### Community 70 - "rate-limit-upstash.ts"
Cohesion: 0.23
Nodes (16): BREAKER_OPEN_MS, BREAKER_THRESHOLD, BreakerState, initialBreaker(), isBreakerOpen(), onFailure(), onSuccess(), tickBreaker() (+8 more)

### Community 71 - "require-user.ts"
Cohesion: 0.15
Nodes (18): AppearancePanel(), PaletteChip(), ThemeToggleNextBridge(), initialTheme(), persist(), ThemePrefs, ThemePrefsContext, ThemeStyleProvider() (+10 more)

### Community 72 - "ImageViewer"
Cohesion: 0.15
Nodes (16): Box, fit(), ImageViewer(), bounds(), onDialogKey(), onPointerMove(), onPointerUp(), zoomAt() (+8 more)

### Community 73 - "scope-scenes.tsx"
Cohesion: 0.16
Nodes (23): DayWorkspaceScreen(), LandingPlanData, DevicePreview(), LandingDevicePreviewProps, LaptopPreview(), PhonePreview(), TabletPreview(), AllScene() (+15 more)

### Community 74 - "performance-view.tsx"
Cohesion: 0.07
Nodes (57): motion, AttemptBreakdownPanel(), DistributionPanel(), PAD, FindingsPanel(), points(), RowInsight, sentence() (+49 more)

### Community 75 - "components/not-found.tsx"
Cohesion: 0.17
Nodes (12): NotFoundClient(), metadata, NotFound(), Fetch(), FetchHandle, CARD, mix(), NotFound() (+4 more)

### Community 76 - "workspace-chrome.tsx"
Cohesion: 0.14
Nodes (24): App shell (sidebar-07 composition), AppFrame(), AppHeader(), ThemeToggleBridge(), Breadcrumb(), Chevron(), Crumb, ScopeGate() (+16 more)

### Community 77 - "threshold-line.tsx"
Cohesion: 0.20
Nodes (18): niceMax(), niceStep(), snap(), subscribeNothing(), subscribeReduced(), ThresholdLine(), onKeyDown(), onPointerDown() (+10 more)

### Community 78 - "sidebar-shell-contract.test.ts"
Cohesion: 0.14
Nodes (11): adapter, breadcrumb, chrome, layout, nav, navItem, palette, sheet (+3 more)

### Community 79 - "email-client.ts"
Cohesion: 0.17
Nodes (24): readSecurityUser(), SecurityUser, useAuthSecurity(), AuthFailureReason, authGet(), authPost(), AuthSessionRow, changePassword() (+16 more)

### Community 80 - "security-panel.tsx"
Cohesion: 0.10
Nodes (19): BackupCodesGrid(), ChangePasswordDialog(), describeDevice(), DisableTwoFactorDialog(), ENROLL_STEPS, EnrollDialog(), EnrollStep, ErrorBanner() (+11 more)

### Community 81 - "index.tsx"
Cohesion: 0.07
Nodes (35): FaqAccordion(), FaqAccordionProps, FaqItem, PlusMinus(), subscribeReduced(), useReducedMotion(), CtaBanner(), CtaBannerProps (+27 more)

### Community 82 - "compare-bars.tsx"
Cohesion: 0.12
Nodes (12): clamp01(), CompareBars(), CompareBarsDatum, CompareBarsProps, createPacer(), ease(), niceMax(), Pacer (+4 more)

### Community 83 - "devDependencies"
Cohesion: 0.07
Nodes (27): devDependencies, eslint@^9.0.0, eslint-config-next@^16.0.0, prisma@7.10.1, shadcn@^4.23.1, tailwindcss@^4.0.0, @tailwindcss/postcss@^4.0.0, @tanstack/react-query-devtools@^5.105.0 (+19 more)

### Community 84 - "trash-view.tsx"
Cohesion: 0.15
Nodes (21): dynamic, TrashPage(), TrashDetailSheet(), KindFilter, kindIconName(), messageOf(), toItemRef(), TrashPanel() (+13 more)

### Community 85 - "ref_node_path"
Cohesion: 0.15
Nodes (8): ALLOW, files, PALETTE_CLASS, ROOT, violations, walk(), SCRIPT, file()

### Community 86 - "credentials.ts"
Cohesion: 0.11
Nodes (31): RFC-1918, DELETE, GET, PUT, runtime, isAiThinking(), AiCredentialInput, AiCredentialSummary (+23 more)

### Community 87 - "AskMessage.tsx"
Cohesion: 0.07
Nodes (39): AskMarkdown, components, markdownColumnClass, plugins, AIChat, AskMessage(), AskMessageProps, AssistantTurn() (+31 more)

### Community 88 - "thinking-trace.tsx"
Cohesion: 0.15
Nodes (18): Elapsed(), formatDuration(), Reveal(), RUNNING_LABEL, SOURCE_TONES, Spinner(), StepCheck(), subscribeReduced() (+10 more)

### Community 89 - "empty-state.tsx"
Cohesion: 0.16
Nodes (18): drawIn(), drawOut(), EmptyStateAction, EmptyStateProps, EmptyStateSecondaryAction, FILL, isAction(), Layer (+10 more)

### Community 90 - "TextMorph"
Cohesion: 0.13
Nodes (21): CodeBlock(), CodeBlockProps, COPY_LABELS, subscribeReduced(), tokenize(), TONE, useReducedMotion(), ActionStatus (+13 more)

### Community 91 - "clarifying-question.tsx"
Cohesion: 0.19
Nodes (15): ClarifyingQuestion(), choose(), fold(), onListKey(), skip(), submit(), submitOther(), ClarifyingQuestionProps (+7 more)

### Community 92 - "queries/exams.ts"
Cohesion: 0.10
Nodes (19): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+11 more)

### Community 93 - "explain-search.ts"
Cohesion: 0.22
Nodes (6): @prisma/adapter-pg@^7.10.1, @prisma/adapter-pg, env, match, prisma, queries

### Community 94 - "list-query.ts"
Cohesion: 0.07
Nodes (46): CHIP_ID, FIELDS, filtersFrom(), KIND_TOKENS, queryFrom(), SORT_OPTIONS, SOURCE_LABELS, StorageFilterBand() (+38 more)

### Community 95 - "Filters Url"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 96 - "react"
Cohesion: 0.03
Nodes (137): react, react-dom, BulkBar(), NumberField, TrashFilterToolbar(), AlertProps, AlertTone, ICON_TONE (+129 more)

### Community 97 - "storage.tsx"
Cohesion: 0.15
Nodes (13): PACK_ART, PACK_FRAMES, CARD, CHART, LIT, mix(), Mode, Scene() (+5 more)

### Community 98 - "files.ts"
Cohesion: 0.08
Nodes (32): CloudFileManagerProps, FolderCrumb, UploadOptions, useCloudFiles(), createCloudFolder(), deleteCloudFiles(), deleteCloudFolder(), Envelope (+24 more)

### Community 99 - "status/sweep.ts"
Cohesion: 0.13
Nodes (23): dynamic, GET, maxDuration, runtime, countersFor(), recordSweep(), skipStatuses(), classify() (+15 more)

### Community 100 - "chat-history.tsx"
Cohesion: 0.15
Nodes (14): Arrive(), bucket(), ChatHistory(), ChatHistoryProps, chatMatchesQuery(), ChatSummary, layer(), Mark() (+6 more)

### Community 101 - "view-model.ts"
Cohesion: 0.06
Nodes (63): DaySections(), AttemptEntryRow(), entryPlanRow(), PersonalEntryRow(), PlanEntryRow(), PlanItemRow(), RevisionEntryRow(), SectionHead() (+55 more)

### Community 102 - "client-types.ts"
Cohesion: 0.11
Nodes (18): AiConfigSource, AiModelsResponse, AiResponseUsage, AiSettingsResponse, AiSourceState, AiStatus, AiTestResponse, AiUsageSummary (+10 more)

### Community 103 - "createUploadQueue"
Cohesion: 0.18
Nodes (8): cancelled(), createUploadQueue(), cancel(), patch(), publish(), run(), UploadTransfer, options

### Community 104 - "Icon"
Cohesion: 0.11
Nodes (28): CloudFileManager(), itemKeys(), menuItemsFor(), onSectionKeyDown(), selectAll(), toggle(), CloudSortId, KIND_GROUPS (+20 more)

### Community 105 - "Hall Illustration"
Cohesion: 0.12
Nodes (15): jobs, validate, name, on, pull_request, push, permissions, contents (+7 more)

### Community 106 - "plan-import-dialog.tsx"
Cohesion: 0.07
Nodes (51): MaintenancePage(), metadata, PlanCreateDialog(), PlanDetail(), PlansView(), todayIso(), Alert(), DraftRow (+43 more)

### Community 107 - "auth-surface-contract.test.ts"
Cohesion: 0.15
Nodes (12): authCard, brandPanel, forgot, light, pages, rail, shell, signIn (+4 more)

### Community 108 - "section-data.ts"
Cohesion: 0.08
Nodes (29): ComparisonVersusProps, VersusMetric, VersusSide, FeaturesLiveTabsItem, FeaturesLiveTabsProps, FeaturesOrbitProps, OrbitCaption, OrbitItem (+21 more)

### Community 109 - "Rate Limiting"
Cohesion: 0.14
Nodes (13): args, evaluate(), height, pending, problems, report, send(), settle (+5 more)

### Community 110 - "approval-card.tsx"
Cohesion: 0.21
Nodes (9): ApprovalCard(), ApprovalCardProps, ApprovalDetail, ApprovalStatus, DrawnCheck(), LABELS, subscribeReduced(), swap() (+1 more)

### Community 111 - "app/layout.tsx"
Cohesion: 0.14
Nodes (13): @fontsource/poppins@^5.3.0, @fontsource-variable/roboto@^5.3.0, next-themes@^0.4.6, @vercel/analytics@^2.0.1, @vercel/speed-insights@^2.0.0, @fontsource/poppins, @fontsource-variable/roboto, next-themes (+5 more)

### Community 112 - "services/status.ts"
Cohesion: 0.11
Nodes (29): GET, runtime, loadApiErrorRows(), loadStatusHistory(), toDayRow(), API_SURFACES, ApiMethod, ApiSurface (+21 more)

### Community 113 - "mcp/types.ts"
Cohesion: 0.13
Nodes (23): applyRateHeaders(), maxDuration, POST, rateClassFor(), readBoundedJson(), RPC, rpcError(), runtime (+15 more)

### Community 114 - "error-log-table.tsx"
Cohesion: 0.06
Nodes (69): clientBatchSchema, GET, POST, runtime, GET, runtime, ErrorFiltersProps, buildErrorLogUrl() (+61 more)

### Community 115 - "Six brand palettes (data-palette)"
Cohesion: 0.50
Nodes (3): graphite palette (only sheen tokens), orange palette (terracotta default), Shared status tokens (--positive/--warning/--danger)

### Community 116 - "Theme System"
Cohesion: 0.22
Nodes (8): Empty Examination Hall, Ink Hall Illustration, Lone Candidate Figure, Red Seal Stamp, Stack of Study Books, Ink Hero Student Illustration, Terracotta Sun Disc, Student Writing at Desk

### Community 117 - "liquid-tabs.tsx"
Cohesion: 0.11
Nodes (27): clamp(), LiquidNavProps, liquidVerticalPath(), side(), Mark, n1(), clamp(), colorOf() (+19 more)

### Community 118 - "auth.ts"
Cohesion: 0.12
Nodes (24): McpAuthError, requireWriteScope(), resolveMcpToken(), confirmKeyFromTokenHash(), bearerToken(), hashMcpToken(), isMcpTokenShaped(), MAX_ACTIVE_MCP_TOKENS (+16 more)

### Community 119 - "fixtures.ts"
Cohesion: 0.17
Nodes (13): AttemptInput, buildAttempt(), FULL_ROWS, LANDING_ATTEMPTS, LANDING_FULL_MOCKS, LANDING_LATEST, LANDING_SCOPES, OTHER_ROWS (+5 more)

### Community 120 - "storage/status.ts"
Cohesion: 0.13
Nodes (15): PRESENTATION, ShareState, StorageStatusState, useCloudShare(), invalidate(), useStorageStatus(), createShare(), revokeShare() (+7 more)

### Community 121 - "api"
Cohesion: 0.06
Nodes (51): remove(), seal(), remove(), dynamic, MyTasksPage(), MyTasksRoute(), PlansRoute(), remove() (+43 more)

### Community 122 - "empty-state-scenes.ts"
Cohesion: 0.18
Nodes (7): defineRoute, origin-core.ts (isSameOrigin), rate-limit-breaker.ts Upstash circuit breaker, rate-limit-budget.ts daily Redis command cap, api() client helper (api-client.ts), ApiError (status/code/retryAfterSeconds), API reference (endpoints and envelopes)

### Community 123 - "Faq Accordion"
Cohesion: 0.12
Nodes (13): auth-shell.tsx plate-art card layout, better-auth v1.7.6 HTTP contract, Dedicated auth pages (/sign-in, /sign-up, /forgot-password), Email auth and 2FA wire contract (email-client.ts), otp-input.tsx boxed 6-digit input, prefetchInto(), private-workspace.tsx session guard, requireUser() (+5 more)

### Community 125 - "ws"
Cohesion: 0.23
Nodes (9): Hairline Final Ask Screenshot, Ask AI Workspace Page (/ask), Conversation Rail, Hairline Design Pass, Log a Mock Sidebar CTA, No Chats Yet Empty State, Set Up Your AI Provider Card, Read Ledger Panel (+1 more)

### Community 126 - "Hairline Dashboard"
Cohesion: 0.14
Nodes (14): scripts, build, check, check:env, db:generate, db:migrate, dev, lint (+6 more)

### Community 127 - "result-editor.tsx"
Cohesion: 0.33
Nodes (8): fill(), fillFromAttempt(), isLoggableType(), matchAttemptForTask(), namesMatch(), normalizeName(), overlapScore(), TASK

### Community 128 - "Icon"
Cohesion: 0.14
Nodes (17): blockBackgroundScroll(), MODAL_ROOT, SCRIM, useModal(), FilePreview(), UnpreviewableFile(), KindGlyph(), SOURCE_LABEL (+9 more)

### Community 129 - "sigv4-core.ts"
Cohesion: 0.13
Nodes (34): bad(), call(), checkKeyPair(), explain(), loadEnv(), main(), ok(), Signed (+26 more)

### Community 130 - "settings-view.tsx"
Cohesion: 0.07
Nodes (33): AboutPanel(), DEFAULT_SETTINGS_SECTION, isSettingsSection(), SECTION_GROUPS, SETTINGS_SECTION_IDS, SETTINGS_SECTIONS, SettingsSection, SecurityPanel() (+25 more)

### Community 131 - "compare-view.tsx"
Cohesion: 0.06
Nodes (66): AverageThreshold(), BAR_KEYS, buildBarData(), buildComparison(), buildSectionRows(), CardShell(), ChangeCell(), comparable() (+58 more)

### Community 132 - "useKeyboardShortcuts"
Cohesion: 0.18
Nodes (9): args, evaluate(), height, pending, report, send(), target, width (+1 more)

### Community 133 - "Button"
Cohesion: 0.05
Nodes (63): AttemptsBand(), ResultEditor(), numberField(), parse(), TodoFilter, DayNotes(), DaySkeleton(), PlanDayView() (+55 more)

### Community 134 - "Feature Tabs"
Cohesion: 0.22
Nodes (3): appearance-panel.tsx palette and style pickers, next-themes owns light/dark (.dark), Radius scale (mira vs sera zeros)

### Community 135 - "redesigned-sections.tsx"
Cohesion: 0.11
Nodes (28): BentoLiveWidgets(), BentoLiveWidgetsProps, BentoTile, ComparisonVersus(), FeaturesLiveTabs(), FeaturesOrbit(), DeviceGalleryDevice, DeviceGalleryKind (+20 more)

### Community 136 - "storage.tsx"
Cohesion: 0.14
Nodes (12): playStrip(), preloadStrips(), StripPlay, FETCH_ART, FETCH_FRAMES, clamp(), Clip, easeIn() (+4 more)

### Community 137 - "donut-chart.tsx"
Cohesion: 0.18
Nodes (10): colorOf(), DonutChart(), DonutChartProps, DonutSlice, NONE, PALETTE, subscribeNothing(), subscribeReduced() (+2 more)

### Community 138 - "masonry-grid.tsx"
Cohesion: 0.38
Nodes (9): MasonryGrid(), MasonryGridProps, pxPerRem(), computeMasonryLayout(), masonryColumnCount(), masonryColumnWidth(), MasonryLayout, MasonryPlacement (+1 more)

### Community 139 - "DataTable"
Cohesion: 0.26
Nodes (19): DataTable(), commitUndo(), count(), editable(), finishEdit(), flash(), focusAt(), goPage() (+11 more)

### Community 140 - "chat-history.ts"
Cohesion: 0.26
Nodes (9): beginChatRequest(), chatBaseForSend(), ChatRequestIdentity, invalidateChatRequest(), isCurrentChatRequest(), MAX_CHAT_ANSWER_VERSIONS, preserveAnswerVersion(), ChatAnswerVersion (+1 more)

### Community 141 - "select.tsx"
Cohesion: 0.20
Nodes (6): performance-metrics.ts (single derivation), /performance evidence stack, dashboard-overview.tsx metric strip, dashboard-view.tsx composition, Make every attempt count outcome cards, Tracker behavior (tier marking, scopes, accuracy)

### Community 142 - "filter-horizontal.tsx"
Cohesion: 0.14
Nodes (11): SSC exam catalog (7 built-ins + custom), exam-pattern.ts (client-safe), exams.ts (server-side catalog), Non-objective stages (ExamStage metadata), slotFidelity: approximate, SSC Insight, structureSignature(), tierDefaults (structure-keyed marks defaults) (+3 more)

### Community 143 - "settings-view.tsx"
Cohesion: 0.33
Nodes (9): Hairline Final Dashboard Screenshot, Dashboard Loading State (Mid-Load Frame), Log a Mock Primary CTA, Metric Strip Loading Skeleton, Next.js Dev Overlay Artifacts, Personal Tasks Card, Plan Overview Editorial Section Head, Sidebar Study Planner & Results Nav Groups (+1 more)

### Community 144 - "sign-in-form.tsx"
Cohesion: 0.06
Nodes (60): @hookform/resolvers, react-hook-form, Afterglow(), AfterglowHandle, useAfterglowColors(), AuthFieldError(), ForgotForm(), celebrate() (+52 more)

### Community 145 - "Slider"
Cohesion: 0.33
Nodes (8): Slider(), commit(), fromPointer(), onKeyDown(), onPointerDown(), onPointerMove(), snap(), toArray()

### Community 146 - "mock-handoff.ts"
Cohesion: 0.23
Nodes (9): clearMockHandoff(), MOCK_HANDOFF_KEY, MOCK_HANDOFF_TTL_MS, MockHandoff, readMockHandoff(), safeStorage(), StoredMockHandoff, writeMockHandoff() (+1 more)

### Community 147 - "year-heatmap.tsx"
Cohesion: 0.17
Nodes (14): group(), iso(), MONTHS, pad2(), parseDate(), RAMP, useWidth(), WEEKDAYS (+6 more)

### Community 148 - "attachment-chip.tsx"
Cohesion: 0.31
Nodes (10): AttachmentChip(), AttachmentChipProps, AttachmentStatus, extension(), formatBytes(), Reveal(), subscribeReduced(), swap() (+2 more)

### Community 149 - "ws"
Cohesion: 0.14
Nodes (9): ws@^8.22.0, ws, pending, target, ws, logs, pending, target (+1 more)

### Community 150 - "attempt-outcome-card.tsx"
Cohesion: 0.24
Nodes (9): AttemptOutcomeCard(), outcomes, percent(), ScoreRing(), subjectIcons, subjectSeries, tierSuffix(), AnswerStack (+1 more)

### Community 151 - "error-capture.ts"
Cohesion: 0.36
Nodes (9): captureServerError(), errorCode(), errorMessage(), errorStack(), recordError(), RecordErrorInput, errorFingerprint(), normalizeErrorMessage() (+1 more)

### Community 152 - "plan.tsx"
Cohesion: 0.24
Nodes (10): Detail(), Mark(), Plan(), PlanProps, PlanTask, PlanTaskStatus, STATUS_TEXT, subscribeReduced() (+2 more)

### Community 153 - "Handlers"
Cohesion: 0.25
Nodes (4): Handlers, useKeyboardShortcuts(), isTypingTarget(), onKey()

### Community 154 - "dropzone.tsx"
Cohesion: 0.09
Nodes (27): ACTIVE_STATUSES, clampProgress(), describeAccept(), Dropzone(), DropzoneFile, DropzoneHandle, DropzoneProps, DropzoneRejection (+19 more)

### Community 155 - "lib/trash.ts"
Cohesion: 0.06
Nodes (59): POST, GET, idSchema, kindSchema, runtime, POST, runtime, POST (+51 more)

### Community 158 - "chat-notice.tsx"
Cohesion: 0.31
Nodes (10): ChatNotice(), ChatNoticeKind, ChatNoticeProps, Countdown(), Reveal(), subscribeReduced(), swap(), TWO_DIGITS (+2 more)

### Community 159 - "verify-ownership.mjs"
Cohesion: 0.33
Nodes (6): api(), cookies, created, input, original, raw()

### Community 160 - "Checkmark Circle"
Cohesion: 0.13
Nodes (30): DateRangeFilter(), keyOf(), parseKey(), addDays(), DATE_RANGE_PRESETS, DateRangePicker(), apply(), begin() (+22 more)

### Community 161 - "afterglow-light.ts"
Cohesion: 0.40
Nodes (5): AfterglowColors, FALLBACK_AFTERGLOW_COLORS, resolveAfterglowColors(), TOKENS, toRgbString()

### Community 162 - "time-brush.tsx"
Cohesion: 0.31
Nodes (8): pad(), TimeBrush(), label(), paint(), timeAt(), xAt(), TimeBrushProps, durationShort()

### Community 163 - "command-palette.tsx"
Cohesion: 0.11
Nodes (28): Check(), CommandItem, CommandPalette(), choose(), go(), onKeyDown(), pillRect(), CommandPaletteProps (+20 more)

### Community 164 - "confirm-core.ts"
Cohesion: 0.23
Nodes (11): canonicalJson(), CONFIRM_TTL_MS, confirmationExpiry(), ConfirmationInput, macFor(), payloadHash(), signConfirmation(), sortValue() (+3 more)

### Community 165 - "chat-scroll.tsx"
Cohesion: 0.33
Nodes (7): ChatScroll(), distance(), onScroll(), release(), ChatScrollProps, subscribeReduced(), useReducedMotion()

### Community 166 - "useIsMobile"
Cohesion: 0.70
Nodes (4): getServerSnapshot(), getSnapshot(), subscribe(), useIsMobile()

### Community 167 - "app/page.tsx"
Cohesion: 0.50
Nodes (3): dynamic, LandingPage(), metadata

### Community 169 - "ref_node_crypto"
Cohesion: 0.43
Nodes (6): api(), cookies, created, input, raw(), visible()

### Community 170 - "hero.tsx"
Cohesion: 0.13
Nodes (16): AnnouncementPill(), AnnouncementPillProps, Arrow(), Phase, subscribeReduced(), useReducedMotion(), SignInPlateArt(), LANDING_TARGET (+8 more)

### Community 171 - "theme-toggle.tsx"
Cohesion: 0.20
Nodes (12): OPTIONS, readSaved(), subscribeQuery(), subscribeSaved(), SunMoon(), SystemIcon(), Theme, ThemeToggle() (+4 more)

### Community 172 - "auth-shell.tsx"
Cohesion: 0.11
Nodes (22): dynamic, ForgotPasswordPage(), metadata, dynamic, metadata, SignInPage(), dynamic, metadata (+14 more)

### Community 173 - "TextMorph"
Cohesion: 0.06
Nodes (45): DetailFailure(), DetailLoading(), ErrorDetailDialog(), ErrorDetailDialogProps, Fact(), Accordion(), AccordionItem, AccordionProps (+37 more)

### Community 174 - "ListKanbanGrouped"
Cohesion: 0.20
Nodes (12): defaultGroups, KanbanGroup, KanbanTask, ListKanbanGrouped(), keyMove(), move(), onHandleKey(), onPointerDown() (+4 more)

### Community 177 - "wallAt"
Cohesion: 0.43
Nodes (7): fmt(), fromWall(), fits(), off(), parseTimeRange(), at(), wallAt()

### Community 178 - "ai-composer.tsx"
Cohesion: 0.05
Nodes (59): countOf(), dateValue(), ErrorFilters, FilterMenu(), includes(), localDate(), SEVERITY_OPTIONS, SOURCE_OPTIONS (+51 more)

### Community 179 - "shot.mjs"
Cohesion: 0.17
Nodes (9): args, logs, outDir, pending, routes, target, waitMs, widths (+1 more)

### Community 182 - "performance-metrics.ts"
Cohesion: 0.09
Nodes (36): HistoryStats(), KpiStrip(), ROLL_FORMAT, ScoreMetrics(), DashboardOverview(), SCOPE_LABEL, IconName, DELTA_TONE (+28 more)

### Community 183 - "use-ai-workspace.tsx"
Cohesion: 0.16
Nodes (14): AiWorkspace, AiWorkspaceContext, ChatFailure, ChatPhase, ChatRequestError, INSIGHT_REQUEST_TEXT, insightToChatText(), newId() (+6 more)

### Community 184 - "kbd.tsx"
Cohesion: 0.23
Nodes (11): ARROWS, isMac(), Kbd(), label(), spoken(), KbdProps, MAC, matches() (+3 more)

### Community 185 - "queries/attempts.ts"
Cohesion: 0.09
Nodes (37): CompareRoute(), HistoryRoute(), dynamic, PerformanceRoute(), platformsOf(), useExamScope(), ScopeFilters(), SCOPES (+29 more)

### Community 186 - "targets-panel.tsx"
Cohesion: 0.05
Nodes (58): save(), MotionButton, pageEnter, Reveal(), RevealItem(), saveBarSpring, staggerContainer, staggerItem (+50 more)

### Community 188 - "PostgreSQL on Neon via Prisma"
Cohesion: 0.50
Nodes (4): Neon-managed auth schema, PostgreSQL on Neon via Prisma, Private-account migration (admin identity), ssc_insight application schema

### Community 190 - "ref_node_assert"
Cohesion: 0.04
Nodes (33): root, appearanceSource, answer, composer, mock, panels, rewrite, todos (+25 more)

### Community 191 - "monotoneSegments"
Cohesion: 0.47
Nodes (6): monotoneSegments(), r2(), paths(), prevPath(), x(), y()

### Community 198 - "TextMorph"
Cohesion: 0.09
Nodes (36): DateLike, formatDate(), MONTHS, Parts, parts(), RelativeTime(), RelativeTimeProps, subscribeMounted() (+28 more)

### Community 199 - "google-sign-in-button.tsx"
Cohesion: 0.33
Nodes (7): ButtonSize, ButtonVariant, GoogleGlyph(), GoogleSignInButton(), signIn(), GoogleSignInButtonProps, startGoogleSignIn()

### Community 200 - "message-edit.tsx"
Cohesion: 0.23
Nodes (12): CopyGlyph(), Leaving(), MessageEdit(), cancel(), morph(), send(), start(), MessageEditProps (+4 more)

### Community 202 - "check-contrast.ts"
Cohesion: 0.19
Nodes (12): culori@^4.0.2, culori, Block, CHART_TOKENS, contrast(), CSS_PATH, main(), parseBlocks() (+4 more)

### Community 203 - "(workspace)/layout.tsx"
Cohesion: 0.11
Nodes (20): dynamic, WorkspaceLayout(), dynamic, SettingsPage(), resolveSettingsSection(), GuardLedgerRow(), GuardNotice(), GuardNoticeProps (+12 more)

### Community 208 - "status-view.tsx"
Cohesion: 0.22
Nodes (12): DEPENDENCY_LABEL, OVERALL_LABEL, OVERALL_TONE, stat(), StatusView, StatusViewProps, BadgeTone, statusKeys (+4 more)

### Community 210 - "diamond-grid.tsx"
Cohesion: 0.32
Nodes (6): DiamondGrid(), DiamondGridProps, Point, random(), readCanvasColors(), Spark

### Community 211 - "plan-extraction.ts"
Cohesion: 0.12
Nodes (29): blocker(), draftCounts(), draftToItems(), foldTitle(), isoFrom(), isReady(), issue(), minutesFromClock() (+21 more)

### Community 212 - "provider.ts"
Cohesion: 0.07
Nodes (58): aiAborted(), AiBillability, aiBusy(), aiEndpointError(), AiError, AiErrorCode, aiInvalidOutput(), aiModelError() (+50 more)

### Community 214 - "noise-field.tsx"
Cohesion: 0.39
Nodes (7): Arrow, color(), flow(), NoiseField(), NoiseFieldProps, seededPhase(), turn()

### Community 217 - "Ink Lantern Plate Artwork"
Cohesion: 0.17
Nodes (13): Ink Compass Still-Life Illustration, Ink Lantern Plate Artwork, Aspirant's Journey Metaphor, Glowing Red Paper Lantern, Sumi-e Ink Wash Style, Scholar Figure with Lantern, Ascending Stone Staircase, Summit Flag (+5 more)

### Community 218 - "cn"
Cohesion: 0.04
Nodes (96): DayDrawer(), DayLedger(), EmptyActions(), LoadLine(), markAllDone(), DashboardLead(), findingsLine(), Reading() (+88 more)

### Community 221 - "proof-tilted-wall.tsx"
Cohesion: 0.43
Nodes (6): initials(), ProofTiltedWall(), ProofTiltedWallProps, Quote(), Star(), TiltedWallReview

### Community 223 - "verify-backup-transfer.mjs"
Cohesion: 0.29
Nodes (8): api(), backup(), cookies, preview(), raw(), replace(), settings, user()

### Community 224 - "verify-neon.mjs"
Cohesion: 0.50
Nodes (4): api(), full, ids, raw()

### Community 230 - "mcp-check.mjs"
Cohesion: 0.33
Nodes (3): base, names, token

### Community 231 - "ask-view.tsx"
Cohesion: 0.05
Nodes (57): AskEmptyState(), Facts(), FirstScreen(), greeting(), MOCK_STEPS, mockFacts(), MockWorkspace(), SCOPE (+49 more)

### Community 232 - "resp-probe.mjs"
Cohesion: 0.20
Nodes (9): args, evaluate(), pending, send(), target, url, wait, widths (+1 more)

### Community 238 - "notification-01.tsx"
Cohesion: 0.50
Nodes (4): attemptSchemaFor(pattern), domain.ts scoring and layout rules, Sectional SectionId model (Section III qualifying), Subject taxonomy (quant/reasoning/english/ga/computer)

### Community 256 - "my-tasks-view.tsx"
Cohesion: 0.03
Nodes (89): blankTask(), PersonalTaskDrawer(), TaskEditorLoader(), BoardKanban(), cnPriority(), sectionOf(), SECTIONS, DayList() (+81 more)

### Community 269 - ".mcp.json"
Cohesion: 0.19
Nodes (13): AICANVAS_TOKEN, B2_APPLICATION_KEY, B2_APPLICATION_KEY_ID, npx, aicanvas, animateicons, backblaze-b2, hairline-ui (+5 more)

### Community 272 - "workspace-chrome.tsx"
Cohesion: 0.16
Nodes (12): ErrorBoundary, Props, State, captureClientError(), captureHandledError(), CLIENT_ERROR_BATCH_DELAY_MS, CLIENT_ERROR_BATCH_MAX, ClientErrorInput (+4 more)

### Community 319 - "workspace-command-palette.tsx"
Cohesion: 0.13
Nodes (23): collectResultsByType(), normalizeForSearch(), searchHasMore(), SearchHit, searchIsReady(), SearchPage, useSearch(), UseSearchOptions (+15 more)

## Ambiguous Edges - Review These
- `Landing()` → `Ink Trend Brush Illustration`  [AMBIGUOUS]
  public/landing/ink-trend.png · relation: conceptually_related_to

## Knowledge Gaps
- **59 isolated node(s):** `RFC-3986`, `RFC-3986`, `RFC-9110`, `AICANVAS_TOKEN`, `B2_APPLICATION_KEY` (+54 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 2277 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **22 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `backup.ts`, `live-qr.tsx`, `calendar-view.tsx`, `NumberRoll`, `package.json`, `storage-view.tsx`, `select.tsx`, `fluted-footer.tsx`, `journal-route.tsx`, `light-surface.tsx`, `share-dialog.tsx`, `sparkline.tsx`, `trend-chart.tsx`, `PlainIcon`, `toast-stack.tsx`, `Proxy`, `data-table.tsx`, `video-player.tsx`, `api-catalog.ts`, `mock-form-v2.tsx`, `extraction.ts`, `Chameleon Hideengine`, `filter-bar.tsx`, `RouteError`, `next`, `image-arrival.tsx`, `workspace-sidebar.tsx`, `kind-buckets.ts`, `Skeleton`, `streaming-answer.tsx`, `require-user.ts`, `ImageViewer`, `scope-scenes.tsx`, `performance-view.tsx`, `components/not-found.tsx`, `workspace-chrome.tsx`, `threshold-line.tsx`, `email-client.ts`, `security-panel.tsx`, `index.tsx`, `compare-bars.tsx`, `trash-view.tsx`, `AskMessage.tsx`, `thinking-trace.tsx`, `empty-state.tsx`, `TextMorph`, `clarifying-question.tsx`, `list-query.ts`, `storage.tsx`, `files.ts`, `chat-history.tsx`, `view-model.ts`, `Icon`, `plan-import-dialog.tsx`, `section-data.ts`, `approval-card.tsx`, `app/layout.tsx`, `error-log-table.tsx`, `liquid-tabs.tsx`, `storage/status.ts`, `api`, `Icon`, `settings-view.tsx`, `compare-view.tsx`, `Button`, `redesigned-sections.tsx`, `storage.tsx`, `donut-chart.tsx`, `masonry-grid.tsx`, `sign-in-form.tsx`, `year-heatmap.tsx`, `attachment-chip.tsx`, `attempt-outcome-card.tsx`, `plan.tsx`, `Handlers`, `dropzone.tsx`, `chat-notice.tsx`, `Checkmark Circle`, `afterglow-light.ts`, `time-brush.tsx`, `command-palette.tsx`, `chat-scroll.tsx`, `useIsMobile`, `hero.tsx`, `theme-toggle.tsx`, `auth-shell.tsx`, `TextMorph`, `ListKanbanGrouped`, `ai-composer.tsx`, `performance-metrics.ts`, `use-ai-workspace.tsx`, `kbd.tsx`, `queries/attempts.ts`, `targets-panel.tsx`, `faces.tsx`, `TextMorph`, `google-sign-in-button.tsx`, `message-edit.tsx`, `(workspace)/layout.tsx`, `status-view.tsx`, `diamond-grid.tsx`, `noise-field.tsx`, `cn`, `proof-tilted-wall.tsx`, `ask-view.tsx`, `my-tasks-view.tsx`, `workspace-chrome.tsx`, `workspace-command-palette.tsx`?**
  _High betweenness centrality (0.290) - this node is a cross-community bridge._
- **What connects `RFC-3986`, `RFC-3986`, `RFC-9110` to the rest of the system?**
  _59 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `lib/analytics.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.052884615384615384 - nodes in this community are weakly interconnected._
- **Why does `zod` connect `api.ts` to `backup.ts`, `lib/exams.ts`, `lib/todos.ts`, `ai-settings-form.tsx`, `RequestError`, `service.ts`, `folders/route.ts`, `coach/route.ts`, `plan-import/route.ts`, `sign-in-form.tsx`, `tools/plan.ts`, `package.json`, `tools/attempts.ts`, `lib/trash.ts`, `database`, `storage/store.ts`, `mcp/types.ts`, `progress.ts`, `mock-form-v2.tsx`, `extraction.ts`, `study-plan.test.ts`, `queries/attempts.ts`, `targets-panel.tsx`, `search-core.ts`, `require-user.ts`, `plan-extraction.ts`, `error-log-table.tsx`, `auth.ts`?**
  _High betweenness centrality (0.040) - this node is a cross-community bridge._
- **Should `backup.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.03364197530864198 - nodes in this community are weakly interconnected._
- **Why does `Button()` connect `Button` to `my-tasks-view.tsx`, `Icon`, `settings-view.tsx`, `compare-view.tsx`, `calendar-view.tsx`, `sign-in-form.tsx`, `storage-view.tsx`, `journal-route.tsx`, `share-dialog.tsx`, `TextMorph`, `mock-form-v2.tsx`, `ai-composer.tsx`, `extraction.ts`, `RouteError`, `queries/attempts.ts`, `targets-panel.tsx`, `workspace-sidebar.tsx`, `kind-buckets.ts`, `google-sign-in-button.tsx`, `performance-view.tsx`, `(workspace)/layout.tsx`, `workspace-chrome.tsx`, `security-panel.tsx`, `status-view.tsx`, `trash-view.tsx`, `AskMessage.tsx`, `cn`, `react`, `view-model.ts`, `ask-view.tsx`, `Icon`, `plan-import-dialog.tsx`, `error-log-table.tsx`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `Landing()` and `Ink Trend Brush Illustration`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
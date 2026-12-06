# Graph Report - ssc-insight  (2026-12-06)

## Corpus Check
- 843 files · ~722,383 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 4, .example 1, .toml 1)

## Summary
- 7009 nodes · 21032 edges · 226 communities (204 shown, 22 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 241 edges (avg confidence: 0.85)
- Token cost: 116,500 input · 41,800 output

## Graph Freshness
- Built from commit: `4464030e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- lib/analytics.ts
- backup.ts
- prompts.ts
- database
- live-qr.tsx
- ai-settings-form.tsx
- exam-settings.ts
- createSpring
- dropdown-menu.tsx
- folders/route.ts
- keys-core.ts
- RequestError
- coo-art.ts
- plan-import/route.ts
- calendar-view.tsx
- NumberRoll
- tools/plan.ts
- requireUser
- documents.ts
- time-range-parse.ts
- package.json
- upload-queue.ts
- select.tsx
- fluted-footer.tsx
- mcp-tools.test.ts
- security-panel.tsx
- image-grains.ts
- light-surface.tsx
- useInteractionReducedMotion
- share-dialog.tsx
- istTodayIso
- PlainIcon
- trend-chart.tsx
- empty-state.tsx
- PlainIcon
- database
- toast-stack.tsx
- coach/route.ts
- thinking-trace.tsx
- sign-in-form.tsx
- env-core.ts
- Proxy
- rate-limit-core.ts
- data-table.tsx
- workspace-sidebar.tsx
- Sheet
- sign-in-form.tsx
- video-player.tsx
- status-table.tsx
- domain.ts
- ai/todos/route.ts
- Chameleon Hideengine
- study-plan.test.ts
- filter-bar.tsx
- react
- UiState
- hide-art.ts
- fixtures.ts
- shortDate
- exam-settings.ts
- image-arrival.tsx
- search-core.ts
- audit.ts
- proxy.ts
- collapsible.tsx
- kind-buckets.ts
- Core workflows
- .tmp-hp-command-palette.tsx
- Skeleton
- streaming-answer.tsx
- TextMorph
- require-user.ts
- ImageViewer
- scope-scenes.tsx
- performance-view.tsx
- components/not-found.tsx
- workspace-chrome.tsx
- date-picker.tsx
- ref_node_fs
- email-client.ts
- api-catalog.ts
- index.tsx
- compare-bars.tsx
- tools/analytics.ts
- ask-empty-state.tsx
- rate-limit-upstash.ts
- ssrf-core.ts
- AskMessage.tsx
- LogMockFlow
- usage.ts
- TextMorph
- clarifying-question.tsx
- queries/exams.ts
- explain-search.ts
- list-query.ts
- Filters Url
- threshold-line.tsx
- error-log-table.tsx
- files.ts
- status/sweep.ts
- chat-history.tsx
- lib/search.ts
- ai-settings-form.tsx
- SettingsGuard
- Icon
- Hall Illustration
- format.ts
- auth-surface-contract.test.ts
- section-data.ts
- Rate Limiting
- approval-card.tsx
- masonry-grid.tsx
- services/status.ts
- mcp/types.ts
- error-log-core.ts
- Six brand palettes (data-palette)
- Theme System
- liquid-tabs.tsx
- auth.ts
- credentials.ts
- storage/status.ts
- api
- empty-state-scenes.ts
- Faq Accordion
- ws
- Hairline Dashboard
- result-editor.tsx
- FetchEngine
- motion
- cn
- compare-view.tsx
- useKeyboardShortcuts
- resolve.ts
- Feature Tabs
- redesigned-sections.tsx
- storage.tsx
- donut-chart.tsx
- usage-limits.tsx
- prompt-composer.tsx
- use-search.ts
- select.tsx
- filter-horizontal.tsx
- settings-view.tsx
- sign-in-form.tsx
- Slider
- mock-handoff.ts
- error-capture.ts
- rate-limit-budget.ts
- ws
- plan.tsx
- sigv4-core.ts
- trash-cleanup/route.ts
- client-types.ts
- dropzone.tsx
- lib/trash.ts
- Handlers
- Spring
- pill-select.tsx
- menu-list.tsx
- Checkmark Circle
- response-versions.tsx
- probes.ts
- command-palette.tsx
- mcp.test.ts
- ask/page.tsx
- status/page.tsx
- error-log-model.ts
- cdp-check.mjs
- ref_node_crypto
- hero.tsx
- theme-toggle.tsx
- forgot-password/page.tsx
- time-brush.tsx
- ListKanbanGrouped
- settings/page.tsx
- LruCache
- error-filters.tsx
- shot.mjs
- AiProvider
- use-ai-workspace.tsx
- queries/attempts.ts
- exams-panel.tsx
- ChatHistoryApi
- PostgreSQL on Neon via Prisma
- ref_node_assert
- faces.tsx
- chat-scroll.tsx
- queries/todos.ts
- error-log-route.tsx
- DayActions
- TextMorph
- message-edit.tsx
- check-contrast.ts
- (workspace)/layout.tsx
- monotoneSegments
- FileDropHandlers
- coo-fly-art.ts
- status-view.tsx
- thinking-indicator.tsx
- plan-extraction.ts
- provider.ts
- Ink Lantern Plate Artwork
- view-model.ts
- wallAt
- verify-backup-transfer.mjs
- FiltersState
- day-drawer.tsx
- mcp-check.mjs
- ask-view.tsx
- resp-probe.mjs
- notification-01.tsx
- wand-sparkles.tsx
- sparkles.tsx
- star.tsx
- trending-up.tsx
- user-round.tsx
- format.ts
- dateWords
- .mcp.json
- client-error-capture.ts
- api-client.ts
- CloudFilesState
- workspace-command-palette.tsx

## God Nodes (most connected - your core abstractions)
1. `react` - 269 edges
2. `cn()` - 237 edges
3. `Button()` - 213 edges
4. `PlainIcon()` - 185 edges
5. `database()` - 150 edges
6. `Icon()` - 132 edges
7. `RequestError` - 113 edges
8. `api()` - 100 edges
9. `shortDate()` - 91 edges
10. `TextMorph()` - 89 edges

## Surprising Connections (you probably didn't know these)
- `Score Progress Metaphor` --conceptually_related_to--> `MockTrend()`  [INFERRED]
  public/landing/ink-trend.png → src/components/landing/mockups/data-parts.tsx
- `Ink Trend Brush Illustration` --conceptually_related_to--> `Landing()`  [AMBIGUOUS]
  public/landing/ink-trend.png → src/components/landing/index.tsx
- `fakeRequire()` --indirect_call--> `matchesConfirmPhrase()`  [INFERRED]
  tests/mcp.test.ts → src/lib/mcp/phrase.ts
- `contextWith()` --calls--> `buildAiContext()`  [EXTRACTED]
  tests/ai-prompt-security.test.ts → src/lib/ai/context.ts
- `build()` --calls--> `buildCalendarIndex()`  [EXTRACTED]
  tests/calendar-entries.test.ts → src/lib/plan/calendar-entries.ts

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
Cohesion: 0.07
Nodes (42): LANDING_SCOPE_PREVIEWS, analyze(), average(), buildWhereYouStand(), comparePoints(), deepDiveFor(), DeepDiveSubject, derivedSectionPoint() (+34 more)

### Community 1 - "backup.ts"
Cohesion: 0.03
Nodes (111): DELETE, GET, idSchema, runtime, attemptData(), attemptInclude, attemptWhere(), mapSubjects() (+103 more)

### Community 2 - "prompts.ts"
Cohesion: 0.06
Nodes (44): AiContext, average(), buildAiContext(), fullMockProfile(), payload(), recentFullMock(), sectionProfile(), subjectProfile() (+36 more)

### Community 3 - "database"
Cohesion: 0.05
Nodes (81): mutationSchema, POST, runtime, DELETE, idSchema, PUT, runtime, POST (+73 more)

### Community 4 - "live-qr.tsx"
Cohesion: 0.06
Nodes (60): aimScalar(), aimTrack(), applyBits(), arrive(), Box, clamp01(), createEngine(), draw() (+52 more)

### Community 5 - "ai-settings-form.tsx"
Cohesion: 0.07
Nodes (50): maxDuration, POST, runtime, AI_THINKING_LEVELS, DEFAULT_AI_BASE_URL, Env, normaliseBaseUrl(), readAiConfig() (+42 more)

### Community 6 - "exam-settings.ts"
Cohesion: 0.04
Nodes (100): customExamInputSchema, customSubjectSchema, customTierSchema, DELETE, GET, runtime, PUT, POST (+92 more)

### Community 7 - "createSpring"
Cohesion: 0.17
Nodes (4): createSpring(), Running, springTick(), wakeSprings()

### Community 8 - "dropdown-menu.tsx"
Cohesion: 0.13
Nodes (35): react-dom, ContextMenu(), ContextMenuProps, DropdownMenu(), DropdownMenuProps, Align, enterStyle(), findFloatingPortal() (+27 more)

### Community 9 - "folders/route.ts"
Cohesion: 0.07
Nodes (64): DELETE, idSchema, PATCH, patchSchema, requireStorage(), runtime, createSchema, GET (+56 more)

### Community 10 - "keys-core.ts"
Cohesion: 0.05
Nodes (77): bodySchema, POST, runtime, GET, listQuery, maxDuration, POST, requireStorage() (+69 more)

### Community 11 - "RequestError"
Cohesion: 0.04
Nodes (78): DELETE, GET, PUT, runtime, maxDuration, POST, PROBE_MESSAGES, runtime (+70 more)

### Community 13 - "plan-import/route.ts"
Cohesion: 0.12
Nodes (53): bodySchema, maxDuration, POST(), runtime, POST(), bodySchema, maxDuration, POST() (+45 more)

### Community 14 - "calendar-view.tsx"
Cohesion: 0.04
Nodes (73): CalendarMetrics(), CalendarSurface(), CalendarLegend(), MonthGrid, stepSize(), CalendarLoading(), CalendarView(), markAllDone() (+65 more)

### Community 15 - "NumberRoll"
Cohesion: 0.08
Nodes (39): Column, columns(), Digit, NOTHING_NEW, NumberRoll(), NumberRollProps, Place(), STRIP (+31 more)

### Community 16 - "tools/plan.ts"
Cohesion: 0.06
Nodes (37): ATTEMPT_SORT_KEYS, attemptListSchema, getAttemptTool, getSchema, listAttempts, listSchema, logMockAttempt, logSchema (+29 more)

### Community 17 - "requireUser"
Cohesion: 0.11
Nodes (53): @tanstack/react-query, GET, GET, runtime, GET, AddPage(), dynamic, CalendarPage() (+45 more)

### Community 18 - "documents.ts"
Cohesion: 0.16
Nodes (22): cellText(), decodeBase64(), decodeEntities(), decodeTextDocument(), DOCUMENT_LIMITS, documentKind(), ENTITIES, extensionOf() (+14 more)

### Community 19 - "time-range-parse.ts"
Cohesion: 0.10
Nodes (24): addDays(), DAY, DAY_WORDS, DAYS, durationWords(), formatters, formatTimeRange(), time() (+16 more)

### Community 20 - "package.json"
Cohesion: 0.03
Nodes (96): dependencies, @animateicons/react@^0.13.1, @base-ui/react@^1.9.0, class-variance-authority@^0.7.1, clsx@^2.1.1, @fontsource/poppins@^5.3.0, @fontsource-variable/roboto@^5.3.0, @hookform/resolvers@^5.9.2 (+88 more)

### Community 21 - "upload-queue.ts"
Cohesion: 0.11
Nodes (14): CloudFileUploadResult, cancelled(), CloudUploadQueue, createUploadQueue(), cancel(), patch(), publish(), run() (+6 more)

### Community 22 - "select.tsx"
Cohesion: 0.12
Nodes (21): Divider(), Edit, Fold(), HighlightClass(), isAsyncIterable(), Mode, offsetIn(), Registry (+13 more)

### Community 23 - "fluted-footer.tsx"
Cohesion: 0.10
Nodes (20): DefaultMark(), drawWordMask(), FlutedColumn, FlutedFooter(), FlutedFooterProps, FlutedLink, NO_COLUMNS, NO_LINKS (+12 more)

### Community 24 - "mcp-tools.test.ts"
Cohesion: 0.11
Nodes (13): typescript@^5.9.0, typescript, writeInput(), adapter(), attempts, attemptTool(), calendarTool(), common (+5 more)

### Community 25 - "security-panel.tsx"
Cohesion: 0.16
Nodes (13): BackupCodesGrid(), ChangePasswordDialog(), describeDevice(), DisableTwoFactorDialog(), ENROLL_STEPS, EnrollDialog(), EnrollStep, ErrorBanner() (+5 more)

### Community 26 - "image-grains.ts"
Cohesion: 0.09
Nodes (43): AwayOptions, clamp(), clamp01(), drawFitted(), drawGrains(), drawRemaining(), DURATION, elementPalette() (+35 more)

### Community 27 - "light-surface.tsx"
Cohesion: 0.05
Nodes (54): blend(), hex(), LACQUER, lacquer(), m(), LacquerTone, mixTone(), Rgb (+46 more)

### Community 28 - "useInteractionReducedMotion"
Cohesion: 0.04
Nodes (88): AdditionalResultsStep(), Accordion(), AccordionItem, AccordionProps, Chevron(), Fold(), AlertProps, AlertTone (+80 more)

### Community 29 - "share-dialog.tsx"
Cohesion: 0.05
Nodes (72): bodySchema, POST, runtime, bodySchema, POST, runtime, GET, maxDuration (+64 more)

### Community 30 - "istTodayIso"
Cohesion: 0.11
Nodes (21): next, CalendarRoute(), metadata, PlanDayRoute(), metadata, PlanWeekRoute(), useAllAttempts(), EMPTY_TASKS (+13 more)

### Community 31 - "PlainIcon"
Cohesion: 0.08
Nodes (57): DashboardLead(), findingsLine(), Reading(), DashboardPlanApi, PersonalTasksPanel(), PipelineProgressSection(), PipelineRevisionSection(), PipelineUpcomingSection() (+49 more)

### Community 32 - "trend-chart.tsx"
Cohesion: 0.13
Nodes (21): ease(), formatDuration(), lerp(), lerpAll(), nextBucket(), niceTop(), sameBuckets(), Snapshot (+13 more)

### Community 33 - "empty-state.tsx"
Cohesion: 0.06
Nodes (50): api(), cookies, created, input, original, raw(), drawIn(), drawOut() (+42 more)

### Community 34 - "PlainIcon"
Cohesion: 0.12
Nodes (27): DashboardScreen(), CHART, CHIP_TONES, ChipTone, MOCK_LABEL, MOCK_ROW_HEAD, MOCK_TABLE, MockLedger() (+19 more)

### Community 35 - "database"
Cohesion: 0.07
Nodes (52): zod, DELETE, idSchema, PATCH, runtime, idSchema, POST, runtime (+44 more)

### Community 36 - "toast-stack.tsx"
Cohesion: 0.09
Nodes (28): emit(), getNone(), getToasts(), Glyph(), GlyphSlot(), listeners, NO_TOASTS, POP (+20 more)

### Community 37 - "coach/route.ts"
Cohesion: 0.09
Nodes (27): RFC-9110, COACH_FORMAT, FINDING_FORMAT, focusSchema, maxDuration, runtime, retryAfterSeconds(), PLAN_IMPORT_AI_DEADLINE_MS (+19 more)

### Community 38 - "thinking-trace.tsx"
Cohesion: 0.15
Nodes (18): Elapsed(), formatDuration(), Reveal(), RUNNING_LABEL, SOURCE_TONES, Spinner(), StepCheck(), subscribeReduced() (+10 more)

### Community 39 - "sign-in-form.tsx"
Cohesion: 0.11
Nodes (30): resendCode(), OtpChannel, OtpRail(), OtpRailProps, OtpRailResend, OtpStatus, forgotHref(), OrWithEmailSeparator() (+22 more)

### Community 40 - "env-core.ts"
Cohesion: 0.06
Nodes (50): report, warnOnly, Context, devHandle(), handle(), privateNoStore, runtime, withServiceOrigin() (+42 more)

### Community 41 - "Proxy"
Cohesion: 0.08
Nodes (45): AlertIcon(), Box(), Check(), Chevron(), Combobox(), clear(), commit(), create() (+37 more)

### Community 42 - "rate-limit-core.ts"
Cohesion: 0.10
Nodes (28): aiRateLimiterFree, aiRateLimiterPersonal, apiRateLimiter, Bucket, AI_L2_COST, AI_RATE_LIMIT, AI_WINDOW_SECONDS, BudgetState (+20 more)

### Community 43 - "data-table.tsx"
Cohesion: 0.07
Nodes (41): Box(), cellText(), cellValue(), compare(), Cursor, DataTable(), commitUndo(), count() (+33 more)

### Community 44 - "workspace-sidebar.tsx"
Cohesion: 0.10
Nodes (24): @animateicons/react, Avatar(), AvatarGroup(), AvatarGroupProps, AvatarProps, AvatarSize, AvatarStatus, initials() (+16 more)

### Community 45 - "Sheet"
Cohesion: 0.11
Nodes (24): menuOption(), PRIORITY_LABELS, SORT_LABELS, TaskToolbar(), activeFilterEntries(), asString(), DEFAULT_FILTERS, filterCount() (+16 more)

### Community 46 - "sign-in-form.tsx"
Cohesion: 0.04
Nodes (40): aiDialogSource, boardKanbanSource, calendarDayLedgerSource, calendarDayPanelSource, calendarEntriesSource, calendarEventSource, calendarHeatmapSource, calendarLayersSource (+32 more)

### Community 47 - "video-player.tsx"
Cohesion: 0.10
Nodes (29): useInteractionActivity(), audio(), burst(), noiseBuffer(), playSound(), tone(), UiSound, BAYER8 (+21 more)

### Community 48 - "status-table.tsx"
Cohesion: 0.13
Nodes (20): COLUMNS, DEFAULT_SORT, Detail(), StatusTable, PROBE_MEANING, ROUTE_HINTS, STATE_LABEL, STATE_TONE (+12 more)

### Community 49 - "domain.ts"
Cohesion: 0.04
Nodes (97): DurationInput(), change(), formatParts(), blankSubject(), defaultTierId(), fullMockSectionHeading(), Labeled(), meritSubjectIds() (+89 more)

### Community 50 - "ai/todos/route.ts"
Cohesion: 0.12
Nodes (21): maxDuration, runtime, singleResult(), MAX_TODO_PROMPT_CHARS, AiChatEvent, AiToolEvent, ChatUsage, encoder (+13 more)

### Community 51 - "Chameleon Hideengine"
Cohesion: 0.06
Nodes (41): AfterglowOrigin, AfterglowProps, clamp(), createEngine(), dropCanvas(), ensureRenderer(), finish(), frame() (+33 more)

### Community 52 - "study-plan.test.ts"
Cohesion: 0.07
Nodes (25): SignUpPlateArt(), LANDING_PLAN, plan, buildLandingPlan(), category(), isMock(), LandingPlanDay, LandingPlanTask (+17 more)

### Community 53 - "filter-bar.tsx"
Cohesion: 0.07
Nodes (39): BeforeChange, Box, CheckBox(), DATE_PRESETS, dayLabel(), FilterBar(), addFilter(), choose() (+31 more)

### Community 54 - "react"
Cohesion: 0.05
Nodes (62): react, ForgotPasswordError(), SignInError(), SignUpError(), AddError(), AskError(), CalendarError(), CompareError() (+54 more)

### Community 56 - "hide-art.ts"
Cohesion: 0.50
Nodes (3): HIDE_BODY, HIDE_BRANCH, HIDE_GEO

### Community 57 - "fixtures.ts"
Cohesion: 0.07
Nodes (34): AuthShellTask, EYEBROW, LEDGER, PLAN, RECOVERY, SLIDES, BrandPanel(), BrandSlide (+26 more)

### Community 58 - "shortDate"
Cohesion: 0.09
Nodes (45): CalendarToolbar(), categoryLabel(), LayerToggles(), CellRow(), entryTickClass(), MonthCell(), PlanCategoryLegend(), WEEKDAYS (+37 more)

### Community 59 - "exam-settings.ts"
Cohesion: 0.11
Nodes (10): graphify knowledge graph (graphify-out/), Proposed --chart-1..5 aliases (decision 3), Component decision table, Density and motion tokens (:root), Type scale (--type-*), Agent tooling (neon-postgres plugin, MCP), Browser UI checks (headless Chrome CDP), Run locally (neon link/deploy, npm run dev) (+2 more)

### Community 60 - "image-arrival.tsx"
Cohesion: 0.11
Nodes (11): ArrivalPhase, GenerationStatus, ProgressTag(), RevealLabels, RevealProps, RGB, subscribeReduced(), useArrival() (+3 more)

### Community 61 - "search-core.ts"
Cohesion: 0.16
Nodes (18): collectCursors(), GET, runtime, decodeSearchCursors(), encodeSearchCursors(), fromBase64Url(), parseSearchTypes(), SEARCH_LIMIT_DEFAULT (+10 more)

### Community 62 - "audit.ts"
Cohesion: 0.11
Nodes (21): DELETE, runtime, createBody, GET, POST, runtime, dynamic, GET (+13 more)

### Community 63 - "proxy.ts"
Cohesion: 0.12
Nodes (27): GET(), AccessLogEvent, bypassesMaintenance(), canonicalCasePath(), classifyPath(), EnvLike, isAuthPage(), isCronPath() (+19 more)

### Community 64 - "collapsible.tsx"
Cohesion: 0.09
Nodes (15): AI env config (config-core.ts), Four AI wire protocols, AiUsage quota ledger (reserve/settle), Ask AI two surfaces (sheet + /ask), Device-local conversation history, NDJSON chat stream with 15s ping, User-configured AI provider (presets, formats, write-only key), /ask page with three mode chips (+7 more)

### Community 65 - "kind-buckets.ts"
Cohesion: 0.09
Nodes (37): CHIP_ID, FIELDS, filtersFrom(), KIND_TOKENS, queryFrom(), SORT_OPTIONS, SOURCE_LABELS, StorageFilterBand() (+29 more)

### Community 66 - "Core workflows"
Cohesion: 0.08
Nodes (18): Backup format v5, buildCalendarIndex, /calendar unified 3-layer ledger, Personal tasks (/my-tasks), Soft delete and /trash recovery, 50-day study plan (static JSON), /api/cron/trash-cleanup, clampImportedDeletedAt (+10 more)

### Community 67 - ".tmp-hp-command-palette.tsx"
Cohesion: 0.10
Nodes (18): percentiles (goal percentile per exam), Settings eight sections, settings-guard.tsx dirty-state guard, 20261102000000_targets_and_preferences, tierTargets (per-tier override map), attemptWhere() soft-delete read boundary, CI pipeline (.github/workflows/ci.yml), ESLint mockAttempt boundary rule (+10 more)

### Community 68 - "Skeleton"
Cohesion: 0.10
Nodes (30): AuthPageLoading(), AuthPageLoading(), AuthPageLoading(), AddLoading(), AskLoading(), CalendarLoading(), CompareLoading(), DashboardLoading() (+22 more)

### Community 69 - "streaming-answer.tsx"
Cohesion: 0.12
Nodes (20): AnswerActions(), AnswerActionsProps, AnswerCitation, AnswerFeedback, AnswerSegment, AnswerStatus, Caret(), CitationChip() (+12 more)

### Community 70 - "TextMorph"
Cohesion: 0.13
Nodes (21): AttachmentChip(), AttachmentChipProps, AttachmentStatus, extension(), formatBytes(), Reveal(), subscribeReduced(), swap() (+13 more)

### Community 71 - "require-user.ts"
Cohesion: 0.11
Nodes (18): metadata, RootLayout(), ThemeProvider(), initialTheme(), persist(), ThemePrefs, ThemePrefsContext, ThemeStyleProvider() (+10 more)

### Community 72 - "ImageViewer"
Cohesion: 0.15
Nodes (16): Box, fit(), ImageViewer(), bounds(), onDialogKey(), onPointerMove(), onPointerUp(), zoomAt() (+8 more)

### Community 73 - "scope-scenes.tsx"
Cohesion: 0.15
Nodes (24): MockTrend(), DayWorkspaceScreen(), LandingPlanData, DevicePreview(), LandingDevicePreviewProps, LaptopPreview(), PhonePreview(), TabletPreview() (+16 more)

### Community 74 - "performance-view.tsx"
Cohesion: 0.04
Nodes (74): AttemptBreakdownPanel(), DistributionPanel(), PAD, FindingsPanel(), points(), RowInsight, sentence(), TONE_ICON (+66 more)

### Community 75 - "components/not-found.tsx"
Cohesion: 0.12
Nodes (17): NotFoundClient(), metadata, NotFound(), FETCH_ART, FETCH_FRAMES, Clip, Fetch(), FetchCarry (+9 more)

### Community 76 - "workspace-chrome.tsx"
Cohesion: 0.12
Nodes (25): App shell (sidebar-07 composition), AppFrame(), AppHeader(), ThemeToggleBridge(), Breadcrumb(), BreadcrumbProps, Chevron(), Crumb (+17 more)

### Community 77 - "date-picker.tsx"
Cohesion: 0.22
Nodes (22): addDays(), addMonths(), Arrow(), DatePicker(), allowed(), close(), commit(), goMonth() (+14 more)

### Community 78 - "ref_node_fs"
Cohesion: 0.15
Nodes (8): ALLOW, files, PALETTE_CLASS, ROOT, violations, walk(), SCRIPT, file()

### Community 79 - "email-client.ts"
Cohesion: 0.16
Nodes (24): readSecurityUser(), SecurityUser, useAuthSecurity(), authClient, AuthFailureReason, authGet(), authPost(), AuthSessionRow (+16 more)

### Community 80 - "api-catalog.ts"
Cohesion: 0.14
Nodes (18): API_METHODS, API_ROUTE_BY_KEY, API_ROUTE_SPECS, API_SURFACE_ORDER, ApiProbe, ApiRouteSpec, RANKED_API_ROUTES, RankedApiRoute (+10 more)

### Community 81 - "index.tsx"
Cohesion: 0.07
Nodes (37): dynamic, LandingPage(), metadata, FaqAccordion(), FaqAccordionProps, FaqItem, PlusMinus(), subscribeReduced() (+29 more)

### Community 82 - "compare-bars.tsx"
Cohesion: 0.12
Nodes (12): clamp01(), CompareBars(), CompareBarsDatum, CompareBarsProps, createPacer(), ease(), niceMax(), Pacer (+4 more)

### Community 83 - "tools/analytics.ts"
Cohesion: 0.14
Nodes (16): GET, runtime, analyse(), filterShape, getOverview, getPerformance, overviewSchema, performanceSchema (+8 more)

### Community 84 - "ask-empty-state.tsx"
Cohesion: 0.16
Nodes (19): AskEmptyState(), Facts(), FirstScreen(), greeting(), MOCK_STEPS, mockFacts(), MockWorkspace(), SCOPE (+11 more)

### Community 85 - "rate-limit-upstash.ts"
Cohesion: 0.23
Nodes (16): BREAKER_OPEN_MS, BREAKER_THRESHOLD, BreakerState, initialBreaker(), isBreakerOpen(), onFailure(), onSuccess(), tickBreaker() (+8 more)

### Community 86 - "ssrf-core.ts"
Cohesion: 0.22
Nodes (11): RFC-1918, assertSafeBaseUrl(), assertSafeBaseUrlShape(), BLOCKED_HOSTNAMES, inV4Range(), ipv4Octets(), isBlockedAddress(), parseBaseUrl() (+3 more)

### Community 87 - "AskMessage.tsx"
Cohesion: 0.11
Nodes (22): AskMarkdown, components, markdownColumnClass, plugins, AIChat, AskMessage(), AskMessageProps, AssistantTurn() (+14 more)

### Community 88 - "LogMockFlow"
Cohesion: 0.60
Nodes (5): LogMockFlow(), extract(), reset(), retry(), useReviewed()

### Community 89 - "usage.ts"
Cohesion: 0.15
Nodes (16): aiBusy(), AiQuotaLimits, AiQuotaUsage, chargedOnFailure(), CONTEXT_TOKEN_ESTIMATE, planReservation(), ReservationPlan, nextIstMidnight() (+8 more)

### Community 90 - "TextMorph"
Cohesion: 0.07
Nodes (40): ChatNotice(), ChatNoticeKind, ChatNoticeProps, Countdown(), Reveal(), subscribeReduced(), swap(), TWO_DIGITS (+32 more)

### Community 91 - "clarifying-question.tsx"
Cohesion: 0.19
Nodes (15): ClarifyingQuestion(), choose(), fold(), onListKey(), skip(), submit(), submitOther(), ClarifyingQuestionProps (+7 more)

### Community 92 - "queries/exams.ts"
Cohesion: 0.10
Nodes (19): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+11 more)

### Community 93 - "explain-search.ts"
Cohesion: 0.29
Nodes (4): env, match, prisma, queries

### Community 94 - "list-query.ts"
Cohesion: 0.10
Nodes (35): dynamic, StoragePage(), VIEW_OPTIONS, newestRecent(), StorageRoute(), activeFilterCount(), bounded(), csv() (+27 more)

### Community 95 - "Filters Url"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 96 - "threshold-line.tsx"
Cohesion: 0.20
Nodes (18): niceMax(), niceStep(), snap(), subscribeNothing(), subscribeReduced(), ThresholdLine(), onKeyDown(), onPointerDown() (+10 more)

### Community 97 - "error-log-table.tsx"
Cohesion: 0.22
Nodes (16): formatErrorStamp(), selectedOnPage(), togglePageSelection(), displayRequest(), ErrorLogTable, SORT_LABELS, SortHeader(), Table (+8 more)

### Community 98 - "files.ts"
Cohesion: 0.07
Nodes (37): remove(), CloudUploadProvider(), EMPTY_JOBS, Runtime, UploadContext, UploadNotifications(), UploadOptions, FolderCrumb (+29 more)

### Community 99 - "status/sweep.ts"
Cohesion: 0.14
Nodes (22): dynamic, GET, maxDuration, runtime, expectedStatuses(), skipStatuses(), classify(), dependencyResults() (+14 more)

### Community 100 - "chat-history.tsx"
Cohesion: 0.15
Nodes (14): Arrive(), bucket(), ChatHistory(), ChatHistoryProps, chatMatchesQuery(), ChatSummary, layer(), Mark() (+6 more)

### Community 101 - "lib/search.ts"
Cohesion: 0.18
Nodes (19): escapeLike(), getStudyPlan(), effectiveStatus(), ATTEMPT_PHASES, attemptItem(), attemptPhaseWhere(), matchTier(), takeFrom() (+11 more)

### Community 102 - "ai-settings-form.tsx"
Cohesion: 0.09
Nodes (23): MaintenancePage(), metadata, AiSettingsForm(), chooseProvider(), patchFields(), Catalog, credentialToValues(), EMPTY_CATALOG (+15 more)

### Community 104 - "Icon"
Cohesion: 0.06
Nodes (73): StorageCategories(), StorageMasthead(), StorageMeterCard(), StorageRecent(), StorageRecentProps, StorageStatusPill(), delay(), REASON_TEXT (+65 more)

### Community 105 - "Hall Illustration"
Cohesion: 0.12
Nodes (15): jobs, validate, name, on, pull_request, push, permissions, contents (+7 more)

### Community 106 - "format.ts"
Cohesion: 0.06
Nodes (61): PlanCreateDialog(), PlanDetail(), PlansView(), todayIso(), Alert(), DataTableColumn, Dialog(), close() (+53 more)

### Community 107 - "auth-surface-contract.test.ts"
Cohesion: 0.15
Nodes (12): authCard, brandPanel, forgot, light, pages, rail, shell, signIn (+4 more)

### Community 108 - "section-data.ts"
Cohesion: 0.08
Nodes (28): ComparisonVersusProps, VersusMetric, VersusSide, FeaturesLiveTabsItem, FeaturesLiveTabsProps, FeaturesOrbitProps, OrbitCaption, OrbitItem (+20 more)

### Community 109 - "Rate Limiting"
Cohesion: 0.14
Nodes (13): args, evaluate(), height, pending, problems, report, send(), settle (+5 more)

### Community 110 - "approval-card.tsx"
Cohesion: 0.21
Nodes (9): ApprovalCard(), ApprovalCardProps, ApprovalDetail, ApprovalStatus, DrawnCheck(), LABELS, subscribeReduced(), swap() (+1 more)

### Community 111 - "masonry-grid.tsx"
Cohesion: 0.38
Nodes (9): MasonryGrid(), MasonryGridProps, pxPerRem(), computeMasonryLayout(), masonryColumnCount(), masonryColumnWidth(), MasonryLayout, MasonryPlacement (+1 more)

### Community 112 - "services/status.ts"
Cohesion: 0.16
Nodes (21): GET, runtime, countersFor(), loadApiErrorRows(), loadStatusHistory(), recordSweep(), toDayRow(), ApiSurface (+13 more)

### Community 113 - "mcp/types.ts"
Cohesion: 0.12
Nodes (25): @modelcontextprotocol/sdk@^1.32.2, @modelcontextprotocol/sdk, applyRateHeaders(), maxDuration, POST, rateClassFor(), readBoundedJson(), RPC (+17 more)

### Community 114 - "error-log-core.ts"
Cohesion: 0.11
Nodes (25): clientBatchSchema, GET, POST, runtime, GET, runtime, captureClientError(), ERROR_LOG_DEFAULT_PAGE_SIZE (+17 more)

### Community 115 - "Six brand palettes (data-palette)"
Cohesion: 0.50
Nodes (3): graphite palette (only sheen tokens), orange palette (terracotta default), Shared status tokens (--positive/--warning/--danger)

### Community 116 - "Theme System"
Cohesion: 0.22
Nodes (8): Empty Examination Hall, Ink Hall Illustration, Lone Candidate Figure, Red Seal Stamp, Stack of Study Books, Ink Hero Student Illustration, Terracotta Sun Disc, Student Writing at Desk

### Community 117 - "liquid-tabs.tsx"
Cohesion: 0.11
Nodes (28): clamp(), LiquidNav(), LiquidNavProps, liquidVerticalPath(), side(), Mark, n1(), clamp() (+20 more)

### Community 118 - "auth.ts"
Cohesion: 0.20
Nodes (14): McpAuthError, requireWriteScope(), resolveMcpToken(), confirmKeyFromTokenHash(), bearerToken(), hashMcpToken(), isMcpTokenShaped(), MAX_ACTIVE_MCP_TOKENS (+6 more)

### Community 119 - "credentials.ts"
Cohesion: 0.31
Nodes (13): isAiThinking(), AiCredentialInput, AiCredentialSummary, encryptionKey(), getAiCredential(), saveAiCredential(), b64url(), CredentialCryptoError (+5 more)

### Community 120 - "storage/status.ts"
Cohesion: 0.15
Nodes (13): ShareState, StorageStatusState, useCloudShare(), invalidate(), useStorageStatus(), createShare(), revokeShare(), SHARE_KEY (+5 more)

### Community 121 - "api"
Cohesion: 0.22
Nodes (16): PlansRoute(), EMPTY_PLANS, patchItemInPlans(), PlansDataApi, usePlansData(), appendPlanItemsRequest(), createPlanRequest(), deletePlanItemRequest() (+8 more)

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
Cohesion: 0.22
Nodes (12): NumberField, ResultEditor(), fill(), numberField(), parse(), fillFromAttempt(), isLoggableType(), matchAttemptForTask() (+4 more)

### Community 128 - "FetchEngine"
Cohesion: 0.24
Nodes (4): clamp(), easeIn(), easeOut(), FetchEngine

### Community 129 - "motion"
Cohesion: 0.16
Nodes (11): motion@^14.14.0, motion, Axis, DUR, EASE, pressTap, saveBarSpring, sheetSpring (+3 more)

### Community 130 - "cn"
Cohesion: 0.05
Nodes (62): InsightCallout(), FilterOption, FilterSegment(), DayStatus, outline(), StatusMark(), TONE, SwipeRow() (+54 more)

### Community 131 - "compare-view.tsx"
Cohesion: 0.07
Nodes (71): AverageThreshold(), BAR_KEYS, buildBarData(), buildComparison(), buildSectionRows(), CardShell(), ChangeCell(), comparable() (+63 more)

### Community 132 - "useKeyboardShortcuts"
Cohesion: 0.18
Nodes (9): args, evaluate(), height, pending, report, send(), target, width (+1 more)

### Community 133 - "resolve.ts"
Cohesion: 0.20
Nodes (12): AiConfig, AiThinking, AiConfigSource, ENV_OUTPUT_RESERVE_TOKENS, quotaLimitsForSource(), resolveSourcePolicy(), StoredCredentialState, USER_FIRST_TOKEN_TIMEOUT_MS (+4 more)

### Community 134 - "Feature Tabs"
Cohesion: 0.22
Nodes (3): appearance-panel.tsx palette and style pickers, next-themes owns light/dark (.dark), Radius scale (mira vs sera zeros)

### Community 135 - "redesigned-sections.tsx"
Cohesion: 0.07
Nodes (41): DiamondGrid(), DiamondGridProps, Point, random(), readCanvasColors(), Spark, Arrow, color() (+33 more)

### Community 136 - "storage.tsx"
Cohesion: 0.13
Nodes (17): playStrip(), preloadStrips(), StripPlay, PACK_ART, PACK_FRAMES, CARD, CHART, LIT (+9 more)

### Community 137 - "donut-chart.tsx"
Cohesion: 0.18
Nodes (10): colorOf(), DonutChart(), DonutChartProps, DonutSlice, NONE, PALETTE, subscribeNothing(), subscribeReduced() (+2 more)

### Community 138 - "usage-limits.tsx"
Cohesion: 0.24
Nodes (12): cnBase(), COLORS, compact(), ContextPart, percent(), PlanLimit, Resets(), subscribeReduced() (+4 more)

### Community 139 - "prompt-composer.tsx"
Cohesion: 0.24
Nodes (9): ComposerStatus, Fold(), PromptComposer(), onKeyDown(), submit(), PromptComposerProps, subscribeReduced(), swap() (+1 more)

### Community 140 - "use-search.ts"
Cohesion: 0.23
Nodes (10): normalizeForSearch(), SearchHit, searchIsReady(), SearchPage, useSearch(), UseSearchOptions, searchKeys, normalizeSearchQuery() (+2 more)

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
Cohesion: 0.07
Nodes (37): Afterglow(), AfterglowHandle, AfterglowColors, FALLBACK_AFTERGLOW_COLORS, resolveAfterglowColors(), TOKENS, toRgbString(), useAfterglowColors() (+29 more)

### Community 145 - "Slider"
Cohesion: 0.39
Nodes (7): Slider(), commit(), fromPointer(), onKeyDown(), onPointerDown(), onPointerMove(), snap()

### Community 146 - "mock-handoff.ts"
Cohesion: 0.26
Nodes (8): clearMockHandoff(), MOCK_HANDOFF_KEY, MOCK_HANDOFF_TTL_MS, MockHandoff, safeStorage(), StoredMockHandoff, writeMockHandoff(), PAYLOAD

### Community 147 - "error-capture.ts"
Cohesion: 0.36
Nodes (9): captureServerError(), errorCode(), errorMessage(), errorStack(), recordError(), RecordErrorInput, errorFingerprint(), normalizeErrorMessage() (+1 more)

### Community 148 - "rate-limit-budget.ts"
Cohesion: 0.45
Nodes (9): BudgetState, budgetState(), checkBudget(), initialBudget(), nextBudget(), noteCommand(), resetBudgetForTests(), spendCommand() (+1 more)

### Community 149 - "ws"
Cohesion: 0.25
Nodes (5): ws@^8.22.0, ws, pending, target, ws

### Community 150 - "plan.tsx"
Cohesion: 0.24
Nodes (10): Detail(), Mark(), Plan(), PlanProps, PlanTask, PlanTaskStatus, STATUS_TEXT, subscribeReduced() (+2 more)

### Community 151 - "sigv4-core.ts"
Cohesion: 0.07
Nodes (53): cspDev, cspProduction, nextConfig, productionHeaders, storageImage, storageOrigin, bad(), call() (+45 more)

### Community 152 - "trash-cleanup/route.ts"
Cohesion: 0.27
Nodes (7): bearerToken(), GET, maxDuration, runtime, secretMatches(), CleanupResult, purgeExpiredTrash()

### Community 153 - "client-types.ts"
Cohesion: 0.10
Nodes (18): AI_VIEWS, AiConfigSource, AiModelsResponse, AiResponseUsage, AiSettingsResponse, AiSourceState, AiTestResponse, AiUsageSummary (+10 more)

### Community 154 - "dropzone.tsx"
Cohesion: 0.12
Nodes (18): ACTIVE_STATUSES, clampProgress(), describeAccept(), Dropzone(), DropzoneFile, DropzoneHandle, DropzoneProps, DropzoneRejection (+10 more)

### Community 155 - "lib/trash.ts"
Cohesion: 0.05
Nodes (75): GET, idSchema, kindSchema, runtime, POST, runtime, POST, runtime (+67 more)

### Community 156 - "Handlers"
Cohesion: 0.25
Nodes (4): Handlers, useKeyboardShortcuts(), isTypingTarget(), onKey()

### Community 158 - "pill-select.tsx"
Cohesion: 0.18
Nodes (13): Chevron(), Phase, PILL_SIZE, PillOption, PillSelect(), choose(), measureFit(), onListKey() (+5 more)

### Community 159 - "menu-list.tsx"
Cohesion: 0.36
Nodes (7): MenuList(), focusRow(), onKeyDown(), pick(), MenuListProps, Row, Tick()

### Community 160 - "Checkmark Circle"
Cohesion: 0.12
Nodes (31): DateRangeFilter(), keyOf(), parseKey(), addDays(), DATE_RANGE_PRESETS, DateRange, DateRangePicker(), apply() (+23 more)

### Community 161 - "response-versions.tsx"
Cohesion: 0.39
Nodes (7): Leaving, LeavingPane(), ResponseVersions(), ResponseVersionsProps, subscribeReduced(), swap(), useReducedMotion()

### Community 162 - "probes.ts"
Cohesion: 0.38
Nodes (6): @openstatus/health@^0.1.4, @openstatus/health, serverEnvReport(), errorLogCountForProbe(), DependencyProbeContext, dependencyProbes()

### Community 163 - "command-palette.tsx"
Cohesion: 0.11
Nodes (27): Check(), CommandPalette(), choose(), go(), onKeyDown(), pillRect(), CommandPaletteProps, Kbd() (+19 more)

### Community 164 - "mcp.test.ts"
Cohesion: 0.11
Nodes (34): canonicalJson(), CONFIRM_TTL_MS, confirmationExpiry(), ConfirmationInput, macFor(), payloadHash(), signConfirmation(), sortValue() (+26 more)

### Community 165 - "ask/page.tsx"
Cohesion: 0.43
Nodes (5): AskRoute(), AskPage(), dynamic, viewport, isStorageEnabled()

### Community 166 - "status/page.tsx"
Cohesion: 0.60
Nodes (3): dynamic, StatusRoute(), statusKeys

### Community 167 - "error-log-model.ts"
Cohesion: 0.26
Nodes (11): DetailFailure(), DetailLoading(), ErrorDetailDialog(), ErrorDetailDialogProps, Fact(), ERROR_SORT_OPTIONS, errorSeverityTone(), errorSourceLabel() (+3 more)

### Community 168 - "cdp-check.mjs"
Cohesion: 0.33
Nodes (4): logs, pending, target, ws

### Community 169 - "ref_node_crypto"
Cohesion: 0.43
Nodes (6): api(), cookies, created, input, raw(), visible()

### Community 170 - "hero.tsx"
Cohesion: 0.11
Nodes (20): AnnouncementPill(), AnnouncementPillProps, Arrow(), Phase, subscribeReduced(), useReducedMotion(), enter(), HeroArt() (+12 more)

### Community 171 - "theme-toggle.tsx"
Cohesion: 0.20
Nodes (12): OPTIONS, readSaved(), subscribeQuery(), subscribeSaved(), SunMoon(), SystemIcon(), Theme, ThemeToggle() (+4 more)

### Community 172 - "forgot-password/page.tsx"
Cohesion: 0.22
Nodes (12): dynamic, ForgotPasswordPage(), metadata, dynamic, metadata, SignInPage(), dynamic, metadata (+4 more)

### Community 173 - "time-brush.tsx"
Cohesion: 0.31
Nodes (8): pad(), TimeBrush(), label(), paint(), timeAt(), xAt(), TimeBrushProps, durationShort()

### Community 174 - "ListKanbanGrouped"
Cohesion: 0.43
Nodes (7): ListKanbanGrouped(), keyMove(), move(), onHandleKey(), onPointerDown(), onPointerMove(), pageTop()

### Community 175 - "settings/page.tsx"
Cohesion: 0.67
Nodes (3): dynamic, SettingsPage(), resolveSettingsSection()

### Community 178 - "error-filters.tsx"
Cohesion: 0.18
Nodes (19): countOf(), dateValue(), ErrorFilters, ErrorFiltersProps, FilterMenu(), includes(), localDate(), SEVERITY_OPTIONS (+11 more)

### Community 179 - "shot.mjs"
Cohesion: 0.17
Nodes (9): args, logs, outDir, pending, routes, target, waitMs, widths (+1 more)

### Community 183 - "use-ai-workspace.tsx"
Cohesion: 0.10
Nodes (38): AiWorkspace, AiWorkspaceContext, ChatFailure, ChatPhase, ChatRequestError, INSIGHT_REQUEST_TEXT, insightToChatText(), newId() (+30 more)

### Community 185 - "queries/attempts.ts"
Cohesion: 0.08
Nodes (43): AddMockView(), AddRoute(), AddRouteInner(), CompareRoute(), HistoryRoute(), PerformanceRoute(), platformsOf(), useExamScope() (+35 more)

### Community 186 - "exams-panel.tsx"
Cohesion: 0.04
Nodes (73): CustomExamDialog(), save(), describeTier(), ExamRow(), ExamsPanel(), maxOf(), SourceSummary, StageSummary (+65 more)

### Community 188 - "PostgreSQL on Neon via Prisma"
Cohesion: 0.50
Nodes (4): Neon-managed auth schema, PostgreSQL on Neon via Prisma, Private-account migration (admin identity), ssc_insight application schema

### Community 190 - "ref_node_assert"
Cohesion: 0.03
Nodes (43): api(), full, ids, raw(), root, answer, composer, mock (+35 more)

### Community 193 - "chat-scroll.tsx"
Cohesion: 0.33
Nodes (7): ChatScroll(), distance(), onScroll(), release(), ChatScrollProps, subscribeReduced(), useReducedMotion()

### Community 194 - "queries/todos.ts"
Cohesion: 0.14
Nodes (16): dynamic, MyTasksPage(), MyTasksRoute(), CalendarRange, createTaskRequest(), deleteTaskRequest(), TODO_BOARD_PAGE_SIZE, todoCalendarQueryOptions() (+8 more)

### Community 195 - "error-log-route.tsx"
Cohesion: 0.24
Nodes (14): buildErrorLogUrl(), EMPTY_FILTERS, ErrorLogRoute(), dynamic, ErrorLogPage(), useBulkResolveErrors(), useDeleteError(), useErrorLogPage() (+6 more)

### Community 198 - "TextMorph"
Cohesion: 0.09
Nodes (36): DateLike, formatDate(), MONTHS, Parts, parts(), RelativeTime(), RelativeTimeProps, subscribeMounted() (+28 more)

### Community 200 - "message-edit.tsx"
Cohesion: 0.23
Nodes (12): CopyGlyph(), Leaving(), MessageEdit(), cancel(), morph(), send(), start(), MessageEditProps (+4 more)

### Community 202 - "check-contrast.ts"
Cohesion: 0.19
Nodes (12): culori@^4.0.2, culori, Block, CHART_TOKENS, contrast(), CSS_PATH, main(), parseBlocks() (+4 more)

### Community 203 - "(workspace)/layout.tsx"
Cohesion: 0.19
Nodes (13): dynamic, WorkspaceLayout(), GuardLedgerRow(), GuardNotice(), GuardNoticeProps, GuardRow, GuardTone, PrivateWorkspace() (+5 more)

### Community 204 - "monotoneSegments"
Cohesion: 0.47
Nodes (6): monotoneSegments(), r2(), paths(), prevPath(), x(), y()

### Community 208 - "status-view.tsx"
Cohesion: 0.12
Nodes (22): DEPENDENCY_LABEL, buildStatusRows(), OVERALL_LABEL, OVERALL_TONE, stat(), StatusView, StatusViewProps, API_SURFACES (+14 more)

### Community 210 - "thinking-indicator.tsx"
Cohesion: 0.23
Nodes (12): Elapsed(), formatElapsed(), IndicatorVariant, Mark(), subscribeReduced(), swap(), TENTHS, ThinkingIndicator() (+4 more)

### Community 211 - "plan-extraction.ts"
Cohesion: 0.11
Nodes (31): suspiciousReport(), blocker(), draftToItems(), foldTitle(), isoFrom(), isReady(), issue(), minutesFromClock() (+23 more)

### Community 212 - "provider.ts"
Cohesion: 0.07
Nodes (58): aiAborted(), AiBillability, aiEndpointError(), AiError, AiErrorCode, aiInvalidOutput(), aiModelError(), aiOutputIncomplete() (+50 more)

### Community 213 - "Ink Lantern Plate Artwork"
Cohesion: 0.17
Nodes (13): Ink Compass Still-Life Illustration, Ink Lantern Plate Artwork, Aspirant's Journey Metaphor, Glowing Red Paper Lantern, Sumi-e Ink Wash Style, Scholar Figure with Lantern, Ascending Stone Staircase, Summit Flag (+5 more)

### Community 218 - "view-model.ts"
Cohesion: 0.05
Nodes (73): DayLedger(), EmptyActions(), LoadLine(), DaySections(), AttemptEntryRow(), entryPlanRow(), PersonalEntryRow(), PlanEntryRow() (+65 more)

### Community 222 - "wallAt"
Cohesion: 0.43
Nodes (7): fmt(), fromWall(), fits(), off(), parseTimeRange(), at(), wallAt()

### Community 223 - "verify-backup-transfer.mjs"
Cohesion: 0.29
Nodes (8): api(), backup(), cookies, preview(), raw(), replace(), settings, user()

### Community 228 - "day-drawer.tsx"
Cohesion: 0.20
Nodes (6): DayDrawer(), DayLedgerProps, getServerSnapshot(), getSnapshot(), subscribe(), useIsMobile()

### Community 230 - "mcp-check.mjs"
Cohesion: 0.33
Nodes (3): base, names, token

### Community 231 - "ask-view.tsx"
Cohesion: 0.11
Nodes (23): MockToolPanel(), TodoToolPanel(), AppliedPlan, AskView(), changeMode(), requestModeChange(), ChatAttachment, ComposerMode (+15 more)

### Community 232 - "resp-probe.mjs"
Cohesion: 0.20
Nodes (9): args, evaluate(), pending, send(), target, url, wait, widths (+1 more)

### Community 238 - "notification-01.tsx"
Cohesion: 0.50
Nodes (4): attemptSchemaFor(pattern), domain.ts scoring and layout rules, Sectional SectionId model (Section III qualifying), Subject taxonomy (quant/reasoning/english/ga/computer)

### Community 256 - "format.ts"
Cohesion: 0.03
Nodes (126): blankTask(), PersonalTaskDrawer(), TaskEditorLoader(), EventDialog(), PlanDoneState(), RevFlag(), AiTaskDialog(), reallyClose() (+118 more)

### Community 269 - ".mcp.json"
Cohesion: 0.19
Nodes (13): AICANVAS_TOKEN, B2_APPLICATION_KEY, B2_APPLICATION_KEY_ID, npx, aicanvas, animateicons, backblaze-b2, hairline-ui (+5 more)

### Community 272 - "client-error-capture.ts"
Cohesion: 0.17
Nodes (11): ErrorBoundary, Props, State, captureClientError(), captureHandledError(), CLIENT_ERROR_BATCH_DELAY_MS, CLIENT_ERROR_BATCH_MAX, ClientErrorInput (+3 more)

### Community 291 - "api-client.ts"
Cohesion: 0.30
Nodes (6): NdjsonDecoder, parseToolEvent(), apiStream(), Envelope, readEnvelope(), StreamHandlers

### Community 319 - "workspace-command-palette.tsx"
Cohesion: 0.12
Nodes (22): CommandItem, ARROWS, isMac(), Kbd(), label(), spoken(), KbdProps, MAC (+14 more)

## Ambiguous Edges - Review These
- `Landing()` → `Ink Trend Brush Illustration`  [AMBIGUOUS]
  public/landing/ink-trend.png · relation: conceptually_related_to

## Knowledge Gaps
- **59 isolated node(s):** `RFC-3986`, `RFC-3986`, `RFC-9110`, `AICANVAS_TOKEN`, `B2_APPLICATION_KEY` (+54 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 2235 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **22 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `backup.ts`, `live-qr.tsx`, `dropdown-menu.tsx`, `calendar-view.tsx`, `NumberRoll`, `package.json`, `select.tsx`, `fluted-footer.tsx`, `security-panel.tsx`, `light-surface.tsx`, `useInteractionReducedMotion`, `istTodayIso`, `PlainIcon`, `trend-chart.tsx`, `empty-state.tsx`, `PlainIcon`, `toast-stack.tsx`, `thinking-trace.tsx`, `sign-in-form.tsx`, `Proxy`, `data-table.tsx`, `workspace-sidebar.tsx`, `Sheet`, `video-player.tsx`, `status-table.tsx`, `domain.ts`, `Chameleon Hideengine`, `filter-bar.tsx`, `fixtures.ts`, `shortDate`, `image-arrival.tsx`, `kind-buckets.ts`, `Skeleton`, `streaming-answer.tsx`, `TextMorph`, `require-user.ts`, `ImageViewer`, `scope-scenes.tsx`, `performance-view.tsx`, `components/not-found.tsx`, `workspace-chrome.tsx`, `date-picker.tsx`, `email-client.ts`, `index.tsx`, `compare-bars.tsx`, `ask-empty-state.tsx`, `AskMessage.tsx`, `TextMorph`, `clarifying-question.tsx`, `list-query.ts`, `threshold-line.tsx`, `error-log-table.tsx`, `files.ts`, `chat-history.tsx`, `ai-settings-form.tsx`, `Icon`, `format.ts`, `section-data.ts`, `approval-card.tsx`, `masonry-grid.tsx`, `liquid-tabs.tsx`, `api`, `result-editor.tsx`, `cn`, `compare-view.tsx`, `redesigned-sections.tsx`, `storage.tsx`, `donut-chart.tsx`, `usage-limits.tsx`, `prompt-composer.tsx`, `sign-in-form.tsx`, `plan.tsx`, `dropzone.tsx`, `lib/trash.ts`, `Handlers`, `pill-select.tsx`, `menu-list.tsx`, `Checkmark Circle`, `response-versions.tsx`, `command-palette.tsx`, `status/page.tsx`, `error-log-model.ts`, `hero.tsx`, `theme-toggle.tsx`, `forgot-password/page.tsx`, `time-brush.tsx`, `error-filters.tsx`, `use-ai-workspace.tsx`, `queries/attempts.ts`, `exams-panel.tsx`, `faces.tsx`, `chat-scroll.tsx`, `error-log-route.tsx`, `TextMorph`, `message-edit.tsx`, `(workspace)/layout.tsx`, `status-view.tsx`, `thinking-indicator.tsx`, `view-model.ts`, `day-drawer.tsx`, `ask-view.tsx`, `format.ts`, `client-error-capture.ts`, `workspace-command-palette.tsx`?**
  _High betweenness centrality (0.252) - this node is a cross-community bridge._
- **What connects `RFC-3986`, `RFC-3986`, `RFC-9110` to the rest of the system?**
  _59 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `lib/analytics.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06826241134751773 - nodes in this community are weakly interconnected._
- **Why does `next` connect `istTodayIso` to `cn`, `RequestError`, `calendar-view.tsx`, `sign-in-form.tsx`, `requireUser`, `package.json`, `sigv4-core.ts`, `lib/trash.ts`, `share-dialog.tsx`, `PlainIcon`, `ask/page.tsx`, `sign-in-form.tsx`, `forgot-password/page.tsx`, `workspace-sidebar.tsx`, `settings/page.tsx`, `react`, `queries/attempts.ts`, `fixtures.ts`, `proxy.ts`, `workspace-command-palette.tsx`, `require-user.ts`, `components/not-found.tsx`, `(workspace)/layout.tsx`, `workspace-chrome.tsx`, `index.tsx`, `view-model.ts`, `files.ts`, `ai-settings-form.tsx`, `ask-view.tsx`, `Icon`, `format.ts`, `api`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._
- **Should `backup.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.027189124350259896 - nodes in this community are weakly interconnected._
- **Why does `zod` connect `database` to `backup.ts`, `prompts.ts`, `database`, `ai-settings-form.tsx`, `exam-settings.ts`, `folders/route.ts`, `keys-core.ts`, `RequestError`, `plan-import/route.ts`, `calendar-view.tsx`, `sign-in-form.tsx`, `tools/plan.ts`, `package.json`, `lib/trash.ts`, `share-dialog.tsx`, `mcp.test.ts`, `coach/route.ts`, `domain.ts`, `ai/todos/route.ts`, `study-plan.test.ts`, `queries/attempts.ts`, `exams-panel.tsx`, `search-core.ts`, `audit.ts`, `require-user.ts`, `plan-extraction.ts`, `tools/analytics.ts`, `error-log-core.ts`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `Landing()` and `Ink Trend Brush Illustration`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
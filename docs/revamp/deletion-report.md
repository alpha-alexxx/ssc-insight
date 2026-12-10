# Deletion & Dependency Report (living document)

> Every removal candidate gets: evidence it is unused, replacement, references checked, risk, action.
> Nothing is deleted on name alone. Action values: `pending` → `migrated` / `removed` / `retained`.

## Candidates

| # | Item | Why obsolete | Evidence | Replacement | References checked | Risk | Action |
|---|---|---|---|---|---|---|---|
| 1 | `public/landing/ink-*.png` (6 files, ~4.9 MB) | Superseded by code-built mockups | `rg "ink-(hero-student|trend|hall|lantern|compass|books)" src/ tools/ scripts/ tests/` → 0 hits; only `graphify-out/` report artifacts mention them | none (mockups are code) | src, tools, scripts, tests, public refs, next.config | Low | pending |
| 2 | `lucide-react` dep | Icon facade uses 1 glyph (`LinkIcon`); 11 files leak it directly | `rg "from \"lucide-react\"" src/` → 12 files (11 leaks + facade) | `@animateicons/react` equivalents in facade | src, package.json | Medium (needs glyph parity check) | pending |
| 3 | `DuotoneIcon` / `DuotoneTile` + legacy tone aliases in `icon.tsx` | Self-declared "TEMPORARY" compat exports | comment in file says awaiting cleanup commit; callers TBD in P7 | `Icon` / `PlainIcon` | src | Medium | pending |
| 4 | `src/components/combobox.tsx` (1233 lines) | 1 consumer (`ai-settings-form.tsx`) | `rg "from \"@/components/combobox\"" src/` → 1 hit | `pill-select` or keep if the form genuinely needs it | src | Medium | pending |
| 5 | `src/components/multi-select.tsx` (301 lines) | 1 consumer (`scope-filters.tsx`) | `rg` → 1 hit | keep if genuinely used — 1 consumer is not dead code; classify as "retained" unless simplification is clean | src | Low | pending |
| 6 | `bun.lock` | Untracked sandbox artifact; npm is canonical (`package-lock.json` tracked, CI uses `npm ci`) | `git ls-files` does not include it | package-lock.json | git index, .gitignore | Low | pending (ensure ignored, never committed) |
| 7 | `tabs.tsx` vs `liquid-tabs.tsx` overlap | Two tab systems both live (2 + 3 importers) | import counts in audit §3 | both live — retain, document choice per surface | src | Low | pending (retain, document) |
| 8 | `@base-ui/react` dep | Single consumer (`ui/scroll-area.tsx`, 4 importers of the component) | audit §3 | native overflow + custom scrollbar already global | src | Medium | pending |
| 9 | `DESIGN.md` stale token sections | Documents retired data-palette/mira/sera/paper-ink/hex system | audit finding #4 | docs/design-system.md (P6) + refreshed DESIGN.md | docs | Low | pending (rewrite, not delete) |
| 10 | `tools/` lint warnings (14) | Pre-existing unused vars in probe scripts | baseline lint output | fix or ignore-with-comment | lint baseline | Low | pending (fix in P5 if trivial) |
| 11 | `skills/ai-news-collectors`, `skills/aminer-*` (old local deletions) | Harness-synced skills, not repo decisions | old sandbox working tree deleted them locally; GitHub state is canonical | n/a — do NOT delete repo-tracked skills without user instruction | git status on fresh clone is clean | n/a | retained (out of scope) |

## Removed during revamp

(none yet — filled by `chore(cleanup)` commits with evidence links back to rows above)

## Retained with justification

- `graphify-out/` — tracked knowledge-graph artifacts the repo's AGENTS.md workflow depends on.
- `skills/` directory — tracked by the repo's skills-lock system; managed by `npx skills`, not by this revamp (except P2 additions).
- `tools/` probe scripts — referenced by AGENTS.md QA commands.
- 25 historical migrations — operational history, never deleted.

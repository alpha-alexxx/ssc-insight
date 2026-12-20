---
title: Skills Registry
status: Active
phase-introduced: 1
last-updated: 2026-12-20
last-updated-in: 1a
related: [development/git-workflow.md]
---

# Skills Registry

Verification performed 2026-12-20 in `/home/z/my-project/ssc-insight` per the
programme's skill verification protocol: every source was checked for
existence, publisher, manifest (`SKILL.md`), suspicious content (credential
access, external script execution, global configuration changes), and
relevance to SSCINSIGHT before installation. Installation scope is project
(`.agents/skills/`, committed with the repository) — no global agent
configuration was modified.

| Skill | Source | Publisher | Version / revision | Status | Scope | Purpose | Phases | Verification | Limitations |
|---|---|---|---|---|---|---|---|---|---|
| `using-superpowers` | vendored in repo (upstream: `obra/superpowers`) | Jesse Vincent (obra) | repo snapshot | Available (pre-existing, reused) | Project | Structured engineering workflow discipline | All | Present in `.agents/skills/using-superpowers/`; not tracked in `skills-lock.json` (manually vendored upstream of this programme); reused instead of reinstalled to avoid duplicates | Unversioned snapshot; treat as advisory |
| `impeccable` | github.com/pbakaus/impeccable | pbakaus | tracked in `skills-lock.json` @ `pbakaus/impeccable` | Available (pre-existing, reused) | Project | Interface quality, visual critique, design-system discipline | 1, 3, 5–13 | Present in repo; lock entry verified; SKILL.md inspected (v4.7.0) | Guidance only; subordinate to project governance |
| `design-taste-frontend` | github.com/leonxlnx/taste-skill | leonxlnx | tracked in `skills-lock.json` | Available (pre-existing, reused) | Project | Anti-slop frontend art direction | 3, 5, 7–12 | Present in repo; lock entry verified; SKILL.md inspected (tasteskill v2) | Landing/marketing-leaning; workspace UI takes precedence per §9.1 |
| `frontend-design` | vendored in repo | (repo) | repo snapshot | Available (pre-existing, unused by programme) | Project | Distinctive visual design guidance | 3 | Present in `.agents/skills/frontend-design/`; not requested by the programme; retained, not removed | Not in the programme's skill matrix |
| `modern-web-guidance` | vendored in repo | (repo) | repo snapshot | Available (pre-existing, unused by programme) | Project | General web guidance | — | Present in repo | Not in the programme's skill matrix |
| `agent-browser` | vendored in repo | (repo) | repo snapshot | Available (pre-existing) | Project | Headless browser automation for visual verification | 3, 5, 13 | Present in repo | Used where browser verification is needed |
| `better-auth-best-practices` | github.com/better-auth/skills | Better Auth team | commit `20c9e88` (lock) | Installed 2026-12-20 | Project | Better Auth configuration, sessions, adapters | 1, 4, 6, 12, 13 | Source repo verified HTTP 200; SKILL.md inspected (192 lines); security scan clean | **The app uses Neon Auth (managed Better Auth), not local better-auth** — recommendations must be checked against `@neondatabase/auth` 0.7.0-beta |
| `improve-codebase-architecture` | github.com/mattpocock/skills | Matt Pocock | commit `6634aff` family (lock) | Installed 2026-12-20 | Project | Legacy code assessment, coupling/cohesion improvement | 1, 2, 4, 5, 13 | Source verified; SKILL.md inspected (71 lines); scan clean | Advisory; refactoring must be evidence-based |
| `codebase-design` | github.com/mattpocock/skills | Matt Pocock | commit `6634aff` family (lock) | Installed 2026-12-20 | Project | Module boundaries, feature organization | 1–12 | Source verified; SKILL.md inspected (114 lines); scan clean | Advisory |
| `vercel-react-best-practices` | github.com/vercel-labs/agent-skills | Vercel | lock entry | Installed 2026-12-20 | Project | React 19 / Next.js 16 performance and composition rules | 2–13 | Source verified; SKILL.md inspected (149 lines); scan clean | Verify rules against installed Next 16.4 / React 19.2 |
| `emil-design-eng` | github.com/emilkowalski/skills | Emil Kowalski | lock entry | Installed 2026-12-20 | Project | Micro-interactions, motion, easing, dialogs | 3, 5–13 | Source verified; SKILL.md inspected (678 lines); scan clean | Animations subordinate to §11.2 conventions |
| Vercel React Kit | `https://vercel-react-kit.surge.sh/` | unknown (registry page claims "shadcn-design-wg"-style catalog) | none | **Unverified — not installed** | — | Supplementary React guidance | 2, 4, 5, 13 | Registry serves an HTML catalog with 60 blueprint entries; no versioned, reviewable upstream repository could be identified; no RFC 8615 manifest at `/.well-known/agent-skills.json` (404 page) | Provenance unverifiable; per §2.2 "prefer a reviewable, versioned upstream repository" |
| shadcn Tokens UI | `https://shadcn-tokens-ui.surge.sh/` | claims "shadcn-design-wg", MIT | none pinned | **Unverified — not installed** | — | Token-based component guidance | 3, 5, 12 | Individual SKILL.md files retrievable and MIT-licensed, but the registry is an unversioned static catalog with no commit pinning and no identifiable canonical publisher | Same as above |
| Rust Axum Kit | `https://rust-axum-kit.surge.sh/` | unknown | none | **Unverified — not installed** | — | Rust/Axum backend guidance | 1, 4 (conditional) | Registry inspected; same provenance concerns | Also moot: ADR-0001 (Task 1e) defers any separate backend |

## Notes

1. **Duplicates avoided.** The repository already vendored `impeccable`,
   `design-taste-frontend`, and `using-superpowers` before this programme;
   they were reused rather than reinstalled. The `skills` CLI
   (`npx skills`, skills.sh) was verified to exist before use, and all
   installs used `--project -y` scope.
2. **Security inspection.** All five newly installed skills were scanned for
   credential access (`GH_TOKEN`, `AWS_SECRET`, `~/.ssh`, `.env` reads),
   piped-download execution (`curl | sh`), `sudo`, and global-config
   modification: none found. The CLI's own notice ("skills run with full
   agent permissions") is recorded here as a standing caution.
3. **Skill lock.** `skills-lock.json` (repo-root) tracks 70 skills from 14
   sources — 63 of them installed at some earlier point upstream and since
   removed from disk; only 11 skill directories exist in `.agents/skills/`.
   The lock file's extra entries are upstream history, not programme
   decisions, and were left untouched.
4. **Honesty clause.** No skill listed here has been *used* for
   implementation yet (Phase 1 is an audit phase); "Installed/Available"
   means verified present and inspected, not applied.

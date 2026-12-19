# Contributing to SSC Insight

Thanks for helping. This repo follows a strict verification culture — read
[`docs/engineering-playbook.md`](docs/engineering-playbook.md) for the full conventions; this file is
the short path to a merged PR.

## Setup

```bash
git clone https://github.com/alpha-alexxx/ssc-insight
cd ssc-insight
npm ci            # Node 22.20+ (see .nvmrc); postinstall runs prisma generate
cp .env.example .env   # fill in what you have; the doctor warns, never lies
npm run dev       # boots with env warnings in --warn-only mode
```

The database is Neon PostgreSQL (or any local Postgres with `DATABASE_DRIVER=pg`). Generation and
builds never contact Postgres, so a clean clone typechecks and builds without credentials.

## Before you commit

Pre-commit hooks (Husky + lint-staged) run ESLint and Prettier on staged files, and commitlint
validates the Conventional Commit subject. Manual gate before opening a PR:

```bash
npm run typecheck
npm run lint          # 0 errors required; warnings must not grow
npm run format:check
npm test              # all tests must pass
```

## Branch & commit style

- Branch from `main`: `feat/<topic>`, `fix/<topic>`, `docs/<topic>`, `chore/<topic>`.
- Conventional Commits (`feat(scope): ...`). Small, atomic commits; never mix mass formatting with
  functional changes.
- Never force-push shared branches; never commit `.env*` files, secrets, build output, or generated
  client code (`src/generated/`).

## Pull requests

Use the PR template (`.github/PULL_REQUEST_TEMPLATE.md`). A PR must state:

- What changed and why (link the issue/ADR when one exists).
- Verification actually run (commands + results — do not paste aspirational output).
- Doc updates when behavior or contracts changed. `AGENTS.md` and `CLAUDE.md` are mirrors and must
  be updated together.

## Testing conventions

- Tests live in `tests/` (contract + unit) and import through the `@/` alias; pure logic lives in
  `*-core.ts` twins so tests never touch I/O.
- Route hygiene (guards, loading/error siblings, colocation, naming) is enforced by tests — if your
  change makes one fail, the test is telling you about a real contract; update it deliberately in
  the same PR.
- Authenticated QA scripts (`scripts/verify-*.mjs`) need disposable session cookies and a disposable
  Neon branch — never production accounts.

## Design changes

Visible UI changes follow [`docs/design-workflow.md`](docs/design-workflow.md) (design review before
code, unless the change is inside an explicitly ordered scope — see the approval record in the
engineering playbook §9).

## Security

Report sensitive issues privately to the repository owner — do not open a public issue with
reproducers, credentials, or signed URLs.

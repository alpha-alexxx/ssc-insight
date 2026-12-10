# ADR 001 — Turbopack as the bundler

**Status:** Accepted (retroactive record; the change landed in `4e1ca57` "Remove webpack from package.json for faster build")

## Context

Next.js 16 defaults to Turbopack for both `next dev` and `next build`. This repo carried explicit
`--webpack` flags (a legacy of earlier Next 16 canary issues), documented in AGENTS.md/CLAUDE.md as
"intentionally webpack, not Turbopack". The flags were removed to cut build times; the docs stayed
stale until the 2026-12-10 revamp audit flagged the mismatch.

## Decision

Use Next's default **Turbopack** for dev and build. No bundler flags in `package.json`. The
`serverExternalPackages` list (`unpdf`, `mammoth`, `read-excel-file`) is the escape hatch for
Node-only parsers and works under Turbopack.

## Consequences

- Faster builds (30s compile on this repo's size in the 2026-12-10 baseline).
- Docs must say Turbopack (fixed in AGENTS.md + CLAUDE.md mirrors, 2026-12-10).
- If a Turbopack incompatibility appears, the fallback is re-adding `--webpack` to the specific
  script — a one-line, reversible change — and updating both doc mirrors in the same commit.

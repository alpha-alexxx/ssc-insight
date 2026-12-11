## What

<!-- What changed and why. Link issues/ADRs where relevant. -->

## Verification run

<!-- The exact commands you ran and their actual results, e.g.

- `npm run typecheck` — pass
- `npm run lint` — 0 errors, N warnings (unchanged)
- `npm test` — 1024/1024
- `npm run build` — pass

Do not paste output you did not generate. -->

## Docs & contracts

- [ ] `AGENTS.md` + `CLAUDE.md` updated together if invariants changed
- [ ] `.env.example` + `src/lib/env-core.ts` + `tests/env.test.ts` updated together if env changed
- [ ] Route/styling/token contracts (tests) updated deliberately, not silenced

## Checklist

- [ ] No secrets, `.env*`, build output, or `src/generated/` in the diff
- [ ] No mass formatting mixed with functional changes
- [ ] New UI has states (empty/loading/error/disabled) and a story where a covered primitive changed

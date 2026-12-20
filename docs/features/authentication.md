---
title: Authentication
status: Active
phase-introduced: 6
last-updated: 2026-12-20
last-updated-in: 6c
related: [../architecture/security-model.md, ../architecture/decisions/adr-3-keep-neon-auth.md]
---

# Authentication — Feature Documentation

Provider: **Neon Auth** (managed Better Auth) — ADR-3. This file documents
the verified journeys and the obligations that apply when touching auth.

## Verified journeys (Phase 6 audit)

| Journey                         | Route                | Implementation                                                                                                                  | Verified by                             |
| ------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Sign in (Google)                | `/sign-in`           | `google-sign-in-button.tsx` → SDK OAuth                                                                                         | surface-contract tests                  |
| Sign in (email + password)      | `/sign-in`           | `sign-in-form.tsx` (RHF + zod)                                                                                                  | surface-contract + email-contract tests |
| Sign in (one-time emailed code) | `/sign-in`           | `otp-rail.tsx` (single real field, status-driven)                                                                               | surface-contract tests                  |
| Two-factor (TOTP)               | `/sign-in`           | 2FA challenge step in the account sweep                                                                                         | surface-contract tests                  |
| Sign up                         | `/sign-up`           | `sign-up-form.tsx`; verification required before workspace access (`verifiedUser()` rejects unverified → AUTH_EMAIL_UNVERIFIED) | session-policy tests                    |
| Forgot password                 | `/forgot-password`   | `forgot-form.tsx`; captures the code, never claims it was verified (honest copy, tested)                                        | surface-contract tests                  |
| Already signed in               | all three auth pages | server-side `redirect("/dashboard")`                                                                                            | verified in code by Phase 6 audit       |
| Sign out                        | workspace header     | SDK sign-out → emits `ssc:session-ended` → **entire TanStack cache cleared** (identity-change isolation)                        | query-provider tests                    |
| Session resolution              | every API route      | `requireUser()` with `disableCookieCache` → typed 401/503                                                                       | session-guard tests (5)                 |

## Architecture facts

- `/api/auth/[...path]` proxies to the managed service; unsafe methods get
  an Origin rewrite (`withServiceOrigin`) so per-branch preview URLs work;
  all answers `private, no-store`; failures → 503 AUTH_UNAVAILABLE.
- The edge proxy (`src/proxy.ts`) guards workspace paths; `/sign-in`,
  `/sign-up`, `/forgot-password`, `/` and `/maintenance` stay public.
  `requireUser()` in the workspace layout is the second line of defense.
- Dev bypass (`DEV_AUTH_BYPASS`, local only, inert in production builds)
  signs in as `local-dev-user` (or `DEV_AUTH_USER_ID`).
- Auth cookies are SDK-minted: `httpOnly`, `secure`, `sameSite=lax`.
- Accessibility: auth surfaces are token-coloured and reduced-motion aware;
  errors are announced (`auth-error-announcer.tsx`); loading states exist
  per route (`loading.tsx` + `auth-loading`).

## Honest-copy rules (tested)

The sign-in copy must not claim capabilities the provider has not enabled —
a method the project has not configured fails with an honest "not enabled"
message (surface-contract: "the auth copy stays honest about what the
provider does", "the code rail … no invented channels"). Preserve this
when editing auth copy.

## What was NOT changed (and why)

No auth code was modified in Phase 6: the audited implementation already
satisfies every programme requirement (journeys, cache isolation, honest
copy, accessibility, second-line defense). Per the engineering priorities,
churn without a gap to close is regression risk with no benefit. The
`better-auth-best-practices` skill's local-adapter guidance does not apply
to the managed service (ADR-3 limitation, skills-registry).

## Live-service verification (blocked, recorded)

Exercising real Google OAuth / email delivery / TOTP against the hosted
service requires production credentials not present in this sandbox. The
logic-level behavior is fully covered by the 51 auth-related tests above;
live-journey E2E is a Phase 13/14 checklist item for an environment with
staging credentials.

## Obligations

1. Never bypass `verifiedUser()` or weaken the unverified-account reject.
2. Any new auth surface keeps: honest copy, reduced-motion, announced
   errors, `no-store` answers.
3. Sign-out must keep clearing the entire query cache.
4. Auth changes update this file and security-model.md together.

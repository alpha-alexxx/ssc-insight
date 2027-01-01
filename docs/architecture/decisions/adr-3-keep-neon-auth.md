# ADR-3: Keep Neon Auth; do not add local better-auth

- Status: Superseded (2027-01-01) by the self-hosted Better Auth migration
- Superseded-by: [docs/auth-migration.md](../../auth-migration.md)
- Date: 2026-12-20
- Phase / Task: Phase 1 / Task 1e

> **Historical record.** This ADR documents the Phase 1 decision to keep the
> managed Neon Auth service. The programme later authorized and completed a
> migration to self-hosted Better Auth (`better-auth` 1.7.32 on the app-owned
> `ssc_insight` schema); the decision below is superseded. Current behaviour
> lives in [security-model.md](../security-model.md) and
> [authentication.md](../../features/authentication.md), and the cutover is
> run in [docs/auth-migration.md](../../auth-migration.md). The text below is
> kept unchanged as the historical rationale.

## Context

The programme prefers Better Auth as the authentication foundation. The
audit found the app uses **Neon Auth** (`@neondatabase/auth` 0.7.0-beta) —
a _managed Better Auth-based service_: sessions, email/password, Google OTP,
one-time emailed codes and TOTP 2FA are provided by the hosted service and
proxied through `src/app/api/auth/[...path]/route.ts` with an Origin
rewrite; the client proxies through `/api/auth/*`. A dev bypass exists for
local development. There is no local `better-auth` package.

## Problem

Decide whether to migrate to a self-hosted Better Auth instance or keep the
managed service.

## Constraints and Priorities

- Never invalidate existing accounts or credentials without a documented
  migration strategy and approval (programme §8.1).
- Authentication is security-critical: correctness and user-data integrity
  outrank stack preference.
- The programme's `better-auth-best-practices` skill is advisory and cannot
  override project decisions (§1.3).

## Alternatives Considered

| Option                             | Advantages                                                                             | Disadvantages                                                                                                                                           | Decision  |
| ---------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Keep Neon Auth                     | Existing accounts untouched; managed sessions/2FA/email; already integrated and tested | Beta pin (TD-003); vendor coupling; skill guidance must be translated to the managed surface                                                            | ✅ Chosen |
| Migrate to self-hosted better-auth | Full control; matches skill guidance directly                                          | Requires credential/session migration for all users; new secret management; re-verification of every auth journey; high risk for zero user-visible gain | Rejected  |
| Add better-auth alongside          | —                                                                                      | Two auth systems = duplicated responsibility; violates §1.2                                                                                             | Rejected  |

## Decision

Keep Neon Auth. Do **not** install `better-auth`. The programme's Phase 6
(authentication) verifies and hardens the _existing_ journeys (sign-in,
sign-up, forgot-password, 2FA, sessions, sign-out cache clearing) against
the managed service's documented API, using the
`better-auth-best-practices` skill only where its guidance maps onto the
managed surface.

## Consequences

### Positive

- Zero account-migration risk.
- Managed service handles email delivery, OAuth clients, 2FA plugin.

### Negative

- Beta dependency pin must be watched (TD-003); a stable-release upgrade or
  breaking change requires a superseding ADR.
- Some skill guidance (local adapter setup) does not apply.

### Follow-up Work

- Phase 6: verify email-verification and password-reset journeys in an
  approved test environment; record any externally blocked checks honestly.

## Verification

Audit §2.5; `src/features/auth/*`; `src/app/api/auth/[...path]/route.ts`;
`docs/security.md`.

## References

- Neon Auth docs (managed Better Auth)
- Skills registry entry for `better-auth-best-practices` (limitations noted)

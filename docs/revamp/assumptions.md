# Assumptions & Blocked Items (living document)

> **Update (2027-01-01).** B5 is superseded: the self-hosted Better Auth
> migration has been implemented (ADR-3 superseded; see
> [docs/auth-migration.md](../auth-migration.md)). Historical rows below are
> kept as recorded at the time.

## Assumptions (documented, non-blocking decisions)

1. **Sandbox DB**: Neon is unreachable from this sandbox. Local verification runs the app with
   `DEV_AUTH_BYPASS=true` and an unconfigured/placeholder `DATABASE_URL`; DB-dependent surfaces
   degrade to their designed error/empty states (the app is built degrade-first — verified in audit §3.3).
   The production build does not contact Postgres (prisma.config.ts placeholder). If a local Postgres
   becomes available, the `DATABASE_DRIVER=pg` recipe is the documented path.
2. **No second database invented**: Phase 9 documents capability; the product has exactly one DB and
   no feature demands a second. Adding one without a driver would violate the "simple architecture" rule.
3. **MCP verification depth**: MCP servers configured in `.mcp.json` are verified by direct protocol
   handshakes from this sandbox (HTTP for hairline-ui; stdio spawn for the npx servers). The running
   agent session cannot hot-attach MCP servers — verification is via explicit client calls, which is
   recorded honestly in the final report.
4. **Skills installs** land in the repo's existing `skills/` + `skills-lock.json` system. Failures are
   recorded verbatim; nothing is marked installed unless the command succeeded.
5. **`bun.lock`** is sandbox residue (untracked). npm stays the package manager per CI + lockfile.
6. **Commit messages** use Conventional Commits (matches repo history).
7. **Styling scope**: the six-palette OKLCH system stays as the semantic layer; P6 adds the missing
   primitive/component layers and fixes dangling references. No palette value changes without cause.
8. **Landing content**: existing copy/mockups are the "actual content" — no invented metrics, logos,
   or testimonials. Improvements are hierarchy/density/accessibility, not new claims.
9. **Phase 12 ssc-insight note**: the task says "ssc-insight contains the only confirmed intentional
   existing styles" — in this repo that maps to the current `globals.css` token system, which IS the
   live intentional system (audit §3.2). It is migrated/extended, not removed.

## Blocked items

| #   | Item                                                  | Blocker                                                                                                                                         | Workaround                                                                                                 |
| --- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| B1  | Real Backblaze B2 upload/delete against a test bucket | No B2 credentials in sandbox (correctly absent)                                                                                                 | Unit/contract tests + documented integration runbook; no fabricated results                                |
| B2  | Live Neon DB verification (migrations, deep health)   | No Neon access from sandbox                                                                                                                     | `prisma migrate diff`/`prisma validate` offline checks; CI covers build; documented manual step            |
| B3  | Upstash rate-limit L2 live verification               | No Upstash credentials                                                                                                                          | L1 in-memory path is fully testable; L2 contract tests exist                                               |
| B4  | Storybook interaction/screenshot CI artifacts         | CI runner not available from sandbox                                                                                                            | Local `build-storybook` verification; workflow file added for GitHub                                       |
| B5  | Better Auth migration                                 | ~~N/A — app uses Neon Auth (better-auth wire) already~~ → **Completed 2027-01-01**: self-hosted Better Auth on `ssc_insight` (ADR-3 superseded) | Superseded; the one-time identity import and cutover are in [docs/auth-migration.md](../auth-migration.md) |

-- Remote MCP access tokens.
--
-- `/api/mcp` is the only API surface a non-browser caller reaches, so the Neon
-- Auth cookie cannot authorise it. A personal token does, and this table is the
-- whole record of one:
--
--   * `tokenHash` is a SHA-256 digest, never the secret. The plaintext is
--     returned once by the create route and is unrecoverable afterwards, so a
--     database leak cannot be replayed against the API.
--   * `hint` keeps the last four characters only — enough to tell two tokens
--     apart in Settings, useless as a credential.
--   * `scope` is the first control layer: a `read` token never reaches a write
--     tool, enforced in code before the handler runs.
--   * `revokedAt` is soft. An audit line written months ago still resolves to a
--     real row, and revoking is one UPDATE that can be reasoned about.
--
-- Purely additive: one enum, one table and its indexes. No existing column or
-- row is touched, so an app rollback leaves this table as dead data the
-- previous code never queries.

BEGIN;

CREATE TYPE "ssc_insight"."McpTokenScope" AS ENUM ('read', 'write');

CREATE TABLE "ssc_insight"."McpToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "hint" VARCHAR(8) NOT NULL,
    "scope" "ssc_insight"."McpTokenScope" NOT NULL DEFAULT 'read',
    "lastUsedAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "expiresAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "McpToken_pkey" PRIMARY KEY ("id")
);

-- The sole lookup path: one presented secret resolves at most one row.
CREATE UNIQUE INDEX "McpToken_tokenHash_key"
    ON "ssc_insight"."McpToken"("tokenHash");

-- The owner's token list and the live-token count behind the cap.
CREATE INDEX "McpToken_userId_revokedAt_idx"
    ON "ssc_insight"."McpToken"("userId", "revokedAt");

COMMIT;

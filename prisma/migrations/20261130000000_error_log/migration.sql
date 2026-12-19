-- Error log: a per-account diagnostics ledger for server, API and client
-- failures. Purely additive — a new table, no existing column is touched, so an
-- app rollback after this migration keeps working unchanged.
--
-- Grouping is the point: one row per (owner, signature). A repeat increments
-- "occurrenceCount" instead of inserting, so the log lists distinct faults and
-- how often each happened.
--
-- Retention: a daily cron purges RESOLVED rows whose "resolvedAt" is older than
-- 90 days. Unresolved rows are kept indefinitely on purpose, so a fault nobody
-- has looked at can never silently disappear.

BEGIN;

CREATE TABLE "ssc_insight"."ErrorLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" VARCHAR(40) NOT NULL,
    "severity" VARCHAR(20) NOT NULL,
    "code" VARCHAR(64),
    "message" TEXT NOT NULL,
    "stackTrace" TEXT,
    "requestPath" VARCHAR(500),
    "requestMethod" VARCHAR(10),
    "userAgent" VARCHAR(500),
    "fingerprint" VARCHAR(64) NOT NULL,
    "occurrenceCount" INTEGER NOT NULL DEFAULT 1,
    "firstSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMPTZ(3) NOT NULL,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "resolvedAt" TIMESTAMPTZ(3),
    "resolvedBy" VARCHAR(40),

    CONSTRAINT "ErrorLog_pkey" PRIMARY KEY ("id")
);

-- The grouping identity: one row per fault per account.
CREATE UNIQUE INDEX "ErrorLog_userId_fingerprint_key"
    ON "ssc_insight"."ErrorLog"("userId", "fingerprint");

-- Default list order.
CREATE INDEX "ErrorLog_userId_lastSeenAt_idx"
    ON "ssc_insight"."ErrorLog"("userId", "lastSeenAt");

-- Type / severity filter chips.
CREATE INDEX "ErrorLog_userId_type_severity_idx"
    ON "ssc_insight"."ErrorLog"("userId", "type", "severity");

-- The unresolved-only view.
CREATE INDEX "ErrorLog_userId_resolved_lastSeenAt_idx"
    ON "ssc_insight"."ErrorLog"("userId", "resolved", "lastSeenAt");

-- The retention sweep scans by resolved + resolvedAt.
CREATE INDEX "ErrorLog_resolved_resolvedAt_idx"
    ON "ssc_insight"."ErrorLog"("resolved", "resolvedAt");

COMMIT;

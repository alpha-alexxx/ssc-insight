-- API status history: one daily aggregate per (account, route, IST day).
--
-- Purely additive — a new table, no existing column is touched, so an app
-- rollback after this migration keeps working unchanged.
--
-- Why an aggregate and not a per-check log: the /status panel draws ninety days
-- a route, so a row per check would grow by (routes × checks) and answer no
-- question the aggregate cannot. One row per day is incremented by the sweep in
-- a single transaction, and the sweep prunes days past the retention window, so
-- the table is bounded by routes × 90 without needing a cron of its own.

BEGIN;

CREATE TABLE "ssc_insight"."ApiCheckDay" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "routeKey" VARCHAR(120) NOT NULL,
    "day" VARCHAR(10) NOT NULL,
    "checks" INTEGER NOT NULL DEFAULT 0,
    "ok" INTEGER NOT NULL DEFAULT 0,
    "degraded" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "lastStatus" VARCHAR(20) NOT NULL,
    "lastNote" VARCHAR(300),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ApiCheckDay_pkey" PRIMARY KEY ("id")
);

-- The upsert identity: one row per route per day per account.
CREATE UNIQUE INDEX "ApiCheckDay_userId_routeKey_day_key"
    ON "ssc_insight"."ApiCheckDay"("userId", "routeKey", "day");

-- The history read — one account, a window of days.
CREATE INDEX "ApiCheckDay_userId_day_idx"
    ON "ssc_insight"."ApiCheckDay"("userId", "day");

COMMIT;

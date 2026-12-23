-- Account-synced appearance preferences: palette, surface appearance,
-- density and light/system/dark mode, one row per account.
--
-- Purely additive — a new table, no existing column is touched, so an app
-- rollback after this migration keeps working unchanged.
--
-- Absence of a row is meaningful: it means this account has never chosen an
-- appearance, so the workspace adopts the device's current choice on the
-- first load instead of resetting it. The API validates every write and the
-- read path normalizes stored values, so a bad value falls back per axis.

BEGIN;

CREATE TABLE "ssc_insight"."UserAppearance" (
    "userId" TEXT NOT NULL,
    "theme" VARCHAR(24) NOT NULL DEFAULT 'graphite',
    "appearance" VARCHAR(24) NOT NULL DEFAULT 'flat',
    "density" VARCHAR(16) NOT NULL DEFAULT 'compact',
    "mode" VARCHAR(16) NOT NULL DEFAULT 'system',
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "UserAppearance_pkey" PRIMARY KEY ("userId")
);

COMMIT;

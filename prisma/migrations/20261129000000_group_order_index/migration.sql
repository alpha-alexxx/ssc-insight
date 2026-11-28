-- Persisted group ordering for the /my-tasks group manager. Additive only:
-- every existing row defaults to 0, which keeps the previous createdAt order
-- intact, so an app rollback after this migration keeps working unchanged.

BEGIN;

ALTER TABLE "ssc_insight"."TodoGroup"
  ADD COLUMN "orderIndex" INTEGER NOT NULL DEFAULT 0;

COMMIT;

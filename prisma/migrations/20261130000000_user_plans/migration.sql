-- User plans: the calendar's fourth kind of record.
--
-- A StudyPlan is a user-authored or imported multi-day schedule that owns
-- dated PlanItems. It is NOT the built-in 50-day plan (static source data in
-- src/data/study-plan.json, whose progress lives in PlanTaskProgress) and NOT
-- a PersonalTask. Additive only: no existing table changes, so an app rollback
-- after this migration keeps working unchanged.

-- Document → plan-draft extraction (/api/ai/plan-import) needs its own quota
-- bucket in the AiUsage ledger. IF NOT EXISTS keeps the statement idempotent,
-- matching the 20261119000000_ai_protocols precedent.
ALTER TYPE "ssc_insight"."AiFeature" ADD VALUE IF NOT EXISTS 'plan';

CREATE TABLE "ssc_insight"."StudyPlan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "notes" VARCHAR(2000),
    "source" VARCHAR(20) NOT NULL DEFAULT 'manual',
    "sourceLabel" VARCHAR(200),
    "startDate" VARCHAR(10) NOT NULL,
    "endDate" VARCHAR(10) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudyPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ssc_insight"."PlanItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "date" VARCHAR(10) NOT NULL,
    "startMinute" INTEGER,
    "durationMinutes" INTEGER,
    "title" VARCHAR(200) NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "subject" VARCHAR(20),
    "url" VARCHAR(2048),
    "notes" VARCHAR(2000),
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StudyPlan_userId_deletedAt_idx" ON "ssc_insight"."StudyPlan"("userId", "deletedAt");

CREATE INDEX "PlanItem_userId_date_idx" ON "ssc_insight"."PlanItem"("userId", "date");
CREATE INDEX "PlanItem_planId_date_idx" ON "ssc_insight"."PlanItem"("planId", "date");

ALTER TABLE "ssc_insight"."PlanItem"
  ADD CONSTRAINT "PlanItem_planId_fkey"
  FOREIGN KEY ("planId") REFERENCES "ssc_insight"."StudyPlan"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

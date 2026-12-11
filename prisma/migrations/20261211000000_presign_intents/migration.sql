-- Presign intents: the ledger that lets the storage-cleanup cron reap objects
-- whose upload was abandoned between the PUT and the claim (ADR-004).
--
-- Additive only — no existing table changes — so an app rollback after this
-- migration keeps working. Rows are tiny and short-lived: one per large
-- upload, deleted by the reaper once past their TTL (or marked completed at
-- claim time). Nothing here holds bytes; the bucket does.

CREATE TABLE "ssc_insight"."CloudFileUploadIntent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "objectKey" VARCHAR(200) NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "completedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CloudFileUploadIntent_pkey" PRIMARY KEY ("id")
);

-- The reaper's query: pending intents past their TTL.
CREATE INDEX "CloudFileUploadIntent_completedAt_expiresAt_idx" ON "ssc_insight"."CloudFileUploadIntent"("completedAt", "expiresAt");

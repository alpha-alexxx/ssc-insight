-- Cloud storage: an S3-compatible bucket (Backblaze B2 by default) indexed by
-- one row per owner-unique object.
--
-- Additive only — no existing table changes — so an app rollback after this
-- migration keeps working. Nothing here holds bytes: the bucket does, and this
-- table is the index, the quota ledger and the retention clock.

CREATE TYPE "ssc_insight"."CloudFileSource" AS ENUM ('chat', 'schedule');

CREATE TYPE "ssc_insight"."CloudFileExtraction" AS ENUM ('not_applicable', 'pending', 'extracted', 'failed');

CREATE TABLE "ssc_insight"."CloudFile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "objectKey" VARCHAR(200) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "contentType" VARCHAR(120) NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "source" "ssc_insight"."CloudFileSource" NOT NULL DEFAULT 'chat',
    "extractionState" "ssc_insight"."CloudFileExtraction" NOT NULL DEFAULT 'not_applicable',
    "deleteAfter" TIMESTAMPTZ(3),
    "deletedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CloudFile_pkey" PRIMARY KEY ("id")
);

-- Dedupe is per owner: the same bytes uploaded by two accounts are two rows
-- (and two objects), because deleting one must never affect the other.
CREATE UNIQUE INDEX "CloudFile_userId_sha256_key" ON "ssc_insight"."CloudFile"("userId", "sha256");

-- The library listing: one owner's live files, newest first.
CREATE INDEX "CloudFile_userId_deletedAt_createdAt_idx" ON "ssc_insight"."CloudFile"("userId", "deletedAt", "createdAt");

-- The source filter next to the search box.
CREATE INDEX "CloudFile_userId_source_idx" ON "ssc_insight"."CloudFile"("userId", "source");

-- The daily sweep: only rows with an expiry are ever candidates.
CREATE INDEX "CloudFile_deleteAfter_idx" ON "ssc_insight"."CloudFile"("deleteAfter");

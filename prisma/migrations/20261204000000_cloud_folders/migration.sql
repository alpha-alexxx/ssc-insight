-- A virtual folder tree for cloud storage.
--
-- Folders live ONLY in this table. Bucket keys stay flat
-- (`v1/<hash of userId>/<uuid>`), so moving a file or a folder is a single
-- UPDATE rather than a copy+delete, and dedupe (`CloudFile` userId+sha256),
-- quota, `deleteAfter`, the storage sweep, presign/complete and the
-- server-issued key-prefix check all keep working untouched. A bucket listing
-- can never disagree with the tree because the tree is the only structure.
--
-- Additive and rollback-readable: one new table, one nullable column, no row
-- rewritten and no existing value changed. An app rollback leaves `folderId`
-- as dead data that the previous code simply never reads.

CREATE TABLE "ssc_insight"."CloudFolder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "parentId" TEXT,
    "deletedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CloudFolder_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "ssc_insight"."CloudFolder"
    ADD CONSTRAINT "CloudFolder_parentId_fkey"
    FOREIGN KEY ("parentId") REFERENCES "ssc_insight"."CloudFolder"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ssc_insight"."CloudFile" ADD COLUMN "folderId" TEXT;

ALTER TABLE "ssc_insight"."CloudFile"
    ADD CONSTRAINT "CloudFile_folderId_fkey"
    FOREIGN KEY ("folderId") REFERENCES "ssc_insight"."CloudFolder"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

-- The level listing (breadcrumb children) and the account-wide tree read.
CREATE INDEX "CloudFolder_userId_parentId_deletedAt_idx"
    ON "ssc_insight"."CloudFolder"("userId", "parentId", "deletedAt");
CREATE INDEX "CloudFolder_userId_deletedAt_idx"
    ON "ssc_insight"."CloudFolder"("userId", "deletedAt");

-- One folder's contents, newest first.
CREATE INDEX "CloudFile_userId_folderId_deletedAt_createdAt_idx"
    ON "ssc_insight"."CloudFile"("userId", "folderId", "deletedAt", "createdAt");

-- A name is unique per level, case-insensitively, among LIVE rows.
--
-- A plain UNIQUE ("userId", "parentId", "name") would silently allow duplicate
-- roots: SQL treats every NULL as distinct, so "Notes" could sit twice in the
-- root. Two partial indexes close that: one for named parents, one for the
-- root, where the level key is the owner alone.
CREATE UNIQUE INDEX "CloudFolder_level_name_key"
    ON "ssc_insight"."CloudFolder"("userId", "parentId", lower("name"))
    WHERE "parentId" IS NOT NULL AND "deletedAt" IS NULL;

CREATE UNIQUE INDEX "CloudFolder_root_name_key"
    ON "ssc_insight"."CloudFolder"("userId", lower("name"))
    WHERE "parentId" IS NULL AND "deletedAt" IS NULL;

-- Public view links for cloud files.
--
-- One link per file: the UNIQUE on "fileId" makes "share", "is it shared?" and
-- "revoke" single-row operations instead of list management, and guarantees a
-- re-share cannot leave an old token alive beside a new one.
--
-- `token` is random and opaque — never the file id, the sha256 or the object
-- key — so a link can be pasted into a chat without disclosing anything about
-- the account. Possession of the token is the whole authorisation for reading
-- one object; nothing here grants write access.
--
-- `userId` is denormalised so a public read resolves ownership without joining
-- through the file, and so an account-wide revoke is one UPDATE.
--
-- Purely additive: one new table and its indexes, no existing column or row is
-- touched. An app rollback leaves the table as dead data the previous code never
-- queries, and the cascade below only fires on a delete the old code performs
-- exactly as before.

BEGIN;

CREATE TABLE "ssc_insight"."CloudShare" (
    "id" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token" VARCHAR(64) NOT NULL,
    "expiresAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CloudShare_pkey" PRIMARY KEY ("id")
);

-- Deleting a file deletes its link: a share can never outlive its bytes.
ALTER TABLE "ssc_insight"."CloudShare"
    ADD CONSTRAINT "CloudShare_fileId_fkey"
    FOREIGN KEY ("fileId") REFERENCES "ssc_insight"."CloudFile"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- The public read: one token resolves one row.
CREATE UNIQUE INDEX "CloudShare_token_key"
    ON "ssc_insight"."CloudShare"("token");

-- One live link per file.
CREATE UNIQUE INDEX "CloudShare_fileId_key"
    ON "ssc_insight"."CloudShare"("fileId");

-- The owner's revoke-all and the "is anything shared" read.
CREATE INDEX "CloudShare_userId_idx"
    ON "ssc_insight"."CloudShare"("userId");

-- Expiry housekeeping (and the cron's chance to prune dead links).
CREATE INDEX "CloudShare_expiresAt_idx"
    ON "ssc_insight"."CloudShare"("expiresAt");

COMMIT;

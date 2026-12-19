-- Additive: existing ciphertext and owner records remain intact.
ALTER TABLE "ssc_insight"."JournalEntry" ADD COLUMN "collectionId" TEXT NOT NULL DEFAULT 'personal';
DROP INDEX "ssc_insight"."JournalEntry_userId_date_key";
CREATE UNIQUE INDEX "JournalEntry_userId_collectionId_date_key" ON "ssc_insight"."JournalEntry"("userId", "collectionId", "date");
ALTER TABLE "ssc_insight"."JournalCapsule" ADD COLUMN "titleCiphertext" TEXT, ADD COLUMN "portableId" TEXT;
DROP INDEX "ssc_insight"."JournalCapsule_userId_date_key";
CREATE UNIQUE INDEX "JournalCapsule_userId_portableId_key" ON "ssc_insight"."JournalCapsule"("userId", "portableId");
CREATE TABLE "ssc_insight"."JournalCollection" ("id" TEXT NOT NULL, "userId" TEXT NOT NULL, "ciphertext" TEXT NOT NULL, "archivedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "JournalCollection_pkey" PRIMARY KEY ("userId", "id"));
CREATE TABLE "ssc_insight"."JournalCheckin" ("id" TEXT NOT NULL, "userId" TEXT NOT NULL, "date" VARCHAR(10) NOT NULL, "ciphertext" TEXT NOT NULL, "version" INTEGER NOT NULL DEFAULT 1, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "JournalCheckin_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "JournalCheckin_userId_date_key" ON "ssc_insight"."JournalCheckin"("userId", "date");
CREATE INDEX "JournalCheckin_userId_date_idx" ON "ssc_insight"."JournalCheckin"("userId", "date");

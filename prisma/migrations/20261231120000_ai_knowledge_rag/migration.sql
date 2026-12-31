-- AlterEnum
ALTER TYPE "ssc_insight"."AiFeature" ADD VALUE IF NOT EXISTS 'embedding';

-- AlterTable
ALTER TABLE "ssc_insight"."AiCredential" ADD COLUMN     "embeddingModel" VARCHAR(120);

-- CreateTable
CREATE TABLE "ssc_insight"."AiKnowledgeSource" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" VARCHAR(24) NOT NULL,
    "sourceId" VARCHAR(200) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "status" VARCHAR(16) NOT NULL DEFAULT 'pending',
    "checksum" VARCHAR(64),
    "errorCode" VARCHAR(64),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AiKnowledgeSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ssc_insight"."AiKnowledgeChunk" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "tokenCount" INTEGER NOT NULL,
    "embedding" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiKnowledgeChunk_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiKnowledgeSource_userId_status_idx" ON "ssc_insight"."AiKnowledgeSource"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AiKnowledgeSource_userId_kind_sourceId_key" ON "ssc_insight"."AiKnowledgeSource"("userId", "kind", "sourceId");

-- CreateIndex
CREATE INDEX "AiKnowledgeChunk_userId_sourceId_idx" ON "ssc_insight"."AiKnowledgeChunk"("userId", "sourceId");

-- AddForeignKey
ALTER TABLE "ssc_insight"."AiKnowledgeChunk" ADD CONSTRAINT "AiKnowledgeChunk_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "ssc_insight"."AiKnowledgeSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- CreateEnum
CREATE TYPE "ssc_insight"."AiRunStatus" AS ENUM ('queued', 'running', 'completed', 'failed', 'cancelled', 'expired');

-- CreateTable
CREATE TABLE "ssc_insight"."AiRun" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "feature" "ssc_insight"."AiFeature" NOT NULL,
    "status" "ssc_insight"."AiRunStatus" NOT NULL DEFAULT 'queued',
    "workflowRunId" VARCHAR(200),
    "usageId" VARCHAR(64),
    "conversationKey" VARCHAR(80),
    "assistantMessageKey" VARCHAR(80),
    "stage" VARCHAR(32),
    "result" JSONB,
    "errorCode" VARCHAR(64),
    "errorMessage" VARCHAR(512),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "completedAt" TIMESTAMPTZ(3),
    "claimedAt" TIMESTAMPTZ(3),
    "expiresAt" TIMESTAMPTZ(3),

    CONSTRAINT "AiRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiRun_workflowRunId_key" ON "ssc_insight"."AiRun"("workflowRunId");

-- CreateIndex
CREATE INDEX "AiRun_userId_status_createdAt_idx" ON "ssc_insight"."AiRun"("userId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "AiRun_userId_feature_createdAt_idx" ON "ssc_insight"."AiRun"("userId", "feature", "createdAt");

-- CreateIndex
CREATE INDEX "AiRun_expiresAt_idx" ON "ssc_insight"."AiRun"("expiresAt");

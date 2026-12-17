CREATE TABLE "ssc_insight"."WorkspaceNotification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceKey" VARCHAR(200) NOT NULL,
    "kind" VARCHAR(32) NOT NULL,
    "outcome" VARCHAR(16) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "detail" VARCHAR(320),
    "contextLabel" VARCHAR(120),
    "href" VARCHAR(240),
    "createdAt" TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3) WITH TIME ZONE,
    "dismissedAt" TIMESTAMP(3) WITH TIME ZONE,

    CONSTRAINT "WorkspaceNotification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WorkspaceNotification_userId_sourceKey_key"
ON "ssc_insight"."WorkspaceNotification"("userId", "sourceKey");

CREATE INDEX "WorkspaceNotification_userId_dismissedAt_createdAt_idx"
ON "ssc_insight"."WorkspaceNotification"("userId", "dismissedAt", "createdAt");

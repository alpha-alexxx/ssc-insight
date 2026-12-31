-- AlterTable
ALTER TABLE "ssc_insight"."AiCredential" ADD COLUMN     "embeddingAllowHttp" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "embeddingAllowPrivate" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "embeddingApiKeyEnc" TEXT,
ADD COLUMN     "embeddingBaseUrl" VARCHAR(300),
ADD COLUMN     "embeddingKeyHint" VARCHAR(8);


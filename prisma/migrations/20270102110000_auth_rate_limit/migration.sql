-- Shared Better Auth rate-limit storage (SR-5). Better Auth's default is an
-- in-process Map, which is per serverless instance; this table makes the
-- counters shared and durable. One row per IP + endpoint key.
CREATE TABLE "ssc_insight"."RateLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "lastRequest" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

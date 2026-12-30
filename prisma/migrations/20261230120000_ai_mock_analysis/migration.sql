-- Ask Analyse Mocks (/api/ai/analyse) needs its own quota bucket in the
-- AiUsage ledger. Additive and idempotent, matching the 20261119000000_ai_protocols
-- and 20261130000000_user_plans precedents: no table or column is changed, so
-- an application rollback after this migration keeps working unchanged.
ALTER TYPE "ssc_insight"."AiFeature" ADD VALUE IF NOT EXISTS 'analyse';

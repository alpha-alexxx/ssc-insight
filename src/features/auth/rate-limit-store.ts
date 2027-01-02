import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";

/**
 * Shared, database-backed rate-limit storage for Better Auth.
 *
 * Every request is one atomic UPSERT: the counter increment and rolling-window
 * reset happen in the same SQL statement, so concurrent serverless instances
 * cannot both pass a stale read. The table lives in our own schema (see the
 * `auth_rate_limit` migration); Better Auth's default in-memory Map is
 * per-instance and therefore ineffective here.
 */
export type AuthRateLimitStorage = {
  consume: (
    key: string,
    rule: { window: number; max: number },
  ) => Promise<{ allowed: boolean; retryAfter: number | null }>;
};

type RateLimitRow = { count: number; lastRequest: number };

const PRUNE_OLDER_THAN_MS = 24 * 60 * 60 * 1000;

export function prismaRateLimitStorage(db: PrismaClient): AuthRateLimitStorage {
  return {
    async consume(key, rule) {
      const now = Date.now();
      const windowMs = Math.max(1, rule.window) * 1000;
      const windowStart = now - windowMs;
      const rows = await db.$queryRaw<RateLimitRow[]>`
        INSERT INTO "ssc_insight"."RateLimit" AS rl ("key", "count", "lastRequest")
        VALUES (${key}, 1, ${now})
        ON CONFLICT ("key") DO UPDATE SET
          "count" = CASE WHEN rl."lastRequest" <= ${windowStart} THEN 1 ELSE rl."count" + 1 END,
          "lastRequest" = CASE WHEN rl."lastRequest" <= ${windowStart} THEN ${now} ELSE rl."lastRequest" END
        RETURNING rl."count", rl."lastRequest"
      `;
      // Best-effort cleanup so rows for old IP/path keys do not pile up.
      if (Math.random() < 0.02) {
        const cutoff = now - PRUNE_OLDER_THAN_MS;
        void db.$executeRaw`DELETE FROM "ssc_insight"."RateLimit" WHERE "lastRequest" < ${cutoff}`.catch(
          () => undefined,
        );
      }
      const row = rows[0];
      if (!row) return { allowed: true, retryAfter: null };
      const count = Number(row.count);
      const lastRequest = Number(row.lastRequest);
      if (count <= rule.max) return { allowed: true, retryAfter: null };
      const retryAfter = Math.max(1, Math.ceil((lastRequest + windowMs - now) / 1000));
      return { allowed: false, retryAfter };
    },
  };
}

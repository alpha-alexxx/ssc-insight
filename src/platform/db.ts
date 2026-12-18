import "server-only";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { serverEnv } from "./env";

const globalDb = globalThis as unknown as { prisma?: PrismaClient };

/**
 * The application's primary (and today, only) database client.
 *
 * Lazily builds one `PrismaClient` per warm Node.js instance and stores it on
 * `globalThis`, so hot reloads and serverless invocations reuse the same
 * adapter/pool instead of leaking connections. `server-only` keeps the client
 * out of every client bundle.
 */
export function primaryDb() {
  if (!globalDb.prisma) {
    const env = serverEnv();
    const connectionString = env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_NOT_CONFIGURED");
    // DATABASE_DRIVER=pg selects a direct PostgreSQL connection for local
    // development against a self-hosted database. Unset (the default, and
    // the production configuration) keeps the Neon serverless adapter.
    const adapter =
      env.DATABASE_DRIVER === "pg"
        ? new PrismaPg({ connectionString })
        : new PrismaNeon({ connectionString });
    globalDb.prisma = new PrismaClient({ adapter });
  }
  return globalDb.prisma;
}

/**
 * Legacy alias for `primaryDb` — the pre-revamp name. The ~100 existing call
 * sites keep working; new code should call `primaryDb()` (see
 * docs/data-and-storage.md).
 */
export const database = primaryDb;

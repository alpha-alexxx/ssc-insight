import { spawnSync } from "node:child_process";

/**
 * Prepare the disposable database for the real-auth browser suite.
 *
 * The suite never creates tables on the fly: it applies the reviewed
 * migrations to the disposable `TEST_DATABASE_URL` (loopback only unless
 * `ALLOW_EXTERNAL_TEST_DATABASE=true`) before the app starts.
 */
export function disposableAuthBrowserDatabase(
  testDatabaseUrl: string | undefined,
  allowExternal: string | undefined,
): string {
  if (!testDatabaseUrl) {
    throw new Error("TEST_DATABASE_URL is required for the real-auth browser suite.");
  }
  const host = new URL(testDatabaseUrl).hostname;
  const loopback = host === "127.0.0.1" || host === "localhost" || host === "::1";
  if (!loopback && allowExternal !== "true") {
    throw new Error(
      "Refusing an external auth-browser database without ALLOW_EXTERNAL_TEST_DATABASE=true.",
    );
  }
  return testDatabaseUrl;
}

export default function globalSetup() {
  const testDatabaseUrl = disposableAuthBrowserDatabase(
    process.env.TEST_DATABASE_URL,
    process.env.ALLOW_EXTERNAL_TEST_DATABASE,
  );
  const result = spawnSync("npx", ["prisma", "migrate", "deploy"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_URL: testDatabaseUrl,
      DATABASE_URL_UNPOOLED: testDatabaseUrl,
      DATABASE_DRIVER: "pg",
      NODE_ENV: "development",
    },
    stdio: "inherit",
  });
  if (result.status !== 0) {
    throw new Error(
      `prisma migrate deploy failed for the disposable auth-browser database (exit ${result.status}).`,
    );
  }
}

import { defineConfig } from "@playwright/test";

const externalBaseUrl = process.env.PLAYWRIGHT_BASE_URL;
const baseURL = externalBaseUrl ?? "http://127.0.0.1:3100";

if (externalBaseUrl && !process.env.PLAYWRIGHT_STORAGE_STATE) {
  throw new Error(
    "PLAYWRIGHT_BASE_URL requires PLAYWRIGHT_STORAGE_STATE for a disposable authenticated account.",
  );
}

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!externalBaseUrl && !testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is required when Playwright starts the application.");
}
if (testDatabaseUrl) {
  const host = new URL(testDatabaseUrl).hostname;
  const loopback = host === "127.0.0.1" || host === "localhost" || host === "::1";
  if (!loopback && process.env.ALLOW_EXTERNAL_TEST_DATABASE !== "true") {
    throw new Error(
      "Refusing an external Playwright database without ALLOW_EXTERNAL_TEST_DATABASE=true.",
    );
  }
}

/**
 * Browser checks use the real Next.js application and a disposable database.
 * With no external server, Playwright starts development mode with the
 * repository's explicit local identity adapter. A deployed environment can
 * set PLAYWRIGHT_BASE_URL and PLAYWRIGHT_STORAGE_STATE for a disposable
 * account, then run the same journey against its ordinary login composition.
 * Production never enables the local adapter.
 */
export default defineConfig({
  testDir: "tests/browser",
  // Real-auth journeys use `playwright.auth.config.ts` with Better Auth
  // and a disposable database; this config runs with the dev identity
  // adapter and must never pick them up.
  testIgnore: ["auth.spec.ts"],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL,
    storageState: process.env.PLAYWRIGHT_STORAGE_STATE,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: externalBaseUrl
    ? undefined
    : {
        command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
        url: `${baseURL}/journal?view=today`,
        timeout: 120_000,
        reuseExistingServer: false,
        env: {
          ...process.env,
          DATABASE_URL: testDatabaseUrl ?? "",
          DATABASE_DRIVER: "pg",
          DEV_AUTH_BYPASS: "true",
          DEV_AUTH_USER_ID: "playwright-owner",
          JOURNAL_ENCRYPTION_KEYS:
            '{"active":"v1","keys":{"v1":"1111111111111111111111111111111111111111111111111111111111111111"}}',
        },
      },
});

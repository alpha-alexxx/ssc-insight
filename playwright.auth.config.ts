import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

/**
 * Real-auth browser journeys (password, TOTP, sign-out, passkey).
 *
 * Unlike `playwright.config.ts` (which deliberately runs with the development
 * identity adapter), this suite must never force `DEV_AUTH_BYPASS`: the whole
 * point is to exercise Better Auth end to end against a disposable database.
 */
// WebAuthn requires a domain RP ID (`localhost`), not a literal IP address.
// The dev server still binds the loopback interface; only the URL host differs.
const baseURL = "http://localhost:3101";
const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error(
    "TEST_DATABASE_URL is required for the real-auth browser suite (disposable loopback database).",
  );
}

const host = new URL(testDatabaseUrl).hostname;
const loopback = host === "127.0.0.1" || host === "localhost" || host === "::1";
if (!loopback && process.env.ALLOW_EXTERNAL_TEST_DATABASE !== "true") {
  throw new Error(
    "Refusing an external auth-browser database without ALLOW_EXTERNAL_TEST_DATABASE=true.",
  );
}

if (process.env.DEV_AUTH_BYPASS === "true") {
  throw new Error("DEV_AUTH_BYPASS=true must not be used for the real-auth browser suite.");
}

const chromiumPath = process.env.PLAYWRIGHT_AUTH_CHROMIUM_PATH ?? "/usr/bin/chromium";
const launchOptions = existsSync(chromiumPath)
  ? { executablePath: chromiumPath, args: ["--no-sandbox"] }
  : undefined;

const syntheticSecret = "auth-browser-only-synthetic-secret-at-least-32-chars";

export default defineConfig({
  testDir: "tests/browser",
  testMatch: "auth.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  globalSetup: "./tests/setup/auth-browser-global-setup.ts",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions,
  },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3101",
    url: `${baseURL}/sign-in`,
    timeout: 120_000,
    reuseExistingServer: false,
    env: {
      ...process.env,
      DATABASE_URL: testDatabaseUrl,
      DATABASE_DRIVER: "pg",
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? syntheticSecret,
      BETTER_AUTH_URL: baseURL,
      PASSKEY_RP_ID: "localhost",
      // Real auth only: explicitly clear the local identity adapter.
      DEV_AUTH_BYPASS: "",
      DEV_AUTH_USER_ID: "",
      JOURNAL_ENCRYPTION_KEYS:
        '{"active":"v1","keys":{"v1":"1111111111111111111111111111111111111111111111111111111111111111"}}',
      NODE_ENV: "development",
    },
  },
});

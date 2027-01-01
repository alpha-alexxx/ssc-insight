import assert from "node:assert/strict";
import { test } from "node:test";
import { disposableAuthBrowserDatabase } from "./setup/auth-browser-global-setup";
import { assertScreenshotEnvironment } from "./qa/auth-screenshots";

/**
 * Disposable-database and dev-bypass guards for the real-auth tooling.
 *
 * Both the Playwright global setup and the visual-QA capture script refuse to
 * run against anything except a disposable loopback database, and the capture
 * script additionally refuses `DEV_AUTH_BYPASS=true`. These tests pin those
 * guards so a future refactor cannot silently loosen them.
 */

const LOOPBACK = "postgresql://postgres:postgres@127.0.0.1:55432/postgres";
const LOCALHOST = "postgresql://postgres:postgres@localhost:55432/postgres";
const EXTERNAL = "postgresql://user:pass@db.example.com:5432/postgres";

test("auth-browser global setup requires TEST_DATABASE_URL", () => {
  assert.throws(
    () => disposableAuthBrowserDatabase(undefined, undefined),
    /TEST_DATABASE_URL is required for the real-auth browser suite/,
  );
});

test("auth-browser global setup accepts loopback databases", () => {
  assert.equal(disposableAuthBrowserDatabase(LOOPBACK, undefined), LOOPBACK);
  assert.equal(disposableAuthBrowserDatabase(LOCALHOST, undefined), LOCALHOST);
});

test("auth-browser global setup refuses an external database without the override", () => {
  assert.throws(
    () => disposableAuthBrowserDatabase(EXTERNAL, undefined),
    /Refusing an external auth-browser database/,
  );
  assert.throws(
    () => disposableAuthBrowserDatabase(EXTERNAL, "false"),
    /Refusing an external auth-browser database/,
  );
});

test("auth-browser global setup allows an external database only with the explicit override", () => {
  assert.equal(disposableAuthBrowserDatabase(EXTERNAL, "true"), EXTERNAL);
});

test("auth screenshot capture requires TEST_DATABASE_URL", () => {
  assert.throws(
    () => assertScreenshotEnvironment({ databaseUrl: undefined, devAuthBypass: undefined }),
    /TEST_DATABASE_URL is required for auth screenshot capture/,
  );
});

test("auth screenshot capture refuses a non-loopback database even with an empty bypass", () => {
  assert.throws(
    () => assertScreenshotEnvironment({ databaseUrl: EXTERNAL, devAuthBypass: "" }),
    /Refusing a non-loopback database for auth screenshot capture/,
  );
});

test("auth screenshot capture refuses DEV_AUTH_BYPASS=true", () => {
  assert.throws(
    () => assertScreenshotEnvironment({ databaseUrl: LOOPBACK, devAuthBypass: "true" }),
    /DEV_AUTH_BYPASS=true must not be used for auth screenshot capture/,
  );
});

test("auth screenshot capture accepts a loopback database without dev bypass", () => {
  assert.equal(assertScreenshotEnvironment({ databaseUrl: LOOPBACK, devAuthBypass: "" }), LOOPBACK);
  assert.equal(
    assertScreenshotEnvironment({ databaseUrl: LOCALHOST, devAuthBypass: undefined }),
    LOCALHOST,
  );
});

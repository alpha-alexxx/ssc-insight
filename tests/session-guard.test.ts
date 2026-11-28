import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * Contract for the client session guard (`src/components/private-workspace.tsx`).
 *
 * The guard re-verifies the session on focus, visibility, pageshow and every
 * 60 seconds. Two bugs this pins shut:
 *
 *   1. Every re-check wrapped the ENTIRE workspace in `visibility: hidden`
 *      for the length of a network call and mounted a pinging "Verifying…"
 *      chip — the whole page blanked and repainted every minute while idle,
 *      on every route, in dev and production.
 *   2. A network failure during a re-check called setBlocked(true), so a
 *      dropped request flashed the "Access denied" guard over a healthy
 *      session.
 *
 * A re-check is evidence of nothing: the previous verification is at most a
 * minute old and every API is independently authorized by the server's
 * requireUser(). Only a *failed* verification may replace the workspace.
 */

const guard = readFileSync(
  new URL("../src/components/private-workspace.tsx", import.meta.url),
  "utf8",
);

test("the verified workspace renders unconditionally — a re-check never hides it", () => {
  assert.ok(!/visibility:\s*"hidden"/.test(guard), "no visibility gate");
  assert.ok(!/ReverifyMark/.test(guard), "no re-verify chip");
  // The children render without a `checking` condition guarding them.
  assert.match(guard, /return <>\{children\}<\/>;/);
});

test("a network failure during a re-check does not block the session", () => {
  const catchBlock = guard.match(/catch \{([\s\S]*?)\} finally/);
  assert.ok(catchBlock, "the re-check catch block exists");
  assert.ok(
    !/setBlocked\(true\)/.test(catchBlock[1]),
    "a dropped request is not a logout",
  );
});

test("the periodic re-check itself is kept", () => {
  assert.match(guard, /setInterval\(check, 60_000\)/);
});

test("only a failed verification replaces the workspace", () => {
  // The blocked guard stays: session error, missing user, user-id mismatch,
  // and the two app-driven events (`ssc:session-ended`,
  // `ssc:auth-unavailable`). A network failure in the re-check itself is
  // not one of them.
  const paths = guard.match(/setBlocked\(true\)/g) ?? [];
  assert.equal(paths.length, 5, "exactly the five failure paths block");
  assert.match(guard, /router\.replace\("\/sign-in\?error=session"\)/);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * Contract for the client session guard (`src/features/workspace/client/private-workspace.tsx`).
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
  new URL("../src/features/workspace/client/private-workspace.tsx", import.meta.url),
  "utf8",
);
const splash = readFileSync(
  new URL("../src/features/workspace/client/workspace-splash.tsx", import.meta.url),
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
  assert.ok(!/setBlocked\(true\)/.test(catchBlock[1]), "a dropped request is not a logout");
});

test("the periodic re-check itself is kept", () => {
  assert.match(guard, /setInterval\(check, 60_000\)/);
});

test("only a failed verification replaces the workspace", () => {
  // The blocked guard stays: session error, missing user, and user-id
  // mismatch in the periodic check, plus the two app-driven events
  // (`ssc:session-ended`, `ssc:auth-unavailable`). A network failure in the
  // re-check itself is not one of them, and a deliberate sign-out returns
  // before blocking or redirecting.
  const paths = guard.match(/setBlocked\(true\)/g) ?? [];
  assert.equal(paths.length, 5, "exactly the five failure paths block");
  assert.match(guard, /if \(deliberateSignOut\.current\) return;\s*if \(result\.error\)/);
  // A mismatched live session derives the guard directly (no setState in an
  // effect body), while passive loss still announces session-ended.
  assert.match(
    guard,
    /const sessionUserChanged = !isPending && !error && !!sessionUserId && sessionUserId !== userId;/,
  );
  assert.match(guard, /if \(blocked \|\| error \|\| sessionUserChanged\) \{/);
  assert.match(
    guard,
    /if \(!sessionUserId\) \{\s*if \(!deliberateSignOut\.current\) \{[\s\S]*?window\.dispatchEvent\(new Event\("ssc:session-ended"\)\);\s*\}\s*\} else if \(sessionUserId !== userId\) \{\s*window\.dispatchEvent\(new Event\("ssc:session-ended"\)\);/,
  );
  assert.match(guard, /router\.replace\("\/sign-in\?error=session"\)/);
});

test("the initial check is a branded splash with a reduced-motion fallback", () => {
  assert.match(guard, /if \(isPending \|\| !session\?\.user[\s\S]*?return <WorkspaceSplash \/>;/);
  assert.match(splash, /export function WorkspaceSplash\(\)/);
  assert.match(splash, /aria-busy="true"/);
  assert.match(splash, /\/orbit-zone\/access-splash-light\.svg/);
  assert.match(splash, /\/orbit-zone\/access-splash-dark\.svg/);
  assert.match(splash, /\/orbit-zone\/symbol-ink\.svg/);
  assert.match(splash, /motion-reduce:hidden/);
  assert.match(splash, /motion-reduce:grid/);
  assert.match(splash, /SPLASH_MESSAGES\.length/);
  assert.match(splash, /3_000/);
  assert.doesNotMatch(splash, /shadow-\[/, "the splash logo floats without elevation");
  for (const file of ["access-splash-light.svg", "access-splash-dark.svg"]) {
    const artwork = readFileSync(new URL(`../public/orbit-zone/${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(artwork, /style="fill: var\(--background\)"/, `${file} has no canvas fill`);
    assert.doesNotMatch(
      artwork,
      /style="stroke: var\(--background\)"/,
      `${file} has no background-coloured knockout`,
    );
  }
});

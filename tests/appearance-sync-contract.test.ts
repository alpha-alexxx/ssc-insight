import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { appearancePreferencesSchema } from "../src/features/settings/contracts";

/**
 * Account-synced appearance contracts.
 *
 * The DB row and the workspace sync are easy to break silently: a strict route
 * schema that drops an axis, a provider mount that disappears from the layout,
 * or a migration removed from history all still compile. These checks pin the
 * four-axis contract, the route boundary and the workspace wiring.
 */

const ROOT = join(import.meta.dirname, "..");

function read(path: string) {
  return readFileSync(join(ROOT, path), "utf8");
}

const valid = {
  theme: "violet",
  appearance: "subtle",
  density: "roomy",
  mode: "dark",
};

test("appearance write schema accepts all four axes and rejects unknown values", () => {
  assert.deepEqual(appearancePreferencesSchema.parse(valid), valid);
  for (const [axis, value] of [
    ["theme", "rainbow"],
    ["appearance", "glass"],
    ["density", "cozy"],
    ["mode", "neon"],
  ] as const) {
    assert.equal(
      appearancePreferencesSchema.safeParse({ ...valid, [axis]: value }).success,
      false,
      `${axis}=${value} must be rejected`,
    );
  }
  assert.equal(appearancePreferencesSchema.safeParse({ ...valid, extra: true }).success, false);
});

test("the account appearance table is declared, migrated and generated", () => {
  const schema = read("prisma/schema.prisma");
  assert.match(schema, /model UserAppearance\s*\{/);
  assert.match(schema, /userId\s+String\s+@id/);
  assert.match(schema, /updatedAt\s+DateTime\s+@updatedAt\s+@db\.Timestamptz\(3\)/);
  const migration = "prisma/migrations/20261223120000_user_appearance/migration.sql";
  assert.ok(existsSync(join(ROOT, migration)), "migration directory must exist");
  const sql = read(migration);
  assert.match(sql, /CREATE TABLE "ssc_insight"\."UserAppearance"/);
  assert.match(sql, /PRIMARY KEY \("userId"\)/);
});

test("the route is authenticated, write-limited and audited through defineRoute", () => {
  const route = read("src/app/api/appearance/route.ts");
  assert.match(route, /export const GET = defineRoute\(\{ kind: "read" \}/);
  assert.match(route, /export const PUT = defineRoute\(\s*\{\s*kind: "write"/);
  assert.match(route, /audit\("appearance\.save"/);
  assert.match(route, /appearancePreferencesSchema\.parse\(await readBody\(request\)\)/);
  assert.doesNotMatch(route, /searchParams/);
});

test("the owned service scopes every query to the session userId", () => {
  const service = read("src/features/settings/appearance.ts");
  assert.match(service, /^import "server-only";/);
  assert.match(service, /findUnique\(\{ where: \{ userId \} \}\)/);
  assert.match(
    service,
    /upsert\(\{\s*where: \{ userId \},\s*create: \{ userId, \.\.\.preferences \}/,
  );
  assert.doesNotMatch(service, /userId\s*[=:]\s*(body|input)/);
});

test("the workspace layout mounts an account-scoped local-first sync", () => {
  const layout = read("src/app/(workspace)/layout.tsx");
  assert.match(
    layout,
    /import \{ AppearanceAccountSync \} from "@\/features\/settings\/client\/appearance-sync"/,
  );
  assert.match(layout, /<AppearanceAccountSync userId=\{user\.id\} \/>/);
  const sync = read("src/features/settings/client/appearance-sync.tsx");
  assert.doesNotMatch(sync, /next-themes/);
  assert.match(sync, /const revisionBeforeLoad = getPreferenceRevision\(\)/);
  assert.match(sync, /reconcileAppearance\(remote, local, changedDuringLoad\)/);
  assert.match(sync, /readPendingAppearance\(userId\)/);
  assert.match(sync, /controller\.resume\(pending\)/);
  assert.match(sync, /AppearanceSaveController/);
});

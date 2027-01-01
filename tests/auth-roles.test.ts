import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { adminAc } from "better-auth/plugins/admin/access";
import {
  ac,
  adminRole,
  DEFAULT_ROLE,
  moderatorRole,
  parseRole,
  ROLES,
  ROLE_NAMES,
  roleHasPermission,
  userRole,
  type AuthPermission,
  type RoleName,
} from "../src/features/auth/roles";

/**
 * The fixed application role table (`src/features/auth/roles.ts`).
 *
 * Roles are a closed set assigned server-side only. These tests pin the exact
 * permission surface: a widened moderator or a self-assigned signup role must
 * fail here before it reaches an admin endpoint.
 */

const sorted = (values: readonly string[]) => [...values].sort();

test("the role set is exactly user, moderator, and admin with user as the default", () => {
  assert.deepEqual(ROLE_NAMES, ["user", "moderator", "admin"]);
  assert.deepEqual(sorted(Object.keys(ROLES)), ["admin", "moderator", "user"]);
  assert.equal(DEFAULT_ROLE, "user");
  assert.equal(
    ROLES[DEFAULT_ROLE].statements.user.length + ROLES[DEFAULT_ROLE].statements.session.length,
    0,
  );
  assert.ok(ac, "access control is created from the default admin statements");
});

test("the admin role carries the full admin statement set", () => {
  assert.deepEqual(adminRole.statements, adminAc.statements);
  const statements = adminRole.statements as unknown as Record<string, string[]>;
  for (const [resource, actions] of Object.entries(adminAc.statements)) {
    for (const action of actions) {
      assert.equal(
        roleHasPermission("admin", { [resource]: [action] }),
        true,
        `admin must hold ${resource}:${action}`,
      );
    }
  }
  // The statement keys themselves must not silently grow beyond the admin set.
  assert.deepEqual(sorted(Object.keys(statements)), sorted(Object.keys(adminAc.statements)));
});

test("the moderator holds only user list/get/ban and session list/revoke", () => {
  assert.deepEqual(
    {
      user: sorted(moderatorRole.statements.user),
      session: sorted(moderatorRole.statements.session),
    },
    { user: ["ban", "get", "list"], session: ["list", "revoke"] },
  );

  const allowed: AuthPermission[] = [
    { user: ["list"] },
    { user: ["get"] },
    { user: ["ban"] },
    { session: ["list"] },
    { session: ["revoke"] },
  ];
  for (const permission of allowed) {
    assert.equal(roleHasPermission("moderator", permission), true);
  }

  const adminOnly: AuthPermission[] = [
    { user: ["create"] },
    { user: ["delete"] },
    { user: ["set-role"] },
    { user: ["impersonate"] },
    { user: ["impersonate-admins"] },
    { user: ["set-password"] },
    { user: ["set-email"] },
    { user: ["set-phone"] },
    { user: ["update"] },
    { session: ["delete"] },
    { unknownResource: ["list"] },
  ];
  for (const permission of adminOnly) {
    assert.equal(
      roleHasPermission("moderator", permission),
      false,
      `moderator must not hold ${JSON.stringify(permission)}`,
    );
  }
});

test("the user role holds no permissions", () => {
  const statements = userRole.statements as unknown as Record<string, string[]>;
  for (const resource of Object.keys(adminAc.statements)) {
    assert.deepEqual(statements[resource] ?? [], [], `user must have no ${resource} permissions`);
    for (const action of adminAc.statements[resource as keyof typeof adminAc.statements]) {
      assert.equal(roleHasPermission("user", { [resource]: [action] }), false);
    }
  }
  const denied: AuthPermission[] = [{ user: ["list"] }, { session: ["list"] }, { user: ["ban"] }];
  for (const permission of denied) {
    assert.equal(roleHasPermission("user", permission), false);
  }
});

test("parseRole defaults blank roles to user and denies unknown roles", () => {
  assert.equal(parseRole(null), "user");
  assert.equal(parseRole(undefined), "user");
  assert.equal(parseRole(""), "user");
  assert.equal(parseRole("   "), "user");
  for (const role of ROLE_NAMES) assert.equal(parseRole(role), role);
  assert.equal(parseRole("superadmin"), null);
  assert.equal(parseRole("ADMIN"), null);
  assert.equal(
    parseRole("admin,user"),
    null,
    "comma-separated multi-roles are not part of the closed set",
  );
  assert.equal(parseRole(" user "), "user", "stored values are trimmed before matching");
});

test("roleHasPermission fails closed for missing or unknown roles", () => {
  assert.equal(roleHasPermission(null, { user: ["list"] }), false);
  assert.equal(roleHasPermission(undefined, { user: ["list"] }), false);
  assert.equal(roleHasPermission("root" as unknown as RoleName, { user: ["list"] }), false);
  assert.equal(
    roleHasPermission("moderator", {}),
    false,
    "an empty permission request grants nothing",
  );
});

test("signup cannot self-assign a role and admin endpoints stay admin-only", () => {
  const server = readFileSync(new URL("../src/features/auth/server.ts", import.meta.url), "utf8");
  // The admin plugin receives the fixed role table and only `admin` acts as admin.
  assert.match(
    server,
    /admin\(\{[\s\S]*?ac,[\s\S]*?roles:\s*\{\s*\.\.\.ROLES\s*\}[\s\S]*?defaultRole:\s*DEFAULT_ROLE[\s\S]*?adminRoles:\s*\["admin"\]/,
  );
  // No user input is mapped onto the role column at signup: the schema only
  // enables email+password and defines no additionalFields with `role`.
  assert.doesNotMatch(server, /additionalFields/);
  assert.doesNotMatch(server, /input:\s*true/);
  // Role changes only happen through Better Auth's admin middleware.
  const rolesSource = readFileSync(
    new URL("../src/features/auth/roles.ts", import.meta.url),
    "utf8",
  );
  assert.match(rolesSource, /"user",\s*"moderator",\s*"admin"/);
  assert.match(rolesSource, /user:\s*\["list",\s*"get",\s*"ban"\]/);
  assert.match(rolesSource, /session:\s*\["list",\s*"revoke"\]/);
});

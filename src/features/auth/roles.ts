import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements, userAc } from "better-auth/plugins/admin/access";

/**
 * Fixed application roles and permissions (Better Auth admin plugin access
 * control). Roles are assigned server-side only — never accept a role from a
 * client payload. The role set is closed:
 *
 * - `user`      — the default; no admin permissions.
 * - `moderator` — may list, read, and ban users and list/revoke sessions.
 * - `admin`     — the full admin statement set (role changes, impersonation,
 *                 user creation/deletion, password/email changes).
 *
 * Unknown stored role strings are treated as "no role" (see `parseRole`), so
 * a corrupted value can never unlock an admin surface.
 */
export const ac = createAccessControl(defaultStatements);

export const userRole = ac.newRole({ ...userAc.statements });

export const moderatorRole = ac.newRole({
  user: ["list", "get", "ban"],
  session: ["list", "revoke"],
});

export const adminRole = ac.newRole({ ...adminAc.statements });

export const ROLES = {
  user: userRole,
  moderator: moderatorRole,
  admin: adminRole,
} as const;

export type RoleName = keyof typeof ROLES;

export const ROLE_NAMES = ["user", "moderator", "admin"] as const satisfies readonly RoleName[];

export const DEFAULT_ROLE: RoleName = "user";

export function isRoleName(value: unknown): value is RoleName {
  return typeof value === "string" && (ROLE_NAMES as readonly string[]).includes(value);
}

/**
 * Resolve a stored role value to a known role. `null`/blank means the column
 * was never written and takes the least-privileged default; any other
 * unrecognized string returns `null` so the caller denies instead of guessing.
 */
export function parseRole(value: string | null | undefined): RoleName | null {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return DEFAULT_ROLE;
  return isRoleName(trimmed) ? trimmed : null;
}

export type AuthPermission = Record<string, string[]>;

/** Pure permission check against the closed role table; unknown roles deny. */
export function roleHasPermission(
  role: RoleName | null | undefined,
  permissions: AuthPermission,
): boolean {
  if (!role) return false;
  const statements = ROLES[role]?.statements;
  if (!statements) return false;
  return ROLES[role].authorize(permissions).success;
}

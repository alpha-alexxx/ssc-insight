import "server-only";
import { requireUser } from "@/features/auth/require-user";
import {
  parseRole,
  roleHasPermission,
  type AuthPermission,
  type RoleName,
} from "@/features/auth/roles";
import type { AccountUser } from "@/features/auth/session-policy";

/**
 * Server-only role and permission gates. Fail closed: an unverified session
 * surfaces the usual `SessionError`, a verified session without one of the
 * required roles (or an unrecognized stored role) gets `ForbiddenError`.
 */
export class ForbiddenError extends Error {
  readonly code = "FORBIDDEN" as const;
  readonly status = 403 as const;

  constructor(message = "You don't have permission to do that.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/** Require the signed-in user to hold one of `roles`; an empty list denies everyone. */
export async function requireRole(roles: readonly RoleName[]): Promise<AccountUser> {
  const user = await requireUser();
  const role = parseRole(user.role);
  if (!role || roles.length === 0 || !roles.includes(role)) throw new ForbiddenError();
  return { ...user, role };
}

/** Require the signed-in user's role to carry every listed permission. */
export async function requirePermission(permissions: AuthPermission): Promise<AccountUser> {
  const user = await requireUser();
  const role = parseRole(user.role);
  if (!role || !roleHasPermission(role, permissions)) throw new ForbiddenError();
  return { ...user, role };
}

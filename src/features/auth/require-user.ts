import "server-only";
import { headers } from "next/headers";
import { auth } from "@/features/auth/server";
import { verifiedUser, type AccountUser } from "@/features/auth/session-policy";
import { devAuthBypassActive, devBypassUser } from "@/features/auth/dev-bypass";

/**
 * Resolve the signed-in account from the Better Auth session, or fail closed
 * with a `SessionError` (401 signed out/banned, 503 verification outage).
 * The local Better Auth server is authoritative: the session cookie is
 * verified against the Session row in `ssc_insight`, never trusted as an
 * opaque client token. Callers get the role for `requireRole` checks.
 */
export function requireUser(): Promise<AccountUser> {
  if (devAuthBypassActive()) return Promise.resolve(devBypassUser());
  return verifiedUser(async () => {
    const session = await auth().api.getSession({ headers: await headers() });
    return session ? { data: session } : { data: null };
  });
}

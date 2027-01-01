"use client";
import { authClient } from "@/features/auth/client";

/**
 * Where a failed Google round trip lands. The auth pages (/sign-in,
 * /sign-up, /forgot-password) are the sign-in surface, so errors return to
 * the page the reader was on — /sign-in owns the error query and raises the
 * toast; the proxy and `/auth/complete` redirect there too.
 *
 * Deliberately bare: better-auth APPENDS its own `error=<provider-code>` to
 * this URL, so pre-setting `?error=oauth` would produce a duplicate key that
 * Next hands to the page as an array. The sign-in page treats any unknown
 * code as a failed OAuth round trip instead.
 */
export const OAUTH_ERROR_PATH = "/sign-in";

/**
 * Start the Google OAuth redirect. Shared by the landing masthead/CTAs and
 * the workspace header control so both use one callback contract.
 *
 * The callback URLs stay absolute so the OAuth round trip always lands on
 * this origin's `/auth/complete` route, which completes the Better Auth
 * callback. Each origin used here must be listed in the server's
 * `trustedOrigins` (see the README OAuth setup checklist), or the sign-in
 * POST fails with an invalid callback URL error.
 *
 * Throws on failure; callers decide how to surface it (toast on the
 * landing, an inline popover in the workspace header).
 */
export async function startGoogleSignIn() {
  const origin = window.location.origin;
  const result = await authClient.signIn.social({
    provider: "google",
    callbackURL: `${origin}/auth/complete`,
    errorCallbackURL: `${origin}${OAUTH_ERROR_PATH}`,
  });
  if (result.error) throw new Error("Sign-in could not start. Please retry.");
}

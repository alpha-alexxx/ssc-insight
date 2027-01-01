"use client";

import { createAuthClient } from "better-auth/react";
import { adminClient, emailOTPClient, twoFactorClient } from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";
import { ac, ROLES } from "@/features/auth/roles";

/**
 * The browser's Better Auth client, mounted against the app's own
 * `/api/auth/*` handler with the same plugin stack the server registers:
 * two-factor (TOTP + backup codes), email OTP, passkeys, and the admin role
 * registry from `roles.ts`. No `baseURL` is passed: the client defaults to
 * the same origin, so the session cookie is first-party and every call rides
 * the app's route handler.
 */
export const authClient = createAuthClient({
  plugins: [
    twoFactorClient(),
    emailOTPClient(),
    passkeyClient(),
    adminClient({ ac, roles: { ...ROLES } }),
  ],
});

export type AuthClient = typeof authClient;

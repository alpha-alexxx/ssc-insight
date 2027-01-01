import "server-only";
import { devBypassActive, envTrimmed } from "@/platform/env-core";
import { serverEnv } from "@/platform/env";

/**
 * Local development only. When DEV_AUTH_BYPASS=true outside production the
 * auth paths answer with a fixed Better Auth-shaped session instead of
 * touching the Session table, so the workspace opens without a sign-in.
 * Never active in production builds, and never active unless the flag is
 * explicitly set in the environment. The decision itself lives in the env
 * contract (`env-core.ts`), so the env check and the auth paths can never
 * disagree about when it applies.
 */
export function devAuthBypassActive() {
  return devBypassActive(process.env);
}

export function devBypassUser() {
  const env = serverEnv();
  const userId = envTrimmed(env, "DEV_AUTH_USER_ID") || "local-dev-user";
  return {
    id: userId,
    name: "Local Developer",
    email: "dev@localhost",
    image: null,
    emailVerified: true,
    role: "user",
  };
}

/** Minimal Better Auth get-session payload for the local dev session. */
export function devSessionPayload() {
  const user = devBypassUser();
  const now = new Date();
  const farFuture = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
  return {
    session: {
      id: "local-dev-session",
      userId: user.id,
      token: "local-dev-token",
      expiresAt: farFuture.toISOString(),
      ipAddress: "127.0.0.1",
      userAgent: "local-dev",
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: true,
      image: null,
      role: "user",
      banned: false,
      twoFactorEnabled: false,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
  };
}

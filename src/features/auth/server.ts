import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { admin, emailOTP, twoFactor } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import type { PrismaClient } from "@/generated/prisma/client";
import {
  sendAuthEmail,
  type AuthEmailInput,
  type AuthEmailType,
} from "@/features/auth/email-delivery";
import { ac, DEFAULT_ROLE, ROLES } from "@/features/auth/roles";
import { primaryDb } from "@/platform/db";
import { serverEnv } from "@/platform/env";
import { envTrimmed, type EnvSnapshot } from "@/platform/env-core";

/** Injectable OTP sender — tests pass a fake so no network or Resend key is used. */
export type AuthEmailSender = (input: AuthEmailInput) => Promise<void>;

export type CreateAuthServerOptions = {
  /** Env snapshot override for tests; defaults to `serverEnv()`. */
  env?: EnvSnapshot;
  /** Prisma client override for tests; defaults to `primaryDb()`. */
  prisma?: PrismaClient;
  /** Email sender override for tests; defaults to Resend via `sendAuthEmail`. */
  sendAuthEmail?: AuthEmailSender;
};

function originOf(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    return new URL(withScheme).origin;
  } catch {
    return null;
  }
}

function trustedOrigins(env: EnvSnapshot, baseURL: string): string[] {
  const origins = new Set<string>();
  const base = originOf(baseURL);
  if (base) origins.add(base);
  for (const name of ["SITE_URL", "VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_URL"] as const) {
    const origin = originOf(envTrimmed(env, name));
    if (origin) origins.add(origin);
  }
  return [...origins];
}

/**
 * Build a Better Auth instance from the environment. Kept as a factory so
 * tests can inject an env snapshot, a Prisma client, and an email sender
 * without touching Resend or the database.
 *
 * Plugins: passkey, two-factor (TOTP + backup codes), email OTP (sign-in,
 * verification, password reset), admin (fixed roles from `roles.ts`), and
 * `nextCookies()` LAST so cookie writes propagate from Route Handlers.
 * Google is registered only when both OAuth variables are set.
 */
export function createAuthServer(options: CreateAuthServerOptions = {}) {
  const env = options.env ?? serverEnv();
  const secret = envTrimmed(env, "BETTER_AUTH_SECRET");
  const baseURL = envTrimmed(env, "BETTER_AUTH_URL");
  let parsedBaseURL: URL | null = null;
  try {
    const url = new URL(baseURL);
    if (url.protocol === "http:" || url.protocol === "https:") parsedBaseURL = url;
  } catch {
    parsedBaseURL = null;
  }
  if (secret.length < 32 || !parsedBaseURL) throw new Error("AUTH_NOT_CONFIGURED");

  const googleClientId = envTrimmed(env, "AUTH_GOOGLE_CLIENT_ID");
  const googleClientSecret = envTrimmed(env, "AUTH_GOOGLE_CLIENT_SECRET");
  const passkeyOrigin = parsedBaseURL.origin;
  const passkeyRpId = envTrimmed(env, "PASSKEY_RP_ID") || parsedBaseURL.hostname;
  const sendEmail = options.sendAuthEmail ?? sendAuthEmail;
  const db = options.prisma ?? primaryDb();

  return betterAuth({
    appName: "SSC Insight",
    secret,
    baseURL,
    database: prismaAdapter(db, { provider: "postgresql" }),
    // Prisma 7 supports relation selects; Better Auth fetches the session user
    // in one query (falling back to separate queries for other adapters).
    advanced: { database: { joins: true } },
    trustedOrigins: trustedOrigins(env, baseURL),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    socialProviders:
      googleClientId && googleClientSecret
        ? { google: { clientId: googleClientId, clientSecret: googleClientSecret } }
        : undefined,
    plugins: [
      passkey({
        rpID: passkeyRpId,
        rpName: "SSC Insight",
        origin: passkeyOrigin,
      }),
      twoFactor({ issuer: "SSC Insight" }),
      emailOTP({
        otpLength: 6,
        expiresIn: 300,
        sendVerificationOTP: async ({ email, otp, type }) => {
          // The OTP client in this app only requests the three flows below;
          // an email-change code (unused UI) is delivered as verification.
          const mailType: AuthEmailType = type === "change-email" ? "email-verification" : type;
          await sendEmail({ to: email, otp, type: mailType });
        },
      }),
      admin({
        ac,
        roles: { ...ROLES },
        defaultRole: DEFAULT_ROLE,
        adminRoles: ["admin"],
      }),
      nextCookies(),
    ],
  });
}

export type AuthServer = ReturnType<typeof createAuthServer>;

let instance: AuthServer | undefined;

/** Lazily constructed process-wide Better Auth instance. */
export function auth(): AuthServer {
  if (!instance) instance = createAuthServer();
  return instance;
}

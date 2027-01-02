import "server-only";
import { timingSafeEqual } from "node:crypto";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { admin, emailOTP, twoFactor } from "better-auth/plugins";
import { APIError, createAuthMiddleware, getAuthoritativeSessionFromCtx } from "better-auth/api";
import { passkey } from "@better-auth/passkey";
import type { PrismaClient } from "@/generated/prisma/client";
import {
  sendAuthEmail,
  type AuthEmailInput,
  type AuthEmailType,
} from "@/features/auth/email-delivery";
import { ac, DEFAULT_ROLE, ROLES } from "@/features/auth/roles";
import { prismaRateLimitStorage } from "@/features/auth/rate-limit-store";
import { primaryDb } from "@/platform/db";
import { serverEnv } from "@/platform/env";
import { authSecretProblem, envTrimmed, type EnvSnapshot } from "@/platform/env-core";

/** Injectable OTP sender — tests pass a fake so no network or Resend key is used. */
export type AuthEmailSender = (input: AuthEmailInput) => Promise<void>;

export type CreateAuthServerOptions = {
  /** Env snapshot override for tests; defaults to `serverEnv()`. */
  env?: EnvSnapshot;
  /** Prisma client override for tests; defaults to `primaryDb()`. */
  prisma?: PrismaClient;
  /** Email sender override for tests; defaults to Resend via `sendAuthEmail`. */
  sendAuthEmail?: AuthEmailSender;
  /** Force Better Auth's rate limiter on/off; defaults to production only. */
  rateLimitEnabled?: boolean;
};

/**
 * Session-creating paths a TOTP-enrolled account may use without a second
 * factor. Everything else is denied by default: Better Auth's two-factor
 * plugin only challenges `/sign-in/email`, `/sign-in/username` and
 * `/sign-in/phone-number`, while email OTP, Google OAuth callbacks, Google
 * ID-token sign-in (`/sign-in/social`), passkeys and admin impersonation all
 * mint sessions on their own. `/sign-in/email` is allowed because the plugin's
 * after-hook deletes that provisional session and returns `twoFactorRedirect`;
 * the `/two-factor/*` verification endpoints create the real session only
 * after the TOTP or backup-code challenge succeeds. `/change-password` is
 * allowed because it requires an existing session and the current password,
 * and when `revokeOtherSessions` is set it mints a replacement session after
 * deleting the old ones — blocking it would sign the user out mid-change.
 */
const TWO_FACTOR_ALLOWED_EXACT_PATHS = new Set(["/sign-in/email", "/change-password"]);
const TWO_FACTOR_ALLOWED_PREFIXES = ["/two-factor/"];
const EMAIL_OTP_SIGN_IN_PATH = "/sign-in/email-otp";
/** Matches the emailOTP plugin's default `allowedAttempts`. */
const EMAIL_OTP_ALLOWED_ATTEMPTS = 3;

/** Admin endpoints a moderator may call that act on another account's data. */
const ADMIN_TARGET_PATHS: Record<string, "userId" | "sessionToken"> = {
  "/admin/ban-user": "userId",
  "/admin/unban-user": "userId",
  "/admin/list-user-sessions": "userId",
  "/admin/revoke-user-sessions": "userId",
  "/admin/revoke-user-session": "sessionToken",
};

function hasAdminRole(role: unknown): boolean {
  return typeof role === "string" && role.split(",").some((value) => value.trim() === "admin");
}

function twoFactorRequired(): APIError {
  return APIError.from("FORBIDDEN", {
    code: "TWO_FACTOR_REQUIRED",
    message:
      "This account uses two-factor sign-in. Sign in with your email and password, then enter your authenticator code.",
  });
}

function secureEquals(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Email-OTP sign-in on a TOTP account must be refused before Better Auth's
 * route runs: for an unverified email that route deletes every linked account
 * (`revokeUnprovenAccountAccess`) before it creates the session. Verify the
 * submitted code read-only first, so a wrong code still gets the generic
 * "Invalid OTP" response and never reveals whether the account has 2FA.
 * `storeOTP` is the emailOTP plugin default ("plain"); a changed storage mode
 * would need this comparison updated alongside it.
 */
type EmailOtpSignInContext = {
  body?: unknown;
  context: {
    internalAdapter: {
      findVerificationValue(
        identifier: string,
      ): Promise<{ value: unknown; expiresAt: Date | string } | null>;
    };
  };
};

async function rejectTwoFactorEmailOtpSignIn(
  ctx: EmailOtpSignInContext,
  db: PrismaClient,
): Promise<void> {
  const body = (ctx.body ?? {}) as { email?: unknown; otp?: unknown };
  if (typeof body.email !== "string" || typeof body.otp !== "string") return;
  const email = body.email.trim().toLowerCase();
  if (!email) return;
  const user = await db.user.findUnique({
    where: { email },
    select: { twoFactorEnabled: true },
  });
  if (user?.twoFactorEnabled !== true) return;
  const record = await ctx.context.internalAdapter.findVerificationValue(`sign-in-otp-${email}`);
  if (!record || new Date(record.expiresAt).getTime() <= Date.now()) return;
  const raw = String(record.value);
  const separator = raw.lastIndexOf(":");
  const storedOtp = separator === -1 ? raw : raw.slice(0, separator);
  const attempts = separator === -1 ? 0 : Number.parseInt(raw.slice(separator + 1) || "0", 10);
  if (!Number.isFinite(attempts) || attempts >= EMAIL_OTP_ALLOWED_ATTEMPTS) return;
  if (secureEquals(storedOtp, body.otp.trim())) throw twoFactorRequired();
}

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
  if (authSecretProblem(secret) || !parsedBaseURL) throw new Error("AUTH_NOT_CONFIGURED");

  const googleClientId = envTrimmed(env, "AUTH_GOOGLE_CLIENT_ID");
  const googleClientSecret = envTrimmed(env, "AUTH_GOOGLE_CLIENT_SECRET");
  const passkeyOrigin = parsedBaseURL.origin;
  const passkeyRpId = envTrimmed(env, "PASSKEY_RP_ID") || parsedBaseURL.hostname;
  const sendEmail = options.sendAuthEmail ?? sendAuthEmail;
  const db = options.prisma ?? primaryDb();
  const rateLimitEnabled = options.rateLimitEnabled ?? process.env.NODE_ENV === "production";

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
      // A password change must end every existing session, not just future ones.
      revokeSessionsOnPasswordReset: true,
    },
    socialProviders:
      googleClientId && googleClientSecret
        ? { google: { clientId: googleClientId, clientSecret: googleClientSecret } }
        : undefined,
    // Shared Postgres counters (see rate-limit-store.ts); the Better Auth
    // default is an in-memory Map that is per-instance and ineffective on
    // serverless. Off outside production unless a caller opts in (tests).
    rateLimit: {
      enabled: rateLimitEnabled,
      // customStorage takes precedence over `storage`; do not set
      // storage:"database" here, which would also make Better Auth validate
      // its own built-in RateLimit table shape (it expects an `id` column).
      customStorage: prismaRateLimitStorage(db),
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session, context) => {
            const path = context?.path ?? "";
            // Password sign-in (challenged by the two-factor plugin's own
            // after-hook) and second-factor verification are the only paths a
            // TOTP account may create a session on. Everything else — email
            // OTP, OAuth callback, Google ID-token, passkey, admin
            // impersonation — fails closed here.
            if (
              TWO_FACTOR_ALLOWED_EXACT_PATHS.has(path) ||
              TWO_FACTOR_ALLOWED_PREFIXES.some((prefix) => path.startsWith(prefix))
            ) {
              return;
            }
            const owner = await db.user.findUnique({
              where: { id: session.userId },
              select: { twoFactorEnabled: true },
            });
            if (owner?.twoFactorEnabled === true) {
              // Throwing (not returning false) lets Better Auth's OAuth
              // callback turn this into a redirect carrying the code, and
              // surfaces the same coded 403 to the OTP and passkey clients.
              throw twoFactorRequired();
            }
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === EMAIL_OTP_SIGN_IN_PATH) {
          await rejectTwoFactorEmailOtpSignIn(ctx, db);
          return;
        }
        const targetField = ctx.path ? ADMIN_TARGET_PATHS[ctx.path] : undefined;
        if (!targetField) return;
        const caller = await getAuthoritativeSessionFromCtx(ctx);
        if (!caller) return;
        if (hasAdminRole(caller.user.role)) return;
        const body = (ctx.body ?? {}) as { userId?: unknown; sessionToken?: unknown };
        let targetUserId: string;
        if (targetField === "userId") {
          // Better Auth's body schema uses `z.coerce.string()`, which would
          // turn an array such as `["admin-id"]` into the real id after this
          // guard ran. Only a plain string may be handled for non-admins.
          if (typeof body.userId !== "string" || !body.userId) {
            throw APIError.from("BAD_REQUEST", {
              code: "INVALID_TARGET",
              message: "A single user id is required.",
            });
          }
          targetUserId = body.userId;
        } else {
          if (typeof body.sessionToken !== "string" || !body.sessionToken) {
            throw APIError.from("BAD_REQUEST", {
              code: "INVALID_TARGET",
              message: "A single session token is required.",
            });
          }
          const found = await ctx.context.internalAdapter.findSession(body.sessionToken);
          if (!found) return;
          targetUserId = found.session.userId;
        }
        const target = await db.user.findUnique({
          where: { id: targetUserId },
          select: { role: true },
        });
        if (target && hasAdminRole(target.role)) {
          throw APIError.from("FORBIDDEN", {
            code: "ADMIN_TARGET_FORBIDDEN",
            message: "Not allowed to act on an administrator account.",
          });
        }
      }),
    },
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

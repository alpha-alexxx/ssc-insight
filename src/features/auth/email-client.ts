"use client";

/**
 * The email/OTP/2FA wire client.
 *
 * Every flow here rides the browser's Better Auth client (`client.ts`),
 * mounted against the app's own same-origin `/api/auth/*` handler. Better
 * Auth returns its own `{ data, error }` results rather than the app's
 * `{data}`/`{error}` envelope; these wrappers keep the historical async
 * signatures for the forms and the settings panel, collapse wire failures
 * into the shared {@link EmailAuthError} taxonomy, and preserve
 * `retryAfterSeconds` from the rate limiter's headers.
 *
 * The server owns enablement, email delivery and the two-factor/passkey
 * plugins. When an endpoint is missing the wire answers 404 and
 * {@link mapAuthWireError} turns that into the honest "not enabled" failure
 * rather than a generic error.
 */

import { authClient } from "@/features/auth/client";

/** Why an email-auth call failed — the panel maps this to honest copy. */
export type AuthFailureReason =
  /** The email already has an account; the reader should sign in instead. */
  | "email-exists"
  /** Wrong email or password (also: wrong current password on change). */
  | "invalid-credentials"
  /** A wrong or expired OTP / TOTP code. */
  | "invalid-code"
  /** TOTP is required for this account; use email + password, then a TOTP code. */
  | "two-factor-required"
  /** Rate limited; `retryAfterSeconds` may carry the wait. */
  | "rate-limited"
  /** The auth server has not enabled this method. */
  | "not-enabled"
  /** Network, proxy, or 5xx — try again shortly. */
  | "unavailable";

export class EmailAuthError extends Error {
  reason: AuthFailureReason;
  retryAfterSeconds: number | null;

  constructor(reason: AuthFailureReason, message: string, retryAfterSeconds: number | null = null) {
    super(message);
    this.name = "EmailAuthError";
    this.reason = reason;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/**
 * Pure wire → reason mapping. Better-auth errors are `{ code, message }`
 * with a 4xx/5xx status; error codes are only consulted on error statuses,
 * unknown codes fall back to the status, and anything else is "unavailable".
 * 404 on these paths is the router missing the endpoint — the server has not
 * enabled the method.
 */
export function mapAuthWireError(status: number, code?: string | null): AuthFailureReason {
  if (status < 400) return "unavailable";
  // A two-factor account cannot use passwordless methods, whatever 4xx status
  // the server chose to pair with the code.
  if (code === "TWO_FACTOR_REQUIRED") return "two-factor-required";
  if (status === 429) return "rate-limited";
  if (status === 404) return "not-enabled";
  switch (code) {
    case "USER_ALREADY_EXISTS":
      return "email-exists";
    case "INVALID_EMAIL_OR_PASSWORD":
    case "INVALID_PASSWORD":
    case "INVALID_EMAIL":
      return "invalid-credentials";
    case "INVALID_OTP":
    case "INVALID_CODE":
    case "OTP_EXPIRED":
      return "invalid-code";
    default:
      break;
  }
  if (status >= 500) return "unavailable";
  if (status === 401 || status === 403) return "invalid-credentials";
  // Any other 4xx with an unrecognized code: not confidently a credential
  // problem, so it degrades to the retry copy instead of a wrong claim.
  return "unavailable";
}

/** The reader-facing copy for a failure, kept in one place for both surfaces. */
export function authFailureCopy(
  reason: AuthFailureReason,
  retryAfterSeconds: number | null = null,
): string {
  switch (reason) {
    case "email-exists":
      return "An account with this email already exists — switch to Sign in.";
    case "invalid-credentials":
      return "That email and password don't match an account.";
    case "invalid-code":
      return "That code isn't right. Check your email or authenticator and retry.";
    case "two-factor-required":
      return "This account uses two-factor sign-in. Sign in with your email and password, then enter your authenticator code.";
    case "rate-limited":
      return retryAfterSeconds != null && retryAfterSeconds > 0
        ? `Too many attempts — try again in ${retryAfterSeconds}s.`
        : "Too many attempts — wait a moment and retry.";
    case "not-enabled":
      return "Email sign-in isn't enabled on this deployment. Try another way to sign in.";
    case "unavailable":
      return "The sign-in service couldn't complete that right now. Please retry shortly.";
  }
}

/* ------------------------------------------------------------------ internals */

type WireErrorLike = {
  status?: number;
  statusText?: string;
  code?: string;
  message?: string;
};

type AuthResult<T> = {
  data: T | null;
  error: WireErrorLike | null;
};

type RetryBox = { retryAfterSeconds: number | null };

function captureRetry(box: RetryBox) {
  return ({ response }: { response: Response }) => {
    const header = response.headers.get("X-Retry-After") ?? response.headers.get("Retry-After");
    if (header == null) return;
    const seconds = Number(header);
    if (Number.isFinite(seconds)) box.retryAfterSeconds = Math.max(0, Math.round(seconds));
  };
}

function toAuthError(error: WireErrorLike, retryAfterSeconds: number | null): EmailAuthError {
  const status = error.status ?? 500;
  return new EmailAuthError(
    mapAuthWireError(status, error.code ?? null),
    error.message ?? "The request failed.",
    retryAfterSeconds,
  );
}

/**
 * Run one Better Auth client call under the shared failure taxonomy.
 * Better Fetch surfaces 4xx/5xx as `{ error }` and rejects on a transport
 * failure; both become {@link EmailAuthError}. `onError` captures the rate
 * limiter's wait header (`X-Retry-After`, or `Retry-After` when a proxy
 * forwards it).
 */
async function callAuth<T>(
  task: (fetchOptions: {
    onError: (context: { response: Response }) => void;
  }) => Promise<AuthResult<T>>,
): Promise<T> {
  const box: RetryBox = { retryAfterSeconds: null };
  let result: AuthResult<T>;
  try {
    result = await task({ onError: captureRetry(box) });
  } catch {
    throw new EmailAuthError("unavailable", "The sign-in service is unreachable.");
  }
  if (result.error) throw toAuthError(result.error, box.retryAfterSeconds);
  return result.data as T;
}

/** True when the body is better-auth's two-factor interception response. */
export function isTwoFactorRedirect(data: unknown): boolean {
  return (
    typeof data === "object" &&
    data != null &&
    (data as { twoFactorRedirect?: unknown }).twoFactorRedirect === true
  );
}

/* --------------------------------------------------- credentials and OTP */

/** Register with email + password; the session cookie is set on success. */
export async function signUpEmail(input: {
  name: string;
  email: string;
  password: string;
}): Promise<void> {
  await callAuth<unknown>((fetchOptions) =>
    authClient.signUp.email({
      name: input.name,
      email: input.email,
      password: input.password,
      fetchOptions,
    }),
  );
}

/**
 * The password sign-in outcome. When the account has two-factor on, the
 * server answers `twoFactorRedirect: true` instead of creating a session —
 * the caller then collects a TOTP code and completes with
 * {@link verifyTotpSignIn}.
 */
export type SignInEmailOutcome = { status: "signed-in" } | { status: "two-factor-required" };

/** Sign in with email + password; the session cookie is set when resolved. */
export async function signInEmail(input: {
  email: string;
  password: string;
}): Promise<SignInEmailOutcome> {
  const data = await callAuth<unknown>((fetchOptions) =>
    authClient.signIn.email({
      email: input.email,
      password: input.password,
      fetchOptions,
    }),
  );
  return isTwoFactorRedirect(data) ? { status: "two-factor-required" } : { status: "signed-in" };
}

/** Email a one-time sign-in code. */
export async function sendSignInOtp(email: string): Promise<void> {
  await callAuth<unknown>((fetchOptions) =>
    authClient.emailOtp.sendVerificationOtp({
      email,
      type: "sign-in",
      fetchOptions,
    }),
  );
}

/** Complete a passwordless sign-in with the emailed 6-digit code. */
export async function signInWithOtp(input: { email: string; code: string }): Promise<void> {
  await callAuth<unknown>((fetchOptions) =>
    authClient.signIn.emailOtp({
      email: input.email,
      otp: input.code,
      fetchOptions,
    }),
  );
}

/* --------------------------------------------------- password reset by OTP */

/**
 * Email a 6-digit password-reset code. Requires no session, so it serves
 * both the signed-out "Forgot password?" flow and the Settings dialog. The
 * endpoint answers success even for an unknown email (no account
 * enumeration) — callers should phrase the confirmation accordingly.
 */
export async function requestPasswordResetOtp(email: string): Promise<void> {
  await callAuth<unknown>((fetchOptions) =>
    authClient.emailOtp.requestPasswordReset({ email, fetchOptions }),
  );
}

/**
 * Confirm a password reset with the emailed code. Beyond changing an
 * existing password, the endpoint CREATES a credential account when the
 * user has none — this is how a Google-only account sets a first password.
 * It also marks the email verified. Whether the server revokes the
 * account's sessions afterwards is its own config (`revokeSessions
 * OnPasswordReset`); callers must tolerate both outcomes.
 */
export async function resetPasswordWithOtp(input: {
  email: string;
  code: string;
  password: string;
}): Promise<void> {
  await callAuth<unknown>((fetchOptions) =>
    authClient.emailOtp.resetPassword({
      email: input.email,
      otp: input.code,
      password: input.password,
      fetchOptions,
    }),
  );
}

/** Complete two-factor-intercepted password sign-in with a single-use backup code. */
export async function verifyBackupCode(code: string): Promise<void> {
  await callAuth<unknown>((fetchOptions) =>
    authClient.twoFactor.verifyBackupCode({ code, fetchOptions }),
  );
}

/** Complete a two-factor-intercepted password sign-in with a TOTP code. */
export async function verifyTotpSignIn(code: string): Promise<void> {
  await callAuth<unknown>((fetchOptions) =>
    authClient.twoFactor.verifyTotp({ code, fetchOptions }),
  );
}

/* ------------------------------------------------------- account security */

/** The two-factor enrollment material, under whatever names the server answers. */
export type TwoFactorEnrollment = {
  uri: string | null;
  secret: string | null;
  backupCodes: string[];
};

/** Read the `secret` query parameter out of an otpauth URI. */
function secretFromUri(uri: string | null): string | null {
  if (!uri) return null;
  try {
    const value = new URL(uri).searchParams.get("secret");
    return value || null;
  } catch {
    return null;
  }
}

function readEnrollment(data: unknown): TwoFactorEnrollment {
  const record = (data ?? {}) as Record<string, unknown>;
  const list = (value: unknown): string[] =>
    Array.isArray(value)
      ? value.map((item) => String(item))
      : typeof value === "string"
        ? value
            .split(/[\s,]+/)
            .map((item) => item.trim())
            .filter(Boolean)
        : [];
  const uri =
    typeof record.totpURI === "string"
      ? record.totpURI
      : typeof record.tOTPURI === "string"
        ? record.tOTPURI
        : null;
  const secret =
    typeof record.secret === "string"
      ? record.secret
      : typeof record.tOTPKey === "string"
        ? record.tOTPKey
        : secretFromUri(uri);
  return { uri, secret, backupCodes: list(record.backupCodes) };
}

/** Start TOTP enrollment: returns the otpauth URI, secret and backup codes. */
export async function twoFactorEnable(password: string): Promise<TwoFactorEnrollment> {
  const data = await callAuth<unknown>((fetchOptions) =>
    authClient.twoFactor.enable({ password, method: "totp", fetchOptions }),
  );
  return readEnrollment(data);
}

/** Confirm enrollment by verifying one code from the authenticator. */
export async function twoFactorVerifyTotp(code: string): Promise<void> {
  await callAuth<unknown>((fetchOptions) =>
    authClient.twoFactor.verifyTotp({ code, fetchOptions }),
  );
}

/** Turn two-factor off. Requires the account password. */
export async function twoFactorDisable(password: string): Promise<void> {
  await callAuth<unknown>((fetchOptions) =>
    authClient.twoFactor.disable({ password, fetchOptions }),
  );
}

/** Generate a fresh set of backup codes (the old set stops working). */
export async function twoFactorRegenerateBackupCodes(
  password: string,
): Promise<TwoFactorEnrollment> {
  const data = await callAuth<unknown>((fetchOptions) =>
    authClient.twoFactor.generateBackupCodes({ password, fetchOptions }),
  );
  return readEnrollment(data);
}

/** Change the account password; optionally revoke other sessions. */
export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
  revokeOtherSessions?: boolean;
}): Promise<void> {
  await callAuth<unknown>((fetchOptions) =>
    authClient.changePassword({
      currentPassword: input.currentPassword,
      newPassword: input.newPassword,
      revokeOtherSessions: input.revokeOtherSessions,
      fetchOptions,
    }),
  );
}

/* -------------------------------------------------------------- sessions */

export type AuthSessionRow = {
  id: string;
  userAgent: string | null;
  createdAt: string | null;
  expiresAt: string | null;
};

function isoOrNull(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  return null;
}

/** The account's active sessions, oldest first. */
export async function listSessions(): Promise<AuthSessionRow[]> {
  const data = await callAuth<unknown>((fetchOptions) => authClient.listSessions({ fetchOptions }));
  const rows: unknown[] = Array.isArray(data)
    ? data
    : ((data as { sessions?: unknown[] } | null)?.sessions ?? []);
  return rows
    .filter((row): row is Record<string, unknown> => typeof row === "object" && row != null)
    .map((row) => ({
      id: String(row.id ?? ""),
      userAgent: typeof row.userAgent === "string" ? row.userAgent : null,
      createdAt: isoOrNull(row.createdAt),
      expiresAt: isoOrNull(row.expiresAt),
    }))
    .filter((row) => row.id)
    .sort((a, b) => (Date.parse(a.createdAt ?? "") || 0) - (Date.parse(b.createdAt ?? "") || 0));
}

/** Revoke every session except the current one. */
export async function revokeOtherSessions(): Promise<void> {
  await callAuth<unknown>((fetchOptions) => authClient.revokeOtherSessions({ fetchOptions }));
}

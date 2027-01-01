import "server-only";
import { Resend } from "resend";
import { serverEnv } from "@/platform/env";
import { envTrimmed } from "@/platform/env-core";

/**
 * Auth email delivery through Resend.
 *
 * Server-only: the API key never leaves this module, and neither the OTP nor
 * the key is ever logged or embedded in an error message. Callers pass an
 * injectable sender into `createAuthServer` for tests, so no test touches
 * Resend or reads credentials.
 */
export type AuthEmailType = "sign-in" | "email-verification" | "forget-password";

export type AuthEmailInput = {
  to: string;
  otp: string;
  type: AuthEmailType;
};

export class EmailDeliveryUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailDeliveryUnavailableError";
  }
}

const COPY: Record<AuthEmailType, { subject: string; intro: string }> = {
  "sign-in": {
    subject: "Your SSC Insight sign-in code",
    intro: "Use this code to sign in to SSC Insight.",
  },
  "email-verification": {
    subject: "Verify your SSC Insight email",
    intro: "Use this code to verify your email address.",
  },
  "forget-password": {
    subject: "Reset your SSC Insight password",
    intro: "Use this code to reset your password.",
  },
};

/** Pure message content for one OTP email (exported for tests). */
export function authEmailContent({ otp, type }: { otp: string; type: AuthEmailType }): {
  subject: string;
  text: string;
  html: string;
} {
  const { subject, intro } = COPY[type];
  const expires = "This code expires in 5 minutes. If you did not request it, ignore this email.";
  const text = `${intro}\n\n${otp}\n\n${expires}\n`;
  const html = [
    "<p>",
    intro,
    "</p>",
    `<p style="font-size:1.5rem;font-weight:600;letter-spacing:0.25rem">${otp}</p>`,
    `<p>${expires}</p>`,
  ].join("");
  return { subject, text, html };
}

/**
 * Send one auth OTP email. Throws a clear, secret-free error when delivery is
 * not configured or Resend rejects the request.
 */
export async function sendAuthEmail({ to, otp, type }: AuthEmailInput): Promise<void> {
  const env = serverEnv();
  const apiKey = envTrimmed(env, "RESEND_API_KEY");
  const from = envTrimmed(env, "EMAIL_FROM");
  if (!apiKey || !from) {
    throw new EmailDeliveryUnavailableError(
      "Email delivery is not configured: set RESEND_API_KEY and EMAIL_FROM.",
    );
  }
  const content = authEmailContent({ otp, type });
  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from,
    to,
    subject: content.subject,
    text: content.text,
    html: content.html,
  });
  if (error) {
    const name =
      typeof error === "object" && error !== null && "name" in error
        ? String((error as { name?: unknown }).name)
        : "unknown";
    throw new EmailDeliveryUnavailableError(`Email delivery failed (${name}).`);
  }
}

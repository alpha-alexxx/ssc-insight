"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  authFailureCopy,
  EmailAuthError,
  requestPasswordResetOtp,
  resetPasswordWithOtp,
} from "@/features/auth/email-client";
import { otpRequestSchema, type OtpRequestValues } from "@/features/auth/email-schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { AuthFieldError } from "@/features/auth/client/auth-field-error";
import { OtpRail, type OtpStatus } from "@/features/auth/client/otp-rail";
import { SuccessPanel } from "@/features/auth/client/success-panel";
import { Afterglow, type AfterglowHandle } from "@/features/auth/client/afterglow";
import { useAfterglowColors } from "@/features/auth/client/afterglow-light";
import { withAuthTimeout } from "@/features/auth/client/with-auth-timeout";
import { StepHeading } from "@/features/auth/client/step-heading";
import { PlainIcon } from "@/components/ui/icon";

type Stage = "request" | "code" | "password" | "done";

/** Six digits, and the schema's matching rule on the confirmation. */
const MIN_PASSWORD = 8;

/**
 * The reset card's working part, one thing at a time:
 * request → code → new password → done.
 *
 * The code step is the adapted `auth-flow-otp-verify` rail in *capture* mode:
 * completing it moves the reader on, but nothing claims the code was verified,
 * because this provider only checks it when the new password arrives in the
 * same request. A rejected code returns to that step with the wire's own copy.
 *
 * The reset endpoint creates a credential account when none exists and marks
 * the email verified, so this is also how a Google-only account sets a first
 * password from the outside. Enumeration-safe throughout: the service answers
 * success even for an unknown email, so the copy never confirms an account
 * exists.
 *
 * Success is the one flow that does not redirect — the panel stays with the
 * sign-in link, and Afterglow lights the swap.
 */
export function ForgotForm() {
  const searchParams = useSearchParams();
  // The Afterglow handle is state, not a ref: the submit handlers are
  // closures React compiles, and reading a ref inside one is exactly what
  // the refs rule forbids. A callback ref keeps the handle in render state.
  const [glow, setGlow] = useState<AfterglowHandle | null>(null);
  const colors = useAfterglowColors();
  const [stage, setStage] = useState<Stage>("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeStatus, setCodeStatus] = useState<OtpStatus>("idle");
  const [codeError, setCodeError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const requestForm = useForm<OtpRequestValues>({
    resolver: zodResolver(otpRequestSchema),
    defaultValues: { email: searchParams.get("email") ?? "" },
  });
  const passwordForm = useForm<{ newPassword: string; confirmPassword: string }>({
    defaultValues: { newPassword: "", confirmPassword: "" },
    mode: "onTouched",
  });

  function celebrate() {
    const update = () => setStage("done");
    const handle = glow;
    if (!handle) {
      update();
      return;
    }
    void Promise.resolve(handle.play(update)).catch(update);
  }

  /** Back to the address step, from either the code or the password screen. */
  const onBack = () => {
    setError("");
    setCodeError("");
    setCode("");
    setCodeStatus("idle");
    passwordForm.reset();
    setStage("request");
  };

  async function resendCode() {
    await withAuthTimeout(requestPasswordResetOtp(email));
  }

  return (
    <Afterglow ref={setGlow} colors={colors} className="w-full">
      <div className="oz-content">
        <div className="oz-step" key={stage}>
          {stage === "request" ? (
            <div className="oz-form">
              <StepHeading title="Reset your password">
                If there’s an account for this email, we’ll send a six-digit reset code.
              </StepHeading>
              <form
                className="oz-fields"
                onSubmit={requestForm.handleSubmit(async (values) => {
                  setError("");
                  setBusy(true);
                  try {
                    await withAuthTimeout(requestPasswordResetOtp(values.email));
                    setEmail(values.email);
                    setCode("");
                    setCodeStatus("idle");
                    setCodeError("");
                    setStage("code");
                  } catch (caught) {
                    setError(
                      caught instanceof EmailAuthError
                        ? authFailureCopy(caught.reason, caught.retryAfterSeconds)
                        : "Could not send the code.",
                    );
                  } finally {
                    setBusy(false);
                  }
                })}
              >
                <Input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  label="Email address"
                  leading={<PlainIcon name="mail" />}
                  autoFocus
                  error={requestForm.formState.errors.email?.message}
                  {...requestForm.register("email")}
                />
                <AuthFieldError>{error}</AuthFieldError>
                <Button
                  type="submit"
                  size="lg"
                  disabled={busy}
                  loading={busy}
                  statusLabels={{ pending: "Sending…" }}
                  className="oz-action"
                >
                  Email me a reset code
                </Button>
              </form>
              <p className="oz-switch">
                <Link href="/sign-in" className="oz-link">
                  Back to sign in
                </Link>
              </p>
            </div>
          ) : null}

          {stage === "code" ? (
            <div className="oz-form">
              <StepHeading title="Check your email">
                Enter the six-digit reset code for <strong>{email}</strong>.
              </StepHeading>

              <OtpRail
                channel="email"
                value={code}
                onValueChange={(next) => {
                  setCode(next);
                  if (codeStatus === "error") {
                    setCodeStatus("idle");
                    setCodeError("");
                  }
                }}
                onComplete={() => {
                  // Capture only: the code is checked with the new password.
                  setCodeError("");
                  setCodeStatus("idle");
                  setStage("password");
                }}
                status={codeStatus}
                error={codeError}
                hint="The code is checked together with your new password on the next screen."
                resend={{ seconds: 30, onResend: resendCode }}
                onBack={onBack}
                backLabel="Use a different email"
                autoFocus
              />
              <AuthFieldError>{error}</AuthFieldError>
            </div>
          ) : null}

          {stage === "password" ? (
            <div className="oz-form">
              <StepHeading title="Set a new password">
                Choose the password you&apos;ll sign in with. Everything under your account stays
                exactly where it was.
              </StepHeading>

              <form
                className="oz-fields"
                onSubmit={passwordForm.handleSubmit(async (values) => {
                  if (values.newPassword.length < MIN_PASSWORD) {
                    passwordForm.setError("newPassword", {
                      message: `Use at least ${MIN_PASSWORD} characters.`,
                    });
                    return;
                  }
                  if (values.newPassword !== values.confirmPassword) {
                    passwordForm.setError("confirmPassword", {
                      message: "The two passwords don't match.",
                    });
                    return;
                  }
                  setError("");
                  setBusy(true);
                  try {
                    await withAuthTimeout(
                      resetPasswordWithOtp({
                        email,
                        code,
                        password: values.newPassword,
                      }),
                    );
                    passwordForm.reset();
                    celebrate();
                  } catch (caught) {
                    const message =
                      caught instanceof EmailAuthError
                        ? authFailureCopy(caught.reason, caught.retryAfterSeconds)
                        : "Could not reset the password.";
                    if (
                      caught instanceof EmailAuthError &&
                      (caught.reason === "invalid-code" || caught.reason === "rate-limited")
                    ) {
                      // The code is the thing to fix: send them back to it
                      // with the rail already showing the wire's reason.
                      setCode("");
                      setCodeStatus(caught.reason === "invalid-code" ? "error" : "idle");
                      setCodeError(message);
                      setStage("code");
                      return;
                    }
                    setError(message);
                  } finally {
                    setBusy(false);
                  }
                })}
              >
                <PasswordInput
                  leading={<PlainIcon name="lock" />}
                  id="forgot-new"
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  label="New password"
                  autoFocus
                  hint="At least 8 characters."
                  error={passwordForm.formState.errors.newPassword?.message}
                  {...passwordForm.register("newPassword")}
                />
                <PasswordInput
                  leading={<PlainIcon name="lock" />}
                  id="forgot-confirm"
                  placeholder="Repeat your password"
                  autoComplete="new-password"
                  label="Confirm new password"
                  error={passwordForm.formState.errors.confirmPassword?.message}
                  {...passwordForm.register("confirmPassword")}
                />
                <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                  Using the code sent to{" "}
                  <span className="break-words font-medium text-foreground">{email}</span>.{" "}
                  <button
                    type="button"
                    onClick={onBack}
                    className="cursor-pointer font-medium underline underline-offset-4 transition-colors hover:text-foreground"
                  >
                    Change code
                  </button>
                </p>
                <AuthFieldError>{error}</AuthFieldError>
                <Button
                  type="submit"
                  size="lg"
                  disabled={busy}
                  loading={busy}
                  statusLabels={{ pending: "Saving…" }}
                  className="oz-action"
                >
                  Set new password
                </Button>
              </form>
            </div>
          ) : null}

          {stage === "done" ? (
            <SuccessPanel
              title="Password updated"
              description={
                <>
                  Your new password is active for <span className="break-words">{email}</span>. Sign
                  in with it — and if this account had two-factor on, your authenticator still
                  works.
                </>
              }
              action={
                <Link href="/sign-in" className="oz-action oz-return">
                  Go to sign in
                </Link>
              }
            />
          ) : null}
        </div>
      </div>
    </Afterglow>
  );
}

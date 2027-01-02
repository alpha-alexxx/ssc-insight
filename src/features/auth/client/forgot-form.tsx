"use client";

import { useCallback, useState } from "react";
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
import {
  otpRequestSchema,
  resetPasswordSchema,
  type OtpRequestValues,
  type ResetPasswordValues,
} from "@/features/auth/email-schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { AuthFieldError } from "@/features/auth/client/auth-field-error";
import { OtpRail, type OtpResendResult, type OtpStatus } from "@/features/auth/client/otp-rail";
import { SuccessPanel } from "@/features/auth/client/success-panel";
import { Afterglow, type AfterglowHandle } from "@/features/auth/client/afterglow";
import { useAfterglowColors } from "@/features/auth/client/afterglow-light";
import { withAuthTimeout } from "@/features/auth/client/with-auth-timeout";
import { StepHeading } from "@/features/auth/client/step-heading";
import { PlainIcon } from "@/components/ui/icon";
import { useInternalAuthBack } from "@/features/auth/client/auth-shell";
import { useAuthAttempt } from "@/features/auth/client/auth-attempt";

type Stage = "request" | "code" | "password" | "done";

/** Reset enumerates no accounts; the emailed code is checked with the password. */
export function ForgotForm() {
  const searchParams = useSearchParams();
  const auth = useAuthAttempt();
  const [glow, setGlow] = useState<AfterglowHandle | null>(null);
  const colors = useAfterglowColors();
  const [stage, setStage] = useState<Stage>("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeStatus, setCodeStatus] = useState<OtpStatus>("idle");
  const [codeError, setCodeError] = useState("");
  const [codeInvalid, setCodeInvalid] = useState(false);
  const [codeRequestedAt, setCodeRequestedAt] = useState(() => Date.now());
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<number | null>(null);
  const [error, setError] = useState("");

  const requestForm = useForm<OtpRequestValues>({
    resolver: zodResolver(otpRequestSchema),
    defaultValues: { email: searchParams.get("email") ?? "" },
  });
  const passwordForm = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
    mode: "onTouched",
    shouldFocusError: true,
  });

  const restart = useCallback(() => {
    setError("");
    setCodeError("");
    setCode("");
    setCodeStatus("idle");
    setCodeInvalid(false);
    setRetryAfterSeconds(null);
    passwordForm.reset();
    setStage("request");
  }, [passwordForm]);

  const internalBack = useCallback(() => {
    if (stage === "code") restart();
    else if (stage === "password") {
      setError("");
      setStage("code");
    }
  }, [stage, restart]);

  useInternalAuthBack(
    stage === "code" || stage === "password" ? internalBack : null,
    auth.pending,
    stage === "done",
  );

  function celebrate() {
    if (glow) void Promise.resolve(glow.play()).catch(() => undefined);
    setStage("done");
  }

  function changeCode() {
    setError("");
    setStage("code");
  }

  async function requestReset(values: OtpRequestValues) {
    const token = auth.begin("reset-request");
    if (!token) return;
    setError("");
    try {
      await withAuthTimeout(requestPasswordResetOtp(values.email));
      if (!auth.isCurrent(token)) return;
      setEmail(values.email);
      setCode("");
      setCodeStatus("idle");
      setCodeError("");
      setCodeInvalid(false);
      // Timestamp only after the server answered the reset-code request.
      // eslint-disable-next-line react-hooks/purity -- This callback runs after the awaited request, not during render.
      const requestedAt = Date.now();
      setCodeRequestedAt(requestedAt);
      setRetryAfterSeconds(null);
      setStage("code");
    } catch (caught) {
      if (!auth.isCurrent(token)) return;
      setError(
        caught instanceof EmailAuthError
          ? authFailureCopy(caught.reason, caught.retryAfterSeconds)
          : "Could not send the code.",
      );
    } finally {
      auth.finish(token);
    }
  }

  async function savePassword(values: ResetPasswordValues) {
    const token = auth.begin("reset-password");
    if (!token) return;
    setError("");
    try {
      await withAuthTimeout(resetPasswordWithOtp({ email, code, password: values.newPassword }));
      if (!auth.isCurrent(token)) return;
      celebrate();
    } catch (caught) {
      if (!auth.isCurrent(token)) return;
      const message =
        caught instanceof EmailAuthError
          ? authFailureCopy(caught.reason, caught.retryAfterSeconds)
          : "Could not reset the password.";
      if (
        caught instanceof EmailAuthError &&
        (caught.reason === "invalid-code" || caught.reason === "rate-limited")
      ) {
        setCode("");
        setCodeStatus("error");
        setCodeInvalid(caught.reason === "invalid-code");
        setCodeError(message);
        if (caught.reason === "rate-limited") {
          // Retry-After begins with the rate-limit response, not with a re-render.
          // eslint-disable-next-line react-hooks/purity -- This runs only after the awaited reset responds.
          const limitedAt = Date.now();
          setCodeRequestedAt(limitedAt);
          setRetryAfterSeconds(caught.retryAfterSeconds);
        }
        setStage("code");
        return;
      }
      setError(message);
    } finally {
      auth.finish(token);
    }
  }

  async function resendCode(): Promise<OtpResendResult> {
    const token = auth.begin("reset-resend");
    if (!token) throw new EmailAuthError("unavailable", "Another attempt is in progress.");
    try {
      await withAuthTimeout(requestPasswordResetOtp(email));
      const sentAt = Date.now();
      if (auth.isCurrent(token)) {
        setCodeRequestedAt(sentAt);
        setRetryAfterSeconds(null);
      }
      return { sentAt };
    } catch (caught) {
      if (caught instanceof EmailAuthError) {
        setCodeRequestedAt(Date.now());
        setRetryAfterSeconds(caught.retryAfterSeconds);
      }
      throw caught;
    } finally {
      auth.finish(token);
    }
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
              <form className="oz-fields" onSubmit={requestForm.handleSubmit(requestReset)}>
                <Input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  label="Email address"
                  leading={<PlainIcon name="mail" />}
                  error={requestForm.formState.errors.email?.message}
                  {...requestForm.register("email")}
                />
                <AuthFieldError>{error}</AuthFieldError>
                <Button
                  type="submit"
                  size="lg"
                  disabled={auth.pending}
                  loading={requestForm.formState.isSubmitting}
                  statusLabels={{ pending: "Sending…" }}
                  className="oz-action"
                >
                  Email me a reset code
                </Button>
              </form>
              <p className="oz-switch">
                <Link href="/sign-in" className="oz-link oz-secondary-action">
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
                  setCodeStatus("idle");
                  setCodeError("");
                  setCodeInvalid(false);
                }}
                onComplete={() => {
                  // Capture only: the server validates the code with the password.
                  setError("");
                  setStage("password");
                }}
                status={codeStatus}
                error={codeError}
                invalid={codeInvalid}
                hint="The code is checked together with your new password on the next screen."
                resend={{
                  seconds: 30,
                  sentAt: codeRequestedAt,
                  retryAfterSeconds,
                  onResend: resendCode,
                }}
                onBack={restart}
                backLabel="Change email"
              />
            </div>
          ) : null}

          {stage === "password" ? (
            <div className="oz-form">
              <StepHeading title="Set a new password">
                Choose the password you&apos;ll sign in with. Everything under your account stays
                exactly where it was.
              </StepHeading>
              <form className="oz-fields" onSubmit={passwordForm.handleSubmit(savePassword)}>
                <PasswordInput
                  leading={<PlainIcon name="lock" />}
                  id="forgot-new"
                  placeholder="8–128 characters"
                  autoComplete="new-password"
                  label="New password"
                  hint="Use 8–128 characters. Save your new password somewhere safe."
                  maxLength={128}
                  error={passwordForm.formState.errors.newPassword?.message}
                  {...passwordForm.register("newPassword")}
                />
                <PasswordInput
                  leading={<PlainIcon name="lock" />}
                  id="forgot-confirm"
                  placeholder="Repeat your password"
                  autoComplete="new-password"
                  label="Confirm new password"
                  maxLength={128}
                  error={passwordForm.formState.errors.confirmPassword?.message}
                  {...passwordForm.register("confirmPassword")}
                />
                <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                  Using the code sent to{" "}
                  <span className="break-words font-medium text-foreground">{email}</span>.{" "}
                  <button
                    type="button"
                    onClick={changeCode}
                    disabled={auth.pending}
                    className="oz-secondary-action cursor-pointer font-medium underline underline-offset-4 transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-50"
                  >
                    Change code
                  </button>
                </p>
                <AuthFieldError>{error}</AuthFieldError>
                <Button
                  type="submit"
                  size="lg"
                  disabled={auth.pending}
                  loading={passwordForm.formState.isSubmitting}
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
                <Link href="/sign-in" className="oz-action oz-return" autoFocus>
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

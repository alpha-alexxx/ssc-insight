"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AccountLink } from "@/features/auth/client/auth-shell";
import { useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  authFailureCopy,
  EmailAuthError,
  sendSignInOtp,
  signInEmail,
  signInWithOtp,
  verifyTotpSignIn,
} from "@/features/auth/email-client";
import {
  otpRequestSchema,
  signInEmailSchema,
  type OtpRequestValues,
  type SignInEmailValues,
} from "@/features/auth/email-schemas";
import { GoogleSignInButton } from "@/features/auth/client/google-sign-in-button";
import {
  PasskeySignInButton,
  useConditionalPasskeySignIn,
} from "@/features/auth/client/passkey-sign-in";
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

/**
 * How long the success panel holds before the dashboard loads.
 *
 * It exists because the sign-in moment deserves to be seen: Afterglow's front
 * takes ~1.1s to cross the card, and redirecting on the same frame would throw
 * the light away. Reduced motion skips the wait entirely (Afterglow becomes an
 * instant swap), so no reader is ever delayed by an animation they turned off.
 */
const SUCCESS_HOLD_MS = 1100;

type SignInStep =
  | { step: "credentials" }
  | { step: "otp"; stage: "request" | "verify"; email: string }
  | { step: "totp"; email: string };

/**
 * The sign-in card's working part.
 *
 * Google, passkeys (explicit button and conditional autofill), email +
 * password, the emailed one-time code and the TOTP second step
 * share this form. The two code steps use
 * the adapted `auth-flow-otp-verify` rail, which checks itself the moment the
 * sixth digit lands. Success plays Hairline's Afterglow over the card and then
 * replaces history with `/dashboard?welcome=1` — the workspace toasts once off
 * that param and strips it, so the sign-in page never lingers in history.
 *
 * Failure copy is the wire layer's (`authFailureCopy`); this form never invents
 * a reason or a countdown. A rate limit seeds the resend clock with the
 * server's own `Retry-After`.
 */
export function SignInForm() {
  const router = useRouter();
  const reduced = useInteractionReducedMotion();
  // The Afterglow handle is state, not a ref: the submit handlers are
  // closures React compiles, and reading a ref inside one is exactly what
  // the refs rule forbids. A callback ref keeps the handle in render state.
  const [glow, setGlow] = useState<AfterglowHandle | null>(null);
  const colors = useAfterglowColors();
  const [step, setStep] = useState<SignInStep>({ step: "credentials" });
  const [done, setDone] = useState<{ email: string } | null>(null);
  const [code, setCode] = useState("");
  const [codeStatus, setCodeStatus] = useState<OtpStatus>("idle");
  const [codeError, setCodeError] = useState("");
  const [codeHint, setCodeHint] = useState<React.ReactNode>(undefined);

  // One redirect, scheduled off the success state — never inline after `await`.
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(
      () => router.replace("/dashboard?welcome=1"),
      reduced ? 0 : SUCCESS_HOLD_MS,
    );
    return () => window.clearTimeout(timer);
  }, [done, reduced, router]);

  function succeed(email: string) {
    const update = () => setDone({ email });
    const handle = glow;
    if (!handle) {
      update();
      return;
    }
    void Promise.resolve(handle.play(update)).catch(update);
  }

  function leaveCodeStep() {
    setCode("");
    setCodeStatus("idle");
    setCodeError("");
    setCodeHint(undefined);
  }

  const [returnFocus, setReturnFocus] = useState(false);
  function backToCredentials() {
    leaveCodeStep();
    setReturnFocus(true);
    setStep({ step: "credentials" });
  }

  const stepKey = done
    ? "done"
    : step.step === "credentials"
      ? "credentials"
      : step.step === "totp"
        ? "totp"
        : `otp-${step.stage}`;

  return (
    <Afterglow ref={setGlow} colors={colors} className="w-full">
      <div className="oz-content">
        {done ? (
          <SuccessPanel
            title="You're in"
            description={<>Signed in as {done.email}. Opening your dashboard…</>}
          />
        ) : (
          <div className="oz-step" key={stepKey}>
            {step.step === "credentials" ? (
              <div className="oz-form">
                <StepHeading title="Sign in">Sign in to open your workspace.</StepHeading>

                <SignInCredentialsForm
                  returnFocus={returnFocus}
                  onDone={succeed}
                  onTwoFactor={(email) => {
                    leaveCodeStep();
                    setStep({ step: "totp", email });
                  }}
                  onOtp={(email) => {
                    leaveCodeStep();
                    setStep({ step: "otp", stage: "request", email });
                  }}
                />

                <div className="oz-switch">
                  New to Orbit Zone? <AccountLink href="/sign-up">Create an account</AccountLink>
                </div>
              </div>
            ) : null}

            {step.step === "otp" ? (
              <OtpStep
                mode={step}
                code={code}
                setCode={setCode}
                status={codeStatus}
                error={codeError}
                hint={codeHint}
                onStatus={setCodeStatus}
                onError={(message) => setCodeError(message)}
                onHint={setCodeHint}
                onDone={succeed}
                onRequested={(email) => setStep({ step: "otp", stage: "verify", email })}
                onRestart={() => {
                  leaveCodeStep();
                  setStep({
                    step: "otp",
                    stage: "request",
                    email: step.email,
                  });
                }}
                onBackToCredentials={backToCredentials}
              />
            ) : null}

            {step.step === "totp" ? (
              <TotpStep
                email={step.email}
                code={code}
                setCode={setCode}
                status={codeStatus}
                error={codeError}
                onStatus={setCodeStatus}
                onError={(message) => setCodeError(message)}
                onDone={succeed}
                onBackToCredentials={backToCredentials}
              />
            ) : null}
          </div>
        )}
      </div>
    </Afterglow>
  );
}

/* ------------------------------------------------------- credentials form */

function SignInCredentialsForm({
  returnFocus,
  onDone,
  onTwoFactor,
  onOtp,
}: {
  returnFocus: boolean;
  onDone: (email: string) => void;
  onTwoFactor: (email: string) => void;
  onOtp: (email: string) => void;
}) {
  const [formError, setFormError] = useState("");
  const form = useForm<SignInEmailValues>({
    resolver: zodResolver(signInEmailSchema),
    defaultValues: { email: "", password: "" },
  });

  const email = useWatch({ control: form.control, name: "email" });
  // Conditional UI: when the browser can suggest passkeys, the email field
  // advertises `username webauthn` and a silent passkey request waits for it.
  const conditionalPasskey = useConditionalPasskeySignIn(onDone);
  return (
    <form
      className="oz-fields"
      onSubmit={form.handleSubmit(async (values) => {
        setFormError("");
        try {
          const outcome = await withAuthTimeout(signInEmail(values));
          if (outcome.status === "two-factor-required") onTwoFactor(values.email);
          else {
            form.resetField("password");
            onDone(values.email);
          }
        } catch (error) {
          setFormError(
            error instanceof EmailAuthError
              ? authFailureCopy(error.reason, error.retryAfterSeconds)
              : "Sign-in failed. Please retry.",
          );
        }
      })}
    >
      <GoogleSignInButton label="Continue with Google" className="w-full" />
      <PasskeySignInButton onDone={onDone} className="w-full" />
      <div className="oz-divider">or with email</div>
      <Input
        id="signin-email"
        autoFocus={returnFocus}
        type="email"
        autoComplete={conditionalPasskey ? "username webauthn" : "email"}
        placeholder="you@example.com"
        label="Email address"
        leading={<PlainIcon name="mail" />}
        error={form.formState.errors.email?.message}
        {...form.register("email")}
      />
      <PasswordInput
        leading={<PlainIcon name="lock" />}
        id="signin-password"
        label="Password"
        placeholder="Enter your password"
        autoComplete="current-password"
        error={form.formState.errors.password?.message}
        {...form.register("password")}
      />
      <AuthFieldError>{formError}</AuthFieldError>
      <Button
        type="submit"
        size="lg"
        disabled={form.formState.isSubmitting}
        loading={form.formState.isSubmitting}
        statusLabels={{ pending: "Signing in…" }}
        className="oz-action"
      >
        Sign in
      </Button>
      <div className="oz-secondary">
        <button type="button" className="oz-link" onClick={() => onOtp(form.getValues("email"))}>
          <PlainIcon name="mail" size={14} /> Email a code instead
        </button>
        <Link href={forgotHref(email)} prefetch={false} className="oz-link">
          Forgot password?
        </Link>
      </div>
    </form>
  );
}

/** Hand the typed email to the reset page so the reader doesn't retype it. */
function forgotHref(email: string) {
  const params = new URLSearchParams();
  if (email) params.set("email", email);
  return `/forgot-password${params.size ? `?${params}` : ""}`;
}

/* ------------------------------------------------------------- OTP login */

function OtpStep({
  mode,
  code,
  setCode,
  status,
  error,
  hint,
  onStatus,
  onError,
  onHint,
  onDone,
  onRequested,
  onRestart,
  onBackToCredentials,
}: {
  mode: Extract<SignInStep, { step: "otp" }>;
  code: string;
  setCode: (code: string) => void;
  status: OtpStatus;
  error: string;
  hint: React.ReactNode;
  onStatus: (status: OtpStatus) => void;
  onError: (message: string) => void;
  onHint: (hint: React.ReactNode) => void;
  onDone: (email: string) => void;
  onRequested: (email: string) => void;
  onRestart: () => void;
  onBackToCredentials: () => void;
}) {
  const requestForm = useForm<OtpRequestValues>({
    resolver: zodResolver(otpRequestSchema),
    defaultValues: { email: mode.email },
  });
  if (mode.stage === "request") {
    return (
      <div className="oz-form">
        <StepHeading title="Sign in with a code">
          We’ll email you a six-digit sign-in code.
        </StepHeading>
        <form
          className="oz-fields"
          onSubmit={requestForm.handleSubmit(async (values) => {
            onError("");
            onStatus("idle");
            try {
              await withAuthTimeout(sendSignInOtp(values.email));
              onRequested(values.email);
            } catch (caught) {
              onError(
                caught instanceof EmailAuthError
                  ? authFailureCopy(caught.reason, caught.retryAfterSeconds)
                  : "Could not send the code.",
              );
            }
          })}
        >
          <Input
            id="otp-email"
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
            disabled={requestForm.formState.isSubmitting}
            loading={requestForm.formState.isSubmitting}
            statusLabels={{ pending: "Sending…" }}
            className="oz-action"
          >
            Email me the code
          </Button>
          <button type="button" onClick={onBackToCredentials} className="oz-link text-sm">
            Back to sign in
          </button>
        </form>
      </div>
    );
  }

  async function verify(next: string) {
    if (status === "verifying" || next.length !== 6) return;
    onStatus("verifying");
    onError("");
    try {
      await withAuthTimeout(signInWithOtp({ email: mode.email, code: next }));
      onStatus("success");
      onDone(mode.email);
    } catch (caught) {
      onStatus("error");
      onError(
        caught instanceof EmailAuthError
          ? authFailureCopy(caught.reason, caught.retryAfterSeconds)
          : "Could not verify the code.",
      );
    }
  }

  async function resend() {
    await withAuthTimeout(sendSignInOtp(mode.email));
    onHint("A new code is on its way.");
    onError("");
  }

  return (
    <div className="oz-form">
      <StepHeading title="Check your email">
        A 6-digit code is on its way to{" "}
        <span className="break-words font-medium text-foreground">{mode.email}</span>.
      </StepHeading>

      <div className="oz-fields">
        <OtpRail
          channel="email"
          value={code}
          onValueChange={(next) => {
            setCode(next);
            if (status === "error") onStatus("idle");
          }}
          onComplete={verify}
          status={status}
          error={error}
          hint={hint}
          resend={{ seconds: 30, onResend: resend }}
          onBack={onRestart}
          backLabel="Use a different email"
          autoFocus
        />

        <Button
          type="button"
          size="lg"
          disabled={code.length !== 6 || status === "verifying"}
          loading={status === "verifying"}
          statusLabels={{ pending: "Verifying…" }}
          onClick={() => void verify(code)}
          className="oz-action"
        >
          Verify and sign in
        </Button>
        {/* Kept as an explicit control for keyboard users; the rail also
          checks itself the moment the sixth digit lands. */}
        <span className="sr-only" aria-live="polite">
          {status === "verifying" ? "Verifying the code" : ""}
        </span>
        <button type="button" onClick={onBackToCredentials} className="oz-link text-sm">
          Back to sign in
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- TOTP step */

function TotpStep({
  email,
  code,
  setCode,
  status,
  error,
  onStatus,
  onError,
  onDone,
  onBackToCredentials,
}: {
  email: string;
  code: string;
  setCode: (code: string) => void;
  status: OtpStatus;
  error: string;
  onStatus: (status: OtpStatus) => void;
  onError: (message: string) => void;
  onDone: (email: string) => void;
  onBackToCredentials: () => void;
}) {
  async function verify(next: string) {
    if (status === "verifying" || next.length !== 6) return;
    onStatus("verifying");
    onError("");
    try {
      await withAuthTimeout(verifyTotpSignIn(next));
      onStatus("success");
      onDone(email);
    } catch (caught) {
      onStatus("error");
      onError(
        caught instanceof EmailAuthError
          ? authFailureCopy(caught.reason, caught.retryAfterSeconds)
          : "Could not verify the code.",
      );
    }
  }

  return (
    <div className="oz-form">
      <StepHeading title="Two-factor check">
        Enter the 6-digit code from your authenticator app
        {email ? (
          <>
            {" "}
            for <span className="break-words font-medium text-foreground">{email}</span>
          </>
        ) : null}
        .
      </StepHeading>

      <div className="oz-fields">
        <OtpRail
          channel="authenticator"
          value={code}
          onValueChange={(next) => {
            setCode(next);
            if (status === "error") onStatus("idle");
          }}
          onComplete={verify}
          status={status}
          error={error}
          resend={null}
          onBack={onBackToCredentials}
          backLabel="Use password instead"
          autoFocus
        />

        <Button
          type="button"
          size="lg"
          disabled={code.length !== 6 || status === "verifying"}
          loading={status === "verifying"}
          statusLabels={{ pending: "Verifying…" }}
          onClick={() => void verify(code)}
          className="oz-action"
        >
          Verify and sign in
        </Button>
        <button type="button" onClick={onBackToCredentials} className="oz-link text-sm">
          Back to sign in
        </button>
      </div>
    </div>
  );
}

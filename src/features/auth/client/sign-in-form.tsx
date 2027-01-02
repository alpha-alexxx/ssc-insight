"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AccountLink, useInternalAuthBack } from "@/features/auth/client/auth-shell";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  authFailureCopy,
  EmailAuthError,
  sendSignInOtp,
  signInEmail,
  signInWithOtp,
  verifyBackupCode,
  verifyTotpSignIn,
} from "@/features/auth/email-client";
import {
  backupCodeSchema,
  otpRequestSchema,
  signInEmailSchema,
  type BackupCodeValues,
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
import { OtpRail, type OtpResendResult, type OtpStatus } from "@/features/auth/client/otp-rail";
import { SuccessPanel } from "@/features/auth/client/success-panel";
import { Afterglow, type AfterglowHandle } from "@/features/auth/client/afterglow";
import { useAfterglowColors } from "@/features/auth/client/afterglow-light";
import { withAuthTimeout } from "@/features/auth/client/with-auth-timeout";
import { StepHeading } from "@/features/auth/client/step-heading";
import { PlainIcon } from "@/components/ui/icon";
import { useAuthAttempt, type AuthAttemptController } from "@/features/auth/client/auth-attempt";

type SignInStep =
  | { step: "credentials" }
  | { step: "otp"; stage: "request" | "verify"; email: string }
  | { step: "totp"; email: string; method?: "authenticator" | "backup" };

export function SignInForm() {
  const router = useRouter();
  const auth = useAuthAttempt();
  // A callback ref keeps the imperative animation handle out of render-time refs.
  const [glow, setGlow] = useState<AfterglowHandle | null>(null);
  const colors = useAfterglowColors();
  const [step, setStep] = useState<SignInStep>({ step: "credentials" });
  const [done, setDone] = useState<{ email: string } | null>(null);
  const [code, setCode] = useState("");
  const [codeStatus, setCodeStatus] = useState<OtpStatus>("idle");
  const [codeError, setCodeError] = useState("");
  const [resendRetryAfter, setResendRetryAfter] = useState<number | null>(null);

  /* Start navigation immediately; the optional light must never delay access. */
  useEffect(() => {
    if (done) router.replace("/dashboard?welcome=1");
  }, [done, router]);

  function succeed(email: string) {
    if (glow) void Promise.resolve(glow.play()).catch(() => undefined);
    setDone({ email });
  }

  const leaveCodeStep = useCallback(() => {
    setCode("");
    setCodeStatus("idle");
    setCodeError("");
    setResendRetryAfter(null);
  }, []);

  const backToCredentials = useCallback(() => {
    leaveCodeStep();
    setStep({ step: "credentials" });
  }, [leaveCodeStep]);

  const internalBack = useCallback(() => {
    if (step.step === "totp") {
      if (step.method === "backup") setStep({ step: "totp", email: step.email });
      else backToCredentials();
      return;
    }
    if (step.step === "otp") {
      if (step.stage === "verify") {
        leaveCodeStep();
        setStep({ step: "otp", stage: "request", email: step.email });
      } else backToCredentials();
    }
  }, [step, leaveCodeStep, backToCredentials]);

  useInternalAuthBack(!done && step.step !== "credentials" ? internalBack : null, auth.pending);

  const stepKey = done
    ? "done"
    : step.step === "totp"
      ? `totp-${step.method ?? "authenticator"}`
      : step.step === "otp"
        ? `otp-${step.stage}`
        : "credentials";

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
                  attempt={auth}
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
                attempt={auth}
                mode={step}
                code={code}
                status={codeStatus}
                error={codeError}
                retryAfterSeconds={resendRetryAfter}
                onCodeChange={(next) => {
                  setCode(next);
                  setCodeStatus("idle");
                  setCodeError("");
                }}
                onStatus={setCodeStatus}
                onError={setCodeError}
                onRetryAfter={setResendRetryAfter}
                onDone={succeed}
                onRequested={(email) => setStep({ step: "otp", stage: "verify", email })}
                onRestart={() => {
                  leaveCodeStep();
                  setStep({ step: "otp", stage: "request", email: step.email });
                }}
                onBackToCredentials={backToCredentials}
              />
            ) : null}

            {step.step === "totp" && (step.method ?? "authenticator") === "authenticator" ? (
              <TotpStep
                attempt={auth}
                email={step.email}
                code={code}
                status={codeStatus}
                error={codeError}
                onCodeChange={(next) => {
                  setCode(next);
                  setCodeStatus("idle");
                  setCodeError("");
                }}
                onStatus={setCodeStatus}
                onError={setCodeError}
                onDone={succeed}
                onBackupCode={() => setStep({ step: "totp", email: step.email, method: "backup" })}
                onBackToCredentials={backToCredentials}
              />
            ) : null}

            {step.step === "totp" && step.method === "backup" ? (
              <BackupCodeStep
                attempt={auth}
                email={step.email}
                onDone={succeed}
                onBack={() => setStep({ step: "totp", email: step.email })}
              />
            ) : null}
          </div>
        )}
      </div>
    </Afterglow>
  );
}

function failureCopy(error: unknown, fallback: string) {
  return error instanceof EmailAuthError
    ? authFailureCopy(error.reason, error.retryAfterSeconds)
    : fallback;
}

function SignInCredentialsForm({
  attempt,
  onDone,
  onTwoFactor,
  onOtp,
}: {
  attempt: AuthAttemptController;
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
  const conditionalPasskey = useConditionalPasskeySignIn(onDone);

  return (
    <form
      className="oz-fields"
      onSubmit={form.handleSubmit(async (values) => {
        const token = attempt.begin("password");
        if (!token) return;
        setFormError("");
        try {
          const outcome = await withAuthTimeout(signInEmail(values));
          if (!attempt.isCurrent(token)) return;
          if (outcome.status === "two-factor-required") onTwoFactor(values.email);
          else {
            form.resetField("password");
            onDone(values.email);
          }
        } catch (error) {
          if (attempt.isCurrent(token)) {
            setFormError(failureCopy(error, "Sign-in failed. Please retry."));
          }
        } finally {
          attempt.finish(token);
        }
      })}
    >
      <GoogleSignInButton
        label="Continue with Google"
        className="w-full"
        disabled={attempt.pending}
        attempt={attempt}
        onError={setFormError}
      />
      <PasskeySignInButton onDone={onDone} className="w-full" attempt={attempt} />
      <div className="oz-divider">or with email</div>
      <Input
        id="signin-email"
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
        disabled={attempt.pending}
        loading={form.formState.isSubmitting}
        statusLabels={{ pending: "Signing in…" }}
        className="oz-action"
      >
        Sign in
      </Button>
      <div className="oz-secondary">
        <button
          type="button"
          className="oz-link"
          disabled={attempt.pending}
          onClick={() => onOtp(form.getValues("email"))}
        >
          <PlainIcon name="mail" size={14} /> Email a code instead
        </button>
        <Link href={forgotHref(email)} prefetch={false} className="oz-link">
          Forgot password?
        </Link>
      </div>
    </form>
  );
}

function forgotHref(email: string) {
  const params = new URLSearchParams();
  if (email) params.set("email", email);
  return `/forgot-password${params.size ? `?${params}` : ""}`;
}

type CodeStepProps = {
  attempt: AuthAttemptController;
  code: string;
  status: OtpStatus;
  error: string;
  onCodeChange: (code: string) => void;
  onStatus: (status: OtpStatus) => void;
  onError: (message: string) => void;
  onDone: (email: string) => void;
  onBackToCredentials: () => void;
};

function OtpStep({
  attempt,
  mode,
  retryAfterSeconds,
  onRetryAfter,
  onCodeChange,
  onStatus,
  onError,
  onDone,
  onRequested,
  onRestart,
  onBackToCredentials,
  ...codeProps
}: CodeStepProps & {
  mode: Extract<SignInStep, { step: "otp" }>;
  retryAfterSeconds: number | null;
  onRetryAfter: (seconds: number | null) => void;
  onRequested: (email: string) => void;
  onRestart: () => void;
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
            const token = attempt.begin("email-code-request");
            if (!token) return;
            onError("");
            try {
              await withAuthTimeout(sendSignInOtp(values.email));
              if (attempt.isCurrent(token)) onRequested(values.email);
            } catch (caught) {
              if (attempt.isCurrent(token)) {
                onError(failureCopy(caught, "Could not send the code."));
              }
            } finally {
              attempt.finish(token);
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
            error={requestForm.formState.errors.email?.message}
            {...requestForm.register("email")}
          />
          <AuthFieldError>{codeProps.error}</AuthFieldError>
          <Button
            type="submit"
            size="lg"
            disabled={attempt.pending}
            loading={requestForm.formState.isSubmitting}
            statusLabels={{ pending: "Sending…" }}
            className="oz-action"
          >
            Email me the code
          </Button>
          <button
            type="button"
            onClick={onBackToCredentials}
            disabled={attempt.pending}
            className="oz-link oz-secondary-action text-sm"
          >
            Back to sign in
          </button>
        </form>
      </div>
    );
  }

  async function verify(next: string) {
    if (next.length !== 6) return;
    const token = attempt.begin("email-code-verify");
    if (!token) return;
    onStatus("verifying");
    onError("");
    try {
      await withAuthTimeout(signInWithOtp({ email: mode.email, code: next }));
      if (!attempt.isCurrent(token)) return;
      onStatus("success");
      onDone(mode.email);
    } catch (caught) {
      if (!attempt.isCurrent(token)) return;
      onStatus("error");
      onError(failureCopy(caught, "Could not verify the code."));
    } finally {
      attempt.finish(token);
    }
  }

  async function resend(): Promise<OtpResendResult> {
    const token = attempt.begin("email-code-resend");
    if (!token) throw new EmailAuthError("unavailable", "Another attempt is in progress.");
    try {
      await withAuthTimeout(sendSignInOtp(mode.email));
      if (attempt.isCurrent(token)) onRetryAfter(null);
      return {};
    } catch (caught) {
      if (caught instanceof EmailAuthError) onRetryAfter(caught.retryAfterSeconds);
      throw caught;
    } finally {
      attempt.finish(token);
    }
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
          value={codeProps.code}
          onValueChange={onCodeChange}
          onComplete={verify}
          resend={{ seconds: 30, retryAfterSeconds, onResend: resend }}
          onBack={onRestart}
          backLabel="Use a different email"
          {...codeProps}
        />
        <Button
          type="button"
          size="lg"
          disabled={codeProps.code.length !== 6 || attempt.pending}
          loading={codeProps.status === "verifying"}
          statusLabels={{ pending: "Verifying…" }}
          onClick={() => void verify(codeProps.code)}
          className="oz-action"
        >
          Verify and sign in
        </Button>
        <span className="sr-only" aria-live="polite">
          {codeProps.status === "verifying" ? "Verifying the code" : ""}
        </span>
        <button
          type="button"
          onClick={onBackToCredentials}
          disabled={attempt.pending}
          className="oz-link oz-secondary-action text-sm"
        >
          Back to sign in
        </button>
      </div>
    </div>
  );
}

function TotpStep({
  attempt,
  email,
  onCodeChange,
  onStatus,
  onError,
  onDone,
  onBackupCode,
  onBackToCredentials,
  ...codeProps
}: CodeStepProps & {
  email: string;
  onBackupCode: () => void;
}) {
  async function verify(next: string) {
    if (next.length !== 6) return;
    const token = attempt.begin("totp");
    if (!token) return;
    onStatus("verifying");
    onError("");
    try {
      await withAuthTimeout(verifyTotpSignIn(next));
      if (!attempt.isCurrent(token)) return;
      onStatus("success");
      onDone(email);
    } catch (caught) {
      if (!attempt.isCurrent(token)) return;
      onStatus("error");
      onError(failureCopy(caught, "Could not verify the code."));
    } finally {
      attempt.finish(token);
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
          value={codeProps.code}
          onValueChange={onCodeChange}
          onComplete={verify}
          resend={null}
          onBack={onBackToCredentials}
          backLabel="Back"
          {...codeProps}
        />
        <Button
          type="button"
          size="lg"
          disabled={codeProps.code.length !== 6 || attempt.pending}
          loading={codeProps.status === "verifying"}
          statusLabels={{ pending: "Verifying…" }}
          onClick={() => void verify(codeProps.code)}
          className="oz-action"
        >
          Verify and sign in
        </Button>
        <span className="sr-only" aria-live="polite">
          {codeProps.status === "verifying" ? "Verifying the code" : ""}
        </span>
        <button
          type="button"
          onClick={onBackupCode}
          disabled={attempt.pending}
          className="oz-link oz-secondary-action text-sm"
        >
          Use a backup code
        </button>
      </div>
    </div>
  );
}

function BackupCodeStep({
  attempt,
  email,
  onDone,
  onBack,
}: {
  attempt: AuthAttemptController;
  email: string;
  onDone: (email: string) => void;
  onBack: () => void;
}) {
  const [error, setError] = useState("");
  const form = useForm<BackupCodeValues>({
    resolver: zodResolver(backupCodeSchema),
    defaultValues: { code: "" },
  });

  return (
    <div className="oz-form">
      <StepHeading title="Use a backup code">
        Paste one of the codes you saved when you enabled two-factor sign-in.
      </StepHeading>
      <form
        className="oz-fields"
        onSubmit={form.handleSubmit(async ({ code }) => {
          const token = attempt.begin("backup-code");
          if (!token) return;
          setError("");
          try {
            await withAuthTimeout(verifyBackupCode(code));
            if (attempt.isCurrent(token)) onDone(email);
          } catch (caught) {
            if (attempt.isCurrent(token)) {
              setError(failureCopy(caught, "Could not verify the backup code."));
            }
          } finally {
            attempt.finish(token);
          }
        })}
      >
        <Input
          id="totp-backup-code"
          type="text"
          autoComplete="one-time-code"
          label="Backup code"
          placeholder="Enter a saved backup code"
          hint="Single-use. This code cannot be used again. Keep your remaining codes private."
          error={form.formState.errors.code?.message}
          {...form.register("code")}
        />
        <AuthFieldError>{error}</AuthFieldError>
        <Button
          type="submit"
          size="lg"
          disabled={attempt.pending}
          loading={form.formState.isSubmitting}
          statusLabels={{ pending: "Verifying…" }}
          className="oz-action"
        >
          Verify backup code
        </Button>
        <button
          type="button"
          onClick={onBack}
          disabled={attempt.pending}
          className="oz-link oz-secondary-action text-sm"
        >
          Use authenticator code instead
        </button>
      </form>
    </div>
  );
}

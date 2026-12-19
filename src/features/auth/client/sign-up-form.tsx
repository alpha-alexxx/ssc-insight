"use client";

import { useEffect, useState } from "react";
import { AccountLink } from "@/features/auth/client/auth-shell";
import { useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { authFailureCopy, EmailAuthError, signUpEmail } from "@/features/auth/email-client";
import { registerEmailSchema, type RegisterEmailValues } from "@/features/auth/email-schemas";
import { GoogleSignInButton } from "@/features/auth/client/google-sign-in-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { AuthFieldError } from "@/features/auth/client/auth-field-error";
import { SuccessPanel } from "@/features/auth/client/success-panel";
import { Afterglow, type AfterglowHandle } from "@/features/auth/client/afterglow";
import { useAfterglowColors } from "@/features/auth/client/afterglow-light";
import { withAuthTimeout } from "@/features/auth/client/with-auth-timeout";
import { StepHeading } from "@/features/auth/client/step-heading";
import { PlainIcon } from "@/components/ui/icon";

/** The same beat sign-in uses: let the light cross the card, then redirect. */
const SUCCESS_HOLD_MS = 1100;

/**
 * Registration with Google or email.
 *
 * Google (the brand mark carried in the shared Button), or name + email +
 * password with the see-password affordance that comes with the Hairline
 * password input and the schema's honest rule beside it. A new email account
 * starts empty, and the copy says so plainly: a reader with an existing Google
 * workspace must not expect the two to merge.
 *
 * Success plays Afterglow over the card and then replaces history with
 * `/dashboard?welcome=1`. The password is cleared before the light runs.
 */
export function SignUpForm() {
  const router = useRouter();
  const reduced = useInteractionReducedMotion();
  // The Afterglow handle is state, not a ref: the submit handlers are
  // closures React compiles, and reading a ref inside one is exactly what
  // the refs rule forbids. A callback ref keeps the handle in render state.
  const [glow, setGlow] = useState<AfterglowHandle | null>(null);
  const colors = useAfterglowColors();
  const [done, setDone] = useState<{ email: string } | null>(null);
  const form = useForm<RegisterEmailValues>({
    resolver: zodResolver(registerEmailSchema),
    defaultValues: { name: "", email: "", password: "" },
    mode: "onTouched",
  });
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(
      () => router.replace("/dashboard?welcome=1"),
      reduced ? 0 : SUCCESS_HOLD_MS,
    );
    return () => window.clearTimeout(timer);
  }, [done, reduced, router]);

  function succeed(email: string) {
    form.reset();
    const update = () => {
      setDone({ email });
    };
    const handle = glow;
    if (!handle) {
      update();
      return;
    }
    void Promise.resolve(handle.play(update)).catch(update);
  }

  return (
    <Afterglow ref={setGlow} colors={colors} className="w-full">
      <div className="oz-content">
        {done ? (
          <SuccessPanel
            title="Workspace created"
            description={<>{done.email} is ready. Opening your dashboard…</>}
          />
        ) : (
          <div className="oz-form">
            <StepHeading title="Create account">Create your personal workspace.</StepHeading>
            <form
              className="oz-fields"
              onSubmit={form.handleSubmit(async (values) => {
                setFormError("");
                try {
                  await withAuthTimeout(signUpEmail(values));
                  succeed(values.email);
                } catch (error) {
                  setFormError(
                    error instanceof EmailAuthError
                      ? authFailureCopy(error.reason, error.retryAfterSeconds)
                      : "Could not create the account. Please retry.",
                  );
                }
              })}
            >
              <GoogleSignInButton label="Continue with Google" className="w-full" />
              <div className="oz-divider">or with email</div>
              <Input
                id="signup-name"
                autoComplete="name"
                placeholder="Your name"
                label="Name"
                leading={<PlainIcon name="user" />}
                error={form.formState.errors.name?.message}
                {...form.register("name")}
              />
              <Input
                id="signup-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                label="Email address"
                leading={<PlainIcon name="mail" />}
                error={form.formState.errors.email?.message}
                {...form.register("email")}
              />
              <PasswordInput
                leading={<PlainIcon name="lock" />}
                id="signup-password"
                autoComplete="new-password"
                label="Password"
                placeholder="At least 8 characters"
                error={form.formState.errors.password?.message}
                {...form.register("password")}
              />
              <AuthFieldError>{formError}</AuthFieldError>
              <Button
                type="submit"
                size="lg"
                disabled={form.formState.isSubmitting}
                loading={form.formState.isSubmitting}
                statusLabels={{ pending: "Creating account…" }}
                className="oz-action"
              >
                Create account
              </Button>
              <p className="text-center text-[13px] leading-snug text-muted-foreground">
                A new account starts empty, separate from your Google workspace.
              </p>
            </form>
            <div className="oz-switch">
              Already have an account? <AccountLink href="/sign-in">Sign in</AccountLink>
            </div>
          </div>
        )}
      </div>
    </Afterglow>
  );
}

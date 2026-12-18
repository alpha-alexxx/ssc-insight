import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { GoogleGlyph } from "@/features/auth/client/google-glyph";
import { PlainIcon } from "@/components/ui/icon";
import { AuthLoading } from "@/features/auth/client/auth-loading";
import { AuthFieldError } from "@/features/auth/client/auth-field-error";
import { OtpRail } from "@/features/auth/client/otp-rail";
import {
  otpRequestSchema,
  otpResetSchema,
  registerEmailSchema,
  signInEmailSchema,
} from "@/features/auth/email-schemas";
import { OrbitLogo } from "@/features/auth/client/orbit-art";
import { type Screen } from "./screens";

export const screens: Record<Screen, string> = {
  "sign-in": "Sign in",
  "sign-up": "Create account",
  request: "Email a code",
  email: "Email verification",
  totp: "Authenticator",
  reset: "Forgot password",
  "reset-code": "Reset code",
  password: "New password",
  loading: "Loading",
  error: "Sign-in error",
  success: "Signed in",
  created: "Account created",
  changed: "Password changed",
};

const titles: Record<Screen, string> = {
  ...screens,
  request: "Sign in with a code",
  email: "Check your email",
  totp: "Two-factor check",
  reset: "Reset your password",
  "reset-code": "Check your email",
  password: "Set a new password",
  error: "Sign in",
  success: "You’re in",
  created: "Workspace created",
  changed: "Password updated",
};

function Heading({ screen, children }: { screen: Screen; children?: ReactNode }) {
  return (
    <header className="oz-heading">
      <h1 tabIndex={-1}>{titles[screen]}</h1>
      {children && <p>{children}</p>}
    </header>
  );
}

export type Navigate = (to: Screen, email?: string, code?: string) => void;
function LinkButton({ children, click }: { children: ReactNode; click: () => void }) {
  return (
    <button className="oz-link" type="button" onClick={click}>
      {children}
    </button>
  );
}

function Verification({ screen, email, go }: { screen: Screen; email: string; go: Navigate }) {
  const [code, setCode] = useState("");
  const [rejected, setRejected] = useState(false);
  const reset = screen === "reset-code";
  const totp = screen === "totp";
  const back = () => go(reset ? "reset" : totp ? "sign-in" : "request", email);
  return (
    <>
      <Heading screen={screen}>
        {totp ? (
          "Enter the six digits from your authenticator app."
        ) : (
          <>
            Enter the six-digit code for <strong>{email}</strong>.
          </>
        )}
      </Heading>
      <OtpRail
        channel={totp ? "authenticator" : "email"}
        value={code}
        onValueChange={(next) => {
          setCode(next);
          if (next) setRejected(false);
        }}
        status={rejected ? "error" : "idle"}
        error="That code didn’t match. Try 123456."
        onComplete={(digits) => {
          if (reset) go("password", email, digits);
          else if (digits === "123456") go("success");
          else setRejected(true);
        }}
        hint="Use 123456 in this preview."
        onBack={back}
        backLabel={totp ? "Back to sign in" : "Change email"}
        resend={totp ? null : { seconds: 10, onResend: () => setRejected(false) }}
      />
    </>
  );
}

export function SampleForm({
  screen,
  email,
  go,
  resetCode,
}: {
  screen: Screen;
  email: string;
  go: Navigate;
  resetCode: string;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const emailField = useRef<HTMLInputElement>(null);
  const [failure, setFailure] = useState(screen === "error");
  const register = screen === "sign-up";
  const reset = screen === "reset";
  const password = screen === "password";

  const login = screen === "sign-in" || screen === "error";
  if (screen === "loading") return <AuthLoading task="sign-in" />;
  if (screen === "email" || screen === "totp" || screen === "reset-code")
    return <Verification screen={screen} email={email} go={go} />;
  if (screen === "created" || screen === "success" || screen === "changed")
    return (
      <div className="text-center" role="status">
        <OrbitLogo symbol />
        <Heading screen={screen}>
          {screen === "changed" ? "Sign in with your new password." : "Your workspace is ready."}
        </Heading>
        {screen === "changed" && (
          <Button size="lg" className="oz-action" onClick={() => go("sign-in")}>
            Go to sign in
          </Button>
        )}
      </div>
    );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const result = register
      ? registerEmailSchema.safeParse(data)
      : login
        ? signInEmailSchema.safeParse(data)
        : password
          ? otpResetSchema.safeParse({ ...data, email, code: resetCode })
          : otpRequestSchema.safeParse(data);
    if (!result.success) {
      const messages: Record<string, string> = {};
      for (const issue of result.error.issues) messages[String(issue.path[0])] ??= issue.message;
      setErrors(messages);
      form.querySelector<HTMLInputElement>(`[name="${Object.keys(messages)[0]}"]`)?.focus();
      return;
    }
    if (password && resetCode !== "123456") {
      setFailure(true);
      setErrors({});
      return;
    }
    go(
      register
        ? "created"
        : login
          ? "success"
          : password
            ? "changed"
            : reset
              ? "reset-code"
              : "email",
      result.data.email,
    );
  }
  const submitText = register
    ? "Create account"
    : login
      ? "Sign in"
      : password
        ? "Set password"
        : "Send code";
  const describe = register
    ? "Create your personal workspace."
    : login
      ? "Sign in to open your workspace."
      : password
        ? "Use at least 8 characters."
        : reset
          ? "If there’s an account for this email, we’ll send a six-digit reset code."
          : "We’ll email you a six-digit sign-in code.";
  return (
    <form
      noValidate
      onSubmit={submit}
      className="oz-form"
      onChange={(e) => {
        setFailure(false);
        if (!(e.target instanceof HTMLInputElement)) return;
        const field = e.target.name;
        if (errors[field]) setErrors({ ...errors, [field]: "" });
      }}
    >
      <Heading screen={screen}>{describe}</Heading>
      <div className="oz-fields">
        {(login || register) && (
          <>
            <Button
              size="lg"
              variant="secondary"
              icon={<GoogleGlyph size={18} />}
              onClick={() => go(register ? "created" : "success")}
            >
              Continue with Google
            </Button>
            <div className="oz-divider">or with email</div>
          </>
        )}
        {register && (
          <Input
            label="Name"
            name="name"
            placeholder="Your name"
            autoComplete="name"
            error={errors.name}
            leading={<PlainIcon name="user" />}
          />
        )}
        {!password && (
          <Input
            ref={emailField}
            name="email"
            type="email"
            label="Email address"
            placeholder="you@example.com"
            autoComplete="email"
            defaultValue={email}
            error={errors.email}
            leading={<PlainIcon name="mail" />}
          />
        )}
        {(register || login || password) && (
          <PasswordInput
            name={password ? "newPassword" : "password"}
            label={password ? "New password" : "Password"}
            placeholder={login ? "Enter your password" : "At least 8 characters"}
            autoComplete={login ? "current-password" : "new-password"}
            error={password ? errors.newPassword : errors.password}
            leading={<PlainIcon name="lock" />}
          />
        )}
        {password && (
          <PasswordInput
            name="confirmPassword"
            label="Confirm password"
            placeholder="Repeat your password"
            autoComplete="new-password"
            error={errors.confirmPassword}
            leading={<PlainIcon name="lock" />}
          />
        )}
        {failure && (
          <AuthFieldError>
            {password ? (
              <>
                That reset code didn’t match.{" "}
                <LinkButton click={() => go("reset-code", email)}>Enter the code again</LinkButton>
              </>
            ) : (
              "That email or password didn’t match. Try again or reset your password."
            )}
          </AuthFieldError>
        )}
        <Button type="submit" size="lg" className="oz-action">
          {submitText}
        </Button>
        {login && (
          <div className="oz-secondary">
            <button
              type="button"
              className="oz-link"
              onClick={() => go("request", emailField.current?.value)}
            >
              <PlainIcon name="mail" size={14} />
              Email a code instead
            </button>
            <button
              type="button"
              className="oz-link"
              onClick={() => go("reset", emailField.current?.value)}
            >
              Forgot password?
            </button>
          </div>
        )}
        {register && (
          <p className="text-center text-[13px] leading-snug text-muted-foreground">
            A new account starts empty, separate from your Google workspace.
          </p>
        )}
      </div>
      <div className="oz-switch">
        {login ? (
          <>
            New to Orbit Zone?{" "}
            <LinkButton click={() => go("sign-up")}>Create an account</LinkButton>
          </>
        ) : (
          <>
            {register && "Already have an account? "}
            <LinkButton click={() => go("sign-in")}>
              {register ? "Sign in" : "Back to sign in"}
            </LinkButton>
          </>
        )}
      </div>
    </form>
  );
}

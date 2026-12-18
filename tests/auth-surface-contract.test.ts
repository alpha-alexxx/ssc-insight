import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** Source with comments removed — these checks are about code, not prose. */
function code(text: string) {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

const shell = source("src/features/auth/client/auth-shell.tsx");
const layout = source("src/app/(auth)/layout.tsx");
const stage = source("src/features/auth/client/stage.tsx");
const artwork = source("src/features/auth/client/orbit-art.tsx");
const styles = source("src/features/auth/client/stage.css");
const rail = source("src/features/auth/client/otp-rail.tsx");
const successPanel = source("src/features/auth/client/success-panel.tsx");
const light = source("src/features/auth/client/afterglow-light.ts");
const timeoutHelper = source("src/features/auth/client/with-auth-timeout.ts");
const signIn = source("src/features/auth/client/sign-in-form.tsx");
const signUp = source("src/features/auth/client/sign-up-form.tsx");
const forgot = source("src/features/auth/client/forgot-form.tsx");
const landing = source("src/components/landing/orbit/landing.tsx");
const pages = [
  "src/app/(auth)/sign-in/page.tsx",
  "src/app/(auth)/sign-up/page.tsx",
  "src/app/(auth)/forgot-password/page.tsx",
].map((path) => ({ path, text: source(path) }));

test("one persistent layout hosts the public auth pages and leaves session checks on the server", () => {
  for (const { path, text } of pages) {
    assert.doesNotMatch(
      text,
      /@\/components\/hyperblur\//,
      `${path} must not render a Hyperblur original`,
    );
    assert.match(text, /await requireUser\(\)/);
    assert.match(text, /redirect\("\/dashboard"\)/);
    assert.doesNotMatch(text, /<AuthShell/);
  }
  assert.match(layout, /<AuthShell>\{children\}<\/AuthShell>/);
  assert.match(shell, /<Stage/);
  assert.match(stage, /<ThemeToggle/);
  assert.match(stage, /<OrbitArt/);
  assert.match(successPanel, /<OrbitLogo symbol/);
  for (const text of [shell, stage, artwork, signIn, signUp, forgot]) {
    assert.doesNotMatch(text, /tools\/orbit-auth|SampleForm|brand-panel|auth-card/);
  }
  // The rail is the forms' control, not the shell's chrome.
  assert.match(signIn, /@\/features\/auth\/client\/otp-rail/);
  assert.match(forgot, /@\/features\/auth\/client\/otp-rail/);
});

test("route failures retain the shared composition and offer a public exit", () => {
  for (const { path } of pages) {
    const boundary = source(path.replace("page.tsx", "error.tsx"));
    assert.match(boundary, /<AuthRouteError/);
    assert.match(boundary, /retry=\{retry\}/);
    assert.match(source(path.replace("page.tsx", "loading.tsx")), /<AuthLoading task=/);
  }
  const failure = source("src/features/auth/client/auth-route-error.tsx");
  assert.match(failure, /role="alert"/);
  assert.match(failure, /onClick=\{retry\}/);
  assert.match(failure, /href="\/"/);
});

test("every auth surface is token-coloured and reduced-motion aware", () => {
  for (const [name, text] of [
    ["stage", styles],
    ["otp-rail", rail],
  ] as const) {
    assert.match(text, /prefers-reduced-motion/, `${name} needs a reduced-motion block`);
    assert.doesNotMatch(code(text), /#[0-9a-fA-F]{6}\b/, `${name} must not hard-code a colour`);
    // Every animation/transition is neutralised by the media block that
    // follows it; a decorative effect that keeps running is a defect.
    assert.match(text, /animation: none/, `${name} must stop its animations`);
  }
  // The light needs concrete colours, so its fallbacks are the one exception.
  assert.match(light, /FALLBACK_AFTERGLOW_COLORS/);
  assert.doesNotMatch(code(shell), /#[0-9a-fA-F]{6}\b/, "the shell must not hard-code a colour");
});

test("the account sweep respects reduced motion and history and exposes only the current form", () => {
  assert.match(shell, /useInteractionReducedMotion/);
  assert.match(shell, /reduced \? null : navigate/);
  assert.match(shell, /addEventListener\("popstate", cancel\)/);
  assert.match(shell, /task === route \? children : <AuthLoading/);
  assert.match(stage, /className="oz-task" inert=\{busy\}/);
  assert.match(signIn, /<AccountLink href="\/sign-up"/);
  assert.match(signUp, /<AccountLink href="\/sign-in"/);
  assert.match(signIn, /autoComplete="current-password"/);
  assert.match(signUp, /autoComplete="new-password"/);
  assert.match(forgot, /autoComplete="new-password"/);
});

test("landing account links use client navigation and Back uses browser history", () => {
  assert.match(landing, /import Link from "next\/link"/);
  assert.deepEqual(
    [...landing.matchAll(/<a\b[^>]*href="\/sign-(?:in|up)"/g)].map(([match]) => match),
    [],
    "account links must not restart the document",
  );
  assert.equal(
    [...landing.matchAll(/<Link\b[^>]*href="\/sign-(?:in|up)"/g)].length,
    5,
    "header, primary actions and footer must all use Next links",
  );

  assert.match(shell, /window\.history\.back\(\)/);
  assert.match(shell, /if \(navigation\?\.canGoBack\)/);
  assert.match(shell, /window\.history\.length <= 1/);
  assert.match(shell, /addEventListener\("beforeunload", leave/);
  assert.match(shell, /if \(backPending\.current\) return/);
  assert.match(shell, /router\.replace\("\/"\)/);
  assert.doesNotMatch(code(shell), /router\.back\(\)/);
});

test("the code rail is one real field, status-driven, with no invented channels", () => {
  assert.equal(rail.match(/<input/g)?.length, 1, "the rail must use one input");
  assert.match(rail, /autoComplete="one-time-code"/);
  assert.match(rail, /inputMode="numeric"/);
  assert.match(rail, /aria-describedby=\{messageId\}/);
  assert.match(rail, /role="status"/);
  // The outcome belongs to the form that made the call.
  for (const prop of ["status?: OtpStatus", "onComplete", "error?", "resend?"]) {
    assert.ok(rail.includes(prop), `rail lost its ${prop} contract`);
  }
  // Only the two channels that exist. No Text/Call switch, no destinations map.
  assert.match(rail, /export type OtpChannel = "email" \| "authenticator"/);
  assert.doesNotMatch(code(rail), /destinations|"sms"|"call"/);
  // An authenticator code has nothing to resend, and the copy says so.
  assert.match(signIn, /channel="authenticator"/);
  assert.match(signIn, /resend=\{null\}/);
});

test("the success beat is bounded, and reduced motion does not wait", () => {
  for (const [name, text] of [
    ["sign-in", signIn],
    ["sign-up", signUp],
  ] as const) {
    assert.match(text, /SUCCESS_HOLD_MS = 1100/, `${name} lost its bounded hold`);
    assert.match(text, /reduced \? 0 : SUCCESS_HOLD_MS/, `${name} must skip the wait`);
    assert.match(text, /router\.replace\("\/dashboard\?welcome=1"\)/, `${name} redirect target`);
    // The light runs, and the redirect is scheduled off the success state —
    // never inline after the await (that would throw the light away).
    assert.match(text, /ref=\{setGlow\}/);
    assert.match(text, /\.play\(update\)/);
    assert.match(text, /useAfterglowColors\(\)/);
  }
  // The reset flow ends on its own panel: no redirect, real next step.
  assert.doesNotMatch(code(forgot), /\/dashboard\?welcome=1/);
  assert.match(forgot, /href="\/sign-in"/);
  assert.match(successPanel, /role="status"/);
});

test("the reset flow captures the code and never claims it was verified", () => {
  assert.match(forgot, /stage === "code"/);
  // Completing the rail advances; the check happens with the new password.
  assert.match(forgot, /onComplete=\{\(\) => \{[\s\S]{0,240}setStage\("password"\)/);
  assert.match(forgot, /resetPasswordWithOtp/);
  assert.match(forgot, /caught\.reason === "invalid-code"/);
  // The wire's own copy is reused, not re-invented.
  assert.match(forgot, /authFailureCopy/);
  assert.match(signIn, /authFailureCopy/);
});

test("the auth copy stays honest about what the provider does", () => {
  for (const text of [stage, artwork, rail, signIn, signUp, forgot]) {
    assert.doesNotMatch(
      code(text),
      /\b\d{1,3}%\s+(uptime|less|faster|fewer)\b/i,
      "auth surfaces must not invent proof figures",
    );
  }
  // A frozen network never freezes the card: every wire call is bounded.
  for (const [name, text] of [
    ["sign-in", signIn],
    ["sign-up", signUp],
    ["forgot", forgot],
  ] as const) {
    assert.match(text, /withAuthTimeout\(/, `${name} must bound its auth calls`);
  }
  assert.match(timeoutHelper, /AUTH_CALL_TIMEOUT_MS/, "the bound lives in one place");
  assert.match(timeoutHelper, /EmailAuthError\(\s*"unavailable"/);

  // Both sign-in methods are always offered: availability is a property of
  // the hosted Neon Auth project, never a build flag — a method the provider
  // has not enabled fails honestly at the wire (`mapAuthWireError`), and no
  // surface hides behind a disabled "Sign-in unavailable" notice.
  assert.match(signIn, /<GoogleSignInButton/);
  assert.match(signUp, /<GoogleSignInButton/);
  for (const [name, text] of [
    ...pages.map((p) => [p.path, p.text] as const),
    ["sign-in-form", signIn],
    ["sign-up-form", signUp],
  ] as const) {
    assert.doesNotMatch(
      text,
      /GOOGLE_AUTH_ENABLED|EMAIL_AUTH_ENABLED/,
      `${name} must not gate auth on a build flag`,
    );
  }
});

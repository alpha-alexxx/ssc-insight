import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { GET } from "../src/app/auth/complete/route";

/**
 * Auth error-code contracts for SR-2: the OAuth completion redirect only
 * forwards allowlisted codes, and both error announcers render known copy
 * from an allowlist while normalizing case and never reflecting the query.
 */

const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const announcer = source("src/features/auth/client/auth-error-announcer.tsx");
const landing = source("src/components/landing/landing-error.tsx");
const completeRoute = source("src/app/auth/complete/route.ts");

function complete(url: string): Response {
  return GET(new NextRequest(url));
}

test("/auth/complete forwards only the allowlisted TWO_FACTOR_REQUIRED code", () => {
  const direct = complete("http://localhost:3000/auth/complete?error=TWO_FACTOR_REQUIRED");
  assert.equal(direct.status, 307);
  assert.equal(
    direct.headers.get("location"),
    "http://localhost:3000/sign-in?error=TWO_FACTOR_REQUIRED",
  );

  // Case-normalized input is still the same known code.
  const lowered = complete("http://localhost:3000/auth/complete?error=two_factor_required");
  assert.equal(
    lowered.headers.get("location"),
    "http://localhost:3000/sign-in?error=TWO_FACTOR_REQUIRED",
  );
});

test("/auth/complete collapses every other error to the generic oauth code", () => {
  for (const query of [
    "?error=access_denied",
    "?error=invalid_code",
    "?error=SOMETHING_NEW",
    "?error=<script>alert(1)</script>",
    "?error_description=user%20cancelled",
    "?error=&error_description=missing",
  ]) {
    const response = complete(`http://localhost:3000/auth/complete${query}`);
    assert.equal(response.status, 307, query);
    const location = response.headers.get("location") ?? "";
    assert.equal(location, "http://localhost:3000/sign-in?error=oauth", query);
    assert.doesNotMatch(location, /script|access_denied|invalid_code|SOMETHING_NEW/);
    assert.doesNotMatch(location, /error_description/, "extra params must not be forwarded");
  }

  const success = complete("http://localhost:3000/auth/complete");
  assert.equal(success.headers.get("location"), "http://localhost:3000/dashboard?welcome=1");
});

test("both error announcers keep a closed allowlist with the two-factor entry", () => {
  for (const [name, text] of [
    ["auth-error-announcer", announcer],
    ["landing-error", landing],
  ] as const) {
    assert.match(text, /TWO_FACTOR_REQUIRED:\s*\{/, `${name} needs the two-factor entry`);
    assert.match(text, /title:\s*"Two-factor sign-in required"/, `${name} title`);
    assert.match(
      text,
      /Sign in with your email and password, then enter your authenticator code\./,
      `${name} detail`,
    );
    // Codes are matched case-insensitively and unknown values fall back to OAuth.
    assert.match(text, /\.trim\(\)\.toUpperCase\(\)/, `${name} must normalize the code`);
    assert.match(text, /\?\?\s*OAUTH_COPY/, `${name} must fall back to the OAuth copy`);
    // The query value itself is never rendered, and both params are stripped.
    assert.doesNotMatch(text, /\{errorCode\}/, `${name} must not render the raw code`);
    assert.match(text, /searchParams\.delete\("error"\)/);
    assert.match(text, /searchParams\.delete\("error_description"\)/);
  }
  // The static route source keeps the same closed mapping as the runtime test.
  assert.match(completeRoute, /TWO_FACTOR_REQUIRED:\s*"TWO_FACTOR_REQUIRED"/);
  assert.match(completeRoute, /\?\?\s*"oauth"/);
});

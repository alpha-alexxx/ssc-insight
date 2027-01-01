import { createHmac, randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

/**
 * Real-auth browser journeys: password, TOTP, sign-out, and passkey
 * registration + sign-in through Chromium's CDP virtual authenticator.
 *
 * Run with `playwright.auth.config.ts` against a disposable PostgreSQL
 * database (`TEST_DATABASE_URL`). `DEV_AUTH_BYPASS` is never enabled here:
 * every session below comes from Better Auth itself.
 */

const password = "Browser-Password-123";

function uniqueEmail(label: string): string {
  return `auth-${label}-${Date.now()}-${randomUUID().slice(0, 6)}@example.test`;
}

function base32Decode(input: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean = input.replace(/=+$/g, "").toUpperCase();
  let bits = "";
  for (const char of clean) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error(`invalid base32 character: ${char}`);
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let offset = 0; offset + 8 <= bits.length; offset += 8) {
    bytes.push(Number.parseInt(bits.slice(offset, offset + 8), 2));
  }
  return Buffer.from(bytes);
}

/** RFC 6238 TOTP (HMAC-SHA1, 6 digits, 30-second period). */
function totpCode(secretBase32: string, at = Date.now()): string {
  const counter = BigInt(Math.floor(at / 1000 / 30));
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(counter);
  const digest = createHmac("sha1", base32Decode(secretBase32)).update(buffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const value =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(value % 1_000_000).padStart(6, "0");
}

async function signUpViaUi(page: Page, input: { name: string; email: string; password: string }) {
  await page.goto("/sign-up");
  await page.locator("#signup-name").fill(input.name);
  await page.locator("#signup-email").fill(input.email);
  await page.locator("#signup-password").fill(input.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard(?:\?.*)?$/, { timeout: 20_000 });
}

async function signInViaUi(page: Page, email: string, secret: string) {
  await page.goto("/sign-in");
  await page.locator("#signin-email").fill(email);
  await page.locator("#signin-password").fill(secret);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function signOutViaUi(page: Page) {
  await page.getByRole("button", { name: /Open account menu/ }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  const dialog = page.getByRole("dialog");
  const signOutResponse = page.waitForResponse(
    (response) =>
      response.url().includes("/api/auth/sign-out") && response.request().method() === "POST",
    { timeout: 20_000 },
  );
  await dialog.getByRole("button", { name: "Log out" }).click();
  expect((await signOutResponse).status()).toBe(200);
  await expect(page).not.toHaveURL(/\/(?:dashboard|settings)(?:[/?]|$)/, { timeout: 20_000 });
}

async function sessionEmail(page: Page): Promise<string | null> {
  const response = await page.request.get("/api/auth/get-session");
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { user?: { email?: string } } | null;
  return body?.user?.email ?? null;
}

test("password sign-up, sign-out, and sign-in work against local Better Auth", async ({ page }) => {
  const email = uniqueEmail("password");
  const name = "Browser Password";

  // Unauthenticated: no session, protected page redirects to sign-in.
  expect(await sessionEmail(page)).toBeNull();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in/);

  // Sign up through the real form.
  await signUpViaUi(page, { name, email, password });
  expect(await sessionEmail(page)).toBe(email);

  // Sign out through the account menu; the session is gone server-side.
  await signOutViaUi(page);
  expect(await sessionEmail(page)).toBeNull();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in/);

  // Wrong password is rejected and does not create a session.
  const wrongPassword = "Wrong-Password-123";
  await signInViaUi(page, email, wrongPassword);
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByText(/don't match an account|didn't|incorrect/i).first()).toBeVisible({
    timeout: 15_000,
  });
  expect(await sessionEmail(page)).toBeNull();

  // Correct password signs in and lands on the dashboard.
  await page.locator("#signin-password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard(?:\?.*)?$/, { timeout: 20_000 });
  expect(await sessionEmail(page)).toBe(email);
});

test("TOTP enrollment and the two-factor sign-in challenge work end to end", async ({ page }) => {
  const email = uniqueEmail("totp");
  const name = "Browser TOTP";
  await signUpViaUi(page, { name, email, password });

  // Enroll an authenticator from Sign-in & security.
  await page.goto("/settings?section=security");
  await expect(page.getByText("Authenticator app (TOTP)")).toBeVisible();
  await page.getByRole("button", { name: "Turn on", exact: true }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Turn on two-factor" })).toBeVisible();
  await dialog.getByLabel("Password", { exact: true }).fill(password);
  await dialog.getByRole("button", { name: "Continue" }).click();

  await expect(dialog.getByRole("heading", { name: "Scan, or enter the key" })).toBeVisible();
  const secret = (await dialog.locator("p.select-all").first().innerText()).replace(/\s+/g, "");
  await dialog.getByRole("button", { name: "Next" }).click();

  await expect(dialog.getByRole("heading", { name: "Verify one code" })).toBeVisible();
  await dialog.getByLabel("Code").fill(totpCode(secret));
  await dialog.getByRole("button", { name: "Verify" }).click();
  await expect(dialog.getByRole("heading", { name: "Save your backup codes" })).toBeVisible();
  await dialog.getByRole("button", { name: "I saved the codes" }).click();

  // The card now reports two-factor active.
  await expect(page.getByText("2FA active")).toBeVisible();

  // Sign out, then sign in: password alone yields the TOTP challenge, not a session.
  await signOutViaUi(page);
  expect(await sessionEmail(page)).toBeNull();
  await signInViaUi(page, email, password);
  await expect(page.getByRole("heading", { name: "Two-factor check" })).toBeVisible({
    timeout: 15_000,
  });
  expect(await sessionEmail(page)).toBeNull();

  // A wrong authenticator code is rejected and keeps the session closed.
  const wrongCode = totpCode(secret) === "000000" ? "111111" : "000000";
  const codeInput = page.getByLabel(/authenticator code/i);
  await codeInput.fill(wrongCode);
  await expect(page.getByText(/isn't right|didn't work|invalid/i).first()).toBeVisible({
    timeout: 15_000,
  });
  expect(await sessionEmail(page)).toBeNull();

  // The right code completes sign-in.
  await codeInput.fill(totpCode(secret));
  await expect(page).toHaveURL(/\/dashboard(?:\?.*)?$/, { timeout: 20_000 });
  expect(await sessionEmail(page)).toBe(email);
});

test("passkeys register from settings and sign in through a virtual authenticator", async ({
  page,
  context,
}) => {
  const email = uniqueEmail("passkey");
  const name = "Browser Passkey";
  await signUpViaUi(page, { name, email, password });
  expect(await sessionEmail(page)).toBe(email);

  // A Chromium virtual authenticator stands in for a real device platform
  // authenticator: resident (discoverable) credential, user verification.
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });

  // Register a passkey from Sign-in & security.
  await page.goto("/settings?section=security");
  const addButton = page.getByTestId("passkey-add");
  await expect(addButton).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("No passkeys yet.")).toBeVisible();
  await addButton.click();
  const addDialog = page.getByTestId("passkey-add-dialog");
  await expect(addDialog.getByRole("heading", { name: "Add a passkey" })).toBeVisible();
  await addDialog.locator("#passkey-add-name").fill("Browser laptop");
  await addDialog.getByRole("button", { name: "Add passkey" }).click();
  await expect(addDialog).toBeHidden({ timeout: 20_000 });

  const row = page.getByTestId("passkeys-list").locator("[data-passkey-id]").first();
  await expect(row).toBeVisible();
  await expect(row).toContainText("Browser laptop");
  await expect(row).toContainText(/Synced|Device/);
  await expect(row).toContainText(/Added /);

  // Rename the passkey and confirm the list reflects the new name.
  await row.getByTestId("passkey-rename").click();
  const renameDialog = page.getByTestId("passkey-rename-dialog");
  await expect(renameDialog.getByRole("heading", { name: "Rename passkey" })).toBeVisible();
  await renameDialog.locator("#passkey-rename-name").fill("Browser laptop renamed");
  await renameDialog.getByRole("button", { name: "Save name" }).click();
  await expect(renameDialog).toBeHidden();
  await expect(row).toContainText("Browser laptop renamed");

  // Sign out. The old session token must be revoked server-side.
  const oldSession = (await context.cookies()).find((cookie) =>
    cookie.name.includes("session_token"),
  );
  expect(oldSession).toBeTruthy();
  await signOutViaUi(page);
  if (oldSession) {
    const response = await fetch(`${new URL(page.url()).origin}/api/auth/get-session`, {
      headers: { Cookie: `${oldSession.name}=${oldSession.value}` },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toBeNull();
  }

  // With a virtual authenticator present, conditional autofill
  // (autocomplete="username webauthn") can complete the passkey ceremony
  // silently as soon as the sign-in surface mounts. If it does not, the
  // explicit button covers the same ceremony; either path must end at the
  // dashboard with a fresh session and no password entered.
  await page.goto("/sign-in");
  const passkeyButton = page.getByRole("button", { name: "Sign in with a passkey" });
  let clicked = false;
  for (let attempt = 0; attempt < 60 && !/\/dashboard/.test(page.url()); attempt += 1) {
    if (!clicked && attempt >= 6 && (await passkeyButton.isVisible().catch(() => false))) {
      await passkeyButton.click().catch(() => {});
      clicked = true;
    }
    await page.waitForTimeout(300);
  }
  await expect(page).toHaveURL(/\/dashboard(?:\?.*)?$/, { timeout: 25_000 });
  expect(await sessionEmail(page)).toBe(email);

  // Remove the passkey again from settings and see the empty state return.
  await page.goto("/settings?section=security");
  const listedRow = page.locator("[data-passkey-id]").first();
  await expect(listedRow).toContainText("Browser laptop renamed");
  await listedRow.getByTestId("passkey-delete").click();
  const deleteDialog = page.getByTestId("passkey-delete-dialog");
  await expect(deleteDialog.getByRole("heading", { name: "Remove this passkey?" })).toBeVisible();
  await deleteDialog.getByTestId("passkey-delete-confirm").click();
  await expect(deleteDialog).toBeHidden();
  await expect(page.getByText("No passkeys yet.")).toBeVisible();

  await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId });
});

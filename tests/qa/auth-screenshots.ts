/**
 * Visual-QA capture for the real-auth surfaces (password, TOTP, passkeys).
 *
 * Runs against a disposable loopback PostgreSQL database and the real
 * `/api/auth/*` handlers — never the development identity bypass. Captures
 * desktop (1280×800) and phone (390×844) screenshots in light and dark mode
 * under `output/qa/auth/`.
 *
 * Usage:
 *   TEST_DATABASE_URL='postgresql://postgres:postgres@127.0.0.1:55432/postgres' \
 *     npx tsx tests/qa/auth-screenshots.ts
 */
import { createHmac, randomUUID } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Browser, type Locator, type Page } from "@playwright/test";

const password = "Browser-Password-123";
const port = 3102;
const baseURL = `http://localhost:${port}`;
const outputDir = path.resolve("output/qa/auth");
const chromiumPath = process.env.PLAYWRIGHT_AUTH_CHROMIUM_PATH ?? "/usr/bin/chromium";

/**
 * Guard for the screenshot database: disposable loopback only, and never
 * while the development identity bypass is active. Exported so contract
 * tests cover the exact same check the script runs.
 */
export function assertScreenshotEnvironment(raw: {
  databaseUrl?: string;
  devAuthBypass?: string;
}): string {
  const databaseUrl = raw.databaseUrl;
  if (!databaseUrl) {
    throw new Error("TEST_DATABASE_URL is required for auth screenshot capture.");
  }
  const host = new URL(databaseUrl).hostname;
  if (!["127.0.0.1", "localhost", "::1"].includes(host)) {
    throw new Error("Refusing a non-loopback database for auth screenshot capture.");
  }
  if (raw.devAuthBypass === "true") {
    throw new Error("DEV_AUTH_BYPASS=true must not be used for auth screenshot capture.");
  }
  return databaseUrl;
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

type Jar = Map<string, string>;

async function api(
  apiPath: string,
  options: { method?: string; body?: unknown; jar?: Jar } = {},
): Promise<{ status: number; data: Record<string, unknown> | null; jar: Jar }> {
  const jar = options.jar ?? new Map<string, string>();
  const method = options.method ?? (options.body === undefined ? "GET" : "POST");
  const headers = new Headers({ Origin: baseURL });
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  if (cookie) headers.set("Cookie", cookie);
  const response = await fetch(`${baseURL}/api/auth${apiPath}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    redirect: "manual",
  });
  for (const raw of response.headers.getSetCookie()) {
    const [pair, ...attrs] = raw.split(";");
    const eq = pair.indexOf("=");
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    const expired = attrs.some((attr) => /^\s*max-age=0\s*$/i.test(attr));
    if (!value || expired) jar.delete(name);
    else jar.set(name, value);
  }
  const text = await response.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    data = null;
  }
  return { status: response.status, data, jar };
}

async function waitForServer(): Promise<void> {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseURL}/sign-in`, {
        redirect: "manual",
        signal: AbortSignal.timeout(3000),
      });
      if (response.status === 200) return;
    } catch {
      // still booting
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("Auth screenshot server did not become ready within 120s.");
}

async function settle(page: Page) {
  await page.waitForLoadState("domcontentloaded");
  // Allow fonts, theme paint, and entry transitions to finish.
  await page.waitForTimeout(700);
}

async function capture(target: Page | Locator, name: string) {
  const file = path.join(outputDir, name);
  await target.screenshot({ path: file, animations: "disabled" });
  console.log(`captured ${path.relative(process.cwd(), file)}`);
}

async function main() {
  const databaseUrl = assertScreenshotEnvironment({
    databaseUrl: process.env.TEST_DATABASE_URL,
    devAuthBypass: process.env.DEV_AUTH_BYPASS,
  });
  await mkdir(outputDir, { recursive: true });

  // Make sure the disposable database has the reviewed schema.
  const migrate = spawnSync("npx", ["prisma", "migrate", "deploy"], {
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl,
      DATABASE_URL_UNPOOLED: databaseUrl,
      DATABASE_DRIVER: "pg",
    },
    stdio: "inherit",
  });
  if (migrate.status !== 0) throw new Error("prisma migrate deploy failed");

  const server = spawn(
    "npm",
    ["run", "dev", "--", "--hostname", "127.0.0.1", "--port", String(port)],
    {
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
        DATABASE_DRIVER: "pg",
        BETTER_AUTH_SECRET:
          process.env.BETTER_AUTH_SECRET ??
          "auth-screenshot-only-synthetic-secret-at-least-32-chars",
        BETTER_AUTH_URL: baseURL,
        PASSKEY_RP_ID: "localhost",
        DEV_AUTH_BYPASS: "",
        DEV_AUTH_USER_ID: "",
        JOURNAL_ENCRYPTION_KEYS:
          '{"active":"v1","keys":{"v1":"1111111111111111111111111111111111111111111111111111111111111111"}}',
        NODE_ENV: "development",
      },
      stdio: ["ignore", "ignore", "pipe"],
      detached: true,
    },
  );
  let serverLog = "";
  server.stderr?.on("data", (chunk: Buffer) => {
    serverLog = (serverLog + chunk.toString()).slice(-8000);
  });

  let browser: Browser | undefined;
  try {
    await waitForServer();
    browser = await chromium.launch({ executablePath: chromiumPath, args: ["--no-sandbox"] });

    const tag = `${Date.now()}-${randomUUID().slice(0, 6)}`;

    // A plain account for the signed-in security surface.
    const settingsEmail = `qa-shot-settings-${tag}@example.test`;
    const settingsSignUp = await api("/sign-up/email", {
      body: { email: settingsEmail, password, name: "QA Screenshot" },
    });
    if (settingsSignUp.status !== 200) {
      throw new Error(`settings sign-up failed: ${JSON.stringify(settingsSignUp.data)}`);
    }
    const settingsCookies = [...settingsSignUp.jar].map(([name, value]) => ({
      name,
      value,
      url: baseURL,
    }));

    // A TOTP-enrolled account for the two-factor challenge surface.
    const totpEmail = `qa-shot-totp-${tag}@example.test`;
    const totpJar: Jar = new Map();
    const totpSignUp = await api("/sign-up/email", {
      jar: totpJar,
      body: { email: totpEmail, password, name: "QA TOTP" },
    });
    if (totpSignUp.status !== 200) {
      throw new Error(`totp sign-up failed: ${JSON.stringify(totpSignUp.data)}`);
    }
    const enable = await api("/two-factor/enable", {
      jar: totpJar,
      body: { password },
    });
    const totpURI = String(enable.data?.totpURI ?? "");
    if (enable.status !== 200 || !totpURI.startsWith("otpauth://totp/")) {
      throw new Error(`totp enable failed: ${JSON.stringify(enable.data)}`);
    }
    const secret = new URL(totpURI).searchParams.get("secret") ?? "";
    const verified = await api("/two-factor/verify-totp", {
      jar: totpJar,
      body: { code: totpCode(secret) },
    });
    if (verified.status !== 200) {
      throw new Error(`totp verify failed: ${JSON.stringify(verified.data)}`);
    }

    const viewports = [
      { name: "desktop", width: 1280, height: 800, isMobile: false },
      { name: "phone", width: 390, height: 844, isMobile: true },
    ] as const;
    const schemes = ["light", "dark"] as const;

    for (const viewport of viewports) {
      for (const colorScheme of schemes) {
        const suffix = `${viewport.name}-${colorScheme}`;
        const makeContext = (cookies?: { name: string; value: string; url: string }[]) =>
          browser!
            .newContext({
              viewport: { width: viewport.width, height: viewport.height },
              isMobile: viewport.isMobile,
              hasTouch: viewport.isMobile,
              colorScheme,
              reducedMotion: "reduce",
            })
            .then(async (context) => {
              if (cookies?.length) await context.addCookies(cookies);
              return context;
            });

        // Anonymous surfaces.
        const anonymousContext = await makeContext();
        const anonymousPage = await anonymousContext.newPage();

        await anonymousPage.goto(`${baseURL}/sign-in`, { waitUntil: "domcontentloaded" });
        await anonymousPage.locator("#signin-email").waitFor({ state: "visible", timeout: 20_000 });
        await settle(anonymousPage);
        await capture(anonymousPage, `sign-in-${suffix}.png`);

        await anonymousPage.goto(`${baseURL}/sign-up`, { waitUntil: "domcontentloaded" });
        await anonymousPage.locator("#signup-name").waitFor({ state: "visible", timeout: 20_000 });
        await settle(anonymousPage);
        await capture(anonymousPage, `sign-up-${suffix}.png`);

        await anonymousPage.goto(`${baseURL}/forgot-password`, { waitUntil: "domcontentloaded" });
        await anonymousPage.locator("#forgot-email").waitFor({ state: "visible", timeout: 20_000 });
        await settle(anonymousPage);
        await capture(anonymousPage, `forgot-password-${suffix}.png`);

        // Two-factor challenge after a password sign-in.
        await anonymousPage.goto(`${baseURL}/sign-in`, { waitUntil: "domcontentloaded" });
        await anonymousPage.locator("#signin-email").fill(totpEmail);
        await anonymousPage.locator("#signin-password").fill(password);
        await anonymousPage.getByRole("button", { name: "Sign in", exact: true }).click();
        await anonymousPage
          .getByRole("heading", { name: "Two-factor check" })
          .waitFor({ state: "visible", timeout: 20_000 });
        await settle(anonymousPage);
        await capture(anonymousPage, `two-factor-${suffix}.png`);
        await anonymousContext.close();

        // Signed-in security surface and the passkey controls.
        const securityContext = await makeContext(settingsCookies);
        const securityPage = await securityContext.newPage();
        const cdp = await securityContext.newCDPSession(securityPage);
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

        await securityPage.goto(`${baseURL}/settings?section=security`, {
          waitUntil: "domcontentloaded",
        });
        const addButton = securityPage.getByTestId("passkey-add");
        await addButton.waitFor({ state: "visible", timeout: 20_000 });
        await settle(securityPage);
        await capture(securityPage, `settings-security-${suffix}.png`);

        const reducedMotion = await securityPage.evaluate(
          () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        );
        if (!reducedMotion) {
          throw new Error("The screenshot context did not emulate prefers-reduced-motion: reduce.");
        }

        const passkeysCard = securityPage.locator("section", {
          has: securityPage.locator("#security-passkeys-heading"),
        });
        await passkeysCard.scrollIntoViewIfNeeded();
        await settle(securityPage);
        await capture(passkeysCard, `settings-passkeys-empty-${suffix}.png`);

        // Reach the Add passkey control from the keyboard alone, confirm the
        // focus ring paints, and open the dialog with Enter.
        let keyboardFocused = false;
        for (let tab = 0; tab < 200; tab += 1) {
          await securityPage.keyboard.press("Tab");
          keyboardFocused = await addButton.evaluate((el) => el === document.activeElement);
          if (keyboardFocused) break;
        }
        if (!keyboardFocused) {
          throw new Error("Could not reach the Add passkey button with Tab.");
        }
        const focusStyle = await addButton.evaluate((el) => {
          const style = getComputedStyle(el);
          return {
            outlineStyle: style.outlineStyle,
            outlineWidth: style.outlineWidth,
            boxShadow: style.boxShadow,
          };
        });
        console.log(`keyboard focus ring ${suffix}: ${JSON.stringify(focusStyle)}`);
        await capture(passkeysCard, `settings-passkeys-keyboard-focus-${suffix}.png`);
        await securityPage.keyboard.press("Enter");
        const addDialog = securityPage.getByTestId("passkey-add-dialog");
        await addDialog.waitFor({ state: "visible", timeout: 15_000 });
        const openedFocus = await securityPage.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          return {
            tag: el ? el.tagName.toLowerCase() : "none",
            id: el?.id ?? "",
            testId: el?.getAttribute("data-testid") ?? "",
            onPanel: el?.hasAttribute("data-modal-panel") ?? false,
          };
        });
        console.log(`add dialog initial focus ${suffix}: ${JSON.stringify(openedFocus)}`);
        // The shared modal deliberately lands on its panel, not the first input
        // (it avoids summoning the phone keyboard on open).
        if (!openedFocus.onPanel || openedFocus.testId !== "passkey-add-dialog") {
          throw new Error(
            `Add passkey dialog did not focus its panel on open: ${JSON.stringify(openedFocus)}`,
          );
        }

        // Tab moves into the dialog and the focus trap keeps it inside.
        await securityPage.keyboard.press("Tab");
        const afterTab = await securityPage.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          const dialog = document.querySelector<HTMLElement>('[data-testid="passkey-add-dialog"]');
          return {
            tag: el ? el.tagName.toLowerCase() : "none",
            id: el?.id ?? "",
            label: el?.getAttribute("aria-label") ?? el?.textContent?.trim().slice(0, 30) ?? "",
            insideDialog: Boolean(el && dialog && dialog.contains(el)),
          };
        });
        console.log(`add dialog tab target ${suffix}: ${JSON.stringify(afterTab)}`);
        if (!afterTab.insideDialog) {
          throw new Error(`Tab escaped the Add passkey dialog: ${JSON.stringify(afterTab)}`);
        }

        // Escape closes the dialog and returns focus to the button that opened it.
        await securityPage.keyboard.press("Escape");
        await addDialog.waitFor({ state: "hidden", timeout: 10_000 });
        await securityPage
          .waitForFunction(
            () => document.activeElement?.getAttribute("data-testid") === "passkey-add",
            undefined,
            { timeout: 5_000 },
          )
          .catch(() => {});
        const restoredFocus = await addButton.evaluate((el) => el === document.activeElement);
        console.log(`dialog close restores focus to Add passkey ${suffix}: ${restoredFocus}`);
        if (!restoredFocus) {
          throw new Error("Closing the Add passkey dialog did not return focus to its trigger.");
        }

        await addButton.click();
        await addDialog.waitFor({ state: "visible", timeout: 15_000 });
        await settle(securityPage);
        await capture(securityPage, `passkey-add-dialog-${suffix}.png`);

        // Register through the virtual authenticator to capture the populated
        // list, rename dialog, and delete confirmation.
        await addDialog.locator("#passkey-add-name").fill("QA laptop");
        await addDialog.getByRole("button", { name: "Add passkey" }).click();
        await addDialog.waitFor({ state: "hidden", timeout: 20_000 });
        const passkeyRow = securityPage
          .getByTestId("passkeys-list")
          .locator("[data-passkey-id]")
          .first();
        await passkeyRow.waitFor({ state: "visible", timeout: 15_000 });
        // Let the success toast retire so it does not cover the row actions.
        await securityPage
          .locator("[data-toast]")
          .first()
          .waitFor({ state: "detached", timeout: 15_000 })
          .catch(() => {});
        await passkeysCard.scrollIntoViewIfNeeded();
        await settle(securityPage);
        await capture(passkeysCard, `settings-passkeys-list-${suffix}.png`);

        await passkeyRow.getByTestId("passkey-rename").click();
        const renameDialog = securityPage.getByTestId("passkey-rename-dialog");
        await renameDialog.waitFor({ state: "visible", timeout: 15_000 });
        await settle(securityPage);
        await capture(securityPage, `passkey-rename-dialog-${suffix}.png`);
        await renameDialog.getByRole("button", { name: "Cancel" }).click();
        await renameDialog.waitFor({ state: "hidden" });

        await passkeyRow.getByTestId("passkey-delete").click();
        const deleteDialog = securityPage.getByTestId("passkey-delete-dialog");
        await deleteDialog.waitFor({ state: "visible", timeout: 15_000 });
        await settle(securityPage);
        await capture(securityPage, `passkey-delete-dialog-${suffix}.png`);
        await deleteDialog.getByTestId("passkey-delete-confirm").click();
        await deleteDialog.waitFor({ state: "hidden" });
        await securityPage.getByText("No passkeys yet.").waitFor({ state: "visible" });
        await securityPage
          .locator("[data-toast]")
          .first()
          .waitFor({ state: "detached", timeout: 15_000 })
          .catch(() => {});

        await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId });
        await securityContext.close();
      }
    }
  } catch (error) {
    if (serverLog) console.error(`--- server stderr tail ---\n${serverLog}`);
    throw error;
  } finally {
    await browser?.close().catch(() => {});
    if (server.pid) {
      try {
        process.kill(-server.pid, "SIGTERM");
      } catch {
        try {
          server.kill("SIGTERM");
        } catch {
          // already gone
        }
      }
    }
  }
}

const entryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === entryUrl) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "playwright";
import { build } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const sourceRoot = path.join(root, "src");
const artifactRoot = path.join(root, "output/qa/ask-capsule");
const screenshotRoot = path.join(artifactRoot, "screenshots");
const bundleRoot = path.join(artifactRoot, "bundle");
const revision = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const caseFilter = process.env.ASK_QA_FILTER?.trim().toLowerCase();
const sourceDiffHash = createHash("sha256");
sourceDiffHash.update(
  execFileSync(
    "git",
    [
      "diff",
      "--no-ext-diff",
      "--",
      "src",
      "tests",
      "scripts/test-browser.mjs",
      "scripts/test-browser",
    ],
    { cwd: root },
  ),
);
const untrackedSource = execFileSync(
  "git",
  [
    "ls-files",
    "--others",
    "--exclude-standard",
    "--",
    "src",
    "tests",
    "scripts/test-browser.mjs",
    "scripts/test-browser",
  ],
  { cwd: root, encoding: "utf8" },
)
  .split("\n")
  .filter(Boolean)
  .sort();
for (const file of untrackedSource)
  sourceDiffHash.update(file).update(await readFile(path.join(root, file)));
await mkdir(artifactRoot, { recursive: true });
await mkdir(screenshotRoot, { recursive: true });

/** Mount the real AskView; mock only provider/transport boundaries. Never a service. */
await build({
  root,
  configFile: false,
  envDir: false,
  logLevel: "warn",
  define: {
    "process.env.NODE_ENV": JSON.stringify("test"),
    process: '({ env: { NODE_ENV: "test" } })',
  },
  plugins: [
    {
      enforce: "pre",
      name: "qa-tool-seam",
      resolveId(id) {
        if (/(?:^|\/)ask-tool-panels$/.test(id)) {
          return path.join(root, "scripts/test-browser/fixtures/tool-boundaries.tsx");
        }
      },
    },
  ],
  resolve: {
    alias: [
      {
        find: "@/features/ai/client/use-ai-workspace",
        replacement: path.join(root, "scripts/test-browser/fixtures/ai-boundaries.tsx"),
      },
      {
        find: "@/features/exams/client/use-exam-scope",
        replacement: path.join(root, "scripts/test-browser/fixtures/ai-boundaries.tsx"),
      },
      {
        find: "@/features/storage/client/cloud-picker-sheet",
        replacement: path.join(root, "scripts/test-browser/fixtures/cloud-picker-boundary.tsx"),
      },
      {
        find: "@/features/storage/client/use-cloud-files",
        replacement: path.join(root, "scripts/test-browser/fixtures/ai-boundaries.tsx"),
      },
      {
        find: "@/features/storage/client/cloud-upload-provider",
        replacement: path.join(root, "scripts/test-browser/fixtures/ai-boundaries.tsx"),
      },
      {
        find: "@/features/study-plan/client/use-plan-data",
        replacement: path.join(root, "scripts/test-browser/fixtures/ai-boundaries.tsx"),
      },
      {
        find: "next/navigation",
        replacement: path.join(root, "scripts/test-browser/fixtures/next-navigation.ts"),
      },
      {
        find: "server-only",
        replacement: path.join(root, "scripts/test-browser/fixtures/empty.ts"),
      },
      { find: "@", replacement: sourceRoot },
    ],
  },
  build: {
    outDir: bundleRoot,
    emptyOutDir: true,
    minify: false,
    lib: {
      entry: path.join(root, "scripts/test-browser/fixtures/ask-harness.tsx"),
      formats: ["es"],
      fileName: "ask-harness",
    },
    rollupOptions: { output: { codeSplitting: false } },
  },
});
await mkdir(artifactRoot, { recursive: true });
await mkdir(screenshotRoot, { recursive: true });
const files = await readdir(bundleRoot);
const asset = files.find((file) => file.endsWith(".mjs") || file.endsWith(".js"));
if (!asset) throw new Error("No rendered AskView bundle was produced");

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
const consoleProblems = [];
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  timezoneId: "Asia/Kolkata",
  reducedMotion: "reduce",
});
const page = await context.newPage();
page.setDefaultTimeout(8000);
page.on("pageerror", (error) => {
  consoleProblems.push(error.stack ?? error.message);
  console.error("Browser page error:", error.stack ?? error.message);
});
page.on("console", (message) => {
  if (message.type() === "error") consoleProblems.push(message.text());
});
await page.addInitScript(() => {
  Object.assign(window, { process: { env: { NODE_ENV: "test" }, emit() {} } });
});
const harness = path.join(bundleRoot, "index.html");
await writeFile(
  harness,
  `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content"><link rel="icon" href="data:,"><link rel="stylesheet" href="./ask-harness.css"></head><body><div id="root"></div><script type="module" src="./${asset}"></script></body></html>`,
);
// A fulfilled, trustworthy localhost URL supplies secure Web Crypto and CSS
// modules without starting a server or making a network connection. Every
// other URL is a hard error rather than an unnoticed external dependency.
const previewOrigin = "http://qa.localhost";
await page.route("**/*", async (route) => {
  const url = new URL(route.request().url());
  if (url.origin === previewOrigin && url.pathname === "/api/ai/runs") {
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ data: { runs: [] } }),
    });
  }
  if (url.origin === previewOrigin) {
    const file = path.resolve(bundleRoot, `.${decodeURIComponent(url.pathname)}`);
    if (file.startsWith(`${bundleRoot}${path.sep}`)) {
      try {
        return await route.fulfill({
          contentType: file.endsWith(".html")
            ? "text/html"
            : file.endsWith(".css")
              ? "text/css"
              : file.endsWith(".woff2")
                ? "font/woff2"
                : "text/javascript",
          body: await readFile(file),
        });
      } catch {
        // Missing fixture assets are a blocked-request/error, never a remote fetch.
      }
    }
  }
  consoleProblems.push(`Blocked external request: ${route.request().url()}`);
  return route.abort();
});
await page.goto(`${previewOrigin}/index.html`, { timeout: 30000 });
try {
  await page
    .getByRole("textbox", { name: "Ask the agent, / for commands, @ for files" })
    .waitFor({ timeout: 10000 });
} catch (error) {
  console.error(
    JSON.stringify({ consoleProblems, body: await page.locator("body").innerText() }, null, 2),
  );
  await page.screenshot({ path: path.join(artifactRoot, "mount-failure.png"), fullPage: true });
  await browser.close();
  throw error;
}
await page.getByRole("button", { name: "Send" }).waitFor();
console.log(
  JSON.stringify({ build: asset, revision, consoleProblems, state: "AskView mounted" }, null, 2),
);
if (process.argv.includes("--build-only")) {
  await page.screenshot({ path: path.join(artifactRoot, "smoke.png"), fullPage: true });
  await browser.close();
  process.exit(0);
}
const { runAskBrowserChecks } = await import("./test-browser/ask-checks.mjs");
await runAskBrowserChecks({
  page,
  screenshotRoot,
  artifactRoot,
  revision,
  sourceDiffHash: `sha256:${sourceDiffHash.digest("hex")}`,
  consoleProblems,
  caseFilter,
});
await browser.close();
assert(consoleProblems.length === 0, "The preview emitted console errors or blocked requests");

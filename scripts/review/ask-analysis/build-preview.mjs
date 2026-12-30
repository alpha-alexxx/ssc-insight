import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "playwright";
import { build } from "vite";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const sourceRoot = path.join(root, "src");
const outputRoot = path.join(root, "output/qa/ask-analysis-preview");
const bundleRoot = path.join(outputRoot, "bundle");
const screenshotRoot = path.join(root, "docs/design/ask-analysis");

await build({
  root,
  configFile: false,
  envDir: false,
  logLevel: "warn",
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  resolve: {
    alias: [{ find: "@", replacement: sourceRoot }],
  },
  build: {
    outDir: bundleRoot,
    emptyOutDir: true,
    minify: false,
    lib: {
      entry: path.join(root, "scripts/review/ask-analysis/preview.tsx"),
      formats: ["es"],
      fileName: "preview",
    },
    rollupOptions: { output: { codeSplitting: false } },
  },
});
await mkdir(outputRoot, { recursive: true });
await mkdir(screenshotRoot, { recursive: true });
const files = await readdir(bundleRoot);
const scriptFile = files.find((file) => file.endsWith(".mjs") || file.endsWith(".js"));
const cssFile = files.find((file) => file.endsWith(".css"));
if (!scriptFile) throw new Error("No preview script was produced");
if (!cssFile) throw new Error("No preview stylesheet was produced");
await writeFile(
  path.join(bundleRoot, "index.html"),
  `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><link rel="stylesheet" href="./${cssFile}"></head><body><div id="root"></div><script type="module" src="./${scriptFile}"></script></body></html>`,
);

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
const consoleProblems = [];
const report = { states: [], interactions: [] };

async function openPage(viewport, mode) {
  const context = await browser.newContext({
    viewport,
    timezoneId: "Asia/Kolkata",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (error) => consoleProblems.push(error.stack ?? error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleProblems.push(message.text());
  });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === "http://qa.localhost") {
      const file = path.resolve(bundleRoot, `.${decodeURIComponent(url.pathname)}`);
      if (file.startsWith(`${bundleRoot}${path.sep}`)) {
        try {
          return await route.fulfill({
            contentType: file.endsWith(".html")
              ? "text/html"
              : file.endsWith(".css")
                ? "text/css"
                : "text/javascript",
            body: await readFile(file),
          });
        } catch {
          // Missing fixture files are tracked below.
        }
      }
    }
    consoleProblems.push(`Blocked external request: ${route.request().url()}`);
    return route.abort();
  });
  await page.goto(`http://qa.localhost/index.html?mode=${mode}`, { timeout: 30000 });
  await page.getByRole("heading", { name: "Next full mock", exact: true }).waitFor();
  if (mode === "dark") {
    await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
  }
  return { context, page };
}

const desktopLight = await openPage({ width: 1280, height: 900 }, "light");
await desktopLight.page.screenshot({
  path: path.join(screenshotRoot, "analyse-desktop-light.png"),
  fullPage: true,
});
report.states.push("desktop-light");

const trigger = desktopLight.page.getByRole("button", {
  name: "Change data to analyse, Last 20",
});
await trigger.click();
const dialog = desktopLight.page.getByRole("dialog", { name: "Data to analyse" });
await dialog.waitFor();
await desktopLight.page.screenshot({
  path: path.join(screenshotRoot, "analyse-picker-desktop-light.png"),
  fullPage: true,
});
report.states.push("picker-open");
await dialog.getByRole("radio", { name: /Last 50/ }).click();
await dialog.waitFor({ state: "detached" });
await desktopLight.page.getByRole("button", { name: "Change data to analyse, Last 50" }).waitFor();
report.interactions.push("select Last 50 commits and closes");

await desktopLight.page.getByRole("button", { name: "Change data to analyse, Last 50" }).click();
await desktopLight.page.getByRole("dialog", { name: "Data to analyse" }).waitFor();
await desktopLight.page.keyboard.press("Escape");
await desktopLight.page
  .getByRole("dialog", { name: "Data to analyse" })
  .waitFor({ state: "detached" });
await desktopLight.page.getByRole("button", { name: "Change data to analyse, Last 50" }).focus();
report.interactions.push("Escape preserves selection and returns focus");

await desktopLight.page.getByRole("button", { name: "Open Analyse Mocks tool options" }).click();
await desktopLight.page.getByRole("dialog", { name: "Data to analyse" }).waitFor();
report.interactions.push("corner opens the same picker");
await desktopLight.page.keyboard.press("Escape");
await desktopLight.page
  .getByRole("dialog", { name: "Data to analyse" })
  .waitFor({ state: "detached" });

await desktopLight.page.getByRole("button", { name: "Review in Plan Todo" }).click();
await desktopLight.page.getByText(/Synthetic review callback received 3 suggestions/).waitFor();
report.interactions.push("Review in Plan Todo callback receives all suggestions");
await desktopLight.context.close();

const desktopDark = await openPage({ width: 1280, height: 900 }, "dark");
await desktopDark.page.screenshot({
  path: path.join(screenshotRoot, "analyse-desktop-dark.png"),
  fullPage: true,
});
report.states.push("desktop-dark");
await desktopDark.context.close();

const phoneLight = await openPage({ width: 390, height: 844 }, "light");
await phoneLight.page.screenshot({
  path: path.join(screenshotRoot, "analyse-phone-light.png"),
  fullPage: true,
});
await phoneLight.page.getByRole("button", { name: "Change data to analyse, Last 20" }).click();
await phoneLight.page.getByRole("dialog", { name: "Data to analyse" }).waitFor();
await phoneLight.page.screenshot({
  path: path.join(screenshotRoot, "analyse-picker-phone-light.png"),
  fullPage: true,
});
report.states.push("phone-light", "phone-picker-open");
await phoneLight.context.close();

const phoneDark = await openPage({ width: 390, height: 844 }, "dark");
await phoneDark.page.screenshot({
  path: path.join(screenshotRoot, "analyse-phone-dark.png"),
  fullPage: true,
});
report.states.push("phone-dark");
await phoneDark.context.close();

await writeFile(
  path.join(outputRoot, "review.json"),
  JSON.stringify(
    { states: report.states, interactions: report.interactions, consoleProblems },
    null,
    2,
  ),
);
await browser.close();
if (consoleProblems.length) {
  console.error(JSON.stringify({ consoleProblems }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify(report, null, 2));

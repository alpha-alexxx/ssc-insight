import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { encode } from "./encoder.mjs";
import { chromium } from "playwright-core";
import { bundle, destination } from "./bundle.mjs";

const render = await bundle("capture");
execFileSync(process.execPath, ["scripts/review/journal/build-preview.mjs"], { stdio: "inherit" });
const journal = await readFile("output/notebook-studio/index.html", "utf8");
const media = destination + "/media";
await mkdir(media, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
});
async function record(device, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, colorScheme: "dark" });
  page.setDefaultTimeout(3000);
  page.on("pageerror", (error) => console.error(error));
  page.on("console", (message) => {
    if (message.type() === "error") console.error(message.text().slice(0, 200));
  });
  await page.route("**/*", (route) =>
    route.request().isNavigationRequest()
      ? route.fulfill({
          contentType: "text/html",
          body: device === "tablet" ? journal : render("Recording"),
        })
      : route.abort(),
  );
  await page.goto("http://preview.local/?scenario=filled&device=" + device);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
  const still = () => page.screenshot({ type: "png" });
  const path = media + "/" + device;
  await writeFile(path + ".png", await still());
  console.log(device, (await page.locator("body").innerText()).slice(0, 220));
  if (process.argv.includes("--stills")) return page.close();
  const { hold, finish } = encode(page, path);
  const tap = async (locator) => {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    await locator.evaluate((element) => {
      const { x: left, y: top, width, height } = element.getBoundingClientRect();
      const pulse = document.createElement("div");
      pulse.style.cssText = `pointer-events:none;position:fixed;z-index:1000;left:${left + width / 2 - 20}px;top:${top + height / 2 - 20}px;width:40px;height:40px;border-radius:50%;background:color-mix(in oklab,var(--primary) 36%,transparent);border:1px solid var(--primary)`;
      document.body.append(pulse);
      pulse.animate(
        [
          { scale: ".35", opacity: 1 },
          { scale: "1.4", opacity: 0 },
        ],
        { duration: 560 },
      ).onfinish = () => pulse.remove();
    });
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    for (let index = 0; index < 12; index++) await hold(1);
    await hold(23);
  };
  try {
    await hold(24);
    if (device === "phone") {
      const tasks = page.getByRole("checkbox");
      await tap(tasks.nth(0));
      await tap(tasks.nth(1));
      await tap(tasks.nth(2));
      await tap(page.getByRole("button", { name: "Reset demo" }));
    } else if (device === "tablet") {
      await tap(page.getByRole("button", { name: "Continue writing", exact: true }));
      await page.locator(".writer").waitFor();
      await tap(page.locator(".checkin-trigger"));
      const dialog = page.getByRole("dialog", { name: "Daily check-in" });
      await tap(dialog.locator(".faces label").filter({ hasText: "Calm" }));
      await tap(dialog.getByRole("radio", { name: "Steady", exact: true }));
      await tap(
        dialog.locator(".journal-sheet-footer").getByRole("button", {
          name: "Close",
          exact: true,
        }),
      );
    } else {
      const pick = (name) => page.getByRole("radio", { name, exact: true });
      await tap(pick("Subject"));
      await tap(pick("Sectional"));
      await tap(pick("All"));
      await tap(pick("Full"));
    }
    await hold(20);
  } finally {
    await finish();
  }
}
try {
  await record("phone", 390, 844);
  await record("tablet", 1024, 768);
  await record("computer", 1440, 900);
} finally {
  await browser.close();
}

import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { destination } from "./bundle.mjs";
import { encode } from "./encoder.mjs";

const path = resolve(destination, "motion");
await mkdir(path, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
async function record(name, width, height, count, actions) {
  const page = await browser.newPage({ viewport: { width, height } });
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1000);
  await page.goto(pathToFileURL(resolve(destination, "gravity.html")).href);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
  await page.clock.runFor(1800);
  const point = async (selector, index = 0) => {
    const {
      x: left,
      y: top,
      width,
      height,
    } = await page.locator(selector).nth(index).boundingBox();
    return [left + width / 2, top + height / 2];
  };
  const { hold, finish } = encode(page, resolve(path, name));
  try {
    for (let frame = 0; frame < count; frame++) {
      await actions({ page, frame, point });
      await page.clock.runFor(50);
      await hold(1);
    }
  } finally {
    await finish();
  }
  console.log(name, count / 20 + " seconds");
}
try {
  await record("liquid-menu", 390, 844, 77, async ({ page, frame, point }) => {
    if ([10, 51].includes(frame)) await page.mouse.click(...(await point("button.mobile")));
  });
  await record("orbit", 1280, 840, 152, async ({ page, frame, point }) => {
    if (frame === 27) await page.mouse.move(...(await point(".moon", 1)));
    if (frame === 49) await page.mouse.click(...(await point(".moon", 1)));
    if (frame === 53) await page.mouse.move(0, 0);
    if (frame === 72) await page.mouse.click(...(await point(".moon", 3)));
    if (frame === 75) await page.mouse.move(0, 0);
    if (frame === 106) await page.keyboard.press("Escape");
  });
  await record("lasers", 1280, 840, 150, async ({ page, frame, point }) => {
    if (frame <= 70)
      await page.evaluate(
        (progress) => {
          const grid = document.querySelector(".bento");
          const start = innerHeight * 0.95;
          const stop = (innerHeight - grid.offsetHeight) / 2 + 36;
          scrollBy(0, grid.getBoundingClientRect().top - (start + (stop - start) * progress));
        },
        0.5 - 0.5 * Math.cos((Math.PI * frame) / 70),
      );
    if ([76, 82, 90, 97, 104].includes(frame)) {
      await page.mouse.move(
        ...(await point(".bento article", [76, 82, 90, 97, 104].indexOf(frame))),
      );
    }
  });
} finally {
  await browser.close();
}

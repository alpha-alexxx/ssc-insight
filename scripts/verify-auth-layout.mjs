import assert from "node:assert/strict";
import { chromium } from "playwright-core";

// Run against a local, signed-out Next.js server. No account or form submission is needed.
const base = "http://127.0.0.1:" + Number(process.argv[2] ?? 3000);
const browser = await chromium.launch({ executablePath: process.argv[3] });
const sizes = [
  [1024, 600],
  [1280, 660],
  [1366, 768],
  [1440, 900],
  [760, 600],
  [390, 844],
  [320, 568],
];

try {
  for (const path of ["/sign-in", "/sign-up", "/forgot-password"]) {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const back = page.getByRole("button", { name: "Back", exact: true });
    // Replace the initial about:blank entry so Back has no earlier page to visit.
    await page.evaluate((url) => location.replace(url), base + path);
    await page.waitForURL(base + path);
    await page.locator(".oz-form").waitFor();
    assert.equal(await page.evaluate(() => history.length), 1);

    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      // Even reduced motion keeps a short CSS transition when the breakpoint changes.
      await page.waitForFunction(
        () => !document.getAnimations().some((a) => a instanceof CSSTransition),
      );
      const label = path + " at " + width + "×" + height;
      const { overflow, clipped, targets } = await page.evaluate(() => {
        const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
        const card = rect(".oz-card");
        const form = rect(".oz-form");
        const logo = rect(".oz-logo");
        const controls = [rect(".oz-back"), rect(".oz-mode button")];
        const overlaps = (a, b) =>
          a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        return {
          overflow:
            document.documentElement.scrollWidth > innerWidth ||
            (innerWidth >= 760 && document.documentElement.scrollHeight > innerHeight),
          clipped:
            form.top < card.top ||
            form.bottom > card.bottom ||
            form.left < card.left ||
            form.right > card.right,
          targets: controls.every(
            (button) =>
              !overlaps(button, logo) &&
              !overlaps(button, form) &&
              (innerWidth >= 760 || Math.min(button.width, button.height) >= 44),
          ),
        };
      });
      assert.ok(!overflow, label + " overflow");
      assert.ok(!clipped, label + " form clipping");
      assert.ok(targets, label + " corner buttons");
    }

    if (path === "/sign-in") {
      await page.locator('.oz-link[href="/sign-up"]').click();
      await page.waitForURL(base + "/sign-up");
      await back.click();
      await page.waitForURL(base + path);
      // We are at the first entry again, with registration still in Forward history.
    }
    await back.click();
    await page.waitForURL(base + "/");
    assert.equal(await page.evaluate(() => window.navigation.canGoBack), false);
    await page.close();
  }
  console.log("Auth layout and Back navigation passed on all three pages.");
} finally {
  await browser.close();
}

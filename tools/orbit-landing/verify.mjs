import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { destination } from "./bundle.mjs";
import { verifyGravity } from "./verify-gravity.mjs";

const screenshots = resolve(destination, "screenshots");
await mkdir(screenshots, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage();
const problems = [];
page.on("pageerror", (error) => problems.push(error.message.slice(0, 160)));
page.on("request", (request) => {
  if (request.url().startsWith("http")) problems.push("external request");
});
page.setDefaultTimeout(6000);
const widths = [
  [1440, 900],
  [1920, 1080],
  [1024, 768],
  [768, 1024],
  [430, 932],
  [390, 844],
  [320, 640],
];
const settle = () =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
      ),
  );
const open = async (name) => {
  await page.goto(pathToFileURL(resolve(destination, name + ".html")).href);
  await page.waitForSelector("h1");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(
    () => document.querySelector(".opening").style.getPropertyValue("--intro") === "1",
  );
  await settle();
};
const jump = async (selector) => {
  await page
    .locator(selector)
    .first()
    .evaluate((element) => element.scrollIntoView({ block: "center" }));
  await settle();
};
const shot = (name) => page.screenshot({ path: resolve(screenshots, name + ".png") });
const playing = () =>
  page.waitForFunction(() => {
    const video = document.querySelector("video");
    return (
      !video.paused &&
      video.currentTime > 0 &&
      video.readyState >= 2 &&
      document.querySelector(".transport button").getAttribute("aria-label") === "Pause recording"
    );
  });
const paused = () =>
  page.waitForFunction(
    () =>
      document.querySelector("video").paused &&
      document.querySelector(".transport button").getAttribute("aria-label") === "Play recording",
  );
async function checkContrast() {
  const contrast = await page.evaluate(() => {
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const luminance = (value) => {
      context.fillStyle = value;
      context.fillRect(0, 0, 1, 1);
      const [red, green, blue] = Array.from(
        context.getImageData(0, 0, 1, 1).data,
        (channel) => channel / 255,
      ).map((channel) =>
        channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
      );
      return red * 0.2126 + green * 0.7152 + blue * 0.0722;
    };
    const style = getComputedStyle(document.querySelector(".lead .join"));
    const [dark, light] = [luminance(style.color), luminance(style.backgroundColor)].sort(
      (left, right) => left - right,
    );
    return (light + 0.05) / (dark + 0.05);
  });
  assert.ok(contrast >= 4.5, "Signup contrast " + contrast);
}
async function layout(name, width, height) {
  await page.setViewportSize({ width, height });
  await settle();
  const stats = await page.evaluate(() => {
    const notch = document.querySelector(".notch");
    const bounds = notch.getBoundingClientRect();
    const visible = Array.from(
      document.querySelectorAll(
        ".notch a, .notch button, .lead a, .features h3, .features p,.viewer button,.foot-links a,.display",
      ),
    ).filter((item) => item.offsetWidth > 0);
    return {
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      clipped: visible
        .filter((item) => {
          const box = item.getBoundingClientRect();
          return box.left < 0 || box.right > innerWidth || item.scrollWidth > item.clientWidth + 2;
        })
        .map((item) => item.textContent),
      overrun: notch.scrollWidth > notch.clientWidth + 25,
      notch: bounds.width / document.documentElement.clientWidth,
      top: bounds.top,
      device: document.querySelector(".studio").dataset.device,
      title: document.querySelectorAll("h1").length,
      compact: document.querySelector(".notch button.mobile").offsetHeight,
    };
  });
  assert.ok(
    !stats.overflow && !stats.clipped.length && !stats.overrun,
    JSON.stringify({ name, width, stats }),
  );
  assert.equal(stats.title, 1);
  assert.ok(Math.abs(stats.notch - 0.8) < 0.002 && stats.top === 0);
  if (width <= 768) assert.ok(stats.compact >= 44);
  assert.equal(stats.device, width < 640 ? "phone" : width < 1024 ? "tablet" : "computer");
}
async function checkPhoneInsets() {
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const session = await phone.context().newCDPSession(phone);
  await session.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 47, bottom: 34 } });
  await phone.goto(pathToFileURL(resolve(destination, "index.html")).href);
  await phone.waitForSelector("h1");
  await phone.evaluate(() => document.fonts.ready);
  for (const title of ["A Eclipse", "B Gravity", "C Trajectory"]) {
    await phone.getByLabel(title).tap();
    await phone.waitForSelector("." + title.slice(2).toLowerCase());
    const spacing = await phone.evaluate(() => {
      const bounds = (selector) => document.querySelector(selector).getBoundingClientRect();
      return (
        bounds(".notch .brand").top >= 47 &&
        bounds(".lead .actions").bottom + 8 <= bounds(".compare").top &&
        bounds(".compare").bottom <= innerHeight - 34
      );
    });
    assert.ok(spacing, "Safe area and hero controls for " + title);
    await phone.getByLabel("Open menu").tap();
    if (title === "B Gravity") {
      assert.equal(
        (await phone.locator("#menu").boundingBox()).y -
          (await phone.locator(".notch").boundingBox()).height,
        16,
      );
    }
    await phone.locator('#menu a[href="#faq"]').tap();
    await phone.waitForFunction(
      () => document.getElementById("faq").getBoundingClientRect().top < innerHeight,
    );
    await phone.getByLabel("Back to top").tap();
    await phone.waitForFunction(() => scrollY === 0);
    if (title === "B Gravity") {
      for (const button of await phone.locator(".moon").all()) {
        await button.tap();
        assert.equal(await button.getAttribute("aria-pressed"), "true");
      }
      await phone.locator(".moon").last().tap();
      await phone.getByRole("tooltip").waitFor({ state: "hidden" });
    }
  }
  await phone.close();
  console.log("Touch navigation and simulated phone insets passed");
}
try {
  await checkPhoneInsets();
  if (!process.argv.includes("--controls"))
    for (const name of ["eclipse", "gravity", "trajectory"]) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(name);
      assert.ok(await page.locator("canvas").getAttribute("data-ready"));
      for (const [width, height] of widths) {
        await layout(name, width, height);
        if (width === 1440 || width === 390) {
          const size = width === 390 ? "mobile" : "desktop";
          await checkContrast();
          await shot(name + "-" + size);
          await page.getByRole("button", { name: "Use light theme" }).click();
          await page.mouse.move(1, 1);
          await settle();
          await page.waitForTimeout(260);
          await checkContrast();
          await shot(name + "-" + size + "-light");
          await page.getByRole("button", { name: "Use dark theme" }).click();
          await page.mouse.move(1, 1);
          await jump("#player");
          await playing();
          await shot(name + "-" + size + "-showcase");
          await jump(name === "gravity" ? (width === 390 ? ".bento article" : ".bento") : ".cards");
          await paused();
          await shot(name + "-" + size + "-features");
          await jump(".sample");
          await shot(name + "-" + size + "-demo");
          await jump(".closing");
          await shot(name + "-" + size + "-cta");
          await jump("footer");
          await shot(name + "-" + size + "-footer");
          await page.evaluate(() => scrollTo(0, 0));
          await settle();
        }
      }
      await page.getByLabel("Open menu").focus();
      await page.keyboard.press("Enter");
      await page.locator("#menu").waitFor();
      await page.keyboard.press("Escape");
      await page.locator("#menu").waitFor({ state: "hidden" });
      await page.locator(".lead .join").click();
      await page.locator("dialog[open]").waitFor();
      await page.keyboard.press("Escape");
      await page.evaluate(() => scrollTo(0, 0));
      await settle();
      console.log(name, "7 layouts, themes, menu, video and signup passed");
    }
  await page.setViewportSize({ width: 1440, height: 900 });
  await open("gravity");
  await verifyGravity({ page, widths, shot, jump, settle });
  await open("index");
  await page.locator(".gravity").waitFor();
  for (const [width, height] of widths) {
    await page.setViewportSize({ width, height });
    await settle();
    await page
      .locator(".moon")
      .nth(1)
      .evaluate((button) => button.click());
    const tip = await page.getByRole("tooltip").boundingBox();
    const bar = await page.locator(".compare").boundingBox();
    assert.ok(tip.y + tip.height < bar.y, "Pinned explanation clears comparison at " + width);
    await page.keyboard.press("Escape");
    await jump("#player");
    await playing();
    const fits = await page.evaluate(() => {
      const player = document.getElementById("player").getBoundingClientRect();
      const notch = document.querySelector(".notch").getBoundingClientRect();
      const controls = document.querySelector(".compare").getBoundingClientRect();
      const video = document.querySelector("video");
      return (
        player.top >= notch.bottom &&
        player.bottom <= controls.top &&
        video.loop &&
        video.muted &&
        video.playsInline
      );
    });
    assert.ok(fits, "Playback and device controls at " + width);
    await page.evaluate(() => window.scrollTo(0, 0));
    await settle();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "B Gravity" }).click();
  await page.waitForSelector(".gravity");
  await page.getByRole("button", { name: "C Trajectory" }).click();
  await page.waitForSelector(".trajectory");
  await page.getByRole("button", { name: "Replay entrance" }).click();
  await page.waitForFunction(
    () => document.querySelector(".opening").style.getPropertyValue("--intro") === "1",
  );
  await page.getByRole("button", { name: "Hide comparisons" }).click();
  await page.getByRole("button", { name: "Show comparisons" }).click();
  await page.locator('.lead a[href="#player"]').click();
  await playing();
  await page.waitForTimeout(600);
  await page.getByLabel("Pause recording").click();
  await paused();
  await page.locator('[data-segment="computer"]').press("ArrowLeft");
  await page.waitForSelector('[data-device="tablet"]');
  await page.setViewportSize({ width: 390, height: 844 });
  await jump("video");
  await paused();
  assert.equal(await page.locator(".studio").getAttribute("data-device"), "tablet");
  await page.getByLabel("Play recording", { exact: true }).click();
  await playing();
  await page.getByLabel("Replay recording").click();
  await playing();
  await page.locator("video").evaluate((element) => {
    element.src = "data:video/mp4;base64,AAAA";
    element.play().catch(() => {});
  });
  await page.getByLabel("Retry recording").click();
  await playing();
  await page.locator('[data-segment="phone"]').click();
  await jump("video");
  await playing();
  for (const device of ["tablet", "computer", "phone"]) {
    await page
      .locator('[data-segment="' + device + '"]')
      .first()
      .click();
    await jump("#player");
    await playing();
  }
  await page.getByLabel("Pause recording").click();
  await paused();
  await jump(".cards");
  await jump("#player");
  await paused();
  await page.getByLabel("Play recording", { exact: true }).click();
  await playing();
  await jump(".cards");
  await paused();
  await page.setViewportSize({ width: 1440, height: 900 });
  const readFade = async (offset) => {
    await page.evaluate((offset) => {
      const top = document.querySelector(".cards").getBoundingClientRect().top + scrollY;
      scrollTo(0, top - innerHeight * offset);
    }, offset);
    await settle();
    return page
      .locator(".cards a")
      .first()
      .evaluate((element) => getComputedStyle(element).opacity);
  };
  const middle = await readFade(0.84);
  assert.ok(Number(middle) > 0 && Number(middle) < 1);
  await readFade(0.5);
  await readFade(0.91);
  assert.equal(await readFade(0.84), middle);
  await jump(".sample");
  const demo = page.locator("[data-demo]");
  await demo.getByRole("button", { name: "Study plan" }).click();
  await demo.getByRole("checkbox").first().check();
  await demo.getByRole("button", { name: "Mock results" }).click();
  await demo.locator('button[aria-expanded="false"]').first().click();
  await page.locator("#demo-attempt-detail").waitFor();
  await demo.getByRole("button", { name: "Study plan" }).click();
  assert.ok(await demo.getByRole("checkbox").first().isChecked());
  await demo.getByRole("button", { name: "Reset demo" }).click();
  assert.ok(!(await demo.getByRole("checkbox").first().isChecked()));
  await jump("#faq");
  await page.locator(".grouped button").first().press("Enter");
  assert.equal(await page.locator(".grouped button").first().getAttribute("aria-expanded"), "true");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await jump(".opening");
  await page.locator(".planet .oz-space").first().waitFor();
  await jump("video");
  await page.waitForTimeout(200);
  await paused();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === "webgl2" ? null : original.call(this, type, ...args);
    };
  });
  await open("eclipse");
  await page.locator(".opening .oz-space").waitFor();
  await open("gravity");
  await page.locator(".still-earth").waitFor();
  await shot("gravity-desktop-fallback");
  const content = await readFile(resolve(destination, "index.html"), "utf8");
  await page.goto("about:blank");
  await page.setContent('<iframe width="1050" height="700" sandbox="allow-scripts"></iframe>');
  await page.locator("iframe").evaluate((frame, html) => {
    frame.srcdoc = html;
  }, content);
  const frame = page.frameLocator("iframe");
  await frame.locator("h1").waitFor();
  await frame.getByLabel("Use light theme").click();
  await frame.locator('.lead a[href="#player"]').click();
  await frame.getByLabel("Pause recording").waitFor();
  assert.deepEqual(problems, []);
  console.log(
    "Comparison, playback, reverse scrolling, live demo, FAQ, fallback and sandbox tests passed",
  );
} finally {
  await browser.close();
}

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { converter, parse } from "culori";

const review = pathToFileURL(resolve("output/design-review/index.html")).href;
const output = "output/design-review";
const toOklch = converter("oklch");

function hueDistance(a, b) {
  const difference = Math.abs(a - b) % 360;
  return Math.min(difference, 360 - difference);
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});

try {
  async function auditNavigation(label, expectedAnimation, options = {}) {
    const auditContext = await browser.newContext({
      viewport: { width: options.width ?? 390, height: options.width === 1440 ? 1000 : 844 },
      reducedMotion: options.reduced ? "reduce" : "no-preference",
    });
    const auditPage = await auditContext.newPage();
    await auditPage.goto(review, { waitUntil: "load" });
    await auditPage.bringToFront();
    await auditPage.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    const demo = auditPage.locator("[data-transition-demo]");
    await demo.scrollIntoViewIfNeeded();
    await auditPage.waitForTimeout(100);
    const header = demo.locator("[data-transition-header]");
    const rect = () =>
      header.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return { top: box.top, left: box.left, width: box.width };
      });
    const before = await rect();
    const previousStep = Number(
      await demo.locator("[data-transition-page]").getAttribute("data-transition-page"),
    );
    await auditPage.evaluate(() => new Promise((done) => requestAnimationFrame(done)));
    await demo.getByRole("button", { name: label, exact: true }).click();
    const names = new Set();
    let during = before;
    const checks = expectedAnimation ? 30 : 9;
    for (let index = 0; index < checks; index += 1) {
      await auditPage.waitForTimeout(20);
      const batch = await auditPage.evaluate(() =>
        document.getAnimations().flatMap((animation) => {
          const effect = animation.effect;
          const pseudo = effect && "pseudoElement" in effect ? effect.pseudoElement : "";
          return [animation.animationName, pseudo].filter((name) =>
            String(name).includes("route-"),
          );
        }),
      );
      for (const name of batch) names.add(name);
      if (batch.length) during = await rect();
      if (expectedAnimation && [...names].some((name) => name.includes(expectedAnimation))) break;
    }
    if (expectedAnimation) {
      assert.ok(
        [...names].some((name) => name.includes(expectedAnimation)),
        `expected ${expectedAnimation}, received ${[...names].join(", ") || "no animation"}`,
      );
    }
    await auditPage.waitForTimeout(320);
    const nextStep = Number(
      await demo.locator("[data-transition-page]").getAttribute("data-transition-page"),
    );
    await auditContext.close();
    return { names: [...names], before, during, previousStep, nextStep };
  }

  const forwardAnimation = await auditNavigation("Forward", "forward");
  assert.ok(forwardAnimation.names.some((name) => String(name).includes("route-in-forward")));
  assert.deepEqual(
    forwardAnimation.during,
    forwardAnimation.before,
    "route header stays anchored during the motion",
  );
  assert.equal(forwardAnimation.nextStep, forwardAnimation.previousStep + 1);

  const backAnimation = await auditNavigation("Back", "back");
  assert.ok(backAnimation.names.some((name) => String(name).includes("route-in-back")));
  assert.equal(backAnimation.nextStep, backAnimation.previousStep - 1);

  const browserAnimation = await auditNavigation("Browser back", "fade");
  assert.ok(browserAnimation.names.some((name) => String(name).includes("route-fade")));

  const desktopAnimation = await auditNavigation("Forward", null, { width: 1440 });
  assert.equal(
    desktopAnimation.names.length,
    0,
    "desktop navigation keeps route transitions disabled",
  );

  const reducedAnimation = await auditNavigation("Forward", null, { reduced: true });
  assert.equal(reducedAnimation.names.length, 0, "reduced motion skips route animation");

  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(review, { waitUntil: "load" });
  await page.waitForSelector("[data-sample]");

  const samples = await page.locator("[data-sample]").count();
  assert.equal(samples, 12, "all six palettes appear in light and dark modes");

  const hues = await page.evaluate(() => {
    const read = (element, token) => {
      const probe = document.createElement("span");
      probe.style.color = `var(${token})`;
      probe.style.display = "none";
      element.append(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    };
    return [...document.querySelectorAll("[data-sample]")].map((sample) => ({
      theme: sample.getAttribute("data-sample"),
      colors: ["--tone-start", "--tone-25", "--tone-50", "--tone-75", "--tone-end"].map((token) =>
        read(sample, token),
      ),
      gradient: getComputedStyle(sample.querySelector("[data-gradient]")).backgroundImage,
    }));
  });
  for (const sample of hues) {
    const colors = sample.colors.map((value) => toOklch(parse(value)));
    const visible = colors.filter((color) => color && color.c > 0.02);
    if (visible.length >= 2) {
      const base = visible[0].h;
      for (const color of visible) {
        assert.ok(
          hueDistance(base, color.h) <= 2,
          `${sample.theme} gradient hue drifted to ${color.h} from ${base}`,
        );
      }
    } else {
      assert.ok(
        colors.every((color) => color && color.c <= 0.02),
        `${sample.theme} exposes either a same-hue ramp or a neutral ramp`,
      );
    }
    const stops = sample.gradient.match(/(?:oklch|oklab|color|rgba?|lab|lch)\([^)]*\)/g) ?? [];
    assert.ok(stops.length >= 4, `${sample.theme} renders an eased multi-stop gradient`);
  }

  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: width <= 390 ? 844 : 1000 });
    await page.waitForTimeout(50);
    const audit = await page.evaluate(() => {
      const root = document.documentElement;
      const buttons = [...document.querySelectorAll("[data-sample] button, [data-sample] a")];
      const wraps = buttons
        .filter((element) => getComputedStyle(element).display !== "none")
        .filter((element) => getComputedStyle(element).whiteSpace !== "nowrap")
        .map((element) => element.textContent?.trim());
      const small = [...document.querySelectorAll("main *")]
        .filter((element) => !element.closest("svg, [aria-hidden='true'], pre"))
        .filter((element) =>
          [...element.childNodes].some(
            (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
          ),
        )
        .filter((element) => getComputedStyle(element).display !== "none")
        .map((element) => ({
          text: element.textContent?.trim().slice(0, 50),
          size: parseFloat(getComputedStyle(element).fontSize),
        }))
        .filter((entry) => entry.size < 12);
      return {
        viewport: innerWidth,
        documentWidth: root.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        wraps,
        small,
      };
    });
    assert.ok(
      audit.documentWidth <= audit.viewport && audit.bodyWidth <= audit.viewport,
      `${width}px has horizontal overflow: document ${audit.documentWidth}, body ${audit.bodyWidth}`,
    );
    assert.deepEqual(audit.wraps, [], `${width}px wraps action labels`);
    assert.deepEqual(audit.small, [], `${width}px has readable text below 12px`);
  }

  await page.setViewportSize({ width: 1440, height: 1000 });
  const design = await page.evaluate(() => {
    const highlight = document.querySelector("mark.text-highlight");
    const quote = document.querySelector("blockquote");
    const quoteGlyph = quote?.querySelector("[aria-hidden='true']");
    const quoteBody = quote?.lastElementChild;
    const code = document.querySelector("[data-code]");
    const glyphStyle = getComputedStyle(quoteGlyph);
    return {
      highlightPadding: parseFloat(getComputedStyle(highlight).paddingInlineStart),
      highlightBleed: parseFloat(getComputedStyle(highlight).marginInlineStart),
      highlightBreak: getComputedStyle(highlight).boxDecorationBreak,
      quoteRight: quoteGlyph.getBoundingClientRect().right,
      quoteTextLeft: quoteBody.getBoundingClientRect().left,
      quoteText: quote?.textContent,
      quoteGlyphText: quoteGlyph?.textContent,
      codeFont: getComputedStyle(code).fontFamily,
      codeNumeric: getComputedStyle(code).fontVariantNumeric,
      quotePosition: glyphStyle.position,
    };
  });
  assert.ok(design.highlightPadding > 0 && design.highlightBleed < 0);
  assert.equal(design.highlightBreak, "clone");
  assert.ok(design.quoteRight <= design.quoteTextLeft, "quote mark stays outside the text box");
  assert.equal(design.quoteGlyphText, "");
  assert.doesNotMatch(design.quoteText, /[“”"]/);
  assert.match(design.codeFont, /Roboto Mono/);
  assert.match(design.codeNumeric, /slashed-zero/);
  assert.equal(design.quotePosition, "absolute");

  const focus = page.locator("[data-sample='blue'] button").first();
  await focus.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  const focusStyle = await focus.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      outlineStyle: style.outlineStyle,
      outlineWidth: parseFloat(style.outlineWidth),
      shadow: style.boxShadow,
    };
  });
  assert.notEqual(focusStyle.outlineStyle, "none");
  assert.ok(focusStyle.outlineWidth >= 2);
  assert.notEqual(focusStyle.shadow, "none");

  await page.screenshot({ path: `${output}/desktop.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${output}/phone.png`, fullPage: true });

  await page.setViewportSize({ width: 320, height: 844 });
  await page.getByRole("button", { name: "Open synthetic image 1" }).click();
  const dialog = page.getByRole("dialog", { name: "Image viewer" });
  await dialog.waitFor();
  await page.keyboard.press("g");
  const guideButton = dialog.getByRole("button", { name: "Hide guides" });
  await guideButton.waitFor();
  assert.equal(await guideButton.getAttribute("aria-pressed"), "true");
  assert.ok((await dialog.locator("svg line").count()) >= 12, "center and thirds guides render");
  const dialogOverflow = await dialog.evaluate((element) => ({
    width: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  assert.ok(dialogOverflow.scrollWidth <= dialogOverflow.width);
  const toolbar = await dialog.locator("button:visible").evaluateAll((buttons) =>
    buttons.map((button) => {
      const rect = button.getBoundingClientRect();
      return { left: rect.left, right: rect.right, width: rect.width };
    }),
  );
  for (const rect of toolbar) {
    assert.ok(rect.left >= 0 && rect.right <= 320, "viewer controls fit a 320px phone");
  }
  const guideBefore = await dialog
    .locator("svg")
    .first()
    .evaluate((svg) => {
      const rect = svg.getBoundingClientRect();
      return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    });
  await page.keyboard.press("+");
  await page.waitForTimeout(500);
  const guideAfter = await dialog
    .locator("svg")
    .first()
    .evaluate((svg) => {
      const rect = svg.getBoundingClientRect();
      return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    });
  assert.ok(
    Math.abs(guideAfter.width - guideBefore.width) > 1 ||
      Math.abs(guideAfter.left - guideBefore.left) > 1,
    "guides zoom with the image plane",
  );
  await page.screenshot({ path: `${output}/viewer-guides.png` });
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Open synthetic image 1" }).click();
  await page.getByRole("dialog").waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Show guides" }).getAttribute("aria-pressed"),
    "false",
  );
  await page.keyboard.press("Escape");

  await context.close();

  assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);
  console.log(
    JSON.stringify(
      {
        ok: true,
        samples,
        widths: [320, 390, 768, 1440],
        screenshots: ["desktop.png", "phone.png", "viewer-guides.png"],
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}

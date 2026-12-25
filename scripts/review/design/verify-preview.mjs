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
    await page.locator("[data-interaction-review]").scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
    const audit = await page.evaluate(() => {
      const root = document.documentElement;
      const buttons = [...document.querySelectorAll("[data-sample] button, [data-sample] a")];
      const wraps = buttons
        .filter((element) => getComputedStyle(element).display !== "none")
        .filter((element) => getComputedStyle(element).whiteSpace !== "nowrap")
        .map((element) => element.textContent?.trim());
      const small = [...document.querySelectorAll("main *")]
        .filter((element) => !element.closest("svg, [aria-hidden='true'], pre"))
        .filter((element) => !element.closest("[data-composer-command-chip]"))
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

    const interaction = await page.evaluate(() => {
      const review = document.querySelector("[data-interaction-review]");
      const copy = review.querySelector("[data-ask-copy]");
      const textarea = review.querySelector("textarea");
      const chip = review.querySelector("[data-composer-command-chip]");
      const trigger = review.querySelector("[data-notification-trigger] button");
      const badge = trigger?.parentElement?.querySelector("span[aria-hidden='true']");
      const beam = review.querySelector("[data-composer-beam-effect]");
      return {
        copy: parseFloat(getComputedStyle(copy).fontSize),
        textarea: parseFloat(getComputedStyle(textarea).fontSize),
        chip: parseFloat(getComputedStyle(chip).fontSize),
        chipHeight: chip ? chip.getBoundingClientRect().height : 0,
        trigger: trigger ? trigger.getBoundingClientRect().width : 0,
        triggerHeight: trigger ? trigger.getBoundingClientRect().height : 0,
        badgeHeight: badge ? badge.getBoundingClientRect().height : 0,
        badgeVisible: badge?.textContent?.trim().endsWith("+") ?? false,
        badgeColor: badge ? getComputedStyle(badge).backgroundColor : "",
        beam: beam ? getComputedStyle(beam, "::after").backgroundImage : "",
        beamPaused: beam?.hasAttribute("data-paused") ?? true,
        attachment: (() => {
          const chip = review.querySelector("[data-ask-attachment-sample]");
          const label = chip.querySelector("span.truncate");
          const remove = chip.querySelector('button[aria-label^="Remove "]');
          const box = chip.getBoundingClientRect();
          const target = remove.getBoundingClientRect();
          return {
            truncated: label.scrollWidth > label.clientWidth,
            targetWidth: target.width,
            targetHeight: target.height,
            fits: target.left >= box.left && target.right <= box.right && target.top >= box.top,
          };
        })(),
      };
    });
    const narrow = width < 640;
    assert.equal(interaction.copy, 12, `${width}px Ask copy keeps the 12px floor`);
    assert.equal(
      interaction.textarea,
      narrow ? 16 : 14,
      `${width}px composer input stays readable`,
    );
    assert.equal(interaction.chip, 8, `${width}px tool chip keeps its compact 8px label`);
    assert.ok(interaction.chipHeight <= 24, `${width}px tool chip stays compact`);
    assert.equal(interaction.beamPaused, false, `${width}px composer pulse is active`);
    assert.equal(interaction.trigger, 36, "the bell matches the theme control width");
    assert.equal(interaction.triggerHeight, 36, "the bell matches the theme control height");
    assert.ok(interaction.badgeHeight >= 16, "the unread badge has enough room for 9+");
    assert.ok(interaction.badgeVisible, "an over-nine unread count reads 9+");
    assert.match(interaction.badgeColor, /oklch|oklab|rgb/, "the count uses a theme colour");
    assert.match(interaction.beam, /radial-gradient/, "the composer carries its monochrome pulse");
    assert.equal(interaction.attachment.truncated, true, `${width}px truncates the long filename`);
    assert.equal(interaction.attachment.fits, true, `${width}px keeps Remove inside the chip`);
    assert.ok(
      interaction.attachment.targetWidth >= 44 && interaction.attachment.targetHeight >= 44,
      `${width}px keeps the attachment Remove target accessible`,
    );
  }

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator("[data-interaction-review]").scrollIntoViewIfNeeded();
  const firstRow = page.locator("[data-row-id='review-1']").first();
  const rowBox = await firstRow.boundingBox();
  assert.ok(rowBox, "the notification row is visible");
  await page.mouse.move(rowBox.x + rowBox.width - 30, rowBox.y + rowBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(rowBox.x + 42, rowBox.y + rowBox.height / 2, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(420);
  const swipe = await firstRow.evaluate((element) => {
    const front = element.querySelector('[role="group"] > div:last-child');
    return {
      transform: front ? getComputedStyle(front).transform : "none",
      cells: [...element.querySelectorAll('[role="group"] > button')].map(
        (cell) => getComputedStyle(cell).visibility,
      ),
    };
  });
  assert.notEqual(swipe.transform, "none", "a left swipe moves the notification row");
  assert.ok(swipe.cells.includes("visible"), "the swipe reveals its action cells");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Read all" }).click();
  await page.getByRole("button", { name: "All read" }).waitFor();
  assert.equal(await page.getByText("You're all caught up").count(), 1, "Read all clears unread");

  for (const theme of ["graphite", "terracotta", "blue", "lime", "violet", "rose"]) {
    for (const dark of [false, true]) {
      const themed = await page.evaluate(
        ({ theme, dark }) => {
          const surface = document.querySelector("[data-interaction-surface]");
          surface.setAttribute("data-theme", theme);
          surface.classList.toggle("dark", dark);
          const badge = surface.querySelector("[data-notification-trigger] [aria-hidden='true']");
          const beam = surface.querySelector("[data-composer-beam-effect]");
          return {
            overflow: surface.scrollWidth - surface.clientWidth,
            badge: getComputedStyle(badge).backgroundColor,
            beam: getComputedStyle(beam, "::after").backgroundImage,
            beamPaused: beam.hasAttribute("data-paused"),
          };
        },
        { theme, dark },
      );
      assert.ok(themed.overflow <= 1, `${theme}/${dark ? "dark" : "light"} stays inside its card`);
      assert.match(themed.badge, /oklch|oklab|rgb/, `${theme} keeps the badge themed`);
      assert.match(themed.beam, /radial-gradient/, `${theme} keeps the monochrome pulse`);
      assert.equal(
        themed.beamPaused,
        false,
        `${theme}/${dark ? "dark" : "light"} keeps the pulse active`,
      );
    }
  }

  const motionReview = page.locator("[data-sidebar-motion-review]");
  await motionReview.scrollIntoViewIfNeeded();
  const motionToggle = motionReview.locator("[data-sidebar-motion-toggle]");
  const menu = motionReview.locator("[data-sidebar-menu]");
  await motionToggle.click();
  await page.waitForTimeout(20);
  const sidebarForward = await menu.evaluate((element) => ({
    menu: element.getAttribute("data-sidebar-menu"),
    motion: element.getAttribute("data-sidebar-motion"),
    transform: getComputedStyle(element).transform,
  }));
  assert.equal(sidebarForward.menu, "ask");
  assert.equal(sidebarForward.motion, "forward");
  assert.match(sidebarForward.transform, /matrix\(1, 0, 0, 1, -\d/, "menu enters from the left");
  await page.waitForTimeout(280);
  await motionToggle.click();
  await page.waitForTimeout(20);
  const sidebarBack = await menu.evaluate((element) => ({
    menu: element.getAttribute("data-sidebar-menu"),
    motion: element.getAttribute("data-sidebar-motion"),
    transform: getComputedStyle(element).transform,
  }));
  assert.equal(sidebarBack.menu, "universal");
  assert.equal(sidebarBack.motion, "back");
  assert.match(sidebarBack.transform, /matrix\(1, 0, 0, 1, \d/, "menu returns from the right");

  const reducedContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
    hasTouch: true,
  });
  const reducedPage = await reducedContext.newPage();
  await reducedPage.goto(review, { waitUntil: "load" });
  await reducedPage.waitForSelector("[data-interaction-review]");
  assert.equal(
    await reducedPage.locator("[data-composer-beam-static]").count(),
    1,
    "reduced motion uses the static composer ring",
  );
  const touchTargets = await reducedPage
    .locator('[data-ask-attachments] button[aria-label^="Remove "]')
    .evaluateAll((nodes) =>
      nodes.map((node) => {
        const box = node.getBoundingClientRect();
        return { width: box.width, height: box.height };
      }),
    );
  assert.equal(touchTargets.length, 2);
  assert.ok(
    touchTargets.every((target) => target.width >= 44 && target.height >= 44),
    "coarse pointers get 44px attachment Remove targets",
  );
  const attachmentRow = reducedPage.locator("[data-ask-attachments]");
  await attachmentRow.scrollIntoViewIfNeeded();
  const attachmentBox = await attachmentRow.boundingBox();
  const touchDriver = await reducedContext.newCDPSession(reducedPage);
  await touchDriver.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      {
        x: attachmentBox.x + attachmentBox.width - 24,
        y: attachmentBox.y + attachmentBox.height / 2,
      },
    ],
  });
  await touchDriver.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: attachmentBox.x + 24, y: attachmentBox.y + attachmentBox.height / 2 }],
  });
  await touchDriver.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await reducedPage.waitForTimeout(250);
  assert.ok(
    (await attachmentRow.evaluate((node) => node.scrollLeft)) > 0,
    "touch gestures scroll the attachment row horizontally",
  );
  await reducedPage.locator('[aria-label^="Remove constitutional-law"]').tap();
  assert.equal(
    await reducedPage.locator("[data-ask-attachments] > div").count(),
    1,
    "touch removal deletes only the selected attachment",
  );
  // Exercise the actual populated Ask panel, not the initial Dashboard rail.
  const desktopLive = await reducedPage.locator("[data-sidebar-live-shell]").boundingBox();
  assert.ok(desktopLive, "the populated desktop sidebar is visible");
  await reducedPage.evaluate(
    (x) =>
      document
        .elementFromPoint(x, 500)
        ?.dispatchEvent(new WheelEvent("wheel", { deltaY: 300, bubbles: true, cancelable: true })),
    desktopLive.x,
  );
  await reducedPage.waitForTimeout(70);
  await reducedPage.locator("[data-sidebar-nav-next]").click();
  await reducedPage.locator("[data-sidebar-live-shell] [data-sidebar-menu=ask]").waitFor();
  const touchHistory = reducedPage.locator("[data-sidebar-live-shell] [data-scroll-area=chats]");
  await touchHistory.scrollIntoViewIfNeeded();
  const touchHistoryBefore = await touchHistory.evaluate((node) => node.scrollTop);
  const touchHistoryMetrics = await touchHistory.evaluate((node) => ({
    clientHeight: node.clientHeight,
    scrollHeight: node.scrollHeight,
    overflowY: getComputedStyle(node).overflowY,
  }));
  assert.ok(
    touchHistoryMetrics.scrollHeight > touchHistoryMetrics.clientHeight &&
      touchHistoryMetrics.overflowY === "auto",
    "the phone history has a usable overflow viewport",
  );
  // Use a visible row on the left, clear of the row's floating actions.
  const gestureProbe = await touchHistory.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const x = rect.left + 80;
    const y = rect.top + 400;
    return { x, y, hit: document.elementFromPoint(x, y)?.outerHTML.slice(0, 240) };
  });
  await touchDriver.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: gestureProbe.x, y: gestureProbe.y }],
  });
  for (let step = 1; step <= 10; step += 1) {
    await touchDriver.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: gestureProbe.x, y: gestureProbe.y - 20 * step }],
    });
    await reducedPage.waitForTimeout(35);
  }
  await touchDriver.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await reducedPage.waitForTimeout(300);
  assert.ok(
    (await touchHistory.evaluate((node) => node.scrollTop)) > touchHistoryBefore,
    `touch gestures scroll a populated Ask history: ${JSON.stringify({ ...touchHistoryMetrics, top: await touchHistory.evaluate((node) => node.scrollTop) })}`,
  );
  await reducedPage.screenshot({
    path: "output/design-review/populated-history-phone-touch.png",
    fullPage: true,
  });
  const reducedMotionReview = reducedPage.locator("[data-sidebar-motion-review]");
  await reducedMotionReview.scrollIntoViewIfNeeded();
  await reducedMotionReview.locator("[data-sidebar-motion-toggle]").click();
  await reducedPage.waitForTimeout(30);
  const reducedMenu = await reducedMotionReview
    .locator("[data-sidebar-menu]")
    .evaluate((element) => getComputedStyle(element).transform);
  assert.equal(reducedMenu, "none", "reduced motion skips the sidebar translation");
  await reducedContext.close();

  const chipRowMetrics = await page.locator("[data-ask-attachments]").evaluate((node) => ({
    content: node.scrollWidth,
    width: node.clientWidth,
    text: node.textContent,
    height: node.firstElementChild.getBoundingClientRect().height,
  }));
  assert.ok(
    chipRowMetrics.content > chipRowMetrics.width,
    `multiple chips overflow one row: ${JSON.stringify(chipRowMetrics)}`,
  );
  assert.equal(chipRowMetrics.height, 48, "attachment chips retain their 48px height");
  await page.locator("[data-ask-attachments]").focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(80);
  assert.ok(
    (await page.locator("[data-ask-attachments]").evaluate((node) => node.scrollLeft)) > 0,
    "keyboard focus allows horizontal attachment scrolling",
  );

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

  const sidebarContext = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const sidebarPage = await sidebarContext.newPage();
  const sidebarErrors = [];
  sidebarPage.on("pageerror", (error) => sidebarErrors.push(error.message));
  await sidebarPage.goto(review, { waitUntil: "load" });
  await sidebarPage.waitForSelector("[data-sidebar-live]");

  const sidebarSamples = await sidebarPage.evaluate(() =>
    [...document.querySelectorAll("[data-sidebar-sample]")].map((sample) => {
      const body = sample.querySelector("[data-sidebar-body]");
      const bodyStyle = getComputedStyle(body);
      const firstNav = sample.querySelector('[data-sidebar-primary-destination="dashboard"]');
      const countNodes = [...sample.querySelectorAll("[data-sidebar-count]")];
      const summary = sample.querySelector("[data-sidebar-summary-trigger]");
      const controls = [
        ...sample.querySelectorAll("[data-sidebar-primary-destination], [data-liquid-nav]"),
      ].filter((control) => {
        const box = control.getBoundingClientRect();
        return box.width > 0 && box.height > 0;
      });
      return {
        state: sample.getAttribute("data-sidebar-state"),
        expanded: sample.getAttribute("data-sidebar-expanded") === "true",
        variant: sample.getAttribute("data-sidebar-variant"),
        bodyWidth: body.getBoundingClientRect().width,
        bodyScrollWidth: body.scrollWidth,
        bodyClientWidth: body.clientWidth,
        radius: parseFloat(bodyStyle.borderTopLeftRadius),
        borderWidth: parseFloat(bodyStyle.borderRightWidth),
        shadow: bodyStyle.boxShadow,
        navHeight: firstNav?.getBoundingClientRect().height ?? 0,
        rows: controls.map((control) => {
          const box = control.getBoundingClientRect();
          const icon = control.querySelector("svg")?.getBoundingClientRect();
          const target = getComputedStyle(control, "::before");
          return {
            height: box.height,
            centerX: icon ? icon.left + icon.width / 2 : null,
            targetHeight: target.position === "absolute" ? parseFloat(target.height) : box.height,
          };
        }),
        counts: countNodes.map((node) => ({
          value: Number(node.getAttribute("data-sidebar-count")),
          label: node.getAttribute("aria-label"),
        })),
        summary: summary?.textContent?.replace(/\s+/g, " ").trim() ?? "",
        summaryLabel: summary?.getAttribute("aria-label") ?? "",
        summaryLoading: summary?.getAttribute("aria-busy") === "true",
        links: sample.querySelectorAll("a[href], button").length,
      };
    }),
  );

  assert.equal(sidebarSamples.length, 6, "six sidebar review states are rendered");
  assert.ok(sidebarSamples.some((sample) => sample.state === "loading"));
  assert.ok(sidebarSamples.some((sample) => sample.state === "unavailable"));
  assert.ok(sidebarSamples.some((sample) => sample.expanded === false));
  assert.ok(sidebarSamples.some((sample) => sample.variant === "mobile"));
  for (const sample of sidebarSamples) {
    assert.ok(
      Math.abs(sample.bodyWidth - (sample.expanded ? 256 : 48)) <= 0.5,
      `sidebar ${sample.expanded ? "expanded" : "collapsed"} width is tokenized`,
    );
    assert.equal(Math.round(sample.radius), 0, "the docked sidebar has square corners");
    assert.equal(
      sample.borderWidth >= 1,
      sample.variant === "desktop",
      "the desktop sidebar keeps its inner hairline; the mobile Sheet draws its own",
    );
    assert.equal(sample.shadow, "none", "the sidebar carries no elevation");
    assert.ok(
      sample.bodyScrollWidth <= sample.bodyClientWidth + 1,
      `sidebar ${sample.state} state has no horizontal overflow`,
    );
    assert.equal(
      sample.navHeight,
      32,
      `${sample.variant} navigation rows keep their visual height`,
    );
    for (const row of sample.rows) {
      assert.equal(row.height, 32);
      if (sample.variant === "mobile") {
        assert.ok(row.targetHeight >= 44, "mobile navigation rows keep a 44px touch target");
      }
    }
    assert.ok(sample.links > 0, "navigation remains usable in every summary state");
  }

  const zeroSidebar = sidebarSamples.find(
    (sample) => sample.counts.length && sample.counts.every((count) => count.value === 0),
  );
  assert.ok(zeroSidebar, "the ready zero-data state renders real zeros");
  assert.ok(zeroSidebar.summary.length > 0, "the ready trigger renders a visible summary");
  assert.match(zeroSidebar.summaryLabel, /study plan 0% complete, storage 0% used, 0 open todos/i);
  assert.ok(zeroSidebar.counts.every((count) => count.label?.includes("0")));

  const loadingSidebar = sidebarSamples.find((sample) => sample.state === "loading");
  assert.deepEqual(loadingSidebar.counts, [], "loading omits counts instead of inventing zeroes");
  assert.equal(loadingSidebar.summaryLoading, true, "loading keeps the account trigger usable");
  assert.match(loadingSidebar.summaryLabel, /study summary loading/i);

  const unavailableSidebar = sidebarSamples.find((sample) => sample.state === "unavailable");
  assert.deepEqual(unavailableSidebar.counts, [], "unavailable omits counts");
  assert.ok(unavailableSidebar.summary.length > 0, "unavailable keeps a visible footer label");
  assert.match(unavailableSidebar.summaryLabel, /study summary unavailable/i);
  assert.equal(unavailableSidebar.summaryLoading, false, "unavailable is not a permanent spinner");
  assert.ok(unavailableSidebar.links > 0, "navigation works when the summary request fails");

  const collapsedSidebar = sidebarSamples.find((sample) => !sample.expanded);
  const iconCenters = collapsedSidebar.rows
    .map((row) => row.centerX)
    .filter((centerX) => centerX !== null);
  assert.ok(iconCenters.length > 8, "the collapsed rail includes every icon destination");
  assert.ok(
    Math.max(...iconCenters) - Math.min(...iconCenters) <= 1,
    "every collapsed desktop icon shares one vertical axis",
  );
  assert.match(
    collapsedSidebar.summaryLabel,
    /study plan 76% complete, storage 48% used, 6 open todos/i,
    "the collapsed rail carries the summary in its account label",
  );

  const live = sidebarPage.locator("[data-sidebar-live]");
  const liveFrame = sidebarPage.locator("[data-sidebar-live-frame]");
  const paletteColors = [];
  for (const theme of ["graphite", "terracotta", "blue", "lime", "violet", "rose"]) {
    for (const dark of [false, true]) {
      await sidebarPage.locator("[data-sidebar-palette]").selectOption(theme);
      const currentDark =
        (await sidebarPage.locator("[data-sidebar-mode-toggle]").getAttribute("aria-pressed")) ===
        "true";
      if (currentDark !== dark) await sidebarPage.locator("[data-sidebar-mode-toggle]").click();
      await sidebarPage.waitForTimeout(240);
      const snapshot = await liveFrame.evaluate((frame) => {
        const body = frame.querySelector("[data-sidebar-body]");
        const style = getComputedStyle(body);
        const activeRow = body.querySelector('[aria-current="page"]');
        const probe = document.createElement("span");
        probe.style.color = style.getPropertyValue("--primary");
        body.append(probe);
        const primaryColor = getComputedStyle(probe).color;
        probe.remove();
        return {
          theme: frame.getAttribute("data-theme"),
          dark: frame.classList.contains("dark"),
          background: style.backgroundColor,
          foreground: style.color,
          primary: primaryColor,
          activeColor: activeRow ? getComputedStyle(activeRow).color : "",
          rows: frame.querySelectorAll("[data-liquid-nav]").length,
        };
      });
      assert.equal(snapshot.theme, theme);
      assert.equal(snapshot.dark, dark);
      assert.ok(snapshot.rows > 8, "the live sidebar renders every destination");
      assert.equal(
        snapshot.activeColor,
        snapshot.primary,
        "the current row uses the palette's primary ink",
      );
      paletteColors.push(`${snapshot.background}|${snapshot.foreground}`);
    }
  }
  assert.equal(
    new Set(paletteColors).size,
    12,
    "all six palettes render distinct light and dark sidebar surfaces",
  );

  await sidebarPage.locator("[data-sidebar-palette]").selectOption("graphite");
  if (
    (await sidebarPage.locator("[data-sidebar-mode-toggle]").getAttribute("aria-pressed")) ===
    "true"
  ) {
    await sidebarPage.locator("[data-sidebar-mode-toggle]").click();
  }
  await live.scrollIntoViewIfNeeded();
  const shell = sidebarPage.locator("[data-sidebar-live-shell]");
  assert.ok(Math.abs((await shell.boundingBox()).width - 256) <= 0.5);
  await sidebarPage.locator("[data-sidebar-toggle]").click();
  await sidebarPage.waitForTimeout(260);
  assert.ok(Math.abs((await shell.boundingBox()).width - 48) <= 0.5);
  const collapsedTrigger = shell.locator('button[aria-label^="Open account menu"]');
  await collapsedTrigger.hover();
  const collapsedTooltip = sidebarPage.getByRole("tooltip");
  await collapsedTooltip.waitFor();
  assert.match(
    await collapsedTooltip.innerText(),
    /Study plan 76% complete · Storage 48% used · 6 open todos/,
  );
  await collapsedTrigger.click();
  await sidebarPage.waitForTimeout(180);
  assert.equal(
    await sidebarPage.getByRole("tooltip").count(),
    0,
    "the collapsed summary tooltip yields to the open account menu",
  );
  const collapsedMenuSurface = sidebarPage.locator("[data-dropdown-summary]").locator("xpath=..");
  const collapsedSurfaceBox = await collapsedMenuSurface.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
  });
  assert.ok(
    collapsedSurfaceBox.left >= 0 &&
      collapsedSurfaceBox.right <= 1440 &&
      collapsedSurfaceBox.top >= 0 &&
      collapsedSurfaceBox.bottom <= 1100,
  );
  await sidebarPage.keyboard.press("Escape");
  await sidebarPage.locator("[data-sidebar-toggle]").click();
  await sidebarPage.waitForTimeout(260);
  assert.ok(Math.abs((await shell.boundingBox()).width - 256) <= 0.5);

  const firstLink = shell.locator('[data-sidebar-primary-destination="dashboard"]');
  await firstLink.focus();
  await sidebarPage.keyboard.press("Tab");
  await sidebarPage.keyboard.press("Shift+Tab");
  const sidebarFocusStyle = await firstLink.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      outlineStyle: style.outlineStyle,
      outlineWidth: parseFloat(style.outlineWidth),
      shadow: style.boxShadow,
    };
  });
  assert.notEqual(sidebarFocusStyle.outlineStyle, "none", "sidebar keyboard focus is visible");
  assert.ok(sidebarFocusStyle.outlineWidth >= 2);
  assert.notEqual(sidebarFocusStyle.shadow, "none");

  const profileTrigger = sidebarPage
    .locator("[data-sidebar-live-shell]")
    .locator('button[aria-label^="Open account menu"]');
  await profileTrigger.click();
  const accountMenu = sidebarPage.getByRole("menu", { name: "Account" });
  await accountMenu.waitFor();
  const accountMenuText = await accountMenu.innerText();
  const accountOverview = sidebarPage.locator("[data-dropdown-summary]");
  await accountOverview.waitFor();
  assert.ok(
    await accountOverview.evaluate((node) => !node.closest('[role="menu"]')),
    "the overview sits outside the menu's keyboard action sequence",
  );
  assert.equal(await accountMenu.getByRole("menuitem").count(), 5);
  const accountOverviewText = (await accountOverview.innerText()).replace(/\s+/g, " ");
  assert.match(accountOverviewText, /Yasir Noori/);
  assert.match(accountOverviewText, /yasir@example\.com/);
  assert.match(accountOverviewText, /38 of 50 done/i);
  assert.match(accountOverviewText, /1 overdue/i);
  assert.equal(await accountOverview.locator('[role="progressbar"]').count(), 1);
  const summaryAlignment = await sidebarPage.evaluate(() => {
    const metric = document
      .querySelector('[data-dropdown-summary-metric="plan-and-todos"]')
      ?.getBoundingClientRect().left;
    const action = document
      .querySelector('[role="menu"] [data-menu-row="storage"] > span:first-child')
      ?.getBoundingClientRect().left;
    return { metric, action };
  });
  assert.ok(
    summaryAlignment.metric !== undefined &&
      summaryAlignment.action !== undefined &&
      Math.abs(summaryAlignment.metric - summaryAlignment.action) <= 0.5,
    "the summary surface aligns to the command icon column inside the same dropdown",
  );
  for (const label of ["Notifications", "Shortcuts", "Settings", "Log out"]) {
    assert.match(accountMenuText, new RegExp(label), `account menu contains ${label}`);
  }
  assert.doesNotMatch(accountMenuText, /Exam scope|Study scope|Manage exams/i);

  const storageAction = accountMenu.getByRole("menuitem", { name: /Open storage details/ });
  await storageAction.click();
  const storageDialog = sidebarPage.getByRole("dialog", { name: "Storage usage" });
  await storageDialog.waitFor();
  const storageDialogText = (await storageDialog.innerText()).replace(/\s+/g, " ");
  assert.match(storageDialogText, /2\.2 GB of 4\.7 GB used/i);
  assert.match(storageDialogText, /12 of 100 files/i);
  assert.match(storageDialogText, /Documents/);
  assert.equal(
    await storageDialog.evaluate((node) => node.contains(document.activeElement)),
    true,
    "opening Storage details moves focus into its dialog",
  );
  await sidebarPage.keyboard.press("Escape");
  await storageDialog.waitFor({ state: "detached" });
  await sidebarPage.waitForFunction(
    () =>
      document.activeElement ===
      document.querySelector("[data-sidebar-live-shell] button[aria-label^='Open account menu']"),
  );

  await profileTrigger.click();
  await accountMenu.waitFor();
  await accountMenu.getByRole("menuitem", { name: /^Notifications/ }).click();
  const notificationCenter = sidebarPage.getByRole("dialog", { name: "Workspace notifications" });
  await notificationCenter.waitFor();
  const notificationText = await notificationCenter.innerText();
  assert.match(notificationText, /Study attention/);
  assert.match(notificationText, /Backup import completed/);
  assert.equal(
    await notificationCenter.evaluate((node) => node.contains(document.activeElement)),
    true,
    "opening notifications moves focus into the panel",
  );
  await sidebarPage.keyboard.press("Escape");
  await notificationCenter.waitFor({ state: "detached" });
  await sidebarPage.waitForFunction(
    () =>
      document.activeElement ===
      document.querySelector("[data-sidebar-live-shell] button[aria-label^='Open account menu']"),
  );
  assert.ok(true, "closing notifications returns focus to the profile trigger");

  await sidebarPage.locator("[data-sidebar-summary-next]").click();
  await sidebarPage.waitForTimeout(30);
  assert.match(
    await profileTrigger.getAttribute("aria-label"),
    /study plan 92% complete, storage 92% used, 8 open todos, 2 overdue/i,
  );
  assert.ok(
    await profileTrigger.evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
    "the warning summary stays within the expanded footer",
  );
  const movingPlan = profileTrigger.locator("[data-summary-plan] [style*='transition']");
  assert.ok((await movingPlan.count()) > 0, "a refreshed headline rolls to its new value");
  await profileTrigger.click();
  const warningOverview = sidebarPage.locator("[data-dropdown-summary]");
  await warningOverview.waitFor();
  const warningPopup = warningOverview.locator("..");
  const warningText = (await warningPopup.innerText()).replace(/\s+/g, " ");
  assert.match(warningText, /Nearly full/i);
  assert.match(warningText, /2 overdue/i);
  assert.ok(
    await warningPopup.evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
    "the warning popup stays within its menu width",
  );
  const storageProgress = warningPopup.getByRole("progressbar", {
    name: "Cloud storage used",
  });
  await sidebarPage.waitForTimeout(350);
  const warningColors = await storageProgress.evaluate((node) => {
    const fill = node.querySelector("div > div");
    const probe = document.createElement("span");
    probe.style.color = getComputedStyle(document.documentElement).getPropertyValue("--warning");
    node.append(probe);
    return {
      fill: fill ? getComputedStyle(fill).backgroundColor : "",
      warning: getComputedStyle(probe).color,
    };
  });
  assert.equal(
    warningColors.fill,
    warningColors.warning,
    "the storage rail uses the warning token before it reaches the quota",
  );
  await sidebarPage.keyboard.press("Escape");

  await sidebarPage.locator("[data-sidebar-summary-next]").click();
  assert.match(await profileTrigger.getAttribute("aria-label"), /storage unavailable/i);
  assert.ok(
    await profileTrigger.evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
    "an unavailable storage figure does not overflow the footer",
  );
  await profileTrigger.click();
  const unavailablePopup = sidebarPage.locator("[data-dropdown-summary]").locator("..");
  assert.match(
    (await unavailablePopup.innerText()).replace(/\s+/g, " "),
    /Cloud storage is unavailable/i,
  );
  await sidebarPage.keyboard.press("Escape");
  await sidebarPage.locator("[data-sidebar-summary-next]").click();
  assert.equal(await profileTrigger.getAttribute("aria-busy"), "true");
  await sidebarPage.locator("[data-sidebar-summary-next]").click();
  assert.match(await profileTrigger.getAttribute("aria-label"), /study summary unavailable/i);
  await sidebarPage.locator("[data-sidebar-summary-next]").click();

  // Keep overflowing rows in the shared run so an empty/inert viewport cannot
  // masquerade as success. The fixture begins on Dashboard; select Ask first.
  await sidebarPage.locator("[data-sidebar-nav-next]").click();
  await sidebarPage.locator("[data-sidebar-live-shell] [data-sidebar-menu=ask]").waitFor();
  const historyViewport = sidebarPage.locator("[data-sidebar-live-shell] [data-scroll-area=chats]");
  await historyViewport.scrollIntoViewIfNeeded();
  const historyMetrics = await historyViewport.evaluate((node) => ({
    height: node.clientHeight,
    contentHeight: node.scrollHeight,
    overflowY: getComputedStyle(node).overflowY,
  }));
  assert.ok(historyMetrics.contentHeight > historyMetrics.height, "Ask history has real overflow");
  assert.notEqual(historyMetrics.overflowY, "hidden");
  await sidebarPage
    .getByRole("searchbox", { name: "Search chats" })
    .fill("Synthetic revision notes");
  assert.equal(
    await sidebarPage.locator("[data-sidebar-live-shell] [data-chat]").count(),
    24,
    "Ask history searches populated conversation content",
  );
  await sidebarPage.getByRole("searchbox", { name: "Search chats" }).fill("");
  await sidebarPage.waitForTimeout(350);
  await historyViewport.evaluate((node) => {
    node.scrollTop = 0;
  });
  const desktopHistoryBox = await historyViewport.boundingBox();
  await sidebarPage.mouse.move(
    desktopHistoryBox.x + desktopHistoryBox.width / 2,
    desktopHistoryBox.y + desktopHistoryBox.height / 2,
  );
  await sidebarPage.mouse.wheel(0, 180);
  await sidebarPage.waitForTimeout(150);
  assert.ok(
    (await historyViewport.evaluate((node) => node.scrollTop)) > 0,
    "wheel scrolls Ask history",
  );
  await historyViewport.evaluate((node) => {
    node.scrollTop = 0;
  });
  await historyViewport.focus();
  await sidebarPage.keyboard.press("PageDown");
  await sidebarPage.waitForTimeout(150);
  assert.ok(
    (await historyViewport.evaluate((node) => node.scrollTop)) > 0,
    "the keyboard scrolls Ask history",
  );

  // Move past that contextual panel before observing the rail-to-rail spring.
  for (let index = 0; index < 12; index += 1) {
    if (
      (await sidebarPage
        .locator("[data-sidebar-live-shell]")
        .evaluate((shell) =>
          shell.querySelector("[data-liquid-nav-root]")?.getAttribute("data-liquid-active"),
        )) === "tasks"
    )
      break;
    await sidebarPage.locator("[data-sidebar-nav-next]").click();
    await sidebarPage.waitForTimeout(80);
  }
  await sidebarPage.evaluate(() => {
    const root = document.querySelector("[data-sidebar-live-shell] [data-liquid-nav-root]");
    const path = root?.querySelector("path");
    window.__liquidD = [path?.getAttribute("d") ?? ""];
    const observer = new MutationObserver(() => {
      window.__liquidD.push(root?.querySelector("path")?.getAttribute("d") ?? "");
    });
    // Navigation may replace the path; observe its stable root instead of a
    // detached SVG node so the recorded frames describe real motion.
    observer.observe(root, { attributes: true, subtree: true, attributeFilter: ["d"] });
    window.__liquidObserver = observer;
  });
  await sidebarPage.locator("[data-sidebar-nav-next]").click();
  await sidebarPage.waitForTimeout(720);
  const liquidMotion = await sidebarPage.evaluate(() => {
    window.__liquidObserver.disconnect();
    return {
      frames: new Set(window.__liquidD).size,
      active: document
        .querySelector("[data-sidebar-live-shell] [data-liquid-nav-root]")
        ?.getAttribute("data-liquid-active"),
      journalChildren: document.querySelectorAll(
        '[data-sidebar-live-shell] [data-liquid-nav^="journal-"]',
      ).length,
    };
  });
  assert.ok(
    liquidMotion.frames > 4,
    `the liquid drop glides through the spring frames: ${JSON.stringify(liquidMotion)}`,
  );
  assert.equal(liquidMotion.active, "history");

  await sidebarPage.locator("[data-sidebar-nav-next]").click();
  await sidebarPage.waitForTimeout(350);
  assert.equal(
    await sidebarPage
      .locator("[data-sidebar-live-shell] [data-liquid-nav-root]")
      .getAttribute("data-liquid-active"),
    "compare",
  );

  await sidebarPage.locator("[data-sidebar-nav-next]").click();
  await sidebarPage.waitForTimeout(120);
  for (let index = 0; index < 10; index += 1) {
    const active = await sidebarPage
      .locator("[data-sidebar-live-shell]")
      .evaluate((shell) =>
        shell.querySelector("[data-liquid-nav-root]")?.getAttribute("data-liquid-active"),
      );
    if (active?.startsWith("journal")) break;
    await sidebarPage.locator("[data-sidebar-nav-next]").click();
    await sidebarPage.waitForTimeout(500);
  }
  await sidebarPage.waitForTimeout(400);
  assert.ok(
    (await sidebarPage
      .locator('[data-sidebar-live-shell] [data-liquid-nav^="journal-"]')
      .count()) >= 5,
    "the expanded Journal row exposes its nested sections",
  );
  await sidebarPage.locator('[data-sidebar-live-shell] [data-liquid-nav="journal"]').click();
  assert.equal(
    await sidebarPage
      .locator('[data-sidebar-live-shell] [data-liquid-nav^="journal-"]')
      .evaluateAll((nodes) => nodes.filter((node) => !node.closest("[inert]")).length),
    0,
    "the collapsed Journal row makes its nested sections inert",
  );

  await sidebarContext.close();

  const reducedSidebarContext = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    reducedMotion: "reduce",
  });
  const reducedSidebarPage = await reducedSidebarContext.newPage();
  await reducedSidebarPage.goto(review, { waitUntil: "load" });
  await reducedSidebarPage.waitForSelector("[data-sidebar-live]");
  await reducedSidebarPage.locator("[data-sidebar-nav-next]").click();
  await reducedSidebarPage.locator("[data-sidebar-nav-next]").click();
  await reducedSidebarPage.evaluate(() => {
    const path = document.querySelector("[data-sidebar-live-shell] [data-liquid-nav-root] path");
    window.__reducedD = [path?.getAttribute("d") ?? ""];
    const observer = new MutationObserver(() => {
      window.__reducedD.push(path?.getAttribute("d") ?? "");
    });
    observer.observe(path, { attributes: true, attributeFilter: ["d"] });
    window.__reducedObserver = observer;
  });
  await reducedSidebarPage.locator("[data-sidebar-nav-next]").click();
  await reducedSidebarPage.waitForTimeout(320);
  const reducedMotion = await reducedSidebarPage.evaluate(() => {
    window.__reducedObserver.disconnect();
    return {
      frames: new Set(window.__reducedD).size,
      active: document
        .querySelector("[data-sidebar-live-shell] [data-liquid-nav-root]")
        ?.getAttribute("data-liquid-active"),
    };
  });
  assert.equal(reducedMotion.active, "calendar");
  assert.ok(reducedMotion.frames <= 2, "reduced motion places the LiquidNav selection instantly");
  await reducedSidebarPage.locator("[data-sidebar-summary-next]").click();
  assert.equal(
    await reducedSidebarPage
      .locator("[data-sidebar-live-shell] [data-summary-plan] [style*='transition: transform']")
      .count(),
    0,
    "reduced motion snaps a refreshed headline without rolling",
  );
  await reducedSidebarPage
    .locator("[data-sidebar-live-shell] button[aria-label^='Open account menu']")
    .click();
  const reducedMenuSurface = reducedSidebarPage
    .locator("[data-dropdown-summary]")
    .locator("xpath=..");
  const reducedMenuDurations = await reducedMenuSurface.evaluate((node) =>
    getComputedStyle(node)
      .transitionDuration.split(",")
      .map((value) => value.trim()),
  );
  assert.ok(
    reducedMenuDurations.every((value) => parseFloat(value) <= 0.01),
    "reduced motion places the account menu without travel",
  );
  await reducedSidebarContext.close();

  const mobileSidebarContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mobileSidebarPage = await mobileSidebarContext.newPage();
  const mobileErrors = [];
  mobileSidebarPage.on("pageerror", (error) => mobileErrors.push(error.message));
  await mobileSidebarPage.goto(review, { waitUntil: "load" });
  await mobileSidebarPage.locator("[data-sidebar-open-sheet]").click();
  const sheet = mobileSidebarPage.getByRole("dialog", { name: "Navigation" });
  await sheet.waitFor();
  await mobileSidebarPage.waitForTimeout(650);
  const sheetAudit = await sheet.evaluate((dialog) => {
    const panel = dialog.querySelector("[data-modal-panel]");
    const body = panel.querySelector("[data-sidebar-body]");
    const nav = body.querySelector('[data-sidebar-primary-destination="dashboard"]');
    const navTarget = getComputedStyle(nav, "::before");
    const box = panel.getBoundingClientRect();
    const viewport = { width: innerWidth, height: innerHeight };
    return {
      box: { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width },
      viewport,
      rows: body.querySelectorAll("[data-liquid-nav]").length,
      navHeight: nav.getBoundingClientRect().height,
      navTargetHeight: parseFloat(navTarget.height),
      bodyRadius: parseFloat(getComputedStyle(body).borderTopLeftRadius),
      documentWidth: document.documentElement.scrollWidth,
      closeButton: Boolean(dialog.querySelector('button[aria-label="Close"]')),
    };
  });
  assert.ok(Math.abs(sheetAudit.box.left) <= 0.5, "flush mobile sheet aligns with the left edge");
  assert.ok(Math.abs(sheetAudit.box.top) <= 0.5, "flush mobile sheet aligns with the top edge");
  assert.ok(Math.abs(sheetAudit.box.width - 256) <= 0.5, "mobile sheet mirrors the 16rem panel");
  assert.equal(sheetAudit.navHeight, 32, "mobile sidebar rows use the 32px visual height");
  assert.equal(sheetAudit.navTargetHeight, 44, "mobile sidebar rows keep a 44px touch target");
  assert.equal(Math.round(sheetAudit.bodyRadius), 0);
  assert.ok(sheetAudit.rows > 8);
  assert.equal(sheetAudit.closeButton, true);
  assert.ok(
    sheetAudit.documentWidth <= sheetAudit.viewport.width,
    "the mobile sheet has no horizontal overflow",
  );
  const sheetProfile = sheet.locator('button[aria-label^="Open account menu"]');
  assert.ok(
    (await sheetProfile.boundingBox()).height >= 44,
    "the mobile summary trigger meets the touch floor",
  );
  await sheetProfile.click();
  const mobileAccountMenu = mobileSidebarPage.getByRole("menu", { name: "Account" });
  const mobileOverview = sheet.locator("[data-dropdown-summary]");
  await mobileOverview.waitFor();
  const mobileSurface = await mobileOverview.locator("xpath=..").evaluate((node) => {
    const box = node.getBoundingClientRect();
    return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
  });
  assert.ok(
    mobileSurface.left >= 0 &&
      mobileSurface.right <= 390 &&
      mobileSurface.top >= 0 &&
      mobileSurface.bottom <= 844,
    `the mobile overview stays inside the viewport: ${JSON.stringify(mobileSurface)}`,
  );
  assert.match(
    (await mobileOverview.innerText()).replace(/\s+/g, " "),
    /Yasir Noori.*38 of 50 done.*1 overdue/i,
  );
  await mobileAccountMenu.getByRole("menuitem", { name: /Open storage details/ }).click();
  const mobileStorageDialog = mobileSidebarPage.getByRole("dialog", { name: "Storage usage" });
  await mobileStorageDialog.waitFor();
  assert.match(
    (await mobileStorageDialog.innerText()).replace(/\s+/g, " "),
    /2\.2 GB of 4\.7 GB used.*12 of 100 files/i,
  );
  await mobileSidebarPage.keyboard.press("Escape");
  await mobileStorageDialog.waitFor({ state: "detached" });
  assert.equal(
    await sheet.isVisible(),
    true,
    "closing Storage details keeps the navigation sheet open",
  );
  await sheetProfile.click();
  await mobileAccountMenu.waitFor();
  await mobileSidebarPage.keyboard.press("Escape");
  await mobileAccountMenu.waitFor({ state: "detached" });
  assert.equal(
    await sheetProfile.evaluate((node) => node === document.activeElement),
    true,
    "Escape dismisses the account menu and restores the mobile profile trigger",
  );
  await sheet.getByRole("button", { name: "Close" }).click();
  await sheet.waitFor({ state: "detached" });
  await mobileSidebarPage.setViewportSize({ width: 320, height: 720 });
  await mobileSidebarPage.locator("[data-sidebar-open-sheet]").click();
  const narrowSheet = mobileSidebarPage.getByRole("dialog", { name: "Navigation" });
  await narrowSheet.waitFor();
  const narrowTrigger = narrowSheet.locator('button[aria-label^="Open account menu"]');
  assert.ok((await narrowTrigger.boundingBox()).height >= 44);
  await narrowTrigger.click();
  const narrowSurface = await narrowSheet
    .locator("[data-dropdown-summary]")
    .locator("xpath=..")
    .evaluate((node) => {
      const box = node.getBoundingClientRect();
      return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
    });
  assert.ok(
    narrowSurface.left >= 0 &&
      narrowSurface.right <= 320 &&
      narrowSurface.top >= 0 &&
      narrowSurface.bottom <= 720,
    `the 320px footer menu stays inside the viewport: ${JSON.stringify(narrowSurface)}`,
  );
  await mobileSidebarPage.keyboard.press("Escape");
  await mobileSidebarPage.waitForTimeout(220);
  if ((await narrowSheet.count()) > 0) {
    await mobileSidebarPage.keyboard.press("Escape");
  }
  await narrowSheet.waitFor({ state: "detached" });
  await mobileSidebarContext.close();

  assert.deepEqual(sidebarErrors, [], `sidebar page errors: ${sidebarErrors.join("; ")}`);
  assert.deepEqual(mobileErrors, [], `mobile sidebar errors: ${mobileErrors.join("; ")}`);

  assert.deepEqual(errors, [], `page errors: ${errors.join("; ")}`);
  console.log(
    JSON.stringify(
      {
        ok: true,
        samples,
        sidebar: {
          states: sidebarSamples.length,
          palettes: 12,
          liquidFrames: liquidMotion.frames,
          reducedFrames: reducedMotion.frames,
          mobile: sheetAudit.box,
        },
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

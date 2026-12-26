import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const review = pathToFileURL(resolve("output/design-review/index.html")).href;
const output = "output/design-review/ask-composer";
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

const report = {
  generatedAt: new Date().toISOString(),
  review,
  checks: [],
  captures: [],
  contexts: [],
  limitations: [
    "Synthetic gallery only: no AI provider, account, database, storage bucket or network request is exercised.",
    "Retry stops at Uploading; no upload success or cloud row is simulated.",
    "Todo date selection uses the real DateRangePicker and PLANNING_DATE_PRESETS with synthetic state.",
  ],
};

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});

async function step(name, fn) {
  try {
    const detail = await fn();
    report.checks.push({ name, status: "passed", detail: detail ?? null });
    return detail;
  } catch (error) {
    report.checks.push({
      name,
      status: "failed",
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

async function openContext(name, options) {
  const width = options.width;
  const context = await browser.newContext({
    viewport: { width, height: options.height ?? (width <= 390 ? 844 : 1000) },
    isMobile: options.mobile ?? false,
    hasTouch: options.mobile ?? false,
    reducedMotion: options.reducedMotion ?? "no-preference",
    deviceScaleFactor: options.scale ?? 1,
  });
  const page = await context.newPage();
  const record = {
    name,
    width,
    height: options.height ?? (width <= 390 ? 844 : 1000),
    errors: [],
    requests: [],
  };
  page.on("pageerror", (error) => record.errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") record.errors.push(`console: ${message.text()}`);
  });
  page.on("request", (request) => {
    const url = request.url();
    if (!/^(file:|data:|blob:)/.test(url)) record.requests.push(url);
  });
  await page.goto(review, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector("[data-ask-gallery]");
  report.contexts.push(record);
  return { context, page, record };
}

async function verifyContext(record) {
  assert.deepEqual(record.errors, [], `${record.name} emitted browser errors`);
  assert.deepEqual(
    record.requests,
    [],
    `${record.name} made network requests: ${record.requests.join(", ")}`,
  );
}

function state(page, id) {
  return page.locator(`[data-ask-state="${id}"]`);
}

function composerOf(page, id) {
  return state(page, id).locator(`[data-ask-composer="${id}"]`);
}

async function setPaletteDark(page, palette, dark) {
  const group = page.getByRole("group", { name: "Ask palette" });
  const label = palette[0].toUpperCase() + palette.slice(1);
  await group.getByRole("button", { name: label, exact: true }).click();
  const surface = page.locator("[data-ask-gallery-surface]");
  const isDark = await surface.evaluate((element) => element.classList.contains("dark"));
  if (isDark !== dark) {
    await group.getByRole("button", { name: isDark ? "Dark" : "Light", exact: true }).click();
  }
  await page.waitForTimeout(80);
}

async function captureCard(page, id, file) {
  const card = state(page, id);
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(120);
  await card.screenshot({ path: resolve(output, file) });
  report.captures.push(file);
}

async function captureViewport(page, file) {
  await page.waitForTimeout(120);
  await page.screenshot({ path: resolve(output, file) });
  report.captures.push(file);
}

function collectGeometry() {
  const coarse = matchMedia("(pointer: coarse)").matches;
  const minimum = coarse ? 44 : 36;
  const round = (value) => Math.round(value * 10) / 10;
  return [...document.querySelectorAll("[data-ask-state]")].map((card) => {
    const id = card.getAttribute("data-ask-state");
    const composer = card.querySelector("[data-agent-composer]");
    if (!composer) return { id, error: "missing composer" };
    const cardBox = card.getBoundingClientRect();
    const box = composer.getBoundingClientRect();
    const controls = [...composer.querySelectorAll("[data-ask-control]")].map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        name: element.getAttribute("data-ask-control"),
        width: round(rect.width),
        height: round(rect.height),
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
      };
    });
    const overlaps = [];
    for (let i = 0; i < controls.length; i += 1) {
      for (let j = i + 1; j < controls.length; j += 1) {
        const a = controls[i];
        const b = controls[j];
        const area =
          Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
          Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        if (area > 1) overlaps.push(`${a.name}/${b.name}:${area.toFixed(0)}`);
      }
    }
    const outside = controls
      .filter(
        (control) =>
          control.left < box.left - 1 ||
          control.right > box.right + 1 ||
          control.top < box.top - 1 ||
          control.bottom > box.bottom + 1,
      )
      .map((control) => control.name);
    const tooSmall = controls
      .filter((control) => control.width < minimum - 0.5 || control.height < minimum - 0.5)
      .map((control) => `${control.name}:${control.width}x${control.height}`);
    const xScrollers = [...composer.querySelectorAll("*")].filter(
      (element) =>
        !element.closest('[role="dialog"]') &&
        ["auto", "scroll"].includes(getComputedStyle(element).overflowX) &&
        element.scrollWidth > element.clientWidth + 1,
    );
    const attachmentRow = composer.querySelector("[data-agent-composer-attachments]");
    const nestedHorizontal = xScrollers.filter((element) => element !== attachmentRow).length;
    const yScrollers = [...composer.querySelectorAll("*")].filter(
      (element) =>
        element.tagName !== "TEXTAREA" &&
        !element.closest('[role="dialog"]') &&
        ["auto", "scroll"].includes(getComputedStyle(element).overflowY) &&
        element.scrollHeight > element.clientHeight + 1,
    );
    const menu = card.querySelector("[data-mention-menu]");
    let menuInside = true;
    if (menu) {
      const menuBox = menu.getBoundingClientRect();
      menuInside =
        menuBox.left >= cardBox.left - 1 &&
        menuBox.right <= cardBox.right + 1 &&
        menuBox.top >= cardBox.top - 1 &&
        menuBox.bottom <= cardBox.bottom + 1;
    }
    const attachmentRowOk =
      !attachmentRow ||
      (attachmentRow.getAttribute("role") === "group" &&
        attachmentRow.getAttribute("tabindex") === "0" &&
        /Attachments/.test(attachmentRow.getAttribute("aria-label") || "") &&
        getComputedStyle(attachmentRow).flexWrap === "nowrap" &&
        ["auto", "scroll"].includes(getComputedStyle(attachmentRow).overflowX));
    return {
      id,
      cardWidth: round(cardBox.width),
      composerWidth: round(box.width),
      controls: controls.map((control) => `${control.name}:${control.width}x${control.height}`),
      overlaps,
      outside,
      tooSmall,
      xScrollerCount: xScrollers.length,
      nestedHorizontal,
      yScrollerCount: yScrollers.length,
      menuInside,
      attachmentRowOk,
      textareaCount: composer.querySelectorAll("textarea").length,
      modeCount: composer.querySelectorAll('[data-ask-control="mode"]').length,
      commandCount: composer.querySelectorAll('[data-ask-control="command"]').length,
      sendCount: composer.querySelectorAll('[data-ask-control="send"]').length,
    };
  });
}

function collectSmallText() {
  const root = document.querySelector("[data-ask-gallery]");
  const offenders = [];
  for (const element of root.querySelectorAll("*")) {
    if (element.closest('svg, [aria-hidden="true"], script, style, [inert]')) continue;
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
      continue;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const hasText = [...element.childNodes].some(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
    );
    if (!hasText) continue;
    const size = parseFloat(style.fontSize);
    if (size < 12 - 0.01) {
      offenders.push({ text: element.textContent?.trim().slice(0, 60), size });
    }
  }
  return offenders;
}

function collectPalettes() {
  return [...document.querySelectorAll("[data-ask-palette-sample]")].map((sample) => {
    const composer = sample.querySelector("[data-agent-composer]");
    const style = getComputedStyle(sample);
    const cardStyle = getComputedStyle(composer);
    return {
      id: sample.getAttribute("data-ask-palette-sample"),
      background: style.backgroundColor,
      card: cardStyle.backgroundColor,
      foreground: cardStyle.color,
      font: cardStyle.fontFamily,
      overflow:
        sample.scrollWidth > sample.clientWidth + 1 ||
        composer.getBoundingClientRect().right > innerWidth + 1,
    };
  });
}

function collectBeam(selector) {
  const card = document.querySelector(selector);
  const effect = card.querySelector("[data-composer-beam-effect]");
  const staticRing = card.querySelector("[data-composer-beam-static]");
  const animations = effect?.getAnimations?.({ subtree: true }) ?? [];
  return {
    effect: Boolean(effect),
    active: effect?.hasAttribute("data-active") ?? false,
    staticRing: Boolean(staticRing),
    staticShadow: staticRing ? getComputedStyle(staticRing).boxShadow : null,
    animations: animations.map((animation) => ({
      name: animation.animationName,
      duration: animation.effect?.getTiming().duration,
    })),
  };
}

async function collectFrameSample(page, selector) {
  return page.locator(selector).evaluate(async () => {
    const samples = [];
    let last = performance.now();
    await new Promise((done) => {
      let count = 0;
      const tick = (now) => {
        samples.push(now - last);
        last = now;
        count += 1;
        if (count >= 24) done();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const values = samples.slice(1).sort((a, b) => a - b);
    return {
      frames: values.length,
      averageMs: values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length),
      p95Ms: values[Math.floor(values.length * 0.95)] ?? 0,
    };
  });
}

async function removeAllAttachments(page, comp) {
  for (let index = 0; index < 12; index += 1) {
    const remove = comp.locator('button[aria-label^="Remove "]').first();
    if ((await remove.count()) === 0) return;
    await remove.click();
    await page.waitForTimeout(40);
  }
  throw new Error("attachments did not clear");
}

async function readOptions(page, scope) {
  return scope.locator("[data-menu-option]").evaluateAll((elements) =>
    elements.map((element) => ({
      id: element.getAttribute("data-menu-option"),
      best: element.getAttribute("data-menu-best-match") === "true",
      selected: element.getAttribute("aria-selected") === "true",
      disabled: element.hasAttribute("disabled"),
      reason: element.querySelector("[data-menu-match-reason]")?.textContent?.trim() ?? "",
      scope: element.querySelector("[data-menu-scope]")?.textContent?.trim() ?? "",
    })),
  );
}

try {
  const desktop = await openContext("desktop", { width: 1440, height: 1000 });
  const { page } = desktop;

  await step("Instrument Sans, sanitized surfaces, and palette matrix", async () => {
    const fontFamily = await page
      .locator("[data-ask-gallery-surface]")
      .evaluate((element) => getComputedStyle(element).fontFamily);
    assert.match(fontFamily, /Instrument Sans/);
    const fontReady = await page.evaluate(() =>
      document.fonts.check('16px "Instrument Sans Variable"'),
    );
    assert.ok(fontReady, "Instrument Sans is loaded for the review");
    const states = await page.locator("[data-ask-state]").count();
    assert.equal(states, 20, "all default and interaction states are present");
    const palettes = await page.evaluate(collectPalettes);
    assert.equal(palettes.length, 12, "all six palettes appear in light and dark");
    assert.equal(new Set(palettes.map((palette) => palette.id)).size, 12);
    assert.ok(new Set(palettes.map((palette) => palette.background)).size >= 6);
    assert.ok(new Set(palettes.map((palette) => palette.card)).size >= 6);
    assert.ok(new Set(palettes.map((palette) => palette.foreground)).size >= 6);
    assert.ok(palettes.every((palette) => !palette.overflow));
    assert.ok(palettes.every((palette) => /Instrument Sans/.test(palette.font)));
    return { fontFamily, states, palettes: palettes.length };
  });

  await step("desktop geometry, targets, single row, no nested scrollers", async () => {
    const geometry = await page.evaluate(collectGeometry);
    assert.equal(geometry.length, 20);
    for (const item of geometry) {
      assert.ok(!item.error, `${item.id}: ${item.error}`);
      assert.deepEqual(item.overlaps, [], `${item.id} controls overlap`);
      assert.deepEqual(item.outside, [], `${item.id} controls leave the composer`);
      assert.deepEqual(item.tooSmall, [], `${item.id} targets are below 36px`);
      assert.equal(item.nestedHorizontal, 0, `${item.id} has a nested horizontal scroller`);
      assert.ok(item.xScrollerCount <= 1, `${item.id} has more than one horizontal scroller`);
      assert.equal(item.yScrollerCount, 0, `${item.id} has a nested vertical scroller`);
      assert.equal(item.menuInside, true, `${item.id} menu is clipped by its card`);
      assert.equal(
        item.attachmentRowOk,
        true,
        `${item.id} attachment row must be a single focusable non-wrapping row`,
      );
      assert.equal(item.textareaCount, 1, `${item.id} must keep one writing field`);
      assert.equal(item.modeCount, 1, `${item.id} must have one mode home`);
      assert.equal(item.commandCount, 1, `${item.id} must have one command discovery control`);
      assert.equal(item.sendCount, 1, `${item.id} must have one Send/Stop action`);
    }
    const documentWidth = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      viewport: innerWidth,
    }));
    assert.ok(documentWidth.scroll <= documentWidth.viewport, "desktop has horizontal overflow");
    return { states: geometry.length, documentWidth, minimum: geometry[0] ? 36 : 36 };
  });

  await step("readable text floor", async () => {
    const offenders = await page.evaluate(collectSmallText);
    assert.deepEqual(offenders, [], "gallery contains visible text below 12px");
    return { offenders: 0 };
  });

  await step("single mode home, usage-only strip and capsule variants", async () => {
    const checkComposer = async (id, expected) => {
      const comp = composerOf(page, id);
      const strip = comp.locator("[data-agent-composer-strip]");
      const capsule = comp.locator("[data-agent-composer-capsule]");
      const stripText = await strip.innerText();
      assert.doesNotMatch(stripText, /\b(Chat|Plan Todo|Add Mock)\b/i);
      assert.equal(await strip.locator('[data-ask-control="usage"]').count(), 1);
      assert.equal(await comp.locator('[data-ask-control="mode"]').count(), 1);
      assert.equal(await comp.locator('[data-ask-control="command"]').count(), 1);
      assert.equal(await comp.locator('[data-ask-control="send"]').count(), 1);
      assert.equal(await comp.locator("textarea").count(), 1);
      const capsuleButtons = await capsule
        .getByRole("button")
        .evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label") || ""));
      if (expected.scope) {
        assert.equal(capsuleButtons.length, 2);
        assert.match(capsuleButtons[0], /Change task schedule|Schedule task/);
        assert.equal(capsuleButtons[1], "Send");
      } else {
        assert.deepEqual(capsuleButtons, ["Send"]);
      }
      assert.equal(
        await comp.locator('[data-ask-control="paperclip"]').count(),
        expected.paperclip ? 1 : 0,
      );
      assert.equal(
        await comp.locator('[data-ask-control="clear"]').count(),
        expected.clear ? 1 : 0,
      );
      assert.equal(await comp.getAttribute("data-ask-mode"), expected.mode);
      const dockOrder = await comp
        .locator("[data-agent-composer-dock] [data-ask-control]")
        .evaluateAll((controls) =>
          controls.map((control) => control.getAttribute("data-ask-control")),
        );
      assert.deepEqual(dockOrder, expected.dockOrder);
      assert.equal(
        await comp.locator("[data-ask-guarded-clear]").getAttribute("data-ask-guarded-clear"),
        "requestModeChange",
      );
      return { id, capsuleButtons, dockOrder };
    };

    const chat = await checkComposer("chat-default", {
      mode: "chat",
      scope: false,
      paperclip: true,
      clear: false,
      dockOrder: ["paperclip", "command", "mode", "send"],
    });
    assert.equal(
      await composerOf(page, "chat-default").locator('[data-ask-control="send"]').isDisabled(),
      true,
    );
    const todo = await checkComposer("todo-range", {
      mode: "todos",
      scope: true,
      paperclip: false,
      clear: true,
      dockOrder: ["command", "mode", "clear", "scope", "send"],
    });
    assert.equal(
      await composerOf(page, "todo-range")
        .locator('[data-ask-control="scope"]')
        .getAttribute("data-ask-scope-label"),
      "2026-12-25..2026-12-31",
    );
    assert.equal(
      await composerOf(page, "todo-range").locator('[data-ask-control="send"]').isDisabled(),
      false,
    );
    const mock = await checkComposer("mock-no-scope", {
      mode: "mock",
      scope: false,
      paperclip: true,
      clear: true,
      dockOrder: ["paperclip", "command", "mode", "clear", "send"],
    });
    assert.equal(
      await composerOf(page, "mock-no-scope").locator('[data-ask-control="scope"]').count(),
      0,
    );
    const ready = await checkComposer("ready-attachment", {
      mode: "chat",
      scope: false,
      paperclip: true,
      clear: false,
      dockOrder: ["paperclip", "command", "mode", "send"],
    });
    assert.equal(
      await composerOf(page, "ready-attachment").getAttribute("data-ask-send-ready"),
      "true",
    );
    await captureCard(page, "ready-attachment", "desktop-ready-attachment-light.png");
    return { chat, todo, mock, ready };
  });

  await step("attachment row, mixed failure and retry/remove policy", async () => {
    const overflow = composerOf(page, "attachment-overflow");
    const row = overflow.locator("[data-agent-composer-attachments]");
    assert.equal(await row.count(), 1);
    assert.equal(await row.getAttribute("role"), "group");
    assert.equal(await row.getAttribute("tabindex"), "0");
    assert.match((await row.getAttribute("aria-label")) || "", /Attachments/);
    assert.equal(await row.evaluate((element) => getComputedStyle(element).flexWrap), "nowrap");
    assert.ok(
      await row.evaluate((element) => element.scrollWidth > element.clientWidth + 1),
      "overflow fixture must scroll horizontally",
    );
    assert.equal(await overflow.locator("[data-ask-attachment-chip]").count(), 4);
    assert.equal(
      await overflow
        .locator('[data-ask-attachment-chip][data-ask-attachment-status="ready"]')
        .count(),
      4,
    );

    const mixed = composerOf(page, "mixed-failed");
    assert.match(await mixed.locator("[data-ask-failed-notice]").innerText(), /1 failed file/);
    assert.equal(await mixed.getAttribute("data-ask-failed"), "1");
    assert.equal(await mixed.getAttribute("data-ask-send-ready"), "true");
    assert.equal(
      await mixed.locator('[data-ask-attachment-chip][data-ask-attachment-status="error"]').count(),
      1,
    );

    const pending = composerOf(page, "pending-upload");
    assert.equal(await pending.locator('[data-ask-control="send"]').isDisabled(), true);
    assert.match(
      await pending.locator("[data-ask-disabled-reason]").innerText(),
      /Wait for each file/,
    );
    assert.doesNotMatch(await pending.locator("[data-ask-attachment-chip]").innerText(), /\d+%/);
    await captureCard(page, "pending-upload", "desktop-pending-upload-light.png");

    const recovery = composerOf(page, "error-recovery");
    await captureCard(page, "error-recovery", "desktop-error-recovery-light.png");
    await recovery.getByRole("button", { name: "Retry" }).click();
    await page.waitForTimeout(120);
    assert.match((await recovery.getAttribute("data-ask-events")) || "", /retry:/);
    assert.equal(await recovery.getAttribute("data-ask-pending"), "true");
    assert.equal(await recovery.locator('[data-ask-control="send"]').isDisabled(), true);
    assert.equal(
      await recovery
        .locator('[data-ask-attachment-chip][data-ask-attachment-status="uploading"]')
        .count(),
      1,
    );
    assert.doesNotMatch(await recovery.locator("[data-ask-attachment-chip]").innerText(), /\d+%/);
    await captureCard(page, "error-recovery", "desktop-retry-pending-light.png");
    await recovery.getByRole("button", { name: /Remove scorecard-upload-failed/ }).click();
    await page.waitForTimeout(120);
    assert.equal(await recovery.locator("[data-ask-attachment-chip]").count(), 0);
    assert.equal(await recovery.getAttribute("data-ask-send-ready"), "true");
    return { overflowChips: 4, failedExcluded: true, retryStopsAtUploading: true };
  });

  await step("streaming Stop never submits and no AI output is simulated", async () => {
    const stream = composerOf(page, "streaming");
    const send = stream.locator('[data-ask-control="send"]');
    assert.equal(await send.getAttribute("data-ask-send-action"), "stop");
    await captureCard(page, "streaming", "desktop-streaming-stop-light.png");
    await send.click();
    await page.waitForTimeout(100);
    assert.equal(await send.getAttribute("data-ask-send-action"), "send");
    const events = (await stream.getAttribute("data-ask-events")) || "";
    assert.match(events, /(^|\|)stop(\||$)/);
    assert.doesNotMatch(events, /send:/);
    return { events };
  });

  await step("disabled, quota and vision-off states stay explicit and blocked", async () => {
    for (const [id, text] of [
      ["disabled", /Add a provider and key/],
      ["quota", /daily allowance is used up/],
      ["vision-disabled", /Image input is off/],
    ]) {
      const comp = composerOf(page, id);
      assert.equal(await comp.locator("textarea").isDisabled(), true);
      assert.equal(await comp.locator('[data-ask-control="mode"]').isDisabled(), true);
      assert.equal(await comp.locator('[data-ask-control="command"]').isDisabled(), true);
      assert.equal(await comp.locator('[data-ask-control="send"]').isDisabled(), true);
      assert.match(await comp.locator("[data-ask-disabled-reason]").innerText(), text);
    }
    return { states: 3 };
  });

  await step("expanded text remeasures without an inner scroller", async () => {
    const exp = composerOf(page, "expanded");
    const button = exp.locator('[data-ask-control="expand"]');
    const textarea = exp.locator("textarea");
    assert.equal(await button.getAttribute("aria-expanded"), "true");
    const expandedHeight = await textarea.evaluate((element) =>
      parseFloat(getComputedStyle(element).minHeight),
    );
    await button.click();
    await page.waitForTimeout(100);
    assert.equal(await button.getAttribute("aria-expanded"), "false");
    const collapsedHeight = await textarea.evaluate((element) =>
      parseFloat(getComputedStyle(element).minHeight),
    );
    assert.ok(
      expandedHeight > collapsedHeight,
      "expanded field must be taller than collapsed field",
    );
    await button.click();
    return { expandedHeight, collapsedHeight };
  });

  await step("usage popover, Todo range popover and Escape focus restoration", async () => {
    const chat = state(page, "chat-default");
    await chat.scrollIntoViewIfNeeded();
    const usage = composerOf(page, "chat-default").locator('[data-ask-control="usage"]');
    await usage.click();
    await page.waitForTimeout(250);
    const usagePanel = page.locator('[role="dialog"][aria-label="Context window and plan limits"]');
    assert.equal(await usagePanel.count(), 1);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(220);
    assert.equal(await usagePanel.count(), 0);
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute("data-ask-control")),
      "usage",
    );

    const todo = state(page, "todo-range");
    await todo.scrollIntoViewIfNeeded();
    const scope = composerOf(page, "todo-range").locator('[data-ask-control="scope"]');
    const before = await scope.getAttribute("data-ask-scope-label");
    await scope.click();
    await page.waitForTimeout(450);
    const panel = page.locator('[role="dialog"][aria-label="Schedule task"]');
    assert.equal(await panel.count(), 1);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(450);
    assert.equal(await panel.count(), 0);
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute("data-ask-control")),
      "scope",
    );

    await scope.click();
    await page.waitForTimeout(450);
    const dayPanel = page.locator('[role="dialog"][aria-label="Schedule task"]');
    await dayPanel.getByRole("button", { name: "Next 14 days" }).click();
    await dayPanel.getByRole("button", { name: "Apply" }).click();
    await page.waitForTimeout(500);
    const after = await scope.getAttribute("data-ask-scope-label");
    assert.notEqual(after, before);
    assert.match(after || "", /^\d{4}-\d{2}-\d{2}\.\.\d{4}-\d{2}-\d{2}$/);
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute("data-ask-control")),
      "scope",
    );
    return { usageFocus: true, scopeBefore: before, scopeAfter: after };
  });

  await step("interactive command discovery, ranking, scope sync and send policy", async () => {
    const comp = composerOf(page, "interactive");
    await state(page, "interactive").scrollIntoViewIfNeeded();
    const textarea = comp.locator("textarea");
    const command = comp.locator('[data-ask-control="command"]');
    const events = async () => (await comp.getAttribute("data-ask-events")) || "";

    assert.equal(await comp.getAttribute("data-ask-mode"), "chat");
    assert.equal(await comp.getAttribute("data-ask-send-ready"), "false");

    await command.click();
    await page.waitForTimeout(120);
    const pointerOptions = await readOptions(page, state(page, "interactive"));
    assert.deepEqual(
      pointerOptions.map((option) => option.id),
      ["chat", "plan-todo", "add-mock"],
    );
    assert.ok(pointerOptions.every((option) => !option.best));
    await state(page, "interactive").locator('[data-menu-option="add-mock"]').click();
    await page.waitForTimeout(120);
    assert.equal(await comp.getAttribute("data-ask-mode"), "mock");
    assert.doesNotMatch(await events(), /send:/);
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
      "Message",
    );
    await comp.locator('[data-ask-control="clear"]').click();
    await page.waitForTimeout(100);
    assert.equal(await comp.getAttribute("data-ask-mode"), "chat");

    await textarea.fill("/");
    await page.waitForTimeout(120);
    const slashMenu = state(page, "interactive").locator("[data-mention-menu]");
    assert.equal(await slashMenu.count(), 1);
    assert.deepEqual(
      (await readOptions(page, state(page, "interactive"))).map((option) => option.id),
      ["chat", "plan-todo", "add-mock"],
    );
    assert.equal(await command.getAttribute("aria-expanded"), "true");
    const controls = await textarea.evaluate((element) => ({
      controls: element.getAttribute("aria-controls"),
      active: element.getAttribute("aria-activedescendant"),
    }));
    assert.ok(controls.controls);
    assert.ok(controls.active?.endsWith("-chat"));
    await textarea.press("ArrowDown");
    assert.ok((await textarea.getAttribute("aria-activedescendant"))?.endsWith("-plan-todo"));
    await textarea.press("Escape");
    assert.equal(await slashMenu.count(), 0);
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
      "Message",
    );

    await textarea.fill("/plan");
    await page.waitForTimeout(100);
    assert.deepEqual(
      (await readOptions(page, state(page, "interactive"))).map((option) => option.id),
      ["plan-todo"],
    );
    await textarea.press("Enter");
    await page.waitForTimeout(120);
    assert.equal(await textarea.inputValue(), "");
    assert.equal(await comp.getAttribute("data-ask-mode"), "todos");
    assert.equal(await comp.locator('[data-ask-control="scope"]').count(), 1);
    assert.equal(await comp.locator('[data-ask-fixture="ready"]').isDisabled(), true);
    assert.notEqual((await comp.locator("[data-ask-notice]").innerText()).trim(), "");
    await comp.locator('[data-ask-control="clear"]').click();
    await page.waitForTimeout(100);
    assert.equal(await comp.locator('[data-ask-fixture="ready"]').isDisabled(), false);

    await comp.locator('[data-ask-fixture="ready"]').click();
    await page.waitForTimeout(120);
    assert.equal(await comp.locator("[data-ask-attachment-chip]").count(), 1);
    assert.equal(await comp.getAttribute("data-ask-mode"), "chat");
    assert.equal(await state(page, "interactive").locator("[data-mention-menu]").count(), 0);
    assert.equal(await comp.getAttribute("data-ask-send-ready"), "true");

    await command.click();
    await page.waitForTimeout(120);
    const ranked = await readOptions(page, state(page, "interactive"));
    assert.deepEqual(
      ranked.map((option) => option.id),
      ["add-mock", "chat", "plan-todo"],
    );
    assert.equal(ranked[0].best, true);
    assert.match(ranked[0].reason, /Uses 1 ready image/);
    assert.equal(ranked[0].scope, "Scope: No extra setup");
    assert.match(ranked[1].reason, /Uses 1 ready image/);
    assert.equal(ranked[1].scope, "Scope: No extra settings");
    assert.match(ranked[2].reason, /Plan Todo doesn’t accept files/);
    assert.equal(ranked[2].scope, "Scope: Date range");
    await textarea.press("Escape");

    await textarea.fill("Compare this scorecard");
    await command.click();
    await page.waitForTimeout(100);
    await state(page, "interactive").locator('[data-menu-option="plan-todo"]').click();
    await page.waitForTimeout(100);
    assert.equal(await comp.getAttribute("data-ask-mode"), "todos");
    assert.equal(await comp.locator("[data-ask-attachment-chip]").count(), 0);
    assert.equal(await comp.locator('[data-ask-control="scope"]').count(), 1);
    assert.equal(await comp.getAttribute("data-ask-send-ready"), "true");
    assert.match(await comp.locator("[data-ask-notice]").innerText(), /Todo accepts no files/);
    assert.match(await events(), /attachments-cleared:todo/);
    await comp.locator('[data-ask-control="clear"]').click();
    await page.waitForTimeout(80);
    await textarea.fill("");

    await comp.locator('[data-ask-fixture="failed"]').click();
    await comp.locator('[data-ask-fixture="uploading"]').click();
    await page.waitForTimeout(100);
    await command.click();
    await page.waitForTimeout(100);
    const unboosted = await readOptions(page, state(page, "interactive"));
    assert.deepEqual(
      unboosted.map((option) => option.id),
      ["chat", "plan-todo", "add-mock"],
    );
    assert.ok(unboosted.every((option) => !option.best));
    await textarea.press("Escape");
    assert.equal(await comp.locator('[data-ask-control="send"]').isDisabled(), true);
    assert.match(
      await comp.locator("[data-ask-disabled-reason]").innerText(),
      /Wait for each file/,
    );
    await removeAllAttachments(page, comp);

    await textarea.fill("Review this attempt");
    await comp.locator('[data-ask-fixture="ready"]').click();
    await comp.locator('[data-ask-fixture="failed"]').click();
    await page.waitForTimeout(100);
    assert.equal(await comp.getAttribute("data-ask-send-ready"), "true");
    assert.match(await comp.locator("[data-ask-failed-notice]").innerText(), /1 failed file/);
    await comp.locator('[data-ask-control="send"]').click();
    await page.waitForTimeout(120);
    const sendEvent = (await events()).split("|").find((event) => event.startsWith("send:"));
    assert.ok(sendEvent, "Send records one synthetic request");
    const payload = JSON.parse(sendEvent.slice("send:".length));
    assert.deepEqual(
      {
        mode: payload.mode,
        readyImages: payload.readyImages,
        failed: payload.failed,
        pending: payload.pending,
      },
      { mode: "chat", readyImages: 1, failed: 1, pending: 0 },
    );
    assert.equal(await textarea.inputValue(), "");
    assert.equal(await comp.locator("[data-ask-attachment-chip]").count(), 0);
    assert.equal(await comp.getAttribute("data-ask-send-ready"), "false");

    await textarea.fill("Wait for upload");
    await comp.locator('[data-ask-fixture="uploading"]').click();
    await page.waitForTimeout(80);
    assert.equal(await comp.locator('[data-ask-control="send"]').isDisabled(), true);
    await removeAllAttachments(page, comp);

    await textarea.fill("Composing");
    await textarea.evaluate((element) => {
      element.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true,
          cancelable: true,
          isComposing: true,
        }),
      );
    });
    await page.waitForTimeout(50);
    assert.equal(
      (await events()).split("|").filter((event) => event.startsWith("send:")).length,
      1,
    );
    await textarea.press("Enter");
    await page.waitForTimeout(120);
    assert.equal(
      (await events()).split("|").filter((event) => event.startsWith("send:")).length,
      2,
    );

    await textarea.fill("@");
    await page.waitForTimeout(120);
    assert.deepEqual(
      (await readOptions(page, state(page, "interactive"))).map((option) => option.id),
      ["cloud-files"],
    );
    await textarea.press("Enter");
    await page.waitForTimeout(100);
    assert.match(await events(), /cloud-picker-requested/);
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
      "Message",
    );

    const sendsBeforeCaretCommand = (await events())
      .split("|")
      .filter((event) => event.startsWith("send:")).length;
    await textarea.fill("Compare this /plan next");
    for (let index = 0; index < 5; index += 1) await textarea.press("ArrowLeft");
    await page.waitForTimeout(120);
    assert.deepEqual(
      (await readOptions(page, state(page, "interactive"))).map((option) => option.id),
      ["plan-todo"],
    );
    await textarea.press("Enter");
    await page.waitForTimeout(120);
    assert.equal(await comp.getAttribute("data-ask-mode"), "todos");
    assert.match(await textarea.inputValue(), /^Compare this\s+next$/);
    assert.doesNotMatch(await textarea.inputValue(), /\/plan/);
    assert.equal(
      (await events()).split("|").filter((event) => event.startsWith("send:")).length,
      sendsBeforeCaretCommand,
    );

    return { sendPayload: payload, commandPathShared: true, imeSafe: true, caretToken: true };
  });

  await step("desktop beam motion, dark token and frame sample", async () => {
    const normal = await page.evaluate(collectBeam, '[data-ask-state="beam"]');
    assert.equal(normal.effect, true);
    assert.equal(normal.active, true);
    assert.equal(normal.staticRing, false);
    assert.ok(normal.animations.some((animation) => animation.name.startsWith("beam-spin-")));
    assert.ok(normal.animations.some((animation) => animation.duration === 4000));
    await setPaletteDark(page, "violet", true);
    const darkToken = await page
      .locator("[data-ask-gallery-surface]")
      .evaluate((element) => getComputedStyle(element).getPropertyValue("--ask-beam"));
    assert.match(darkToken, /0\.79|79%/);
    assert.match(darkToken, /163/);
    await setPaletteDark(page, "graphite", false);
    const frames = await collectFrameSample(page, '[data-ask-state="beam"]');
    report.frameSample = frames;
    assert.ok(frames.averageMs < 100, `beam frame average too slow: ${frames.averageMs}`);
    return { animations: normal.animations, darkToken: darkToken.trim(), frames };
  });

  await step("desktop screenshots", async () => {
    await setPaletteDark(page, "graphite", false);
    await captureCard(page, "chat-default", "desktop-chat-default-light.png");
    await captureCard(page, "focused", "desktop-focused-light.png");
    await setPaletteDark(page, "terracotta", false);
    await captureCard(page, "todo-range", "desktop-todo-range-light.png");
    await captureCard(page, "attachment-overflow", "desktop-attachment-overflow-light.png");
    await captureCard(page, "mixed-failed", "desktop-mixed-failed-light.png");
    await setPaletteDark(page, "blue", false);
    await captureCard(page, "mock-no-scope", "desktop-mock-no-scope-light.png");
    await captureCard(page, "disabled", "desktop-disabled-light.png");
    await captureCard(page, "quota", "desktop-quota-light.png");
    await setPaletteDark(page, "violet", true);
    await captureCard(page, "matching-suggestion", "desktop-matching-suggestion-dark.png");
    await captureCard(page, "active-command", "desktop-active-command-dark.png");
    await captureCard(page, "cloud-at", "desktop-cloud-at-dark.png");
    await setPaletteDark(page, "graphite", false);
    await captureCard(page, "vision-disabled", "desktop-vision-disabled-light.png");
    await captureCard(page, "expanded", "desktop-expanded-light.png");
    await setPaletteDark(page, "blue", false);
    await state(page, "todo-range").scrollIntoViewIfNeeded();
    const scope = composerOf(page, "todo-range").locator('[data-ask-control="scope"]');
    await scope.click();
    await page.waitForTimeout(500);
    await captureViewport(page, "desktop-todo-range-open-light.png");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(450);
    await setPaletteDark(page, "graphite", false);
    const matrix = page.locator("[data-ask-palette-matrix]");
    await matrix.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await matrix.screenshot({ path: resolve(output, "desktop-palette-matrix.png") });
    report.captures.push("desktop-palette-matrix.png");
    return { captures: report.captures.length };
  });

  await verifyContext(desktop.record);
  await desktop.context.close();

  const phone = await openContext("phone-390", {
    width: 390,
    height: 844,
    mobile: true,
  });
  {
    const { page } = phone;
    await step("phone 390 geometry, coarse targets and palettes", async () => {
      const geometry = await page.evaluate(collectGeometry);
      assert.equal(geometry.length, 20);
      for (const item of geometry) {
        assert.ok(!item.error, `${item.id}: ${item.error}`);
        assert.deepEqual(item.overlaps, [], `${item.id} controls overlap at 390px`);
        assert.deepEqual(item.outside, [], `${item.id} controls leave the composer at 390px`);
        assert.deepEqual(item.tooSmall, [], `${item.id} controls are below 44px at 390px`);
        assert.equal(
          item.nestedHorizontal,
          0,
          `${item.id} has a nested horizontal scroller at 390px`,
        );
        assert.equal(item.yScrollerCount, 0, `${item.id} has a nested vertical scroller at 390px`);
        assert.equal(item.menuInside, true, `${item.id} menu is clipped at 390px`);
      }
      const documentWidth = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        viewport: innerWidth,
      }));
      assert.ok(
        documentWidth.scroll <= documentWidth.viewport,
        "phone 390 has horizontal overflow",
      );
      assert.equal(await page.evaluate(() => matchMedia("(pointer: coarse)").matches), true);
      const palettes = await page.evaluate(collectPalettes);
      assert.equal(palettes.length, 12);
      assert.ok(palettes.every((palette) => !palette.overflow));
      return { states: geometry.length, documentWidth, coarse: true };
    });

    await step("phone mode and command Sheets restore focus", async () => {
      const card = state(page, "phone-sheet");
      await card.scrollIntoViewIfNeeded();
      const comp = composerOf(page, "phone-sheet");
      const mode = comp.locator('[data-ask-control="mode"]');
      await mode.click();
      await page.waitForTimeout(450);
      let dialog = page.locator("dialog[open]");
      assert.equal(await dialog.count(), 1);
      assert.equal(
        await dialog.locator("[data-ask-phone-sheet]").getAttribute("data-ask-phone-sheet"),
        "mode",
      );
      assert.match(await dialog.innerText(), /Work mode/);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(500);
      assert.equal(await page.locator("dialog[open]").count(), 0);
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute("data-ask-control")),
        "mode",
      );

      await comp.locator('[data-ask-control="command"]').click();
      await page.waitForTimeout(450);
      dialog = page.locator("dialog[open]");
      assert.equal(await dialog.count(), 1);
      assert.equal(
        await dialog.locator("[data-ask-phone-sheet]").getAttribute("data-ask-phone-sheet"),
        "commands",
      );
      assert.deepEqual(await readOptions(page, dialog), await readOptions(page, dialog));
      await dialog.locator('[data-menu-option="add-mock"]').click();
      await page.waitForTimeout(700);
      assert.equal(await page.locator("dialog[open]").count(), 0);
      assert.equal(await comp.getAttribute("data-ask-mode"), "mock");
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
        "Message",
      );
      return { modeSheet: true, commandSheet: true, focusRestored: true };
    });

    await step("phone command Sheet carries ready-evidence ranking", async () => {
      const comp = composerOf(page, "interactive");
      await state(page, "interactive").scrollIntoViewIfNeeded();
      await comp.locator('[data-ask-fixture="ready"]').click();
      await page.waitForTimeout(100);
      await comp.locator('[data-ask-control="command"]').click();
      await page.waitForTimeout(450);
      const dialog = page.locator("dialog[open]");
      assert.equal(await dialog.count(), 1);
      const options = await readOptions(page, dialog);
      assert.deepEqual(
        options.map((option) => option.id),
        ["add-mock", "chat", "plan-todo"],
      );
      assert.equal(options[0].best, true);
      assert.match(options[0].reason, /Uses 1 ready image/);
      assert.equal(options[0].scope, "Scope: No extra setup");
      await dialog.locator('[data-menu-option="add-mock"]').click();
      await page.waitForTimeout(700);
      assert.equal(await comp.getAttribute("data-ask-mode"), "mock");
      return { options };
    });

    await step("phone Todo range popover and focus", async () => {
      const card = state(page, "todo-range");
      await card.scrollIntoViewIfNeeded();
      const scope = composerOf(page, "todo-range").locator('[data-ask-control="scope"]');
      await scope.click();
      await page.waitForTimeout(500);
      const panel = page.locator('[role="dialog"][aria-label="Schedule task"]');
      assert.equal(await panel.count(), 1);
      const panelBox = await panel.boundingBox();
      assert.ok(
        panelBox && panelBox.x >= 0 && panelBox.x + panelBox.width <= 390,
        "phone scope panel fits",
      );
      await page.keyboard.press("Escape");
      await page.waitForTimeout(450);
      assert.equal(await panel.count(), 0);
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute("data-ask-control")),
        "scope",
      );
      return { panelBox };
    });

    await step("phone screenshots", async () => {
      await setPaletteDark(page, "rose", false);
      await captureCard(page, "chat-default", "phone-390-chat-default-light.png");
      await captureCard(page, "focused", "phone-390-focused-light.png");
      await setPaletteDark(page, "terracotta", false);
      await captureCard(page, "todo-range", "phone-390-todo-range-light.png");
      await captureCard(page, "attachment-overflow", "phone-390-attachment-overflow-light.png");
      await setPaletteDark(page, "violet", true);
      await captureCard(page, "mixed-failed", "phone-390-mixed-failed-dark.png");
      await captureCard(page, "matching-suggestion", "phone-390-matching-suggestion-dark.png");
      await setPaletteDark(page, "blue", true);
      await captureCard(page, "mock-no-scope", "phone-390-mock-no-scope-dark.png");
      await captureCard(page, "streaming", "phone-390-streaming-stop-dark.png");
      await setPaletteDark(page, "graphite", false);
      await captureCard(page, "disabled", "phone-390-disabled-light.png");
      await captureCard(page, "quota", "phone-390-quota-light.png");
      await setPaletteDark(page, "blue", false);
      await state(page, "todo-range").scrollIntoViewIfNeeded();
      const scope = composerOf(page, "todo-range").locator('[data-ask-control="scope"]');
      await scope.click();
      await page.waitForTimeout(500);
      await captureViewport(page, "phone-390-todo-range-open-light.png");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(450);
      await setPaletteDark(page, "violet", true);
      const phoneSheet = state(page, "phone-sheet");
      await phoneSheet.scrollIntoViewIfNeeded();
      await composerOf(page, "phone-sheet").locator('[data-ask-control="mode"]').click();
      await page.waitForTimeout(450);
      await captureViewport(page, "phone-390-mode-sheet-dark.png");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(450);
      await composerOf(page, "phone-sheet").locator('[data-ask-control="command"]').click();
      await page.waitForTimeout(450);
      await captureViewport(page, "phone-390-command-sheet-dark.png");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(450);
      return { captures: report.captures.length };
    });

    await verifyContext(phone.record);
    await phone.context.close();
  }

  const small = await openContext("phone-320", {
    width: 320,
    height: 800,
    mobile: true,
  });
  {
    const { page } = small;
    await step("phone 320 geometry, coarse targets and no clipped menus", async () => {
      const geometry = await page.evaluate(collectGeometry);
      assert.equal(geometry.length, 20);
      for (const item of geometry) {
        assert.ok(!item.error, `${item.id}: ${item.error}`);
        assert.deepEqual(item.overlaps, [], `${item.id} controls overlap at 320px`);
        assert.deepEqual(item.outside, [], `${item.id} controls leave the composer at 320px`);
        assert.deepEqual(item.tooSmall, [], `${item.id} controls are below 44px at 320px`);
        assert.equal(
          item.nestedHorizontal,
          0,
          `${item.id} has a nested horizontal scroller at 320px`,
        );
        assert.equal(item.yScrollerCount, 0, `${item.id} has a nested vertical scroller at 320px`);
        assert.equal(item.menuInside, true, `${item.id} menu is clipped at 320px`);
        assert.equal(item.attachmentRowOk, true, `${item.id} attachment row is malformed at 320px`);
      }
      const documentWidth = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        viewport: innerWidth,
      }));
      assert.ok(
        documentWidth.scroll <= documentWidth.viewport,
        "phone 320 has horizontal overflow",
      );
      return { states: geometry.length, documentWidth };
    });

    await step("phone 320 screenshots", async () => {
      await setPaletteDark(page, "graphite", false);
      await captureCard(page, "chat-default", "phone-320-chat-default-light.png");
      await captureCard(page, "todo-range", "phone-320-todo-range-light.png");
      await captureCard(page, "attachment-overflow", "phone-320-attachment-overflow-light.png");
      return { captures: report.captures.length };
    });

    await verifyContext(small.record);
    await small.context.close();
  }

  const reduced = await openContext("reduced-motion", {
    width: 1440,
    height: 1000,
    reducedMotion: "reduce",
  });
  {
    const { page } = reduced;
    await step("reduced motion replaces the moving beam with a static ring", async () => {
      const info = await page.evaluate(collectBeam, '[data-ask-state="beam"]');
      assert.equal(info.effect, true);
      assert.equal(info.active, false);
      assert.equal(info.staticRing, true);
      assert.equal(info.animations.length, 0);
      assert.match(info.staticShadow || "", /oklch|rgba?|rgb/);
      await captureCard(page, "beam", "desktop-reduced-motion-static-light.png");
      await setPaletteDark(page, "graphite", true);
      const darkStatic = await page.evaluate(collectBeam, '[data-ask-state="beam"]');
      assert.equal(darkStatic.staticRing, true);
      assert.equal(darkStatic.animations.length, 0);
      assert.match(darkStatic.staticShadow || "", /oklch|rgba?|rgb/);
      await setPaletteDark(page, "graphite", false);
      return { light: info, dark: darkStatic };
    });
    await verifyContext(reduced.record);
    await reduced.context.close();
  }

  console.log(
    `PASS Ask composer gallery: ${report.checks.length} checks, ${report.captures.length} captures`,
  );
} catch (error) {
  console.error("FAIL Ask composer gallery");
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
  await writeFile(resolve(output, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Report: ${output}/report.json`);
}

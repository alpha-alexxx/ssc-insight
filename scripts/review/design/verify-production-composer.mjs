import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const root = process.cwd();
const output = resolve(root, "output/design-review/ask-production");
assert.equal(output, resolve(root, "output/design-review/ask-production"));
await mkdir(output, { recursive: true });
const previewUrl = pathToFileURL(resolve(root, "output/design-review/index.html")).href;
const commit = execFileSync("git", ["rev-parse", "--verify", "HEAD"], { encoding: "utf8" }).trim();
const sourceCommit = execFileSync(
  "git",
  ["log", "-1", "--format=%H", "--", "src/features/ai/client/prompt-composer.tsx"],
  { encoding: "utf8" },
).trim();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const results = [];
const captures = [];
const pageErrors = [];
const errors = [];
const externalRequests = [];
const requests = [];
const observations = [];
const consoleErrors = [];
let sequence = 0;

function record(name, details) {
  results.push({ name, passed: true, details });
  console.log(`PASS ${name}${details ? ` — ${JSON.stringify(details)}` : ""}`);
}

async function settle(page, milliseconds = 420) {
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      ),
  );
  await page.waitForTimeout(milliseconds);
}

async function geometry(page, host, coarseTargets = false) {
  const value = await host.evaluate((hostElement) => {
    const frame = hostElement.querySelector("[data-ask-frame]");
    const dock = hostElement.querySelector("[data-composer-dock]");
    const textarea = hostElement.querySelector("[data-ask-textarea]");
    const rect = (element) => {
      const box = element.getBoundingClientRect();
      return {
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom,
        width: box.width,
        height: box.height,
      };
    };
    const nested = [];
    for (
      let element = textarea.parentElement;
      element && element !== frame;
      element = element.parentElement
    ) {
      const style = getComputedStyle(element);
      if (
        ["auto", "scroll"].includes(style.overflowY) &&
        element.scrollHeight > element.clientHeight + 1
      )
        nested.push(element.tagName);
    }
    const frameScrollers = [...frame.querySelectorAll("*")].filter((element) => {
      const style = getComputedStyle(element);
      return (
        ["auto", "scroll"].includes(style.overflowY) &&
        element.scrollHeight > element.clientHeight + 1
      );
    });
    const targets = [...hostElement.querySelectorAll("button")].filter((element) => {
      const box = element.getBoundingClientRect();
      return !element.disabled && box.width > 0 && box.height > 0;
    });
    return {
      frame: rect(frame),
      dock: rect(dock),
      textarea: rect(textarea),
      textareaOverflow: textarea.scrollWidth - textarea.clientWidth,
      nested,
      frameScrollers: frameScrollers.map((element) => ({
        tag: element.tagName,
        askTextarea: element.hasAttribute("data-ask-textarea"),
        height: element.getBoundingClientRect().height,
      })),
      narrow: matchMedia("(max-width: 639px)").matches,
      coarse: matchMedia("(pointer: coarse)").matches,
      targets: targets.map((element) => ({
        name: element.getAttribute("aria-label") || element.textContent.trim(),
        width: Math.round(element.getBoundingClientRect().width),
        height: Math.round(element.getBoundingClientRect().height),
      })),
      viewport: { width: innerWidth, height: innerHeight },
    };
  });
  assert.ok(value.frame.width > 0 && value.dock.width > 0, "real dock and frame are mounted");
  assert.ok(
    value.frame.left >= -1 && value.frame.right <= value.viewport.width + 1,
    "frame stays within the viewport",
  );
  assert.ok(
    value.textarea.left >= value.frame.left - 1 && value.textarea.right <= value.frame.right + 1,
    "Message field stays within the frame",
  );
  assert.ok(value.textareaOverflow <= 1, "Message text has no horizontal overflow");
  assert.deepEqual(value.nested, [], "no nested vertical page scroller");
  assert.ok(
    value.frameScrollers.every((element) => element.askTextarea),
    "only the field can scroll inside the frame",
  );
  if (coarseTargets) {
    const primaryTargets = value.targets.filter(({ name }) =>
      /^(Add files|Open tools|Work mode:|Send$)/.test(name),
    );
    assert.ok(primaryTargets.length >= 3, "coarse primary controls were measured");
    assert.ok(
      primaryTargets.every(({ width, height }) => width >= 44 && height >= 44),
      `coarse targets must be 44px: ${JSON.stringify(primaryTargets)}`,
    );
  }
  observations.push(value);
  return value;
}

async function shot(page, host, name, viewport = false) {
  const file = `${output}/${String(++sequence).padStart(2, "0")}-${name}.png`;
  console.log(`SHOT ${file}`);
  await settle(page);
  if (viewport) await page.screenshot({ path: file, fullPage: false });
  else await host.screenshot({ path: file });
  assert.ok(
    (await import("node:fs")).statSync(file).size > 10_000,
    `capture ${file} is not blank/tiny`,
  );
  captures.push(file);
}

async function openHost(id, options = {}) {
  console.log(`START ${id}`);
  const context = await browser.newContext({
    viewport: { width: options.width || 1440, height: options.height || 900 },
    hasTouch: options.coarse || false,
    isMobile: options.coarse || false,
    reducedMotion: options.reduced ? "reduce" : "no-preference",
    colorScheme: options.dark ? "dark" : "light",
    timezoneId: "Asia/Kolkata",
  });
  await context.addInitScript(
    ({ dark }) => {
      if (dark) {
        localStorage.setItem("ssc.theme", "dark");
        localStorage.setItem("ssc.palette.v2", "lime");
      }
      window.confirm = () => true;
      window.alert = () => undefined;
      window.requestAnimationFrame = (callback) =>
        setTimeout(() => callback(performance.now()), 32);
      window.cancelAnimationFrame = (identifier) => clearTimeout(identifier);
      if (!CSS.supports("color", "light-dark(red, blue)")) {
        const nativeSupports = CSS.supports.bind(CSS);
        CSS.supports = (...args) =>
          typeof args[0] === "string" && args[0].startsWith("color:light-dark(")
            ? true
            : nativeSupports(...args);
      }
    },
    { dark: options.dark || false },
  );
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (error) => {
    console.error("PAGE ERROR", error.stack);
    pageErrors.push(error.stack || error.message);
  });
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("request", (request) => {
    const url = request.url();
    requests.push(url);
    if (!/^(file:|data:|blob:)/.test(url)) externalRequests.push(url);
  });
  await page.goto(`${previewUrl}#ask-production`, { waitUntil: "load" });
  await page.addStyleTag({
    content:
      "[data-sonometer-trigger]{display:none!important} html{scroll-behavior:auto!important}",
  });
  const host = page.locator(`[data-production-host="${id}"]`);
  await host.locator("[data-ask-textarea]").waitFor({ state: "visible" });
  await host.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await settle(page, 700);
  return { context, page, host };
}

async function review(id, name, options, callback) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) return;
  let fixture;
  try {
    fixture = await openHost(id, options);
    const details = await callback({
      ...fixture,
      text: fixture.host.locator("[data-ask-textarea]"),
      hostEvents: () => fixture.host.locator("[data-production-events]").textContent(),
    });
    await geometry(fixture.page, fixture.host, options.coarse || false);
    await record(name, details);
  } catch (error) {
    console.error(`FAIL ${name}: ${error.stack || error}`);
    if (fixture) {
      await fixture.page
        .screenshot({ path: `${output}/failure-${name}.png` })
        .catch(() => undefined);
      errors.push(...[error.message]);
    } else {
      errors.push(`Fixture setup ${name}: ${error.message}`);
    }
  } finally {
    await fixture?.context.close();
  }
}

const longDraft =
  "Please compare these algebra revision steps with my latest mock and explain which mistakes need attention before the next practice session this evening.";

try {
  await review(
    "chat-default",
    "desktop-empty-chat-and-enablement",
    {},
    async ({ page, host, text }) => {
      const send = host.getByRole("button", { name: "Send", exact: true });
      assert.equal(await host.getByRole("textbox", { name: "Message", exact: true }).count(), 1);
      assert.equal(await send.count(), 1);
      assert.equal(await send.isDisabled(), true);
      assert.equal(
        await host.getByRole("meter", { name: "Context window", exact: true }).count(),
        1,
      );
      assert.equal(await host.locator("[data-ask-frame] :is(h1,h2,h3)").count(), 0);
      assert.equal(
        await host.getByRole("button", { name: "Remove Chat tool", exact: true }).count(),
        0,
      );
      assert.equal(
        await host.getByRole("button", { name: "Work mode: Chat", exact: true }).count(),
        1,
      );
      assert.equal(
        await text.getAttribute("placeholder"),
        "Ask the agent, / for commands, @ for files",
      );
      await text.fill("A draft typed into the real production Message field.");
      assert.equal(await send.isEnabled(), true);
      assert.equal(
        await text.inputValue(),
        "A draft typed into the real production Message field.",
      );
      await text.fill("");
      assert.equal(await send.isDisabled(), true);
      await shot(page, host, "desktop-default");
    },
  );

  await review(
    "chat-ready",
    "desktop-ready-image-send-and-usage-strip",
    {},
    async ({ page, host, hostEvents }) => {
      const sentText = await host.locator("[data-ask-textarea]").inputValue();
      assert.equal(await host.locator("img").count(), 1);
      assert.equal(
        await host.getByRole("meter", { name: "Context window", exact: true }).count(),
        1,
        "the production usage-only strip is present",
      );
      assert.equal(await host.locator("[data-ask-frame] :is(h1,h2,h3)").count(), 0);
      await host
        .getByRole("button", { name: "Open context window and plan limits", exact: true })
        .click();
      assert.equal(
        await page.getByText("Plan limits · Synthetic shared-key review", { exact: true }).count(),
        1,
      );
      await page.keyboard.press("Escape");
      await host.getByRole("button", { name: "Send", exact: true }).click();
      assert.equal(await hostEvents(), `submit:${sentText}`);
      await shot(page, host, "desktop-ready-light");
    },
  );

  await review(
    "chat-pending",
    "pending-blocks-send-not-text-editing",
    {},
    async ({ page, host, text }) => {
      const send = host.getByRole("button", { name: "Send", exact: true });
      assert.equal(await send.isDisabled(), true);
      assert.equal(await text.isEditable(), true);
      const next = `${await text.inputValue()} Edited while waiting.`;
      await text.fill(next);
      assert.equal(await text.inputValue(), next);
      assert.equal(await send.isDisabled(), true);
      const descriptions = (await text.getAttribute("aria-describedby")).split(/\s+/);
      const description =
        descriptions.length === 2
          ? host.locator(`#${descriptions[0]}`)
          : host.locator(`[data-agent-composer-description]`);
      assert.match(await description.textContent(), /Wait for each file/);
      assert.match(
        await host.locator("[data-agent-composer-attachments]").textContent(),
        /Uploading\s+0%/,
        "the component's bounded pending indicator is present",
      );
      assert.equal(
        await host.locator("[data-agent-composer-attachments]").getByRole("progressbar").count(),
        0,
        "no upload progress element or synthetic numeric success",
      );
      assert.match(
        await host.locator("[data-agent-composer-attachments]").textContent(),
        /reading-upload\.png/,
      );
      await shot(page, host, "desktop-pending");
    },
  );

  await review(
    "chat-mixed",
    "mixed-ready-and-failed-disclosure",
    {},
    async ({ page, host, hostEvents }) => {
      assert.equal(
        await host
          .getByText(
            "Evidence: 1 ready, 1 excluded from ranking and sending. Retry or remove failed files.",
            { exact: true },
          )
          .isVisible(),
        true,
      );
      assert.equal(await host.getByRole("button", { name: "Send", exact: true }).isEnabled(), true);
      await shot(page, host, "desktop-mixed-before-send");
      await host.getByRole("button", { name: "Send", exact: true }).click();
      assert.match(
        await hostEvents(),
        /^disclosure:1 failed attachment excluded; ready evidence only\./,
      );
      assert.match(await hostEvents(), /submit:Use the readable image/);
      assert.equal(await host.locator("[data-production-notice]").isVisible(), true);
      await shot(page, host, "desktop-mixed-send-callback");
      return {
        note: "Shared component callback with an explicit synthetic adapter disclosure; no live-host exclusion or provider payload was executed.",
      };
    },
  );

  await review(
    "chat-failed",
    "failed-only-gate-and-memory-retry-remove",
    {},
    async ({ page, host, text, hostEvents }) => {
      assert.equal(await text.isEditable(), true);
      await text.fill("Text intentionally retained during failed-only review.");
      assert.equal(
        await host.getByRole("button", { name: "Send", exact: true }).isDisabled(),
        true,
        "explicit synthetic failed-only gate",
      );
      await shot(page, host, "desktop-failed-only");
      await host.getByRole("button", { name: "Retry", exact: true }).click();
      assert.equal(await hostEvents(), "retry:review-failed");
      assert.match(
        await host
          .getByText(/Evidence: 0 ready, 1 excluded from ranking and sending/)
          .textContent(),
        /1 excluded/,
      );
      await host.getByRole("button", { name: "Remove damaged-scan.png", exact: true }).click();
      assert.equal(await hostEvents(), "retry:review-failed\nremove:review-failed");
      assert.equal(await host.locator("[data-agent-composer-attachments]").count(), 0);
      assert.equal(
        await text.inputValue(),
        "Text intentionally retained during failed-only review.",
      );
      assert.equal(await host.getByRole("button", { name: "Send", exact: true }).isEnabled(), true);
      await shot(page, host, "desktop-failed-retry-remove");
      return {
        note: "The blocked failed-only state and its error disclosure are deliberately review-specific. It does not assert the live Ask host's failed-only-with-text policy.",
      };
    },
  );

  await review(
    "chat-overlimit",
    "overlength-draft-not-truncated",
    {},
    async ({ page, host, text, hostEvents }) => {
      const original = await text.inputValue();
      assert.ok(original.length > 4000);
      assert.equal(
        await host.getByRole("button", { name: "Send", exact: true }).isDisabled(),
        true,
      );
      assert.equal(await host.getByText(new RegExp(`^${original.length}/4000$`, "")).count(), 1);
      await page.evaluate(() =>
        document
          .querySelector('[data-production-host="chat-overlimit"] [data-ask-textarea]')
          .setSelectionRange(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER),
      );
      await text.press("Shift+Enter");
      const appended = await text.inputValue();
      assert.equal(appended, `${original}\n`);
      assert.ok(appended.length > original.length);
      assert.equal((await hostEvents()).trim(), "");
      await text.evaluate((element) => element.form.requestSubmit());
      assert.equal(
        (await hostEvents()).trim(),
        "",
        "blocked native form submission also stays blocked",
      );
      await shot(page, host, "desktop-over-length-preserved");
      return { originalLength: original.length, preservedLength: appended.length };
    },
  );

  await review(
    "chat-ready",
    "enter-shift-enter-stop-and-exact-callback",
    {},
    async ({ page, host, text, hostEvents }) => {
      await text.fill("Exact callback text");
      await text.press("Shift+Enter");
      await page.keyboard.type("second line");
      assert.equal(await text.inputValue(), "Exact callback text\nsecond line");
      assert.equal((await hostEvents()).trim(), "");
      await text.press("Enter");
      assert.equal(await hostEvents(), "submit:Exact callback text\nsecond line");
      await text.press("Enter");
      assert.equal(
        await hostEvents(),
        "submit:Exact callback text\nsecond line\nsubmit:Exact callback text\nsecond line",
      );
      await shot(page, host, "desktop-enter-and-shift-enter");
    },
  );

  await review(
    "streaming",
    "streaming-stop-or-submit-gate",
    {},
    async ({ page, host, text, hostEvents }) => {
      assert.equal(await host.getByRole("button", { name: "Stop", exact: true }).count(), 1);
      assert.equal(await host.getByRole("button", { name: "Send", exact: true }).count(), 0);
      await text.fill("Draft during streaming");
      await text.press("Enter");
      assert.equal((await hostEvents()).trim(), "");
      await shot(page, host, "desktop-streaming-stop");
      await host.getByRole("button", { name: "Stop", exact: true }).click();
      assert.equal(await hostEvents(), "stop");
    },
  );

  await review(
    "chat-ready",
    "ime-composition-never-submits",
    {},
    async ({ context, page, host, text, hostEvents }) => {
      await text.fill("IME start");
      await text.press("End");
      await page.evaluate(() => {
        window.__productionIme = [];
        document
          .querySelector('[data-production-host="chat-ready"] [data-ask-textarea]')
          .addEventListener("keydown", (event) => {
            window.__productionIme.push({
              key: event.key,
              composing: event.isComposing,
              trusted: event.isTrusted,
              keyCode: event.keyCode,
            });
          });
      });
      const client = await context.newCDPSession(page);
      await client.send("Input.imeSetComposition", {
        text: "かんじ",
        selectionStart: 3,
        selectionEnd: 3,
        replacementStart: 9,
        replacementEnd: 9,
      });
      await client.send("Input.dispatchKeyEvent", {
        type: "rawKeyDown",
        key: "Enter",
        code: "Enter",
        windowsVirtualKeyCode: 13,
        nativeVirtualKeyCode: 13,
        isComposing: true,
      });
      await client.send("Input.dispatchKeyEvent", {
        type: "keyUp",
        key: "Enter",
        code: "Enter",
        windowsVirtualKeyCode: 13,
        nativeVirtualKeyCode: 13,
        isComposing: true,
      });
      assert.equal((await hostEvents()).trim(), "", "composition Enter must not call onSubmit");
      assert.equal(
        await page.evaluate(() =>
          window.__productionIme.some(
            (event) =>
              event.key === "Enter" && event.composing && event.trusted && event.keyCode === 13,
          ),
        ),
        true,
        "browser must deliver a real composing Enter",
      );
      await client.send("Input.insertText", { text: "確定" });
      assert.equal(await text.inputValue(), "IME start確定");
      await text.press("Enter");
      assert.equal(await hostEvents(), "submit:IME start確定");
      await shot(page, host, "desktop-ime-commit");
      return { browserEvents: await page.evaluate(() => window.__productionIme) };
    },
  );

  await review(
    "chat-ready",
    "expand-collapse-draft-selection-and-dock-measure",
    {},
    async ({ page, host, text }) => {
      await text.fill(longDraft);
      const original = await geometry(page, host);
      const expand = host.getByRole("button", { name: "Expand prompt editor", exact: true });
      assert.equal(await expand.count(), 1);
      await text.evaluate((element) => element.setSelectionRange(5, 11));
      await expand.click();
      await settle(page);
      const expanded = await geometry(page, host);
      assert.equal(await text.inputValue(), longDraft);
      assert.deepEqual(
        await text.evaluate((element) => [element.selectionStart, element.selectionEnd]),
        [5, 11],
      );
      assert.ok(expanded.textarea.height > original.textarea.height);
      assert.ok(
        expanded.textarea.top >= expanded.frame.top &&
          expanded.dock.bottom <= expanded.frame.bottom + 1,
      );
      assert.equal(await text.evaluate((element) => element === document.activeElement), true);
      await shot(page, host, "desktop-expanded-docked");
      const collapse = host.getByRole("button", { name: "Collapse prompt editor", exact: true });
      await collapse.click();
      await settle(page);
      assert.equal(await text.inputValue(), longDraft);
      assert.deepEqual(
        await text.evaluate((element) => [element.selectionStart, element.selectionEnd]),
        [5, 11],
      );
      await shot(page, host, "desktop-collapsed-same-draft");
      return { before: original, expanded };
    },
  );

  await review(
    "commands",
    "typed-pointer-shared-options-and-keyboard-selection",
    {},
    async ({ page, host, text, hostEvents }) => {
      await text.fill("");
      const opener = host.getByRole("button", { name: "Open tools", exact: true });
      await opener.click();
      const pointer = host.getByRole("listbox", { name: "Composer tools", exact: true });
      const pointerOptions = await pointer
        .getByRole("option")
        .evaluateAll((elements) => elements.map((element) => element.textContent));
      // The pointer opener owns focus; Escape is handled by the Message field.
      // Toggle the actual trigger closed before returning focus for typed discovery.
      await opener.click();
      await pointer.waitFor({ state: "detached" });
      // A parked pointer cannot replace keyboard navigation with hover selection.
      await page.mouse.move(8, 64);
      await text.focus();
      await text.pressSequentially("/");
      const typed = host.getByRole("listbox", { name: "Composer tools", exact: true });
      await typed.waitFor({ state: "visible" });
      await text.press("ArrowDown");
      const typedOptions = await typed
        .getByRole("option")
        .evaluateAll((elements) => elements.map((element) => element.textContent));
      assert.deepEqual(
        typedOptions,
        pointerOptions,
        "typed and pointer commands have one configuration",
      );
      assert.equal((await hostEvents()).trim(), "", "no automatic command selection or submit");
      assert.equal(await text.inputValue(), "/");
      await shot(page, host, "desktop-command-menu-light");
      await text.press("Escape");
      assert.equal(await typed.count(), 0);
      assert.equal(
        await text.evaluate((element) => element === document.activeElement),
        true,
        "Escape restores Message focus",
      );
      await text.press("ArrowUp");
      await host.getByRole("listbox", { name: "Composer tools", exact: true }).waitFor();
      const chat = typed.locator('[data-menu-option="chat"]');
      observations.push({
        check: "desktop-command-arrow-up",
        detail: {
          options: await typed.getByRole("option").evaluateAll((elements) =>
            elements.map((element) => ({
              id: element.getAttribute("data-menu-option"),
              selected: element.getAttribute("aria-selected"),
            })),
          ),
          messageFocused: await text.evaluate((element) => element === document.activeElement),
          draft: await text.inputValue(),
        },
      });
      assert.equal(
        await chat.getAttribute("aria-selected"),
        "true",
        "ArrowUp actually activates Chat before Enter",
      );
      await text.press("Enter");
      assert.equal(await text.inputValue(), "");
      assert.equal((await hostEvents()).trim(), "mode:chat", "Enter selects only");
      await text.fill("");
      await text.pressSequentially("/");
      // Wait for the real menu before navigating; otherwise this key can race
      // the slash input's re-render instead of moving within its options.
      await typed.waitFor({ state: "visible" });
      await text.press("ArrowDown");
      await host.getByRole("listbox", { name: "Composer tools", exact: true }).waitFor();
      assert.equal(
        await typed.locator('[data-menu-option="add-mock"]').getAttribute("aria-selected"),
        "true",
        "ArrowDown activates the next enabled option before Tab",
      );
      await text.press("Tab");
      assert.equal(
        (await hostEvents()).trim(),
        "mode:chat\nmode:add-mock",
        "Tab selects, without submission",
      );
      assert.equal(await text.inputValue(), "");
      assert.match(await hostEvents(), /^(?:(?!submit:)[\s\S])*$/);
      return { options: pointerOptions };
    },
  );

  await review(
    "chat-ready",
    "ready-image-compatibility-and-text-before-after-token",
    {},
    async ({ page, host, text, hostEvents }) => {
      await text.fill("");
      await host.getByRole("button", { name: "Open tools", exact: true }).click();
      const menu = host.getByRole("listbox", { name: "Composer tools", exact: true });
      const addMock = menu.getByRole("option", { name: /Add Mock/ });
      assert.match(await addMock.textContent(), /Uses 1 ready image/);
      assert.equal(await addMock.getAttribute("data-menu-best-match"), "true");
      assert.match(
        await menu.getByRole("option", { name: /Plan Todo/ }).textContent(),
        /Plan Todo accepts no files/,
      );
      await shot(page, host, "desktop-ready-command-compatibility");
      await page.keyboard.press("Escape");
      await text.fill("Review /mock this before after");
      await text.evaluate((element) => {
        element.focus();
        element.setSelectionRange(12, 12);
        element.dispatchEvent(new Event("select", { bubbles: true }));
      });
      await text.press("ArrowDown");
      await host.getByRole("listbox", { name: "Composer tools", exact: true }).waitFor();
      await text.press("Escape");
      await host.getByRole("listbox").waitFor({ state: "detached" });
      await host.getByRole("button", { name: "Open tools", exact: true }).click();
      await menu.locator('[data-menu-option="add-mock"]').click();
      await settle(page);
      observations.push({
        check: "desktop-pointer-token-removal",
        detail: {
          draft: await text.inputValue(),
          selection: await text.evaluate((element) => [
            element.selectionStart,
            element.selectionEnd,
          ]),
          events: await hostEvents(),
          messageFocused: await text.evaluate((element) => element === document.activeElement),
          menusRemaining: await host.getByRole("listbox").count(),
        },
      });
      const literalTokenContract = {
        tokenRange: "[7,12)",
        expectedDraft: "Review  this before after",
        expectedCaret: [7, 7],
        rationale:
          "Zero-based '/mock' occupies [7,12). Literal removal preserves both original boundary spaces and places the caret at menu.start=7; surrounding text and whitespace are not normalized.",
      };
      assert.equal(
        await text.inputValue(),
        literalTokenContract.expectedDraft,
        literalTokenContract.rationale,
      );
      assert.deepEqual(
        await text.evaluate((element) => [element.selectionStart, element.selectionEnd]),
        literalTokenContract.expectedCaret,
        literalTokenContract.rationale,
      );
      assert.equal((await hostEvents()).trim(), "mode:add-mock");
      return { literalTokenContract };
    },
  );

  await review(
    "todo",
    "todo-no-files-and-reference-range-apply",
    {},
    async ({ page, host, hostEvents }) => {
      assert.equal(await host.getByRole("button", { name: "Add files", exact: true }).count(), 0);
      assert.equal(
        await host.getByRole("button", { name: "Remove Plan Todo tool", exact: true }).count(),
        1,
      );
      const trigger = host.getByRole("button", { name: "Schedule task", exact: true });
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: "Schedule task", exact: true });
      await dialog.waitFor({ state: "visible" });
      assert.equal(
        await dialog.getByRole("button", { name: "Apply", exact: true }).isDisabled(),
        true,
      );
      await shot(page, host, "desktop-todo-empty-range", true);
      await dialog.getByRole("button", { name: "Next 7 days", exact: true }).click();
      await dialog.getByRole("button", { name: "Apply", exact: true }).click();
      await dialog.waitFor({ state: "detached" });
      const range = (await hostEvents()).match(/range:(\d{4}-\d{2}-\d{2})\/(\d{4}-\d{2}-\d{2})/);
      assert.ok(range, "real TodoSchedulePicker applies exact dates");
      assert.equal(
        (Date.parse(`${range[2]}T00:00:00Z`) - Date.parse(`${range[1]}T00:00:00Z`)) / 86400000 + 1,
        7,
      );
      const applied = await host
        .getByRole("button", { name: /^Change task schedule,/ })
        .evaluate((element) => ({
          label: element.getAttribute("aria-label"),
          focused: document.activeElement === element,
        }));
      assert.match(applied.label, /^Change task schedule,/);
      assert.equal(applied.focused, true);
      assert.doesNotMatch(await hostEvents(), /submit:/);
      await shot(page, host, "desktop-todo-range-applied");
    },
  );

  await review(
    "mock",
    "current-mode-clear-and-no-fake-settings",
    {},
    async ({ page, host, hostEvents }) => {
      assert.equal(
        await host.getByRole("button", { name: "Work mode: Add Mock", exact: true }).count(),
        1,
      );
      assert.equal(
        await host.getByRole("button", { name: "Remove Add Mock tool", exact: true }).count(),
        1,
      );
      assert.equal(await host.locator("[data-agent-composer-scope]").count(), 0);
      await shot(page, host, "desktop-mock-clear-control");
      await host.getByRole("button", { name: "Remove Add Mock tool", exact: true }).click();
      assert.equal(
        await host.getByRole("button", { name: "Work mode: Chat", exact: true }).count(),
        1,
      );
      assert.equal(
        await host.getByRole("button", { name: "Remove Chat tool", exact: true }).count(),
        0,
      );
      assert.match(await hostEvents(), /^mode:chat$/);
    },
  );

  await review(
    "commands",
    "at-cloud-and-paperclip-share-one-callback",
    {},
    async ({ page, host, text, hostEvents }) => {
      await text.fill("Review ");
      await text.press("@");
      const cloud = host.getByRole("listbox", { name: "Cloud files", exact: true });
      await cloud.waitFor({ state: "visible" });
      assert.equal(await cloud.getByRole("option").count(), 1);
      assert.match(await cloud.textContent(), /Cloud Files/);
      assert.doesNotMatch(await cloud.textContent(), /Plan Todo|Add Mock|Chat/);
      await cloud.locator('[data-menu-option="cloud-files"]').click();
      assert.equal(await hostEvents(), "open-cloud");
      await text.type(" here");
      assert.equal(await text.inputValue(), "Review @ here");
      await shot(page, host, "desktop-cloud-callback");
      await host.getByRole("button", { name: "Add files", exact: true }).click();
      await page.getByRole("menuitem", { name: /^Cloud Storage/ }).click();
      assert.equal(await hostEvents(), "open-cloud\nopen-cloud");
      assert.doesNotMatch(await hostEvents(), /submit:/);
    },
  );

  await review(
    "chat-default",
    "phone390-width-sheet-and-focus-restoration",
    { width: 390, height: 844 },
    async ({ page, host, hostEvents }) => {
      assert.equal(await page.evaluate(() => matchMedia("(max-width: 639px)").matches), true);
      assert.equal(await page.evaluate(() => matchMedia("(pointer: coarse)").matches), false);
      const mode = host.getByRole("button", { name: "Work mode: Chat", exact: true });
      await shot(page, host, "phone390-default-light");
      await mode.click();
      const dialog = page.getByRole("dialog", { name: "Choose a work mode", exact: true });
      await dialog.waitFor({ state: "visible" });
      const modes = dialog.getByRole("listbox", { name: "Work modes", exact: true });
      assert.equal(await modes.count(), 1);
      assert.equal(await modes.getByRole("option").count(), 3);
      assert.equal(
        await host.getByRole("button", { name: "Work mode: Chat", exact: true }).count(),
        1,
      );
      await shot(page, host, "phone390-mode-sheet", true);
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      await page
        .waitForFunction(
          (element) => document.activeElement === element,
          await mode.elementHandle(),
        )
        .catch(async (error) => {
          const detail = await mode.evaluate((element) => ({
            connected: element.isConnected,
            opener: element.outerHTML,
            active: document.activeElement?.outerHTML,
            activeInert: Boolean(document.activeElement?.closest("[inert]")),
            dialogCount: document.querySelectorAll('[role="dialog"]').length,
          }));
          observations.push({ check: "phone390-escape-focus-dom", detail });
          throw new Error(`${error.message}\nPhone Escape focus DOM: ${JSON.stringify(detail)}`);
        });
      assert.equal(
        await mode.evaluate((element) => element === document.activeElement),
        true,
        "Escape restores the real Sheet opener",
      );
      await mode.click();
      await dialog.waitFor({ state: "visible" });
      await dialog.getByRole("option", { name: /^Plan Todo/ }).click();
      await dialog.waitFor({ state: "detached" });
      assert.match(await hostEvents(), /^mode:plan-todo$/);
      await page
        .waitForFunction(
          (element) => document.activeElement === element,
          await host.locator("[data-ask-textarea]").elementHandle(),
        )
        .catch(async (error) => {
          const detail = await host.locator("[data-ask-textarea]").evaluate((element) => ({
            connected: element.isConnected,
            active: document.activeElement?.getAttribute("aria-label"),
            activeControl: document.activeElement?.getAttribute("data-ask-control"),
            textarea: element.outerHTML,
            hostEvents: element
              .closest("[data-production-host]")
              ?.querySelector("[data-production-events]")?.textContent,
            selectionFocusOrdering:
              "A separate focusin/out trace showed Message focus before the dialog closes, while it is inert; native exit then restores the mode opener.",
          }));
          observations.push({ check: "phone390-selection-focus-dom", detail });
          throw new Error(`${error.message}\nPhone selection focus DOM: ${JSON.stringify(detail)}`);
        });
      assert.equal(
        await host
          .locator("[data-ask-textarea]")
          .evaluate((element) => element === document.activeElement),
        true,
        "selection restores Message focus",
      );
      await shot(page, host, "phone390-selected-todo");
    },
  );

  await review(
    "chat-default",
    "phone-sheet-breakpoint-focus-fallback",
    { width: 390 },
    async ({ page, host, text, hostEvents }) => {
      await host.getByRole("button", { name: "Work mode: Chat", exact: true }).click();
      const sheet = page.getByRole("dialog", { name: "Choose a work mode", exact: true });
      await sheet.getByRole("option", { name: /Plan Todo/ }).click();
      // The exiting Sheet disappears before native close can fire at the desktop breakpoint.
      await page.setViewportSize({ width: 1000, height: 900 });
      await page.waitForFunction(
        () => document.activeElement?.getAttribute("aria-label") === "Message",
      );
      assert.equal((await hostEvents()).trim(), "mode:plan-todo");
      assert.equal(await page.locator("dialog[open]").count(), 0);
      assert.match((await hostEvents()).trim(), /^(?:(?!submit:)[\s\S])*$/);
      await shot(page, host, "phone-breakpoint-focus-restored");
    },
  );

  await review(
    "commands",
    "phone320-coarse-sheet-and-targets",
    { width: 320, height: 740, coarse: true },
    async ({ page, host, text, hostEvents }) => {
      assert.equal(await page.evaluate(() => matchMedia("(pointer: coarse)").matches), true);
      assert.equal(await page.evaluate(() => matchMedia("(max-width: 639px)").matches), true);
      await shot(page, host, "phone320-coarse-default");
      await host.getByRole("button", { name: "Open tools", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Composer tools", exact: true });
      await dialog.waitFor({ state: "visible" });
      const tools = dialog.getByRole("listbox", { name: "Composer tools", exact: true });
      assert.equal(await tools.count(), 1);
      assert.equal(await tools.getByRole("option").count(), 3);
      await shot(page, host, "phone320-coarse-command-sheet", true);
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      assert.equal(
        await host
          .getByRole("button", { name: "Open tools", exact: true })
          .evaluate((element) => element === document.activeElement),
        true,
      );
      await text.fill("");
      await text.pressSequentially("/");
      await text.press("ArrowDown");
      await dialog.waitFor({ state: "visible" });
      await dialog.getByRole("option", { name: /^Add Mock/ }).click();
      await dialog.waitFor({ state: "detached" });
      assert.match(await hostEvents(), /^mode:add-mock$/);
      assert.doesNotMatch(await hostEvents(), /submit:/);
    },
  );

  await review(
    "chat-default",
    "coarse640-targets-without-phone-sheet",
    { width: 640, height: 900, coarse: true },
    async ({ page, host }) => {
      assert.equal(await page.evaluate(() => matchMedia("(pointer: coarse)").matches), true);
      assert.equal(await page.evaluate(() => matchMedia("(max-width: 639px)").matches), false);
      await host.getByRole("button", { name: "Work mode: Chat", exact: true }).click();
      assert.equal(await host.getByRole("listbox", { name: "Work modes", exact: true }).count(), 1);
      assert.equal(
        await page.getByRole("dialog", { name: "Choose a work mode", exact: true }).count(),
        0,
      );
      await page.keyboard.press("Escape");
      await shot(page, host, "coarse640-inline-menu-not-sheet");
    },
  );

  await review("dark", "dark-real-theme-palette", {}, async ({ page, host }) => {
    await settle(page, 600);
    assert.equal(
      await page.evaluate(() => document.documentElement.classList.contains("dark")),
      true,
    );
    const background = await host
      .locator("form")
      .evaluate((element) => getComputedStyle(element).backgroundColor);
    await shot(page, host, "desktop-dark-ready");
    return { formBackground: background, theme: "real ThemeStyleProvider dark" };
  });

  await review(
    "reduced-beam",
    "reduced-motion-static-border-provenance",
    { reduced: true },
    async ({ page, host }) => {
      assert.equal(
        await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches),
        true,
      );
      const border = await host.locator("[data-ask-textarea]").evaluate((element) => {
        const beam = element.closest("form").parentElement;
        return {
          className: beam.className,
          styles: [...beam.children].map((child) => ({
            tag: child.tagName,
            animation: getComputedStyle(child).animationName,
          })),
        };
      });
      await shot(page, host, "desktop-reduced-motion-static-ring");
      return {
        border,
        note: "The boolean borderBeam seam renders the shared static AgentComposer border. useComposerBeam's active run/replying behavior is external and untested here.",
      };
    },
  );
} finally {
  await browser.close();
}

const report = {
  scope:
    "Offline browser integration evidence for the real shared PromptComposer, not the production /ask route or R1 SyntheticComposer.",
  commit,
  sourceCommit,
  actualSource: "src/features/ai/client/prompt-composer.tsx",
  date: new Date().toISOString(),
  passed: results.length,
  failed: errors.length,
  results,
  pageErrors: pageErrors,
  assertionFailures: errors,
  consoleErrors,
  externalRequests,
  requests,
  captures,
  observations,
  coverage: [
    "Current value/onValueChange, attachmentReadiness/evidenceSummary, modePicker/canSend/maxLength/status, real commands and shared MentionMenu select paths.",
    "Desktop 1440, width-only phone 390 fine pointer, phone 320 coarse, comparison 640 coarse, dark and reduced-motion contexts.",
    "Pending blocks Send while editing; mixed failed disclosure and explicit callback recording; synthetic failed-only gate is clearly identified.",
    "Expanded/collapsed draft, selection and dock/frame measurements; exact click, Enter and Shift+Enter callback behavior; browser-driven IME composition.",
    "Real TodoSchedulePicker Apply; real native Sheet listboxes/options, keyboard selection and focus return.",
  ],
  differences: [
    "Synthetic host state and events, with no host calls. Mixed send records an explicit failed-exclusion disclosure; no provider request or actual evidence exclusion is claimed.",
    "A failed attachment with text is deliberately blocked in the failed-only fixture to exercise the requested gate. This is not proof of the live Ask host's failed-only-with-text policy.",
    "A gallery bridge adds data-composer-dock to the real AgentComposer dock because PromptComposer measure() looks for [data-composer-dock]. Production source was not changed; actual /ask dock measurement remains an integration follow-up.",
    "All gallery-visible helper text is at least 12px. No production CSS/role override or R1 gallery/report modification is used.",
    "Multi-scene autoFocus is not asserted; each scenario runs in an isolated browser context. Reduced-motion verifies the static AgentComposer border, not useComposerBeam's full external active/replying lifecycle.",
    "Mode switching records current command ownership and clears synthetic evidence. No provider enablement, account dirty-draft approval dialog, settings, Mock builder or task save is simulated.",
  ],
  limitations: [
    "No /ask route or production layout mount, auth, live provider/account/key/quota, network, database, Cloud Storage, upload, file reader, actual stream abort, task generation, reviewed save, approval dialog, or durable orchestration was exercised.",
    "No live readiness transition, failure reconciliation, provider behavior or actual failed-payload exclusion was performed. Retries/removals and submission callbacks are in-memory signals only.",
    "No assistant response, scrollback, background navigation, virtual keyboard or OS/native IME application was tested. IME is Chromium Input.imeSetComposition into the real field.",
    "No pixel comparison against R1 or pixel-perfect production-route claim. Captures are visual evidence for manual comparison, not a substitute for an approved route design review.",
  ],
};
await writeFile(`${output}/report.json`, `${JSON.stringify(report, null, 2)}\n`);

const lines = [
  "# Real production PromptComposer · offline integration review",
  "",
  `${errors.length ? "FAILED" : "PASS"} — ${results.length} checks passed, ${errors.length} errors. ${captures.length} captures.`,
  "",
  `- Base: \`${commit}\`; production source last commit: \`${sourceCommit}\`.`,
  "- Scope: real shared `PromptComposer` in an offline `file://` design preview; not the R1 SyntheticComposer and not a full `/ask` route check.",
  `- Assertion failures: ${JSON.stringify(errors)}.\n- Browser page errors: ${JSON.stringify(pageErrors)}.`,
  `- Console errors: ${JSON.stringify(consoleErrors)}.`,
  `- Non-file/data/blob requests: ${JSON.stringify(externalRequests)}.`,
  `- Captures: ${captures.map((path) => `\`${path}\``).join(", ")}.`,
  "",
  "## Checks",
  ...results.map(
    ({ name, details }) => `- **PASS — ${name}**${details ? `: ${JSON.stringify(details)}` : ""}`,
  ),
  "",
  "## Synthetic differences and source seams",
  ...report.differences.map((detail) => `- ${detail}`),
  "",
  "## Explicitly untested",
  ...report.limitations.map((detail) => `- ${detail}`),
  "",
  "Generated by `node scripts/review/design/verify-production-composer.mjs`. The JSON report retains exact viewport, geometry and target measurements.",
  "",
];
await writeFile(`${output}/report.md`, `${lines.join("\n")}\n`);
console.log(
  `RESULT ${results.length} passed; ${errors.length} errors; ${externalRequests.length} external requests; ${captures.length} captures. ${output}/report.md`,
);
if (errors.length || pageErrors.length || consoleErrors.length || externalRequests.length)
  process.exitCode = 1;

import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { expect } from "@playwright/test";

async function assertOutsideDismiss(page, dialog) {
  await page.mouse.click(4, 4);
  await expect(dialog).toHaveCount(0);
}

/** Exercise the real Ask shell and controls with local synthetic fixtures only. */
export async function reviewAsk(browser, review, output) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(review || pathToFileURL(resolve("output/design-review/index.html")).href, {
    waitUntil: "load",
  });
  if (errors.length) throw new Error(`Ask mount failed: ${errors.join("; ")}`);
  await page.waitForSelector("[data-testid='ask-desktop'] textarea");
  await page.locator("[data-testid='ask-desktop'] aside").waitFor({ state: "attached" });
  await page
    .locator("[data-testid='ask-desktop'] [data-ask-main] > header")
    .waitFor({ state: "attached" });
  await page.evaluate(() => document.fonts.ready);

  async function assertViewport(scope) {
    const result = await scope.locator("[data-ask-frame]").evaluate((frame) => {
      const main = frame.closest("main");
      const composer = frame.querySelector("form");
      const frameBounds = frame.getBoundingClientRect();
      const mainBounds = main?.getBoundingClientRect();
      return {
        mainDisplay: main ? getComputedStyle(main).display : null,
        mainFits: mainBounds
          ? frameBounds.top >= mainBounds.top - 1 && frameBounds.bottom <= mainBounds.bottom + 1
          : false,
        composerVisible: composer
          ? (() => {
              const bounds = composer.getBoundingClientRect();
              return bounds.top >= frameBounds.top && bounds.bottom <= frameBounds.bottom + 1;
            })()
          : false,
        contentOwned: frame.scrollHeight <= frame.clientHeight + 1,
        widthOwned: frame.scrollWidth <= frame.clientWidth + 1,
      };
    });
    assert.equal(result.mainDisplay, "flex", "the real Ask main establishes its flex axis");
    assert.ok(result.mainFits, `the Ask route stays inside main: ${JSON.stringify(result)}`);
    assert.ok(result.composerVisible, `the composer is fully visible: ${JSON.stringify(result)}`);
    assert.ok(result.contentOwned, `the frame owns its content: ${JSON.stringify(result)}`);
    assert.ok(result.widthOwned, `the frame avoids horizontal overflow: ${JSON.stringify(result)}`);
  }

  async function assertSingleComposerSurface(scope) {
    const geometry = await scope.locator("form").evaluate((form) => {
      const strip = form.querySelector("[data-agent-composer-strip]");
      const field = form.querySelector("textarea");
      const ring = strip.querySelector("button[aria-label^='Open context window']");
      const font = strip.querySelector("[role='group']");
      return {
        surfaces:
          (form.matches("[data-agent-composer-surface]") ? 1 : 0) +
          form.querySelectorAll("[data-agent-composer-surface]").length,
        nestedBoxes: form.querySelectorAll("[data-composer-writing-surface]").length,
        stripBeforeField: strip.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING,
        fieldInside: form.contains(field),
        sendInside: form.contains(form.querySelector("button[aria-label='Send']")),
        ringInside: form.querySelector("[data-context-strip-trigger]")?.contains(ring) ?? true,
        picker: Boolean(form.querySelector("button[aria-label='Choose composer mode']")),
        fontSize: font ? parseFloat(getComputedStyle(font).fontSize) : 0,
      };
    });
    assert.deepEqual(
      geometry,
      {
        surfaces: 1,
        nestedBoxes: 0,
        stripBeforeField: 4,
        fieldInside: true,
        sendInside: true,
        ringInside: true,
        picker: true,
        fontSize: 12,
      },
      `one rounded shell with an attached quiet strip: ${JSON.stringify(geometry)}`,
    );
    assert.equal(await scope.getByRole("button", { name: "Tools", exact: true }).count(), 0);
  }

  async function openTool(scope, name, { desktop = true } = {}) {
    const trigger = scope
      .locator("[data-agent-composer-strip]")
      .getByRole("button", { name: "Choose composer mode" });
    await trigger.click();
    if (desktop) {
      await page.getByRole("menuitem", { name: new RegExp(`^${name}`) }).click();
    } else {
      const sheet = mobilePage.getByRole("dialog", { name: "Agent mode" });
      await sheet.waitFor();
      await sheet
        .locator("button")
        .filter({ hasText: new RegExp(`^${name}`) })
        .first()
        .click();
    }
    await expect(scope.locator("[data-composer-tool-tray]")).toBeVisible();
  }

  await assertViewport(page.locator("[data-testid='ask-empty']"));
  const desktop = page.locator("[data-testid='ask-desktop']");
  const history = desktop.locator("nav[aria-label='Chat history']");
  const screenshot = async (name, filename = name) => {
    const fixture = page.locator(`[data-testid='${name}']`);
    const target = ["ask-phone-320", "ask-empty-phone"].includes(name)
      ? fixture.locator(":scope > div")
      : fixture;
    await target.scrollIntoViewIfNeeded();
    await page.waitForTimeout(120);
    await target.screenshot({ path: `${output}/${filename}.png` });
  };

  const layout = await desktop.evaluate((element) => {
    const sidebar = element.querySelector("aside");
    const header = element.querySelector("[data-ask-main] > header");
    const composer = element.querySelector("form");
    const content =
      element.querySelector(".ask-conversation-scroll > div > div") ??
      element.querySelector(".ask-conversation-scroll");
    const textarea = element.querySelector("textarea");
    const assistant = element.querySelector(
      "[data-message-role='assistant'], [data-role='assistant']",
    );
    return {
      sidebar: sidebar.getBoundingClientRect().width,
      sidebarDuration: getComputedStyle(sidebar).transitionDuration,
      headers: element.querySelectorAll("[data-ask-main] > header").length,
      header: header.getBoundingClientRect().height,
      composerLeft: composer.getBoundingClientRect().left,
      composerWidth: composer.getBoundingClientRect().width,
      contentLeft: content.getBoundingClientRect().left,
      contentWidth: content.getBoundingClientRect().width,
      textarea: parseFloat(getComputedStyle(textarea).fontSize),
      composerRadius: parseFloat(getComputedStyle(composer).borderTopLeftRadius),
      beamRoots: [...element.querySelectorAll("[data-beam]")].map((beam) => ({
        overflow: getComputedStyle(beam).overflow,
        isolation: getComputedStyle(beam).isolation,
      })),
      font: getComputedStyle(textarea).fontFamily,
      assistant: assistant ? parseFloat(getComputedStyle(assistant).fontSize) : 15,
    };
  });
  assert.equal(layout.sidebar, 272, "Ask expands the shell to 17rem");
  assert.equal(layout.headers, 1, "Ask has one coherent header");
  assert.equal(layout.header, 56);
  assert.equal(layout.composerWidth, 720, "the transcript and composer share a 45rem column");
  assert.equal(layout.composerLeft, layout.contentLeft);
  assert.equal(layout.contentWidth, layout.composerWidth);
  assert.equal(layout.textarea, 15);
  assert.equal(await desktop.getByRole("textbox", { name: "Message" }).count(), 1);

  const scroller = desktop.locator(".ask-conversation-scroll > div[aria-label='Conversation']");
  assert.equal(await scroller.count(), 1, "there is exactly one transcriptScroller");
  const scrollGeometry = await scroller.evaluate((element) => ({
    height: element.clientHeight,
    content: element.scrollHeight,
  }));
  assert.ok(scrollGeometry.content > scrollGeometry.height, "the synthetic conversation overflows");
  await scroller.hover();
  await page.mouse.wheel(0, -700);
  await page.waitForFunction(
    (anchor) => anchor.scrollTop < anchor.scrollHeight - anchor.clientHeight - 2,
    await scroller.elementHandle(),
  );
  await scroller.press("Home");
  await page.waitForFunction((anchor) => anchor.scrollTop === 0, await scroller.elementHandle());
  const jump = desktop.getByRole("button", { name: "Jump to latest" });
  await jump.waitFor();
  await jump.click();
  await page.waitForFunction(
    (anchor) => anchor.scrollHeight - anchor.scrollTop - anchor.clientHeight < 2,
    await scroller.elementHandle(),
  );
  await assertViewport(desktop);

  await assertSingleComposerSurface(desktop);
  const ring = desktop.getByRole("button", { name: "Open context window" });
  await ring.click();
  await page
    .getByRole("dialog", { name: /Context window/ })
    .getByText(/^Plan limits ·/, { exact: false })
    .waitFor();
  await page
    .getByRole("dialog", { name: /Context window/ })
    .getByText(/^Requests today/, { exact: false })
    .waitFor();
  await page.keyboard.press("Escape");
  await expect(ring).toBeFocused();
  const usageDialog = page.getByRole("dialog", { name: /Context window/ });
  await assertOutsideDismiss(page, usageDialog);
  await ring.click();
  await usageDialog.getByText(/^Plan limits ·/, { exact: false }).waitFor();
  await page.mouse.click(4, 4);
  await expect(usageDialog).toHaveCount(0);

  const empty = page.locator("[data-testid='ask-empty']");
  const prompt = empty.locator("textarea");
  await assertSingleComposerSurface(empty);
  for (const tool of [
    { name: "Plan Todo", id: "todos", control: "button[aria-haspopup='dialog']" },
    { name: "Add Mock", id: "mock", control: "svg" },
  ]) {
    await openTool(empty, tool.name);
    const tray = empty.locator(`[data-composer-tool-tray='${tool.id}']`);
    await tray.waitFor();
    await page.waitForTimeout(420);
    await assertSingleComposerSurface(empty);
    assert.equal(await prompt.count(), 1, "activating a tool keeps one field");
    await prompt.fill("Keep my draft while changing tools.");
    assert.ok(await tray.locator(tool.control).count(), `${tool.name} renders its icon`);
    await assertViewport(empty);
    if (tool.id === "todos") {
      await empty.getByRole("button", { name: "Plan dates" }).click();
      const calendar = page.getByRole("dialog", { name: "Choose dates", exact: true });
      await calendar.waitFor();
      const preset = calendar.locator("[role='group'][aria-label='Presets'] button").first();
      await preset.click();
      await calendar.getByRole("button", { name: "Apply", exact: true }).click();
      await calendar.waitFor({ state: "detached" });
    }
    await page.screenshot({ path: `${output}/ask-${tool.id}-tray.png` });
    await empty.getByRole("button", { name: `Remove ${tool.name} tool` }).click();
    await expect(empty.locator("[data-composer-tool-tray]")).toHaveCount(0);
    assert.equal(
      await empty.locator("textarea").inputValue(),
      "Keep my draft while changing tools.",
      "removing the tray does not discard the draft",
    );
  }
  await empty.locator("textarea").fill("");
  await assertViewport(empty);
  assert.equal(layout.composerRadius, 18, "the composer keeps its reference surface radius");
  assert.ok(
    layout.beamRoots.length > 0 && layout.beamRoots.every((beam) => beam.overflow === "visible"),
    "command menus clear the beam wrapper",
  );
  assert.match(layout.font, /Instrument Sans/);
  assert.equal(layout.assistant, 15);
  assert.equal(
    await history
      .locator("button[data-chat]")
      .first()
      .evaluate((element) => parseFloat(getComputedStyle(element).lineHeight)),
    20,
  );
  assert.equal(
    await desktop
      .locator(".ask-markdown p")
      .first()
      .evaluate((element) => parseFloat(getComputedStyle(element).lineHeight)),
    25.5,
  );
  assert.equal(await desktop.getByRole("combobox").count(), 0, "no model picker was introduced");
  assert.ok((await history.boundingBox()).height > 400, "the history fills its shared sidebar");
  const shortTitle = await history
    .locator("button[data-chat]")
    .first()
    .evaluate((element) => ({
      width: element.getBoundingClientRect().width,
      title: element.querySelector("span").getBoundingClientRect().width,
      text: element.querySelector("span > span").getBoundingClientRect().width,
    }));
  assert.ok(shortTitle.width > 240, "inactive rename controls do not consume row width");
  assert.ok(
    shortTitle.text > 180,
    `short titles stay readable instead of truncating to a few characters (${JSON.stringify(shortTitle)})`,
  );
  const titleRow = await history
    .locator("button[data-chat]")
    .first()
    .evaluate((element) => ({
      cssHeight: parseFloat(getComputedStyle(element).height),
      measuredHeight: element.getBoundingClientRect().height,
    }));
  assert.equal(titleRow.cssHeight, 36);
  assert.ok(
    Math.abs(titleRow.measuredHeight - 36) < 0.1,
    `the rendered row is 36px within Chromium's fractional-pixel precision (${titleRow.measuredHeight})`,
  );
  await screenshot("ask-desktop");
  await screenshot("ask-empty");

  // Test the intact conversation before the delete/new-chat scenarios mutate
  // the same fixture. This avoids depending on deleted or empty state later.
  const edit = desktop.getByRole("button", { name: "Edit message", exact: true }).last();
  await edit.click();
  const editing = desktop.getByRole("textbox", { name: "Edit message" });
  await editing.fill("Updated question");
  // Review the settled editor rather than an intermediate entry-animation frame.
  await page.screenshot({ path: `${output}/ask-edit-live.png`, animations: "disabled" });
  await editing.press("Enter");
  assert.match(
    await desktop.locator("[data-synthetic-events]").getAttribute("data-synthetic-events"),
    /edit:.*Updated question/,
  );
  await desktop.getByRole("button", { name: "Regenerate", exact: true }).click();
  assert.match(
    await desktop.locator("[data-synthetic-events]").getAttribute("data-synthetic-events"),
    /regenerate/,
  );

  await desktop.getByRole("button", { name: "Collapse sidebar", exact: true }).click();
  await page.waitForTimeout(350);
  assert.equal(
    await desktop.locator("aside").evaluate((element) => element.getBoundingClientRect().width),
    0,
  );
  await desktop.getByRole("button", { name: "Open chat sidebar", exact: true }).click();
  await page.waitForTimeout(350);
  assert.equal(
    await desktop.locator("aside").evaluate((element) => element.getBoundingClientRect().width),
    272,
  );
  await screenshot("ask-sidebar-collapsed");
  assert.equal(
    await page
      .locator("[data-testid='ask-sidebar-collapsed'] aside")
      .evaluate((element) => element.getBoundingClientRect().width),
    0,
  );

  const title = "How should I review my last mock?";
  const row = history.locator("button[data-chat]").first();
  await row.focus();
  await page.keyboard.press("ArrowDown");
  assert.equal(
    await page.locator(":focus").textContent(),
    "A calmer reading comprehension routine",
  );
  await page.keyboard.press("Enter");
  assert.equal(
    await desktop
      .getByRole("heading", { name: "A calmer reading comprehension routine", exact: true })
      .count(),
    1,
  );
  await page
    .getByTestId("ask-desktop")
    .getByRole("button", { name: "New chat", exact: true })
    .first()
    .click();
  assert.equal(
    await desktop
      .locator("[data-synthetic-conversation]")
      .getAttribute("data-synthetic-conversation"),
    "new:0",
    "the synthetic New conversation handler exposes an empty thread",
  );
  assert.equal(
    await desktop
      .getByRole("heading", { name: "A calmer reading comprehension routine", exact: true })
      .count(),
    0,
    "New conversation removes the previously selected title",
  );
  await desktop.locator("button[data-chat]").filter({ hasText: title }).click();
  await history.getByRole("button", { name: `Rename ${title}` }).click();
  await history.locator('input[aria-label="Chat title"][tabindex="0"]').fill("Revision review");
  await history.locator('input[aria-label="Chat title"][tabindex="0"]').press("Enter");
  await history.getByRole("button", { name: "Delete Revision review" }).click();
  const undo = desktop.getByRole("button", { name: "Undo", exact: true });
  await undo.waitFor();
  assert.match(
    await desktop.locator("[data-synthetic-events]").getAttribute("data-synthetic-events"),
    /rename:synthetic-mock-review:Revision review/,
  );
  await page.waitForTimeout(600);
  assert.equal(
    await desktop
      .locator("[data-synthetic-events]")
      .getAttribute("data-synthetic-events")
      .then((text) => text.includes("delete:")),
    false,
  );
  await undo.click();
  await history.getByRole("button", { name: "Delete Revision review" }).click();
  await page.waitForTimeout(6000);
  assert.match(
    await desktop.locator("[data-synthetic-events]").getAttribute("data-synthetic-events"),
    /delete:synthetic-mock-review/,
  );
  await history.getByRole("searchbox", { name: "Search chats" }).fill("passage");
  assert.equal(
    await history.locator("button[data-chat]").count(),
    1,
    "search still inspects message bodies",
  );
  await history.getByRole("button", { name: "Clear search" }).click();

  await desktop
    .getByRole("button", { name: "Rename A calmer reading comprehension routine" })
    .click();
  await desktop
    .locator('input[aria-label="Chat title"][tabindex="0"]')
    .fill("A very long reading comprehension review with an unusually specific title");
  await desktop.locator('input[aria-label="Chat title"][tabindex="0"]').press("Enter");
  const longRow = await history
    .locator("button[data-chat]")
    .first()
    .evaluate((element) => ({
      width: element.getBoundingClientRect().width,
      title: element.querySelector("span").getBoundingClientRect().width,
    }));
  assert.ok(longRow.title < longRow.width, "long titles truncate beneath real row actions");
  await history
    .locator("button[data-chat]")
    .filter({ hasText: /^A very/ })
    .click();

  const composer = desktop.locator("textarea");
  await composer.fill("Read one line");
  await composer.press("Shift+Enter");
  await composer.type("and the next line");
  assert.equal(
    await composer.inputValue(),
    "Read one line\nand the next line",
    "Shift+Enter preserves multiline drafts",
  );
  await composer.press("Enter");
  assert.match(
    await desktop.locator("[data-synthetic-events]").getAttribute("data-synthetic-events"),
    /send:Read one line\nand the next line/,
  );
  assert.equal(await composer.inputValue(), "", "Enter follows the existing send flow");
  await composer.fill(
    "Line one\nLine two\nLine three\nLine four\nLine five\nLine six\nLine seven\nLine eight\nLine nine\nLine ten\nLine eleven",
  );
  await desktop.getByRole("button", { name: "Expand prompt editor" }).click();
  const expanded = await desktop.locator("form").getAttribute("data-expanded");
  assert.equal(expanded, "true");
  await desktop.getByRole("button", { name: "Collapse prompt editor" }).click();

  await desktop.getByRole("button", { name: "Choose composer mode", exact: true }).click();
  await page.getByRole("menuitem", { name: /Add Mock/ }).waitFor();
  const toolsMenu = page.getByRole("menu").last();
  await toolsMenu.evaluate(async (menu) => {
    const animations = [
      ...(menu.parentElement?.getAnimations() ?? []),
      ...menu.getAnimations({ subtree: true }),
    ];
    await Promise.all(animations.map((animation) => animation.finished));
  });
  await page.screenshot({ path: `${output}/ask-expanded-tools.png` });
  await page.keyboard.press("Escape");
  await desktop.getByRole("button", { name: "Choose composer mode", exact: true }).click();
  await page.getByRole("menuitem", { name: /Plan Todo/ }).click();
  await desktop.locator("[data-composer-tool-tray='todos']").waitFor();
  await desktop.getByRole("button", { name: "Remove Plan Todo tool" }).click();
  await page
    .getByTestId("ask-desktop")
    .getByRole("button", { name: "New chat", exact: true })
    .first()
    .click();
  await composer.fill("/");
  await page.getByRole("listbox", { name: "Composer tools" }).waitFor();
  assert.equal(await page.getByRole("option", { name: /Plan Todo/ }).count(), 1);
  await page.getByRole("option", { name: /Add Mock/ }).click();
  await desktop.locator("[data-composer-tool-tray='mock']").waitFor();
  await screenshot("ask-empty");
  await desktop.getByRole("button", { name: "Remove Add Mock tool", exact: true }).click();

  await desktop.getByRole("button", { name: /^Open account menu\./ }).click();
  await desktop.getByRole("button", { name: /^Open workspace notifications/ }).click();
  const desktopInbox = desktop.getByRole("dialog", { name: "Workspace notifications" });
  await desktopInbox.waitFor();
  assert.equal(
    await desktopInbox.evaluate((element) => element.contains(document.activeElement)),
    true,
    "the real desktop Ask inbox accepts focus from the sidebar account action",
  );
  await page.keyboard.press("Escape");
  await desktopInbox.waitFor({ state: "detached" });

  await desktop.getByRole("button", { name: "Search", exact: true }).click();
  const search = page.getByRole("dialog", { name: "Command palette" }).getByRole("combobox");
  await search.waitFor();
  await search.fill("question");
  await page.keyboard.press("Escape");
  assert.equal(await search.inputValue(), "", "the first Escape clears search text");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Command palette" }).waitFor({ state: "detached" });
  await desktop.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("dialog", { name: "Command palette" }).getByRole("combobox").waitFor();
  assert.equal(await search.inputValue(), "", "controlled reopen resets the prior search query");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Command palette" }).waitFor({ state: "detached" });
  await screenshot("ask-empty-phone");

  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
  });
  const mobilePage = await mobileContext.newPage();
  mobilePage.on("pageerror", (error) => errors.push(error.message));
  mobilePage.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await mobileContext.route(/^https?:\/\//, (route) => route.abort("blockedbyclient"));
  await mobilePage.goto(review || pathToFileURL(resolve("output/design-review/index.html")).href, {
    waitUntil: "load",
  });
  await mobilePage.getByTestId("ask-sidebar-mobile").locator("textarea").waitFor();
  const phone = mobilePage.getByTestId("ask-sidebar-mobile").locator(":scope > div");
  const phoneFrame = await phone.evaluate((element) => ({
    left: element.getBoundingClientRect().left,
    right: element.getBoundingClientRect().right,
    viewport: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
  }));
  assert.ok(
    phoneFrame.left >= -0.1 && phoneFrame.right <= phoneFrame.viewport + 0.1,
    `the complete phone fixture fits the touch viewport: ${JSON.stringify(phoneFrame)}`,
  );
  await phone.scrollIntoViewIfNeeded();
  await phone.getByRole("button", { name: "Open chat sidebar" }).click();
  const sheet = mobilePage.getByRole("dialog", { name: "Navigation" });
  await sheet.waitFor();
  assert.equal(await sheet.locator("nav[aria-label='Chat history']").count(), 1);
  await mobilePage.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  assert.equal(await sheet.count(), 0);
  const phoneOpener = phone.getByRole("button", { name: "Open chat sidebar", exact: true });
  await mobilePage.waitForFunction(
    (opener) => document.activeElement === opener,
    await phoneOpener.elementHandle(),
  );
  assert.equal(
    await mobilePage.getByRole("button", { name: "Search…", exact: true }).count(),
    0,
    "Ask uses its own search action, not a duplicate gallery command pill",
  );
  const phoneRing = phone.getByRole("button", { name: "Open context window", exact: false });
  await phoneRing.click();
  const phoneUsage = mobilePage.getByRole("dialog", { name: /Context window/ });
  await phoneUsage.getByText(/^Plan limits ·/, { exact: false }).waitFor();
  await assertSingleComposerSurface(phone);
  await mobilePage.screenshot({ path: `${output}/ask-phone-usage.png` });
  await mobilePage.keyboard.press("Escape");
  await phoneUsage.waitFor({ state: "detached" });
  await expect(phoneRing).toBeFocused();
  await phoneRing.click();
  await phoneUsage.waitFor();
  await assertOutsideDismiss(mobilePage, phoneUsage);
  await phone.screenshot({ path: `${output}/ask-sidebar-mobile.png` });
  const phoneComposer = phone.locator("textarea");
  await phoneComposer.fill("A");
  await mobilePage.waitForTimeout(180);
  await phone.getByRole("button", { name: "Choose composer mode", exact: true }).click();
  const phoneModeSheet = mobilePage.getByRole("dialog", { name: "Agent mode" });
  await phoneModeSheet.waitFor();
  const phoneTools = await phoneModeSheet.locator("button").evaluateAll((elements) =>
    elements.map((element) => ({
      name: element.getAttribute("aria-label") || element.textContent.trim(),
      width: element.getBoundingClientRect().width,
      height: element.getBoundingClientRect().height,
    })),
  );
  const usable = phoneTools.find((entry) => entry.name.includes("Plan Todo"));
  assert.ok(
    usable && usable.width >= 44 && usable.height >= 44,
    "the real phone mode choice preserves its touch target",
  );
  await mobilePage.screenshot({ path: `${output}/ask-phone-mode-choice.png` });
  await mobilePage.keyboard.press("Escape");
  await expect(phone.getByRole("button", { name: "Choose composer mode" })).toBeFocused();
  await openTool(phone, "Plan Todo", { desktop: false });
  const phoneToolsAfter = phone.locator("[data-composer-tool-tray='todos']");
  await phoneToolsAfter.waitFor();
  await assertSingleComposerSurface(phone);
  await mobilePage.screenshot({ path: `${output}/ask-phone-todo.png` });
  assert.equal(
    parseFloat(await phoneComposer.evaluate((element) => getComputedStyle(element).fontSize)),
    16,
    "the phone input stays 16px when non-empty",
  );
  await phone.getByRole("button", { name: "Open chat sidebar" }).click();
  await mobilePage.getByRole("button", { name: /^Open workspace notifications/ }).click();
  const notifications = mobilePage.getByRole("dialog", { name: "Workspace notifications" });
  await notifications.waitFor();
  await sheet.waitFor({ state: "hidden" });
  assert.equal(await sheet.count(), 0, "the native Sheet closes before opening the inbox");
  await mobilePage.keyboard.press("Escape");
  await notifications.waitFor({ state: "detached" });
  await phone.getByRole("button", { name: "Open chat sidebar" }).click();
  await sheet.waitFor();
  await sheet.getByRole("button", { name: /^Open account menu\./ }).click();
  for (const name of ["Settings", "Shortcuts", "Log out"]) {
    assert.equal(await mobilePage.getByRole("menuitem", { name, exact: true }).count(), 1);
  }
  await mobilePage.keyboard.press("Escape");
  await mobilePage.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  await mobilePage.setViewportSize({ width: 320, height: 800 });
  await mobilePage.waitForFunction(
    (frame) => frame.getBoundingClientRect().width === 320,
    await phone.elementHandle(),
  );
  const phoneBounds = await phone.evaluate((frame) => {
    const box = frame.getBoundingClientRect();
    return {
      width: box.width,
      buttons: [...frame.querySelectorAll("header button")].map((button) => {
        const rect = button.getBoundingClientRect();
        return { left: rect.left - box.left, right: rect.right - box.left };
      }),
    };
  });
  assert.equal(await mobilePage.evaluate(() => window.innerWidth), 320);
  assert.ok(
    phoneBounds.buttons.every(({ left, right }) => left >= 0 && right <= phoneBounds.width),
    "real 320px touch header controls stay inside their frame",
  );
  const chipBounds = await phone
    .locator("[data-composer-tool-tray='todos']")
    .evaluate((element) => element.getBoundingClientRect().toJSON());
  const sendBounds = await phone
    .getByRole("button", { name: "Send", exact: true })
    .evaluate((element) => element.getBoundingClientRect().toJSON());
  const dateBounds = await phone
    .getByRole("button", { name: "Plan dates" })
    .evaluate((element) => element.getBoundingClientRect().toJSON());
  const composerBounds = await phone
    .locator("form[data-agent-composer-surface]")
    .evaluate((element) => element.getBoundingClientRect().toJSON());
  assert.ok(
    chipBounds.right <= sendBounds.left ||
      sendBounds.right <= chipBounds.left ||
      chipBounds.bottom <= sendBounds.top ||
      sendBounds.bottom <= chipBounds.top,
    "the mode strip does not overlap Send at 320px",
  );
  assert.ok(
    (chipBounds.left >= composerBounds.left && chipBounds.right <= composerBounds.right) ||
      (dateBounds.left >= composerBounds.left && dateBounds.right <= composerBounds.right),
    "the mode strip and date control remain inside the 320px shell",
  );
  await phone.screenshot({ path: `${output}/ask-phone-320.png` });
  await mobilePage.setViewportSize({ width: 390, height: 844 });
  await mobilePage.waitForFunction(
    (frame) => frame.getBoundingClientRect().width === 390,
    await phone.elementHandle(),
  );
  await phone.getByRole("button", { name: "New chat", exact: true }).click();
  await phone.locator("[data-synthetic-conversation='new:0']").waitFor();
  await phone
    .getByRole("heading", { name: "What should the next few days hold?", exact: true })
    .waitFor();
  assert.equal(
    await phone.locator("textarea").inputValue(),
    "A",
    "New chat preserves the current tool's unsent draft through the existing callback",
  );
  await phone.screenshot({ path: `${output}/ask-empty-phone.png` });
  await mobileContext.close();

  const tabletContext = await browser.newContext({
    viewport: { width: 768, height: 1024 },
    hasTouch: true,
    deviceScaleFactor: 1,
  });
  const tablet = await tabletContext.newPage();
  await tablet.route(/^https?:\/\//, (route) => route.abort("blockedbyclient"));
  await tablet.goto(review || pathToFileURL(resolve("output/design-review/index.html")).href);
  const tabletAsk = tablet.getByTestId("ask-desktop");
  await tabletAsk.locator("textarea").waitFor();
  await assertSingleComposerSurface(tabletAsk);
  assert.ok(
    (await tabletAsk.locator("[data-agent-composer-strip]").boundingBox()).height >= 44,
    "coarse-pointer tablets keep a 44px composer strip",
  );
  const tabletMode = tabletAsk.getByRole("button", { name: "Choose composer mode" });
  await tabletMode.click();
  const tabletMenu = tablet.getByRole("menu", { name: "Choose composer mode" });
  const tabletModeSheet = tablet.getByRole("dialog", { name: "Agent mode" });
  assert.equal(
    (await tabletMenu.count()) + (await tabletModeSheet.count()),
    1,
    "the tablet opens exactly one responsive mode control",
  );
  await tablet.screenshot({ path: `${output}/ask-tablet.png` });
  await tablet.keyboard.press("Escape");
  await expect(tabletMode).toBeFocused();
  await tablet.keyboard.press("Tab");
  await tablet.keyboard.press("Space");
  const tabletUsage = tablet.getByRole("dialog", { name: /Context window/ });
  await tabletUsage.getByText(/^Plan limits ·/, { exact: false }).waitFor();
  await tablet.keyboard.press("Escape");
  await tabletUsage.waitFor({ state: "detached" });
  await tabletContext.close();

  for (const name of ["ask-phone-320", "ask-empty-phone"]) {
    const width = name === "ask-phone-320" ? 320 : 390;
    const overflow = await page.locator(`[data-testid='${name}']`).evaluate((element) =>
      [...element.querySelectorAll("header, form, .ask-conversation-scroll, button, p, textarea")]
        .filter(
          (node) =>
            node.getBoundingClientRect().width > 0 &&
            node.scrollWidth > node.clientWidth + 1 &&
            getComputedStyle(node).overflowX !== "auto" &&
            getComputedStyle(node).overflowX !== "scroll" &&
            !["BUTTON", "P", "TEXTAREA"].includes(node.tagName),
        )
        .map((node) => ({
          tag: node.tagName,
          class: node.className,
          overflow: node.scrollWidth - node.clientWidth,
        })),
    );
    assert.deepEqual(overflow, [], `${width}px shell has no unintended overflow`);
    assert.ok((await page.locator(`[data-testid='${name}'] form`).boundingBox()).width <= width);
  }

  const file = page.locator("[data-testid='composer-file']");
  await screenshot("composer-file");
  assert.equal(await file.locator("img").count(), 1, "image attachment preview is rendered");
  assert.equal(
    await file.locator("img").evaluate((image) => image.complete && image.naturalWidth > 0),
    true,
    "the supported image thumbnail loads",
  );
  assert.match(
    await file
      .locator("[class*='text-']")
      .allTextContents()
      .then((text) => text.join(" ")),
    /mock-analysis.png/,
  );
  const long = await page.locator("[data-testid='composer-long']").evaluate((element) => ({
    textarea: element.querySelector("textarea").placeholder,
    font: parseFloat(getComputedStyle(element.querySelector("textarea")).fontSize),
    overflow: element.scrollWidth - element.clientWidth,
  }));
  assert.ok(long.overflow <= 1);

  const emptyState = page.locator("[data-testid='ask-empty']");
  const onLong = emptyState.locator("textarea");
  await onLong.fill("A".repeat(3000));
  assert.ok(await onLong.evaluate((element) => element.scrollWidth <= element.clientWidth + 1));
  await screenshot("ask-empty");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await desktop.getByRole("button", { name: "Switch to dark theme", exact: true }).click();
  await page.waitForTimeout(100);
  const reduced = await desktop.locator("[data-composer-beam-effect]").evaluate((element) => ({
    border: getComputedStyle(element).borderColor,
    active: element.hasAttribute("data-active"),
    color: getComputedStyle(element).getPropertyValue("--ask-beam"),
    animation: getComputedStyle(element, "::after").animationName,
  }));
  assert.equal(reduced.active, false);
  assert.equal(reduced.animation, "none");
  assert.match(reduced.border, /oklch|oklab|rgb/);
  assert.match(reduced.color, /oklch\((?:0\.79|79%)\s+0?\.082\s+163\)/);
  await screenshot("ask-writing");
  await screenshot("ask-desktop", "ask-dark-reduced");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const activeBeam = page.locator("[data-testid='beam-writing'] [data-composer-beam-effect]");
  await activeBeam.scrollIntoViewIfNeeded();
  // border-beam rotates an inherited custom property on this element. Its
  // ::after only paints the ring; it does not own the rotation animation.
  await page.waitForFunction(
    (element) => {
      const spin = element
        .getAnimations()
        .find(
          (animation) =>
            animation.animationName.startsWith("beam-spin-") &&
            animation.effect?.target === element,
        );
      return (
        !element.hasAttribute("data-paused") &&
        Number(getComputedStyle(element, "::after").opacity) > 0.5 &&
        spin?.playState === "running" &&
        spin.effect?.getTiming().duration === 4000 &&
        spin.effect?.getTiming().iterations === Infinity
      );
    },
    await activeBeam.elementHandle(),
  );
  const samples = [];
  for (let i = 0; i < 3; i += 1) {
    samples.push(
      await activeBeam.evaluate((element) => ({
        image: getComputedStyle(element, "::after").backgroundImage,
        opacity: getComputedStyle(element, "::after").opacity,
        padding: getComputedStyle(element, "::after").paddingTop,
        duration: element
          .getAnimations()
          .find((animation) => animation.animationName.startsWith("beam-spin-"))
          ?.effect?.getTiming().duration,
        isolation: getComputedStyle(element).isolation,
      })),
    );
    await page.waitForTimeout(400);
  }
  for (const sample of samples) {
    assert.match(sample.image, /conic-gradient/);
    assert.ok(Number(sample.opacity) > 0.5);
    assert.equal(sample.duration, 4000);
    assert.equal(sample.isolation, "isolate", "the active ring retains its compositing isolation");
  }
  const readSpinClocks = () =>
    activeBeam.evaluate((element) =>
      element
        .getAnimations()
        .filter(
          (animation) =>
            animation.animationName.startsWith("beam-spin-") &&
            animation.effect?.target === element,
        )
        .map((animation) => ({
          name: animation.animationName,
          state: animation.playState,
          time: Number(animation.currentTime),
        })),
    );
  const clocksBefore = await readSpinClocks();
  await page.waitForTimeout(400);
  const clocksAfter = await readSpinClocks();
  assert.ok(clocksBefore.length > 0);
  assert.equal(clocksAfter.length, clocksBefore.length);
  assert.ok(
    clocksBefore.every((before) => {
      const after = clocksAfter.find((clock) => clock.name === before.name);
      return before.state === "running" && after?.state === "running" && after.time > before.time;
    }),
    `the real green beam's infinite spin keeps running and advances its own clock: ${JSON.stringify({ before: clocksBefore, after: clocksAfter })}`,
  );
  assert.ok(samples.every((sample) => sample.padding === "1.5px"));

  const pixelMeasurements = {};
  for (const theme of ["dark", "light"]) {
    if (theme === "light") {
      await desktop.getByRole("button", { name: "Switch to light theme", exact: true }).click();
      // The miniature writing composer has no shell footer of its own; use the
      // real workspace theme control, then bring the ring back into view.
      await activeBeam.scrollIntoViewIfNeeded();
      await page.waitForFunction(
        (element) => {
          // Computed custom properties may serialize decimals as percentages.
          // Compare parsed channels rather than one browser's source spelling.
          const channels = getComputedStyle(element)
            .getPropertyValue("--ask-beam")
            .trim()
            .match(/^oklch\(\s*([\d.]+)(%)?\s+([\d.]+)(%)?\s+([\d.]+)(?:deg)?\s*\)$/);
          if (!channels) return false;
          const lightness = Number(channels[1]) / (channels[2] ? 100 : 1);
          const chroma = Number(channels[3]) * (channels[4] ? 0.004 : 1);
          const hue = Number(channels[5]);
          return (
            Math.abs(lightness - 0.405) < 0.0001 && Math.abs(chroma - 0.078) < 0.0001 && hue === 165
          );
        },
        await activeBeam.elementHandle(),
      );
    }
    const png = await activeBeam.screenshot({ path: `${output}/ask-beam-${theme}.png` });
    const measurement = await page.evaluate(async (base64) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, image.width, image.height).data;
      let greenPixels = 0;
      for (let index = 0; index < pixels.length; index += 4) {
        if (
          pixels[index + 3] > 0 &&
          pixels[index + 1] > pixels[index] + 8 &&
          pixels[index + 1] > pixels[index + 2] + 8
        ) {
          greenPixels += 1;
        }
      }
      return { width: image.width, height: image.height, greenPixels };
    }, png.toString("base64"));
    assert.ok(
      measurement.greenPixels > 0,
      `the ${theme} ring visibly paints green pixels rather than a merely computed gradient`,
    );
    pixelMeasurements[theme] = measurement;
  }
  await writeFile(
    `${output}/ask-beam-metrics.json`,
    `${JSON.stringify(
      {
        source: "Synthetic Ask browser captures",
        greenPixelRule: "alpha > 0, green > red + 8, and green > blue + 8",
        themes: pixelMeasurements,
      },
      null,
      2,
    )}\n`,
  );
  await page.locator("[data-testid='beam-writing']").scrollIntoViewIfNeeded();
  await page
    .locator("[data-testid='beam-writing']")
    .screenshot({ path: `${output}/ask-beam-context.png` });
  const streaming = page.getByTestId("ask-writing");
  await streaming.getByRole("button", { name: "Stop", exact: true }).click();
  assert.equal(await streaming.getByRole("button", { name: "Stop", exact: true }).count(), 0);
  await page.waitForTimeout(100);
  const fading = await streaming.locator("[data-composer-beam-effect]").evaluate((element) => ({
    active: element.hasAttribute("data-active"),
    fading: element.hasAttribute("data-fading"),
  }));
  assert.equal(fading.active, false, "Stopping removes beam activation");
  await page.waitForTimeout(500);
  assert.equal(
    await streaming
      .locator("[data-composer-beam-effect]")
      .evaluate((element) => element.hasAttribute("data-fading")),
    false,
    "the beam's existing fade clears without trapping streaming state",
  );
  await streaming.locator("form").screenshot({ path: `${output}/ask-beam-stopped.png` });
  assert.match(
    await streaming.locator("[data-synthetic-events]").getAttribute("data-synthetic-events"),
    /stop/,
  );
  assert.deepEqual(
    errors,
    [],
    `Ask review has no console errors or runtime exceptions: ${errors.join("; ")}`,
  );
  await context.close();
  console.log(
    "PASS Ask real-shell light/dark, reduced-motion, 320/390px, sidebar, history, keyboard editing, commands, account and beam checks",
  );
}

if (import.meta.url === new URL(process.argv[1], "file:").href) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    headless: true,
    args: ["--no-sandbox"],
  });
  try {
    await reviewAsk(browser, null, "output/design-review");
  } finally {
    await browser.close();
  }
}

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const directory = "output/notebook-studio";
const html = await readFile(`${directory}/index.html`, "utf8");
const executablePath =
  process.argv[2] ?? (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
const browser = await chromium.launch(executablePath ? { executablePath } : {});
const issues = [];
const layouts = [];
async function mount(width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width < 768,
    reducedMotion: width < 768 ? "reduce" : "no-preference",
  });
  page.setDefaultTimeout(5500);
  page.on("pageerror", (error) => issues.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") issues.push(message.text().slice(0, 210));
  });
  await page.route(/^https?:/, (route) => {
    issues.push("Network request");
    return route.abort();
  });
  await page.setContent(
    '<body style="margin:0"><iframe sandbox="allow-scripts" style="width:100%;height:100%;border:0"></iframe></body>',
  );
  await page.locator("iframe").evaluate((element, source) => {
    element.srcdoc = source;
  }, html);
  const frame = page.frameLocator("iframe");
  await frame.locator(".studio").waitFor();
  await frame.locator("body").evaluate(async () => {
    await document.fonts.ready;
  });
  return { page, frame };
}

const button = (frame, name) => frame.getByRole("button", { name, exact: true }).first();
async function navigate(page, frame, view) {
  const mobile = page.viewportSize().width < 768;
  let openedNavigation = false;
  let link = frame.locator('a[data-journal-view="' + view + '"]:visible').last();
  if ((await link.count()) === 0) {
    openedNavigation = true;
    const open = button(frame, "Open navigation");
    if (mobile) await open.tap();
    else await open.click();
  }
  link = frame.locator('a[data-journal-view="' + view + '"]:visible').last();
  if (mobile) await link.tap();
  else {
    await link.focus();
    await link.press("Enter");
  }
  await frame
    .locator(
      '[data-view="' +
        view +
        '"] .' +
        {
          today: "writer",
          overview: "studio",
          insights: "insights",
          letters: "postbox",
          timeline: "trail",
        }[view],
    )
    .waitFor();
  if (openedNavigation) await frame.locator("[role=dialog]:visible").waitFor({ state: "hidden" });
  await page.waitForTimeout(160);
}
async function layout(width, height) {
  const { page, frame } = await mount(width, height);
  for (const mode of ["light", "dark"]) {
    if (mode === "dark") {
      await button(frame, "Switch to dark theme").click();
      await page.waitForTimeout(850);
    }
    for (const view of ["overview", "today", "timeline", "insights", "letters"]) {
      if (mode !== "light" || view !== "overview") await navigate(page, frame, view);
      if (view === "today") {
        await frame.locator(".markdown textarea").waitFor();
        const top = (await frame.locator(".markdown textarea").boundingBox()).y;
        assert.ok(top < height / 3 + 8, width + "px, editor at " + top);
        if (width === 390) {
          const assertToolFits = async (name) => {
            const overflow = await frame.locator(".journal-tool").evaluate((element) => ({
              horizontal: element.scrollWidth - element.clientWidth,
              viewport: element.getBoundingClientRect().right > window.innerWidth + 1,
            }));
            assert.ok(overflow.horizontal <= 1, name + " overflows horizontally");
            assert.equal(overflow.viewport, false, name + " escapes the viewport");
            await page.screenshot({
              path: `${directory}/today-${name}-390-${mode}.png`,
            });
          };
          await frame.locator(".checkin-trigger").tap();
          await frame.getByRole("dialog", { name: "Daily check-in" }).waitFor();
          await assertToolFits("checkin");
          await page.keyboard.press("Escape");
          await frame.getByRole("dialog", { name: "Daily check-in" }).waitFor({ state: "hidden" });
          await button(frame, "Templates").tap();
          const templateDialog = frame.getByRole("dialog", { name: "Templates" });
          await templateDialog.getByRole("button", { name: /Daily reflection/ }).tap();
          await templateDialog.locator(".template-preview").waitFor();
          await assertToolFits("templates");
          await page.keyboard.press("Escape");
          await templateDialog.waitFor({ state: "hidden" });
          await frame
            .getByRole("button", { name: /Edit tags|Add tags/ })
            .first()
            .tap();
          await frame.locator(".journal-tool.tags-editor").waitFor();
          await assertToolFits("tags");
          await page.keyboard.press("Escape");
          await frame.getByRole("dialog", { name: "Entry tags" }).waitFor({ state: "hidden" });
        }
      }
      const overflow = await frame
        .locator(".journal-scroll")
        .evaluate((element) => element.scrollWidth - element.clientWidth);
      assert.ok(overflow <= 1, view + " at " + width + " overflows by " + overflow);
      layouts.push({ width, mode, view, overflow });
      if (width === 1440 || width === 390)
        await page.screenshot({ path: directory + "/" + view + "-" + width + "-" + mode + ".png" });
    }
  }
  await page.close();
}
async function exercise() {
  const { page, frame } = await mount(1280, 900);
  const click = async (name) => button(frame, name).click();
  const close = async () => {
    await page.keyboard.press("Escape");
    await frame.getByRole("dialog").waitFor({ state: "hidden" });
  };
  const go = async (view) => navigate(page, frame, view);
  const title = frame.locator(".page-name");
  const editor = frame.locator(".markdown textarea");
  await go("today");
  await editor.waitFor();
  await editor.evaluate((node) => node.setAttribute("data-original", "true"));
  await editor.fill("A long line of text\n".repeat(40));
  await editor.evaluate((node) => node.setSelectionRange(0, 1));
  await click("Bold");
  assert.ok((await editor.inputValue()).startsWith("**A**"));
  for (const font of ["reading", "mono", "sans"]) {
    await frame.getByLabel("Reading typeface").selectOption(font);
    await page.waitForTimeout(90);
    const metrics = await frame
      .locator(".markdown [role=toolbar]+div")
      .evaluate((host) => [
        getComputedStyle(host).backgroundSize,
        getComputedStyle(host.querySelector("textarea")).lineHeight,
        getComputedStyle(host.querySelector(".overtype-preview")).lineHeight,
      ]);
    assert.ok(Math.abs(parseFloat(metrics[0].split(" ")[1]) - parseFloat(metrics[1])) < 0.01);
    assert.equal(metrics[1], metrics[2]);
  }
  await click("Focus mode");
  await frame.locator(".journal-scroll").evaluate((element) => (element.scrollTop = 350));
  await page.keyboard.press("Escape");
  await click("Markdown source");
  await click("Markdown source");
  await go("insights");
  await click("90 days");
  await frame.locator(".trend button").nth(89).waitFor();
  await click("30 days");
  assert.equal(await frame.locator(".trend button").count(), 30);
  await go("today");
  assert.equal(await editor.getAttribute("data-original"), "true");
  await click("Previous day");
  await title.waitFor();
  await click("Previous day");
  await frame.getByRole("button", { name: "Edit response" }).click();
  assert.equal(
    await frame.getByRole("textbox", { name: "Reflection" }).inputValue(),
    "I kept trying.",
  );
  await click("Done");
  await go("today");
  const suggestion = frame.locator(".reflection-question");
  const firstQuestion = await suggestion.innerText();
  await click("Try another");
  await suggestion.filter({ hasNotText: firstQuestion }).waitFor();
  await click("Write about this");
  const reflection = frame.getByRole("textbox", { name: "Reflection" });
  await reflection.waitFor();
  assert.equal(await reflection.evaluate((element) => document.activeElement === element), true);
  await reflection.fill("A new reflection");
  await click("Done");
  assert.equal(
    await frame.locator(".reflection-summary blockquote").innerText(),
    "A new reflection",
  );

  await click("Templates");
  const templateDialog = frame.getByRole("dialog", { name: "Templates" });
  await templateDialog.locator(".template-preview").waitFor();
  const beforeTemplate = await editor.inputValue();
  assert.equal(await editor.inputValue(), beforeTemplate);
  await button(templateDialog, "Append to page").click();
  await templateDialog.waitFor({ state: "hidden" });
  assert.match(await editor.inputValue(), /What happened today/);
  await frame.locator('.markdown textarea[aria-label="Journal entry"]:focus').waitFor();
  await click("Undo");
  await page.waitForTimeout(60);
  assert.equal(await editor.inputValue(), beforeTemplate);

  await frame.locator(".checkin-trigger").click();
  const checkin = frame.getByRole("dialog", { name: "Daily check-in" });
  const moodGrid = checkin.locator(".faces");
  await moodGrid.locator("label").nth(1).click();
  await checkin.locator(".checkin-group").first().getByRole("button", { name: "Clear" }).click();
  assert.equal(await moodGrid.locator("input:checked").count(), 0);
  await moodGrid.locator("label").first().click();
  await checkin.locator(".rating-grid button").nth(9).click();
  assert.equal(await checkin.locator(".rating-grid button[aria-checked=true]").innerText(), "9");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await checkin.locator(".rating-grid button[aria-checked=true]").innerText(), "8");
  await checkin.getByRole("radio", { name: "Steady", exact: true }).click();
  await checkin
    .locator(".checkin-sleep")
    .getByRole("button", { name: "Clear", exact: true })
    .click();
  await button(checkin, "Add sleep").click();
  await checkin.locator(".stepper-line").waitFor();
  await button(checkin, "Close").click();
  await checkin.waitFor({ state: "hidden" });

  await frame.getByRole("button", { name: /Edit tags/ }).click();
  const tags = frame.locator(".journal-tag-popover");
  const tagInput = tags.getByRole("combobox", { name: "Entry tags" });
  await tagInput.fill("daily-note");
  await tagInput.press("Enter");
  await button(tags, "Update tags").click();
  await tags.waitFor({ state: "hidden" });
  assert.match(await frame.locator(".writer-foot").innerText(), /daily-note/);
  assert.equal(await editor.inputValue(), beforeTemplate);
  const pendingSave = button(frame, "Save now");
  if (await pendingSave.isVisible()) await pendingSave.click();
  await button(frame, "Saved").waitFor();
  await frame.getByRole("button", { name: /Edit tags/ }).click();
  const duplicateTags = frame.locator(".journal-tag-popover");
  const duplicateInput = duplicateTags.getByRole("combobox", { name: "Entry tags" });
  await duplicateInput.fill("SMALL WINS");
  await duplicateInput.press("Enter");
  assert.equal(await button(duplicateTags, "Update tags").isDisabled(), true);
  await duplicateTags.getByRole("alert").waitFor();
  await button(duplicateTags, "Cancel").click();
  await duplicateTags.waitFor({ state: "hidden" });
  assert.match(await frame.locator(".writer-foot").innerText(), /#small wins.*#daily-note/);
  for (const scenario of ["Error", "Conflict"]) {
    await click("Preview settings");
    await frame.getByLabel("Next save").selectOption(scenario);
    await click("Done");
    await frame.getByRole("dialog").waitFor({ state: "hidden" });
    await title.fill("Recover " + scenario);
    await click("Save now");
    if (scenario === "Error") await click("Retry save");
    else {
      await click("Resolve conflict");
      await click("Replace saved version with my draft");
    }
    await button(frame, "Saved").waitFor();
    assert.equal(await title.inputValue(), "Recover " + scenario);
  }
  await go("timeline");
  assert.equal(await frame.locator(".excerpt").count(), 0);
  await frame.locator('[aria-label^="Reveal excerpt"]').first().click();
  await frame.locator(".excerpt").waitFor();
  await frame.getByLabel("Search entries").fill("small wins");
  await frame.getByLabel("Filter by collection").selectOption("personal");
  await frame.getByLabel("Filter by mood").selectOption("happy");
  await frame.getByLabel("Filter by tag").fill("small wins");
  await page.waitForTimeout(560);
  assert.ok((await frame.locator(".memory").count()) > 0);
  await frame.locator(".memory-row button").first().click();
  await title.waitFor();
  await go("timeline");
  assert.equal(await frame.getByLabel("Filter by tag").inputValue(), "small wins");
  await click("Reset filters");
  await click("Load more");
  await frame.locator(".memory").nth(21).waitFor();
  const area = frame.locator(".journal-scroll");
  await area.evaluate((element) => (element.scrollTop = 540));
  await frame.locator(".memory-row button:first-child").nth(7).click();
  await title.waitFor();
  await go("timeline");
  assert.equal(await area.evaluate((element) => element.scrollTop), 540);
  assert.ok((await frame.locator(".memory").count()) > 20);
  await go("letters");
  assert.equal(await frame.locator(".sealed button").count(), 0);
  assert.equal(await frame.getByText("17 days left").count(), 1);
  await click("Open letter");
  await frame.locator(".stationery").waitFor();
  await close();
  await click("Write a letter");
  await frame.locator("textarea.stationery").fill("An unfinished letter");
  await close();
  await go("overview");
  await go("letters");
  await click("Continue letter");
  assert.equal(await frame.locator("textarea.stationery").inputValue(), "An unfinished letter");
  await click("Seal letter");
  await click("Confirm seal");
  await frame.locator(".sealed").nth(2).waitFor();
  await go("overview");
  await click("New collection");
  await frame.getByLabel("Collection name").fill("Sketchbook");
  await click("Save collection");
  await frame.locator(".cover[aria-pressed=true]").filter({ hasText: "Sketchbook" }).waitFor();
  await frame.locator(".book-select").click();
  await frame
    .locator(".book-row")
    .filter({ hasText: "Sketchbook" })
    .getByRole("button", { name: "Archive", exact: true })
    .click();
  await frame.locator(".book-select").filter({ hasText: "Personal" }).waitFor();
  await frame.locator(".book-select").click();
  await click("Restore");
  await page.waitForTimeout(160);
  await close();
  for (const palette of ["lime", "graphite", "blue", "violet", "rose", "terracotta"]) {
    await click("Preview settings");
    await frame.getByLabel("Theme palette").selectOption(palette);
    await click("Done");
    assert.equal(await frame.locator("html").getAttribute("data-theme"), palette);
    assert.ok((await frame.locator(".cover").count()) >= 3);
  }
  await click("Preview settings");
  await click("Empty");
  await button(frame, "New entry").waitFor();
  await click("New entry");
  await title.waitFor();
  assert.equal(await title.inputValue(), "");
  await page.close();
  const mobile = await mount(320, 640);
  await navigate(mobile.page, mobile.frame, "timeline");
  await button(mobile.frame, "Filters").tap();
  await mobile.frame
    .getByRole("dialog", { name: "Filter entries" })
    .getByLabel("Filter by mood")
    .selectOption("happy");
  await button(mobile.frame, "Show results").tap();
  await button(mobile.frame, "Remove Happy").waitFor();
  await mobile.page.close();
}
try {
  await exercise();
  console.log("Checked interactive flows");
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [768, 1024],
    [1280, 840],
    [1440, 1024],
  ]) {
    await layout(width, height);
    console.log("Checked", width);
  }
  assert.deepEqual(issues, []);
  await writeFile(directory + "/checks.json", JSON.stringify(layouts, null, 2));
} finally {
  await browser.close();
}

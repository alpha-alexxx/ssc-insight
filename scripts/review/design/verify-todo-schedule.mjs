import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import AxeBuilder from "@axe-core/playwright";

const preview = pathToFileURL(resolve("output/design-review/index.html")).href;
const output = "output/ask-schedule";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
const observations = [];

try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    timezoneId: "Asia/Kolkata",
  });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  await page.goto(preview, { waitUntil: "load" });
  const review = page.locator("[data-todo-schedule-review]");
  await review.scrollIntoViewIfNeeded();
  const result = review.locator("[data-todo-schedule-value]");
  const trigger = () =>
    review.getByRole("button", { name: /^(Schedule task|Change task schedule)/ });
  const dialog = () => page.getByRole("dialog", { name: "Schedule task", exact: true });
  const value = async () => (await result.textContent()).replace(/\s+/g, " ").trim();

  assert.equal(await value(), "No dates applied");
  await trigger().click();
  await dialog().waitFor({ state: "visible" });
  const apply = dialog().getByRole("button", { name: "Apply", exact: true });
  assert.equal(await apply.isDisabled(), true, "an incomplete range cannot be applied");
  assert.equal(await dialog().getByText("Start date", { exact: true }).isVisible(), true);
  assert.equal(await dialog().getByText("Due date", { exact: true }).isVisible(), true);
  assert.equal(await dialog().getByText("Not set", { exact: true }).count(), 2);
  await page.screenshot({ path: `${output}/empty-light.png` });
  await page.getByRole("heading", { level: 1 }).click();
  await dialog().waitFor({ state: "detached" });
  assert.equal(await value(), "No dates applied", "outside dismissal does not commit");

  await trigger().click();
  await dialog().getByRole("button", { name: "Next 7 days", exact: true }).click();
  assert.equal(await apply.isEnabled(), true, "a complete preset is ready");
  await apply.click();
  await dialog().waitFor({ state: "detached" });
  const first = await value();
  const commit = /(\d{4}-\d{2}-\d{2}) – (\d{4}-\d{2}-\d{2})/.exec(first);
  assert.ok(commit, `the preset applies actual dates, received ${first}`);
  const rangeDays =
    (Date.parse(`${commit[2]}T00:00:00Z`) - Date.parse(`${commit[1]}T00:00:00Z`)) / 86400000 + 1;
  assert.equal(rangeDays, 7);
  assert.equal(await trigger().getAttribute("aria-expanded"), "false");
  assert.equal(
    await trigger().evaluate((element) => element === document.activeElement),
    true,
    "Apply restores trigger focus",
  );
  await page.screenshot({ path: `${output}/applied-light.png` });

  await trigger().click();
  await dialog().getByRole("button", { name: "Next 14 days", exact: true }).click();
  await dialog().getByRole("button", { name: "Cancel", exact: true }).click();
  await dialog().waitFor({ state: "detached" });
  assert.equal(await value(), first, "Cancel preserves the committed range");
  assert.equal(await trigger().evaluate((element) => element === document.activeElement), true);

  await trigger().focus();
  await page.keyboard.press("Enter");
  await dialog().waitFor({ state: "visible" });
  assert.equal(
    await dialog().evaluate((element) => element.contains(document.activeElement)),
    true,
    "the dialog moves focus inside",
  );
  await dialog().getByRole("button", { name: "Next 30 days", exact: true }).click();
  await page.keyboard.press("Escape");
  await dialog().waitFor({ state: "detached" });
  assert.equal(await value(), first, "Escape preserves the committed range");
  await page.waitForFunction(() =>
    document.activeElement?.getAttribute("aria-label")?.startsWith("Change task schedule"),
  );
  assert.equal(
    await trigger().evaluate((element) => element === document.activeElement),
    true,
    "Escape restores trigger focus",
  );

  await trigger().click();
  await dialog().getByRole("button", { name: "Today", exact: true }).click();
  await dialog().getByRole("button", { name: "Close schedule", exact: true }).click();
  await dialog().waitFor({ state: "detached" });
  assert.equal(await value(), first, "Close preserves the committed range");

  const grid = async () => {
    await trigger().click();
    const focused = dialog().locator('[role="gridcell"][tabindex="0"]');
    assert.equal(
      await focused.evaluate((element) => element === document.activeElement),
      true,
      "the keyboard can enter the calendar grid",
    );
    const before = await focused.getAttribute("aria-label");
    await page.keyboard.press("ArrowRight");
    const after = await dialog().locator('[role="gridcell"]:focus').getAttribute("aria-label");
    assert.notEqual(after, before, "arrow navigation moves dates");
    await page.keyboard.press("Enter");
    assert.equal(
      await dialog().getByRole("button", { name: "Apply", exact: true }).isEnabled(),
      true,
    );
    const exposed = await dialog().evaluate(
      (element) =>
        [...element.querySelectorAll("button")].filter((button) => button.tabIndex >= 0).length,
    );
    assert.ok(exposed > 0);
    await page.keyboard.press("Escape");
  };
  await grid();
  await dialog().waitFor({ state: "detached" });

  await trigger().click();
  await dialog().waitFor({ state: "visible" });
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.equal(
    width,
    1440 - (await page.evaluate(() => innerWidth - document.documentElement.clientWidth)),
  );
  assert.equal(
    await dialog()
      .getByRole("link", { name: /Reminders/ })
      .count(),
    0,
    "the schedule has no settings-reminder strip",
  );
  assert.equal(
    await dialog()
      .getByText(/In-app only/)
      .count(),
    0,
  );
  assert.ok(await dialog().getByRole("button", { name: "Next 7 days", exact: true }).isVisible());
  await dialog().getByRole("button", { name: "Cancel", exact: true }).click();
  await dialog().waitFor({ state: "detached" });
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2b", "wcag21aa"])
    .analyze();
  assert.deepEqual(errors, []);
  assert.deepEqual(
    requests.filter((url) => /\/api\//.test(url)),
    [],
    "the popup causes no API writes or generation",
  );
  observations.push({
    assertions:
      "Apply, incomplete ranges, Cancel, outside, close, Escape, focus, grid keyboard, compact dates, no reminder strip, errors and no API requests",
    first,
    violations: accessibility.violations.map(({ id, impact, nodes }) => ({
      id,
      impact,
      targets: nodes.map((node) => node.target),
    })),
  });
  await context.close();

  for (const spec of [
    { width: 320, height: 740, theme: "rose", dark: false, touch: true },
    { width: 390, height: 844, theme: "violet", dark: true, touch: true },
    { width: 768, height: 1024, theme: "blue", dark: false, touch: false },
    { width: 1440, height: 1100, theme: "terracotta", dark: true, touch: false },
  ]) {
    const responsive = await browser.newContext({
      viewport: { width: spec.width, height: spec.height },
      hasTouch: spec.touch,
      isMobile: spec.touch,
      timezoneId: "Asia/Kolkata",
      reducedMotion: "reduce",
    });
    const responsivePage = await responsive.newPage();
    const responsiveErrors = [];
    responsivePage.on("pageerror", (error) => responsiveErrors.push(error.message));
    await responsivePage.goto(preview);
    await responsivePage.evaluate(({ theme, dark }) => {
      const surface = document.querySelector("[data-interaction-surface]");
      surface.setAttribute("data-theme", theme);
      surface.classList.toggle("dark", dark);
    }, spec);
    const responsiveReview = responsivePage.locator("[data-todo-schedule-review]");
    await responsiveReview.scrollIntoViewIfNeeded();
    await responsiveReview.getByRole("button", { name: "Schedule task", exact: true }).click();
    const responsiveDialog = responsivePage.getByRole("dialog", {
      name: "Schedule task",
      exact: true,
    });
    await responsiveDialog.waitFor({ state: "visible" });
    const bounds = await responsiveDialog.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.y >= 0, `${spec.width}px dialog stays in the viewport`);
    assert.ok(bounds.x + bounds.width <= spec.width, `${spec.width}px dialog fits horizontally`);
    assert.ok(bounds.y + bounds.height <= spec.height, `${spec.width}px dialog fits vertically`);
    await responsiveDialog.getByRole("button", { name: "Next 7 days", exact: true }).click();
    assert.ok(
      await responsiveDialog.evaluate((element) =>
        [...element.querySelectorAll("[class*='truncate']")].some((date) =>
          /\d{1,2} [A-Z][a-z]{2}/.test(date.textContent),
        ),
      ),
      "the date readouts contain actual compact dates",
    );
    await responsiveDialog.screenshot({
      path: `${output}/${spec.width}-${spec.theme}-dialog-${spec.dark ? "dark" : "light"}.png`,
    });
    assert.equal(
      await responsivePage.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    if (spec.touch) {
      const targets = await responsiveDialog
        .getByRole("button", { name: /^(Cancel|Apply|Close schedule)$/ })
        .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().height));
      assert.ok(
        targets.every((height) => height >= 44),
        `schedule actions have 44px coarse targets: ${targets.join(",")}`,
      );
      const accessibility = await new AxeBuilder({ page: responsivePage })
        .withTags(["wcag2a", "wcag2b", "wcag21aa"])
        .analyze();
      observations.push({
        viewport: spec.width,
        dark: spec.dark,
        theme: spec.theme,
        violations: accessibility.violations.map(({ id, impact, nodes }) => ({
          id,
          impact,
          targets: nodes.map((node) => node.target),
        })),
      });
    }
    await responsiveDialog.getByRole("button", { name: "Apply", exact: true }).click();
    await responsiveDialog.waitFor({ state: "detached" });
    const chip = await responsiveReview
      .getByRole("button", { name: /Change task schedule/ })
      .boundingBox();
    assert.ok(chip.height >= 32, `applied trigger stays at least 32px high: ${chip.height}`);
    if (spec.touch) {
      assert.ok(chip.height >= 44, `applied trigger has a 44px coarse target: ${chip.height}`);
    }
    assert.ok(chip.x + chip.width <= spec.width);
    await responsiveReview.scrollIntoViewIfNeeded();
    await responsivePage.locator("[data-todo-schedule-review]").screenshot({
      path: `${output}/${spec.width}-${spec.theme}-${spec.dark ? "dark" : "light"}.png`,
    });
    assert.deepEqual(responsiveErrors, []);
    observations.push({
      viewport: spec.width,
      theme: spec.theme,
      dark: spec.dark,
      bounds,
      chip: { width: chip.width, height: chip.height },
    });
    await responsive.close();
  }
  const { writeFile } = await import("node:fs/promises");
  await writeFile(`${output}/observations.json`, JSON.stringify(observations, null, 2));
  console.log(JSON.stringify(observations, null, 2));
} finally {
  await browser.close();
}

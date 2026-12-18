import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator } from "@playwright/test";

test.beforeEach(async ({ request }) => {
  const reset = await request.post("/api/journal/reset", { data: { execute: true } });
  expect(reset.ok()).toBe(true);
});

test.afterEach(async ({ request }) => {
  await request.post("/api/journal/reset", { data: { execute: true } });
});

test("Today keeps check-in, tags, templates, and reflection with the page", async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);
  const setup = await request.put("/api/settings", {
    data: {
      activeExamId: "cgl",
      activeTierId: "tier2",
      enabledTiers: ["cgl:tier2"],
    },
  });
  expect(setup.ok()).toBe(true);

  const press = (locator: Locator) =>
    locator.evaluate((element) => (element as HTMLElement).click());

  await page.goto("/journal?view=today", { waitUntil: "domcontentloaded" });
  await page.locator(".writer:visible").waitFor();

  await press(page.locator(".checkin-trigger"));
  const checkin = page.getByRole("dialog", { name: "Daily check-in" });
  await checkin.locator(".faces label").filter({ hasText: "Calm" }).click();
  await checkin.locator(".rating-grid button").filter({ hasText: /^7$/ }).click();
  await checkin.getByRole("radio", { name: "Steady", exact: true }).click();
  await checkin.getByRole("button", { name: "Add sleep", exact: true }).click();
  await checkin.getByRole("button", { name: "Rest", exact: true }).click();
  await checkin.getByLabel("One thing you appreciated").fill("A quiet walk");
  await expect(checkin.locator(".journal-sheet-footer").getByRole("status")).toContainText(
    "Saved automatically",
  );
  const accessibility = await new AxeBuilder({ page })
    .include(".journal-tool")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(accessibility.violations).toEqual([]);
  const checkinScroller = checkin.locator(".journal-tool").locator("..");
  await expect(checkinScroller).toHaveCSS("overflow-y", "auto");
  expect(
    await checkinScroller.evaluate((element) => element.scrollHeight > element.clientHeight),
  ).toBe(true);
  const closeCheckin = checkin
    .locator(".journal-sheet-footer")
    .getByRole("button", { name: "Close", exact: true });
  await expect(closeCheckin).toBeInViewport();
  await closeCheckin.click();

  await page.reload();
  await page.locator(".writer:visible").waitFor();
  await expect(page.locator(".checkin-trigger:visible")).toContainText(
    "Calm · 7/10 · steady energy · 7h",
  );

  await press(page.locator(".writer-foot:visible").getByRole("button", { name: /Add tags/ }));
  const tags = page.locator(".journal-tag-popover");
  await press(tags.getByRole("option", { name: "Study", exact: true }));
  const tagInput = tags.getByRole("combobox", { name: "Entry tags" });
  await tagInput.fill("Playwright note");
  await tagInput.press("Enter");
  await press(tags.getByRole("button", { name: "Update tags", exact: true }));
  await expect(page.locator(".writer-foot:visible")).toContainText("#Study #Playwright note");
  await expect(page.locator(".writer-head:visible").getByRole("status")).toHaveText("Saved", {
    timeout: 10_000,
  });

  await page.reload();
  await page.locator(".writer:visible").waitFor();
  await expect(page.locator(".writer-foot:visible")).toContainText("#Study #Playwright note");

  const editor = page.locator('.markdown textarea[aria-label="Journal entry"]:visible');
  const beforeTemplate = await editor.inputValue();
  await press(page.getByRole("button", { name: "Templates", exact: true }));
  const templates = page.getByRole("dialog", { name: "Templates" });
  await expect(templates.locator(".template-preview")).toContainText("What happened today?");
  await press(templates.locator(".journal-tool-actions button").last());
  await expect(editor).toHaveValue(/What happened today/);
  await expect(editor).toBeFocused();
  await press(page.getByRole("button", { name: "Undo", exact: true }));
  await expect(editor).toHaveValue(beforeTemplate);

  await press(
    page.locator(".writer-foot:visible").getByRole("button", { name: "Reflection", exact: true }),
  );
  await press(page.getByRole("button", { name: "Write about this", exact: true }));
  const reflection = page.getByRole("textbox", { name: "Reflection" });
  await expect(reflection).toBeFocused();
  await reflection.fill("I noticed how much calmer I felt after walking.");
  await press(page.getByRole("button", { name: "Done", exact: true }));
  await expect(page.locator(".writer-head:visible").getByRole("status")).toHaveText("Saved", {
    timeout: 10_000,
  });

  await page.reload();
  await page.locator(".writer:visible").waitFor();
  await expect(page.locator(".reflection-summary blockquote:visible")).toHaveText(
    "I noticed how much calmer I felt after walking.",
  );
});

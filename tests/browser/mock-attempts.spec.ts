import { expect, test, type Page } from "@playwright/test";

const completeForm = async (page: Page, name: string) => {
  const nameField = page.getByPlaceholder("e.g. SSC CGL — Mock 12");
  await nameField.fill(name);
  await page.getByRole("button", { name: "Select platform" }).click();
  await page.getByRole("option", { name: "Testbook" }).click();
  for (let step = 0; step < 3; step += 1) {
    await page.getByRole("button", { name: /Continue/ }).click();
  }
  await page.getByRole("button", { name: /Save mock/ }).click();
};

test("a saved mock can be corrected and appears with its new name", async ({ page, request }) => {
  const setup = await request.put("/api/settings", {
    data: {
      activeExamId: "cgl",
      activeTierId: "tier2",
      enabledTiers: ["cgl:tier2"],
    },
  });
  expect(setup.ok()).toBe(true);

  const originalName = `Browser proof ${Date.now()}`;
  let savedId = "";
  try {
    await page.goto("/add", { waitUntil: "networkidle" });
    const createResponse = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/mock-attempts",
    );
    await completeForm(page, originalName);
    const created = await createResponse;
    expect(created.status()).toBe(201);
    savedId = ((await created.json()) as { data: { id: string } }).data.id;

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(originalName, { exact: true })).toBeVisible();

    await page.goto(`/add?id=${savedId}`, { waitUntil: "networkidle" });
    const nameField = page.getByPlaceholder("e.g. SSC CGL — Mock 12");
    await expect(nameField).toHaveValue(originalName);
    await nameField.fill(`${originalName} corrected`);
    const replaceResponse = page.waitForResponse(
      (response) =>
        response.request().method() === "PUT" &&
        new URL(response.url()).pathname === `/api/mock-attempts/${savedId}`,
    );
    for (let step = 0; step < 3; step += 1) {
      await page.getByRole("button", { name: /Continue/ }).click();
    }
    await page.getByRole("button", { name: /Update mock/ }).click();
    expect((await replaceResponse).status()).toBe(200);

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(`${originalName} corrected`, { exact: true })).toBeVisible();
  } finally {
    if (savedId) {
      await request.delete(`/api/mock-attempts/${savedId}`, { data: {} });
    }
  }
});

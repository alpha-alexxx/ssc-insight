import assert from "node:assert/strict";

export async function verifyGravity({ page, widths, shot, jump, settle }) {
  const moon = page.locator(".moon");
  const tooltip = page.getByRole("tooltip");
  const positions = () =>
    moon.evaluateAll((items) =>
      items.map((item) => {
        const { left, top } = item.getBoundingClientRect();
        return [left, top];
      }),
    );
  const clock = () =>
    page.locator(".world canvas").evaluate((canvas) => {
      const context = canvas.getContext("webgl2");
      const program = context.getParameter(context.CURRENT_PROGRAM);
      return context.getUniform(program, context.getUniformLocation(program, "seconds"));
    });
  const center = async (index) => {
    const box = await moon.nth(index).boundingBox();
    return [box.x + 22, box.y + 22];
  };
  await page.locator(".world canvas[data-ready]").waitFor();
  assert.equal(await moon.count(), 5);
  await page.mouse.move(...(await center(2)));
  await tooltip.waitFor();
  assert.match(await tooltip.innerText(), /Journal/);
  const held = await positions(),
    start = await clock();
  await page.waitForTimeout(320);
  assert.deepEqual(await positions(), held);
  assert.ok((await clock()) > start);
  await page.mouse.click(...(await center(2)));
  await page.mouse.move(3, 3);
  assert.equal(await moon.nth(2).getAttribute("aria-pressed"), "true");
  await shot("gravity-desktop-pinned");
  await page.keyboard.press("Escape");
  await tooltip.waitFor({ state: "hidden" });
  await page.waitForTimeout(300);
  assert.notDeepEqual(await positions(), held);
  await page.locator('.lead a[href="#player"]').focus();
  await page.keyboard.press("Tab");
  await tooltip.waitFor();
  assert.match(await tooltip.innerText(), /Planner/);
  await page.keyboard.press("Space");
  assert.equal(await moon.first().getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Enter");
  await tooltip.waitFor({ state: "hidden" });
  await page.getByLabel("Pause orbit animation").click();
  await settle();
  const frozen = await clock();
  await page.waitForTimeout(240);
  assert.equal(await clock(), frozen);
  for (const [width, height] of widths) {
    await page.setViewportSize({ width, height });
    await settle();
    for (let index = 0; index < 5; index++) {
      await page.mouse.click(...(await center(index)));
      assert.equal(await moon.nth(index).getAttribute("aria-pressed"), "true");
      assert.ok(
        (await tooltip.innerText()).startsWith(await moon.nth(index).getAttribute("aria-label")),
      );
      const fits = await tooltip.evaluate((tip) => {
        const box = tip.getBoundingClientRect();
        return (
          box.left >= 0 &&
          box.right <= innerWidth &&
          box.bottom <= innerHeight &&
          [...document.querySelectorAll(".moon")].every((item) => {
            const bounds = item.getBoundingClientRect();
            return (
              bounds.width >= 44 &&
              bounds.height >= 44 &&
              bounds.bottom < box.top &&
              item.contains(document.elementFromPoint(bounds.left + 22, bounds.top + 22))
            );
          })
        );
      });
      assert.ok(fits, "Tooltip or moon outside available space at " + width);
    }
    if (width === 390) await shot("gravity-mobile-pinned");
    await page.mouse.click(4, 4);
    await tooltip.waitFor({ state: "hidden" });
  }
  const trigger = page.locator(".notch button.mobile");
  const menu = page.locator("#menu");
  await trigger.click();
  await page.waitForTimeout(140);
  await trigger.click();
  await trigger.click();
  await page.waitForFunction(
    () => document.querySelector("#menu").style.getPropertyValue("--unfold") === "1",
  );
  const box = await menu.boundingBox(),
    notch = await page.locator(".notch").boundingBox();
  assert.equal(box.y - notch.height, 16);
  assert.equal(box.width, notch.width);
  await shot("gravity-mobile-menu");
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel("Resume orbit animation").click();
  await page.mouse.move(0, 0);
  await jump(".bento");
  const away = await clock();
  const cards = page.locator(".bento article");
  assert.equal(await cards.count(), 5);
  const borders = () =>
    cards.evaluateAll((tiles) =>
      tiles.map((tile) => [tile.getBoundingClientRect().toJSON(), getComputedStyle(tile).border]),
    );
  const before = await borders();
  for (let index = 0; index < 5; index++) {
    await cards.nth(index).hover();
    await page.waitForTimeout(190);
    const progress = await cards
      .nth(index)
      .locator(".bento-art")
      .evaluate((art) => Number(art.style.getPropertyValue("--replay")));
    assert.ok(progress > 0 && progress < 1);
  }
  assert.deepEqual(await borders(), before);
  await shot("gravity-desktop-lasers");
  assert.equal(await clock(), away);
  await page.mouse.move(0, 0);
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".bento-art")].every(
      (art) => !art.style.getPropertyValue("--replay"),
    ),
  );
  await cards.first().locator("a").focus();
  await page.keyboard.press("Tab");
  await settle();
  assert.equal(await page.locator('.bento-art[style*="--replay"]').count(), 1);
  await page.waitForTimeout(1750);
  const ink = async (offset) => {
    await page.evaluate((value) => {
      const first = document.querySelector(".bento-art");
      window.scrollBy(0, first.getBoundingClientRect().top - innerHeight * value);
    }, offset);
    await settle();
    return page
      .locator(".bento-art")
      .first()
      .evaluate((art) => Number(art.style.getPropertyValue("--seen")));
  };
  const middle = await ink(0.85);
  assert.ok(middle > 0 && middle < 1);
  assert.equal(await ink(0.45), 1);
  assert.equal(await ink(1.1), 0);
  assert.equal(await ink(0.85), middle);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await jump(".bento");
  await cards.first().hover();
  await settle();
  assert.ok(
    await cards.evaluateAll((tiles) =>
      tiles.every((tile) => {
        const art = tile.querySelector(".bento-art");
        return (
          !art.style.getPropertyValue("--replay") && art.style.getPropertyValue("--seen") === "1"
        );
      }),
    ),
  );
  await cards.first().locator("a").click();
  await page.waitForSelector('[data-device="phone"]');
  await jump(".opening");
  await page.waitForTimeout(420);
  const staticPositions = await positions();
  await page.waitForTimeout(220);
  assert.deepEqual(await positions(), staticPositions);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  console.log(
    "Gravity moon targets, pins, Earth clock, menu reversal, stationary cards, laser replay and reduced motion passed",
  );
}

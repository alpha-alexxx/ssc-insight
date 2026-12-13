import { launch } from "./art.mjs";
import { themes, read, root, vars, uri } from "./identity.mjs";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import assert from "node:assert/strict";
import sharp from "sharp";
const b = await launch();
try {
  const p = await b.newPage({ offline: true, reducedMotion: "reduce" });
  let errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await p.goto(pathToFileURL(root + "index.html").href);
  await p.evaluate(() => document.fonts.ready);
  assert.equal(
    await p.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior),
    "auto",
  );
  for (let width of [320, 375, 390, 640, 768, 925, 1024, 1440]) {
    await p.setViewportSize({ width, height: 890 });
    await p.evaluate(() => scrollTo(0, 0));
    const over = await p.evaluate(() =>
      Array.from(document.querySelectorAll("section, .entry, .row, header, .tools, .data"))
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => [e.id || e.className, e.scrollWidth - e.clientWidth]),
    );
    assert.deepEqual(over, [], String(width) + " overflow " + JSON.stringify(over));
    if (width === 390) await p.screenshot({ path: "/tmp/oz-phone.png" });
  }
  assert.deepEqual(
    await p.evaluate(() =>
      Array.from(document.images)
        .filter((i) => !i.naturalWidth)
        .map((i) => i.alt),
    ),
    [],
  );
  for (let [key, t] of Object.entries(themes)) {
    let sw = p.locator("[data-palette=" + t.name + "]");
    await sw.focus();
    await p.keyboard.press("Enter");
    if (
      !(await p
        .locator("#caption")
        .innerText()
        .then((v) => v.toLowerCase().endsWith(t.mode)))
    )
      await p.locator("#mode").press("Space");
    assert.equal(
      await p.locator("#live").evaluate((el) => el.style.getPropertyValue("--primary")),
      vars(t).primary,
    );
    assert.equal(
      await p.locator("#get-theme").getAttribute("href"),
      uri(read("02-logos/themed/" + key + "/horizontal.svg")),
    );
    assert.equal(await sw.getAttribute("aria-pressed"), "true");
  }
  for (let link of await p.locator("a[download]").all()) {
    await new Promise((resolve) => setTimeout(resolve, 180));
    const [download] = await Promise.all([
      p.waitForEvent("download", { timeout: 3500 }),
      link.click(),
    ]);
    assert.equal(await download.failure(), null);
    assert.deepEqual(
      fs.readFileSync(await download.path()),
      Buffer.from((await link.getAttribute("href")).split(",")[1], "base64"),
    );
  }
  const files = fs.readdirSync(root, { recursive: true });
  for (let f of files.filter((f) => f.endsWith(".svg"))) {
    let valid = await p.evaluate(
      (s) => !new DOMParser().parseFromString(s, "image/svg+xml").querySelector("parsererror"),
      read(f).toString(),
    );
    assert(valid, f);
  }
  for (let f of files.filter((f) => f.endsWith(".png"))) {
    let { width, height } = await sharp(read(f)).metadata();
    const n = Number(f.match(/-(\d+)\.png$/)?.[1]);
    let expected = n
      ? [n, n]
      : {
          post: [1080, 1080],
          portrait: [1080, 1350],
          story: [1080, 1920],
          share: [1200, 630],
          overview: [3600, 1800],
          "cover-a5": [1776, 2520],
        }[f.split("/").pop().slice(0, -4)];
    if (expected) assert.deepEqual([width, height], expected, f);
  }
  await p.emulateMedia({ media: "print" });
  await p.setViewportSize({ width: 1123, height: 794 });
  assert.deepEqual(
    await p.evaluate(() =>
      Array.from(document.querySelectorAll(".sheet:not(#downloads)"))
        .filter(
          (el) =>
            el.querySelector(".stamp").getBoundingClientRect().top <
            el.querySelector(".stamp").previousElementSibling.getBoundingClientRect().bottom,
        )
        .map((el) => el.id),
    ),
    [],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Verified offline rendering, 8 viewport sizes, 12 themes, keyboard, downloads, SVG parsing, PNG dimensions and print layout.",
  );
} finally {
  await b.close();
}

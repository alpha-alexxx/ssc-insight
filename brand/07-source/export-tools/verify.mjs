import { createHash } from "node:crypto";
import { clips } from "./motion.mjs";
import { sources } from "./identity.mjs";
import { launch } from "./art.mjs";
import { themes, read, root, vars, uri } from "./identity.mjs";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import assert from "node:assert/strict";
import sharp from "sharp";
const checksums = read("07-source/reference/v2.sha256").toString().trim().split("\n");
assert.equal(checksums.length, 11);
for (const row of checksums) {
  const [hash, file] = row.split("  ");
  assert.equal(createHash("sha256").update(read(file)).digest("hex"), hash, file);
}
const geometry = (s) =>
  s
    .match(/viewBox="[^"]+"|<(?:path|circle|g|mask)\b[^>]*>/g)
    .map((tag) => tag.replace(/ (?:fill|stroke)="[^"]*"/g, ""));
assert.equal(Object.keys(themes).length, 12);
for (const [kind, name] of Object.entries(sources)) {
  const original = geometry(read("07-source/reference/v2/" + name).toString());
  const variants = Object.entries(themes).map(([id, t]) => ["themed/" + id + "/" + kind, t]);
  variants.push([kind + "/orbit-zone", themes["graphite-light"]]);
  if (kind === "stacked")
    variants.push(
      ["master/orbit-zone", themes["graphite-light"]],
      ["master/reversed", themes["graphite-dark"]],
    );
  for (const [file, t] of variants) {
    const base = "02-logos/" + file;
    const vector = read(base + ".svg").toString();
    assert.deepEqual(geometry(vector), original, base);
    const v = vars(t);
    const allowed = new Set(
      [
        "primary",
        "foreground",
        "secondary-foreground",
        "accent-foreground",
        "accent",
        "muted-foreground",
      ].map((k) => v[k]),
    );
    const stops = [...vector.matchAll(/stop-color="([^"]+)"/g)].map((m) => m[1]);
    assert(stops.includes(v.primary) && stops.every((c) => allowed.has(c)), file);
    assert(!vector.includes("var("), file);
    const { data } = await sharp(read(base + ".png"))
      .resize(144)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.equal(data[3], 0, file);
    assert(
      data.some((value, i) => i % 4 === 3 && value === 255 && data[i - 1] > 0),
      file,
    );
  }
}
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
  const clipButtons = p.locator("[data-clip]");
  assert.equal(await clipButtons.count(), 7);
  const play = p.locator("#play");
  const preview = p.locator("#stage svg");
  for (const [i, [name, file]] of clips.entries()) {
    const button = clipButtons.nth(i);
    await button.press("Enter");
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    assert.equal(await p.locator("#clip-title").innerText(), name);
    assert.equal(
      await p.locator(".clip a").nth(i).getAttribute("href"),
      uri(read("02-logos/motion/" + file)),
    );
    assert.equal(await preview.count(), 0);
    assert.equal(await p.locator("#stage img").count(), 1);
    await play.press("Space");
    await p.waitForTimeout(120);
    await play.press("Enter");
    assert(
      await preview.evaluate(
        (s) =>
          s.animationsPaused() &&
          s.getCurrentTime() > 0 &&
          s.getAnimations({ subtree: true }).every((a) => a.playState === "paused"),
      ),
    );
    await play.press("Enter");
    assert(await preview.evaluate((s) => !s.animationsPaused()));
    await p.locator("#restart").press("Space");
    assert.equal(await play.innerText(), "Pause");
    if (name === "Icon and text sketch") {
      await preview.evaluate((s) => s.setCurrentTime(6.7));
      await p.getByRole("button", { name: "Replay", exact: true }).waitFor({ timeout: 2000 });
      await play.press("Enter");
      assert(await preview.evaluate((s) => s.getCurrentTime() < 1));
    }
  }
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await p.locator("#stage img").waitFor({ timeout: 3000 });
  await play.press("Space");
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.locator("#stage img").waitFor({ timeout: 3000 });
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
  assert.equal(
    read("Orbit-Zone-Brand-Guidelines.pdf")
      .toString("latin1")
      .match(/\/Type \/Page\b/g).length,
    19,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Verified upload checksums, geometry, gradient tokens, transparency, 7 players, 19 pages, offline rendering, 8 viewport sizes, 12 themes, keyboard, downloads, SVG parsing, PNG dimensions and print layout.",
  );
} finally {
  await b.close();
}

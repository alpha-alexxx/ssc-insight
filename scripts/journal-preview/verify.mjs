import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const directory = "output/journal-review";
const html = await readFile(`${directory}/index.html`, "utf8");
const concepts = [
  "Morning Desk",
  "Notebook Studio",
  "Quiet Page",
  "Calendar Archive",
  "Split Desk",
];
const browser = await chromium.launch({ executablePath: process.argv[2] ?? "/usr/bin/chromium" });
const issues = [];
const layouts = [];
async function mount(width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width < 768,
    reducedMotion: width < 768 ? "reduce" : "no-preference",
  });
  page.setDefaultTimeout(4000);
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
  await frame.locator(".morning").waitFor();
  await frame.locator("body").evaluate(async () => {
    await document.fonts.ready;
  });
  return { page, frame };
}

const button = (root, name) => root.getByRole("button", { name, exact: true }).first();
const selectConcept = (frame, index) =>
  frame.locator(".review-bar .options button").nth(index).click();
const dialog = (frame) => frame.locator("dialog[open]");
const title = (frame) => frame.getByLabel("Entry title", { exact: true });
const text = (frame) => frame.locator(".markdown textarea");
const nav = (frame, section) => button(frame.locator(".journal-nav"), section).click();
async function checkLayout(frame, width, height, screen) {
  const values = await frame.locator("body").evaluate((body) => {
    const overflow = [
      body,
      ...document.querySelectorAll(
        ".journal-scroll,.review-bar,.journal-nav,.canvas,.writer,.journal-panel,.filters",
      ),
    ]
      .filter((node) => node.scrollWidth > node.clientWidth + 1)
      .map((node) => node.className);
    const editor = document.querySelector(".markdown textarea")?.getBoundingClientRect().top;
    return { overflow, editor };
  });
  layouts.push({ width, height, screen, ...values });
  assert.deepEqual(values.overflow, [], `${width} ${screen} overflow ${values.overflow}`);
  if (width < 768 && values.editor !== undefined)
    assert.ok(values.editor <= height / 3, `${width} ${screen} editor starts at ${values.editor}`);
}

async function sheet(phone, images) {
  const width = phone ? 2180 : 2200;
  const page = await browser.newPage({ viewport: { width, height: phone ? 1030 : 2380 } });
  const descriptions = [
    "Prompts, writing streak and recent pages",
    "Choose a collection and pick up your last page",
    "A quiet space for longer entries",
    "Find a date and revisit earlier years",
    "Keep daily check-ins close to your writing",
  ];
  const cards = images.map(
    (image, index) =>
      `<section><div><b>${"ABCDE"[index]}</b> ${concepts[index]}</div><p>${descriptions[index]}</p><img src="data:image/png;base64,${image.toString("base64")}"></section>`,
  );
  if (!phone)
    cards.splice(
      0,
      0,
      "<header><h1>Journal</h1><h2>Five ways to write and reflect</h2><p>Desktop · 1440 × 1024 · Synthetic entries</p><p>Open the interactive preview to try each layout.<br>Use A–E to switch while keeping your draft.</p></header>",
    );
  await page.setContent(
    `<style>${html.match(/@font-face\{font-family:"Roboto Variable"[^}]+\}/)[0]}body{margin:0;background:#f3f5ef;display:grid;grid-template-columns:repeat(${phone ? 5 : 2},1fr);padding:38px;gap:30px;font:22px 'Roboto Variable',sans-serif;color:#1e291e}h1{font-size:96px;letter-spacing:-5px;margin:0}h2{font-size:38px;letter-spacing:-1px}header{align-self:center;padding:80px}b{margin-right:8px;color:#42652d}div{font-weight:550;font-size:25px}p{font-size:${phone ? 16 : 19}px;color:#4d584b;line-height:1.5;margin:5px 0 18px}section{min-width:0}img{width:100%;border-radius:16px;box-shadow:0 1px 8px #19281015}body{height:fit-content}</style>${cards.join("")}`,
  );
  await page.evaluate(() => document.fonts.ready);
  await page
    .locator("body")
    .screenshot({ path: `${directory}/${phone ? "phone" : "desktop"}.png` });
  await page.close();
}

async function responsive(width, height) {
  const { page, frame } = await mount(width, height);
  const images = [];
  for (const dark of [false, true]) {
    if (dark) {
      await button(frame, "Compare designs and scenarios").click();
      await button(dialog(frame), "Use dark mode").click();
      await page.keyboard.press("Escape");
      await dialog(frame).waitFor({ state: "hidden" });
    }
    if (width === 390 || width === 1280) {
      await button(frame, "Compare designs and scenarios").click();
      for (const palette of ["blue", "violet", "rose", "terracotta", "graphite", "lime"]) {
        await dialog(frame).getByLabel("Theme palette").selectOption(palette);
        assert.equal(await frame.locator("html").getAttribute("data-theme"), palette);
        assert.equal(
          await frame.locator("html").evaluate((root) => root.classList.contains("dark")),
          dark,
        );
        await checkLayout(frame, width, height, `${palette} ${dark ? "dark" : "light"}`);
      }
      await page.keyboard.press("Escape");
      await dialog(frame).waitFor({ state: "hidden" });
    }
    for (const [index, name] of concepts.entries()) {
      await selectConcept(frame, index);
      if (index >= 2) await text(frame).waitFor();
      await page.waitForTimeout(130);
      await checkLayout(frame, width, height, `${name} ${dark ? "dark" : "light"}`);
      if (width === 1440 || width === 390) {
        const capture = await page.screenshot({
          animations: "disabled",
          path: `${directory}/${"ABCDE"[index]}-${width}-${dark ? "dark" : "light"}.png`,
        });
        if (!dark) images.push(capture);
      }
      if (index < 2) {
        await button(frame, "Continue writing").click();
        await text(frame).waitFor();
        await checkLayout(frame, width, height, `${name} writing`);
      }
      if (width === 320 && index === 4) {
        await frame.locator(".mobile-tools button").tap();
        await dialog(frame).locator(".checkin").waitFor();
        await checkLayout(frame, width, height, "Tools");
        await page.keyboard.press("Escape");
      }
    }
    for (const section of ["Timeline", "Insights", "Letters"]) {
      await nav(frame, section);
      await checkLayout(frame, width, height, section);
    }
    await nav(frame, "Today");
  }
  if (images.length) await sheet(width === 390, images);
  await page.close();
}

async function interactions() {
  const { page, frame } = await mount(1280, 900);
  const panel = dialog(frame);
  const close = async () => {
    await page.keyboard.press("Escape");
    await panel.waitFor({ state: "hidden" });
  };
  const load = async (scenario) => {
    await button(frame, "Compare designs and scenarios").click();
    await panel.getByLabel("Sample scenario").selectOption(scenario);
    await button(panel, "Load scenario").click();
    await button(panel, "Reset and load").click();
    await panel.waitFor({ state: "hidden" });
  };
  assert.equal(await frame.locator(".excerpt").count(), 0);
  await button(frame, "Reveal excerpt").click();
  assert.equal(await frame.locator(".excerpt").count(), 1);
  await button(frame, "Hide excerpt").click();
  await button(frame, "Continue writing").focus();
  await page.keyboard.press("Enter");
  await text(frame).waitFor();
  await title(frame).fill("A draft across five desks");
  await text(frame).fill("Some unfinished thoughts");
  for (const index of [1, 2, 3, 4, 0]) {
    await selectConcept(frame, index);
    if (index < 2) await button(frame, "Continue writing").click();
    assert.equal(await title(frame).inputValue(), "A draft across five desks");
    assert.equal(await text(frame).inputValue(), "Some unfinished thoughts");
  }
  await button(frame, "Saved").waitFor();
  await button(frame, "Focus mode").click();
  assert.equal(await frame.locator(".review-bar").count(), 0);
  await page.keyboard.press("Escape");
  await button(frame, "Templates").click();
  await panel.locator(".template").first().click();
  assert.match(await text(frame).inputValue(), /What happened today/);
  await button(frame, "Undo").click();
  assert.equal(await text(frame).inputValue(), "Some unfinished thoughts");
  await button(frame, "Prompt").click();
  const question = panel.locator(".prompts-grid button").first();
  const previous = await question.innerText();
  await button(panel, "Refresh prompts").click();
  assert.notEqual(await question.innerText(), previous);
  await question.click();
  await panel.locator("textarea").fill("A few minutes outside.");
  await button(panel, "Done").click();
  assert.equal(await text(frame).inputValue(), "Some unfinished thoughts");
  await page.keyboard.press("Control+s");
  await button(frame, "Saved").waitFor();
  await selectConcept(frame, 4);
  await button(frame, "Hopeful").click();
  await frame.getByLabel("Day rating").selectOption("0");
  await frame.locator(".book-select").click();
  await button(panel, "New collection").click();
  await panel.getByLabel("Collection name").fill("Library walks");
  await button(panel, "Rose").click();
  await button(panel, "Save collection").click();
  await panel.waitFor({ state: "hidden" });
  assert.equal(await title(frame).inputValue(), "");
  assert.equal(await frame.getByLabel("Day rating").inputValue(), "0");
  await title(frame).fill("Walking");
  await button(frame, "Tags").click();
  await panel.locator("input").fill("onlytag");
  await button(panel, "Apply tags").click();
  await button(frame, "Save now").click();
  await title(frame).fill("A longer walk");
  await button(frame, "Saved").waitFor();
  await nav(frame, "Timeline");
  await button(frame, "Load more").click();
  assert.equal(await frame.locator(".entry-row").count(), 20);
  await frame.getByLabel("Search entries").fill("onlytag");
  await frame.getByLabel("Filter by mood").selectOption("hopeful");
  await frame.getByLabel("Filter by tag").selectOption("onlytag");
  assert.equal(await frame.locator(".entry-row").count(), 1);
  await frame.locator(".entry-link").click();
  assert.equal(await title(frame).inputValue(), "A longer walk");
  await frame.locator(".book-select").click();
  await button(panel, "Edit Library walks").click();
  await panel.getByLabel("Collection name").fill("Walks");
  await button(panel, "Save collection").click();
  await button(panel.locator(".book-row").last(), "Archive").click();
  await button(panel, "Restore").click();
  await close();
  assert.equal(await title(frame).inputValue(), "A draft across five desks");
  await button(frame, "Previous day").click();
  await selectConcept(frame, 3);
  assert.ok(
    await frame
      .locator(".dates button[aria-pressed=true]")
      .getAttribute("aria-label")
      .then((label) => label.includes("14 Dec")),
  );
  assert.ok(await frame.locator(".dates button").last().isDisabled());
  await button(frame, "Previous month").click();
  await frame.locator(".dates button").first().click();
  await nav(frame, "Insights");
  await button(frame, "90 days").click();
  assert.equal(await frame.locator(".trend button").count(), 90);
  assert.ok(await frame.locator(".trend button span").count());
  await nav(frame, "Letters");
  assert.ok(await button(frame, "Sealed").isDisabled());
  await button(frame, "Open letter").click();
  await panel.getByText(/Dear Ankit/).waitFor();
  await close();
  await button(frame, "Write a letter").click();
  await panel.locator("textarea").fill("A quiet morning");
  await close();
  await button(frame, "Resume draft").click();
  await button(panel, "Seal letter").click();
  await button(panel, "Confirm seal").click();
  assert.equal(await frame.locator(".envelope").count(), 3);
  await load("Loading");
  await frame.getByText("Loading sample pages…").waitFor();
  await text(frame).waitFor();
  await load("Error");
  await button(frame, "Retry save").click();
  await button(frame, "Saved").waitFor();
  await load("Conflict");
  await button(frame, "Resolve conflict").click();
  await button(panel, "Replace saved version with my draft").click();
  await button(frame, "Saved").waitFor();
  assert.match(await text(frame).inputValue(), /new pencil/);
  await load("Saving");
  await button(frame, "Saving…").waitFor();
  await load("Empty");
  assert.equal(await text(frame).inputValue(), "");
  await selectConcept(frame, 0);
  await button(frame, "New entry").click();
  await text(frame).waitFor();
  await page.close();
}

try {
  await interactions();
  for (const [width, height] of [
    [320, 650],
    [390, 844],
    [768, 1024],
    [1280, 800],
    [1440, 1024],
  ])
    await responsive(width, height);
  assert.deepEqual(issues, []);
  await writeFile(`${directory}/layouts.json`, JSON.stringify(layouts, null, 2));
  console.log(
    `${layouts.length} layout checks and Journal interactions passed in a sandboxed Chromium frame.`,
  );
} finally {
  await browser.close();
}

import {
  read,
  save,
  root,
  uri,
  light,
  dark,
  sizes,
  logo,
  icon,
  svg,
  group,
  vars,
  themes,
} from "./identity.mjs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
const require = createRequire(import.meta.url);
export const chromium = require(process.env.ORBIT_PLAYWRIGHT || "playwright").chromium;
export const launch = () =>
  chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    headless: true,
  });
const font = (family, weight, f) =>
  `@font-face{font-family:'${family}';font-weight:${weight};src:url(${uri(read("07-source/fonts/" + f + ".woff2"), "font/woff2")}) format('woff2')}`;
export const fonts =
  [400, 500, 600, 700].map((w) => font("Poppins", w, "poppins-latin-" + w + "-normal")).join("") +
  font("Roboto", "100 900", "roboto-latin-wght-normal");
const style = "<style>" + fonts + "</style>";
const {
  foreground: inkBase,
  primary: inkPrimary,
  background: paper,
  "muted-foreground": grey,
  border: hair,
  card: white,
} = light;
const txt = (
  x,
  y,
  s,
  str,
  wt = 400,
  c = inkBase,
  anchor = "start",
  face = wt >= 500 ? "Poppins" : "Roboto",
) =>
  `<text x="${x}" y="${y}" font-family="${face},sans-serif" font-size="${s}" font-weight="${wt}" fill="${c}" text-anchor="${anchor}" letter-spacing="${wt >= 500 ? -s * 0.025 : 0}">${str}</text>`;
const rect = (x, y, w, h, c, r = 0, b = "none") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" stroke="${b}"/>`;
const line = (x, y, a, b, c = hair) => `<path d="M${x} ${y}L${a} ${b}" stroke="${c}"/>`;
const dot = (x, y, r, c = inkPrimary) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const ring = (x, y, r, p, c = inkPrimary, track = light.accent, w = 9) =>
  `<g transform="translate(${x} ${y}) rotate(-90)" fill="none" stroke-width="${w}"><circle r="${r}" stroke="${track}"/><circle r="${r}" stroke="${c}" stroke-dasharray="${2 * Math.PI * r * p} 10000" stroke-linecap="round"/></g>`;
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const orbits = (x, y, rx, ry, n, c = inkPrimary, sw = 1.5) =>
  `<g transform="translate(${x} ${y}) rotate(-25)">${repeat(n, (i) => `<ellipse rx="${rx + i * 15}" ry="${ry + i * 14}" fill="none" stroke="${c}" opacity="${0.85 - (0.65 * i) / n}" stroke-width="${sw}"/>`)}${dot(rx, 0, sw * 8, c)}</g>`;
const unique = (s, id) => s.replaceAll('id="', 'id="' + id).replaceAll("url(#", "url(#" + id);
const placed = (kind, x, y, w, t, id = "m") =>
  group(unique(logo(kind, t), id), x, y, w / sizes[kind][0]);
const weave = `<defs><pattern id="weave" width="3" height="3" patternUnits="userSpaceOnUse"><path d="M0 1H3M1 0V2" stroke="${white}" stroke-opacity=".145" stroke-width=".65"/><path d="M2 0V3M0 2H2" stroke="${dark.background}" stroke-opacity=".48" stroke-width=".7"/></pattern><linearGradient id="linen" x2="100%" y2="92%"><stop stop-color="${inkPrimary}"/><stop offset=".42" stop-color="${dark.secondary}"/><stop offset="1" stop-color="${dark.background}"/></linearGradient><linearGradient id="spine"><stop stop-color="${dark.background}"/><stop offset=".18" stop-color="${white}" stop-opacity=".16"/><stop offset=".7" stop-color="${dark.card}" stop-opacity=".3"/><stop offset=".8" stop-color="${dark.background}" stop-opacity=".8"/><stop offset="1" stop-color="${dark.card}" stop-opacity="0"/></linearGradient><filter id="shade" x="-60%" y="-50%" width="220%" height="210%"><feGaussianBlur stdDeviation="17"/></filter></defs>`;
const cover = (mock = false) =>
  rect(0, 0, 444, 630, "url(#linen)", mock ? 12 : 0) +
  rect(0, 0, 444, 630, "url(#weave)", mock ? 12 : 0) +
  placed("stacked", 108, 231, 216, themes["graphite-dark"], "j") +
  txt(
    222,
    565,
    11,
    "F O C U S     /     T R A C K     /     R E F L E C T     /     I M P R O V E",
    400,
    dark.primary,
    "middle",
  );
const book =
  weave +
  `<g transform="rotate(10 222 315)"><g filter="url(#shade)" opacity=".38">${rect(14, 31, 451, 638, dark.background, 20)}</g>${rect(0, 17, 444, 630, dark.card, 12)}${repeat(9, (i) => rect(7, 15 - i * 1.8, 433, 628, [grey, hair, light.secondary][i % 3], 10))}<path d="M70 638v58l10 -9 10 9v-58" fill="${inkPrimary}"/>${cover(true)}${rect(0, 0, 35, 631, "url(#spine)", 8)}${rect(383, -1, 23, 649, dark.background, 4)}${rect(386, -1, 18, 648, dark.card, 3)}${rect(386, -1, 18, 648, "url(#weave)", 3)}${line(386, 2, 386, 639, inkPrimary)}</g>`;
const pen = `<g transform="translate(716 350) rotate(16)"><defs><linearGradient id="metal"><stop stop-color="${grey}"/><stop offset=".42" stop-color="${paper}"/><stop offset="1" stop-color="${dark["muted-foreground"]}"/></linearGradient></defs>${rect(9, 14, 20, 364, hair, 10)}${rect(0, 0, 20, 350, "url(#metal)", 8)}${rect(3, -10, 14, 22, "url(#metal)", 3)}${rect(5, 15, 6, 100, light.accent, 3)}<path d="M0 345L10 391L20 345Z" fill="url(#metal)"/>${line(10, 388, 10, 395, inkBase)}</g>`;
const mock = rect(0, 0, 840, 900, light.secondary) + group(book, 162, 115) + pen;
const goal = "Sketch 12 places in my city",
  today = "Draw the market clock",
  desc = "Focus. Track. Reflect. Improve.";
const landscape = `<g stroke="currentColor" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 302Q80 298 140 301T350 300L503 301M38 296L38 192L100 151L160 192L160 300M45 193H153M20 205L100 144L176 205M59 298V222H88V298M105 224H137V256H105ZM121 225V255M105 240H137M165 266L256 208L329 243M185 257V296M210 297V265H228V296M250 261H273V283H250Z M301 299V112H396V297M292 110H406L348 36L292 110M348 36V9L372 17L348 24M292 118H405M304 211H395M322 298V256A26 26 0 0 1 374 256V298M396 183L463 222V298M401 224H471M426 299V248H442V299M395 289H468"/><circle cx="348" cy="164" r="31"/><path d="M348 145V164L364 174M333 101L349 78L365 101M74 111q8 -5 15 3q6 -9 16 -7M194 90q10 -2 17 7q9 -14 19 -9M10 313H197M240 312H462"/></g>`;
const sketch = (x, y, w, c = inkBase) =>
  group('<g color="' + c + '">' + landscape + "</g>", x, y, w / 510);
const cap = "A personal productivity workspace";
const social = (w, h) => {
  let story = h > 1500,
    wide = w > h,
    isDark = h === 1350,
    ink = isDark ? dark.foreground : inkBase;
  let body =
    rect(0, 0, w, h, isDark ? dark.background : paper) +
    placed(
      "horizontal",
      80,
      story ? 202 : 75,
      245,
      themes[isDark ? "graphite-dark" : "graphite-light"],
    );
  const words = wide
    ? ["What will you", "do today?"]
    : story
      ? ["One sketch", "a week."]
      : isDark
        ? ["What worked", "well this week?"]
        : ["Start with", "one step."];
  let top = story ? 480 : wide ? 275 : 310;
  let s = wide ? 74 : isDark ? 110 : 128;
  words.forEach((v, i) => (body += txt(73, top + i * s * 1.08, s, v, 600, ink)));
  if (wide)
    body += orbits(946, 297, 223, 96, 8, hair) + placed("symbol", 803, 154, 286, undefined, "b");
  else if (isDark)
    body +=
      orbits(540, 846, 403, 120, 8, dark["muted-foreground"], 2) +
      txt(540, 870, 76, "8 / 12", 500, white, "middle");
  else
    body +=
      orbits(
        539,
        story ? 1120 : 704,
        story ? 460 : 392,
        story ? 175 : 102,
        4,
        dark["muted-foreground"],
        2,
      ) + sketch(277, story ? 898 : 531, 539);
  return (
    body +
    txt(
      80,
      h - (story ? 237 : 76),
      wide ? 28 : 33,
      story ? "A city sketchbook in twelve weeks." : isDark ? "Take a minute to reflect." : desc,
      400,
      ink,
    )
  );
};
const mini =
  rect(0, 0, 260, 360, white, 17, hair) +
  placed("horizontal", 18, 16, 140, themes["graphite-light"], "mini") +
  txt(22, 89, 16, "Today", 500) +
  txt(22, 119, 21, "3 of 4 tasks", 600) +
  ring(80, 207, 53, 0.75, inkPrimary, light.accent, 10) +
  txt(80, 214, 19, "75%", 500, inkBase, "middle") +
  repeat(3, (i) => rect(157, 182 + i * 19, [74, 57, 68][i], 5, hair, 3)) +
  line(22, 288, 238, 288) +
  txt(22, 327, 16, today);
const board =
  rect(0, 0, 1800, 900, paper) +
  line(651, 86, 651, 812) +
  line(1058, 86, 1058, 812) +
  placed("stacked", 65, 161, 520) +
  txt(325, 607, 24, desc, 400, grey, "middle") +
  txt(325, 647, 19, cap, 400, grey, "middle") +
  txt(701, 126, 20, "The mark", 500) +
  placed("symbol", 742, 172, 220, undefined, "s") +
  ["Focus", "Progress", "Clarity"]
    .map((v, i) =>
      group(
        ring(19, 0, 15, [1, 0.72, 0.45][i], inkBase, hair, 2) +
          dot(19, 0, 4) +
          txt(61, -2, 19, v, 500) +
          txt(
            61,
            26,
            17,
            ["Choose one thing.", "Make time for it today.", "Look back and adjust."][i],
            400,
            grey,
          ),
        704,
        470 + 112 * i,
      ),
    )
    .join("") +
  txt(1113, 126, 20, "In practice", 500) +
  group(unique(icon(), "app"), 1348, 163, 0.3) +
  group(mini, 1110, 395) +
  group(book, 1398, 382, 0.59) +
  txt(1240, 815, 16, "Today", 400, grey, "middle") +
  txt(1530, 815, 16, "Journal", 400, grey, "middle");
export const folder = "06-applications/";
export async function render(page, file, w, h, body, scale = 1, mm = false) {
  let v = svg(
    w,
    h,
    style + body,
    "Orbit Zone · " + file.split("/").pop(),
    mm ? "148mm" : w,
    mm ? "210mm" : h,
  );
  save(file + ".svg", v);
  await page.setViewportSize({ width: Math.round(w * scale), height: Math.round(h * scale) });
  await page.goto(pathToFileURL(path.join(root, file + ".svg")).href);
  await page.evaluate(async () => {
    let el = document.documentElement;
    el.style.width = "100vw";
    el.style.height = "100vh";
    await document.fonts.ready;
  });
  if (await page.locator("parsererror").count()) throw Error(file);
  save(file + ".png", await page.screenshot({ omitBackground: true }));
}
export async function artwork(page) {
  for (let [name, w, h] of [
    ["post", 1080, 1080],
    ["portrait", 1080, 1350],
    ["story", 1080, 1920],
    ["share", 1200, 630],
  ])
    await render(page, folder + "social-media/" + name, w, h, social(w, h));
  await render(page, folder + "journal/cover-a5", 444, 630, weave + cover(), 4, true);
  await render(page, folder + "journal/mockup", 840, 900, mock, 2);
  await render(page, folder + "brand-board/overview", 1800, 900, board, 2);
  for (let [file, w, h, body] of [
    ["patterns/paths", 900, 600, orbits(450, 300, 305, 101, 8)],
    ["illustrations/market", 510, 330, sketch(0, 0, 510)],
    [
      "illustrations/progress",
      256,
      256,
      ring(128, 128, 105, 2 / 3, inkPrimary, hair, 12) +
        txt(128, 141, 39, "8 / 12", 500, inkBase, "middle"),
    ],
  ])
    await render(page, "04-graphic-language/" + file, w, h, body, 2);
}
export const preview = async (f, w) =>
  uri(
    await sharp(read(f + ".png"))
      .resize(w)
      .webp({ quality: 94 })
      .toBuffer(),
    "image/webp",
  );
export {
  txt,
  rect,
  line,
  dot,
  ring,
  orbits,
  sketch,
  placed,
  repeat,
  mini,
  goal,
  today,
  desc,
  cap,
  vars,
  themes,
  board,
  book,
};

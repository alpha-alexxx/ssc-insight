import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import postcss from "postcss";
import { formatHex, rgb, oklch, wcagContrast } from "culori";
export const root = fileURLToPath(new URL("../../", import.meta.url));
export const read = (f) => fs.readFileSync(path.join(root, f));
export function save(f, data) {
  let file = path.join(root, f);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}
export const uri = (d, mime = "image/svg+xml") =>
  "data:" + mime + ";base64," + Buffer.from(d).toString("base64");
export const signature = {
  "Orbit Navy": "#181931",
  "Deep Indigo": "#272561",
  "Electric Blue": "#4651D1",
  "Orbit Purple": "#705CF2",
  "Soft Violet": "#8561EB",
  Mint: "#7EE5CB",
};
const rules = {};
postcss.parse(read("../src/app/globals.css").toString()).walkRules((r) => {
  if (r.parent.type === "root" || r.parent.name === "media")
    for (const d of r.nodes)
      if (d.prop?.startsWith("--"))
        (rules[(r.parent.params || "") + r.selector] ??= {})[d.prop.slice(2)] = d.value;
});
export const palettes = ["graphite", "terracotta", "blue", "lime", "violet", "rose"],
  themes = {};
export const caps = (s) => s[0].toUpperCase() + s.slice(1);
export const channels = (c) => {
  const { r, g, b } = rgb(formatHex(c));
  return [r, g, b].map((n) => Math.round(n * 255)).join(", ");
};
for (let name of palettes)
  for (let mode of ["light", "dark"]) {
    const dark = mode === "dark",
      attr = '[data-theme="' + name + '"]',
      raw = {
        ...rules[":root"],
        ...rules[attr],
        ...(dark && rules[".dark"]),
        ...(dark && rules[".dark" + attr]),
      };
    const val = (k) => (raw[k]?.startsWith("var(") ? val(raw[k].slice(6, -1)) : raw[k]);
    const colors = Object.fromEntries(
      Object.keys(raw)
        .filter((k) => val(k)?.startsWith("oklch("))
        .map((k) => [k, { oklch: val(k), hex: formatHex(val(k)), rgb: channels(val(k)) }]),
    );
    const { l, c, h } = oklch(raw.primary),
      tone = (v, m) => formatHex({ mode: "oklch", l: v, c: c * m, h });
    const gradient = [
      tone(l - (dark ? 0.17 : 0.16), 1),
      colors.primary.hex,
      tone(l + 0.075, 0.92),
      tone(Math.min(l + 0.22, 0.965), 0.54),
    ];
    themes[name + "-" + mode] = { name, mode, colors, gradient };
  }
export const vars = (t) => Object.fromEntries(Object.entries(t.colors).map(([k, v]) => [k, v.hex]));
const lettering =
  '<g fill-rule="evenodd" transform="translate(-102 -536)">' +
  '<path d="M102 588C102 570 116 559 137 559S171 570 171 588 158 617 137 617 102 606 102 588ZM118 588C118 598 125 605 137 605S156 598 156 588 148 572 137 572 118 578 118 588Z"/>' +
  '<path d="M177 613V584Q177 560 202 560H210Q213 560 213 563V570Q213 573 210 573H204Q192 573 192 585V613Q192 616 189 616H180Q177 616 177 613Z"/>' +
  '<path d="M221 540Q221 536 225 536H232Q236 536 236 540V563Q243 559 254 559C275 559 289 570 289 588S275 617 254 617C234 617 221 606 221 588ZM236 588C236 598 243 605 254 605S273 598 273 588 265 572 254 572 236 578 236 588Z"/>' +
  '<circle cx="304" cy="545.5" r="8.5"/><rect x="296.5" y="559" width="15" height="57" rx="3"/>' +
  '<path d="M321 548Q321 544 325 544H332Q336 544 336 548V560H355Q358 560 358 563V570Q358 573 355 573H336V592Q336 603 346 603H355Q358 603 358 606V613Q358 616 355 616H344Q321 616 321 593Z"/>' +
  '<g fill="none" stroke="currentColor" stroke-width="6.8" stroke-linejoin="round"><path d="M387 567.5H428L389 612H432"/><rect x="440" y="567" width="48" height="46" rx="22"/><path d="M502 615V568H503V578C512 560 546 563 546 584V615M561 589H606C606 559 560 559 560 590C560 613 588 621 602 604"/></g></g>';
const arc =
  "M281 458C270 443 265.5 425 265.5 406C265.5 350 310 304 368 304C414 304 451 332 463 371Q455 390 422 414C433 371 409 336 368 336C332 336 308 365 308 405Q308 437 329 456Q301 461 281 458Z";
const base = "M311 489Q374 473 425 422Q450 405 467 384C484 481 388 539 311 489Z";
const sweep = "M253 410C208 502 334 470 411 429C356 475 252 510 230 471Q218 448 253 410Z";
const gradient = (id, cols, coords = "") =>
  '<linearGradient id="' +
  id +
  '" ' +
  coords +
  ">" +
  cols
    .map((c, i) => '<stop offset="' + i / (cols.length - 1) + '" stop-color="' + c + '"/>')
    .join("") +
  "</linearGradient>";
export function mark(t, mono, small = false) {
  const g = t?.gradient || ["#22205b", "#4651d1", "#8561eb", "#7ee5cb"];
  const colors = mono ? [mono, mono, mono, mono] : g;
  const [a, b, c, d] = colors;
  const defs =
    gradient("upper", [a, b, c], 'x1="26%" y1="100%" x2="78%" y2="4%"') +
    gradient(
      "lower",
      [
        mono || t?.gradient[1] || "#6555ed",
        mono || t?.gradient[2] || "#6ba1ef",
        d,
        mono || t?.gradient[2] || "#8e98eb",
      ],
      'x1="10%" y1="100%" x2="100%" y2="20%"',
    ) +
    gradient("trail", [a, b, mono || t?.gradient[2] || "#619eed"]) +
    gradient("dot", ["#5153f3", "#915cf0"], 'x1="10%" y1="90%" x2="90%" y2="10%"');
  return (
    '<g transform="translate(-226 -300)"><defs>' +
    defs +
    '</defs><path fill="url(#upper)" d="' +
    arc +
    '"/><path fill="url(#lower)" d="' +
    base +
    '"/><path fill="url(#trail)" d="' +
    (small ? "M253 410C219 511 362 458 411 429C334 500 207 514 230 445Z" : sweep) +
    '"/><circle fill="' +
    (mono || "url(#dot)") +
    '" cx="480" cy="321" r="' +
    (small ? 21 : 20) +
    '"/></g>'
  );
}
export const sizes = {
  symbol: [275, 208],
  wordmark: [510, 82],
  stacked: [510, 317],
  horizontal: [676, 112],
};
export const svg = (w, h, body, label = "Orbit Zone", width = w, height = h) =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="' +
  width +
  '" height="' +
  height +
  '" viewBox="0 0 ' +
  w +
  " " +
  h +
  '" role="img" aria-label="' +
  label +
  '"><title>' +
  label +
  "</title>" +
  body +
  "</svg>";
export const group = (body, x, y, s = 1) =>
  '<g transform="translate(' + x + " " + y + ") scale(" + s + ')">' + body + "</g>";
export function logo(type = "stacked", theme, mono, ink) {
  const color = mono || ink || theme?.colors.foreground.hex || signature["Orbit Navy"];
  const word = '<g color="' + color + '" fill="' + color + '">' + lettering + "</g>";
  const symbol = mark(theme, mono);
  return {
    symbol,
    wordmark: word,
    stacked: group(symbol, 124, 0) + group(word, 0, 235),
    horizontal: group(symbol, 0, 1, 0.53) + group(word, 165, 14),
  }[type];
}
export const logoSvg = (type, ...args) => svg(...sizes[type], logo(type, ...args));
export const icon = (small = false) =>
  '<rect width="512" height="512" rx="112" fill="#111325"/>' +
  group(
    mark({ gradient: ["#5550ce", "#626afa", "#986ff6", "#7ee5cb"] }, null, small),
    small ? 28 : 62,
    small ? 85 : 108,
    small ? 1.64 : 1.4,
  );
export async function pair(file, vector, width) {
  save(file + ".svg", vector);
  save(file + ".png", await sharp(Buffer.from(vector)).resize(width).png().toBuffer());
}
export async function buildIdentity() {
  const dir = "02-logos/";
  for (let kind in sizes) {
    await pair(dir + kind + "/orbit-zone", logoSvg(kind), kind === "symbol" ? 1024 : 2048);
    for (let [name, ink] of [
      ["ink", "#181931"],
      ["white", "#ffffff"],
    ])
      await pair(dir + "monochrome/" + kind + "-" + name, logoSvg(kind, null, ink), 1200);
  }
  await pair(dir + "master/orbit-zone", logoSvg("stacked"), 3072);
  await pair(dir + "master/reversed", logoSvg("stacked", null, null, "#ffffff"), 2048);
  for (let [id, t] of Object.entries(themes))
    for (let kind of ["symbol", "horizontal", "stacked"])
      await pair(
        dir + "themed/" + id + "/" + kind,
        logoSvg(kind, t),
        kind === "symbol" ? 512 : 1200,
      );
  const icons = "06-applications/app-icons/",
    fav = dir + "favicon/favicon";
  const tiny = svg(512, 512, icon(true));
  save(fav + ".svg", tiny);
  let frames = [];
  for (let n of [16, 32, 48, 64, 128, 180, 192, 256, 512, 1024]) {
    let file = icons + "orbit-zone-" + n;
    await pair(file, svg(512, 512, icon(n < 48), "Orbit Zone", n, n), n);
    if (n <= 48) {
      const buf = await sharp(Buffer.from(tiny)).resize(n).png().toBuffer();
      frames.push(buf);
      save(fav + "-" + n + ".png", buf);
    }
  }
  const header = Buffer.alloc(54);
  header[2] = 1;
  header[4] = 3;
  let offset = 54;
  frames.forEach((buf, i) => {
    const p = 6 + i * 16;
    header[p] = header[p + 1] = (i + 1) * 16;
    header[p + 4] = 1;
    header[p + 6] = 32;
    header.writeUInt32LE(buf.length, p + 8);
    header.writeUInt32LE(offset, p + 12);
    offset += buf.length;
  });
  save(fav + ".ico", Buffer.concat([header, ...frames]));
  const foundation = "03-foundations/";
  save(foundation + "brand-tokens.json", JSON.stringify({ signature, themes, rules }, null, 2));
  let css =
    '/* Scoped snapshot from globals.css. Use data-orbit="blue-light" on the preview root. */\n';
  let md =
    "# Colour specifications\n\nThe source is src/app/globals.css. OKLCH is authoritative. RGB and HEX are rounded to displayable sRGB. Use primary for actions, accent for selection, muted for quiet surfaces and destructive for destructive actions. Use foreground on a secondary surface for information. Keep chart colours in series order across themes.\n\n## Signature inks\n\n";
  for (let [name, c] of Object.entries(signature))
    md += "- " + name + " " + c + " · RGB " + channels(c) + "\n";
  let checks = 0;
  for (let [id, t] of Object.entries(themes)) {
    css +=
      '[data-orbit="' +
      id +
      '"] {\n' +
      Object.entries(t.colors)
        .map(([k, v]) => "  --" + k + ": " + v.oklch + ";")
        .join("\n") +
      "\n" +
      t.gradient.map((c, i) => "  --orbit-stop-" + i + ": " + c + ";").join("\n") +
      "\n}\n";
    md +=
      "\n## " +
      caps(t.name) +
      " " +
      t.mode +
      "\n\nGradient stops " +
      t.gradient.join(" → ") +
      "\n\n| Role | OKLCH | HEX | RGB |\n|---|---|---|---|\n" +
      Object.entries(t.colors)
        .map(([k, v]) => "| " + k + " | " + v.oklch + " | " + v.hex + " | " + v.rgb + " |")
        .join("\n") +
      "\n";
    const v = vars(t);
    for (let k of [
      "foreground",
      "primary-foreground",
      "secondary-foreground",
      "muted-foreground",
      "accent-foreground",
      "destructive-foreground",
      "success-foreground",
      "warning-foreground",
      "card-foreground",
      "popover-foreground",
      "sidebar-foreground",
      "sidebar-primary-foreground",
      "sidebar-accent-foreground",
      "chart-1",
      "chart-2",
      "chart-3",
      "chart-4",
      "chart-5",
    ]) {
      const bg =
        k.startsWith("chart") || ["foreground", "muted-foreground"].includes(k)
          ? "background"
          : k.replace("-foreground", "");
      if (wcagContrast(v[k], v[bg]) < (k.startsWith("chart") ? 3 : 4.5)) throw Error(id + " " + k);
      checks++;
    }
  }
  save(foundation + "brand-tokens.css", css);
  save(foundation + "colours.md", md);
  console.log(checks, "colour pairs passed");
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await buildIdentity();

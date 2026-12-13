import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import postcss from "postcss";
import { formatHex, rgb, wcagContrast } from "culori";
export const root = fileURLToPath(new URL("../../", import.meta.url));
export const read = (f) => fs.readFileSync(path.join(root, f));
export function save(f, data) {
  let file = path.join(root, f);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}
export const uri = (d, mime = "image/svg+xml") =>
  "data:" + mime + ";base64," + Buffer.from(d).toString("base64");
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
const gradientRoles = {
  ring: ["foreground", "secondary-foreground", "primary", "muted-foreground"],
  sphere: ["accent", "primary", "muted-foreground", "secondary-foreground", "foreground"],
  sweep: ["muted-foreground", "primary", "primary", "primary", "accent-foreground"],
  arc: ["muted-foreground", "primary"],
  satellite: ["muted-foreground", "primary", "accent-foreground"],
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
    const gradient = Object.fromEntries(
      Object.entries(gradientRoles).map(([key, roles]) => [
        key,
        roles.map((role) => colors[role].hex),
      ]),
    );
    themes[name + "-" + mode] = { name, mode, colors, gradient };
  }
export const vars = (t) => Object.fromEntries(Object.entries(t.colors).map(([k, v]) => [k, v.hex]));
export const light = vars(themes["graphite-light"]),
  dark = vars(themes["graphite-dark"]);
export const signature = {
  Foreground: light.foreground,
  Primary: light.primary,
  "Muted ink": light["muted-foreground"],
  Border: light.border,
  Accent: light.accent,
  Background: light.background,
};
export const sources = {
  symbol: "icon only.svg",
  wordmark: "text only.svg",
  stacked: "icon+text stacked.svg",
  horizontal: "icon+text horizontal.svg",
};
export const sizes = {};
const artwork = {};
for (const [kind, name] of Object.entries(sources)) {
  const source = read("07-source/reference/v2/" + name).toString();
  sizes[kind] = source
    .match(/viewBox="0 0 (\d+) (\d+)"/)
    .slice(1)
    .map(Number);
  // Keep the knockout rect inside the mask. Only the artboard is opaque.
  artwork[kind] = source
    .slice(source.indexOf("<defs>"), source.indexOf("</svg>"))
    .replace(/<!--[^]*?-->/g, "")
    .replace(/<rect [^>]*var\(--background\)[^>]*>/, "");
}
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
export function logo(type = "stacked", theme = themes["graphite-light"], mono) {
  // Resolve each gradient independently so rasterizers need no CSS variable support.
  const roles = { o: "ring", word: "sweep", swoosh: "sweep", sat: "satellite", dot: "satellite" };
  const result = artwork[type].replace(
    /<(linear|radial)Gradient id="([^"]+)"[^]*?<\/\1Gradient>/g,
    (block, _, id) => {
      const name = id.split("-").pop();
      const colors = theme.gradient[roles[name] || name];
      if (!colors) throw Error("Unknown gradient " + id);
      let index = 0;
      const resolved = block.replace(
        /style="stop-color: var\([^)]+\)"/g,
        () => 'stop-color="' + colors[index++] + '"',
      );
      if (index !== colors.length) throw Error("Unexpected stop count in " + id);
      return mono ? "" : resolved;
    },
  );
  if (result.includes("var(")) throw Error("Unresolved colour in " + type);
  const clean = result.replace(/^[ \t]*\n/gm, "").trim();
  return mono ? clean.replace(/(fill|stroke)="url\(#[^)]+\)"/g, '$1="' + mono + '"') : clean;
}
export const logoSvg = (type, ...args) => svg(...sizes[type], logo(type, ...args));
export const icon = (small = false) => {
  const scale = small ? 1.06 : 0.9,
    inset = 256 * (1 - scale);
  return (
    '<rect width="512" height="512" rx="112" fill="' +
    dark.background +
    '"/>' +
    group(logo("symbol", themes["graphite-dark"]), inset, inset, scale)
  );
};
export async function pair(file, vector, width) {
  save(file + ".svg", vector);
  save(file + ".png", await sharp(Buffer.from(vector)).resize(width).png().toBuffer());
}
export async function buildIdentity() {
  const dir = "02-logos/";
  for (let kind in sizes) {
    await pair(dir + kind + "/orbit-zone", logoSvg(kind), kind === "symbol" ? 1024 : 2048);
    for (let [name, ink] of [
      ["ink", light.foreground],
      ["white", dark.foreground],
    ])
      await pair(dir + "monochrome/" + kind + "-" + name, logoSvg(kind, undefined, ink), 1200);
  }
  await pair(dir + "master/orbit-zone", logoSvg("stacked"), 3072);
  await pair(dir + "master/reversed", logoSvg("stacked", themes["graphite-dark"]), 2048);
  for (let [id, t] of Object.entries(themes))
    for (let kind of Object.keys(sources))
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
    await pair(file, svg(512, 512, icon(n <= 48), "Orbit Zone", n, n), n);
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
    "# Colour specifications\n\nThe source is src/app/globals.css. OKLCH is authoritative. RGB and HEX are rounded to displayable sRGB. Use primary for actions, accent for selection, muted for quiet surfaces and destructive for destructive actions. Use foreground on a secondary surface for information. Keep chart colours in series order across themes.\n\n## Graphite master\n\n";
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
      Object.entries(t.gradient)
        .flatMap(([name, stops]) =>
          stops.map((c, i) => "  --orbit-" + name + "-" + i + ": " + c + ";"),
        )
        .join("\n") +
      "\n}\n";
    md +=
      "\n## " +
      caps(t.name) +
      " " +
      t.mode +
      "\n\n" +
      Object.entries(t.gradient)
        .map(([name, stops]) => "- " + caps(name) + " · " + stops.join(" → "))
        .join("\n") +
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

// Run from the project root with node tools/orbit-auth/build.mjs.
// This entry never mounts in the App Router. The review file works offline in an opaque iframe.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Script } from "node:vm";
import { build } from "esbuild";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";

const dir = "tools/orbit-auth";
const destination = "output/orbit-auth";
const bundleDir = resolve(destination, ".bundle");
const read = (file) => readFile(file, "utf8");
const data = async (file, type) =>
  `data:${type};base64,${(await readFile(file)).toString("base64")}`;
const fonts = await Promise.all(
  ["roboto-latin-wght-normal", "poppins-latin-500-normal", "poppins-latin-600-normal"].map(
    async (name) => {
      const weight = name.split("-")[2];
      const face = weight === "wght" ? "Roboto Variable" : "Poppins";
      const src = await data(`brand/07-source/fonts/${name}.woff2`, "font/woff2");
      return `@font-face{font-family:"${face}";font-weight:${weight === "wght" ? "100 900" : weight};src:url(${src}) format("woff2")}`;
    },
  ),
);
const assets = {};
for (const name of ["horizontal-white", "symbol-ink"]) {
  assets[name] = await data(`public/orbit-zone/${name}.svg`, "image/svg+xml");
}
const bundle = await build({
  entryPoints: [`${dir}/review.tsx`],
  bundle: true,
  minify: true,
  write: false,
  outdir: bundleDir,
  metafile: true,
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
});
const inputs = Object.keys(bundle.metafile.inputs);
if (
  inputs.some((name) =>
    /@neondatabase|src\/app\/|src\/features\/auth\/server|src\/platform\/(db|env|route-handler)/.test(
      name,
    ),
  )
) {
  throw new Error("Unexpected live authentication or route dependency in prototype");
}
const scriptFile = bundle.outputFiles.find((file) => file.path.endsWith(".js"));
if (!scriptFile) throw new Error("Authentication review did not produce a browser script");
const script = scriptFile.text.replaceAll(/<\/script/gi, "<\\/script");
const componentCss = bundle.outputFiles
  .filter((file) => file.path.endsWith(".css"))
  .map((file) => file.text)
  .join("\n");
new Script(script);
const from = resolve("src/app/globals.css");
const sources = inputs
  .filter((path) => path.startsWith("src/") || path.startsWith(dir))
  .map((path) => `@source "../../${path}";`)
  .join("\n");
const globals = (await read(from)).replace(
  '@import "tailwindcss";',
  '@import "tailwindcss" source(none);\n' + sources,
);
const { css } = await postcss([tailwind({ optimize: true })]).process(globals, { from });
let stage = await read("src/features/auth/client/stage.css");
for (const [name, url] of Object.entries(assets)) {
  stage = stage.replaceAll(`/orbit-zone/${name}.svg`, url);
}
const html = `<!doctype html>
<html lang="en" data-theme="graphite" data-appearance="flat"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'">
<title>Orbit Zone · Authentication preview</title>
<style>${fonts.join("")}${css}${componentCss}${stage}${await read(`${dir}/review.css`)}</style></head>
<body><div id="root"></div><script>${script}</script></body></html>`;
await mkdir(destination, { recursive: true });
await writeFile(`${destination}/index.html`, html);

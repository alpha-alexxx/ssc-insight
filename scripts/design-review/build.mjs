import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Script } from "node:vm";
import { build } from "esbuild";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";

const destination = "output/design-review";
const moduleCss = new Map();
const cssModules = {
  name: "review-css-modules",
  setup(build) {
    build.onLoad({ filter: /\.module\.css$/ }, async (args) => {
      const source = await readFile(args.path, "utf8");
      moduleCss.set(args.path, source);
      const names = [...new Set([...source.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((m) => m[1]))];
      return {
        contents: `export default ${JSON.stringify(Object.fromEntries(names.map((name) => [name, name])))};`,
        loader: "js",
      };
    });
  },
};
const bundle = await build({
  entryPoints: ["scripts/design-review/review.tsx"],
  bundle: true,
  minify: true,
  write: false,
  metafile: true,
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [cssModules],
});
const script = bundle.outputFiles[0].text.replaceAll(/<\/script/gi, "<\\/script");
new Script(script);

const inputs = Object.keys(bundle.metafile.inputs);
const from = resolve("src/app/globals.css");
const sources = inputs
  .filter((path) => path.startsWith("src/") || path.startsWith("scripts/design-review/"))
  .map((path) => `@source "../../${path}";`)
  .join("\n");
const globals = (await readFile(from, "utf8")).replace(
  '@import "tailwindcss";',
  '@import "tailwindcss" source(none);\n' + sources,
);
const { css } = await postcss([tailwind({ optimize: true })]).process(globals, { from });

const font = async (path, family, weight, style = "normal") => {
  const data = (await readFile(path)).toString("base64");
  return `@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${data}) format("woff2")}`;
};
const fonts = [
  await font("brand/07-source/fonts/roboto-latin-wght-normal.woff2", "Roboto Variable", "100 900"),
  await font("brand/07-source/fonts/poppins-latin-500-normal.woff2", "Poppins", "500"),
  await font("brand/07-source/fonts/poppins-latin-600-normal.woff2", "Poppins", "600"),
  await font(
    "node_modules/@fontsource-variable/roboto-mono/files/roboto-mono-latin-wght-normal.woff2",
    "Roboto Mono Variable",
    "100 900",
  ),
];
const reviewCss =
  [...moduleCss.values()].join("\n") + (await readFile("scripts/design-review/review.css", "utf8"));
const html = `<!doctype html>
<html lang="en" data-theme="graphite" data-appearance="subtle"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'">
<title>Orbit Zone · Product UI quality review</title>
<style>${fonts.join("")}${css}${reviewCss}</style></head>
<body><div id="root"></div><script>${script}</script></body></html>`;
await mkdir(destination, { recursive: true });
await writeFile(`${destination}/index.html`, html);
console.log(`Built ${destination}/index.html`);

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Script } from "node:vm";
import tailwind from "@tailwindcss/postcss";
import { build } from "esbuild";
import postcss from "postcss";

const source = "scripts/review/journal";
const output = "output/notebook-studio";
const offline = resolve(source, "preview-offline.tsx");
const bundleDir = resolve(output, ".bundle");
const bundle = await build({
  entryPoints: [resolve(source, "preview-entry.tsx")],
  jsx: "automatic",
  bundle: true,
  minify: true,
  write: false,
  outdir: bundleDir,
  metafile: true,
  define: { "process.env.NODE_ENV": '"production"' },
  alias: Object.fromEntries(
    [
      "next/link",
      "next/navigation",
      "@/features/auth/client",
      "@/features/exams/client/use-exam-scope",
      "@/features/analytics/queries",
      "@/features/attempts/queries",
      "@/features/exams/queries",
      "@/features/study-plan/view-model",
      "next-themes",
      "@/platform/http/browser-api-client",
    ].map((name) => [name, offline]),
  ),
});
const inputs = Object.keys(bundle.metafile.inputs);
if (
  inputs.some((path) =>
    /@neondatabase|src\/platform\/(db|env|route-handler)|src\/features\/journal\/(service|crypto-core)|src\/app\/api/.test(
      path,
    ),
  )
) {
  throw new Error("Unexpected live data dependency in Journal review");
}
const scriptFile = bundle.outputFiles.find((file) => file.path.endsWith(".js"));
const script = scriptFile?.text.replaceAll(/<\/script/gi, "<\\/script");
if (!script) throw new Error("Journal review did not produce a browser script");
const componentCss = bundle.outputFiles
  .filter((file) => file.path.endsWith(".css"))
  .map((file) => file.text)
  .join("\n");
new Script(script);
const from = resolve("src/app/globals.css");
const sources = inputs
  .filter((path) => path.startsWith("src/") || path.startsWith(source))
  .map((path) => `@source "../../${path}";`)
  .join("\n");
const globals = (await readFile(from, "utf8")).replace(
  '@import "tailwindcss";',
  `@import "tailwindcss" source(none);\n${sources}`,
);
const { css } = await postcss([tailwind({ optimize: true })]).process(globals, { from });
const fonts = await Promise.all(
  ["roboto-latin-wght-normal", "poppins-latin-500-normal", "poppins-latin-600-normal"].map(
    async (name) => {
      const weight = name.split("-")[2];
      const file = await readFile(`brand/07-source/fonts/${name}.woff2`, "base64");
      return `@font-face{font-family:"${weight === "wght" ? "Roboto Variable" : "Poppins"}";font-weight:${weight === "wght" ? "100 900" : weight};src:url(data:font/woff2;base64,${file}) format("woff2")}`;
    },
  ),
);
await mkdir(output, { recursive: true });
await writeFile(
  `${output}/index.html`,
  `<!doctype html>
<html lang="en" data-theme="lime" data-appearance="flat"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'">
<title>Journal · Notebook Studio · SSC Insight</title>
<style>${fonts.join("")}${css}${componentCss}${await readFile("src/app/(workspace)/journal/_journal/journal-workspace.css", "utf8")}</style></head>
<body><div id="root"></div><script>${script}</script></body></html>`,
);

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Script } from "node:vm";
import tailwind from "@tailwindcss/postcss";
import { build } from "esbuild";
import postcss from "postcss";

const source = "scripts/journal-preview";
const studio = process.argv.includes("--studio");
const output = studio ? "output/notebook-studio" : "output/journal-review";
const offline = resolve(source, studio ? "studio-offline.tsx" : "offline.tsx");
const bundle = await build({
  entryPoints: [resolve(source, studio ? "studio.tsx" : "app.tsx")],
  jsx: "automatic",
  bundle: true,
  minify: true,
  write: false,
  metafile: true,
  define: { "process.env.NODE_ENV": '"production"' },
  alias: Object.fromEntries(
    [
      "next/link",
      "next/navigation",
      "@/lib/auth/client",
      "@/components/exam-context",
      "@/lib/queries/analytics",
      "@/lib/queries/attempts",
      "@/lib/queries/exams",
      "@/lib/plan/view-model",
      ...(studio ? ["next-themes", "@/lib/api-client"] : ["@tanstack/react-query"]),
    ].map((name) => [name, offline]),
  ),
});
const inputs = Object.keys(bundle.metafile.inputs);
if (
  inputs.some((path) =>
    /@neondatabase|src\/lib\/(auth\/|api\.|db\.|journal\/(service|crypto-core))|src\/app\/api/.test(
      path,
    ),
  )
) {
  throw new Error("Unexpected live data dependency in Journal review");
}
const script = bundle.outputFiles[0].text.replaceAll(/<\/script/gi, "<\\/script");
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
<title>Journal · ${studio ? "Notebook Studio R2" : "Five workspaces"} · SSC Insight</title>
<style>${fonts.join("")}${css}${await readFile(studio ? "src/app/(workspace)/journal/_journal/new/studio.css" : `${source}/review.css`, "utf8")}</style></head>
<body><div id="root"></div><script>${script}</script></body></html>`,
);

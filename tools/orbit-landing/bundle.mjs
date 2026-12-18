import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Script } from "node:vm";
import { build } from "esbuild";
import tailwind from "@tailwindcss/postcss";
import postcss from "postcss";

export const folder = "tools/orbit-landing";
export const destination = "output/orbit-landing";
export const read = (path) => readFile(path, "utf8");
export const data = async (path, mime) =>
  "data:" + mime + ";base64," + (await readFile(path)).toString("base64");

async function fonts() {
  const files = [
    ["Roboto Variable", "100 900", "brand/07-source/fonts/roboto-latin-wght-normal"],
    ...[400, 500, 600, 700].map((weight) => [
      "Poppins",
      weight,
      "brand/07-source/fonts/poppins-latin-" + weight + "-normal",
    ]),
    ["Anton", 400, "node_modules/@fontsource/anton/files/anton-latin-400-normal"],
  ];
  return (
    await Promise.all(
      files.map(
        async ([face, weight, path]) =>
          `@font-face{font-family:"${face}";font-weight:${weight};font-display:swap;src:url(${await data(path + ".woff2", "font/woff2")}) format('woff2')}`,
      ),
    )
  ).join("");
}
async function artworkRules() {
  let artwork = "";
  for (const mode of ["dark", "light"]) {
    const assets = await Promise.all(
      ["horizontal", "wordmark", "symbol"].map(
        async (name) =>
          `--${name}:url(${await data(`brand/02-logos/themed/blue-${mode}/${name}.svg`, "image/svg+xml")});`,
      ),
    );
    artwork += `html${mode === "dark" ? ".dark" : ":not(.dark)"}{${assets.join("")}}`;
  }
  return artwork;
}
export async function bundle(entry) {
  const output = await build({
    entryPoints: [folder + "/" + entry + ".tsx"],
    loader: { ".frag": "text" },
    bundle: true,
    write: false,
    minify: true,
    metafile: true,
    outdir: destination,
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "validated-plan",
        setup(builder) {
          builder.onResolve({ filter: /^server-only$/ }, (args) =>
            args.importer.endsWith("/landing/plan-data.ts")
              ? { path: "server-only", namespace: "plan" }
              : undefined,
          );
          builder.onLoad({ filter: /.*/, namespace: "plan" }, () => ({ contents: "" }));
        },
      },
    ],
  });
  const paths = Object.keys(output.metafile.inputs);
  if (
    paths.some((path) =>
      /src\/platform\/(db|env|route-handler)|src\/features\/auth\/server|@neondatabase|generated\/prisma|src\/app\/.*(page|route)\.tsx?$/.test(
        path,
      ),
    )
  )
    throw Error("Unexpected live dependency in preview");
  const sources = paths
    .filter((path) => path.startsWith("src/") || path.startsWith(folder))
    .map((path) => '@source "../../' + path + '";')
    .join("\n");
  const from = resolve("src/app/globals.css");
  const globals = (await read(from)).replace(
    '@import "tailwindcss";',
    '@import "tailwindcss" source(none);\n' + sources,
  );
  const { css } = await postcss([tailwind({ optimize: true })]).process(globals, { from });
  const part = (extension) =>
    output.outputFiles.find((item) => item.path.endsWith(extension))?.text ?? "";
  const script = part(".js").replaceAll(/<\/script/gi, "<\\/script");
  new Script(script);
  const licenses = await Promise.all(
    [
      "node_modules/@fontsource/anton/LICENSE",
      "brand/07-source/fonts/Poppins-LICENSE.txt",
      "brand/07-source/fonts/Roboto-LICENSE.txt",
    ].map(read),
  );
  const styles = [await fonts(), css, part(".css"), await artworkRules()].join("\n");
  return (
    title,
    config = {},
  ) => `<!doctype html><html class="dark" data-theme="blue" data-appearance="subtle" lang="en"><head>
 <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'">
 <title>Orbit Zone · ${title}</title><style>${styles}</style></head><body>
 <div id="root"></div><script type="application/json" id="config">${JSON.stringify(config).replaceAll("<", "\\u003c")}</script><script>${script}</script>
 <!-- ${licenses.join("\n").replaceAll("--", "- -")} --></body></html>`;
}

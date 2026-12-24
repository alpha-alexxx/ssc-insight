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
const browserMocks = {
  name: "review-browser-mocks",
  setup(build) {
    const virtual = (path, contents) => ({
      contents,
      loader: "js",
      resolveDir: resolve("."),
    });
    build.onResolve({ filter: /^next\/navigation$/ }, () => ({
      path: "next-navigation",
      namespace: "review-mock",
    }));
    build.onLoad({ filter: /.*/, namespace: "review-mock" }, (args) => {
      if (args.path === "next-navigation")
        return virtual(
          args.path,
          `export const usePathname = () => "/ask";
export const useRouter = () => ({
  push() {},
  replace() {},
  refresh() {},
  back() {},
  forward() {},
  prefetch() {},
});
export const useSearchParams = () => new URLSearchParams();`,
        );
      return undefined;
    });
    build.onResolve({ filter: /^next\/link$/ }, () => ({
      path: "next-link",
      namespace: "review-mock",
    }));
    build.onLoad({ filter: /^next-link$/, namespace: "review-mock" }, () =>
      virtual(
        "next-link",
        `import React from "react";
export default function Link({ href, children, transitionTypes, prefetch, replace, scroll, ...props }) {
  return React.createElement("a", { href: typeof href === "string" ? href : "#", ...props }, children);
}`,
      ),
    );
    build.onResolve({ filter: /^@\/features\/auth\/client$/ }, () => ({
      path: "auth-client",
      namespace: "review-mock",
    }));
    build.onLoad({ filter: /^auth-client$/, namespace: "review-mock" }, () =>
      virtual(
        "auth-client",
        `export const authClient = {
  signOut: async () => undefined,
  useSession: () => ({ data: { user: { id: "review", email: "review@example.test", name: "Review" } }, isPending: false, error: null, refetch: async () => {} }),
  getSession: async () => ({ data: { user: { id: "review", email: "review@example.test", name: "Review" } }, error: null }),
};`,
      ),
    );
    build.onResolve({ filter: /^@\/features\/exams\/client\/use-exam-scope$/ }, () => ({
      path: "exam-context",
      namespace: "review-mock",
    }));
    build.onLoad({ filter: /^exam-context$/, namespace: "review-mock" }, () =>
      virtual(
        "exam-context",
        `const exams = {
  builtIn: [{ id: "cgl", name: "SSC CGL", tiers: [{ id: "tier2", label: "Tier 2 — Paper I" }] }],
  customExams: [],
  activeExamId: "cgl",
  activeTierId: "tier2",
  enabledTiers: ["cgl:tier2"],
};
const scope = {
  exams,
  failed: false,
  activeExamId: "cgl",
  activeTierId: "tier2",
  activeScopeKey: "cgl:tier2",
  activeShape: null,
  resolveShape: () => null,
  examLabel: () => "SSC CGL · Tier 2 — Paper I",
  targetForTier: () => null,
  activeTarget: null,
  percentileFor: () => null,
  peersFor: () => [],
  refresh: () => undefined,
};
export function useExamScope() { return scope; }`,
      ),
    );
  },
};
const debug = process.argv.includes("--debug");
const bundle = await build({
  entryPoints: ["scripts/review/design/preview.tsx"],
  bundle: true,
  conditions: debug ? ["development", "browser", "import", "default"] : undefined,
  minify: !debug,
  sourcemap: debug ? "inline" : undefined,
  write: false,
  metafile: true,
  jsx: "automatic",
  define: {
    "process.env": "{}",
    "process.env.NODE_ENV": '"development"',
    "process.platform": '"browser"',
    "process.emit": "undefined",
  },
  plugins: [browserMocks, cssModules],
});
const script = bundle.outputFiles[0].text.replaceAll(/<\/script/gi, "<\\/script");
new Script(script);

const inputs = Object.keys(bundle.metafile.inputs);
const from = resolve("src/app/globals.css");
const sources = inputs
  .filter((path) => path.startsWith("src/") || path.startsWith("scripts/review/design/"))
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
  await font(
    "node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2",
    "Instrument Sans Variable",
    "100 900",
  ),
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
  [...moduleCss.values()].join("\n") +
  (await readFile("scripts/review/design/preview.css", "utf8"));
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

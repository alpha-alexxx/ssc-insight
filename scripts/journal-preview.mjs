import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, "output/journal-preview");
const port = Number(process.env.JOURNAL_PREVIEW_PORT ?? 4174);
await mkdir(output, { recursive: true });
await build({
  absWorkingDir: root,
  entryPoints: ["scripts/journal-preview/app.tsx"],
  outdir: output,
  bundle: true,
  format: "esm",
  platform: "browser",
  jsx: "automatic",
  loader: { ".woff2": "file", ".woff": "file", ".ttf": "file" },
  define: { "process.env.NODE_ENV": '"development"' },
  plugins: [
    {
      name: "preview-only-adapters",
      setup(bundler) {
        bundler.onResolve({ filter: /^next\/(navigation|link)$/ }, () => ({
          path: path.join(root, "scripts/journal-preview/navigation.tsx"),
        }));
        bundler.onResolve({ filter: /\/auth\/client$/ }, () => ({
          path: "auth",
          namespace: "preview",
        }));
        bundler.onLoad({ filter: /.*/, namespace: "preview" }, () => ({
          contents:
            'export const authClient = { signOut: async () => ({ error: { message: "Synthetic preview only" } }) };',
        }));
      },
    },
  ],
});
const stylesheet = path.join(root, "src/app/globals.css");
const css = await postcss([tailwind({ base: root })]).process(await readFile(stylesheet, "utf8"), {
  from: stylesheet,
});
await writeFile(path.join(output, "theme.css"), css.css);
await writeFile(
  path.join(output, "index.html"),
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Journal design preview · Synthetic data</title><link rel="stylesheet" href="/theme.css"><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>`,
);
const types = {
  ".css": "text/css",
  ".js": "text/javascript",
  ".html": "text/html",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};
createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    const filename = pathname === "/" ? "index.html" : pathname.slice(1);
    const target = path.resolve(output, filename);
    if (!target.startsWith(output + path.sep)) throw new Error("Invalid path");
    const body = await readFile(target);
    response.writeHead(200, {
      "Content-Type": types[path.extname(target)] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end("Not found");
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`Journal review: http://127.0.0.1:${port} (synthetic data; no database access)`);
});

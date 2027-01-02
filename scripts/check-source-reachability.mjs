#!/usr/bin/env node

import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { dirname, join, normalize } from "node:path";

const ROOTS = ["src", "tests", "scripts", "tools"];
const CODE = /\.(?:ts|tsx|mts|mjs|cjs)$/;
const MODULE = /\.(?:ts|tsx|mts|mjs|cjs|css|json)$/;
const APP_ENTRY =
  /^src\/app\/(?:.*\/)?(?:page|layout|template|route|loading|error|global-error|not-found|default|robots|sitemap)\.tsx?$/;

async function filesUnder(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name).replaceAll("\\", "/");
    if (entry.isDirectory()) files.push(...(await filesUnder(path)));
    else files.push(path);
  }
  return files;
}

const modules = [];
for (const root of ROOTS) {
  modules.push(
    ...(await filesUnder(root)).filter(
      (path) => MODULE.test(path) && !path.includes("/generated/"),
    ),
  );
}
const moduleSet = new Set(modules);
const declared = new Set(
  modules.filter(
    (path) => path.startsWith("tests/") && (path.endsWith(".test.ts") || path.endsWith(".spec.ts")),
  ),
);
for (const path of modules) {
  if (path.includes(".test.") || path.includes(".spec.")) declared.add(path);
}

const explicit = JSON.parse(await readFile("scripts/source-entrypoints.json", "utf8"));
declared.add("scripts/source-entrypoints.json");
for (const paths of Object.values(explicit)) {
  for (const path of paths) declared.add(path);
}

const packageJson = JSON.parse(await readFile("package.json", "utf8"));
for (const command of Object.values(packageJson.scripts ?? {})) {
  for (const match of command.matchAll(
    /(?:node|tsx)\s+((?:scripts|tools)\/[^\s"'&]+\.(?:mjs|mts|ts|tsx))/g,
  )) {
    if (moduleSet.has(match[1])) declared.add(match[1]);
  }
}

async function liveDocs(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name).replaceAll("\\", "/");
    if (entry.isDirectory()) {
      if (path === "docs/design" || path === "docs/revamp") continue;
      files.push(...(await liveDocs(path)));
    } else if (path.endsWith(".md")) files.push(path);
  }
  return files;
}

for (const path of await liveDocs("docs")) {
  const text = await readFile(path, "utf8");
  for (const match of text.matchAll(/(?:scripts|tools)\/[a-zA-Z0-9_./-]+/g)) {
    if (CODE.test(match[0]) && moduleSet.has(match[0])) declared.add(match[0]);
  }
}

function resolveImport(importer, request) {
  let base;
  if (request.startsWith("@/")) base = "src/" + request.slice(2);
  else if (request.startsWith(".")) base = normalize(join(dirname(importer), request));
  else return;
  const candidates = [
    base,
    ...[".ts", ".tsx", ".mts", ".mjs", ".cjs", ".js", ".json", ".css"].map(
      (extension) => base + extension,
    ),
    ...["ts", "tsx", "mts", "mjs", "cjs", "js"].map((extension) =>
      join(base, "index." + extension),
    ),
  ].map((path) => path.replaceAll("\\", "/"));
  return candidates.find((path) => moduleSet.has(path));
}

const edges = new Map();
for (const path of modules.filter((path) => CODE.test(path))) {
  if (APP_ENTRY.test(path)) declared.add(path);
  const text = await readFile(path, "utf8");
  const imports = [];
  for (const match of text.matchAll(
    /(?:from\s*|import\s*\(\s*|import\s*|require\s*\(\s*)["']([^"']+)["']/g,
  )) {
    const resolved = resolveImport(path, match[1]);
    if (resolved) imports.push(resolved);
  }
  edges.set(path, imports);
}

for (const path of [...declared]) {
  if (existsSync(path)) continue;
  console.error(`Declared entrypoint does not exist: ${path}`);
  declared.delete(path);
  process.exitCode = 1;
}

const reached = new Set();
const queue = [...declared];
while (queue.length) {
  const path = queue.pop();
  if (!path || reached.has(path)) continue;
  reached.add(path);
  for (const dependency of edges.get(path) ?? []) queue.push(dependency);
}

const unreachable = modules
  .filter((path) => ROOTS.some((root) => path.startsWith(root + "/")) && !reached.has(path))
  .sort();

if (unreachable.length) {
  console.error("Modules without a framework, command, test, or documented entrypoint:\n");
  for (const path of unreachable) console.error(`- ${path}`);
  process.exitCode = 1;
} else if (!process.exitCode) {
  console.log(
    `Reachability passed for ${reached.size} declared or imported modules out of ${modules.length} tracked modules.`,
  );
}

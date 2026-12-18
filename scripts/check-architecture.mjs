#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { cruise } from "dependency-cruiser";

const FEATURE = /^src\/features\/([^/]+)\//;

const result = await cruise(["src"], {
  ruleSet: { forbidden: [], allowed: [], required: [] },
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "src/generated/" },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      extensions: [".ts", ".tsx", ".mts", ".cts", ".js", ".mjs", ".cjs", ".json"],
    },
  },
});

if (result.exitCode !== 0) {
  console.error("Dependency analysis failed before the architecture checks could run.");
  process.exit(result.exitCode);
}

const modules = result.output.modules;
const bySource = new Map(modules.map((module) => [module.source, module]));
const failures = [];

function featureOf(path) {
  return path.match(FEATURE)?.[1];
}

function isPublicFeatureEntry(path) {
  const inside = featureOf(path);
  if (!inside) return false;
  const relative = path.slice(`src/features/${inside}/`.length);
  // Legacy feature modules expose their named top-level files while migration
  // continues. The client directory is the public browser boundary. Server
  // implementations and tool internals remain private.
  return !relative.includes("/") || relative.startsWith("client/");
}

for (const sourceModule of modules) {
  const fromFeature = featureOf(sourceModule.source);
  for (const dependency of sourceModule.dependencies) {
    if (dependency.resolved.startsWith("node_modules/")) continue;
    if (!dependency.resolved.startsWith("src/")) continue;

    const toFeature = featureOf(dependency.resolved);
    if (toFeature && !isPublicFeatureEntry(dependency.resolved) && fromFeature !== toFeature) {
      failures.push(
        `${sourceModule.source} imports private feature code ${dependency.resolved}; use its public entry`,
      );
    }
  }
}

function importsServerOnly(source, seen = new Set()) {
  if (seen.has(source)) return false;
  seen.add(source);
  const sourceModule = bySource.get(source);
  if (!sourceModule) return false;
  for (const dependency of sourceModule.dependencies) {
    if (dependency.dependencyTypes?.includes("type-only")) continue;
    if (dependency.module === "server-only" || dependency.resolved === "server-only") return true;
    if (dependency.resolved.startsWith("src/") && importsServerOnly(dependency.resolved, seen)) {
      return true;
    }
  }
  return false;
}

for (const sourceModule of modules) {
  if (!sourceModule.source.endsWith(".tsx") && !sourceModule.source.endsWith(".ts")) continue;
  const contents = await readFile(sourceModule.source, "utf8");
  if (!/^\s*["']use client["']/.test(contents)) continue;
  if (importsServerOnly(sourceModule.source)) {
    failures.push(`${sourceModule.source} is a client entry but can reach a server-only module`);
  }
}

if (failures.length) {
  console.error("Architecture boundaries failed:\n");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(
    `Architecture boundaries passed across ${modules.length} source modules and ${modules.reduce(
      (count, module) => count + module.dependencies.length,
      0,
    )} dependencies.`,
  );
}

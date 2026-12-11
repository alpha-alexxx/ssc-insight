import { test } from "node:test";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Naming-convention enforcement (docs/engineering-playbook.md §2).
 *
 * Source files are kebab-case, with an allowlist for framework-reserved
 * filenames (Next.js App Router and special files) and Prisma-generated
 * output. The goal is not to relitigate existing names one by one — this
 * test keeps NEW files from drifting away from the convention.
 */

const ROOT = join(import.meta.dirname, "..", "src");

/** Next.js / tooling-reserved filenames (case-sensitive, exact). */
const RESERVED = new Set([
  "page.tsx",
  "layout.tsx",
  "template.tsx",
  "route.ts",
  "error.tsx",
  "global-error.tsx",
  "loading.tsx",
  "not-found.tsx",
  "default.tsx",
  "proxy.ts",
  "middleware.ts",
  "instrumentation.ts",
  "instrumentation-client.ts",
  "next-env.d.ts",
]);

/** Kebab-case file stem with optional .module / .test / .stories infix segments: journal.module.css, usage.test.ts. */
function isKebabFile(name: string): boolean {
  return /^[a-z0-9]+([.-][a-z0-9]+)*\.(ts|tsx|css)$/.test(name);
}

/** Kebab-case folder name (no extension): calendar, error-log. */
function isKebabFolder(name: string): boolean {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(name);
}

/** Folders are kebab-case, or Next route groups/dynamic segments, or private _folders. */
function isAllowedFolder(name: string): boolean {
  if (name.startsWith("_")) return isKebabFolder(name.slice(1));
  if (/^\(.*\)$/.test(name)) return /^[(][a-z0-9-]+[)]$/.test(name);
  if (/^\[.*\]$/.test(name)) {
    // Dynamic segments: kebab-case or camelCase (multi-word params read better as
    // params.itemId than params["item-id"], so camelCase stays allowed here).
    return /^\[+[a-zA-Z0-9.]*[a-zA-Z0-9]+\]+$/.test(name);
  }
  return isKebabFolder(name);
}

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "generated") continue; // Prisma output (gitignored)
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (!isAllowedFolder(entry)) files.push(`FOLDER ${full}`);
      walk(full, files);
    } else if (/\.(ts|tsx|css)$/.test(entry)) {
      if (!RESERVED.has(entry) && !isKebabFile(entry)) files.push(`FILE ${full}`);
    }
  }
  return files;
}

test("source filenames and folders are kebab-case (framework-reserved names exempt)", () => {
  const violations = walk(ROOT);
  if (violations.length > 0) {
    console.error("Naming violations found (see docs/engineering-playbook.md §2):");
    for (const v of violations) console.error("  " + v);
  }
  if (violations.length !== 0) throw new Error(`${violations.length} naming violation(s)`);
});

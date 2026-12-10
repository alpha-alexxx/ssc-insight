/**
 * Migration gate: token discipline in the UI.
 *
 * Check A — no hardcoded colors in the migrated UI.
 * Scans src/ for:
 *  - hex literals (#rgb / #rrggbb[aa])
 *  - rgb()/rgba()/hsl()/oklch() literals
 *  - Tailwind palette utilities (text-red-500, bg-emerald-600/10, amber-3, …)
 * Comment-only lines are ignored (they often document the colors that were
 * removed).
 *
 * Check B — no dangling custom-property references.
 * Every var(--name) used in src/ must be defined in globals.css or a CSS
 * module, or assigned inline somewhere in src/ (style={{ "--name": … }}).
 * This is the regression guard for the 2026-12 dangling-token bug where an
 * entire component-token layer was dropped while 49 usages kept referencing
 * it (square corners, missing easing). External prefixes (e.g. --tw-*) are
 * exempt.
 *
 * Allowlist (recorded, deliberate):
 *  - src/components/google-glyph.tsx      Google brand colors (brand mark)
 *  - src/components/code-block.tsx       syntax-highlight content pairs
 *  - src/components/*art*.ts / empty-state art data files (pixel art data)
 *  - src/generated/**                     Prisma client
 *  - svg path `fill="none"` etc. in icon data files
 *  - CSS mask luminance (`rgb(0 0 0 / …)`, `#000`/`#fff` in mask contexts)
 *    — reviewed per file, kept minimal.
 *  - journal collection color DATA — the built-in collection palette is
 *    content persisted/echoed as hex identities, not styling.
 *
 * Run: npx tsx scripts/check-ui-tokens.ts            (both checks)
 *      npx tsx scripts/check-ui-tokens.ts --dangling-only
 *        (only the dangling-var check — the part that is currently green;
 *        the hardcoded-color debt is tracked in docs/revamp/deletion-report.md
 *        until it reaches zero, at which point the full gate joins CI)
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const DANGLING_ONLY = process.argv.includes("--dangling-only");

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const ALLOW = [
  /^src\/components\/google-glyph\.tsx$/, // Google brand colors
  /^src\/components\/code-block\.tsx$/, // syntax-highlight content pairs
  /^src\/components\/.*art.*\.(ts|tsx)$/, // empty-state decorative art data
  /^src\/components\/coo-/,
  /^src\/components\/hide-/,
  /^src\/components\/fetch-/,
  /^src\/components\/cast-sprite/,
  /^src\/components\/fluted-footer\.tsx$/, // canvas dither/pixel art generation
  /^src\/generated\//,
  /^src\/app\/globals\.css$/, // token definitions + css masks
  /^src\/lib\/theme-style\.ts$/, // palette swatch definitions (oklch data)
  // journal collection color DATA: the built-in collection palette is
  // persisted/echoed content (hex identities chosen by the journal feature),
  // not styling. Converting to tokens would change stored values.
  /^src\/lib\/journal\/core\.ts$/,
  /^src\/app\/\(workspace\)\/journal\/_journal\/new\/model\.ts$/,
  /^src\/app\/\(workspace\)\/journal\/_journal\/new\/preview\.tsx$/,
  /^src\/app\/\(workspace\)\/journal\/_journal\/new\/workspace\.tsx$/,
];

// Tailwind default palette names (v4 keeps these as utilities).
const PALETTE =
  "red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone";
const PALETTE_CLASS = new RegExp(
  `(?:text|bg|border|ring|fill|stroke|from|to|via|shadow|outline|decoration|divide|accent|caret)-(?:${PALETTE})-(?:50|100|200|300|400|500|600|700|800|900|950)`,
);
const HEX = /#(?:[0-9a-fA-F]{3,4}){1,2}\b/;
const FUNC_COLOR = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/;

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|css)$/.test(entry)) out.push(p);
  }
  return out;
}

function isAllowed(rel: string): boolean {
  return ALLOW.some((re) => re.test(rel));
}

const files = walk(join(ROOT, "src"));
const violations: string[] = [];

/** Comment-only lines are skipped: they routinely name the colors that were
 *  removed ("the hardcoded #111111 palette is replaced by …"). */
const isCommentLine = (line: string) => /^\s*(\/\/|\/\*|\*|#)/.test(line) || /^\s\*[^/]/.test(line);

for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, "/");
  if (isAllowed(rel)) continue;
  const text = readFileSync(file, "utf8");
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    if (isCommentLine(line)) return;
    const hits: string[] = [];
    const cls = line.match(PALETTE_CLASS);
    if (cls) hits.push(cls[0]);
    if (HEX.test(line) && !/mask|gradient/i.test(line)) {
      const h = line.match(HEX);
      if (h) hits.push(h[0]);
    }
    if (
      FUNC_COLOR.test(line) &&
      !/ask-image|mask/i.test(line) &&
      !/color-mix\(in oklab, oklch\(/.test(line)
    )
      hits.push("rgb/hsl/oklch-func");
    if (hits.length) {
      // oklch() in globals.css token definitions is the token system itself;
      // inline var() color-mix() usages are token-based. Only flag literals.
      if (rel === "src/app/globals.css" && /oklch\(/.test(line) && /--/.test(line)) return;
      violations.push(`${rel}:${i + 1}  ${hits.join(", ")}  |  ${line.trim().slice(0, 100)}`);
    }
  });
}

/* ---------- Check B: dangling custom-property references ---------- */

const DEFINED = new Set<string>(); // --name defined in css
const ASSIGNED = new Set<string>(); // --name assigned inline in tsx/ts
const USED = new Map<string, string>(); // --name -> first usage location

const VAR_DEF = /(^|[\s"'\[])(--[a-zA-Z][\w-]*)["']?(?:\s*as\s+[\w.]+)?\s*\]?\s*:/g;
const VAR_SET = /setProperty\(\s*["'](--[a-zA-Z][\w-]*)["']/g;
const VAR_USE = /var\((--[a-zA-Z][\w-]*)/g;

/** Dynamic template-literal names (var(--chart-${n})) cannot be resolved
 *  statically: a captured name ending in "-" or followed by "$" marks one. */
const isDynamicName = (name: string, line: string, match: string) => {
  if (name.endsWith("-")) return true;
  const after = line.indexOf(match) + match.length;
  // var(--name, <fallback>) is an optional-override pattern: it degrades
  // gracefully when undefined, so it is not a dangling reference.
  if (line[after] === "," || line[after] === "$") return true;
  return false;
};

for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, "/");
  const text = readFileSync(file, "utf8");
  if (file.endsWith(".css")) {
    for (const m of text.matchAll(VAR_DEF)) DEFINED.add(m[2]);
  } else {
    // inline assignments: style={{ "--name": … }}, ["--name" as string]: …,
    // and el.style.setProperty("--name", …)
    for (const m of text.matchAll(VAR_DEF)) ASSIGNED.add(m[2]);
    for (const m of text.matchAll(VAR_SET)) ASSIGNED.add(m[1]);
  }
}

for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, "/");
  if (rel === "src/app/globals.css") continue; // definitions, not usages
  const text = readFileSync(file, "utf8");
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    if (isCommentLine(line)) return;
    for (const m of line.matchAll(VAR_USE)) {
      const name = m[1];
      if (name.startsWith("--tw-") || name.startsWith("--animateicons-")) continue;
      // Tailwind v4 ships its theme as CSS vars; those are framework-defined.
      // Broad namespaces we never shadow with same-prefix house tokens, plus
      // EXACT framework names only where our own tokens share the prefix
      // (--radius-card/-panel/… and --ease-out-soft are house tokens).
      if (
        /^--(?:color|font|spacing|blur|perspective|leading|tracking|breakpoint|container)-/.test(
          name,
        ) ||
        /^--radius-(?:xs|sm|md|lg|xl|2xl|3xl|4xl|none)$/.test(name) ||
        /^--shadow-(?:2xs|xs|sm|md|lg|xl|2xl|none)$/.test(name) ||
        /^--ease-(?:linear|in|out|in-out)$/.test(name)
      )
        continue;
      if (isDynamicName(name, line, m[0])) continue;
      if (DEFINED.has(name) || ASSIGNED.has(name)) continue;
      if (!USED.has(name)) USED.set(name, `${rel}:${i + 1}`);
    }
  });
}

const dangling: string[] = [];
for (const [name, where] of USED) {
  dangling.push(`${where}  var(${name}) is referenced but never defined or assigned in src/`);
}

/* ---------- Report ---------- */

let failed = false;
if (DANGLING_ONLY) {
  if (dangling.length === 0) {
    console.log("check-ui-tokens: PASS — every var(--*) reference resolves");
  } else {
    console.log(`check-ui-tokens: FAIL — ${dangling.length} dangling custom-property references`);
    console.log(dangling.join("\n"));
    failed = true;
  }
  process.exit(failed ? 1 : 0);
}
if (violations.length === 0) {
  console.log("check-ui-tokens: PASS — no hardcoded colors in src/");
} else {
  console.log(`check-ui-tokens: FAIL — ${violations.length} hardcoded-color lines`);
  console.log(violations.join("\n"));
  failed = true;
}
if (dangling.length === 0) {
  console.log("check-ui-tokens: PASS — every var(--*) reference resolves");
} else {
  console.log(`check-ui-tokens: FAIL — ${dangling.length} dangling custom-property references`);
  console.log(dangling.join("\n"));
  failed = true;
}
process.exit(failed ? 1 : 0);

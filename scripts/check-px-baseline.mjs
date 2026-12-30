#!/usr/bin/env node
/**
 * PX gate — SSCINSIGHT design-token enforcement (Phase 2).
 *
 * Fails when an authored `px` value appears in src CSS/TSX/TS files and is
 * not on the baseline. The baseline (.stylelint-px-baseline.json) records a
 * per-file count for each LOCAL px declaration key, e.g. `text-[13px]`,
 * `padding:16px`, or `blur(3px)`. Matching locally keeps an existing value
 * baselined when unrelated classes on the same line change, while still
 * failing new declarations or added copies. The baseline shrinks as Phase 3
 * migrates surfaces onto rem/tokens. Entries are removed ONLY by real
 * migration — never to make a check pass (programme §13.8).
 *
 * Platform-unavoidable categories are exempt by rule (documented in
 * docs/design-system/css-audit.md §3): 1px hairline borders, box-shadow
 * offsets, outline widths, view-transition translate distances, and
 * `<dialog>` element defaults.
 *
 * Usage:
 *   node scripts/check-px-baseline.mjs            # gate (exit 1 on new px)
 *   node scripts/check-px-baseline.mjs --update   # regenerate baseline
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const BASELINE_FILE = path.join(ROOT, ".stylelint-px-baseline.json");
const SRC_DIRS = ["src"];
const EXTS = ["css", "tsx", "ts"];
// Dirs whose px usage is generated or third-party.
const IGNORE_PATHS = ["src/generated/", "node_modules/"];

// Unavoidable px contexts: applied per matched line.
const UNAVOIDABLE = [
  /^\s*(border(-top|-right|-bottom|-left)?|outline(-width)?|box-shadow|translate|inset(-block|-inline)?(-start|-end)?):\s*([^;]*;)?/,
];

const PX_TOKEN = /\b-?\d+(?:\.\d+)?px\b/g;
const PROPERTY_NAME = /(?:--[A-Za-z_][\w-]*|[A-Za-z_$][\w$-]*)\s*$/;
// Characters that end a Tailwind utility/property prefix before `[`.
const PREFIX_STOP = /[\s"'`<>=(){};,[\]]/;

/**
 * Derive local declaration keys for every px token on a stripped line.
 * Tailwind arbitrary values (`text-[13px]`, `@md:text-[14px]`) keep their
 * wrapper; CSS/JS declarations keep `property:value`; remaining values use
 * their enclosing function call or the bare token.
 */
export function pxKeys(text) {
  const keys = [];
  const seenBracketPositions = new Set();
  for (const match of text.matchAll(PX_TOKEN)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const token = match[0];

    // 1. Tailwind/CSS arbitrary bracket value: keep the whole utility token.
    let depth = 0;
    let open = -1;
    for (let i = start - 1; i >= 0; i--) {
      const ch = text[i];
      if (ch === "]") depth++;
      else if (ch === "[") {
        if (depth === 0) {
          open = i;
          break;
        }
        depth--;
      }
    }
    let close = -1;
    if (open !== -1) {
      let d = 0;
      for (let i = open; i < text.length; i++) {
        if (text[i] === "[") d++;
        else if (text[i] === "]") {
          d--;
          if (d === 0) {
            close = i;
            break;
          }
        }
      }
    }
    if (open !== -1 && close !== -1 && close >= end) {
      const inner = text.slice(open, close + 1);
      let p = open;
      while (p > 0 && !PREFIX_STOP.test(text[p - 1])) p--;
      const prefix = text.slice(p, open);
      const isArbitraryProperty = /^\[(?:--)?[A-Za-z][\w-]*:/.test(inner);
      const looksLikeArray = /[{}]/.test(inner) || /\s/.test(inner);
      if (!looksLikeArray && (prefix !== "" || isArbitraryProperty)) {
        if (!seenBracketPositions.has(open)) {
          seenBracketPositions.add(open);
          keys.push(`${prefix}${inner}`);
        }
        continue;
      }
    }

    // 2. Declaration context: the nearest valid `property:` before the token
    // within the current `; { }` segment. Ternary colons (`? ... : ...`) do
    // not end with a property word, so they are skipped.
    let segStart = 0;
    for (let i = start - 1; i >= 0; i--) {
      if (`;{}`.includes(text[i])) {
        segStart = i + 1;
        break;
      }
    }
    const segment = text.slice(segStart, start);
    let property = null;
    for (let i = segment.length - 1; i >= 0; i--) {
      if (segment[i] !== ":") continue;
      const matchProp = segment.slice(0, i).match(PROPERTY_NAME);
      if (matchProp) {
        property = matchProp[0].trim();
        break;
      }
    }
    if (property) {
      keys.push(`${property}:${token}`);
      continue;
    }

    // 3. Enclosing function call, e.g. `blur(3px)` or `translateX(8px)`.
    let parenDepth = 0;
    let openParen = -1;
    for (let i = start - 1; i >= 0; i--) {
      const ch = text[i];
      if (ch === ")") parenDepth++;
      else if (ch === "(") {
        if (parenDepth === 0) {
          openParen = i;
          break;
        }
        parenDepth--;
      }
    }
    if (openParen !== -1) {
      const fn = text.slice(0, openParen).match(/(?:--[A-Za-z_][\w-]*|[A-Za-z_$][\w$-]*)\s*$/);
      if (fn) {
        keys.push(`${fn[0].trim()}(${token})`);
        continue;
      }
    }

    keys.push(`px:${token}`);
  }
  return keys;
}

/** ripgrep for `Npx` tokens in a file, returning local declaration hits. */
function scanFile(file) {
  const rel = path.relative(ROOT, file);
  if (IGNORE_PATHS.some((p) => rel.startsWith(p))) return [];
  let out;
  try {
    out = execFileSync(
      "rg",
      ["-n", "--no-heading", "-e", String.raw`\b-?\d+(?:\.\d+)?px\b`, file],
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] },
    );
  } catch (err) {
    if (err.status === 1) return []; // no matches in this file
    throw err;
  }
  const lines = out.split("\n").filter(Boolean);
  const hits = [];
  for (const line of lines) {
    const colon = line.indexOf(":");
    const lineNo = Number.parseInt(line.slice(0, colon), 10);
    if (!Number.isFinite(lineNo)) continue;
    let text = line.slice(colon + 1);
    // Strip comments before matching: px mentions inside /* ... */ are
    // documentation (e.g. "/* 4px */" token annotations), not authored values.
    text = text.replace(/\/\*[^]*?\*\//g, "").replace(/\/\/.*$/g, "");
    if (!/\b-?\d+(?:\.\d+)?px\b/.test(text)) continue;
    if (UNAVOIDABLE.some((re) => re.test(text))) continue;
    if (/\/\/\s*px-gate: unavoidable/.test(text)) continue;
    const trimmed = text.trim();
    for (const key of pxKeys(trimmed)) hits.push({ rel, lineNo, text: trimmed, key });
  }
  return hits;
}

function listFiles() {
  const extArgs = EXTS.map((e) => `-g *.${e}`).join(" ");
  const dirArgs = SRC_DIRS.join(" ");
  const out = execFileSync("rg", ["--files", ...extArgs.split(" "), dirArgs], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return out
    .split("\n")
    .filter(Boolean)
    .map((f) => path.join(ROOT, f));
}

function loadBaseline() {
  if (!existsSync(BASELINE_FILE)) return {};
  return JSON.parse(readFileSync(BASELINE_FILE, "utf8"));
}

function run() {
  const update = process.argv.includes("--update");
  const baseline = loadBaseline();
  const files = listFiles();
  /** @type {Record<string, Record<string, number>>} */
  const newBaseline = {};
  let violations = 0;
  let baselined = 0;

  for (const file of files) {
    const hits = scanFile(file);
    if (hits.length === 0) continue;
    const rel = path.relative(ROOT, file);
    const entries = baseline[rel];
    const allowed =
      entries && typeof entries === "object" && !Array.isArray(entries) ? { ...entries } : {};
    const counts = {};
    for (const hit of hits) {
      if (update) {
        counts[hit.key] = (counts[hit.key] ?? 0) + 1;
        baselined += 1;
        continue;
      }
      if ((allowed[hit.key] ?? 0) > 0) {
        allowed[hit.key] -= 1;
        baselined += 1;
      } else {
        violations += 1;
        console.error(`✖ ${rel}:${hit.lineNo}  ${hit.key}  |  ${hit.text}`);
      }
    }
    if (update && Object.keys(counts).length > 0) {
      newBaseline[rel] = Object.fromEntries(
        Object.keys(counts)
          .sort()
          .map((key) => [key, counts[key]]),
      );
    }
  }

  if (update) {
    writeFileSync(BASELINE_FILE, JSON.stringify(newBaseline, null, 2) + "\n");
    const fileCount = Object.keys(newBaseline).length;
    console.log(
      `px baseline regenerated: ${baselined} entries across ${fileCount} files (${BASELINE_FILE})`,
    );
    return;
  }

  const total = baselined + violations;
  if (violations === 0) {
    console.log(`✓ px gate: no new px values (baselined: ${baselined}; baseline must only shrink)`);
    process.exit(0);
  }
  console.error(
    `\npx gate FAILED: ${violations} new px value(s) not on the baseline (${total} total hits). ` +
      `Migrate to rem/tokens (docs/design-system/css-audit.md §4) instead of updating the baseline.`,
  );
  process.exit(1);
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) run();

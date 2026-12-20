#!/usr/bin/env node
/**
 * PX gate — SSCINSIGHT design-token enforcement (Phase 2).
 *
 * Fails when an authored `px` value appears in src CSS/TSX/TS files and is
 * not on the baseline. The baseline (.stylelint-px-baseline.json) holds
 * "file:line:text" entries generated from the Phase 1 CSS audit and shrinks
 * as Phase 3 migrates surfaces onto rem/tokens. Entries are removed ONLY by
 * real migration — never to make a check pass (programme §13.8).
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

/** ripgrep for `Npx` tokens in a file, returning hits; exit 1 = no matches. */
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
    const second = line.indexOf(":", colon + 1);
    // rg format for a file argument: "line:text"
    const lineNo = Number.parseInt(line.slice(0, colon), 10);
    if (!Number.isFinite(lineNo)) continue;
    let text = line.slice(colon + 1);
    // Strip comments before matching: px mentions inside /* ... */ are
    // documentation (e.g. "/* 4px */" token annotations), not authored values.
    text = text.replace(/\/\*[^]*?\*\//g, "").replace(/\/\/.*$/g, "");
    if (!/\b-?\d+(?:\.\d+)?px\b/.test(text)) continue;
    if (UNAVOIDABLE.some((re) => re.test(text))) continue;
    if (/\/\/\s*px-gate: unavoidable/.test(text)) continue;
    hits.push({ rel, lineNo, text: text.trim() });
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
  /** @type {Record<string, string[]>} */
  const newBaseline = {};
  let violations = 0;
  let baselined = 0;

  for (const file of files) {
    const hits = scanFile(file);
    if (hits.length === 0) continue;
    const rel = path.relative(ROOT, file);
    const entries = baseline[rel] ?? [];
    // Match by declaration TEXT, not line number: pre-existing entries stay
    // baselined when surrounding lines shift (insertions above them), while
    // a *new* px declaration (text not seen before) still fails. Line
    // numbers are kept in the baseline only for reporting.
    const entryTexts = new Set(entries.map((e) => e.replace(/^\d+:/, "")));
    const kept = [];
    for (const hit of hits) {
      const key = `${hit.lineNo}:${hit.text}`;
      if (entryTexts.has(hit.text)) {
        kept.push(key);
        baselined += 1;
        continue;
      }
      if (update) {
        kept.push(key);
        baselined += 1;
      } else {
        violations += 1;
        console.error(`✖ ${rel}:${hit.lineNo}  ${hit.text}`);
      }
    }
    if (kept.length > 0) newBaseline[rel] = kept.sort((a, b) => Number(a) - Number(b));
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

run();

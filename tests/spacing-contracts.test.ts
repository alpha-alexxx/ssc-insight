import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { cn } from "../src/lib/utils";

const ROOT = join(import.meta.dirname, "..");
const css = readFileSync(join(ROOT, "src/app/globals.css"), "utf8");

const REFINED_PRIMITIVES = [
  "src/components/button.tsx",
  "src/components/button.module.css",
  "src/components/badge.tsx",
  "src/components/alert.tsx",
  "src/components/field.tsx",
  "src/components/input.tsx",
  "src/components/textarea.tsx",
  "src/components/dialog.tsx",
  "src/components/ui/table.tsx",
] as const;

test("spacing primitives use consistent 4px steps", () => {
  const block = css.match(/\/\* Spacing primitives:[\s\S]*?\/\* Spacing relationships:/)?.[0];
  assert.ok(block, "the spacing primitive block must exist");

  const tokens = [...block.matchAll(/--space-(\d+):\s*([\d.]+)rem;/g)].map(([, step, rem]) => ({
    step: Number(step),
    rem: Number(rem),
  }));
  assert.ok(tokens.length >= 16, "the scale must cover the working range");

  for (const { step, rem } of tokens) {
    assert.equal(rem * 16, step * 4, `--space-${step} must resolve to ${step * 4}px`);
    assert.equal((rem * 16) % 4, 0, `--space-${step} must sit on the 4px grid`);
  }
});

test("relationship tokens preserve the proximity order", () => {
  const expected = [
    ["attached", 1],
    ["related", 2],
    ["grouped", 3],
    ["region", 4],
    ["section", 8],
  ] as const;

  for (const [name, step] of expected) {
    assert.match(
      css,
      new RegExp(`--space-${name}:\\s*var\\(--space-${step}\\)`),
      `--space-${name} must resolve to --space-${step}`,
    );
  }
});

test("component decisions and Tailwind aliases stay tokenized", () => {
  const componentTokens = [
    ["--control-height", "--space-8"],
    ["--control-height-sm", "--space-7"],
    ["--control-height-lg", "--space-9"],
    ["--control-pad-x", "--space-grouped"],
    ["--control-pad-y", "--space-attached"],
    ["--control-gap", "--space-related"],
    ["--label-gap", "--space-attached"],
    ["--panel-pad", "--space-region"],
    ["--card-pad", "--space-region"],
    ["--table-cell-pad-y", "--space-related"],
    ["--table-cell-pad-x", "--space-grouped"],
  ] as const;

  for (const [token, source] of componentTokens) {
    assert.match(css, new RegExp(`${token}:\\s*var\\(${source}\\)`));
  }

  for (const alias of ["attached", "related", "grouped", "region", "section"]) {
    assert.match(css, new RegExp(`--spacing-${alias}:\\s*var\\(--space-${alias}\\)`));
  }
  assert.match(css, /--spacing:\s*var\(--space-1\)/);
});

test("refined primitives do not add fractional or arbitrary spacing utilities", () => {
  const fractional = /(?<![-\w])-?(?:[mp][trblxy]?|gap(?:-[xy])?|space-[xy])-\d+\.\d+\b/;
  const arbitrary = /(?<![-\w])-?(?:[mp][trblxy]?|gap(?:-[xy])?)-\[(?!env\()[^\]]+\]/;

  for (const file of REFINED_PRIMITIVES) {
    const source = readFileSync(join(ROOT, file), "utf8");
    assert.doesNotMatch(source, fractional, `${file} still has fractional spacing`);
    assert.doesNotMatch(source, arbitrary, `${file} still has arbitrary spacing`);
  }
});

test("button spacing stays on the token scale", () => {
  const source = readFileSync(join(ROOT, "src/components/button.module.css"), "utf8");
  const spacing = [...source.matchAll(/--button-(?:height|pad-x|icon-gap):\s*([^;]+);/g)].map(
    (match) => match[1].trim(),
  );

  assert.ok(spacing.length > 0);
  for (const value of spacing) {
    assert.match(value, /^(?:var\(--space-\d+\)|0)$/);
  }
  assert.match(source, /--button-height:\s*var\(--space-11\)/);
  assert.match(source, /--button-icon-gap:\s*var\(--space-2\)/);
});

test("named spacing utilities still respect component className overrides", () => {
  assert.equal(cn("gap-grouped p-region", "gap-2 p-4"), "gap-2 p-4");
  assert.equal(cn("pl-control-x pr-related", "pl-3 pr-2"), "pl-3 pr-2");
  assert.equal(cn("gap-attached px-related", "gap-region"), "px-related gap-region");
});

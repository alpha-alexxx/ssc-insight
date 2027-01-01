import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { cn } from "../src/components/ui/class-names";

const ROOT = join(import.meta.dirname, "..");
const css = readFileSync(join(ROOT, "src/app/globals.css"), "utf8");

const REFINED_PRIMITIVES = [
  "src/components/ui/button.tsx",
  "src/components/ui/button.module.css",
  "src/components/ui/badge.tsx",
  "src/components/ui/alert.tsx",
  "src/components/ui/field.tsx",
  "src/components/ui/input.tsx",
  "src/components/ui/textarea.tsx",
  "src/components/ui/dialog.tsx",
  "src/components/ui/table.tsx",
] as const;

function filesUnder(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

const AUTH_ROUTE_SOURCES = [
  ...filesUnder(join(ROOT, "src/features/auth/client")),
  ...filesUnder(join(ROOT, "src/app/(auth)")),
  join(ROOT, "src/components/ui/theme-toggle.tsx"),
]
  .filter((path) => path.endsWith(".ts") || path.endsWith(".tsx"))
  .filter((path) => !path.endsWith(".test.ts"));

const DASHBOARD_SLICE_SOURCES = [
  ...filesUnder(join(ROOT, "src/app/(workspace)/dashboard")),
  join(ROOT, "src/features/analytics/client/dashboard-overview.tsx"),
  join(ROOT, "src/features/analytics/client/dashboard-panels.tsx"),
  join(ROOT, "src/features/analytics/client/performance-preview.tsx"),
  join(ROOT, "src/features/ai/client/ai-coach-card.tsx"),
  join(ROOT, "src/components/ui/metric-card.tsx"),
  join(ROOT, "src/components/ui/metric-chart.tsx"),
  join(ROOT, "src/features/attempts/client/attempt-outcome-card.tsx"),
].filter((path) => path.endsWith(".tsx"));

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
  const source = readFileSync(join(ROOT, "src/components/ui/button.module.css"), "utf8");
  const spacing = [...source.matchAll(/--button-(?:height|pad-x|icon-gap):\s*([^;]+);/g)].map(
    (match) => match[1].trim(),
  );

  assert.ok(spacing.length > 0);
  for (const value of spacing) {
    assert.match(value, /^(?:var\(--space-\d+\)|0)$/);
  }
  assert.match(source, /--button-height:\s*var\(--space-9\)/);
  assert.match(source, /--button-icon-gap:\s*var\(--space-2\)/);
  assert.match(
    source,
    /var\(--tap-min\)/,
    "coarse pointers keep the touch box on the shared button",
  );
});

test("named spacing utilities still respect component className overrides", () => {
  assert.equal(cn("gap-grouped p-region", "gap-2 p-4"), "gap-2 p-4");
  assert.equal(cn("pl-control-x pr-related", "pl-3 pr-2"), "pl-3 pr-2");
  assert.equal(cn("gap-attached px-related", "gap-region"), "px-related gap-region");
});

test("authentication route code uses no fractional or arbitrary spacing utilities", () => {
  const fractional = /(?<![-\w])-?(?:[mp][trblxy]?|gap(?:-[xy])?|space-[xy])-\d+\.\d+\b/;
  const arbitrary = /(?<![-\w])-?(?:[mp][trblxy]?|gap(?:-[xy])?)-\[(?!env\()[^\]]+\]/;

  for (const file of AUTH_ROUTE_SOURCES) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, fractional, `${file} still has fractional spacing`);
    assert.doesNotMatch(source, arbitrary, `${file} still has arbitrary spacing`);
  }
});

test("authentication stage margins, padding, and gaps resolve through spacing tokens", () => {
  const source = readFileSync(join(ROOT, "src/features/auth/client/stage.css"), "utf8");
  const declarations = [
    ...source.matchAll(/^\s*(?:margin(?:-[a-z]+)?|padding(?:-[a-z]+)?|gap)\s*:\s*([^;]+);/gm),
  ];

  assert.ok(declarations.length > 0);
  for (const match of declarations) {
    assert.doesNotMatch(
      match[1],
      /\d+(?:\.\d+)?(?:px|rem)\b/,
      `raw fixed spacing remains in "${match[0].trim()}"`,
    );
  }

  assert.match(source, /--oz-depth:\s*color-mix/);
  assert.doesNotMatch(source, /--space\s*:/);
  assert.doesNotMatch(source, /var\(--space\)/);
});

test("auth interaction atoms use relationship tokens without changing their motion", () => {
  const theme = readFileSync(join(ROOT, "src/components/ui/theme-toggle.tsx"), "utf8");
  const otp = readFileSync(join(ROOT, "src/features/auth/client/otp-rail.tsx"), "utf8");

  assert.match(theme, /h-10 items-center rounded-full bg-muted p-attached/);
  assert.match(theme, /gap-related pl-related pr-region/);
  assert.match(theme, /transform 460ms/);

  assert.match(otp, /height: var\(--space-16\)/);
  assert.match(otp, /mt-related flex .* gap-attached/);
  assert.match(otp, /animation: lh-otp-shake 440ms/);
  assert.match(otp, /transition: transform 320ms/);
});

test("dashboard slice uses relationship tokens on the 4px grid", () => {
  const fractional = /(?<![-\w])-?(?:[mp][trblxy]?|gap(?:-[xy])?|space-[xy])-\d+\.\d+\b/;
  const arbitrary = /(?<![-\w])-?(?:[mp][trblxy]?|gap(?:-[xy])?)-\[(?!env\()[^\]]+\]/;
  const smallNumeric =
    /(?<![-\w])-?(?:[mp][trblxy]?|gap(?:-[xy])?|space-[xy])-(?:0\.\d+|1(?:\.\d+)?|2(?:\.\d+)?|3(?:\.\d+)?|4(?:\.\d+)?)\b/;

  for (const file of DASHBOARD_SLICE_SOURCES) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, fractional, `${file} still has fractional spacing`);
    assert.doesNotMatch(source, arbitrary, `${file} still has arbitrary spacing`);
    assert.doesNotMatch(source, smallNumeric, `${file} still has an unnamed small spacing step`);
  }
});

test("dashboard slice preserves its existing motion contracts", () => {
  const week = readFileSync(
    join(ROOT, "src/app/(workspace)/dashboard/_dashboard/week-strip.tsx"),
    "utf8",
  );
  const metrics = readFileSync(join(ROOT, "src/components/ui/metric-card.tsx"), "utf8");
  const plan = readFileSync(
    join(ROOT, "src/app/(workspace)/dashboard/_dashboard/dashboard-plan-sections.tsx"),
    "utf8",
  );

  assert.match(week, /transition-colors duration-150/);
  assert.match(week, /motion-reduce:active:translate-y-0/);
  assert.match(metrics, /transition-\[width\] duration-300/);
  assert.match(plan, /hover:bg-accent motion-reduce:transition-none/);
});

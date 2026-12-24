import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppearancePanel } from "../src/features/settings/client/appearance-panel";
import { ThemeStyleProvider } from "../src/components/ui/theme-style-provider";
import { APPEARANCES, DENSITIES, THEMES } from "../src/platform/theme-style";

const appearanceSource = readFileSync(
  new URL("../src/features/settings/client/appearance-panel.tsx", import.meta.url),
  "utf8",
);

function importNames(modulePath: string) {
  const match = Array.from(
    appearanceSource.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["'];/g),
  ).find(([, , importedFrom]) => importedFrom === modulePath);
  assert.ok(match, `missing import from ${modulePath}`);
  return match[1]
    .split(",")
    .map((name) => name.trim().replace(/^type\s+/, ""))
    .filter(Boolean);
}

function matchCount(source: string, pattern: RegExp) {
  return Array.from(source.matchAll(pattern)).length;
}

test("Appearance consumes canonical palette and surface options", () => {
  assert.deepEqual(importNames("@/platform/theme-style"), ["APPEARANCES", "DENSITIES", "THEMES"]);
  assert.deepEqual(importNames("@/components/ui/theme-style-provider"), ["useThemePrefs"]);

  assert.equal(THEMES.length, 6);
  assert.deepEqual(
    APPEARANCES.map((a) => a.value),
    ["flat", "subtle", "expressive"],
  );
  assert.equal(matchCount(appearanceSource, /THEMES\.map\(/g), 1);
});

test("appearance does not revive the obsolete style axis", () => {
  assert.doesNotMatch(appearanceSource, /data-style|mira|sera|StyleId|setStyle/);
  assert.doesNotMatch(appearanceSource, /toggle-group|ToggleGroup/i);
});

test("palette and appearance choices route through the provider (never localStorage direct)", () => {
  assert.match(
    appearanceSource,
    /\{\s*theme,\s*setTheme,\s*appearance,\s*setAppearance,\s*density,\s*setDensity,\s*mode,\s*setMode,?\s*\}\s*=\s*useThemePrefs\(\)/,
  );
  assert.doesNotMatch(appearanceSource, /localStorage\.setItem/);
});

const markup = renderToStaticMarkup(
  createElement(ThemeStyleProvider, null, createElement(AppearancePanel)),
);

test("the two native radio groups expose the six palette swatches and three workspace samples", () => {
  const groups = [...markup.matchAll(/<fieldset[^>]*>(.*?)<\/fieldset>/gs)].map(
    (match) => match[1],
  );
  assert.equal(groups.length, 2);
  const [palettes, surfaces] = groups;
  assert.equal(matchCount(palettes, /type="radio"/g), THEMES.length);
  assert.equal(matchCount(surfaces, /type="radio"/g), APPEARANCES.length);
  for (const { id } of THEMES) assert.ok(palettes.includes('data-theme="' + id + '"'));
  for (const { value, label, description } of APPEARANCES) {
    assert.ok(surfaces.includes('data-appearance="' + value + '"'));
    assert.ok(surfaces.includes('aria-label="' + label + '"'));
    assert.ok(surfaces.includes(description));
  }
  for (const role of ["background", "sidebar", "primary", "highlight", "progress"]) {
    assert.ok(surfaces.includes("var(--gradient-" + role + ")"));
  }
});

test("the Hairline color mode control retains Light, System and Dark", () => {
  // Color mode + density are both segmented radiogroups.
  assert.equal(matchCount(markup, /role="radiogroup"/g), 2);
  for (const mode of ["light", "system", "dark"])
    assert.ok(markup.includes('data-segment="' + mode + '"'));
  assert.match(appearanceSource, /onValueChange=\{\(next\) => setMode\(next as typeof mode\)\}/);
  assert.match(appearanceSource, /setAppearance\(value\)/);
});

test("the density control offers compact and roomy through the provider", () => {
  assert.deepEqual(
    DENSITIES.map((d) => d.value),
    ["compact", "roomy"],
  );
  assert.match(appearanceSource, /setDensity\(next as typeof density\)/);
  assert.ok(markup.includes('data-segment="compact"'));
  assert.ok(markup.includes('data-segment="roomy"'));
});

test("the public landing scopes Blue and Subtle locally and retains its mode toggle", () => {
  const story = readFileSync(
    new URL("../src/components/landing/orbit/landing.tsx", import.meta.url),
    "utf8",
  );
  const home = readFileSync(
    new URL("../src/components/landing/orbit/home.tsx", import.meta.url),
    "utf8",
  );
  assert.match(story, /data-theme="blue"\s+data-appearance="subtle"/);
  assert.match(home, /<ThemeToggle/);
  assert.match(home, /useThemePrefs/);
  assert.doesNotMatch(story + home, /setAppearance|localStorage/);
});

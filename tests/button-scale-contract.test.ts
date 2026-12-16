import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { resolveButtonSize } from "../src/components/button-size-provider";

const css = readFileSync(new URL("../src/components/button.module.css", import.meta.url), "utf8");
const controlCss = readFileSync(
  new URL("../src/components/control-size.module.css", import.meta.url),
  "utf8",
);
const source = readFileSync(new URL("../src/components/button.tsx", import.meta.url), "utf8");
const workspaceLayout = readFileSync(
  new URL("../src/app/(workspace)/layout.tsx", import.meta.url),
  "utf8",
);

function desktopSize(size: string) {
  const match = css.match(new RegExp(`\\.geometry\\[data-size="${size}"\\] \\{([^}]+)\\}`));
  assert.ok(match, `missing the ${size} button scale`);
  return match[1];
}

function property(block: string, name: string) {
  const match = block.match(new RegExp(`${name}:\\s*([^;]+);`));
  assert.ok(match, `missing ${name}`);
  return match[1].trim();
}

test("shared button sizes derive geometry from their type", () => {
  const expected = {
    xs: ["0.75rem", "2em", "0.666667em", "0.333333em"],
    md: ["0.875rem", "2.5714285714285716em", "1.1428571428571428em", "0.5714285714285714em"],
    lg: ["0.875rem", "2.857142857142857em", "1.7142857142857144em", "0.5714285714285714em"],
  } as const;

  for (const [size, [fontSize, height, padding, gap]] of Object.entries(expected)) {
    const block = desktopSize(size);

    assert.equal(property(block, "--button-font-size"), fontSize);
    assert.equal(property(block, "--button-height"), height);
    assert.equal(property(block, "--button-pad-x"), padding);
    assert.equal(property(block, "--button-icon-gap"), gap);
  }

  assert.match(css, /--button-icon-size:\s*1em;/);
  assert.doesNotMatch(css, /\dpx\b/, "button geometry must not use fixed pixel lengths");
});

test("the compact action scale is shared by buttons and navigation rows", () => {
  const compact = controlCss.match(/\.sm \{([^}]+)\}/);
  assert.ok(compact, "missing the compact action scale");
  assert.equal(property(compact[1], "--control-size-height"), "2rem");
  assert.equal(property(compact[1], "--control-size-font"), "0.75rem");
  assert.equal(property(compact[1], "--control-size-pad-x"), "0.75rem");
  assert.equal(property(compact[1], "--control-size-icon"), "0.75rem");
  assert.equal(property(compact[1], "--control-size-gap"), "0.375rem");

  assert.match(css, /--button-height:\s*var\(--control-size-height\);/);
  assert.match(css, /--button-pad-x:\s*var\(--control-size-pad-x\);/);
  assert.match(css, /--button-icon-gap:\s*var\(--control-size-gap\);/);
  assert.match(css, /\.geometry\[data-size="sm"\] svg\s*\{[^}]*var\(--button-icon-size\)/);
});

test("phone heights preserve the touch floor through em ratios", () => {
  assert.match(css, /@media \(max-width: 39\.9375rem\)/);
  assert.match(css, /--button-height:\s*3\.6666666666666665em;/);
  assert.match(css, /--button-height:\s*3\.142857142857143em;/);
  assert.match(css, /--button-height:\s*3\.4285714285714284em;/);
  assert.match(
    controlCss,
    /@media \(max-width: 39\.9375rem\)\s*\{\s*\.sm\s*\{\s*--control-size-height:\s*2\.75rem;/,
  );
});

test("animated icon geometry follows the shared em scale", () => {
  assert.match(source, /inlineSize: showLeadingSlot \? "var\(--button-icon-size\)" : 0/);
  assert.match(source, /marginInlineEnd: showLeadingSlot \? "var\(--button-icon-gap\)" : 0/);
  assert.match(source, /border-\[0\.125em\]/);
  assert.match(source, /translateX\(-0\.3em\)/);
  assert.match(source, /marginInlineStart: "var\(--button-icon-gap\)"/);
});

test("icon-only shape is independent from button density", () => {
  assert.match(source, /iconOnly\?: boolean/);
  assert.match(source, /size = "auto"/);
  assert.match(source, /const resolvedSize = resolveButtonSize\(size, inheritedSize\)/);
  assert.match(source, /data-size=\{resolvedSize\}/);
  assert.match(source, /iconOnly \? styles\.iconOnly : ""/);
  assert.doesNotMatch(css, /data-size="icon"/);
});

test("auto keeps public defaults while the workspace inherits compact size", () => {
  assert.equal(resolveButtonSize("auto", "md"), "md");
  assert.equal(resolveButtonSize("auto", "sm"), "sm");
  assert.equal(resolveButtonSize("lg", "sm"), "lg");
  assert.match(workspaceLayout, /<ButtonSizeProvider size="sm">/);
});

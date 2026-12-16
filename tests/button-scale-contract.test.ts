import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("../src/components/button.module.css", import.meta.url), "utf8");
const source = readFileSync(new URL("../src/components/button.tsx", import.meta.url), "utf8");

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
    sm: ["0.75rem", "2.666666666666667em", "1em", "0.5em"],
    md: ["0.875rem", "2.5714285714285716em", "1.1428571428571428em", "0.5714285714285714em"],
    lg: ["0.875rem", "2.857142857142857em", "1.7142857142857144em", "0.5714285714285714em"],
    icon: ["0.875rem", "2.5714285714285716em", "0", "0"],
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

test("phone heights preserve the touch floor through em ratios", () => {
  assert.match(css, /@media \(max-width: 39\.9375rem\)/);
  assert.match(css, /--button-height:\s*3\.6666666666666665em;/);
  assert.match(css, /--button-height:\s*3\.142857142857143em;/);
  assert.match(css, /--button-height:\s*3\.4285714285714284em;/);
});

test("animated icon geometry follows the shared em scale", () => {
  assert.match(source, /inlineSize: showLeadingSlot \? "var\(--button-icon-size\)" : 0/);
  assert.match(source, /marginInlineEnd: showLeadingSlot \? "var\(--button-icon-gap\)" : 0/);
  assert.match(source, /border-\[0\.125em\]/);
  assert.match(source, /translateX\(-0\.3em\)/);
  assert.match(source, /marginInlineStart: "var\(--button-icon-gap\)"/);
});

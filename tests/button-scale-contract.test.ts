import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(
  new URL("../src/components/ui/button.module.css", import.meta.url),
  "utf8",
);
const source = readFileSync(new URL("../src/components/ui/button.tsx", import.meta.url), "utf8");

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

test("shared button sizes map geometry to the spacing scale", () => {
  const expected = {
    xs: ["0.75rem", "var(--space-6)", "var(--space-2)", "var(--space-1)"],
    sm: ["0.75rem", "var(--space-8)", "var(--space-3)", "var(--space-2)"],
    md: ["0.875rem", "var(--space-9)", "var(--space-4)", "var(--space-2)"],
    lg: ["0.875rem", "var(--space-10)", "var(--space-6)", "var(--space-2)"],
    icon: ["0.875rem", "var(--space-9)", "0", "0"],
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

test("phone buttons stay compact while coarse pointers get a touch box", () => {
  const phone = css.slice(css.indexOf("@media (max-width: 39.9375rem)"));
  assert.ok(phone.length > 0, "missing the phone button scale");
  const expected = {
    xs: "var(--space-7)",
    sm: "var(--space-8)",
    md: "var(--space-9)",
    lg: "var(--space-10)",
    icon: "var(--space-9)",
  };
  for (const [size, height] of Object.entries(expected)) {
    assert.match(
      phone,
      new RegExp(
        `\\.geometry\\[data-size="${size}"\\]\\s*\\{[^}]*--button-height:\\s*${height.replace(/[()]/g, "\\$&")};`,
      ),
      `phone ${size} keeps its compact height`,
    );
  }
  assert.ok(!phone.includes("--space-11"), "phone buttons no longer inflate to the touch floor");
  assert.match(css, /@media \(pointer: coarse\)/);
  assert.match(css, /\.geometry:not\(\.link\)::after/);
  assert.match(css, /inline-size:\s*max\(100%, var\(--tap-min\)\)/);
  assert.match(css, /block-size:\s*max\(100%, var\(--tap-min\)\)/);
});

test("animated icon geometry follows the shared em scale", () => {
  assert.match(source, /inlineSize: showLeadingSlot \? "var\(--button-icon-size\)" : 0/);
  assert.match(source, /marginInlineEnd: showLeadingSlot \? "var\(--button-icon-gap\)" : 0/);
  assert.match(source, /<Icon name="loading"/);
  assert.match(source, /translateX\(-0\.3em\)/);
  assert.match(source, /marginInlineStart: "var\(--button-icon-gap\)"/);
});

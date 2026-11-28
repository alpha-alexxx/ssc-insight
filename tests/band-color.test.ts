import assert from "node:assert/strict";
import { test } from "node:test";
import { bandColor, progressFraction } from "../src/lib/band-color";

test("the band scale anchors exactly at the five pinned colors", () => {
  assert.equal(bandColor(0), "var(--destructive)");
  assert.equal(
    bandColor(0.25),
    "color-mix(in oklab, var(--destructive) 42%, var(--progress))",
  );
  assert.equal(bandColor(0.5), "var(--progress)");
  assert.equal(
    bandColor(0.75),
    "color-mix(in oklab, var(--warning) 50%, var(--success))",
  );
  assert.equal(bandColor(1), "var(--success)");
});

test("in-between fractions interpolate toward the next anchor", () => {
  // 60% sits 40% of the way from orange to the 75% green+gold anchor: the
  // mix assigns that percentage to the upper anchor over the lower one.
  assert.match(bandColor(0.6), /^color-mix\(in oklab/);
  assert.match(
    bandColor(0.6),
    /color-mix\(in oklab, var\(--warning\) 50%, var\(--success\)\) 40%, var\(--progress\)\)/,
  );
  // 90% is 60% of the way from green+gold to green.
  assert.match(bandColor(0.9), /var\(--success\) 60%/);
  // 10% is 40% of the way from red to rust.
  assert.match(
    bandColor(0.1),
    /var\(--destructive\) 42%, var\(--progress\)\) 40%, var\(--destructive\)\)/,
  );
});

test("fractions clamp and reject nonsense", () => {
  assert.equal(bandColor(-0.4), "var(--destructive)");
  assert.equal(bandColor(1.5), "var(--success)");
  assert.equal(bandColor(Number.NaN), "var(--destructive)");
  assert.equal(bandColor(Number.POSITIVE_INFINITY), "var(--success)");
});

test("progress fractions need a populated day and stay in range", () => {
  assert.equal(progressFraction(undefined), null);
  assert.equal(progressFraction({ done: 0, total: 0 }), null);
  assert.equal(progressFraction({ done: 2, total: 4 }), 0.5);
  assert.equal(progressFraction({ done: 4, total: 3 }), 1);
  assert.equal(progressFraction({ done: -1, total: 4 }), 0);
});

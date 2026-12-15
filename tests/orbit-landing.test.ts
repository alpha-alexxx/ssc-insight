import assert from "node:assert/strict";
import { test } from "node:test";
import { deviceAt, visibility } from "../src/components/landing/orbit/timing";
import { moonPoint, moons, orbitBounds } from "../src/components/landing/orbit/orbit";

test("five independent moon targets stay on screen through a full orbit", () => {
  assert.equal(new Set(moons.map((moon) => moon.id)).size, 5);
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [430, 932],
    [768, 1024],
    [1024, 768],
    [1440, 900],
    [1920, 1080],
  ]) {
    const bounds = orbitBounds(width, height);
    for (let step = 0; step <= 1440; step++) {
      const targets = moons.map((_, index) =>
        moonPoint(bounds, Math.PI * 2 * (index / moons.length + step / 1440)),
      );
      for (const target of targets) {
        assert.ok(Math.abs(target.left) + 22 <= width / 2);
        assert.ok(target.top >= 22 && target.top <= bounds.lowest + 0.001);
        const surface =
          bounds.crest + bounds.radius - Math.sqrt(bounds.radius ** 2 - target.left ** 2);
        assert.ok(target.top + 22 <= surface);
        for (const other of targets) {
          if (other === target) continue;
          assert.ok(
            Math.max(Math.abs(target.left - other.left), Math.abs(target.top - other.top)) >= 44,
          );
        }
      }
    }
  }
});

test("recordings change at tablet and computer breakpoints", () => {
  assert.equal(deviceAt(320), "phone");
  assert.equal(deviceAt(639), "phone");
  assert.equal(deviceAt(640), "tablet");
  assert.equal(deviceAt(1023), "tablet");
  assert.equal(deviceAt(1024), "computer");
  assert.equal(deviceAt(1920), "computer");
});

test("scene opacity follows viewport position in either direction", () => {
  const values = [1200, 860, 500, -330, -600];
  const opacity = (top: number) => {
    const { enter, exit } = visibility(top, top + 500, 1000, 0);
    return Math.min(enter, exit);
  };
  const forward = values.map(opacity);
  assert.deepEqual(forward, values.toReversed().map(opacity).reverse());
  assert.deepEqual(
    forward.map((value) => Math.round(value * 100)),
    [0, 50, 100, 50, 0],
  );
  assert.ok(visibility(860, 1360, 1000, 0.05).enter < opacity(860));
  assert.deepEqual(visibility(430, 680, 500, 0.05), visibility(860, 1360, 1000, 0.05));
});

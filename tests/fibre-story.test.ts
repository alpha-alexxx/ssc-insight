import assert from "node:assert/strict";
import { test } from "node:test";
import {
  followScroll,
  scrollForTime,
  seededRandom,
  STORY,
  storyTime,
  track,
} from "../src/components/landing/fibre-story-core";

test("story mapping preserves every authored beat and reverses exactly", () => {
  for (const [scroll, time] of [
    [0, 3.2],
    [2.5, 5.7],
    [3, 7],
    [10.5, 14.5],
    [11.1, 15.7],
    [18, 22.6],
  ]) {
    assert.equal(storyTime(scroll), time);
    assert.equal(scrollForTime(time), scroll);
  }
  for (let s = 0; s <= 18; s += 0.03125)
    assert.ok(Math.abs(scrollForTime(storyTime(s)) - s) < 1e-10);
  assert.equal(storyTime(-5), 3.2);
  assert.equal(storyTime(99), 22.6);
});

test("cubic motion never overshoots increasing, decreasing or plateau segments", () => {
  for (const keys of [
    [
      [0, 0],
      [1, 1],
      [2, 1],
      [2.1, -3],
      [5, 0],
    ],
    [
      [0, 0],
      [0.01, 50],
      [8, 51],
      [10, 52],
    ],
  ] as const) {
    const sample = track(keys);
    for (let i = 0; i < keys.length - 1; i++) {
      const [t, a] = keys[i],
        [end, b] = keys[i + 1];
      for (let j = 0; j <= 100; j++) {
        const v = sample(t + ((end - t) * j) / 100);
        assert.ok(v >= Math.min(a, b) - 1e-9 && v <= Math.max(a, b) + 1e-9);
      }
    }
    assert.ok(Math.abs(sample(keys[0][0] + 1e-8) - keys[0][1]) < 1e-7);
    assert.equal(sample(-100), keys[0][1]);
    assert.equal(sample(100), keys.at(-1)![1]);
  }
  assert.throws(() =>
    track([
      [1, 0],
      [1, 1],
    ]),
  );
});

test("exponential scroll following is frame-rate independent", () => {
  const once = followScroll(1, 12, 150);
  const split = followScroll(followScroll(1, 12, 75), 12, 75);
  assert.ok(Math.abs(once - split) < 1e-12);
  assert.equal(followScroll(5, 8, 0), 5);
  assert.ok(followScroll(8, 2, 150) > 2);
});

test("intro grows by arc length and all tracks are deterministic when reversed", () => {
  assert.equal(STORY.growth(0), 0);
  assert.equal(STORY.growth(2.1), 1);
  assert.equal(STORY.dashboard(19.3), 0);
  assert.equal(STORY.dashboard(22.6), 1);
  for (const sample of Object.values(STORY)) {
    const forward = Array.from({ length: 151 }, (_, i) => sample(i / 5));
    const backward = Array.from({ length: 151 }, (_, i) => sample((150 - i) / 5)).reverse();
    assert.deepEqual(forward, backward);
    assert.ok(forward.every(Number.isFinite));
  }
  const a = seededRandom(),
    b = seededRandom();
  assert.deepEqual(Array.from({ length: 20 }, a), Array.from({ length: 20 }, b));
});

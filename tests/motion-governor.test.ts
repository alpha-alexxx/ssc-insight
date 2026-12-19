import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createMotionGovernor,
  MOTION_FRAME_BUDGET_MS,
  MOTION_FPS_FLOOR,
} from "../src/platform/motion-governor";

test("the motion floor is 24fps", () => {
  assert.equal(MOTION_FPS_FLOOR, 24);
  assert.ok(Math.abs(MOTION_FRAME_BUDGET_MS - 41.6667) < 0.01);
});

test("one slow frame is tolerated, twelve reduce quality, and a third window settles static", () => {
  const changes: string[] = [];
  const governor = createMotionGovernor({
    slowFrames: 12,
    onQualityChange: (quality) => changes.push(quality),
  });
  let now = 0;
  governor.sample(now);
  now += 50;
  assert.equal(governor.sample(now), "full");

  now += 16;
  assert.equal(governor.sample(now), "full");

  for (let index = 0; index < 12; index += 1) {
    now += 50;
    governor.sample(now);
  }
  assert.equal(governor.quality, "reduced");

  for (let index = 0; index < 12; index += 1) {
    now += 50;
    governor.sample(now);
  }
  assert.equal(governor.quality, "static");
  assert.deepEqual(changes, ["reduced", "static"]);
});

test("a good frame resets the slow streak and reset clears the timing gap", () => {
  const governor = createMotionGovernor({ slowFrames: 3 });
  let now = 0;
  governor.sample(now);
  for (const step of [50, 50, 16, 50, 50]) {
    now += step;
    governor.sample(now);
  }
  assert.equal(governor.quality, "full");
  governor.reset();
  now += 500;
  governor.sample(now);
  now += 16;
  governor.sample(now);
  assert.equal(governor.quality, "full");
});

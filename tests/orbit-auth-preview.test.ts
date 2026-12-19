import test from "node:test";
import assert from "node:assert/strict";
import { curve, frameAt } from "../src/features/auth/client/transition";
import { switchesSides, taskOf } from "../tools/orbit-auth/screens";

test("Orbit preview switches sides for the two account links only", () => {
  assert.ok(switchesSides("sign-in", "sign-up"));
  assert.ok(switchesSides("sign-up", "sign-in"));
  assert.ok(!switchesSides("sign-in", "reset"));
  assert.ok(!switchesSides("reset-code", "password"));
  assert.equal(taskOf("changed"), "reset");
  assert.equal(taskOf("created"), "sign-up");
  assert.equal(taskOf("email"), "sign-in");
});

test("The 700ms sweep conceals the changing form at the midpoint", () => {
  assert.equal(frameAt(0).title, 1);
  assert.equal(frameAt(0.2).title, 0);
  assert.deepEqual(frameAt(0.5), { coverage: 1, title: 0, fields: 0, actions: 0, art: 0 });
  assert.ok(frameAt(0.8).title > frameAt(0.8).fields);
  assert.ok(frameAt(0.8).fields > frameAt(0.8).actions);
  assert.deepEqual(frameAt(1), frameAt(0));
  for (let ms = 0; ms <= 700; ms += 5) {
    const frame = frameAt(ms / 700);
    assert.ok(Math.abs(frame.coverage - frameAt(1 - ms / 700).coverage) < 1e-10);
    assert.ok(Object.values(frame).every((v) => v >= 0 && v <= 1));
  }
});

test("Both compact header curves meet and the vertical wipe travels past the bottom edge", () => {
  assert.equal(curve("compact", false, 1), curve("compact", true, 1));
  assert.notEqual(curve("desktop", false, 0), curve("desktop", true, 0));
  assert.match(curve("vertical", false, 1), /V1./);
});

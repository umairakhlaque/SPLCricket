import assert from "node:assert/strict";
import {
  flight,
  impact,
  release,
  random,
  resolve,
  innings,
  score,
} from "./games/spl-t20-cricket/src/physics/match.ts";
const delivery = {
  seed: 42,
  line: (random(42) - 0.5) * 0.19,
  length: 8.05,
  variation: 0,
  pitch: "Hard",
  weather: "Dew",
  effort: false,
};
const drive = resolve(delivery, { kind: "J", angle: 0.54, timing: 0 });
assert.equal(drive.result, "Four");
assert.deepEqual(drive.path(0), flight(delivery, impact));
const miss = resolve(delivery, { kind: "J", angle: 0.54, timing: -0.25 });
assert.equal(miss.result, "Bowled");
for (const event of [drive, miss]) {
  const state = innings();
  const skip = score(state, event);
  for (let frame = 0; frame < 600; frame++)
    event.path(Math.min(frame / 120, event.end));
  const watched = score(state, event);
  assert.deepEqual(watched, skip);
  assert.equal(watched.balls, 1);
  assert.equal(watched.striker, event === miss ? 2 : 0);
  assert.equal(watched.runs, event === miss ? 0 : 4);
}
assert.equal(score({ ...innings(), balls: 5 }, drive).striker, 1);
assert.equal(flight(delivery, release).z, -9);
console.log(
  "Boundary, bowled, replay sampling, strike rotation and release passed",
);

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
import { handle } from "./rooms.mjs";
import { tournament } from "./apps/portal/cup.ts";
const one = handle({ join: 3 }, 0),
  two = handle({ join: 3 }, 1);
const move = { kind: "J", angle: 0.54, power: 75, variation: 0 };
assert.equal(handle({ ...one, turn: 0, move, runs: 999 }, 2).state.runs, 0);
assert.equal(handle({ ...two, turn: 0, move }, 3).turn, 1);
assert.equal(handle({ ...two, turn: 0, move }, 4).turn, 1);
assert.equal(handle({ ...one, emote: "custom" }, 5000).emote, undefined);
assert(handle(one, 6000).grace > 0);
assert.match(handle(one, 31000).end, /disconnect/);
const single = handle({ join: 5 }, 1);
assert(handle(single, 25002).bot);
assert.equal(tournament(0, 1, "5-Team", 42, [true, true, true]).winner, 0);
assert.equal(tournament(0, 1, "10-Team", 42, Array(12).fill(true)).winner, 0);
assert.equal(
  score(
    innings(),
    resolve({ ...delivery, error: 0.5 }, { kind: "J", angle: 0, timing: 1 }),
  ).freeHit,
  true,
);
console.log(
  "Room validation, grace, fallback, tournaments and free hit passed",
);

import {
  aim,
  runCall,
  runPosition,
  releaseGauge,
} from "./games/spl-t20-cricket/src/controls.ts";
for (const [index, keys] of [
  "up",
  "up right",
  "right",
  "down right",
  "down",
  "down left",
  "left",
  "up left",
].entries()) {
  const angle = aim(new Set(keys.split(" ").map((k) => "arrow" + k)));
  assert.equal((Math.round((angle * 4) / Math.PI) + 8) % 8, index);
}
const legs = [];
runCall(legs, 0, 2);
runCall(legs, 0.75, 2);
assert.equal(runPosition(legs, 1.5, 2), 0);
runCall(legs, 2, 2);
runCall(legs, 3.25, 2);
assert.equal(runPosition(legs, 4, 2), 1);
runCall(legs, 4, 2);
assert.equal(runPosition(legs, 6, 2), 2);
for (const time of [0.05, 0.25, 0.5, 0.75, 0.95, 1.5]) {
  const g = releaseGauge(time);
  assert.equal(g.power === 100, time % 1 === 0.5);
  assert.equal(
    resolve({ ...delivery, error: g.error }, { kind: "A", angle: 0, timing: 0 })
      .noBall,
    time === 0.05 || time === 0.95,
  );
}
const shots = ["A", "S", "D"].map((kind) =>
  resolve(delivery, { kind, angle: Math.PI / 2, timing: 0 }).path(0.25),
);
assert(
  shots[0].x < shots[1].x && shots[1].x < shots[2].x && shots[2].y > shots[1].y,
);
console.log(
  "Eight directions, three strokes, recall, turns and pace zones passed",
);

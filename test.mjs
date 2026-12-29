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
let drive = resolve(delivery, { kind: "J", angle: 0.54, timing: 0 });
assert(!drive.missed);
assert.deepEqual(drive.path(0), flight(delivery, impact));
// A clean half-volley drive is the boundary example. Which seeds reach the rope is decided by the physics.
for (let seed = 1; drive.result !== "Four"; seed++)
  drive = resolve({ ...delivery, seed, length: 6.6 }, { kind: "S", angle: 0.3, timing: 0 });
assert.equal(drive.runs, 4);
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
import { steer } from "./games/spl-t20-cricket/src/controls.ts";
let heading = 0;
for (let i = 0; i < 120; i++) heading = steer(heading, "arrowleft");
assert.equal(heading, 0);
assert.equal(steer(0, "arrowdown"), Math.PI);
assert.equal(steer(Math.PI, "arrowup"), 0);
assert.equal(steer(steer(0, "arrowleft"), "arrowright"), 0);

import {
  planBall,
  lineHint,
} from "./games/spl-t20-cricket/src/physics/match.ts";
const planned = Array.from({ length: 1000 }, (_, i) =>
  planBall(i, 0, 120, false, false, 25, 0, 75),
);
const late = planned.map((_, i) =>
  planBall(i, 112, 120, false, false, 25, 0, 75),
);
assert(planned.filter((p) => p.plan === "Outside off").length > 500);
assert(
  late.filter((p) => p.plan === "Yorker").length >
    planned.filter((p) => p.plan === "Yorker").length * 2,
);
planned.forEach((p, i) => {
  if (p.plan === "Outside off")
    assert.equal(p.line, -planBall(i, 0, 120, true, false, 25, 0, 75).line);
});
const padBall = { ...delivery, line: 0, length: 6 };
const leave = { kind: "J", timing: 1, angle: 0 };
assert.equal(resolve(padBall, leave).result, "LBW");
assert.equal(resolve({ ...padBall, freeHit: true }, leave).lbw, false);
assert.equal(resolve({ ...padBall, error: 0.39 }, leave).result, "No ball");
assert.equal(resolve({ ...padBall, length: 8 }, leave).result, "Bowled");
assert.equal(lineHint(padBall), "Stumps · Full");
// Hitting across the line is allowed, and much less reliable.
for (const side of [-1, 1]) {
  const clean = (sign) => { let n = 0; for (let seed = 0; seed < 600; seed++) n += resolve({ ...delivery, seed, length: 5.5, line: side * 0.37, eye: 75, left: side < 0 }, { kind: "A", angle: (sign * side * Math.PI) / 2, timing: 0 }).controlled; return n / 600; };
  const natural = clean(1), across = clean(-1);
  assert(across > 0.02 && natural > across * 1.4, natural + " / " + across);
}
assert.equal(
  score(innings(), { ...drive, runs: 0, result: "Run out", partnerOut: true })
    .partner,
  2,
);
console.log(
  "Phase plans, handedness, pad contact, line mismatch and partner run-out passed",
);

import {
  bestXI,
  validXI,
  choices,
} from "./games/spl-t20-cricket/src/selection.ts";
import {
  speedKmh,
  bounceTime,
  arrival,
  shotFamily,
} from "./games/spl-t20-cricket/src/physics/match.ts";
import { readFileSync } from "node:fs";
const squad8 = JSON.parse(
  readFileSync("games/spl-t20-cricket/src/players_150.json", "utf8"),
);
for (let team = 0; team < 10; team++) {
  const list = squad8.slice(team * 15, team * 15 + 15);
  const xi = bestXI(list).map((i) => list[i]);
  assert(validXI(xi));
  for (const overs of [3, 5, 10, 20])
    for (let seed = 0; seed < 50; seed++) {
      const history = [];
      for (let i = 0; i < overs; i++) {
        const allowed = choices(xi, history, overs).filter((p) => !p.reason);
        assert(allowed.length);
        const id =
          allowed[Math.floor(random(seed * 29 + i) * allowed.length)].i;
        assert.notEqual(id, history.at(-1));
        history.push(id);
      }
      const distribution = Array.from(
        new Set(history),
        (j) => history.filter((k) => k === j).length,
      ).sort();
      assert.deepEqual(
        distribution,
        {
          3: [1, 1, 1],
          5: [1, 1, 1, 2],
          10: [2, 2, 2, 2, 2],
          20: [4, 4, 4, 4, 4],
        }[overs],
      );
    }
}
const manual8 = {
  ...delivery,
  plan: "Manual",
  line: 0.15,
  length: 4.8,
  power: 90,
};
for (const variation of [0, 1, 2, 3]) {
  const d = { ...manual8, variation };
  assert(Math.abs(flight(d, bounceTime(d)).x - d.line) < 1e-6);
}
assert(speedKmh({ ...manual8, variation: 3 }) < speedKmh(manual8));
const turn8 = (style, variation) => {
  const d = { ...manual8, style, variation, spin: true };
  return flight(d, arrival(d)).x;
};
assert(turn8("Leg spin", 0) > turn8("Off spin", 0));
assert(turn8("Left wrist spin", 0) < turn8("Left wrist spin", 1));
assert.equal(shotFamily({ ...delivery, left: true }, -0.85), "Cover drive");
assert.equal(shotFamily({ ...delivery, length: 1 }, -1.65), "Hook");
assert.equal(shotFamily({ ...delivery, spin: true }, -1.65), "Sweep");
const low8 = resolve(delivery, { kind: "A", angle: 0.45, timing: 0 });
assert(low8.path(low8.firstGround + 0.03).y > 0.036);
let caught8 = 0;
for (let seed = 0; seed < 200; seed++) {
  const ev = resolve(
    { ...delivery, seed, eye: 50 },
    { kind: "A", angle: 0, timing: 0.093 },
  );
  if (ev.result === "Caught") {
    assert(ev.end < ev.firstGround);
    if (ev.fielder === 9) caught8++;
  }
}
assert(caught8 > 0);
console.log(
  "2,000 quota simulations, targeting, variation, mirrored shots, hops and keeper catches passed",
  caught8,
);

import {swingOffset,timingCue} from './games/spl-t20-cricket/src/controls.ts'
for(const speed of [65,95,140,160]){
 const at=arrival({...delivery,power:(speed-90)/.6})
 for(const [delta,label] of [[-.06,'Early'],[0,'On time'],[.06,'Late']]){
 const error=swingOffset(at-.125+delta,at)
 const cue=timingCue(error)
 assert.equal(cue.label,label)
 assert.equal(Math.sign(cue.position-50),Math.sign(delta))
 assert.equal(cue.ms,Math.round(Math.round(delta*240)*1000/240))
 }
}
assert(timingCue(-2).position>=0&&timingCue(1).position<=100)
console.log("Timing bar, manual swing lead and early / on time / late passed")

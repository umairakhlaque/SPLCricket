// Seeded checks for V10.1 cricket behaviour. Probabilities are compared over many balls, never one.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { flight, arrival, bounceTime, release, resolve, innings, score, random, predict, measure, expectedTurn, speedKmh, autoTiming, formation, planBall } from "./games/spl-t20-cricket/src/physics/match.ts";
import { chooseStroke, suitability, turnLevel, toward } from "./games/spl-t20-cricket/src/strokes.ts";
import { tuning, confidenceState } from "./games/spl-t20-cricket/src/tuning.ts";
import { prepareSquads, strength, profile, battingMerit } from "./games/spl-t20-cricket/src/attributes.ts";
import { confidenceBook, startingConfidence } from "./games/spl-t20-cricket/src/confidence.ts";
import { planDelivery, chooseShot, planField, zoneOf } from "./games/spl-t20-cricket/src/tactics.ts";
import { bestXI, validXI, choices, canBowl } from "./games/spl-t20-cricket/src/selection.ts";
const stored = JSON.parse(readFileSync("games/spl-t20-cricket/src/players_150.json", "utf8"));
const squads = prepareSquads(stored), side = (t) => squads.slice(t * 15, t * 15 + 15), xi = (t) => bestXI(side(t)).map((i) => side(t)[i]);
const ball = { seed: 1, pitch: "Hard", weather: "Clear", dewFactor: 0, variation: 0, effort: false, power: 85, style: "Fast", line: 0.05, length: 6, eye: 50 };
const N = 1500, rate = (test, make) => { let n = 0; for (let s = 1; s <= N; s++) n += test(...make(s)); return n / N; };
const ok = (name) => console.log("ok  " + name);

// Lead times
assert.deepEqual(Object.values(tuning.anticipation), [2, 1.75, 1.5, 1, 0.5]);
// The marker comes from the live flight model and does not follow release error
for (let s = 1; s <= 200; s++) {
  const spin = s % 2 === 0, d = { ...ball, seed: s, spin, style: spin ? "Leg spin" : "Fast", left: s % 3 === 0, variation: s % 4, line: (random(s) - 0.5) * 0.9, length: 1 + random(s + 9) * 9.5, plan: s % 5 ? undefined : "Manual" };
  const m = predict(d), at = m.full ? flight(d, arrival(d)) : flight(d, bounceTime(d));
  assert(Math.abs(m.x - at.x) < 1e-9 && Math.abs(m.z - at.z) < 1e-6, "marker matches flight");
  assert.equal(m.full, d.length > 8.6);
  if (!m.full) assert(Math.abs(at.y - 0.036) < 1e-6, "ball is on the ground at the marker");
}
ok("2  marker is the simulated pitching point; full tosses use the arrival point");

// Speeds and turn are measured
for (const power of [60, 80, 97]) { const d = { ...ball, power }, m = measure(d); assert(Math.abs(m.release - speedKmh(d)) < 2); assert(m.pitch < m.release && m.pitch > m.release * 0.88); assert.equal(m.turn !== null, true); }
{
  const spin = (o) => ({ ...ball, spin: true, style: "Leg spin", power: 65, line: 0, length: 5, bowl: { ...squads[7].ratings }, ...o }), turn = (o) => Math.abs(measure(spin(o)).turn), hope = (o) => Math.abs(expectedTurn(spin(o)));
  assert(turn({ pitch: "Dry" }) > turn({ pitch: "Hard" }) * 1.5);
  assert(turn({ dewFactor: 1 }) < turn({ dewFactor: 0 }));
  assert(turn({ shine: 0.1 }) > turn({ shine: 1 }));
  assert(hope({ power: 95 }) < hope({ power: 40 }));
  assert(hope({ bowl: { ...squads[7].ratings, spinRating: 95 } }) > hope({ bowl: { ...squads[7].ratings, spinRating: 50 } }));
  assert(turn({ variation: 2 }) < turn({ variation: 0 }) * 0.6);
  assert.equal(measure(spin({ style: "Leg spin" })).turn > 0, measure(spin({ style: "Off spin" })).turn < 0);
  assert.deepEqual([1, 3, 6].map(turnLevel), ["Low", "Moderate", "Sharp"]);
}
ok("4  pace and turn readings follow the simulated flight, surface, dew, wear and skill");

// Contextual strokes
const at = (off, length, height, o = {}) => ({ off, length, height, spin: false, kmh: 132, ...o }), deg = (v) => (v * Math.PI) / 180;
assert.equal(chooseStroke(at(0.35, 6.4, 0.4), deg(45), false, "S"), "Cover drive");
assert.equal(chooseStroke(at(0.02, 6.4, 0.4), 0, false, "S"), "Straight drive");
assert.equal(chooseStroke(at(-0.12, 5.6, 0.5), deg(-60), false, "S"), "Flick");
assert.equal(chooseStroke(at(0.45, 1.8, 1), deg(85), false, "S"), "Square cut");
assert.equal(chooseStroke(at(-0.05, 1.8, 1.1), deg(-80), false, "D"), "Pull");
assert.equal(chooseStroke(at(-0.05, 1, 1.5), deg(-80), false, "D"), "Hook");
assert.equal(chooseStroke(at(0.02, 8, 0.1), 0, false, "A"), "Dig out");
assert.equal(chooseStroke(at(0.45, 8, 0.1), deg(50), false, "S"), "Open-face drive");
assert.equal(chooseStroke(at(0, 5.5, 0.4, { spin: true }), deg(-85), false, "A"), "Sweep");
assert.equal(chooseStroke(at(0, 5.5, 0.4), 0, false, "B"), "Defence");
const reached = new Set();
for (let a = -180; a <= 180; a += 5) for (const kind of ["X", "B", "A", "S", "D"]) for (const loft of [false, true]) for (const spin of [false, true]) for (const [off, length, height] of [[0.35, 6.4, 0.4], [0, 6.4, 0.4], [-0.1, 5, 0.6], [0.4, 1.8, 1.1], [-0.05, 1, 1.5], [0.02, 8, 0.1], [0.45, 8, 0.1], [0, 5.5, 0.4]]) reached.add(chooseStroke(at(off, length, height, { spin }), deg(a), false, kind, loft));
for (const name of ["Defence", "Leave", "Straight drive", "Cover drive", "Extra cover drive", "Square drive", "On drive", "Flick", "Leg glance", "Late cut", "Square cut", "Uppercut", "Pull", "Hook", "Sweep", "Slog sweep", "Reverse sweep", "Inside-out loft", "Helicopter", "Scoop", "Ramp", "Switch hit", "Dig out", "Open-face drive"]) assert(reached.has(name), "unreachable: " + name);
{
  const d = (s) => ({ ...ball, seed: s, line: 0.36, length: 6.4 }), good = (a) => rate((e) => e.controlled, (s) => [resolve(d(s), { kind: "S", angle: deg(a), timing: 0.02 })]), cover = good(45), leg = good(-60);
  assert.equal(resolve(d(1), { kind: "S", angle: deg(45), timing: 0 }).stroke, "Cover drive");
  assert(leg > 0.03, "leg-side attempt is possible");
  assert(cover > leg * 1.3, "and riskier: " + cover + " / " + leg);
  ok(`5-6 full outside off: cover drive controlled ${(cover * 100).toFixed(0)}%, leg-side ${(leg * 100).toFixed(0)}%`);
  const short = (line) => (s) => ({ ...ball, seed: s, line, length: 1.7 }), use = (line, a) => rate((e) => e.controlled, (s) => [resolve(short(line)(s), { kind: "S", angle: deg(a), timing: 0.02 })]);
  const f = [use(0.45, 85), use(0.45, -80), use(-0.08, -80), use(-0.08, 85)];
  assert(f[0] > f[1] && f[2] > f[3]);
  ok(`7  short and wide: cut ${(f[0] * 100).toFixed(0)}% v pull ${(f[1] * 100).toFixed(0)}%; short at the body: pull ${(f[2] * 100).toFixed(0)}% v cut ${(f[3] * 100).toFixed(0)}%`);
}
// Different strokes send the ball on different paths
{ const p = [["A", 0], ["S", 45], ["D", -60], ["B", 0]].map(([kind, a]) => { const e = resolve({ ...ball, seed: 8 }, { kind, angle: deg(a), timing: 0 }).path(0.5); return e.x.toFixed(1) + e.y.toFixed(1) + e.z.toFixed(1); }); assert.equal(new Set(p).size, 4); }

// Mistimed yorker
{ const y = (s) => ({ ...ball, seed: s, line: 0, length: 8 }), bowled = (t) => rate((e) => e.result === "Bowled", (s) => [resolve(y(s), { kind: "D", angle: 0, timing: t })]), late = bowled(0.13), sweet = bowled(0); assert(late > 0.5 && sweet < late / 3); ok(`8  mistimed yorker bowls the batter ${(late * 100).toFixed(0)}% of the time, well timed ${(sweet * 100).toFixed(0)}%`); }
// Boundary scores once
{ let e, s = 1; do e = resolve({ ...ball, seed: s++, eye: 80 }, { kind: "S", angle: 0.3, timing: 0 }); while (e.result !== "Four"); const a = score(innings(), e); assert.equal(a.runs, 4); assert.equal(a.balls, 1); assert(Math.hypot(e.path(e.end).x, e.path(e.end).z) >= 65); }

// Confidence
const opener = squads[0], other = squads[1], event = (o) => ({ runs: 0, result: "Dot", controlled: false, edge: false, missed: false, played: true, left: false, dropped: false, narrowLbw: false, noBall: false, wide: false, ...o }), shot = { kind: "S", angle: 0, timing: 0 };
{
  const b = confidenceBook(3), start = b.of("a", opener).value; b.of("b", other); const partner = b.of("b").value;
  assert.equal(b.record("a", "b", event({ controlled: true, runs: 1, result: "1 run" }), shot).change, 3);
  assert.equal(b.record("a", "b", event({ controlled: true }), shot).change, 2 + 5, "two well-played balls settle a batter in a 3-over game");
  assert.equal(b.record("a", "b", event({ controlled: true, runs: 4, result: "Four" }), shot).change, 6, "milestone pays once");
  assert.equal(b.record("a", "b", event({ controlled: true, runs: 6, result: "Six" }), shot).change, 8 + 8);
  assert.equal(b.of("b").value, partner, "the other batter is untouched"); assert(b.of("a").value > start);
  ok("10 confidence rises with controlled batting, milestones pay once");
  assert.equal(b.record("a", "b", event({ missed: true }), shot).change, -5);
  assert.equal(b.record("a", "b", event({ edge: true, runs: 4, result: "Four" }), shot).change, -4, "an edged four is not a clean four");
  assert.equal(b.record("a", "b", event({ dropped: true, runs: 1 }), shot).change, -8);
  assert.equal(b.record("a", "b", event({ missed: true, narrowLbw: true }), shot).change, -5);
  assert.equal(b.record("a", "b", event({ missed: true, left: true }), { kind: "X" }).change, 0, "leaving well costs nothing");
  ok("11 and falls after poor execution; leaves and lucky boundaries are not rewarded or punished");
  const a = b.of("a").value; b.record("b", "a", event({ controlled: true, runs: 1, result: "1 run" }), shot); assert.equal(b.of("a").value, a); 
  const before = b.of("b").value; b.record("a", "b", event({ result: "Bowled", missed: true }), shot); assert.equal(b.of("b").value, before - 3, "partner dismissal");
  assert.equal(confidenceBook(3).of("a", opener).value, start, "a new innings starts afresh");
  ok("12 confidence is kept per batter through strike changes and reset each innings");
  assert.deepEqual([10, 30, 50, 70, 90, 98].map(confidenceState), ["Struggling", "Settling", "Comfortable", "Established", "Dominant", "In the zone"]);
  assert.equal(startingConfidence(squads.find((p) => p.role === "Fast")), 22);
}
// Statistics: same balls, same strokes
const trial = (bat, eye, seedBase = 0) => { let runs = 0, outs = 0, good = 0; for (let s = 1; s <= 6000; s++) { const plan = planBall(s, 30, 120, false, false, 50, 0, 75), d = { ...ball, ...plan, seed: s + seedBase, bat, eye, bowl: squads[9].ratings, field: squads[20].ratings, preset: "Ring", power: 70 + (s % 25) }, e = resolve(d, { kind: "SAD"[s % 3], angle: (random(s + 3) - 0.5) * 2, timing: autoTiming(d) }); runs += e.runs; outs += ["Bowled", "Caught", "LBW"].includes(e.result); good += e.controlled; } return { runs, outs, good, avg: runs / outs }; };
{ const elite = trial(squads.filter((p) => p.role === "Batter").sort((a, b) => battingMerit(b.ratings) - battingMerit(a.ratings))[0].ratings, 50), tail = trial(squads.find((p) => p.role === "Fast").ratings, 50); assert(elite.avg > tail.avg * 1.6 && elite.outs < tail.outs); ok(`13 elite batter averages ${elite.avg.toFixed(1)} v tailender ${tail.avg.toFixed(1)} on identical balls`); }
{ const calm = trial(opener.ratings, 95), nervy = trial(opener.ratings, 10); assert(calm.runs > nervy.runs && calm.outs < nervy.outs && calm.outs > 60); ok(`14 confidence 95 v 10: ${calm.runs} v ${nervy.runs} runs, ${calm.outs} v ${nervy.outs} wickets, so never immune`); }
// Left-handers are exact mirrors
for (let s = 1; s <= 400; s++) {
  const shotR = { kind: "ASDB"[s % 4], angle: (random(s) - 0.5) * 6, timing: (random(s + 1) - 0.5) * 0.1 }, d = { ...ball, seed: s, line: (random(s + 2) - 0.5) * 0.8, length: 1 + random(s + 3) * 8 };
  const R = resolve({ ...d, plan: "Manual", foot: 0.05 }, shotR), L = resolve({ ...d, plan: "Manual", foot: -0.05, line: -d.line, left: true, leftArm: true }, { ...shotR, angle: -shotR.angle });
  assert.equal(R.stroke, L.stroke); assert.equal(R.missed, L.missed); assert.equal(R.contactType, L.contactType); assert(Math.abs(R.contact.x + L.contact.x) < 1e-9);
  if (!R.missed) assert(Math.abs(Math.sin(R.direction) + Math.sin(L.direction)) < 1e-9, "mirrored direction");
}
ok("15 left-handed strokes, contact and direction mirror exactly over 400 balls");

// Squads
stored.forEach((p, i) => { for (const k of ["team", "name", "number", "role"]) assert.equal(squads[i][k], p[k]); for (const v of Object.values(squads[i].ratings)) assert(Number.isInteger(v) && v >= 12 && v <= 97); });
assert.equal(squads.length, 150);
const totals = Array.from({ length: 10 }, (_, t) => strength(side(t))), league = totals.reduce((a, b) => a + b.total, 0) / 10, worst = Math.max(...totals.map((t) => Math.abs(t.total / league - 1)));
assert(worst <= tuning.balance.tolerance);
assert(Math.max(...totals.map((t) => t.batting)) - Math.min(...totals.map((t) => t.batting)) > 3, "teams keep different characters");
for (let t = 0; t < 10; t++) { const eleven = xi(t); assert(validXI(eleven)); assert(eleven.filter(canBowl).length >= 5); assert.equal(eleven.filter((p) => p.role === "Opener").length, 2); for (const overs of [3, 5, 10, 20]) { const h = []; for (let i = 0; i < overs; i++) h.push(choices(eleven, h, overs).find((p) => !p.reason).i); assert.equal(h.length, overs); } }
ok(`17 all ten squads within ${(worst * 100).toFixed(1)}% of the league mean, every format can be bowled out`);
// Older records and customised players still work
{ const old = { seed: 9, pitch: "Hard", weather: "Dew", variation: 0, effort: false, line: 0, length: 6, eye: 40, bat: stored[0].ratings, bowl: stored[9].ratings, field: stored[3].ratings }; const e = resolve(old, { kind: "J", angle: 0.2, timing: 0.01 }); assert(e.stroke && Number.isFinite(e.path(0.5).x)); assert.equal(profile({ ...stored[0], ratings: { ...stored[0].ratings, technique: 91, legSide: 33 } }).ratings.technique, 91); }
ok("18 V10 delivery records replay and customised ratings are kept");

// The computer only sees legal information
{
  const s = { seed: 77, balls: 8, limit: 18, left: false, spin: false, swing: 75, need: 0, confidence: 45, faced: 5, tail: false, history: [] }, plan = JSON.stringify(planDelivery(s));
  assert.equal(JSON.stringify(planDelivery({ ...s, angle: 1, stroke: "D", shot: { angle: 2 } })), plan, "aim and stroke are ignored");
  const share = (o, test) => { let n = 0; for (let i = 0; i < 2000; i++) n += test(planDelivery({ ...s, ...o, seed: i })); return n / 2000; };
  const seen = (stroke, zone) => Array.from({ length: 4 }, () => ({ batter: "a", stroke, zone, runs: 2, plan: "x", out: false }));
  assert(share({ history: seen("Pull", "leg") }, (d) => d.length > 5.5) > share({}, (d) => d.length > 5.5) + 0.1, "pulls bring fuller balls");
  assert(share({ history: seen("Cover drive", "off") }, (d) => Math.abs(d.line) < 0.14) > share({}, (d) => Math.abs(d.line) < 0.14) + 0.1, "cover drives bring a straighter line");
  assert(share({ tail: true, faced: 1 }, (d) => Math.abs(d.line) < 0.1 && d.length > 6) > share({}, (d) => Math.abs(d.line) < 0.1 && d.length > 6) + 0.1, "tailenders get stump balls");
  assert(share({ confidence: 85, faced: 20 }, (d) => d.variation === 3 || d.plan === "Wide yorker") > 0.3, "set batters get variations");
  const plans = []; let runOf = 1, longest = 1; for (let i = 0; i < 600; i++) { const p = planDelivery({ ...s, seed: i, history: plans.slice(-8).map((q) => ({ batter: "a", stroke: "Defence", zone: "straight", runs: 0, plan: q, out: false })) }).plan; runOf = p === plans.at(-1) ? runOf + 1 : 1; longest = Math.max(longest, runOf); plans.push(p); } assert(longest <= 2, "no plan three times running");
  assert.notEqual(planField({ balls: 2, limit: 120, confidence: 20, faced: 1 }, "Ring"), planField({ balls: 110, limit: 120, confidence: 60, faced: 20 }, "Ring"));
  let calm = 0, chase = 0; for (let i = 0; i < 1500; i++) { const d = { ...ball, seed: i, ...planBall(i, 60, 120, false, false, 50, 0, 75), bat: squads[2].ratings, preset: "Ring" }, m = { balls: 60, limit: 120, confidence: 50, wickets: 5 }; calm += chooseShot(d, { ...m, need: 0.6 }).kind === "D"; chase += chooseShot(d, { ...m, need: 2.6 }).kind === "D"; } assert(chase > calm * 1.3, "a steep chase brings more risk");
  ok(`19 computer plans ignore live input; big hits rise from ${calm} to ${chase} per 1,500 balls in a steep chase`);
}
void formation; void suitability; void toward; void zoneOf; void release;
console.log("All V10.1 gameplay checks passed");

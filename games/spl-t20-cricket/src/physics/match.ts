import { tuning } from "../tuning.ts";
import { chooseStroke, strokeOf, suitability, toward, type Ball, type StrokeName } from "../strokes.ts";
export const release = 1.6,
  impact = 518 / 240;
export const physicsDt = 1 / 240;
type Stored = (typeof import("../players_150.json"))[number]["ratings"];
/** Newer ratings are optional: any that are missing fall back to the closest stored one. */
export type Ratings = Stored & Partial<Record<"technique" | "timing" | "placement" | "aggression" | "adaptability" | "offSide" | "legSide" | "unconventional" | "accuracy" | "death" | "pressure" | "fitness" | "keeping", number>>;
/** A predicted pitching point, fixed when the bowler commits. */
export type Mark = { x: number; y: number; z: number; full: boolean };
export type Delivery = {
  keeper?: Ratings;
  style?: string;
  plan?: string;
  left?: boolean;
  leftArm?: boolean;
  partnerName?: string;
  partnerNumber?: number;
  bowlerName?: string;
  bowlerNumber?: number;
  runner?: import("../controls").RunLeg[];
  name?: string;
  number?: number;
  moves?: { x: number; z: number; time: number }[];
  pickup?: number;
  diveAt?: number;
  throwEnd?: number;
  runsCalled?: number;
  bat?: Ratings;
  bowl?: Ratings;
  field?: Ratings;
  eye?: number;
  fatigue?: number;
  shine?: number;
  scuffAsymmetry?: number;
  footmarks?: number;
  mark?: Mark;
  /** The marker may be shown. Set only once the delivery is committed. */
  revealed?: boolean;
  temperatureC?: number;
  humidityPct?: number;
  dewFactor?: number;
  around?: boolean;
  spin?: boolean;
  error?: number;
  freeHit?: boolean;
  preset?: string;
  foot?: number;
  seed: number;
  pitch: string;
  weather: string;
  variation: number;
  effort: boolean;
  power?: number;
  line: number;
  length: number;
};
export function random(seed: number) {
  const x = Math.sin(seed * 78.233 + 3) * 43758.5453;
  return x - Math.floor(x);
}
export function speedKmh(d: Delivery) {
  const rating = d.bowl?.paceRating ?? 75;
  const base =
    d.power === undefined
      ? ((17.6 * 3.6) / (impact - release)) * (1 + tuning.airDrag)
      : 90 + 0.6 * d.power;
  return Math.min(
    160,
    Math.max(
      65,
      (d.spin
        ? base * (d.variation === 3 ? 0.59 : d.variation === 2 ? 0.74 : 0.68)
        : base *
          (d.variation === 3 ? 0.79 : 1) *
          (d.style === "All-rounder" || d.style === "Finisher"
            ? 0.86
            : d.style === "Fast-medium"
              ? 0.94
              : 1)) +
        (rating - 75) * 0.22 +
        (d.effort ? 10 : 0) -
        (d.fatigue ?? 0) * 0.18,
    ),
  );
}
export function arrival(d: Delivery) {
  const density =
    (293 / (273 + (d.temperatureC ?? 20))) *
    (1 - 0.0004 * ((d.humidityPct ?? 50) - 50));
  return (
    release +
    Math.round(
      ((17.6 * 3.6 * (1 + tuning.airDrag)) / speedKmh(d)) * (1 + 0.08 * (density - 1)) * 240,
    ) /
      240
  );
}
/** Moment the ball reaches a given distance down the pitch. The air slows it on the way. */
export function timeAt(d: Delivery, z: number) {
  const k = tuning.airDrag, u = (z + 9) / 17.6;
  return release + ((arrival(d) - release) * (1 + k - Math.sqrt(Math.max(0, (1 + k) ** 2 - 4 * k * u)))) / (2 * k);
}
export function bounceTime(d: Delivery) {
  return timeAt(d, d.length);
}
/** Sideways speed the pitch gives a spinning ball, m/s, positive toward +X. */
export function spinTurn(d: Delivery) {
  if (!d.spin) return { rpm: 0, rate: 0, sign: 0 };
  const c = tuning.spin, skill = d.bowl?.spinRating ?? 70, stock = d.style === "Leg spin" ? 1 : -1;
  const axis = d.variation === 1 ? -1 : d.variation === 2 ? 0.12 : 1;
  const rpm = (c.baseRpm + c.perRating * skill) * (d.variation === 2 ? 0.8 : 1) * (1 - (d.fatigue ?? 0) * 0.0012);
  const dew = d.dewFactor ?? (d.weather === "Dew" ? 1 : 0), damp = Math.max(0, (d.humidityPct ?? 60) - 60) / 40;
  const surface = (tuning.grip[d.pitch] ?? 1.3) * (1 - c.dew * dew) * (1 - c.moisture * damp) * (1 + c.wear * (1 - (d.shine ?? 1))) * (1 + (d.footmarks ?? 0));
  const slow = Math.min(1.25, Math.max(0.7, 1 + (c.neutralKmh - speedKmh(d)) * c.perKmh));
  return { rpm: Math.round(rpm / 10) * 10, rate: (rpm / 2275) * stock * axis * surface * slow, sign: Math.sign(stock * axis) };
}
export function flight(d: Delivery, time: number) {
  const duration = arrival(d) - release,
    t = Math.max(0, time - release),
    tau = t / duration,
    u = (1 + tuning.airDrag) * tau - tuning.airDrag * tau * tau;
  const bounce = bounceTime(d) - release;
  const spin = d.spin ? (d.bowl?.spinRating ?? 70) / 75 : 0;
  const gravity = 4.905 + spin * 0.65;
  const vertical = (0.036 - 2.12 + gravity * bounce * bounce) / bounce;
  const after = t - bounce;
  const dew = d.dewFactor ?? (d.weather === "Dew" ? 1 : 0);
  const restitution =
    (d.length < 2.1 ? 1.45 : 1) *
    ({ Hard: 0.62, Green: 0.48, Dry: 0.42, Damp: 0.35 }[d.pitch] ?? 0.48) *
    (1 + 0.12 * (d.footmarks ?? 0) - 0.04 * dew);
  const side = d.spin
    ? 0
    : (d.variation === 1 ? 1 : d.variation === 2 ? -1 : 0) * (d.left ? -1 : 1);
  const stock = d.style === "Leg spin" ? 1 : -1;
  const turnSign =
    stock * (d.variation === 1 ? -1 : d.variation === 2 ? 0.12 : 1);
  const shine = d.shine ?? 1;
  const reverse = speedKmh(d) >= 135 && shine < 0.32;
  const curve =
    ((side *
      (d.weather === "Humid" ? 0.65 : 0.4) *
      (d.bowl?.swingRating ?? 75)) /
      75) *
    (reverse ? -2 * (d.scuffAsymmetry ?? 0) : shine);
  const turn = spinTurn(d).rate;
  const seam =
    ((side * (d.bowl?.seamRating ?? 75)) / 75) *
    (d.pitch === "Green" ? 1.8 : 0.65);
  const origin = (d.around ? 0.5 : -0.5) * (d.leftArm ? -1 : 1);
  // Manual targets specify the impact point on the pitch, even with swing.
  const bend = curve - spin * turnSign * 0.28;
  const fraction = Math.min(1, (d.length + 9) / 17.6);
  const line =
    d.plan === "Manual"
      ? (d.line - origin * (1 - fraction) - bend * fraction * fraction) /
        fraction
      : d.line;
  return {
    x:
      origin * (1 - u) +
      line * u +
      bend * Math.min(1, u) ** 2 +
      Math.max(0, after) * (turn + seam),
    y:
      after < 0
        ? 2.12 + vertical * t - gravity * t * t
        : Math.max(
            0.036,
            0.036 +
              after * restitution * (2 * gravity * bounce - vertical) -
              gravity * after * after,
          ),
    z: -9 + 17.6 * u,
  };
}
// Batting camera: +X is off for a right-handed striker.
export function planBall(
  seed: number,
  balls: number,
  limit: number,
  left: boolean,
  spin: boolean,
  eye: number,
  pressure: number,
  swing: number,
) {
  const side = left ? -1 : 1,
    roll = random(seed + 510),
    jitter = random(seed + 803) - 0.5;
  const early = balls < limit * 0.3,
    death = balls >= limit * 0.8;
  const attack = death || eye >= 65 || pressure > 1.7;
  const outside = side * (0.27 + jitter * 0.2);
  const length = random(seed + 217);
  if (spin)
    return {
      plan: "Spin",
      length: 4.3 + length * 2.6,
      line: side * (0.08 + jitter * 0.58),
      variation: roll < 0.6 ? 0 : roll < 0.86 ? 1 : 2,
    };
  if (roll < (attack ? 0.38 : early ? 0.09 : 0.18))
    return {
      plan: "Yorker",
      length: 7.75 + 0.65 * length,
      line: attack && length > 0.69 ? outside * 1.5 : jitter * 0.23,
      variation: 0,
    };
  if (roll < (attack ? 0.55 : early ? 0.18 : 0.35))
    return {
      plan: "Bouncer",
      length: 0.6 + length * 1.35,
      line: side * (0.08 + jitter * 0.43),
      variation: 0,
    };
  if (roll < (early ? 0.82 : 0.76))
    return {
      plan: "Outside off",
      length: 3.6 + length * 2,
      line: outside,
      variation: random(seed + 617) < swing / 100 ? 1 : 0,
    };
  return {
    plan: "Stumps",
    length: 5.2 + length * 2.2,
    line: side * (-0.08 + jitter * 0.36),
    variation: 2,
  };
}
export function lineHint(d: Delivery) {
  const p = flight(d, arrival(d)),
    off = p.x * (d.left ? -1 : 1);
  return (
    (off > 0.15 ? "Off" : off < -0.15 ? "Leg" : "Stumps") +
    " · " +
    (d.length > 8.6
      ? "Full toss"
      : d.length > 7.55
        ? "Yorker"
        : d.length < 2.1
          ? "Short"
          : d.length > 5.6
            ? "Full"
            : "Good length")
  );
}
export function formation(preset?: string, left = false) {
  const factor =
    preset === "Attacking"
      ? 0.65
      : preset === "Ring"
        ? 0.8
        : preset === "Death Boundary"
          ? 1.18
          : 1;
  const field = stations.map(([x, z]) => [x * factor, z * factor]);
  if (preset === "Powerplay" || preset === "Attacking")
    field[6] = [left ? -4.4 : 4.4, 15];
  return field;
}
export type Shot = {
  kind: string;
  loft?: boolean;
  angle: number;
  timing: number;
};
export function ballAt(d: Delivery): Ball {
  const c = flight(d, arrival(d));
  return { off: c.x * (d.left ? -1 : 1), height: c.y, length: d.length, spin: !!d.spin, kmh: speedKmh(d) };
}
/** Same flight model as the live ball, before any error at release. */
export function predict(d: Delivery): Mark {
  const full = d.length > 8.6, p = flight(d, full ? arrival(d) : bounceTime(d));
  return { x: p.x, y: full ? p.y : 0, z: full ? 8.6 : d.length, full };
}
/** Speeds and turn read off the simulated flight, not the plan. */
export function measure(d: Delivery) {
  const e = 1 / 960, v = (t: number) => { const a = flight(d, t), b = flight(d, t + e); return { x: (b.x - a.x) / e, y: (b.y - a.y) / e, z: (b.z - a.z) / e }; };
  const pace = (q: { x: number; y: number; z: number }) => Math.hypot(q.x, q.z) * 3.6, at = bounceTime(d), full = d.length > 8.6;
  const before = v(Math.max(release, at - 2 * e)), after = full ? before : v(at + e);
  return { release: pace(v(release)), pitch: full ? null : pace(before), turn: full ? null : ((Math.atan2(after.x, after.z) - Math.atan2(before.x, before.z)) * 180) / Math.PI };
}
/** Degrees of turn to expect from the bowler, ball and surface. */
export const expectedTurn = (d: Delivery) => (Math.atan2(spinTurn(d).rate, (17.6 / (arrival(d) - release))) * 180) / Math.PI;
export const stations = [
  [-22, -23],
  [28, -19],
  [0, -49],
  [-37, 10],
  [36, 16],
  [-12, 28],
  [15, 37],
  [47, -39],
  [-49, -38],
];
export const strokeFor = (d: Delivery, angle: number, kind = "J", loft = false) => chooseStroke(ballAt(d), angle, !!d.left, kind, loft);
export const shotFamily = (d: Delivery, angle: number, kind = "J", loft = false) => strokeOf(strokeFor(d, angle, kind, loft)).family;
const gauss = (seed: number) => Math.sqrt(-2 * Math.log(1 - random(seed) * 0.9999)) * Math.cos(2 * Math.PI * random(seed + 0.37));
const unit = (v: number) => Math.min(1, Math.max(0, v));
/** Batting attributes that matter for this ball and this side of the ground, 0 to 1. */
export function battingAbility(d: Delivery, angle: number) {
  const b = d.bat;
  if (!b) return 0.72;
  const t = toward(angle, d.left), side = t >= 0 ? (b.offSide ?? b.contact) : (b.legSide ?? b.contact);
  return ((b.technique ?? b.contact) * 0.3 + (b.timing ?? b.contact) * 0.2 + (d.spin ? b.vsSpin : b.vsPace) * 0.25 + side * 0.13 + (b.temperament ?? 75) * 0.12) / 100;
}
/** How playable the ball is, 0 to 1. */
export function manageability(d: Delivery, ball: Ball) {
  const turn = d.spin ? Math.abs(expectedTurn(d)) / 7 : 0, move = d.spin ? 0 : d.variation === 1 || d.variation === 2 ? ((d.bowl?.swingRating ?? 75) / 100) * 0.3 : d.variation === 3 ? 0.2 : 0;
  const hard = Math.max(0, ball.kmh - 118) / 70 + turn * 0.4 + move + (ball.length > 7.55 && ball.length <= 8.6 ? 0.22 : 0) + (ball.height > 1.35 ? 0.22 : 0) + ((d.bowl?.deception ?? 75) - 60) / 220;
  return unit(1 - hard * 0.8);
}
/** The timing an automatic swing achieves. Shared by assisted players and the computer. */
export function autoTiming(d: Delivery) {
  const t = d.bat?.timing ?? d.bat?.contact ?? 72;
  return gauss(d.seed + 81) * tuning.timing.auto * 0.62 * (1.42 - t / 125) * (0.86 + (d.bowl?.deception ?? 75) / 540) * (d.variation === 3 ? 1.22 : 1) * (1 + Math.max(0, speedKmh(d) - 130) / 260);
}
export function resolve(d: Delivery, shot: Shot) {
  const at = arrival(d);
  const contact = flight(d, at);
  const wicket = flight(d, timeAt(d, 10.06));
  const bat = d.bat,
    field = d.field,
    side = d.left ? -1 : 1;
  const ball: Ball = { off: contact.x * side, height: contact.y, length: d.length, spin: !!d.spin, kmh: speedKmh(d) };
  const stroke: StrokeName = chooseStroke(ball, shot.angle, !!d.left, shot.kind, shot.loft), form = strokeOf(stroke);
  const left = shot.kind === "X", played = !left && Math.abs(shot.timing) < 0.9;
  const big = shot.kind === "D" || shot.kind === "K" || !!shot.loft;
  // ---- confidence: each benefit is applied once, to one thing
  const sure = Math.max(-1, Math.min(1, ((d.eye ?? 50) - 50) / 50)), cap = tuning.confidence.cap;
  const window =
    tuning.timing.window * (0.86 + 0.0019 * (bat?.timing ?? bat?.contact ?? 75)) *
      (1 + cap.timing * sure) -
    ((d.bowl?.deception ?? 75) - 75) * 0.0004 -
    (shot.loft ? 0.008 : 0);
  // ---- execution quality
  const reach = tuning.reach + ((bat?.footwork ?? 75) - 75) * 0.003;
  const gap = Math.abs(contact.x - (d.foot ?? 0)), late = Math.abs(shot.timing) / window;
  const parts = {
    timing: unit(1 - late ** 1.6),
    suitability: suitability(stroke, ball, bat?.unconventional ?? 60),
    footwork: unit(1 - Math.max(0, gap - reach * 0.42) / (reach * 0.62)) * (0.55 + (bat?.footwork ?? 75) / 220),
    ability: unit((battingAbility(d, shot.angle) - 0.18) / 0.72),
    confidence: (d.eye ?? 50) / 100,
    delivery: manageability(d, ball),
  };
  const w = tuning.weights, total = Object.values(w).reduce((a, b) => a + b, 0);
  const strain = (tuning.effort[shot.kind] ?? 0) + (shot.loft ? tuning.loftEffort : 0);
  const mix = (withConfidence: boolean) => unit((Object.keys(w) as (keyof typeof w)[]).reduce((n, k) => n + (k === "confidence" && !withConfidence ? 0.5 : parts[k]) * w[k], 0) / total - strain);
  const quality = mix(true), base = mix(false);
  // ---- where the ball meets the bat, in the blade's own frame
  const size = tuning.bat, spread = size.scatterWorst + (size.scatterBest - size.scatterWorst) * Math.min(1, quality / 0.82) ** 0.8;
  const strayed = Math.max(0, gap - reach) * 0.9, mismatch = (1 - parts.suitability) ** 2 * size.mismatch;
  const across = gauss(d.seed + 191) * (spread + mismatch) + Math.sign(gauss(d.seed + 77)) * mismatch * 0.35 + (strayed ? Math.sign(ball.off) * strayed : 0);
  const along = gauss(d.seed + 408) * (spread * size.lengthwise) + shot.timing * tuning.timing.drift * 2.2 + (ball.length > 7.55 && ball.length <= 8.6 && !/Dig|Heli|Open/.test(stroke) ? 0.09 : 0);
  // Early or late moves the ball across a horizontal bat and changes the face angle of a straight one.
  const offset = across + shot.timing * tuning.timing.drift * (form.cross ? 1 : 0.5) * (random(d.seed + 5) < 0.5 ? -1 : 1);
  const missed = !played || late > 1 || Math.abs(offset) > size.half + size.ball || contact.y > (form.cross ? 2.05 : 1.85);
  const edge = !missed && Math.abs(offset) > size.half * 0.97;
  const toe = !missed && !edge && along > 0.2, heave = !missed && !edge && Math.abs(offset) > size.clean;
  const contactType = left ? "Left alone" : missed ? "Missed" : edge ? "Edge" : toe ? "Toe" : heave || quality < 0.4 ? "Mistimed" : "Middle";
  // ---- bat speed into ball speed
  // Thin edges carry on toward the keeper, thick ones fly squarer. The side is where the ball beat the middle.
  const thin = unit((Math.abs(offset) - size.half * 0.97) / (size.ball + size.half * 0.03));
  const clean = Math.max(0.24, 1 - 0.42 * (Math.abs(offset) / size.half) ** 2 - 0.9 * Math.min(0.5, Math.max(0, Math.abs(along) - 0.06)) - 0.42 * Math.min(1, late) ** 2);
  const struck =
    (tuning.exit[shot.kind] ?? 33) *
    (form.pace ?? 1) *
    (1 + ((bat?.power ?? 75) - 75) * 0.0045) *
    (1 + cap.power * sure) *
    clean *
    (edge ? 0.62 : 1) *
    (shot.kind === "B" ? 0.9 + ball.kmh / 1400 : 0.94 + ball.kmh / 2200);
  // A nick keeps most of the ball's own pace, a thick edge takes more from the bat.
  const speed = edge ? struck + (ball.kmh / 3.6 * tuning.edgePace - struck) * (0.35 + 0.65 * thin) : struck;
  const drag =
    tuning.outfield -
    (d.dewFactor ?? (d.weather === "Dew" ? 1 : 0)) -
    0.012 * ((d.temperatureC ?? 20) - 20);
  const positions = formation(d.preset, d.left);
  const keeperZ = d.spin ? 11.3 : 14;
  if (edge) positions.push([0, keeperZ]);
  const family = left ? "Leave" : missed ? "Beaten" : edge ? "Edge" : form.family;
  const stray = (tuning.direction.worst + (tuning.direction.best - tuning.direction.worst) * Math.min(1, base / 0.85)) * (1 - cap.direction * sure) * (1.25 - (bat?.placement ?? bat?.contact ?? 72) / 290);
  const outside = form.cross ? (random(d.seed + 887) < 0.5 ? 1 : -1) : Math.sign(offset) || 1;
  const direction = edge
    ? outside * side * (Math.PI - (1 - thin) * 0.8 - 0.01 - random(d.seed + 987) * 0.09)
    : shot.angle + gauss(d.seed + 444) * side * stray * 0.62 - Math.max(-1, Math.min(1, shot.timing / window)) * 0.24 * side * (form.cross ? 1 : 0.6);
  const pad =
    missed &&
    contact.y > 0.16 &&
    contact.y < 0.7 &&
    Math.abs(contact.x + side * 0.085) < 0.105;
  const climb = shot.loft ? 16.5 : shot.kind === "D" || shot.kind === "K" ? 9.5 + random(d.seed + 386) * 5.5 : 0.8;
  // Getting under it sends it up, hitting over the top keeps it down.
  const under = (form.cross ? offset : along * 0.32 - offset * 0.35) * (big || (form.rise ?? 0) > 0 ? 95 : 42);
  const lift = left ? 0 : edge
    ? form.cross ? (offset > 0 ? 7 + random(d.seed + 458) * 8 : 0.6) : 1.7 + random(d.seed + 458) * 4.2
    : Math.max(0.3, Math.min(21, climb + (big ? (form.rise ?? 0) * 0.55 : 0) + under + Math.max(0, (0.5 - quality)) * (big ? 9 : 5) * random(d.seed + 61)));
  // Ballistic flight, two smaller hops and then a rolling ball.
  const firstGround =
    (lift + Math.sqrt(lift * lift + 19.62 * Math.max(0, contact.y - 0.036))) /
    9.81;
  const rebound =
    (9.81 * firstGround - lift) * (d.pitch === "Damp" ? 0.22 : 0.36);
  function height(t: number) {
    if (t < firstGround) return contact.y + lift * t - 4.905 * t * t;
    let elapsed = t - firstGround,
      v = rebound;
    for (let i = 0; i < 2; i++) {
      if (elapsed < v / 4.905)
        return 0.036 + v * elapsed - 4.905 * elapsed * elapsed;
      elapsed -= v / 4.905;
      v *= 0.34;
    }
    return 0.036;
  }
  function path(t: number) {
    if (missed) return flight(d, at + (pad ? 0 : t));
    const roll = Math.min(speed / drag, Math.max(0, t - firstGround));
    const distance =
      speed * Math.min(t, firstGround) +
      speed * roll -
      0.5 * drag * roll * roll;
    return {
      x: contact.x + distance * Math.sin(direction),
      z: contact.z - distance * Math.cos(direction),
      y: height(t),
    };
  }
  let end = 0.25,
    result = Math.abs(wicket.x) < 0.15 && wicket.y < 0.75 ? "Bowled" : "Dot",
    runs = 0,
    dropped = false,
    fielder = -1;
  // An inside edge can still find the stumps.
  const chop = edge && Math.cos(direction) < 0 ? -1.46 / Math.cos(direction) / speed : 0, chopped = chop ? path(chop) : null;
  if (chopped && Math.abs(chopped.x) < 0.14 && chopped.y < 0.74) {
    result = "Bowled";
    end = chop;
  } else if (!missed) {
    for (let i = 1; i <= 1200; i++) {
      end = i * physicsDt;
      const p = path(end);
      if (Math.hypot(p.x, p.z) >= 65) {
        runs = end < firstGround ? 6 : 4;
        result = runs === 6 ? "Six" : "Four";
        break;
      }
      fielder = positions.findIndex(([x, z], index) =>
        index === 9
          ? Math.hypot(x - p.x, z - p.z) <
              0.64 + (d.keeper?.reflex ?? 75) * 0.005 && p.y < 2
          : Math.hypot(x - p.x, z - p.z) <
              Math.max(
                0,
                end -
                  (p.y > 0.036 ? 0.37 : 0.25) +
                  ((field?.reflex ?? 75) - 75) * 0.002,
              ) *
                ((p.y > 0.036 ? 4.65 : 6) +
                  ((field?.groundField ?? 75) - 75) * 0.025) +
                0.65 +
                ((field?.diveRange ?? 75) - 75) * 0.008 && p.y < 1.92,
      );
      if (fielder >= 0 || end >= Math.min(5, speed / drag)) {
        if (
          end < firstGround &&
          p.y > 0.08 &&
          fielder >= 0 &&
          random(d.seed + 113) <
            ((fielder === 9 ? d.keeper : field)?.catching ?? 85) / 100
        )
          result = "Caught";
        else {
          dropped = end < firstGround && p.y > 0.08 && fielder >= 0;
          const available =
            end + (dropped ? 0.8 : 0) +
            Math.hypot(p.x, p.z) / (18 + (field?.armStrength ?? 75) * 0.18);
          runs = Math.min(
            3,
            Math.floor(available / (3.2 - (bat?.runningSpeed ?? 75) * 0.012)),
          );
          result = runs ? runs + " run" + (runs > 1 ? "s" : "") : "Dot";
        }
        break;
      }
    }
  }
  const noBall = Math.abs(d.error ?? 0) > 0.32 || contact.y > 1.85;
  const wide = !noBall && missed && Math.abs(contact.x) > 0.88;
  if ((noBall || d.freeHit) && ["Bowled", "Caught"].includes(result))
    result = "Dot";
  if (wide) result = "Wide";
  if (noBall || wide) runs++;
  if (noBall) result = "No ball";
  const pitching = flight(d, bounceTime(d));
  const drs = {
    pitching: Math.abs(pitching.x) <= 0.114,
    outsideLeg: d.length <= 8.6 && pitching.x * (d.left ? -1 : 1) < -0.114,
    impact: Math.abs(contact.x) <= 0.114,
    wickets: Math.abs(wicket.x) < 0.15 && wicket.y < 0.75,
    edge,
  };
  const outsideLeg = drs.outsideLeg;
  const lbw =
    pad && !outsideLeg && drs.impact && drs.wickets && !noBall && !d.freeHit;
  if (pad && !noBall) result = lbw ? "LBW" : "Dot";
  const bailFrame =
    result === "Bowled"
      ? Math.round((missed ? timeAt(d, 10.06) : at + end) * 240)
      : null;
  const beatenPad = pad && !lbw && drs.wickets && Math.abs(contact.x) <= 0.17;
  return {
    family,
    stroke,
    quality,
    parts,
    contactType,
    footing: gap > reach ? "Reaching" : parts.footwork < 0.42 || (parts.suitability < 0.25 && gap > reach * 0.5) ? "Wrong foot" : "Balanced",
    /** Middled. Lucky runs do not count. */
    controlled: contactType === "Middle" && !dropped && quality >= tuning.confidence.controlled - (shot.kind === "B" ? 0.05 : 0),
    dropped,
    left,
    played,
    narrowLbw: beatenPad,
    firstGround,
    partnerOut: false,
    lbw,
    path,
    end,
    at,
    missed,
    runs,
    result,
    fielder,
    positions,
    edge,
    drs,
    bailFrame,
    wide,
    noBall,
    contact,
    direction,
    window,
  };
}
export function chaseRequirement(
  target: number,
  runs: number,
  ballsLeft: number,
  revisedTarget = target,
) {
  const needed = Math.max(0, revisedTarget - runs);
  return {
    needed,
    requiredRate: ballsLeft > 0 ? (needed * 6) / ballsLeft : null,
  };
}
export function innings() {
  return {
    freeHit: false,
    balls: 0,
    runs: 0,
    wickets: 0,
    striker: 0,
    partner: 1,
  };
}
export function score(
  state: ReturnType<typeof innings>,
  event: ReturnType<typeof resolve>,
) {
  const next = {
    ...state,
    freeHit: event.noBall || (event.wide && state.freeHit),
    balls: state.balls + Number(!event.noBall && !event.wide),
    runs: state.runs + event.runs,
  };
  if (["Caught", "Bowled", "Run out", "LBW"].includes(event.result)) {
    const replacement = ++next.wickets + 1;
    if (event.result === "Run out" && event.partnerOut)
      next.partner = replacement;
    else next.striker = replacement;
  }
  if (
    ((event.runs - Number(event.noBall || event.wide)) % 2 === 1) !==
    (next.balls !== state.balls && next.balls % 6 === 0)
  )
    [next.striker, next.partner] = [next.partner, next.striker];
  return next;
}

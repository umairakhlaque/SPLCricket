export const release = 1.6,
  impact = 518 / 240;
export const physicsDt = 1 / 240;
export type Ratings = (typeof import("../players_150.json"))[number]["ratings"];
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
      ? (17.6 * 3.6) / (impact - release)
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
      ((17.6 * 3.6) / speedKmh(d)) * (1 + 0.08 * (density - 1)) * 240,
    ) /
      240
  );
}
export function bounceTime(d: Delivery) {
  return release + ((arrival(d) - release) * (d.length + 9)) / 17.6;
}
export function flight(d: Delivery, time: number) {
  const duration = arrival(d) - release,
    t = Math.max(0, time - release),
    u = t / duration;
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
  const turn =
    spin *
    turnSign *
    (d.pitch === "Dry" ? 2.8 : 1.4) *
    (1 - 0.4 * dew) *
    (1 + (d.footmarks ?? 0));
  const seam =
    ((side * (d.bowl?.seamRating ?? 75)) / 75) *
    (d.pitch === "Green" ? 1.8 : 0.65);
  const origin = (d.around ? 0.5 : -0.5) * (d.leftArm ? -1 : 1);
  // Manual targets specify the impact point on the pitch, even with swing.
  const bend = curve - spin * turnSign * 0.28;
  const fraction = Math.min(1, bounce / duration);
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
export function shotFamily(d: Delivery, angle: number) {
  const off = Math.sin(angle) * (d.left ? -1 : 1);
  if (d.length < 2.1 && Math.cos(angle) < 0.7) return off < 0 ? "Hook" : "Cut";
  if (d.spin && Math.cos(angle) < 0.48)
    return off > 0.3 ? "Reverse sweep" : "Sweep";
  if (Math.cos(angle) > 0.92) return "Straight drive";
  if (Math.cos(angle) < -0.35) return "Glance";
  return off > 0 ? "Cover drive" : "On drive";
}
export function resolve(d: Delivery, shot: Shot) {
  const at = arrival(d);
  const contact = flight(d, at);
  const wicket = flight(d, at + (1.46 * (at - release)) / 17.6);
  const bat = d.bat,
    field = d.field;
  const readiness = (d.eye ?? 50) - 50;
  const skill =
    (bat?.contact ?? 75) +
    (d.spin ? (bat?.vsSpin ?? 75) : (bat?.vsPace ?? 75)) +
    (bat?.temperament ?? 75) -
    225;
  const window =
    0.112 +
    skill * 0.00025 +
    readiness * 0.00055 -
    ((d.bowl?.deception ?? 75) - 75) * 0.0004 -
    (shot.loft ? 0.018 : 0);
  const reach = 0.53 + ((bat?.footwork ?? 75) - 75) * 0.003 + readiness * 0.001;
  const big = shot.kind === "D" || shot.kind === "K" || shot.loft;
  const settling = Math.max(0, 1 - (d.eye ?? 65) / 65);
  const across = Math.max(0, -Math.sin(shot.angle) * contact.x);
  const risk =
    across * 2.35 + (big ? settling * (0.32 + random(d.seed + 191) * 0.64) : 0);
  const error =
    risk +
    Math.max(
      Math.abs(shot.timing) / window,
      Math.abs(contact.x - (d.foot ?? 0)) / reach,
    );
  const missed = error > 1 || contact.y > 1.85;
  const edge = !missed && error > 0.76;
  const loft = shot.kind === "K" || shot.kind === "D" || shot.loft;
  const speed =
    (shot.kind === "D"
      ? 39
      : shot.kind === "S"
        ? 35
        : shot.kind === "A"
          ? 26
          : loft
            ? 34
            : 33) *
    (1 + ((bat?.power ?? 75) - 75) * 0.004) *
    (1 - Math.min(0.85, Math.abs(shot.timing) * (big ? 4.2 : 6))) *
    (1 - settling * (big ? 0.38 : 0.16)) *
    (edge ? 0.55 : 1);
  const drag =
    4 -
    (d.dewFactor ?? (d.weather === "Dew" ? 1 : 0)) -
    0.012 * ((d.temperatureC ?? 20) - 20);
  const positions = formation(d.preset, d.left);
  const keeperZ = d.spin ? 11.3 : 14;
  if (edge) positions.push([0, keeperZ]);
  const family = missed ? "Beaten" : edge ? "Edge" : shotFamily(d, shot.angle);
  const thin = random(d.seed + 887) < 0.64;
  const direction = edge
    ? Math.sign(contact.x || (d.left ? -1 : 1)) *
      (thin
        ? Math.PI - random(d.seed + 987) * 0.14
        : 2.35 + random(d.seed + 444) * 0.49)
    : shot.angle + (big ? settling * (random(d.seed + 408) - 0.5) * 0.58 : 0);
  const pad =
    missed &&
    contact.y > 0.16 &&
    contact.y < 0.7 &&
    Math.abs(contact.x + (d.left ? -1 : 1) * 0.085) < 0.105;
  const lift = edge
    ? 1.1 + random(d.seed + 458) * 3.4
    : loft
      ? shot.loft
        ? 17
        : 9 + random(d.seed + 386) * 6
      : 0.8;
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
    fielder = -1;
  if (!missed) {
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
          const available =
            end +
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
      ? Math.round((at + (1.46 * (at - release)) / 17.6) * 240)
      : null;
  return {
    family,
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

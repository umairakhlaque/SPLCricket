export const release = 1.6,
  impact = 518 / 240;
export const physicsDt = 1 / 240;
export type Ratings = (typeof import("../players_150.json"))[number]["ratings"];
export type Delivery = {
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
      (d.spin ? base * 0.68 : base) +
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
    ({ Hard: 0.62, Green: 0.48, Dry: 0.42, Damp: 0.35 }[d.pitch] ?? 0.48) *
    (1 + 0.12 * (d.footmarks ?? 0) - 0.04 * dew);
  const side = d.variation === 1 ? 1 : d.variation === 2 ? -1 : 0;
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
    (side || 1) *
    (d.pitch === "Dry" ? 2.8 : 1.4) *
    (1 - 0.4 * dew) *
    (1 + (d.footmarks ?? 0));
  const seam =
    ((side * (d.bowl?.seamRating ?? 75)) / 75) *
    (d.pitch === "Green" ? 1.8 : 0.65);
  const origin = d.around ? 0.5 : -0.5;
  return {
    x:
      origin * (1 - u) +
      d.line * u +
      (curve + spin * 0.28) * u * (1 - u) +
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
export function formation(preset?: string) {
  const factor =
    preset === "Attacking"
      ? 0.65
      : preset === "Ring"
        ? 0.8
        : preset === "Death Boundary"
          ? 1.18
          : 1;
  return stations.map(([x, z]) => [x * factor, z * factor]);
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
  const error = Math.max(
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
    (1 - Math.min(0.85, Math.abs(shot.timing) * 7)) *
    (edge ? 0.55 : 1);
  const drag =
    4 -
    (d.dewFactor ?? (d.weather === "Dew" ? 1 : 0)) -
    0.012 * ((d.temperatureC ?? 20) - 20);
  const positions = formation(d.preset);
  const direction = edge ? Math.sign(shot.angle || 1) * 2.3 : shot.angle;
  function path(t: number) {
    if (missed) return flight(d, at + t);
    const distance = loft
      ? speed * t
      : Math.max(0, speed * t - 0.5 * drag * t * t);
    return {
      x: contact.x + distance * Math.sin(direction),
      z: contact.z - distance * Math.cos(direction),
      y: Math.max(
        0.036,
        contact.y + (loft ? (shot.loft ? 17 : 14) : 0.8) * t - 4.905 * t * t,
      ),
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
        runs = loft && p.y > 0.036 ? 6 : 4;
        result = runs === 6 ? "Six" : "Four";
        break;
      }
      fielder = positions.findIndex(
        ([x, z]) =>
          Math.hypot(x - p.x, z - p.z) <
            Math.max(0, end - 0.25 + ((field?.reflex ?? 75) - 75) * 0.002) *
              (6 + ((field?.groundField ?? 75) - 75) * 0.025) +
              0.65 +
              ((field?.diveRange ?? 75) - 75) * 0.008 && p.y < 2,
      );
      if (fielder >= 0 || end >= Math.min(5, speed / drag)) {
        if (
          loft &&
          p.y > 0.036 &&
          fielder >= 0 &&
          random(d.seed + 113) < (field?.catching ?? 90) / 100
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
  const noBall = Math.abs(d.error ?? 0) > 0.32;
  const wide = !noBall && missed && Math.abs(contact.x) > 0.88;
  if ((noBall || d.freeHit) && ["Bowled", "Caught"].includes(result))
    result = "Dot";
  if (wide) result = "Wide";
  if (noBall || wide) runs++;
  if (noBall) result = "No ball";
  const pitching = flight(d, bounceTime(d));
  const drs = {
    pitching: Math.abs(pitching.x) < 0.15,
    impact: Math.abs(contact.x) < 0.15,
    wickets: Math.abs(wicket.x) < 0.15 && wicket.y < 0.75,
    edge,
  };
  const bailFrame =
    result === "Bowled"
      ? Math.round((at + (1.46 * (at - release)) / 17.6) * 240)
      : null;
  return {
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
  if (["Caught", "Bowled", "Run out", "LBW"].includes(event.result))
    next.striker = ++next.wickets + 1;
  if (
    ((event.runs - Number(event.noBall || event.wide)) % 2 === 1) !==
    (next.balls !== state.balls && next.balls % 6 === 0)
  )
    [next.striker, next.partner] = [next.partner, next.striker];
  return next;
}

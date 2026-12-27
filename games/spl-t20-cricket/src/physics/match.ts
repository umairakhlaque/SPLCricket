export const release = 1.6,
  impact = 2.16;
export type Delivery = {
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
export function arrival(d: Delivery) {
  return d.power === undefined
    ? impact - (d.effort ? 0.045 : 0)
    : release + (17.6 * 3.6) / (90 + 0.6 * d.power);
}
export function flight(d: Delivery, time: number) {
  const duration = arrival(d) - release;
  const t = Math.max(0, time - release);
  const u = t / duration;
  const bounce = (d.length + 9) / 17.6;
  const vertical =
    (0.036 - 2.12 + 4.905 * (bounce * duration) ** 2) / (bounce * duration);
  const after = t - bounce * duration;
  const restitution = (
    { Hard: 0.62, Green: 0.48, Dry: 0.42, Damp: 0.35 } as Record<string, number>
  )[d.pitch];
  const turn = d.variation === 1 ? 1 : d.variation === 2 ? -1 : 0;
  const curve = turn * (d.weather === "Humid" ? 0.65 : 0.4);
  return {
    x:
      -0.5 +
      (0.5 + d.line) * u +
      curve * u * (1 - u) +
      Math.max(0, after) * turn * (d.pitch === "Dry" ? 2 : 1),
    y:
      after < 0
        ? 2.12 + vertical * t - 4.905 * t * t
        : Math.max(
            0.036,
            0.036 +
              after * restitution * (9.81 * bounce * duration - vertical) -
              4.905 * after * after,
          ),
    z: -9 + 17.6 * u,
  };
}
export type Shot = { kind: string; angle: number; timing: number };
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
  const missed = Math.abs(shot.timing) > 0.112 || Math.abs(contact.x) > 0.53;
  const loft = shot.kind === "K";
  const speed =
    (loft ? 34 : 33) * (1 - Math.min(0.85, Math.abs(shot.timing) * 7));
  function path(t: number) {
    if (missed) return flight(d, at + t);
    const distance = loft
      ? speed * t
      : Math.max(0, speed * t - 0.5 * (d.weather === "Dew" ? 3 : 4) * t * t);
    return {
      x: contact.x + distance * Math.sin(shot.angle),
      z: contact.z - distance * Math.cos(shot.angle),
      y: Math.max(0.036, contact.y + (loft ? 14 : 0.8) * t - 4.905 * t * t),
    };
  }
  let end = 0.25,
    result = Math.abs(wicket.x) < 0.15 && wicket.y < 0.75 ? "Bowled" : "Dot",
    runs = 0,
    fielder = -1;
  if (!missed) {
    for (let i = 1; i <= 600; i++) {
      end = i / 120;
      const p = path(end);
      if (Math.hypot(p.x, p.z) >= 65) {
        runs = loft && p.y > 0.036 ? 6 : 4;
        result = runs === 6 ? "Six" : "Four";
        break;
      }
      fielder = stations.findIndex(
        ([x, z]) =>
          Math.hypot(x - p.x, z - p.z) < Math.max(0, end - 0.25) * 6 + 0.65 &&
          p.y < 2,
      );
      if (
        fielder >= 0 ||
        end >= Math.min(5, speed / (d.weather === "Dew" ? 3 : 4))
      ) {
        if (loft && p.y > 0.036 && fielder >= 0) result = "Caught";
        else {
          runs = end < 1.3 ? 0 : end < 2.9 ? 1 : 2;
          result = runs ? runs + " run" + (runs > 1 ? "s" : "") : "Dot";
        }
        break;
      }
    }
  }
  return { path, end, at, missed, runs, result, fielder };
}
export function innings() {
  return { balls: 0, runs: 0, wickets: 0, striker: 0, partner: 1 };
}
export function score(
  state: ReturnType<typeof innings>,
  event: ReturnType<typeof resolve>,
) {
  const next = {
    ...state,
    balls: state.balls + 1,
    runs: state.runs + event.runs,
  };
  if (["Caught", "Bowled"].includes(event.result))
    next.striker = ++next.wickets + 1;
  if ((event.runs % 2 === 1) !== (next.balls % 6 === 0))
    [next.striker, next.partner] = [next.partner, next.striker];
  return next;
}

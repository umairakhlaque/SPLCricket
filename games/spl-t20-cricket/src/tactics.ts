import { tuning } from "./tuning.ts";
import { planBall, formation, flight, arrival, ballAt, battingAbility, random, type Delivery, type Shot } from "./physics/match.ts";
import { chooseStroke, suitability, strokeOf, toward } from "./strokes.ts";
/** What anyone watching could have written down about a completed ball. */
export type Seen = { batter: string; stroke: string; runs: number; plan: string; zone: "off" | "straight" | "leg"; out: boolean };
export const zoneOf = (angle: number, left: boolean): Seen["zone"] => { const t = toward(angle, left); return Math.abs(t) < 20 || Math.abs(t) > 160 ? "straight" : t > 0 ? "off" : "leg"; };
export type Situation = {
  seed: number; balls: number; limit: number; left: boolean; spin: boolean; swing: number;
  /** Runs per ball still needed, 0 when setting a target. */
  need: number;
  confidence: number; faced: number; tail: boolean; history: Seen[];
};
/** The computer's next ball. It sees the match so far, never the aim or stroke being chosen. */
export function planDelivery(s: Situation) {
  const plain = planBall(s.seed, s.balls, s.limit, s.left, s.spin, s.confidence, s.need, s.swing), side = s.left ? -1 : 1, a = tuning.ai;
  const mine = s.history.slice(-a.memory), last = s.history.slice(-a.repeat).map((b) => b.plan), roll = random(s.seed + 1301), jitter = random(s.seed + 1409) - 0.5, depth = random(s.seed + 1511);
  const count = (t: (b: Seen) => boolean) => mine.filter(t).length;
  let ball: { plan: string; line: number; length: number; variation: number } = plain;
  if (roll < a.adapt) {
    const covers = count((b) => b.zone === "off" && b.runs > 0 && /drive|cut/i.test(b.stroke)), pulls = count((b) => /Pull|Hook|Slog/.test(b.stroke)), sweeps = count((b) => /weep|Switch/.test(b.stroke));
    if (s.spin && sweeps >= 2) ball = { ...plain, plan: "Fuller, straighter", length: 6.5 + depth * 0.9, line: side * 0.02 + jitter * 0.12, variation: 2 };
    else if (pulls >= 2) ball = depth < 0.35 && !s.spin ? { plan: "Slower ball", length: 5.4 + depth * 2, line: side * 0.12 + jitter * 0.3, variation: 3 } : { ...plain, plan: "Fuller", length: 6 + depth * 1.5, line: side * 0.1 + jitter * 0.24 };
    else if (covers >= 2) ball = { ...plain, plan: "Cramp the drive", length: s.spin ? 4.2 + depth : 3 + depth * 1.6, line: side * -0.03 + jitter * 0.16, variation: s.spin ? plain.variation : 2 };
    else if (s.tail && s.faced < 12) ball = { ...plain, plan: "Attack the stumps", length: s.spin ? 5.4 + depth * 1.4 : 6.5 + depth * 1.8, line: jitter * 0.16 };
    else if (s.faced < 3 && !s.spin) ball = { plan: "Test outside off", length: 4.4 + depth * 1.2, line: side * (0.15 + depth * 0.12), variation: 1 };
    else if (s.confidence > 62 && !s.spin) ball = depth < 0.5 ? { plan: "Slower ball", length: 4.8 + depth * 3, line: side * 0.2 + jitter * 0.2, variation: 3 } : { plan: "Wide yorker", length: 7.6 + depth * 0.7, line: side * (0.44 + jitter * 0.2), variation: 0 };
  }
  // Never the same idea three times running.
  if (last.length === a.repeat && last.every((p) => p === ball.plan)) { const other = planBall(s.seed + 7919, s.balls, s.limit, s.left, s.spin, s.confidence, s.need, s.swing); ball = other.plan === ball.plan ? { ...other, plan: "Change-up", length: s.spin ? 3.9 : 1.6 + depth, line: side * 0.1 } : other; }
  return ball;
}
/** Field for the computer's bowling side. */
export function planField(s: Pick<Situation, "balls" | "limit" | "confidence" | "faced">, preset: string) {
  if (s.balls < s.limit * 0.3) return s.faced < 3 ? "Attacking" : "Powerplay";
  if (s.balls >= s.limit * 0.8 || s.confidence > 75) return "Death Boundary";
  return s.confidence < 32 ? "Attacking" : preset === "Attacking" ? "Ring" : preset;
}
/** Picks a stroke by weighing the ball, the gaps and the state of the match. */
export function chooseShot(d: Delivery, s: Pick<Situation, "balls" | "limit" | "need" | "confidence"> & { wickets: number }): Omit<Shot, "timing"> {
  const ball = ballAt(d), left = !!d.left, b = d.bat, field = formation(d.preset, left), contact = flight(d, arrival(d));
  // Reading the ball is imperfect, more so for a nervous batter.
  const blur = 0.11 * (1.2 - (b?.adaptability ?? 60) / 130), seen = { ...ball, off: ball.off + (random(d.seed + 2203) - 0.5) * blur, height: ball.height + (random(d.seed + 2309) - 0.5) * blur };
  const left6 = Math.max(1, s.limit - s.balls), rate = s.need ? s.need * 6 : 7.6 + (s.balls / s.limit) * 3, late = s.balls / s.limit > 0.75 ? 0.12 : 0;
  const intent = Math.min(1, Math.max(0.12, 0.24 + (rate - 6) * 0.055 + late + ((b?.aggression ?? 55) - 60) * 0.004 + (s.confidence - 45) * 0.004 - s.wickets * 0.028 - (left6 > 60 ? 0.03 : 0)));
  let best: Omit<Shot, "timing"> = { kind: "B", angle: 0 }, top = -9;
  for (let i = 0; i < 24; i++) {
    const angle = -Math.PI + (i * Math.PI) / 12;
    let gap = 9;
    for (const [x, z] of field) { const r = Math.hypot(x - contact.x, z - contact.z); if (r < 6) continue; const da = Math.abs(Math.atan2(Math.sin(angle - Math.atan2(x - contact.x, contact.z - z)), Math.cos(angle - Math.atan2(x - contact.x, contact.z - z)))); gap = Math.min(gap, (da * r) / 6); }
    for (const kind of ["B", "A", "J", "S", "D"]) {
      if (kind === "B" && i !== 12) continue;
      const name = chooseStroke(seen, angle, left, kind), fit = suitability(name, seen, b?.unconventional ?? 50), able = battingAbility(d, angle), attack = { B: 0, A: 0.25, J: 0.5, S: 0.6, D: 1 }[kind]!;
      const risk = (1 - fit) * (0.55 + attack * 0.75) + attack * (1 - able) * 0.9, reward = kind === "B" ? 0.1 : 0.2 + attack * (kind === "D" ? tuning.ai.big : 0.62) * (strokeOf(name).pace ?? 1) + Math.min(2.4, gap) * (kind === "D" ? 0.08 : 0.17);
      const value = reward * (0.45 + intent) - risk * (1.25 - intent * 0.72) + (random(d.seed + i * 13 + kind.charCodeAt(0)) - 0.5) * tuning.ai.whim;
      if (value > top) { top = value; best = { kind, angle }; }
    }
  }
  // Good balls outside off early on are often left.
  if (top < 0.02 && ball.off > 0.32 && intent < 0.4) return { kind: "X", angle: 0 };
  return best;
}

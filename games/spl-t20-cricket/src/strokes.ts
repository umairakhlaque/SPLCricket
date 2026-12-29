import { tuning } from "./tuning.ts";
/** `off` is metres outside the middle stump toward off, already mirrored for left-handers. */
export type Ball = { off: number; height: number; length: number; spin: boolean; kmh: number };
type Fit = {
  /** Animation group. */
  family: string;
  /** Ideal line, tolerance, ideal height, tolerance, shortest and fullest comfortable length. */
  off: number; width: number; height: number; tall: number; short: number; full: number;
  cross?: boolean;
  /** How far the unconventional rating matters, 0 to 1. */
  odd?: number;
  /** Extra climb for strokes that go up by nature. */
  rise?: number;
  /** Share of the bat speed that reaches the ball. */
  pace?: number;
};
const f = (family: string, off: number, width: number, height: number, tall: number, short: number, full: number, more: Partial<Fit> = {}): Fit => ({ family, off, width, height, tall, short, full, ...more });
export const strokes = {
  "Leave": f("Leave", 0.5, 9, 0.8, 9, 0, 11),
  "Defence": f("Defence", 0.05, 0.5, 0.55, 0.7, 2.4, 8.2),
  "Dig out": f("Defence", 0.03, 0.42, 0.12, 0.35, 7, 9.4, { pace: 0.8 }),
  "Straight drive": f("Straight drive", 0.02, 0.3, 0.42, 0.42, 4.9, 8.2),
  "Back-foot punch": f("Straight drive", 0.12, 0.36, 0.95, 0.45, 1.6, 5, { pace: 0.9 }),
  "Extra cover drive": f("Cover drive", 0.2, 0.3, 0.42, 0.42, 4.7, 8.3),
  "Cover drive": f("Cover drive", 0.3, 0.32, 0.45, 0.45, 4.4, 8.3),
  "Square drive": f("Cover drive", 0.42, 0.32, 0.45, 0.45, 4, 8.3),
  "Open-face drive": f("Cover drive", 0.45, 0.4, 0.14, 0.4, 7.2, 9.4, { pace: 0.85 }),
  "On drive": f("On drive", -0.04, 0.24, 0.42, 0.42, 4.9, 8.2),
  "Flick": f("On drive", -0.12, 0.27, 0.5, 0.5, 3.8, 8.1),
  "Leg glance": f("Glance", -0.16, 0.26, 0.6, 0.6, 2.4, 8.2, { pace: 0.62 }),
  "Late cut": f("Late cut", 0.36, 0.3, 0.7, 0.45, 1.4, 5.8, { cross: true, pace: 0.62 }),
  "Square cut": f("Cut", 0.42, 0.32, 0.95, 0.42, 0.5, 4.4, { cross: true }),
  "Uppercut": f("Uppercut", 0.38, 0.36, 1.35, 0.42, 0, 3, { cross: true, odd: 0.45, rise: 7 }),
  "Pull": f("Hook", -0.02, 0.36, 1.05, 0.38, 0.4, 4.4, { cross: true }),
  "Hook": f("Hook", -0.08, 0.36, 1.45, 0.34, 0, 2.6, { cross: true, rise: 3 }),
  "Sweep": f("Sweep", -0.05, 0.36, 0.4, 0.4, 4, 7.9, { cross: true, pace: 0.85 }),
  "Slog sweep": f("Slog sweep", -0.02, 0.32, 0.45, 0.42, 3.6, 7.6, { cross: true, rise: 3 }),
  "Reverse sweep": f("Reverse sweep", 0.1, 0.32, 0.42, 0.4, 4.2, 7.8, { cross: true, odd: 0.6, pace: 0.8 }),
  "Switch hit": f("Switch hit", 0.12, 0.3, 0.5, 0.42, 3.8, 7.6, { cross: true, odd: 0.9, rise: 2 }),
  "Inside-out loft": f("Cover drive", 0.02, 0.28, 0.42, 0.42, 4.4, 8, { odd: 0.35 }),
  "Helicopter": f("Helicopter", 0.02, 0.27, 0.16, 0.4, 6.8, 9.2, { odd: 0.7 }),
  "Scoop": f("Scoop", -0.02, 0.28, 0.4, 0.5, 4.8, 8.8, { odd: 0.9, rise: 5, pace: 0.62 }),
  "Ramp": f("Scoop", 0.14, 0.3, 0.7, 0.7, 2, 8.8, { odd: 0.9, rise: 6, pace: 0.62 }),
} satisfies Record<string, Fit>;
export type StrokeName = keyof typeof strokes;
/** Where the player is hitting, in degrees: 0 straight, positive toward off, 180 behind. */
export const toward = (angle: number, left = false) => {
  const s = Math.sin(angle) * (left ? -1 : 1);
  return (Math.atan2(s, Math.cos(angle)) * 180) / Math.PI;
};
/** The stroke a batter would play to send this ball in that direction. Never refuses a direction. */
export function chooseStroke(ball: Ball, angle: number, left: boolean, kind: string, loft = false): StrokeName {
  const t = toward(angle, left), up = loft || kind === "D" || kind === "K", { length, height, off, spin } = ball;
  if (kind === "X") return "Leave";
  const yorker = length > 7.55, short = length < 2.9 || (height > 1.05 && length < 4);
  if (kind === "B") return yorker ? "Dig out" : "Defence";
  if (short) {
    if (Math.abs(t) < 28) return "Back-foot punch";
    if (t > 0) return up && t > 75 && height > 1 ? "Uppercut" : t > 112 ? (up ? "Uppercut" : "Late cut") : "Square cut";
    return height > 1.3 ? "Hook" : t < -140 ? "Leg glance" : "Pull";
  }
  if (spin) {
    if (t <= -48 && t > -150) return up ? "Slog sweep" : "Sweep";
    if (t >= 62) return up && t < 125 ? "Switch hit" : length < 4.2 ? "Late cut" : "Reverse sweep";
  } else {
    if (Math.abs(t) > 138 && loft) return t > 0 ? "Ramp" : "Scoop";
    if (up && t < -48 && t > -125 && length < 4.4) return "Pull";
  }
  if (Math.abs(t) > 160) return loft ? "Scoop" : t > 0 ? "Late cut" : "Leg glance";
  if (t > 12 && loft && off < 0.12) return "Inside-out loft";
  if (yorker) {
    if (up && t <= 25 && t > -80) return "Helicopter";
    if (t > 12) return off > 0.25 ? "Open-face drive" : kind === "A" ? "Dig out" : t > 34 ? "Cover drive" : "Extra cover drive";
    if (t > -80) return "Dig out";
    return "Leg glance";
  }
  if (t > 98) return "Late cut";
  if (t > 62) return length < 4.6 ? "Square cut" : "Square drive";
  if (t > 34) return "Cover drive";
  if (t > 12) return "Extra cover drive";
  if (t > -12) return "Straight drive";
  if (t > -38) return "On drive";
  return t > -105 ? "Flick" : "Leg glance";
}
const bell = (x: number, w: number) => Math.exp(-((x / w) ** 2));
/** 0 to 1: how well the stroke matches the ball. Low is risky, never forbidden. */
export function suitability(name: StrokeName, ball: Ball, unconventional = 60) {
  const s: Fit = strokes[name];
  const wide = ball.off - s.off, line = Math.abs(wide) < s.width * 0.45 ? 1 : bell(Math.abs(wide) - s.width * 0.45, s.width);
  const tall = Math.abs(ball.height - s.height), high = tall < s.tall * 0.5 ? 1 : bell(tall - s.tall * 0.5, s.tall);
  const miss = Math.max(0, s.short - ball.length, ball.length - s.full);
  const skill = 1 - (s.odd ?? 0) * 0.62 * (1 - unconventional / 100);
  return Math.max(0.04, line * (0.35 + 0.65 * high) * bell(miss, 1.7) * skill);
}
export const strokeOf = (name: StrokeName): Fit => strokes[name];
/** Expected turn as a label. */
export const turnLevel = (degrees: number) => (degrees >= tuning.turn.sharp ? "Sharp" : degrees >= tuning.turn.moderate ? "Moderate" : "Low");

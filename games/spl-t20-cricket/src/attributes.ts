import { tuning } from "./tuning.ts";
import { bestXI } from "./selection.ts";
import type { Ratings } from "./physics/match.ts";
type Stored = (typeof import("./players_150.json"))[number];
export type Player = Omit<Stored, "ratings"> & { ratings: Ratings & Stored["ratings"] };
type Key = keyof Required<Ratings>;
/** Typical ratings by role, before each player's own strengths are added. */
const base: Record<Key, number> = {
  contact: 60, power: 60, vsPace: 60, vsSpin: 60, footwork: 60, temperament: 62, runningSpeed: 66, technique: 60, timing: 60, placement: 60, aggression: 55, adaptability: 60, offSide: 60, legSide: 60, unconventional: 45,
  paceRating: 34, swingRating: 32, seamRating: 32, spinRating: 30, controlRating: 34, accuracy: 34, deception: 32, death: 30, pressure: 40, stamina: 66, catching: 68, groundField: 68, armStrength: 66, reflex: 70, diveRange: 66, fitness: 70, keeping: 18,
};
const role: Record<string, Partial<Record<Key, number>>> = {
  Opener: { contact: 76, technique: 76, timing: 77, vsPace: 80, vsSpin: 70, footwork: 75, placement: 74, power: 70, temperament: 72, aggression: 64, adaptability: 70, offSide: 77, legSide: 72, unconventional: 50 },
  Batter: { contact: 77, technique: 79, timing: 75, vsPace: 74, vsSpin: 78, footwork: 77, placement: 78, power: 66, temperament: 78, aggression: 56, adaptability: 77, offSide: 74, legSide: 76, unconventional: 52 },
  Keeper: { contact: 72, technique: 70, timing: 72, vsPace: 70, vsSpin: 73, footwork: 74, placement: 71, power: 68, temperament: 70, aggression: 62, adaptability: 72, offSide: 70, legSide: 74, unconventional: 62, keeping: 80, reflex: 84, catching: 84, diveRange: 80 },
  Finisher: { contact: 70, technique: 62, timing: 73, vsPace: 74, vsSpin: 67, footwork: 64, placement: 68, power: 86, temperament: 76, aggression: 80, adaptability: 70, offSide: 64, legSide: 80, unconventional: 76, paceRating: 62, swingRating: 56, seamRating: 60, controlRating: 60, accuracy: 60, deception: 64, death: 62, pressure: 66 },
  "All-rounder": { contact: 66, technique: 65, timing: 65, vsPace: 66, vsSpin: 65, footwork: 65, placement: 65, power: 72, temperament: 68, aggression: 62, adaptability: 70, offSide: 65, legSide: 66, unconventional: 52, paceRating: 68, swingRating: 68, seamRating: 68, controlRating: 68, accuracy: 68, deception: 65, death: 62, pressure: 68, stamina: 78 },
};
const tail = { contact: 34, technique: 32, timing: 35, vsPace: 32, vsSpin: 34, footwork: 34, placement: 34, power: 56, temperament: 44, aggression: 66, adaptability: 40, offSide: 34, legSide: 38, unconventional: 24 };
const quick = { ...tail, controlRating: 76, accuracy: 76, deception: 72, death: 74, pressure: 74, stamina: 78 };
role.Fast = { ...quick, paceRating: 88, swingRating: 74, seamRating: 78 };
role["Fast-medium"] = { ...quick, contact: 38, technique: 37, paceRating: 77, swingRating: 82, seamRating: 80, controlRating: 80, accuracy: 80 };
const slow = { ...tail, contact: 40, technique: 40, timing: 40, vsSpin: 46, power: 50, controlRating: 78, accuracy: 78, deception: 78, death: 62, pressure: 74, stamina: 76 };
for (const r of ["Off spin", "Leg spin", "Left wrist spin"]) role[r] = { ...slow, spinRating: r === "Off spin" ? 78 : 83, controlRating: r === "Off spin" ? 82 : 75 };
/** Stored rating each newer attribute leans on when a player has none of their own. */
const kin: Partial<Record<Key, keyof Stored["ratings"]>> = { technique: "contact", timing: "contact", placement: "footwork", aggression: "power", adaptability: "temperament", offSide: "vsPace", legSide: "vsSpin", unconventional: "deception", accuracy: "controlRating", death: "deception", pressure: "temperament", fitness: "stamina", keeping: "reflex" };
const mean: Record<string, number> = { contact: 71, power: 73, vsPace: 73, vsSpin: 72, footwork: 72, temperament: 77, runningSpeed: 72, paceRating: 75, swingRating: 75, seamRating: 76, spinRating: 74, controlRating: 77, stamina: 74, deception: 76, catching: 68, groundField: 68, armStrength: 67, reflex: 73, diveRange: 67 };
const clamp = (v: number) => Math.round(Math.min(97, Math.max(12, v)));
const hash = (n: number) => { const x = Math.sin(n * 91.7 + 4.1) * 24634.6345; return x - Math.floor(x); };
export function profile(p: Stored, id = 0): Player {
  const own = p.ratings as Stored["ratings"] & Partial<Record<Key, number>>, shape = { ...base, ...role[p.role] }, out = {} as Record<Key, number>;
  (Object.keys(base) as Key[]).forEach((k, i) => {
    const known = kin[k];
    if (known && own[k] !== undefined) out[k] = own[k]!; // a customised value always wins
    else { const from = (known ?? k) as keyof Stored["ratings"]; out[k] = clamp(shape[k] + (own[from] - mean[from]) * 0.34 + (known ? (hash(id * 37 + i) - 0.5) * 9 : 0)); }
  });
  return { ...p, ratings: out as Player["ratings"] };
}
const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
export const battingMerit = (r: Player["ratings"]) => r.contact * 0.2 + r.technique! * 0.2 + r.timing! * 0.18 + ((r.vsPace + r.vsSpin) / 2) * 0.2 + r.power * 0.12 + r.temperament * 0.1;
export const bowlingMerit = (p: Player) => { const r = p.ratings, craft = /spin/.test(p.role) ? r.spinRating : (r.paceRating * 2 + r.swingRating + r.seamRating) / 4; return craft * 0.42 + r.controlRating * 0.3 + r.deception * 0.18 + r.pressure! * 0.1; };
/** Weighted strength of the side a squad would pick. */
export function strength(squad: Player[]) {
  const xi = bestXI(squad as never).map((i) => squad[i]), weight = [1.2, 1.2, 1.1, 1.05, 0.95, 0.75, 0.75, 0.7, 0.3, 0.3, 0.3];
  const batting = xi.reduce((n, p, i) => n + battingMerit(p.ratings) * weight[i], 0) / weight.reduce((a, b) => a + b, 0);
  const bowling = avg(xi.filter((p) => /Fast|spin|All-rounder|Finisher/.test(p.role)).map(bowlingMerit)), fielding = avg(xi.map((p) => (p.ratings.catching + p.ratings.groundField + p.ratings.reflex) / 3));
  const w = tuning.balance;
  return { batting, bowling, fielding, total: batting * w.batting + bowling * w.bowling + fielding * w.fielding };
}
/** Team characters: positive leans to batting, negative to bowling. */
const lean = [0.5, 1, -0.4, -1, 0.2, -0.8, 0.9, -0.2, 0.6, -0.8];
const batKeys: Key[] = ["contact", "technique", "timing", "vsPace", "vsSpin", "power", "temperament"], bowlKeys: Key[] = ["paceRating", "swingRating", "seamRating", "spinRating", "controlRating", "accuracy", "deception"];
/** Completes every rating and levels the league. Names, numbers, roles and order never change. */
export function prepareSquads(roster: readonly Stored[]): Player[] {
  const all = roster.map((p, i) => profile(p, i)), teams = Math.floor(all.length / 15), of = (t: number) => all.slice(t * 15, t * 15 + 15);
  const nudge = (list: Player[], keys: Key[], by: number) => { for (const p of list) for (const k of keys) if ((p.ratings[k] ?? 0) >= 45) p.ratings[k] = Math.min(97, Math.max(12, (p.ratings[k] ?? 0) + by)); };
  const league = (k: "batting" | "bowling") => avg(Array.from({ length: teams }, (_, t) => strength(of(t))[k]));
  for (const [k, keys, sign] of [["batting", batKeys, 1], ["bowling", bowlKeys, -1]] as const) {
    const m = league(k);
    for (let t = 0; t < teams; t++) for (let n = 0; n < 5; n++) nudge(of(t), keys, m + sign * (lean[t % 10] ?? 0) * tuning.balance.identity - strength(of(t))[k]);
  }
  const target = avg(Array.from({ length: teams }, (_, t) => strength(of(t)).total));
  for (let t = 0; t < teams; t++) for (let n = 0; n < 6; n++) nudge(of(t), [...batKeys, ...bowlKeys], (target - strength(of(t)).total) * 0.9);
  for (const p of all) for (const k of Object.keys(p.ratings) as Key[]) p.ratings[k] = Math.round(p.ratings[k]!);
  return all;
}

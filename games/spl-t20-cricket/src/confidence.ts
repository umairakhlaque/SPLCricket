import { tuning } from "./tuning.ts";
import { battingMerit, type Player } from "./attributes.ts";
import type { Shot, resolve } from "./physics/match.ts";
export type Mind = { value: number; well: number; faced: number; milestones: number; change: number; why: string };
export function startingConfidence(p: Player) {
  const s = tuning.confidence.start, r = p.ratings;
  const by = p.role === "Opener" ? (battingMerit(r) >= 75 ? s.elite : s.aggressive) : p.role === "Batter" ? (r.technique! >= r.temperament ? s.technical : s.anchor) : p.role === "Keeper" ? s.anchor : p.role === "Finisher" ? s.finisher : p.role === "All-rounder" ? (r.contact >= 66 ? s.battingAll : s.bowlingAll) : s.bowler;
  return by;
}
const clamp = (v: number) => Math.min(100, Math.max(0, v));
/** One innings of batters. Make a new book for each innings. */
export function confidenceBook(overs: number) {
  const minds = new Map<string, Mind>(), pair = tuning.confidence.milestones[overs] ?? tuning.confidence.milestones[20];
  const of = (id: string, p?: Player) => { let m = minds.get(id); if (!m) minds.set(id, (m = { value: p ? startingConfidence(p) : 40, well: 0, faced: 0, milestones: 0, change: 0, why: "" })); return m; };
  return {
    of,
    size: () => minds.size,
    /** Call exactly once per completed ball. */
    record(id: string, partner: string, e: ReturnType<typeof resolve>, shot: Shot | null) {
      const m = of(id), c = tuning.confidence.event, before = m.value, runs = e.runs - Number(e.noBall || e.wide);
      let gain = 0, why = "";
      const add = (v: number, w: string) => { gain += v; why ||= w; };
      if (e.wide) { m.change = 0; m.why = ""; return m; }
      m.faced++;
      const out = ["Bowled", "Caught", "LBW", "Run out"].includes(e.result), choseToLeave = e.left || !shot || !e.played;
      if (e.dropped || e.result === "Dropped") add(c.dropped, "Dropped");
      else if (e.narrowLbw) add(c.narrowLbw, "Close LBW call");
      else if (e.edge) add(c.edge, "Edge");
      else if (e.missed) { if (!choseToLeave) add(c.beaten, "Beaten"); }
      else if (e.controlled && !out) {
        add(runs >= 6 ? c.six : runs >= 4 ? c.four : runs >= 2 ? c.twos : runs === 1 ? c.single : c.defence, runs >= 6 ? "Clean six" : runs >= 4 ? "Clean four" : runs >= 2 ? "Placed for " + runs : runs === 1 ? "Controlled single" : "Solid contact");
      }
      const well = !out && !e.dropped && !e.narrowLbw && (e.controlled || (choseToLeave && e.missed && e.result === "Dot"));
      if (well) {
        m.well++;
        if (m.milestones === 0 && m.well >= pair[0]) { m.milestones = 1; add(c.firstMilestone, "Settling in"); }
        else if (m.milestones === 1 && m.well >= pair[1]) { m.milestones = 2; add(c.secondMilestone, "Well set"); }
      }
      m.value = clamp(before + gain);
      m.change = m.value - before;
      m.why = why;
      if (out) { const other = e.result === "Run out" && e.partnerOut ? id : partner, q = of(other); q.value = clamp(q.value + c.partnerOut); }
      return m;
    },
  };
}

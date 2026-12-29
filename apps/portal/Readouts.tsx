import { tuning } from "../../games/spl-t20-cricket/src/tuning";
import { turnLevel } from "../../games/spl-t20-cricket/src/strokes";
export type BallRead = { kind: string; spin: boolean; low: number; high: number; release: number | null; pitch: number | null; turned: number | null; expected: number; rpm: number; arrow: number };
export type Report = { timing: string; contact: string; stroke: string; footwork: string; change: number; why: string; dropped: boolean };
const paceTone = (v: number) => (v >= tuning.pace.red ? "red" : v >= tuning.pace.yellow ? "yellow" : "green");
const paceWord = { green: "Medium", yellow: "Quick", red: "Express" };
const turnTone = { Low: "green", Moderate: "yellow", Sharp: "red" } as const;
/** Estimates are always marked as estimates. Measured values come from the simulated flight. */
export function BallMeter({ ball: b }: { ball: BallRead }) {
  if (b.spin) {
    const measured = b.turned !== null, value = Math.abs(b.turned ?? b.expected), level = turnLevel(value), on = Math.max(1, Math.min(6, Math.round((value / tuning.turn.full) * 6)));
    return (
      <div className="meter9" role="group" aria-label="Spin">
        <small>{b.kind}{b.release !== null ? " · " + Math.round(b.release) + " km/h" : " · " + b.low + "–" + b.high + " km/h est."}</small>
        <b className={turnTone[level]}>{b.arrow !== 0 && <span aria-label={b.arrow > 0 ? "turns right" : "turns left"}>{b.arrow > 0 ? "→ " : "← "}</span>}{level} turn <em>{value.toFixed(1)}°</em></b>
        <div className="seg" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <i key={i} className={i < on ? (i < 2 ? "green" : i < 4 ? "yellow" : "red") : ""} />)}</div>
        <small>{measured ? "Measured off the pitch" : "Expected · " + b.rpm + " rpm"}</small>
      </div>
    );
  }
  const known = b.pitch ?? b.release, tone = paceTone(known ?? (b.low + b.high) / 2);
  return (
    <div className="meter9" role="group" aria-label="Pace">
      <small>{b.kind}</small>
      <b className={tone}>{known === null ? b.low + "–" + b.high : Math.round(known)} <em>km/h</em></b>
      <small>{b.pitch !== null ? "At the pitch · " + Math.round(b.release!) + " at release" : b.release !== null ? "At release · " + paceWord[tone] : "Estimated range"}</small>
    </div>
  );
}
export function Feedback({ report: r, ball, brief }: { report: Report; ball: BallRead | null; brief: boolean }) {
  const good = /Perfect|Middle|Balanced/, bad = /Missed|Edge|Toe|Wrong|Reaching/;
  const speed = ball ? (ball.spin ? (ball.turned !== null ? Math.abs(ball.turned).toFixed(1) + "° turn" : Math.round(ball.release ?? 0) + " km/h") : Math.round(ball.release ?? 0) + " km/h") : "";
  const rows = brief ? [["Timing", r.timing], ["Contact", r.contact]] : [["Timing", r.timing], ["Contact", r.dropped ? r.contact + ", dropped" : r.contact], ["Footwork", r.footwork], ["Delivery", speed]];
  return (
    <div className="report9" role="status">
      <h4>{r.stroke}</h4>
      <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className={good.test(v) ? "good" : bad.test(v) ? "bad" : ""}>{v}</dd></div>)}</dl>
      {r.change !== 0 && <p className={r.change > 0 ? "good" : "bad"}>{r.change > 0 ? "+" : "−"}{Math.abs(Math.round(r.change))} confidence{r.why && !brief ? " · " + r.why : ""}</p>}
    </div>
  );
}

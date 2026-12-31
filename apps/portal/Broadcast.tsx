import type { ReactNode } from "react";
import { confidenceState } from "../../games/spl-t20-cricket/src/tuning";
export type Line = { name: string; runs: number; balls: number; confidence?: number };
function Mind({ v }: { v?: number }) {
  if (v === undefined) return null;
  return <i className={"mind " + (v <= 20 ? "low" : v <= 60 ? "mid" : "high")} role="img" aria-label={"Confidence " + Math.round(v) + ", " + confidenceState(v)} title={"Confidence " + Math.round(v) + " · " + confidenceState(v)}><u style={{ width: v + "%" }} /></i>;
}
export function ScoreBar(p: { code: string; colour: string; rival: string; runs: number; wickets: number; overs: string; striker: Line; partner: Line; bowler: { name: string; figures: string }; note: string; over: string[]; free: boolean; confidence?: number; timing?: string }) {
  return (
    <div className="bar" role="region" aria-label="Score" style={{ "--team": p.colour } as React.CSSProperties}>
      <div className="bar-live"><b>SPL</b><em>LIVE</em></div>
      <div className="bar-team"><b>{p.code}</b><small>v {p.rival}</small></div>
      <div className="bar-score"><b>{p.runs}<i>/</i>{p.wickets}</b><small>{p.overs}</small></div>
      <div className="bar-bat">
        <div className="on"><span>{p.striker.name}</span><b>{p.striker.runs}</b><small>{p.striker.balls}</small><Mind v={p.striker.confidence} /></div>
        <div><span>{p.partner.name}</span><b>{p.partner.runs}</b><small>{p.partner.balls}</small><Mind v={p.partner.confidence} /></div>
      </div>
      <div className="bar-bowl">
        <div><span>{p.bowler.name}</span><b>{p.bowler.figures}</b></div>
        <div className="balls" aria-label={"This over: " + (p.over.join(", ") || "no balls yet")}>
          {Array.from({ length: Math.max(6, p.over.length) }, (_, i) => <em key={i} className={p.over[i] === "W" ? "w" : p.over[i] === "4" || p.over[i] === "6" ? "b" : ""}>{p.over[i] ?? ""}</em>)}
        </div>
      </div>
      <div className="bar-note">{p.free ? <strong>FREE HIT</strong> : p.note}</div>
      {p.confidence !== undefined && <div className="bar-mind"><span>Confidence <b>{Math.round(p.confidence)}</b>/100</span><i><u style={{ width: p.confidence + "%" }} /></i></div>}
      {p.timing && <div className={"bar-time " + (p.timing === "Perfect" ? "good" : p.timing === "No shot" ? "" : "off")}><b>{({ Perfect: "Good timing", Early: "Early", Late: "Late", Missed: "Missed" } as Record<string, string>)[p.timing] ?? p.timing}</b></div>}
    </div>
  );
}
export function Banner({ result, sub }: { result: string; sub: string }) {
  const kind = result === "Six" ? "six" : result === "Four" ? "four" : "out";
  return <div className={"banner " + kind} role="status"><b>{result === "Six" ? "SIX" : result === "Four" ? "FOUR" : result.toUpperCase()}</b><span>{sub}</span></div>;
}
export function Intro({ rows }: { rows: [string, string][] }) {
  return <div className="lower">{rows.map(([label, text]) => { const [name, ...rest] = text.split(" · "); return <div key={label}><small>{label}</small><b>{name}</b><span>{rest.join(" · ")}</span></div>; })}</div>;
}
export function Loading({ part, failed, retry }: { part: number; failed: boolean; retry: () => void }) {
  return (
    <div className="hero loading">
      <div>
        <div className="eyebrow">SOLIHULL PREMIER LEAGUE</div>
        <h1>SPL <em>T20</em></h1>
        {failed ? <><p>The stadium could not be loaded. Check your connection.</p><button onClick={retry}>Try again</button></> : <><div className="load" role="progressbar" aria-valuenow={Math.round(part * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: part * 100 + "%" }} /></div><p>{part < 0.5 ? "Players are padding up" : part < 0.9 ? "Rolling the pitch" : "Switching on the floodlights"}</p></>}
      </div>
    </div>
  );
}
export function Menu({ open, toggle, children }: { open: boolean; toggle: () => void; children: ReactNode }) {
  return <div className={"menu" + (open ? " open" : "")}><button aria-expanded={open} aria-label="Match menu" onClick={toggle}>{open ? "✕" : "☰"}</button>{open && <div>{children}</div>}</div>;
}

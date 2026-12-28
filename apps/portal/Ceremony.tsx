import {
  bestXI,
  validXI,
  squadRole,
  canBowl,
} from "../../games/spl-t20-cricket/src/selection";
import { useState } from "react";
import players from "../../games/spl-t20-cricket/src/players_150.json";
import { random } from "../../games/spl-t20-cricket/src/physics/match";
import { sound } from "./mixer";
export const presets = ["Powerplay", "Attacking", "Ring", "Death Boundary"];
export function Ceremony({
  config,
  lock,
  back,
}: {
  config: {
    home: number;
    away: number;
    seed: number;
    pitch: string;
    weather: string;
    temperatureC: number;
    humidityPct: number;
    dewFactor: number;
    first: string;
  };
  lock: (first: string, xi: number[], bowler: number, preset: string) => void;
  back: () => void;
}) {
  const [phase, set] = useState("TOSS"),
    [call, choose] = useState(""),
    [first, decide] = useState(config.first),
    [xi, pick] = useState(
      bestXI(players.slice(config.home * 15, config.home * 15 + 15)),
    ),
    [bowler, open] = useState(xi[8]),
    [preset, place] = useState(presets[0]);
  const result = random(config.seed + 171) < 0.5 ? "Heads" : "Tails",
    won = call === result;
  const list = players.slice(config.home * 15, config.home * 15 + 15);
  return (
    <div className="hero">
      <article>
        <div className="eyebrow">{phase.replaceAll("_", " ")}</div>
        <h3>
          {config.pitch} surface · {config.weather}
        </h3>
        <p>
          {config.temperatureC} °C · {config.humidityPct}% humidity · Dew{" "}
          {Math.round(config.dewFactor * 100)}%
        </p>
        {phase === "TOSS" ? (
          <>
            <div
              className={"coin " + (call ? "spin" : "")}
              onAnimationEnd={() => set("Decision")}
            >
              SPL
            </div>
            {["Heads", "Tails"].map((side) => (
              <button
                disabled={!!call}
                key={side}
                onClick={() => {
                  choose(side);
                  sound("Start");
                }}
              >
                {side}
              </button>
            ))}
          </>
        ) : phase === "Decision" ? (
          <>
            <h3>
              {result} · {won ? "You won the toss" : "Opponent won the toss"}
            </h3>
            {(won
              ? ["Bat", "Bowl"]
              : [random(config.seed + 55) > 0.5 ? "Bat" : "Bowl"]
            ).map((role) => (
              <button
                key={role}
                onClick={() => {
                  decide(role);
                  set("LINEUP_LOCK");
                }}
              >
                You {role.toLowerCase()} first
              </button>
            ))}
          </>
        ) : (
          <>
            <h3>Playing XI · {xi.length}/11</h3>
            <p>5 batters · 1 keeper · 2 all-rounders · 2 pace · 1 spin</p>
            <div className="squad">
              {list.map((p, i) => (
                <label key={i}>
                  <input
                    type="checkbox"
                    checked={xi.includes(i)}
                    onChange={() =>
                      pick(
                        xi.includes(i) ? xi.filter((n) => n !== i) : [...xi, i],
                      )
                    }
                  />
                  {p.name} · {squadRole(p)}
                </label>
              ))}
            </div>
            <label>
              Opening bowler
              <select
                value={xi.includes(bowler) ? bowler : -1}
                onChange={(e) => open(+e.target.value)}
              >
                <option disabled value={-1}>
                  Choose bowler
                </option>
                {xi
                  .filter((i) => canBowl(list[i]))
                  .map((i) => (
                    <option value={i} key={i}>
                      {list[i].name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Field
              <select value={preset} onChange={(e) => place(e.target.value)}>
                {presets.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <button
              disabled={
                !validXI(xi.map((i) => list[i])) || !xi.includes(bowler)
              }
              onClick={() => lock(first, xi, bowler, preset)}
            >
              Lock XI and walk out
            </button>
          </>
        )}
        <button className="settings" onClick={back}>
          Back
        </button>
      </article>
    </div>
  );
}

import { createRoot } from "react-dom/client";
import { useState, useRef, useEffect } from "react";
import teams from "../../games/spl-t20-cricket/src/teams_spl.json";
import roster from "../../games/spl-t20-cricket/src/players_150.json";
import { cameras, qualities, view } from "../../games/spl-t20-cricket/src/view";
import {
  random,
  score,
  innings,
  resolve,
  impact,
  release,
  type Shot,
  type Delivery,
} from "../../games/spl-t20-cricket/src/physics/match";
import "./style.css";

const defaults = {
  home: 0,
  away: 1,
  pitch: "Hard",
  weather: "Dew",
  lighting: "Night Floodlights",
  overs: 3,
  first: "Bat",
  seed: 42,
};
type Setup = typeof defaults;
function Game({ setup, exit }: { setup: Setup; exit: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState({
    score: innings(),
    bat: true,
    stage: "Ready",
    cam: 0,
    q: 1,
    message: "",
    meter: 0,
    target: 0,
    variation: 0,
    angle: 0,
    team: setup.home,
  });
  const command = useRef((key: string) => {});
  useEffect(() => {
    const surface = canvas.current!;
    let state = innings(),
      target = 0,
      team = setup.first === "Bat" ? setup.home : setup.away;
    const rival = () => (team === setup.home ? setup.away : setup.home);
    let world = view(
      surface,
      teams[team].color,
      teams[rival()].color,
      setup.lighting === "Night Floodlights",
    );
    let stage = "Ready",
      cam = 0,
      q = 1,
      message = "",
      angle = 0.54,
      time = 0,
      start = 0,
      frame = 0,
      shot: Shot | null = null,
      event: ReturnType<typeof resolve> | null = null;
    let d: Delivery;
    function reset() {
      const seed = setup.seed + state.balls + target * 101;
      d = {
        ...setup,
        seed,
        line: (random(seed) - 0.5) * 0.19,
        variation: state.balls % 3,
        length: state.balls % 3 === 0 ? 8.05 : 5 + random(seed) * 1.6,
        effort: false,
      };
      stage = "Ready";
      time = 0;
      event = null;
      shot = null;
      message = "";
    }
    reset();
    function update() {
      setHud({
        score:
          event && ["Replay", "Result"].includes(stage)
            ? score(state, event)
            : state,
        bat: team === setup.home,
        stage,
        cam,
        q,
        message,
        meter:
          stage === "Live"
            ? Math.min(
                1,
                Math.max(
                  0,
                  (time - release + 0.15) / (0.71 - (d.effort ? 0.045 : 0)),
                ),
              )
            : 0,
        target,
        variation: d.variation,
        angle,
        team,
      });
    }
    function advance() {
      if (!event) return;
      state = score(state, event);
      if (
        state.balls >= setup.overs * 6 ||
        state.wickets >= 10 ||
        (target && state.runs >= target)
      ) {
        if (target) {
          stage = "Full time";
          message =
            state.runs === target - 1
              ? "Match tied"
              : teams[state.runs >= target ? team : rival()].name + " win";
          return;
        }
        target = state.runs + 1;
        team = rival();
        state = innings();
        world.dispose();
        world = view(
          surface,
          teams[team].color,
          teams[rival()].color,
          setup.lighting === "Night Floodlights",
        );
      }
      reset();
    }
    command.current = (key) => {
      if (key === "c" && stage !== "Replay") cam = (cam + 1) % cameras.length;
      if (key === "g") q = (q + 1) % 3;
      if (stage === "Ready") {
        if (key === "a" || key === "d") {
          const sign = key === "a" ? -1 : 1;
          if (team === setup.home) angle += sign * 0.18;
          else d.line = Math.max(-0.45, Math.min(0.45, d.line + sign * 0.08));
        }
        if (team !== setup.home) {
          if (key === "w" || key === "s")
            d.length = Math.max(
              2,
              Math.min(8.3, d.length + (key === "w" ? 0.5 : -0.5)),
            );
          if (["z", "x", "v"].includes(key))
            d.variation = ["z", "x", "v"].indexOf(key);
          if (key === "shift") d.effort = !d.effort;
        }
        if (key === " ") {
          stage = "Live";
          start = performance.now();
          if (team !== setup.home)
            shot = {
              kind: random(d.seed + 13) > 0.76 ? "K" : "J",
              angle: (random(d.seed + 29) - 0.5) * 3,
              timing: (random(d.seed + 5) - 0.5) * 0.25 + (d.effort ? 0.02 : 0),
            };
        }
      } else if (
        stage === "Live" &&
        team === setup.home &&
        ["j", "k", "l"].includes(key) &&
        !shot &&
        !event
      ) {
        shot = {
          kind: key.toUpperCase(),
          angle: key === "l" ? 2.4 : angle,
          timing: (performance.now() - start) / 1000 - impact,
        };
      } else if (stage === "Result" && key === "r") {
        stage = "Replay";
        start = performance.now();
        time = 0;
      } else if ((stage === "Replay" || stage === "Result") && key === " ")
        advance();
      update();
    };
    function keyboard(e: KeyboardEvent) {
      if (e.repeat) return;
      if (e.key === " ") e.preventDefault();
      command.current(e.key.toLowerCase());
    }
    window.addEventListener("keydown", keyboard);

    let last = "";
    function tick(now: number) {
      if (stage === "Live" || stage === "Replay") {
        time = ((now - start) / 1000) * (stage === "Replay" ? 0.35 : 1);
        const at = impact - (d.effort ? 0.045 : 0);
        if (!event && time >= at)
          event = resolve(d, shot ?? { kind: "J", angle, timing: 1 });
        if (event && time >= at + event.end + 0.35) {
          if (
            stage === "Live" &&
            (event.runs >= 4 || ["Caught", "Bowled"].includes(event.result))
          ) {
            stage = "Replay";
            start = now;
            message = event.result;
            time = 0;
          } else {
            stage = "Result";
            message = event.result;
            time = at + event.end;
          }
        }
        update();
      }
      const signature = [
        cam,
        q,
        time,
        d.line,
        d.length,
        stage,
        team,
        surface.clientWidth,
        surface.clientHeight,
      ].join("/");
      if (signature !== last) {
        world.draw(d, time, event, cam, q);
        last = signature;
      }
      frame = requestAnimationFrame(tick);
    }
    update();
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", keyboard);
      world.dispose();
    };
  }, [setup]);
  const press = (label: string, key: string) => (
    <button onClick={() => command.current(key)}>{label}</button>
  );
  const { score: s, stage, team } = hud;
  return (
    <main>
      <canvas ref={canvas} />
      <header>
        <b className="brand">
          SPL<span> T20</span>
        </b>
        {press(cameras[hud.cam] + "  ·  C", "c")}
        {press(qualities[hud.q] + "  ·  G", "g")}
        <button onClick={exit}>Exit</button>
      </header>
      {hud.message && (
        <h2>
          {stage === "Replay" ? "▶ REPLAY  ·  " : ""}
          {hud.message}
        </h2>
      )}
      <footer>
        <section>
          <strong style={{ color: teams[team].color }}>
            {teams[team].code}
          </strong>
          <strong>
            {s.runs}/{s.wickets}
          </strong>
          <span>
            {Math.floor(s.balls / 6)}.{s.balls % 6} / {setup.overs} OV
          </span>
          <span>{roster[team * 15 + Math.min(10, s.striker)].name} *</span>
          {hud.target > 0 && <span>Target {hud.target}</span>}
        </section>
        <nav>
          {stage === "Ready" ? (
            <>
              {hud.bat ? (
                <>
                  {press("A  ◀", "a")}
                  {Math.round((hud.angle * 180) / Math.PI)}°{press("▶  D", "d")}
                </>
              ) : (
                <>
                  {["A", "W", "S", "D"].map((k) => (
                    <button
                      key={k}
                      onClick={() => command.current(k.toLowerCase())}
                    >
                      {k}
                    </button>
                  ))}
                  {press(
                    ["Seam", "Away", "In"][hud.variation],
                    ["x", "v", "z"][hud.variation],
                  )}
                </>
              )}
              {press(hud.bat ? "Face ball  ·  Space" : "Bowl  ·  Space", " ")}
            </>
          ) : stage === "Live" ? (
            <>
              <div className="track">
                <i style={{ left: hud.meter * 100 + "%" }} />
              </div>
              {hud.bat ? (
                <>
                  {press("J  Drive", "j")}
                  {press("K  Loft", "k")}
                  {press("L  Ramp", "l")}
                </>
              ) : (
                "Bowling"
              )}
            </>
          ) : stage === "Full time" ? (
            <button onClick={exit}>New match</button>
          ) : (
            <>
              {stage === "Result" && press("R  Replay", "r")}
              {press(
                stage === "Replay" ? "Skip  ·  Space" : "Continue  ·  Space",
                " ",
              )}
            </>
          )}
        </nav>
      </footer>
    </main>
  );
}
function App() {
  const [setup, set] = useState(defaults),
    [playing, play] = useState(false);
  if (playing) return <Game setup={setup} exit={() => play(false)} />;
  function select(
    key: keyof Setup,
    label: string,
    options: (string | number)[],
  ) {
    return (
      <label>
        {label}
        <select
          value={setup[key]}
          onChange={(e) =>
            set({
              ...setup,
              [key]:
                typeof setup[key] === "number"
                  ? +e.target.value
                  : e.target.value,
            })
          }
        >
          {options.map((name, i) => (
            <option
              key={name}
              value={key === "home" || key === "away" ? i : name}
            >
              {name}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <article>
      <div className="brand">
        SPL<span> T20</span>
      </div>
      <p>SOLIHULL PREMIER LEAGUE</p>
      <h1>Quick match</h1>
      <aside>
        {select(
          "home",
          "Your team",
          teams.map((t) => t.name),
        )}
        {select(
          "away",
          "Opponent",
          teams.map((t) => t.name),
        )}
        {select("first", "First innings", ["Bat", "Bowl"])}
        {select("overs", "Overs", [3, 5, 10, 20])}
        {select("pitch", "Pitch", ["Hard", "Green", "Dry", "Damp"])}
        {select("weather", "Conditions", ["Dew", "Humid", "Clear"])}
        {select("lighting", "Lighting", ["Night Floodlights", "Afternoon Sun"])}
        <label>
          Match seed
          <input
            type="number"
            value={setup.seed}
            onChange={(e) => set({ ...setup, seed: +e.target.value })}
          />
        </label>
      </aside>
      <button disabled={setup.home === setup.away} onClick={() => play(true)}>
        {setup.home === setup.away
          ? "Choose different teams"
          : "Start match   →"}
      </button>
      <small>
        Auto fielding · Aim before delivery. Play your shot as the timing line
        reaches the striped zone.
      </small>
    </article>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

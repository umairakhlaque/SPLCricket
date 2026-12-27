import { createRoot } from "react-dom/client";
import { useState, useRef, useEffect } from "react";
import teams from "../../games/spl-t20-cricket/src/teams_spl.json";
import roster from "../../games/spl-t20-cricket/src/players_150.json";
import { cameras, qualities, view } from "../../games/spl-t20-cricket/src/view";
import {
  arrival,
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
  assist: true,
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
    power: 75,
    stroke: "j",
    length: 8.05,
    line: 0,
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
      cam = team === setup.home ? 0 : 2,
      q = 1,
      message = "",
      angle = 0.54,
      time = 0,
      start = 0,
      frame = 0,
      shot: Shot | null = null,
      event: ReturnType<typeof resolve> | null = null;
    let d: Delivery;
    let power = 75,
      stroke = "j";
    function reset() {
      const seed = setup.seed + state.balls + target * 101;
      d = {
        ...setup,
        seed,
        line: (random(seed) - 0.5) * 0.19,
        variation: state.balls % 3,
        length: state.balls % 3 === 0 ? 8.05 : 5 + random(seed) * 1.6,
        effort: false,
        power: team === setup.home ? undefined : power,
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
        power,
        stroke,
        line: d.line,
        length: d.length,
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
        cam = team === setup.home ? 0 : 2;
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
          if (team === setup.home) {
            angle = Math.max(-1.48, Math.min(1.48, angle + sign * 0.135));
            if (stroke === "l") stroke = "j";
          } else
            d.line = Math.max(
              -0.45,
              Math.min(0.45, d.line + (cam === 2 ? -sign : sign) * 0.08),
            );
        }
        if (team !== setup.home) {
          if (key === "w" || key === "s")
            d.length = Math.max(
              2,
              Math.min(8.3, d.length + (key === "w" ? 0.5 : -0.5)),
            );
          if (["z", "x", "v"].includes(key))
            d.variation = ["z", "x", "v"].indexOf(key);
          if (key === "shift") power = power === 100 ? 75 : 100;
          if (key === "q" || key === "e")
            power = Math.min(100, Math.max(0, power + (key === "q" ? -5 : 5)));
          if (key.startsWith("power:")) power = Number(key.slice(6));
          d.power = power;
        }
        if (team === setup.home && ["j", "k", "l"].includes(key)) stroke = key;
        if (key === " ") {
          if (team === setup.home && setup.assist)
            shot = {
              kind: stroke.toUpperCase(),
              angle: stroke === "l" ? 2.4 : angle,
              timing: 0,
            };
          stage = "Live";
          start = performance.now();
          if (team !== setup.home)
            shot = {
              kind: random(d.seed + 13) > 0.76 ? "K" : "J",
              angle: (random(d.seed + 29) - 0.5) * 3,
              timing:
                (random(d.seed + 5) - 0.5) * 0.25 + (power - 50) * 0.00065,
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
      if (e.repeat && !["a", "d", "w", "s", "q", "e"].includes(e.key)) return;
      if (e.key === " ") e.preventDefault();
      command.current(e.key.toLowerCase());
    }
    window.addEventListener("keydown", keyboard);

    let last = "";
    function tick(now: number) {
      if (stage === "Live" || stage === "Replay") {
        time = ((now - start) / 1000) * (stage === "Replay" ? 0.35 : 1);
        const at = arrival(d);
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
        angle,
        stroke,
        d.variation,
        d.line,
        d.length,
        stage,
        team,
        surface.clientWidth,
        surface.clientHeight,
      ].join("/");
      if (signature !== last) {
        world.draw(
          d,
          time,
          event,
          cam,
          q,
          false,
          team === setup.home && stage === "Ready"
            ? setup.assist && stroke === "l"
              ? 2.4
              : angle
            : undefined,
        );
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
  const ready = stage === "Ready",
    live = stage === "Live",
    batting = hud.bat;
  const direction =
    hud.stroke === "l" && setup.assist
      ? "Ramp"
      : Math.abs(hud.angle) < 0.14
        ? "Straight drive"
        : hud.angle > 0
          ? hud.angle > 1
            ? "Square cut"
            : "Cover drive"
          : hud.angle < -1
            ? "Pull"
            : "On drive";
  const options = ["Seam", "Outswing", "Inswing"];
  return (
    <main>
      <canvas ref={canvas} />
      <header>
        <b className="brand">
          SPL<span> T20</span>
        </b>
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
        <select
          aria-label="Camera"
          value={hud.cam}
          disabled={stage === "Replay"}
          onChange={(e) => {
            const count = (Number(e.target.value) - hud.cam + 7) % 7;
            for (let i = 0; i < count; i++) command.current("c");
          }}
        >
          {cameras.map((name, i) => (
            <option key={name} value={i}>
              {name} · C
            </option>
          ))}
        </select>
        {press(qualities[hud.q] + " · G", "g")}
        <button onClick={exit}>Exit</button>
      </header>
      {hud.message && (
        <h2>
          {stage === "Replay" ? "▶ REPLAY · " : ""}
          {hud.message}
        </h2>
      )}
      {(ready || live) && (
        <div className="guide">
          <div className="eyebrow">
            {batting
              ? setup.assist
                ? "ASSISTED BATTING"
                : "MANUAL BATTING"
              : "BOWLING"}
          </div>
          {batting ? (
            <>
              <h3>{direction}</h3>
              <div className="wheel">
                <div
                  style={{
                    transform:
                      "rotate(" +
                      (hud.stroke === "l" && setup.assist ? 2.4 : hud.angle) +
                      "rad)",
                  }}
                />
              </div>
              {ready && (
                <div className="row">
                  {press("A  ◀", "a")} Aim {press("▶  D", "d")}
                </div>
              )}
              <div className="row">
                {["Drive", "Loft", "Ramp"].map((name, i) => (
                  <button
                    key={name}
                    disabled={setup.assist ? !ready : !live}
                    className={
                      setup.assist && hud.stroke === "jkl"[i] ? "active" : ""
                    }
                    onClick={() => command.current("jkl"[i])}
                  >
                    {"JKL"[i]} {name}
                  </button>
                ))}
              </div>
              <div className="hint">
                {setup.assist
                  ? ready
                    ? "Aim the arrow and choose a shot. Timing is automatic."
                    : "Watch the ball follow your shot."
                  : "Press J, K or L when the line enters the stripes."}
              </div>
              {!setup.assist && (
                <div className="timing">
                  <i style={{ left: hud.meter * 100 + "%" }} />
                </div>
              )}
            </>
          ) : (
            <>
              <h3>
                {options[hud.variation]} · {Math.round(90 + 0.6 * hud.power)}{" "}
                km/h
              </h3>
              <label>
                Power <b>{hud.power}%</b> · Q / E
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  disabled={!ready}
                  value={hud.power}
                  onChange={(e) => command.current("power:" + e.target.value)}
                />
              </label>
              {ready && (
                <>
                  <div className="row">
                    {options.map((name, i) => (
                      <button
                        key={name}
                        className={hud.variation === i ? "active" : ""}
                        onClick={() => command.current("zxv"[i])}
                      >
                        {"ZXV"[i]} {name}
                      </button>
                    ))}
                  </div>
                  <div className="row">
                    {press("A ◀", "a")}Line{press("D ▶", "d")}
                  </div>
                  <div className="row">
                    {press("S −", "s")}
                    {hud.length > 7.5
                      ? "Yorker"
                      : hud.length > 5
                        ? "Full"
                        : "Good length"}
                    {press("W +", "w")}
                  </div>
                  <div className="hint">
                    Move the yellow target, then set your pace.
                  </div>
                </>
              )}
            </>
          )}
          {ready &&
            press(batting ? "Play ball   ·   Space" : "Bowl   ·   Space", " ")}
        </div>
      )}
      {!ready && !live && (
        <nav>
          {stage === "Full time" ? (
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
      )}
    </main>
  );
}
function App() {
  const [setup, set] = useState(defaults),
    [playing, play] = useState(false);
  const [editing, edit] = useState(false);
  if (playing) return <Game setup={setup} exit={() => play(false)} />;
  function select(
    key: Exclude<keyof Setup, "assist">,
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
  function start(first: string) {
    set({ ...setup, first });
    play(true);
  }
  return (
    <div className="hero">
      {!editing ? (
        <div className="intro">
          <div className="eyebrow">SOLIHULL PREMIER LEAGUE</div>
          <h1>
            SPL <em>T20</em>
            <br />
            CRICKET
          </h1>
          <div className="match">
            {teams[setup.home].code} <span>vs</span> {teams[setup.away].code}
            　·　{setup.overs} overs
          </div>
          <div className="launch">
            <button onClick={() => start("Bat")}>Bat first　↗</button>
            <button onClick={() => start("Bowl")}>Bowl first　↗</button>
          </div>
          <button className="settings" onClick={() => edit(true)}>
            Match settings　›
          </button>
        </div>
      ) : (
        <article>
          <div className="brand">
            SPL<span> T20</span>
          </div>

          <h3>Match settings</h3>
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
            {select("lighting", "Lighting", [
              "Night Floodlights",
              "Afternoon Sun",
            ])}
            <label>
              Match seed
              <input
                type="number"
                value={setup.seed}
                onChange={(e) => set({ ...setup, seed: +e.target.value })}
              />
            </label>
            <label>
              Batting timing
              <select
                value={setup.assist ? "Auto" : "Manual"}
                onChange={(e) =>
                  set({ ...setup, assist: e.target.value === "Auto" })
                }
              >
                <option>Auto</option>
                <option>Manual</option>
              </select>
            </label>
          </aside>
          <button
            disabled={setup.home === setup.away}
            onClick={() => play(true)}
          >
            {setup.home === setup.away
              ? "Choose different teams"
              : "Start match   →"}
          </button>
          <button
            className="settings"
            disabled={setup.home === setup.away}
            onClick={() => edit(false)}
          >
            Back to menu
          </button>
        </article>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

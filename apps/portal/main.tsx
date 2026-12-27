import { Online } from "./Online";
import { tournament } from "./cup";
import { Ceremony, presets } from "./Ceremony";
import { sound, levels } from "./mixer";
import { createRoot } from "react-dom/client";
import { useState, useRef, useEffect } from "react";
import teams from "../../games/spl-t20-cricket/src/teams_spl.json";
import roster from "../../games/spl-t20-cricket/src/players_150.json";
import { cameras, qualities, view } from "../../games/spl-t20-cricket/src/view";
import {
  chaseRequirement,
  speedKmh,
  bounceTime,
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
  mode: "Friendly",
  quality: "Medium",
  fielding: "Auto",
  temperatureC: 20,
  humidityPct: 60,
  dewFactor: 0.7,
  xi: Array.from({ length: 11 }, (_, i) => i),
  bowler: 9,
  preset: presets[0],
};
type Setup = typeof defaults;
function Game({
  setup,
  exit,
  finish,
  round,
}: {
  setup: Setup;
  exit: () => void;
  finish: (won: boolean) => void;
  round: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState({
    score: innings(),
    phase: "WALK_OUT",
    eye: 50,
    pace: 135,
    preset: setup.preset,
    spin: false,
    around: false,
    effort: false,
    foot: 0,
    calls: 0,
    manual: 0,
    locked: false,
    progress: 0,
    limit: setup.overs * 6,
    review: undefined as ReturnType<typeof resolve>["drs"] | undefined,
    frame: null as number | null,
    duration: 0,
    energy: 100,
    bowler: "",
    loft: false,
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
  const records = useRef<Record<string, unknown>[]>([]);
  const active = useRef<Record<string, unknown> | null>(null);
  useEffect(() => {
    const surface = canvas.current!;
    let state = innings(),
      team = setup.first === "Bat" ? setup.home : setup.away,
      target = 0,
      limit = setup.overs * 6;
    const rival = () => (team === setup.home ? setup.away : setup.home);
    const player = (side: number, index: number) =>
      roster[side * 15 + (side === setup.home ? setup.xi[index] : index)];
    const create = () =>
      view(
        surface,
        teams[team].color,
        teams[rival()].color,
        setup.lighting === "Night Floodlights",
      );
    let world = create(),
      cam = team === setup.home ? 0 : 2,
      snapshot = cam,
      q = qualities.indexOf(setup.quality);
    let stage = "Walk",
      phase = "WALK_OUT",
      message = "",
      time = 0,
      start = performance.now(),
      frame = 0,
      last = "",
      step = 0;
    let d: Delivery,
      shot: Shot | null = null,
      event: ReturnType<typeof resolve> | null = null;
    let power = 75,
      angle = 0.54,
      stroke = "j",
      foot = 0,
      preset = setup.preset,
      spin = false,
      around = false,
      effort = false,
      loft = false;
    let calls = 0,
      manual = 0,
      dive = false,
      thrown = false,
      locked = false,
      attempts = 0,
      shine = 1,
      wear = 0;
    const eyes = new Map<string, number>(),
      energy = new Map<string, number>();
    let batter = "",
      bowler = "";
    function reset() {
      const seed = setup.seed + attempts + target * 101;
      const striker = player(team, state.striker),
        opener = team === setup.home ? 9 : setup.xi.indexOf(setup.bowler);
      const pace = player(rival(), (opener + Math.floor(state.balls / 6)) % 11);
      batter = striker.team + striker.number;
      bowler = pace.team + pace.number;
      d = {
        seed,
        pitch: setup.pitch,
        weather: setup.weather,
        line:
          (random(seed) - 0.5) *
          (team === setup.home && state.balls > 0 ? 0.81 : 0.19),
        length: state.balls % 3 === 0 ? 8.05 : 5 + random(seed) * 1.6,
        variation: state.balls % 3,
        effort,
        power: team === setup.home ? undefined : power,
        around,
        spin:
          team === setup.home && state.balls >= 6
            ? Math.floor(state.balls / 6) % 2 === 1
            : spin,
        preset,
        foot,
        bat: striker.ratings,
        bowl: pace.ratings,
        field: player(rival(), (state.balls + 4) % 11).ratings,
        eye: eyes.get(batter) ?? 50,
        fatigue: energy.get(bowler) ?? 0,
        shine,
        scuffAsymmetry: 1 - shine,
        footmarks: wear,
        temperatureC: setup.temperatureC,
        humidityPct: setup.humidityPct,
        dewFactor: setup.dewFactor,
        freeHit: state.freeHit,
      };
      stage = "Ready";
      phase = "PRE_BALL_BOWLER";
      time = 0;
      step = 0;
      event = null;
      shot = null;
      message = "";
      calls = manual = 0;
      dive = thrown = locked = false;
      last = "";
    }
    function walk() {
      reset();
      stage = "Walk";
      phase = "WALK_OUT";
      start = performance.now();
      cam = 3;
    }
    walk();
    function update() {
      active.current = event
        ? {
            team,
            batter,
            bowler,
            ball: state.balls,
            delivery: d,
            shot,
            result: event.result,
            runs: event.runs,
            bailFrame: event.bailFrame,
            drs: event.drs,
            contact: event.contact,
            angle: event.direction,
          }
        : null;
      const complete = event && ["Replay", "Result", "Review"].includes(stage);
      setHud({
        score: complete ? score(state, event!) : state,
        bat: team === setup.home,
        stage,
        phase,
        cam,
        q,
        message,
        team,
        target,
        angle,
        power,
        stroke,
        variation: d.variation,
        line: d.line,
        length: d.length,
        meter: Math.min(
          1,
          Math.max(0, (time - release + 0.15) / (arrival(d) - release + 0.15)),
        ),
        eye: d.eye ?? 50,
        pace: Math.round(speedKmh(d)),
        preset,
        spin,
        around,
        effort,
        foot,
        calls,
        manual,
        locked,
        progress: time,
        limit,
        review: event?.drs,
        frame: event?.bailFrame ?? null,
        duration: event ? event.at + event.end : 0,
        energy: Math.round(100 - (d.fatigue ?? 0)),
        bowler,
        loft,
      });
    }
    function advance() {
      if (!event) return;
      records.current.push({
        team,
        batter,
        bowler,
        ball: state.balls,
        delivery: d,
        shot,
        result: event.result,
        runs: event.runs,
        bailFrame: event.bailFrame,
        drs: event.drs,
        contact: event.contact,
        angle: event.direction,
      });
      attempts++;
      eyes.set(
        batter,
        Math.min(
          100,
          Math.max(
            0,
            (d.eye ?? 50) +
              (event.edge
                ? -7
                : event.missed
                  ? shot
                    ? -12
                    : 2
                  : event.runs >= 4
                    ? 8
                    : 4),
          ),
        ),
      );
      energy.set(
        bowler,
        Math.min(
          85,
          (d.fatigue ?? 0) +
            ((d.effort ? 7 : 3) * 100) / (d.bowl?.stamina ?? 75),
        ),
      );
      shine = Math.max(
        0,
        shine - 0.007 - (event.runs >= 4 ? 0.012 : 0) - (d.effort ? 0.005 : 0),
      );
      wear = Math.min(1, wear + 0.009);
      state = score(state, event);
      cam = snapshot;
      time = 0;
      event = null;
      message = "";
      if (
        state.balls >= limit ||
        state.wickets >= (limit === 6 ? 2 : 10) ||
        (target && state.runs >= target)
      ) {
        if (target) {
          if (state.runs === target - 1 && setup.mode !== "Friendly") {
            limit = 6;
            target = 0;
            state = innings();
            stage = "Break";
            phase = "INNINGS_BREAK";
            message = "Super Over";
            return;
          }
          stage = "Full time";
          phase = "MATCH_END";
          message =
            state.runs === target - 1
              ? "Match tied"
              : teams[state.runs >= target ? team : rival()].name + " win";
          cam = 3;
          sound(message);
          return;
        }
        target = state.runs + 1;
        stage = "Break";
        phase = "INNINGS_BREAK";
        message =
          "Target " +
          target +
          " · Required " +
          ((target * 6) / limit).toFixed(2) +
          " per over";
        return;
      }
      if (
        state.balls &&
        state.balls % 6 === 0 &&
        !state.freeHit &&
        records.current.at(-1)?.result !== "Wide"
      ) {
        stage = "Over";
        phase = "OVER_END";
        message = "Over complete";
        return;
      }
      reset();
    }
    function replay() {
      stage = "Replay";
      phase = "REPLAY_AND_TELEMETRY";
      start = performance.now();
      time = 0;
      message = event!.result;
      cam = snapshot;
    }
    function begin() {
      snapshot = cam;
      stage = "Live";
      phase = "RUN_UP_AND_RELEASE";
      start = performance.now();
      step = 0;
      if (team === setup.home && setup.assist)
        shot = {
          kind: stroke.toUpperCase(),
          angle: stroke === "l" ? 2.4 : angle,
          timing:
            state.balls === 0
              ? 0
              : (random(d.seed + 81) - 0.5) *
                (0.145 +
                  (d.bowl?.deception ?? 75) * 0.0006 -
                  (d.eye ?? 50) * 0.00055),
          loft,
        };
      if (team !== setup.home)
        shot = {
          kind: random(d.seed + 13) > 0.76 ? "K" : "J",
          angle: (random(d.seed + 29) - 0.5) * 3,
          timing: (random(d.seed + 5) - 0.5) * 0.25 + (power - 50) * 0.00065,
        };
    }
    function action(key: string) {
      if (key.startsWith("camera:")) {
        cam = Number(key.slice(7));
        if (stage === "Ready") snapshot = cam;
        return;
      }
      if (key === "g") {
        q = (q + 1) % 3;
        return;
      }
      if (key === "c" && (stage !== "Ready" || team === setup.home)) {
        cam = (cam + 1) % cameras.length;
        return;
      }
      if (stage === "Walk" && key === " ") {
        cam = team === setup.home ? 0 : 2;
        reset();
        return;
      }
      if (stage === "Break" && key === " ") {
        team = rival();
        state = innings();
        world.dispose();
        world = create();
        shine = 1;
        energy.clear();
        walk();
        return;
      }
      if (stage === "Over" && key === " ") {
        reset();
        return;
      }
      if (stage === "Ready") {
        const batting = team === setup.home;
        if (key === "a" || key === "d") {
          const sign = key === "a" ? -1 : 1;
          if (batting) {
            angle += sign * 0.135;
            d.foot = foot = Math.sin(angle) * 0.12;
            if (stroke === "l") stroke = "j";
          } else
            d.line = Math.max(
              -0.75,
              Math.min(0.75, d.line + (cam === 2 ? -sign : sign) * 0.08),
            );
        }
        if (key === "w" || key === "s") {
          if (batting) d.foot = foot = key === "w" ? 0.1 : -0.1;
          else
            d.length = Math.max(
              1,
              Math.min(8.3, d.length + (key === "w" ? 0.5 : -0.5)),
            );
        }
        if (key === "p")
          d.preset = preset = presets[(presets.indexOf(preset) + 1) % 4];
        if (!batting) {
          if ("zxc".includes(key)) d.variation = "zxc".indexOf(key);
          if (key === "o") d.around = around = !around;
          if (key === "t") d.spin = spin = !spin;
          if (key === "shift") d.effort = effort = !effort;
          if (key === "q" || key === "e")
            power = Math.min(100, Math.max(0, power + (key === "q" ? -5 : 5)));
          if (key.startsWith("power:")) power = Number(key.slice(6));
          d.power = power;
        } else if (["j", "k", "l"].includes(key)) stroke = key;
        if (key === " ") begin();
        return;
      }
      if (stage === "Live") {
        if (
          !event &&
          team !== setup.home &&
          key === " " &&
          !locked &&
          performance.now() - start < release * 1000
        ) {
          d.error = (performance.now() - start) / 1000 - 1.42;
          locked = true;
          return;
        }
        if (
          !event &&
          team === setup.home &&
          ["j", "k", "l"].includes(key) &&
          performance.now() - start < arrival(d) * 1000
        ) {
          shot = {
            kind: key.toUpperCase(),
            angle: key === "l" ? 2.4 : angle,
            timing:
              Math.round((performance.now() - start) * 0.24) / 240 - arrival(d),
            loft,
          };
          return;
        }
        if (event && !event.missed) {
          if (team === setup.home) {
            if ([" ", "enter"].includes(key)) {
              calls = Math.min(3, calls + 1);
              d.runsCalled = calls;
            }
            if (
              ["b", "backspace"].includes(key) &&
              time - event.at < (calls - 0.5) * 2.5
            ) {
              calls--;
              d.runsCalled = calls;
            }
          } else if (setup.fielding === "Manual") {
            if (["w", "a", "s", "d"].includes(key)) {
              manual++;
              d.moves ??= [];
              d.moves.push({
                time,
                x: key === "a" ? 1 : key === "d" ? -1 : 0,
                z: key === "w" ? 1 : key === "s" ? -1 : 0,
              });
            }
            if (key === "f") {
              dive = true;
              d.diveAt = time;
              sound("Dive");
            }
            if (key === "q" || key === "e") {
              thrown = true;
              d.throwEnd = key === "q" ? -10.06 : 10.06;
            }
          }
        }
        return;
      }
      if ((stage === "Replay" || stage === "Result") && key === "v") {
        if (
          event?.missed &&
          !d.freeHit &&
          !event.wide &&
          !event.noBall &&
          event.drs.pitching &&
          event.drs.impact &&
          event.drs.wickets &&
          event.contact.y > 0.24
        )
          event.result = "LBW";
        message = "Appeal · " + event!.result;
        sound("Review");
        return;
      }
      if ((stage === "Result" || stage === "Replay") && key === "r") {
        stage = "Review";
        phase = "APPEAL_AND_DRS";
        cam = 6;
        time = event!.at;
        message =
          "Third umpire · " +
          (event!.result === "Four" || event!.result === "Six"
            ? "Bat first · " + event!.result
            : event!.result);
        sound("Review");
        return;
      }
      if (stage === "Review" && key.startsWith("seek:"))
        time = Number(key.slice(5));
      if (stage === "Result" && key === "play") replay();
      if (["Result", "Review", "Replay"].includes(stage) && key === " ")
        advance();
    }
    command.current = (key) => {
      action(key);
      update();
    };
    function keyboard(e: KeyboardEvent) {
      const key = e.key.toLowerCase();
      if (key === "shift" && team === setup.home) {
        loft = e.type === "keydown";
        if (shot && !event && stage === "Live") shot.loft = loft;
        update();
        return;
      }
      if (
        e.type === "keyup" ||
        (e.repeat && !["a", "d", "w", "s", "q", "e"].includes(key))
      )
        return;
      if ([" ", "backspace", "enter"].includes(key)) e.preventDefault();
      command.current(key);
    }
    window.addEventListener("keydown", keyboard);
    window.addEventListener("keyup", keyboard);
    function simulate() {
      time = ++step / 240;
      if (step === 384) {
        const error = d.error ?? 0;
        d.line +=
          error * (1.9 - (d.bowl?.controlRating ?? 75) / 100) +
          (random(d.seed + 41) - 0.5) * ((d.fatigue ?? 0) / 130 + 0.03);
        d.length = Math.min(8.55, Math.max(1, d.length + error * 3));
        phase = "DELIVERY_FLIGHT";
        sound("Release");
      }
      if (step === Math.ceil(bounceTime(d) * 240)) {
        phase = "PITCH_BOUNCE";
        sound("Bounce");
      }
      if (!event && step >= Math.round(arrival(d) * 240)) {
        phase = "BAT_CONTACT_OR_MISS";
        event = resolve(d, shot ?? { kind: "J", angle, timing: 1 });
        if (
          event.missed &&
          event.result === "Bowled" &&
          event.contact.y > 0.24 &&
          event.contact.x < -0.045
        ) {
          event.result = "Dot";
          event.bailFrame = null;
        }
        if (!event.missed) sound(event.edge ? "Edge" : "Bat");
        if (!event.missed && event.runs < 4 && event.result !== "Caught") {
          d.pickup = event.end;
          d.throwEnd = 10.06;
          if (team !== setup.home) d.runsCalled = event.runs;
        }
      } else if (event) {
        phase = "FIELDING_AND_RUNNING";
        const fielded =
          !event.missed && event.runs < 4 && event.result !== "Caught";
        const stop = event.path(event.end);
        const returnTime = fielded
          ? 0.38 +
            Math.hypot(stop.x, stop.z - (d.throwEnd ?? 10.06)) /
              (18 + (d.field?.armStrength ?? 75) * 0.18)
          : 0.35;
        if (time >= event.at + event.end + returnTime) {
          if (!event.missed && event.runs < 4 && !event.noBall) {
            if (
              team === setup.home &&
              d.runsCalled !== undefined &&
              event.result !== "Caught"
            ) {
              const safe = Math.floor(
                (time - event.at) / (3.2 - (d.bat?.runningSpeed ?? 75) * 0.012),
              );
              event.runs = Math.min(calls, safe);
              event.result = calls > safe ? "Run out" : event.runs + " runs";
              if (calls > safe) {
                event.bailFrame = step;
                event.end = time - event.at;
              }
            }
            if (team !== setup.home && setup.fielding === "Manual") {
              const deviation = (d.moves ?? []).reduce(
                (point, move) => ({
                  x: point.x + move.x * 0.3,
                  z: point.z + move.z * 0.3,
                }),
                { x: 0, z: 0 },
              );
              const close =
                Math.hypot(deviation.x, deviation.z) < (dive ? 2.3 : 1.2);
              if (event.result === "Caught" && (!dive || !close)) {
                event.result = "Dropped";
                event.runs = 1;
              } else if (event.result !== "Caught") {
                event.runs = Math.max(
                  0,
                  Math.min(
                    3,
                    event.runs + (thrown && manual && close ? -1 : 1),
                  ),
                );
                event.result = event.runs + " runs";
              }
            }
          }
          if (fielded && event.result !== "Run out")
            event.end = time - event.at;
          sound(event.result);
          message = event.result;
          if (
            event.runs >= 4 ||
            event.bailFrame !== null ||
            event.result === "Caught"
          )
            replay();
          else {
            stage = "Result";
            phase = "APPEAL_AND_DRS";
            time = event.at + event.end;
          }
        }
      }
    }
    let buttons = "";
    function tick(now: number) {
      const pad = navigator.getGamepads?.()[0];
      if (pad) {
        const key = pad.buttons[7]?.pressed
          ? " "
          : pad.buttons[0]?.pressed
            ? "j"
            : pad.buttons[3]?.pressed
              ? "k"
              : pad.buttons[1]?.pressed
                ? "l"
                : Math.abs(pad.axes[0]) > 0.55
                  ? pad.axes[0] < 0
                    ? "a"
                    : "d"
                  : Math.abs(pad.axes[1]) > 0.55
                    ? pad.axes[1] < 0
                      ? "w"
                      : "s"
                    : "";
        if (key && buttons !== key) command.current(key);
        buttons = key;
      }
      if (stage === "Live") {
        const goal = Math.floor((now - start) * 0.24);
        while (stage === "Live" && step < goal) simulate();
        update();
      } else if (stage === "Walk") {
        time = Math.max(0, (now - start) / 1000);
        if (time >= 7) command.current(" ");
      } else if (stage === "Replay" && event) {
        time = Math.floor((now - start) * 0.084) / 240;
        cam = time < release ? 2 : time < event.at + 0.16 ? 5 : 8;
        if (time >= event.at + event.end + 0.35) {
          time = event.at + event.end;
          stage = "Result";
          phase = "APPEAL_AND_DRS";
          cam = snapshot;
        }
        update();
      }
      const signature = [
        cam,
        q,
        time,
        d.line,
        d.length,
        d.variation,
        angle,
        stroke,
        preset,
        stage,
        team,
        around,
        foot,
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
          phase,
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
      window.removeEventListener("keyup", keyboard);
      world.dispose();
      sound("Exit");
    };
  }, [setup]);
  const press = (label: string, key: string) => (
    <button onClick={() => command.current(key)}>{label}</button>
  );
  const { score: s, stage, team } = hud;
  const log = active.current
    ? [...records.current, active.current]
    : records.current;
  const ready = stage === "Ready",
    live = stage === "Live",
    batting = hud.bat;
  const direction =
    hud.stroke === "l" && setup.assist
      ? "Ramp"
      : Math.abs(Math.sin(hud.angle)) < 0.14 && Math.cos(hud.angle) > 0
        ? "Straight drive"
        : hud.angle > 0
          ? hud.angle > 1
            ? "Square cut"
            : "Cover drive"
          : hud.angle < -1
            ? "Pull"
            : "On drive";
  const options = hud.spin
    ? ["Leg break", "Googly", "Flipper"]
    : ["Seam", "Outswing", "Inswing"];
  function awards() {
    const stats = new Map<string, { runs: number; wickets: number }>();
    for (const entry of records.current) {
      const bat = String(entry.batter),
        bowl = String(entry.bowler);
      for (const code of [bat, bowl])
        if (!stats.has(code)) stats.set(code, { runs: 0, wickets: 0 });
      if (entry.result !== "Wide")
        stats.get(bat)!.runs +=
          Number(entry.runs) - Number(entry.result === "No ball");
      if (["Bowled", "Caught", "LBW"].includes(String(entry.result)))
        stats.get(bowl)!.wickets++;
    }
    function leader(weight: number, bat: number) {
      const sorted = [...stats]
        .map(([key, value]) => ({
          key,
          total: value.runs * bat + value.wickets * weight,
        }))
        .sort((a, b) => b.total - a.total);
      const first = sorted[0];
      if (!first?.total) return "—";
      return (
        roster.find((p) => p.team + p.number === first.key)?.name +
        " · " +
        first.total
      );
    }
    return (
      <div className="review">
        Orange Cap · {leader(0, 1)}
        <br />
        Purple Cap · {leader(1, 0)}
        <br />
        MVP · {leader(25, 1)}
      </div>
    );
  }
  return (
    <main>
      {stage === "Full time" && awards()}
      <canvas ref={canvas} />
      {hud.cam === 1 && <div className="visor" />}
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
            {Math.floor(s.balls / 6)}.{s.balls % 6} / {hud.limit / 6} OV
          </span>
          <span>
            {
              roster[
                team * 15 +
                  (team === setup.home
                    ? setup.xi[Math.min(10, s.striker)]
                    : Math.min(10, s.striker))
              ].name
            }{" "}
            *
          </span>
          {hud.target > 0 && stage !== "Break" && stage !== "Full time" && (
            <span>
              Need {Math.max(0, hud.target - s.runs)} off {hud.limit - s.balls}{" "}
              · RRR{" "}
              {chaseRequirement(
                hud.target,
                s.runs,
                hud.limit - s.balls,
              ).requiredRate?.toFixed(1) ?? "—"}
            </span>
          )}
        </section>
        <select
          aria-label="Camera"
          value={hud.cam}
          disabled={stage === "Replay"}
          onChange={(e) => {
            command.current("camera:" + e.target.value);
          }}
        >
          {cameras.map((name, i) => (
            <option key={name} value={i}>
              {name} · C
            </option>
          ))}
        </select>
        {press(qualities[hud.q] + " · G", "g")}
        <button
          onClick={() => {
            const link = document.createElement("a");
            link.href = URL.createObjectURL(
              new Blob([JSON.stringify(log, null, 2)], {
                type: "application/json",
              }),
            );
            link.download = "spl-deliveries.json";
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
          }}
        >
          Log ↓
        </button>
        <button onClick={exit}>Exit</button>
      </header>
      <div className="phase">
        {round}　
        {hud.phase === "PRE_BALL_BOWLER" && batting
          ? "SET YOUR SHOT"
          : hud.phase.replaceAll("_", " ")}{" "}
        {s.freeHit ? " · FREE HIT" : ""}
      </div>
      {stage === "Review" && hud.review && (
        <div className="review">
          <h3>Third umpire</h3>
          Pitching · {hud.review.pitching ? "In line" : "Outside"}
          <br />
          Impact · {hud.review.impact ? "In line" : "Outside"}
          <br />
          Wickets · {hud.review.wickets ? "Hitting" : "Missing"}
          <p>UltraEdge · {hud.review.edge ? "Edge" : "No edge"}</p>
          <div className="wave">
            {Array.from({ length: 70 }, (_, i) => (
              <span
                key={i}
                style={{
                  height:
                    (hud.review?.edge
                      ? 40 * Math.exp(-Math.abs(i - 35) * 0.3)
                      : 0) +
                    2 +
                    (i % 5),
                }}
              />
            ))}
          </div>
          <label>
            Frame {Math.round(hud.progress * 240)} · Bails{" "}
            {hud.frame ?? "intact"}
            <input
              type="range"
              min="0"
              max={hud.duration}
              step={1 / 240}
              value={hud.progress}
              onChange={(e) => command.current("seek:" + e.target.value)}
            />
          </label>
        </div>
      )}
      {stage === "Replay" && (
        <div className="review">
          Wagon wheel · Pitch map
          <div className="plots">
            <div>
              {log.map((v, i) => (
                <i
                  key={i}
                  style={{
                    transform: "rotate(" + v.angle + "rad)",
                    height: Number(v.runs) * 6 + 5,
                  }}
                />
              ))}
            </div>
            <div>
              {log.map((v, i) => {
                const d = v.delivery as Delivery;
                return (
                  <b
                    key={i}
                    style={{
                      left: 50 + d.line * 25 + "%",
                      top: d.length * 10 + "%",
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}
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
            <div className="status">
              Eye {hud.eye} ·{" "}
              {hud.eye < 40
                ? "Shaken"
                : hud.eye >= 70
                  ? "Locked In"
                  : "Settling In"}{" "}
              {hud.loft ? " · Loft" : ""}
              <meter min="0" max="100" value={hud.eye} />
            </div>
          ) : (
            <div className="status">
              Stamina {hud.energy}% · {hud.bowler}{" "}
              {hud.effort ? " · Effort" : ""}
            </div>
          )}
          {live &&
            hud.phase === "FIELDING_AND_RUNNING" &&
            (batting ? (
              <div className="row">
                {press("Run " + hud.calls, "enter")}
                {press("Cancel", "b")}
              </div>
            ) : setup.fielding === "Manual" ? (
              <div>WASD chase · F dive · Q / E throw · {hud.manual} steps</div>
            ) : null)}
          {live && !batting && hud.phase === "RUN_UP_AND_RELEASE" && (
            <div>
              {hud.locked ? "Locked" : "Space at 89% · release"}
              <meter min="0" max="1.6" value={hud.progress} />
            </div>
          )}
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
                    ? "A/D aim · W/S footwork · Hold Shift to loft. Timing is automatic."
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
                {options[hud.variation]} · {hud.pace} km/h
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
                        onClick={() => command.current("zxc"[i])}
                      >
                        {"ZXC"[i]} {name}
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
                    <div className="row">
                      {press(hud.around ? "Around" : "Over", "o")}
                      {press(hud.spin ? "Spin" : "Pace", "t")}
                      {press("Shift +", "shift")}
                    </div>
                    {press("Field · " + hud.preset, "p")}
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
            <button
              onClick={() =>
                finish(hud.message === teams[setup.home].name + " win")
              }
            >
              {round ? "Competition" : "New match"}
            </button>
          ) : (
            <>
              {stage === "Result" && (
                <>
                  {press("V Appeal", "v")}
                  {press("Replay", "play")}
                </>
              )}
              {["Result", "Replay"].includes(stage) && press("R Review", "r")}
              {press(
                stage === "Replay" || stage === "Walk"
                  ? "Skip  ·  Space"
                  : "Continue  ·  Space",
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
  const [ceremony, show] = useState(false),
    [online, connect] = useState(false),
    [outcomes, save] = useState<boolean[]>([]),
    [standings, table] = useState(false);
  const league = setup.mode.startsWith("5") || setup.mode.startsWith("10");
  const cup = league
    ? tournament(setup.home, setup.away, setup.mode, setup.seed, outcomes)
    : null;
  const config = cup?.next ? { ...setup, away: cup.next.opponent } : setup;
  function leave() {
    play(false);
    connect(false);
    show(false);
    edit(false);
    table(false);
    save([]);
    sound("Exit");
  }
  if (online)
    return (
      <Online
        overs={setup.overs}
        exit={leave}
        bot={() => {
          connect(false);
          show(true);
        }}
      />
    );
  if (standings && cup)
    return (
      <div className="hero">
        <article>
          <h3>{setup.mode}</h3>
          {cup.next ? (
            <button
              onClick={() => {
                table(false);
                show(true);
              }}
            >
              {cup.next.round} · vs {teams[cup.next.opponent].name}
            </button>
          ) : (
            <>
              <h3>🏆 {teams[cup.winner].name}</h3>
              {setup.mode.startsWith("10") &&
                teams.map((t, i) => (
                  <div key={i}>
                    {t.name} · {cup.points[i]} pts
                  </div>
                ))}
            </>
          )}
          <button onClick={leave}>Exit</button>
        </article>
      </div>
    );
  if (ceremony)
    return (
      <Ceremony
        config={config}
        back={leave}
        lock={(first, xi, bowler, preset) => {
          set({ ...setup, first, xi, bowler, preset });
          show(false);
          play(true);
        }}
      />
    );
  if (playing)
    return (
      <Game
        setup={config}
        round={cup?.next?.round ?? ""}
        exit={leave}
        finish={(won) => {
          if (!league) return leave();
          save([...outcomes, won]);
          play(false);
          table(true);
        }}
      />
    );
  function select(
    key: Exclude<keyof Setup, "assist" | "xi">,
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
    sound("Start");
    set({ ...setup, first, mode: "Friendly" });
    play(true);
  }
  return (
    <div className="hero" data-phase="PRE_MATCH_LOBBY">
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
            Full match & settings　›
          </button>
        </div>
      ) : (
        <article>
          <div className="brand">
            SPL<span> T20</span>
          </div>

          <h3>Match settings</h3>
          <aside>
            {select("mode", "Competition", [
              "Friendly",
              "5-Team Knockout",
              "10-Team PSL Playoffs",
              "Random Online + Bot Fallback",
            ])}
            {select("quality", "Graphics", qualities)}
            {select("fielding", "Fielding", ["Auto", "Manual"])}
            {select(
              "temperatureC",
              "Temperature °C",
              [10, 15, 20, 25, 30, 35, 40],
            )}
            {select("humidityPct", "Humidity %", [20, 40, 60, 80, 100])}
            {select("dewFactor", "Dew factor", [0, 0.3, 0.7, 1])}
            {(Object.keys(levels) as (keyof typeof levels)[]).map((ch) => (
              <label key={ch}>
                {ch} · slide left to mute
                <input
                  type="range"
                  defaultValue={levels[ch]}
                  onChange={(e) => (levels[ch] = +e.target.value)}
                />
              </label>
            ))}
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
            onClick={() => {
              sound("Start");
              if (setup.mode.startsWith("Random")) connect(true);
              else if (league) table(true);
              else show(true);
            }}
          >
            {setup.home === setup.away
              ? "Choose different teams"
              : setup.mode.startsWith("Random")
                ? "Find opponent"
                : league
                  ? "Competition"
                  : "Go to toss   →"}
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

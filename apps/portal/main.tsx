import {ShotClock,Compass} from "./ShotGuide"
import { bestXI, choices } from "../../games/spl-t20-cricket/src/selection";
import {
  swingOffset,steer,
  sectors,
  releaseGauge,
  runCall,
  runPosition,
} from "../../games/spl-t20-cricket/src/controls";
import { Online } from "./Online";
import { ScoreBar, Banner, Intro, Loading, Menu } from "./Broadcast";
import { loadAssets, type Assets } from "../../games/spl-t20-cricket/src/assets";
import { tournament } from "./cup";
import { Ceremony, presets } from "./Ceremony";
import { sound, levels } from "./mixer";
import { createRoot } from "react-dom/client";
import { useState, useRef, useEffect } from "react";
import teams from "../../games/spl-t20-cricket/src/teams_spl.json";
import stored from "../../games/spl-t20-cricket/src/players_150.json";
import { prepareSquads } from "../../games/spl-t20-cricket/src/attributes";
import { confidenceBook } from "../../games/spl-t20-cricket/src/confidence";
import { planDelivery, planField, chooseShot, zoneOf, type Seen } from "../../games/spl-t20-cricket/src/tactics";
import { tuning, difficulties, confidenceState, type Difficulty } from "../../games/spl-t20-cricket/src/tuning";
import { BallMeter, BallPaths, Feedback, type BallPath, type BallRead, type Report } from "./Readouts";
import { cameras, qualities, view, distance } from "../../games/spl-t20-cricket/src/view";
import {
  predict,
  flight,
  measure,
  expectedTurn,
  spinTurn,
  strokeFor,
  autoTiming,
  lineHint,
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

/** Stored players with every rating completed and the league levelled. */
const roster = prepareSquads(stored);
/** Ball still in play after contact: runs can be taken and fielders can throw. */
const inPlay = (e: ReturnType<typeof resolve>) => !e.missed && e.runs - Number(e.noBall) < 4 && e.result !== "Caught" && e.result !== "Bowled";

const accents = ["#ff8a3c", "#ffd34d", "#1d2f6f", "#ffc845", "#ffffff", "#ffd9e4", "#2f6b3a", "#5a2a8a", "#ffffff", "#ff6a3c"];
const defaults = {
  home: 0,
  away: 1,
  pitch: "Hard",
  weather: "Dew",
  lighting: "Night Floodlights",
  overs: 3,
  first: "Bat",
  seed: Math.floor(Math.random() * 1000000),
  assist: true,
  mode: "Friendly",
  quality: "Medium",
  fielding: "Auto",
  difficulty: "Professional" as Difficulty,
  temperatureC: 20,
  humidityPct: 60,
  dewFactor: 0.7,
  xi: bestXI(roster.slice(0, 15)),
  bowler: 9,
  preset: presets[0],
};
type Setup = typeof defaults;
/** Keyboard to stroke. W blocks, X leaves the ball. */
const strokeKeys: Record<string, string> = { a: "A", s: "S", d: "D", w: "B", x: "X" };
function lockedNotice(locked: boolean, n: number) {
  return locked ? (
    <strong>
      {Math.abs(n - 0.5) > 0.4
        ? "NO BALL"
        : Math.abs(n - 0.5) <= 0.08
          ? "Perfect release"
          : "Off centre"}
    </strong>
  ) : null;
}
function Game({
  setup,
  exit,
  finish,
  round,
  assets,
}: {
  assets: Assets;
  setup: Setup;
  exit: () => void;
  finish: (won: boolean) => void;
  round: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState({
    score: innings(),
    phase: "WALK_OUT",
    shotName: "",
    hint: "",
    eye: 40,
    otherEye: 40,
    ball: null as BallRead | null,
    report: null as Report | null,
    paths: [] as BallPath[],
    preview: false,
    aimed: "",
    pace: 135,
    preset: setup.preset,
    spin: false,
    around: false,
    effort: false,
    foot: 0,
    calls: 0,
    manual: 0,
    canRun: false,
    locked: false,
    needle: 0.5,
    runLabel: "",
    progress: 0,
    limit: setup.overs * 6,
    review: undefined as ReturnType<typeof resolve>["drs"] | undefined,
    frame: null as number | null,
    duration: 0,
    energy: 100,
    bowler: "",
    pool: [] as ReturnType<typeof choices>,
    style: "",
    preferred: -1,
    intro: ["", "", ""],
    countdown: 0,
    loft: false,
    bat: true,
    stage: "Ready",
    cam: 0,
    q: 1,
    message: "",
    offset:null as number|null,feedback:"",
    party: "",
    carry: 0,
    shotFielder: "b ",
    target: 0,
    variation: 0,
    angle: 0,
    power: 75,
    stroke: "a",
    length: 8.05,
    line: 0,
    team: setup.home,
  });
  const [menu, openMenu] = useState(false);
  const [detail, setDetail] = useState("Full");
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
    const awayXI = bestXI(roster.slice(setup.away * 15, setup.away * 15 + 15));
    const player = (side: number, index: number) =>
      roster[
        side * 15 + (side === setup.home ? setup.xi[index] : awayXI[index])
      ];
    const create = () =>
      view(surface, assets, {
        home: teams[team].color,
        away: teams[rival()].color,
        homeSecond: accents[team],
        awaySecond: accents[rival()],
        pitch: setup.pitch,
        night: setup.lighting === "Night Floodlights",
      });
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
      step = 0;
    let lateAttempt:number|null=null;
    let d: Delivery,
      shot: Shot | null = null,
      event: ReturnType<typeof resolve> | null = null;
    let power = 75,
      angle = 0,
      stroke = "a",
      foot = 0,
      preset = setup.preset,
      spin = false,
      around = false,
      effort = false,
      loft = false;
    const arrows = new Set<string>();
    let needle = 0.5,
      runLabel = "";
    function clearKeys() {
      arrows.clear();

      loft = false;
    }
    let hurry = false,
      announced = false,
      played = 0,
      previous = 0;
    let calls = 0,
      manual = 0,
      dive = false,
      thrown = false,
      locked = false,
      attempts = 0,
      shine = 1,
      wear = 0;
    let book = confidenceBook(setup.overs),
      seen: Seen[] = [],
      settled = false,
      report: Report | null = null,
      speeds: Pick<BallRead, "release" | "pitch" | "turned"> = { release: null, pitch: null, turned: null };
    const energy = new Map<string, number>();
    let other = "",
      batter = "",
      bowler = "";
    let deadline = 0,
      nextTurn = 0,
      intro = ["", "", ""];
    let history: number[] = [],
      selected = 8,
      styleName = "";
    const pool = () =>
      choices(
        Array.from({ length: 11 }, (_, i) => player(rival(), i)),
        history,
        limit / 6,
      );
    /** The computer's bowler for this over, or your nominated opener. */
    function plan() {
      if (team === setup.home) {
        const options = pool().filter((p) => !p.reason);
        options.sort(
          (a, b) =>
            b.rating -
            a.rating +
            (state.balls >= 6 && state.balls < limit * 0.8 ? 35 : 0) *
              (Number(b.role.includes("spin")) -
                Number(a.role.includes("spin"))),
        );
        return options[0].i;
      }
      const opener = setup.xi.indexOf(setup.bowler);
      return opener < 0 ? 8 : opener;
    }
    function chooseOver() {
      if (team === setup.home) {
        selected = plan();
        history.push(selected);
        reset();
      } else {
        stage = "Choose";
        phase = "SELECT_BOWLER";
        message = "";
        time = 0;
        cam = 2;
        event = null;
      }
    }
    function reset() {
      const seed = setup.seed + attempts + target * 101;
      const striker = player(team, state.striker),
        pace = player(rival(), selected);
      styleName = pace.role;
      batter = striker.team + striker.number;
      bowler = pace.team + pace.number;
      const partner = player(team, state.partner);
      const hand = (p: typeof striker) =>
        p.role.includes("Left") ||
        (!p.role.includes("spin") && p.number % 4 === 2)
          ? "Left"
          : "Right";
      spin = pace.role.includes("spin");
      const style = spin
        ? pace.role
        : pace.role.includes("Fast")
          ? pace.role
          : "Medium";
      intro = [
        striker.name + " · " + hand(striker) + "-hand bat",
        partner.name + " · " + hand(partner) + "-hand bat",
        pace.name +
          " · " +
          hand(pace) +
          "-arm " +
          style.toLowerCase().replace("left ", ""),
      ];
      deadline = performance.now() + 6000;
      other = partner.team + partner.number;
      const mind = book.of(batter, striker);
      book.of(other, partner);
      const situation = {
        seed,
        balls: state.balls,
        limit,
        left: hand(striker) === "Left",
        spin,
        swing: pace.ratings.swingRating,
        need: target ? (target - state.runs) / Math.max(1, limit - state.balls) : 0,
        confidence: mind.value,
        faced: mind.faced,
        tail: /Fast|spin/.test(striker.role),
        history: seen.filter((b) => b.batter === batter),
      };
      settled = false;
      report = null;
      speeds = { release: null, pitch: null, turned: null };
      d = {
        keeper: Array.from({ length: 11 }, (_, i) => player(rival(), i)).find(
          (p) => p.role === "Keeper",
        )?.ratings,
        style: pace.role,
        left: hand(striker) === "Left",
        leftArm: hand(pace) === "Left",
        partnerName: partner.name,
        partnerNumber: partner.number,
        bowlerName: pace.name,
        bowlerNumber: pace.number,
        seed,
        pitch: setup.pitch,
        weather: setup.weather,
        ...planDelivery(situation),
        effort,
        power:
          team === setup.home
            ? spin
              ? 65
              : 65 + random(seed + 748) * 32
            : power,
        around,
        spin,
        preset: team === setup.home ? planField(situation, setup.preset) : preset,
        foot,
        name: striker.name,
        number: striker.number,
        bat: striker.ratings,
        bowl: pace.ratings,
        field: player(rival(), (state.balls + 4) % 11).ratings,
        eye: mind.value,
        fatigue: energy.get(bowler) ?? 0,
        shine,
        scuffAsymmetry: 1 - shine,
        footmarks: wear,
        temperatureC: setup.temperatureC,
        humidityPct: setup.humidityPct,
        dewFactor: setup.dewFactor,
        freeHit: state.freeHit,
      };
      if (team !== setup.home) {
        d.line = 0;
        d.length = 5;
        d.variation = 0;
        d.plan = "Manual";
      }
      // The computer commits here, before any aim or stroke is chosen for this ball.
      else d.mark = predict(d);
      stage = "Ready";
      phase = "PRE_BALL_BOWLER";
      time = 0;
      step = 0;
      event = null;
      shot = null;lateAttempt=null;
      hurry = announced = false;
      message = "";
      calls = manual = 0;

      needle = 0.5;
      runLabel = "";
      arrows.clear();
      dive = thrown = locked = false;
    }
    function walk() {
      selected = plan();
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
            stroke: event.stroke,
            quality: event.quality,
            seed: d.seed,
            plan: d.plan,
            line: d.line,
            length: d.length,
            angle: event.direction,
          }
        : null;
      const complete = event && ["Replay", "Result", "Review"].includes(stage);
      setHud({
        pool: stage === "Choose" ? pool() : [],
        preferred: setup.xi.indexOf(setup.bowler),
        style: styleName,
        intro,
        countdown: Math.max(
          0,
          Math.ceil((deadline - performance.now()) / 1000),
        ),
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
        offset:event?shot?.timing??lateAttempt:(!setup.assist&&shot?shot.timing:swingOffset(time,arrival(d))),
        party: event && (announced || stage === "Replay") && big(event) ? event.result : "",
        shotFielder: event?.result === "Caught" ? "caught, b " : event?.result === "LBW" ? "lbw b " : "b ",
        carry: event?.result === "Six" ? Math.round(distance(event)) : 0,
        feedback:event?(event.left&&event.missed&&event.result==="Dot"?"Left alone":event.missed?(event.wide?"Wide":event.result==="LBW"?"LBW":event.result==="Bowled"?"Bowled":"Miss"):event.contactType):"",
        shotName: event?.stroke ?? "",
        hint: d.revealed && !event ? lineHint({ ...d, line: planned.line, length: planned.length }) : "",
        eye: book.of(batter).value,
        otherEye: book.of(other).value,
        preview: phase === "DELIVERY_PREVIEW",
        // Name the stroke only from what the marker already shows.
        aimed: d.revealed && !event && team === setup.home ? strokeFor({ ...d, ...planned }, angle, strokeKeys[stroke], loft) : "",
        report,
        paths,
        ball: readBall(),
        pace: Math.round(speedKmh(d)),
        preset,
        spin,
        around,
        effort,
        foot,
        calls,
        manual,
        canRun: !!d.runner,
        locked,
        needle,
        runLabel,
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
    /** Scores confidence and feedback once, however many replays are watched. */
    function settle() {
      if (settled || !event) return;
      settled = true;
      const mind = book.record(batter, other, event, shot);
      seen.push({ batter, stroke: event.stroke, runs: event.runs, plan: d.plan ?? "", zone: zoneOf(shot?.angle ?? 0, !!d.left), out: ["Bowled", "Caught", "LBW", "Run out"].includes(event.result) });
      // The path drawn afterwards is the flight that was simulated, sampled from release to the bat.
      const over = Math.floor(state.balls / 6), out = arrival(d), pitch = d.length > 8.6 ? null : flight(d, bounceTime(d));
      paths = [...paths.filter((p) => p.over === over), { over, bounce: pitch && [pitch.z, pitch.x], line: Array.from({ length: 19 }, (_, i) => { const q = flight(d, release + ((out - release) * i) / 18); return [q.z, q.x] as [number, number]; }) }];
      const late = shot ? shot.timing / event.window : 0;
      report = {
        timing: !shot || event.left || !event.played ? "No shot" : event.missed && Math.abs(late) > 1 ? "Missed" : Math.abs(late) < 0.34 ? "Perfect" : late < 0 ? "Early" : "Late",
        contact: event.contactType,
        stroke: event.played || event.left ? event.stroke : "No shot",
        footwork: event.footing,
        change: mind.change,
        why: mind.why,
        dropped: event.dropped,
      };
    }
    /** What the speed and spin display may show at this moment. */
    function readBall(): BallRead {
      const kind = styleName === "Finisher" || styleName === "All-rounder" ? "Medium" : styleName, bowling = team !== setup.home;
      const stock = { ...d, variation: bowling || tuning.turnArrows.includes(setup.difficulty) ? d.variation : 0 };
      const at = (power: number) => Math.round(speedKmh({ ...d, power, variation: 0, effort: false }));
      return { kind, spin, low: at(spin ? 60 : 65), high: at(spin ? 70 : 97), ...speeds, expected: spin ? Math.abs(expectedTurn(stock)) : 0, rpm: spin ? spinTurn(stock).rpm : 0, arrow: spin && (bowling || tuning.turnArrows.includes(setup.difficulty)) ? spinTurn(d).sign * (cam === 2 ? -1 : 1) : 0 };
    }
    let planned = { line: 0, length: 5 }, paths: BallPath[] = [];
    function advance() {
      if (!event) return;
      settle();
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
        stroke: event.stroke,
        quality: event.quality,
        confidence: book.of(batter).value,
        seed: d.seed,
        plan: d.plan,
        line: d.line,
        length: d.length,
        angle: event.direction,
      });
      attempts++;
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
            deadline = performance.now() + 6500;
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
        deadline = performance.now() + 6500;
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
        deadline = performance.now() + 3500;
        phase = "OVER_END";
        message = "Over complete";
        return;
      }
      reset();
    }
    function big(e: ReturnType<typeof resolve>) {
      return e.runs - Number(e.noBall) >= 4 || ["Caught", "LBW", "Bowled", "Run out"].includes(e.result);
    }
    function replay() {
      stage = "Replay";
      phase = "REPLAY_AND_TELEMETRY";
      previous = performance.now();
      played = release - 0.75;
      time = played;
      message = "";
    }
    function begin() {
      snapshot = cam;
      stage = "Live";
      // Marker first, then the run-up. The lead applies only when you are facing the computer.
      const lead = team === setup.home ? tuning.anticipation[setup.difficulty] : 0;
      phase = lead ? "DELIVERY_PREVIEW" : "RUN_UP_AND_RELEASE";
      start = performance.now() + lead * 1000;
      time = 0;
      step = 0;
      d.mark = predict(d);
      d.revealed = true;
      planned = { line: d.line, length: d.length };
      if (team === setup.home && setup.assist)
        shot = {
          kind: strokeKeys[stroke],
          angle,
          timing: autoTiming(d),
          loft,
        };
      if (team !== setup.home)
        shot = {
          ...chooseShot(d, {
            balls: state.balls,
            limit,
            need: target ? (target - state.runs) / Math.max(1, limit - state.balls) : 0,
            confidence: d.eye ?? 40,
            wickets: state.wickets,
          }),
          timing: autoTiming(d),
        };
      if (team !== setup.home && shot) d.foot = Math.sin(shot.angle) * tuning.stride;
    }
    function gauge(now: number) {
      const reading = releaseGauge(Math.max(0, now - start) / 1000);
      needle = reading.needle;
      power = d.power = reading.power;
      d.error = reading.error;
    }
    function action(key: string) {
      if (stage === "Choose") {
        const pick = pool().find(
          (p) => p.i === Number(key.split(":")[1]) && !p.reason,
        );
        if (key.startsWith("pick:") && pick) {
          selected = pick.i;
          history.push(selected);
          reset();
        }
        return;
      }
      if (stage === "Power") {
        if (key === " " || key === "enter") {
          gauge(performance.now());
          locked = true;
          begin();
          if (shot) shot.timing *= Math.max(0.16, 1 - Math.abs(d.error!) * 2.5);
        }
        return;
      }
      if (
        team === setup.home &&
        (stage === "Ready" || (stage === "Live" && !event))
      ) {
        // The downswing has begun: aim and stroke are locked.
        if (stage === "Live" && shot && time > arrival(d) - tuning.commit && (/^(arrow|aim:)/.test(key) || setup.assist)) return;
        if (/^(arrow|aim:)/.test(key)) {
          const direction = key.startsWith("aim:") ? Number(key.slice(4)) : steer(angle, key);
          if (direction !== undefined) {
            angle = direction;
            d.foot = foot = Math.sin(angle) * tuning.stride;
            if (shot) shot.angle = angle;
          }
          return;
        }
        if (strokeKeys[key]) {
          stroke = key;
          if (shot && setup.assist) shot.kind = strokeKeys[key];
          // With manual timing, a stroke key before release chooses the shot. After release it swings.
          if (stage === "Ready" || setup.assist || time < release) return;
        }
      }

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
        chooseOver();
        return;
      }
      if (stage === "Break" && key === " ") {
        team = rival();
        state = innings();
        world.dispose();
        world = create();
        shine = 1;
        history = [];
        selected = 8;
        energy.clear();
        wear = 0;
        book = confidenceBook(limit / 6);
        seen = [];
        paths = [];
        walk();
        return;
      }
      if (stage === "Over" && key === " ") {
        chooseOver();
        return;
      }
      if (stage === "Ready") {
        const batting = team === setup.home;
        if (!batting) {
          if (key === " " || key === "enter") {
            stage = "Power";
            phase = "LOCK_PACE";
            start = performance.now();
            gauge(start);
            return;
          }
          if (key === "arrowleft" || key === "arrowright") {
            const sign = key === "arrowright" ? 1 : -1;
            d.line = Math.max(
              -0.9,
              Math.min(0.9, d.line + (cam === 2 ? -sign : sign) * 0.08),
            );
          }
          if (key === "arrowup" || key === "arrowdown")
            d.length = Math.max(
              1,
              Math.min(10.5, d.length + (key === "arrowup" ? 0.45 : -0.45)),
            );
        }
        if (key === "p" && !batting)
          d.preset = preset = presets[(presets.indexOf(preset) + 1) % 4];
        if (!batting) {
          if (["a", "s", "d", "f"].includes(key))
            d.variation = [1, 0, 2, 3]["asdf".indexOf(key)];
          if (key === "o") d.around = around = !around;

          if (key === "shift") d.effort = effort = !effort;
        }
        if (key === " ") begin();
        return;
      }
      if (stage === "Live") {
        if (key === " " && announced) {
          hurry = true;
          return;
        }
        if (
          !event &&
          team === setup.home &&
          strokeKeys[key] &&
          performance.now() - start < arrival(d) * 1000
        ) {
          shot = {
            kind: strokeKeys[key],
            angle,
            timing:swingOffset((performance.now()-start)/1000,arrival(d)),
            loft,
          };
          return;
        }
        if(event?.missed&&!shot&&team===setup.home&&lateAttempt===null&&strokeKeys[key]){
          const delay=(performance.now()-start)/1000-event.at
          if(delay>=0&&delay<=.32)lateAttempt=swingOffset(event.at+delay,event.at)
          return
        }
        if (event && !event.missed) {
          if (team === setup.home) {
            if (!inPlay(event)) return;
            const now = performance.now();
            if (key === "s") key = "enter";
            if ([" ", "enter", "b", "backspace"].includes(key)) {
              const legs = (d.runner ??= []);
              runCall(
                legs,
                Math.max(0, (now - start) / 1000 - event.at),
                3.2 - (d.bat?.runningSpeed ?? 75) * 0.012,
                key === "b" || key === "backspace",
              );
              const last = legs.at(-1);
              calls = d.runsCalled = last?.to ?? 0;
              runLabel =
                last && last.to < last.from ? "Returning" : "Run " + calls;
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
      if (
        team !== setup.home &&
        (stage === "Replay" || stage === "Result") &&
        key === "v"
      ) {
        if (
          event?.lbw &&
          !d.freeHit &&
          !event.wide &&
          !event.noBall &&
          !event.drs.outsideLeg &&
          event.drs.impact &&
          event.drs.wickets &&
          event.contact.y > 0.16
        )
          event.result = "LBW";
        replay();
        message = event!.result === "LBW" ? "" : "Not out";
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
      if (
        team === setup.home &&
        stage === "Result" &&
        (key === "play" || key === "p")
      )
        replay();
      if (["Result", "Review", "Replay"].includes(stage) && key === " ")
        advance();
    }
    command.current = (key) => {
      action(key);
      update();
    };
    function keyboard(e: KeyboardEvent) {
      const key = e.key.toLowerCase();
      if (key.startsWith("arrow")) {
        e.preventDefault();
        if (e.type === "keyup") {
          arrows.delete(key);
          return;
        }
        if (!e.repeat) nextTurn = performance.now() + 220;
        arrows.add(key);
        if (!e.repeat || team !== setup.home) command.current(key);
        return;
      }
      if (key === "shift" && team === setup.home) {
        loft = e.type === "keydown";
        if (shot && !event && stage === "Live") shot.loft = loft;
        update();
        return;
      }
      if (
        e.type === "keyup" ||
        (e.repeat &&
          !(
            team !== setup.home &&
            stage === "Live" &&
            ["a", "d", "w", "s"].includes(key)
          ))
      )
        return;
      if ([" ", "backspace", "enter"].includes(key)) e.preventDefault();
      command.current(key);
    }
    window.addEventListener("blur", clearKeys);
    window.addEventListener("keydown", keyboard);
    window.addEventListener("keyup", keyboard);
    function simulate() {
      time = ++step / 240;
      if (step === 1) phase = "RUN_UP_AND_RELEASE";
      if (spin && speeds.pitch !== null && speeds.turned === null && time > bounceTime(d) + 0.08) speeds.turned = measure(d).turn;
      if (step === 384) {
        const error = d.error ?? 0;
        d.line +=
          error * (1.9 - (d.bowl?.controlRating ?? 75) / 100) +
          (random(d.seed + 41) - 0.5) * ((d.fatigue ?? 0) / 130 + 0.03);
        d.length = Math.min(10.5, Math.max(0.5, d.length + error * 3));
        phase = "DELIVERY_FLIGHT";
        speeds.release = measure(d).release;
        sound("Release");
      }
      if (step === Math.ceil(bounceTime(d) * 240)) {
        phase = "PITCH_BOUNCE";
        speeds.pitch = measure(d).pitch;
        sound("Bounce");
      }
      if (!event && step >= Math.round(arrival(d) * 240)) {
        phase = "BAT_CONTACT_OR_MISS";
        event = resolve(d, shot ?? { kind: "J", angle, timing: 1 });
        if (event.result === "LBW" && team !== setup.home) event.result = "Dot";
        if (!event.missed) sound(event.edge ? "Edge" : "Bat");
        if (
          inPlay(event)
        ) {
          d.pickup = event.end;
          d.throwEnd = 10.06;
          if (team !== setup.home) d.runsCalled = event.runs;
          else {
            d.runner = [];
            d.runsCalled = 0;
          }
        }
      } else if (event) {
        phase = "FIELDING_AND_RUNNING";
        const fielded = inPlay(event);
        const stop = event.path(event.end);
        const returnTime = fielded
          ? 0.38 +
            Math.hypot(stop.x, stop.z - (d.throwEnd ?? 10.06)) /
              (18 + (d.field?.armStrength ?? 75) * 0.18)
          : 0.35;
        // Hold on the celebration before the replay. Space moves on.
        const scene = !fielded && big(event);
        if (scene && !announced && time >= event.at + event.end) {
          announced = true;
          settle();
          sound(event.result);
        }
        const hold = scene && !hurry ? 3.1 : returnTime;
        if (time >= event.at + event.end + hold) {
          if (
            (inPlay(event) || event.result === "Caught") &&
            (!event.noBall || team === setup.home)
          ) {
            if (
              team === setup.home &&
              d.runsCalled !== undefined &&
              event.result !== "Caught"
            ) {
              const position = runPosition(
                d.runner ?? [],
                time - event.at,
                3.2 - (d.bat?.runningSpeed ?? 75) * 0.012,
              );
              // Both runners travel between popping creases. At the keeper end,
              // the incoming player changes with each completed length.
              const safe = Math.floor(position + 0.0001);
              event.runs = Math.min(calls, safe) + Number(event.noBall);
              event.result =
                Math.abs(position - calls) > 0.001
                  ? "Run out"
                  : event.noBall
                    ? "No ball"
                    : event.runs + (event.runs === 1 ? " run" : " runs");
              if (event.result === "Run out") {
                const returning = calls < position;
                event.partnerOut = returning ? safe % 2 === 1 : safe % 2 === 0;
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
                event.result = event.runs + (event.runs === 1 ? " run" : " runs");
              }
            }
          }
          if (fielded && event.result !== "Run out")
            event.end = time - event.at;
          settle();
          if (!announced) sound(event.result);
          message = big(event) ? "" : event.result === "Dot" ? "Dot ball" : event.result;
          if (
            event.runs - Number(event.noBall) >= 4 ||
            event.bailFrame !== null ||
            ["Caught", "LBW"].includes(event.result)
          )
            replay();
          else {
            stage = "Result";
            deadline = performance.now() + 2800;
            phase = "BALL_COMPLETE";
            time = event.at + event.end;
          }
        }
      }
    }
    let buttons = "";
    function tick(now: number) {
      if (
        team === setup.home &&
        (stage === "Ready" || (stage === "Live" && !event)) &&
        now >= nextTurn
      ) {
        const turn = arrows.has("arrowleft")
          ? "arrowleft"
          : arrows.has("arrowright")
            ? "arrowright"
            : "";
        if (turn) {
          action(turn);
          nextTurn = now + 38;
        }
      }
      if (["Ready", "Result", "Over", "Break"].includes(stage)) {
        if (stage !== "Ready" || team === setup.home) {
          if (now >= deadline) action(" ");
          update();
        }
      }
      const pad = navigator.getGamepads?.()[0];
      if (pad) {
        const key = pad.buttons[7]?.pressed
          ? " "
          : pad.buttons[0]?.pressed
            ? "a"
            : pad.buttons[3]?.pressed
              ? "s"
              : pad.buttons[1]?.pressed
                ? "d"
                : pad.buttons[2]?.pressed
                ? "w"
                : Math.abs(pad.axes[0]) > 0.55
                  ? pad.axes[0] < 0
                    ? "arrowleft"
                    : "arrowright"
                  : Math.abs(pad.axes[1]) > 0.55
                    ? pad.axes[1] < 0
                      ? "arrowup"
                      : "arrowdown"
                    : "";
        if (key && buttons !== key) command.current(key);
        buttons = key;
      }
      if (stage === "Live") {
        const goal = Math.floor((now - start) * 0.24);
        while (stage === "Live" && step < goal) simulate();
        update();
      } else if (stage === "Power") {
        gauge(now);
        update();
      } else if (stage === "Walk") {
        time = Math.max(0, (now - start) / 1000);
        if (time >= 7) command.current(" ");
      } else if (stage === "Replay" && event) {
        // Slow into contact, then let the ball run.
        const near = played - event.at, rate = near < -0.4 ? 0.5 : near < 0.4 ? 0.17 : 0.62;
        played += Math.min(0.1, (now - previous) / 1000) * rate;
        previous = now;
        time = Math.floor(played * 240) / 240;
        if (time >= event.at + event.end + (event.missed ? 0.75 : 0.5)) {
          time = event.at + event.end;
          stage = "Result";
          deadline = performance.now() + 2800;
          phase = "BALL_COMPLETE";
          cam = snapshot;
        }
        update();
      }
      {
        world.draw(
          d,
          time,
          event,
          cam,
          q,
          false,
          team === setup.home &&
            (stage === "Ready" || (stage === "Live" && !event))
            ? angle
            : undefined,
          phase,
          shot,
        );
      }
      frame = requestAnimationFrame(tick);
    }
    update();
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("blur", clearKeys);
      window.removeEventListener("keydown", keyboard);
      window.removeEventListener("keyup", keyboard);
      world.dispose();
      sound("Exit");
    };
  }, [setup, assets]);
  const press = (label: string, key: string) => (
    <button onClick={() => command.current(key)}>{label}</button>
  );
  const { score: s, stage, team } = hud;
  const person = (index: number) => roster[team * 15 + (team === setup.home ? setup.xi : bestXI(roster.slice(team * 15, team * 15 + 15)))[Math.min(10, index)]];
  const surname = (text: string) => text.split(" · ")[0].toUpperCase();
  const log = active.current
    ? [...records.current, active.current]
    : records.current;
  const complete = ["Replay", "Result", "Review"].includes(stage), shown = complete ? log : records.current;
  const mine = shown.filter((v) => v.team === team);
  function card(index: number) {
    const p = person(index), balls = mine.filter((v) => v.batter === p.team + p.number && v.result !== "Wide");
    return { name: p.name.toUpperCase(), balls: balls.filter((v) => v.result !== "No ball").length, runs: balls.reduce((n, v) => n + Number(v.runs) - Number(v.result === "No ball"), 0) };
  }
  function figures() {
    const balls = mine.filter((v) => v.bowler === hud.bowler), legal = balls.filter((v) => !["Wide", "No ball"].includes(String(v.result))).length;
    return balls.filter((v) => ["Bowled", "Caught", "LBW"].includes(String(v.result))).length + "-" + balls.reduce((n, v) => n + Number(v.runs), 0) + " (" + Math.floor(legal / 6) + "." + (legal % 6) + ")";
  }
  const current = Math.floor((s.balls - (complete && s.balls % 6 === 0 && s.balls ? 1 : 0)) / 6);
  const thisOver = mine.filter((v) => Math.floor(Number(v.ball) / 6) === (stage === "Over" ? Math.max(0, s.balls / 6 - 1) : current)).map((v) => (["Bowled", "Caught", "LBW", "Run out"].includes(String(v.result)) ? "W" : v.result === "Wide" ? "wd" : v.result === "No ball" ? "nb" : String(v.runs || "•")));
  const ready = stage === "Ready",
    live = stage === "Live",
    batting = hud.bat;
  const direction = sectors[(Math.round((hud.angle * 4) / Math.PI) + 8) % 8];
  const options = hud.spin
    ? [
        hud.style === "Off spin"
          ? "Off break"
          : hud.style === "Leg spin"
            ? "Leg break"
            : "Wrist break",
        hud.style === "Off spin" ? "Doosra" : "Googly",
        "Slider",
        "Flight",
      ]
    : ["Straight", "Outswing", "Inswing", "Slower"];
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
        Top run-scorer · {leader(0, 1)}
        <br />
        Top wicket-taker · {leader(1, 0)}
        <br />
        MVP · {leader(25, 1)}
      </div>
    );
  }
  return (
    <main>
      {stage === "Choose" && (
        <div className="choose8">
          <section>
            <div className="eyebrow">
              OVER {s.balls / 6 + 1} OF {hud.limit / 6}
            </div>
            <h3>Choose your bowler</h3>
            <p>
              {hud.limit === 30
                ? "Five overs · 2 + 1 + 1 + 1"
                : "No consecutive overs"}{" "}
              · Overs used / quota
            </p>
            {hud.pool.map((p) => (
              <button
                key={p.i}
                disabled={!!p.reason}
                onClick={() => command.current("pick:" + p.i)}
              >
                <span>
                  {p.name}
                  {!s.balls && hud.preferred === p.i ? " ★" : ""}
                  <small>
                    {p.role} · {p.rating}
                  </small>
                </span>
                <span>
                  {p.done}/{p.cap}
                  <small>{p.reason || "Select →"}</small>
                </span>
              </button>
            ))}
          </section>
        </div>
      )}
      {stage === "Full time" && awards()}
      <canvas ref={canvas} data-phase={hud.phase} />
      {hud.cam === 1 && ["Ready", "Live"].includes(stage) && <div className="visor" />}
      <div className="bug">SPL<span>T20</span></div>
      <Menu open={menu} toggle={() => openMenu(!menu)}>
        <label>
          Camera
          <select value={hud.cam} disabled={stage === "Replay"} onChange={(e) => command.current("camera:" + e.target.value)}>
            {cameras.map((name, i) => (
              <option key={name} value={i}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          Ball feedback
          <select value={detail} onChange={(e) => setDetail(e.target.value)}>
            <option>Full</option>
            <option>Brief</option>
            <option>Off</option>
          </select>
        </label>
        <button onClick={() => command.current("g")}>Graphics · {qualities[hud.q]}</button>
        <button
          onClick={() => {
            const link = document.createElement("a");
            link.href = URL.createObjectURL(new Blob([JSON.stringify(log, null, 2)], { type: "application/json" }));
            link.download = "spl-deliveries.json";
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
          }}
        >
          Download match log
        </button>
        <button onClick={exit}>Exit match</button>
      </Menu>
      {!["Walk", "Full time"].includes(stage) && (
        <ScoreBar
          code={teams[team].code}
          rival={teams[team === setup.home ? setup.away : setup.home].code}
          colour={teams[team].color}
          runs={s.runs}
          wickets={s.wickets}
          overs={Math.floor(s.balls / 6) + "." + (s.balls % 6) + " (" + hud.limit / 6 + ")"}
          striker={{ ...card(s.striker), confidence: complete || stage === "Over" ? undefined : hud.eye }}
          partner={{ ...card(s.partner), confidence: complete || stage === "Over" ? undefined : hud.otherEye }}
          bowler={{ name: surname(hud.intro[2]), figures: figures() }}
          over={thisOver}
          free={s.freeHit}
          confidence={stage === "Over" || stage === "Full time" ? undefined : hud.eye}
          timing={batting && stage === "Result" ? hud.report?.timing : undefined}
          note={hud.target > 0 ? "Need " + Math.max(0, hud.target - s.runs) + " off " + (hud.limit - s.balls) : "Run rate " + (s.balls ? ((s.runs * 6) / s.balls).toFixed(1) : "0.0")}
        />
      )}
      {round && ["Walk", "Ready"].includes(stage) && <div className="phase">{round}</div>}
      {stage === "Walk" && <Intro rows={hud.intro.map((t, i) => [["Striker", "Partner", "Opening bowler"][i], t] as [string, string])} />}
      {hud.party && (stage === "Live" || stage === "Replay") && (
        <Banner result={hud.party} sub={(stage === "Replay" ? "Replay · " : "") + (hud.party === "Six" ? hud.carry + " metres" : hud.party === "Four" ? hud.shotName : (hud.party === "Run out" ? "Short of the crease" : hud.shotFielder + surname(hud.intro[2])))} />
      )}
      {hud.ball && (ready || live || stage === "Result" || stage === "Power") && !hud.party && <BallMeter ball={hud.ball} />}
      {live && hud.shotName && hud.shotName !== "Leave" && !hud.party && <div className="readline">{hud.shotName}</div>}
      {live && batting && hud.hint && (
        <div className="readline">{hud.hint}</div>
      )}
      {stage === "Result" && hud.report && detail !== "Off" && <Feedback report={hud.report} ball={hud.ball} brief={detail === "Brief"} />}
      {stage === "Result" && detail === "Full" && hud.paths.length > 0 && <BallPaths paths={hud.paths} />}
      {stage === "Review" && hud.review && (
        <div className="review">
          <h3>Third umpire</h3>
          Pitching ·{" "}
          {hud.review.pitching
            ? "In line"
            : hud.review.outsideLeg
              ? "Outside leg"
              : "Outside off"}
          <br />
          Impact · {hud.review.impact ? "In line" : "Outside"}
          <br />
          Wickets · {hud.review.wickets ? "Hitting" : "Missing"}
          <p>Edge sensor · {hud.review.edge ? "Edge" : "No edge"}</p>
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
      {stage === "Over" && (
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
          {hud.message}
        </h2>
      )}
      {!batting && (ready || stage === "Power") && (
        <div className="target8">
          <b>
            {Math.abs(hud.line) < 0.12
              ? "Stumps"
              : hud.line > 0 !== hud.intro[0].includes("Left-hand")
                ? "Off side"
                : "Leg side"}
          </b>
          <div>
            <i
              style={{
                left: 50 - hud.line * 48 + "%",
                bottom: 6 + (hud.length - 1) * 9 + "%",
              }}
            />
          </div>
          {hud.length > 8.6
            ? "Full toss"
            : hud.length > 7.5
              ? "Yorker"
              : hud.length < 2.1
                ? "Bouncer"
                : hud.length > 5.6
                  ? "Full"
                  : "Good length"}
        </div>
      )}
      {batting&&((live&&!hud.party&&!hud.preview)||(stage==="Result"&&detail==="Off"))&&<ShotClock offset={hud.offset} assist={setup.assist} result={hud.feedback}/>}
      {stage === "Power" && (
        <div className="guide release">
          <div className="eyebrow">BOWLING · LOCK PACE</div>
          <h3>
            {hud.pace} km/h · {hud.power}%
          </h3>
          <div className="gauge">
            <span>No ball</span>
            <span>Fastest</span>
            <span>No ball</span>
            <i style={{ top: hud.needle * 100 + "%" }} />
          </div>
          <p>Stop the needle in the middle.</p>
          {press("Space · Release", " ")}
        </div>
      )}
      {(ready || (live && !hud.party)) && (
        <div className={"guide" + (live ? " live" : "") + (batting && hud.phase !== "FIELDING_AND_RUNNING" ? " aimable" : "")}>
          <div className="eyebrow">
            {batting
              ? setup.assist
                ? "ASSISTED BATTING"
                : "MANUAL BATTING"
              : "BOWLING"}
          </div>
          {batting ? (
            <div className="status">
              Confidence {hud.eye} · {confidenceState(hud.eye)}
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
              hud.canRun && (
                <div className="row">
                  {press(hud.runLabel || "S · Run", "enter")}
                  {press("Recall", "b")}
                </div>
              )
            ) : setup.fielding === "Manual" ? (
              <div>WASD chase · F dive · Q / E throw · {hud.manual} steps</div>
            ) : null)}
          {!batting && lockedNotice(hud.locked, hud.needle)}
          {batting ? (
            <>
              <h3>
                {Math.round((hud.angle * 180) / Math.PI)}° ·{" "}
                {hud.aimed || direction}
              </h3>
              <Compass angle={hud.angle} onAim={(a) => command.current("aim:" + a)} />
              {ready && (
                <div className="row arrows9">
                  {["←", "↑", "↓", "→"].map((label, i) => (
                    <button
                      key={label}
                      onClick={() =>
                        command.current(
                          ["arrowleft", "arrowup", "arrowdown", "arrowright"][
                            i
                          ],
                        )
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              <div className="row">
                {["Normal", "Punch", "Hard"].map((name, i) => (
                  <button
                    key={name}
                    disabled={live && hud.phase === "FIELDING_AND_RUNNING"}
                    className={hud.stroke === "asd"[i] ? "active" : ""}
                    onClick={() => command.current("asd"[i])}
                  >
                    <span className="key">{"ASD"[i]} </span>{name}
                  </button>
                ))}
              </div>
              {!(live && hud.phase === "FIELDING_AND_RUNNING") && (
                <div className="row soft">
                  {["Defend", "Leave"].map((name, i) => (
                    <button key={name} className={hud.stroke === "wx"[i] ? "active" : ""} onClick={() => command.current("wx"[i])}>
                      <span className="key">{"WX"[i]} </span>{name}
                    </button>
                  ))}
                </div>
              )}
              <div className="hint">
                {live && hud.phase === "FIELDING_AND_RUNNING" && !hud.canRun
                  ? "Wait for the result"
                  : setup.assist
                    ? ready
                      ? "← clockwise · → counterclockwise · 3° per tap. Hold to rotate. ↑ straight · ↓ sweep."
                      : hud.phase !== "FIELDING_AND_RUNNING"
                        ? "The marker shows where it will pitch. Set your aim and stroke before the ball arrives."
                        : "S to run. Repeat before halfway to recall, or after reaching the crease to turn."
                    : "Aim with arrows. Press A, S or D in the centre band. S to run or recall."}
              </div>
            </>
          ) : (
            <>
              <h3>
                {options[hud.variation]} · {hud.pace} km/h
              </h3>
              <div className="hint">
                {ready
                  ? "Arrows aim · ↑ fuller · ↓ shorter"
                  : "Power " + hud.power + "%"}
              </div>
              {ready && (
                <>
                  <div className="row">
                    {[1, 0, 2, 3].map((i) => (
                      <button
                        key={i}
                        className={hud.variation === i ? "active" : ""}
                        onClick={() => command.current("sadf"[i])}
                      >
                        <span className="key">{"SADF"[i]} </span>{options[i]}
                      </button>
                    ))}
                  </div>
                  <div className="row">
                    {press("←", "arrowleft")}Line{press("→", "arrowright")}
                  </div>
                  <div className="row">
                    {press("↓", "arrowdown")}
                    {hud.length > 8.6
                      ? "Full toss"
                      : hud.length < 2.1
                        ? "Bouncer"
                        : hud.length > 7.5
                          ? "Yorker"
                          : hud.length > 5.6
                            ? "Full"
                            : "Good length"}
                    {press("↑", "arrowup")}
                  </div>
                  <div className="hint">
                    <div className="row">
                      {press(hud.around ? "Around" : "Over", "o")}
                      {hud.spin ? "Spin" : "Pace"}
                      {press("Shift +", "shift")}
                    </div>
                    {press("Field · " + hud.preset, "p")}
                  </div>
                </>
              )}
            </>
          )}
          {ready &&
            press(
              batting
                ? "Play now · " + hud.countdown + "s"
                : "Space · Start needle",
              " ",
            )}
        </div>
      )}
      {!ready && !live && stage !== "Choose" && stage !== "Power" && (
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
                  {batting ? press("P Replay", "play") : press("V Appeal", "v")}
                </>
              )}
              {["Result", "Replay"].includes(stage) && press("R Review", "r")}
              {press(
                stage === "Replay" || stage === "Walk"
                  ? "Skip  ·  Space"
                  : stage === "Review"
                    ? "Continue · Space"
                    : "Next · " + hud.countdown + "s",
                " ",
              )}
            </>
          )}
        </nav>
      )}
    </main>
  );
}
let can3D: boolean | undefined;
function supports3D() {
  if (can3D === undefined) {
    const gl = document.createElement("canvas").getContext("webgl2");
    can3D = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return can3D;
}
function App() {
  const [setup, set] = useState(defaults),
    [playing, play] = useState(false);
  const [editing, edit] = useState(false);
  const [ceremony, show] = useState(false),
    [online, connect] = useState(false),
    [outcomes, save] = useState<boolean[]>([]),
    [standings, table] = useState(false);
  const [assets, equip] = useState<Assets>(),
    [part, advance] = useState(0),
    [failed, fail] = useState(false);
  function prepare() {
    fail(false);
    loadAssets(advance).then(equip, () => fail(true));
  }
  useEffect(prepare, []);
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
  if ((online || playing) && !supports3D())
    return (
      <div className="hero loading">
        <div>
          <h1>SPL <em>T20</em></h1>
          <p>This browser has 3D graphics switched off, so the match cannot start. Open the game in an up-to-date Chrome, Edge, Safari or Firefox, and turn on hardware acceleration in the browser settings.</p>
          <button onClick={leave}>Back to menu</button>
        </div>
      </div>
    );
  if ((online || playing) && !assets) return <Loading part={part} failed={failed} retry={prepare} />;
  if (online && assets)
    return (
      <Online
        assets={assets}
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
  if (playing && assets)
    return (
      <Game
        assets={assets}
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
    const xi = bestXI(roster.slice(setup.home * 15, setup.home * 15 + 15));
    set({
      ...setup,
      xi,
      bowler: xi[8],
      seed: Math.floor(Math.random() * 1000000),
      first,
      mode: "Friendly",
    });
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
              "10-Team SPL Playoffs",
              "Random Online + Bot Fallback",
            ])}
            {select("quality", "Graphics", qualities)}
            {select("fielding", "Fielding", ["Auto", "Manual"])}
            {select("difficulty", "Difficulty · pitch marker lead", difficulties)}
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

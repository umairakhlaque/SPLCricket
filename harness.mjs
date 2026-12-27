import {
  resolve,
  flight,
  arrival,
  random,
  physicsDt,
  release,
} from "./games/spl-t20-cricket/src/physics/match.ts";
import { writeFileSync } from "node:fs";
export function trace(name, seed = 42) {
  const d = {
    seed,
    line: (random(seed) - 0.5) * 0.19,
    length: 8.05,
    variation: 0,
    pitch: "Hard",
    weather: "Dew",
    effort: false,
  };
  const e = resolve(d, {
    kind: "J",
    angle: 0.54,
    timing: name === "yorker" ? 1 : 0,
  });
  const contact = e.contact,
    at = arrival(d);
  const frames = [];
  for (
    let frame = Math.round(release * 240);
    frame <= Math.round((at + 0.18) * 240);
    frame++
  ) {
    const time = frame * physicsDt,
      t = time - at;
    const ball = t < 0 ? flight(d, time) : e.path(Math.min(e.end, t));
    const swing =
      1.95 *
      (t < 0
        ? Math.max(-0.68, t / 0.22)
        : e.missed
          ? 0
          : Math.min(1, t / 0.22));
    const sweet = Math.max(0.65, 0.86 - contact.y);
    const grip = 0.96 + (contact.y + sweet - 0.96) * Math.exp(-t * t * 30);
    const y = grip - sweet * Math.cos(swing) + 0.029 * Math.sin(swing);
    const z =
      contact.z + 0.065 - sweet * Math.sin(swing) - 0.029 * Math.cos(swing);
    frames.push({
      frame,
      time,
      ball,
      batSurfaceDistanceM:
        Math.hypot(
          contact.x +
            (e.missed && frame >= Math.round(at * 240) ? 0.22 : 0) -
            ball.x,
          y - ball.y,
          z - ball.z,
        ) - 0.036,
      bailsBroken: e.bailFrame !== null && frame >= e.bailFrame,
    });
  }
  return {
    name,
    d,
    at,
    frames,
    bailBreakFrame: e.bailFrame,
    decision: e.result,
    drs: e.drs,
  };
}
for (const name of ["yorker", "cover_drive"])
  writeFileSync(
    (process.argv[2] ?? ".") + "/" + name + ".json",
    JSON.stringify(trace(name), null, 2),
  );

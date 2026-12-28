import { useState, useRef, useEffect } from "react";
import {
  resolve,
  type Delivery,
  type Shot,
} from "../../games/spl-t20-cricket/src/physics/match";
import { view } from "../../games/spl-t20-cricket/src/view";
import { sound } from "./mixer";
type Status = {
  seat: number;
  turn: number;
  paired: boolean;
  grace: number;
  bat: boolean;
  target: number;
  waiting: boolean;
  bot: boolean;
  state: { runs: number; balls: number; wickets: number };
  end: string;
  emote: string;
  last?: { delivery: Delivery; shot: Shot; result: string; bat: number };
};
export function Online({
  overs,
  assets,
  exit,
  bot,
}: {
  overs: number;
  exit: () => void;
  bot: () => void;
  assets: import("../../games/spl-t20-cricket/src/assets").Assets;
}) {
  const [status, set] = useState<Status>(),
    [remaining, count] = useState(25),
    [move, edit] = useState({
      kind: "J",
      angle: 0.54,
      power: 75,
      variation: 0,
    });
  const canvas = useRef<HTMLCanvasElement>(null),
    send = useRef((data: object) => {});
  useEffect(() => {
    const world = view(canvas.current!, assets, { home: "#14d2bc", away: "#ff5839", homeSecond: "#ff8a3c", awaySecond: "#ffd34d", pitch: "Hard", night: true });
    let id = "",
      turn = -1,
      active = true,
      start = performance.now(),
      frame = 0,
      busy = false;
    const queue: object[] = [];
    send.current = (data) => queue.push(data);
    async function poll() {
      if (!active || busy) return;
      busy = true;
      try {
        const elapsed = Math.floor((performance.now() - start) / 1000);
        count(Math.max(0, 25 - elapsed));
        if (location.protocol === "file:") {
          if (elapsed >= 25) bot();
          return;
        }
        const result = await fetch("/api/spl", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(id ? { id, ...queue[0] } : { join: overs }),
        });
        if (!result.ok) throw Error();
        const data = await result.json();
        if (!active) return;
        if (data.id) {
          id = data.id;
          return;
        }
        if (queue.length && data.paired) queue.shift();
        set(data);
        if (data.turn !== turn) {
          turn = data.turn;
          const d = data.last?.delivery ?? {
            seed: 42,
            pitch: "Hard",
            weather: "Clear",
            line: 0,
            length: 8,
            variation: 0,
            effort: false,
          };
          const event = data.last ? resolve(d, data.last.shot) : null;
          const origin = performance.now();
          cancelAnimationFrame(frame);
          function render(now: number) {
            const t = (now - origin) / 1000;
            world.draw(d, t, event, data.bat ? 0 : 2, 1, false, undefined, "", data.last?.shot ?? null);
            if (event && t < event.at + event.end)
              frame = requestAnimationFrame(render);
            else if (event) sound(event.result);
          }
          render(origin);
        }
      } catch {
        if (!id && performance.now() - start > 25000) bot();
      } finally {
        busy = false;
      }
    }
    poll();
    const timer = setInterval(poll, 650);
    return () => {
      active = false;
      clearInterval(timer);
      cancelAnimationFrame(frame);
      world.dispose();
      sound("Exit");
    };
  }, []);
  return (
    <main>
      <canvas ref={canvas} />
      <header>
        <section>
          SPL Online · {overs} overs ·{" "}
          {status?.paired
            ? status.bot
              ? "Bot"
              : "Connected"
            : (location.protocol === "file:"
                ? "Offline · bot in "
                : "Searching ") +
              remaining +
              " s"}
        </section>
        <button onClick={exit}>Exit</button>
      </header>
      {status?.paired && (
        <div className="guide">
          <h3>
            Player {status.seat + 1} · {status.state.runs}/
            {status.state.wickets} · {status.state.balls} balls
          </h3>
          {status.target > 0 && <p>Target {status.target}</p>}
          {status.end || (
            <>
              <p>
                {status.grace
                  ? "Reconnect grace " + status.grace + " s"
                  : status.last?.result}
              </p>
              {status.bat ? (
                <>
                  <label>
                    Shot
                    <select
                      onChange={(e) => edit({ ...move, kind: e.target.value })}
                    >
                      <option value="J">Drive</option>
                      <option value="K">Loft</option>
                      <option value="L">Unorthodox</option>
                    </select>
                  </label>
                  <label>
                    Aim
                    <input
                      type="range"
                      min="-3.14"
                      max="3.14"
                      step=".01"
                      value={move.angle}
                      onChange={(e) =>
                        edit({ ...move, angle: +e.target.value })
                      }
                    />
                  </label>
                </>
              ) : (
                <>
                  <label>
                    Variation
                    <select
                      onChange={(e) =>
                        edit({ ...move, variation: +e.target.value })
                      }
                    >
                      <option value="0">Seam</option>
                      <option value="1">Away</option>
                      <option value="2">In</option>
                    </select>
                  </label>
                  <label>
                    Power
                    <input
                      type="range"
                      value={move.power}
                      onChange={(e) =>
                        edit({ ...move, power: +e.target.value })
                      }
                    />
                  </label>
                </>
              )}
              <button
                disabled={status.waiting}
                onClick={() => send.current({ move, turn: status.turn })}
              >
                {status.waiting ? "Waiting for opponent" : "Lock selection"}
              </button>
            </>
          )}
          <p>{status.emote}</p>
          {["Good Ball!", "Six!", "Well Played!", "GG"].map((emote) => (
            <button key={emote} onClick={() => send.current({ emote })}>
              {emote}
            </button>
          ))}
        </div>
      )}
    </main>
  );
}

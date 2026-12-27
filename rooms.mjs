import { randomUUID } from "node:crypto";
import {
  resolve,
  innings,
  score,
} from "./games/spl-t20-cricket/src/physics/match.ts";
const rooms = new Set();
const emotes = ["Good Ball!", "Six!", "Well Played!", "GG"];
export function handle(body, now = Date.now()) {
  if (body.join) {
    if (![3, 5, 10, 20].includes(body.join)) throw Error("format");
    let room = [...rooms].find(
      (r) =>
        r.overs === body.join &&
        r.users.length === 1 &&
        now - r.created < 25000 &&
        now - r.users[0].seen < 6000,
    );
    if (!room) {
      room = {
        users: [],
        overs: body.join,
        created: now,
        turn: 0,
        state: innings(),
        innings: 0,
        target: 0,
      };
      rooms.add(room);
    }
    const id = randomUUID();
    room.users.push({ id, seen: now });
    return { id };
  }
  const r = [...rooms].find((room) => room.users.some((u) => u.id === body.id));
  if (!r) throw Error("session");
  const seat = r.users.findIndex((u) => u.id === body.id);
  const user = r.users[seat];
  if (r.users.length === 1 && now - r.created >= 25000)
    r.users.push({ bot: true });
  const lost = r.users.findIndex((u) => !u.bot && now - u.seen > 30000);
  if (lost >= 0 && r.users.length === 2 && !r.end)
    r.end = "Player " + (2 - lost) + " wins by disconnect";
  user.seen = now;
  if (emotes.includes(body.emote)) r.emote = body.emote;
  if (
    body.move &&
    body.turn === r.turn &&
    !r.end &&
    r.users.length === 2 &&
    !user.move
  ) {
    const m = body.move;
    if (
      !Number.isFinite(m.angle) ||
      Math.abs(m.angle) > Math.PI ||
      !["J", "K", "L"].includes(m.kind) ||
      ![0, 1, 2].includes(m.variation) ||
      !Number.isInteger(m.power) ||
      m.power < 0 ||
      m.power > 100
    )
      throw Error("move");
    user.move = {
      angle: m.angle,
      kind: m.kind,
      variation: m.variation,
      power: m.power,
    };
    if (r.users[1].bot)
      r.users[1].move = {
        angle: 0.6,
        kind: "J",
        variation: r.turn % 3,
        power: 75,
      };
    if (r.users.every((u) => u.move)) {
      const bat = r.users[r.innings].move,
        bowl = r.users[1 - r.innings].move;
      const delivery = {
        seed: 42 + r.turn,
        pitch: "Hard",
        weather: "Clear",
        line: 0,
        length: 8 - (r.turn % 4),
        effort: false,
        power: bowl.power,
        variation: bowl.variation,
      };
      const shot = {
        kind: bat.kind,
        angle: bat.angle,
        timing: (bowl.power - 70) * 0.001 + (bowl.variation - 1) * 0.035,
      };
      const event = resolve(delivery, shot);
      r.state = score(r.state, event);
      r.last = { delivery, shot, result: event.result, bat: r.innings };
      r.turn++;
      for (const u of r.users) delete u.move;
      if (
        r.state.balls >= 6 * r.overs ||
        r.state.wickets >= 10 ||
        (r.target && r.state.runs >= r.target)
      ) {
        if (!r.innings) {
          r.innings = 1;
          r.target = r.state.runs + 1;
          r.state = innings();
        } else
          r.end =
            r.state.runs === r.target - 1
              ? "Tie"
              : "Player " + (r.state.runs >= r.target ? 2 : 1) + " wins";
      }
    }
  }
  const opponent = r.users[1 - seat];
  return {
    seat,
    paired: !!opponent,
    bot: !!opponent?.bot,
    grace:
      opponent && !opponent.bot && now - opponent.seen > 4000
        ? Math.ceil((30000 - now + opponent.seen) / 1000)
        : 0,
    turn: r.turn,
    state: r.state,
    bat: seat === r.innings,
    target: r.target,
    last: r.last,
    end: r.end,
    emote: r.emote,
    waiting: !!user.move,
  };
}
export function install(server) {
  server.middlewares.use("/api/spl", async (req, res) => {
    try {
      if (
        req.method !== "POST" ||
        req.headers["content-type"] !== "application/json"
      )
        throw Error();
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 2048) throw Error();
      }
      for (const room of rooms)
        if (room.users.every((u) => u.bot || Date.now() - u.seen > 120000))
          rooms.delete(room);
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(handle(JSON.parse(raw))));
    } catch {
      res.statusCode = 400;
      res.end("{}");
    }
  });
}

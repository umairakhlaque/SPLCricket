import * as T from "three";
import { V, turn, look, type Pose, type Rig } from "./rig";
const { clamp, lerp, smoothstep, damp } = T.MathUtils;
void damp;
export type Key = [number, ...number[]];
/** Smooth curve through timed keys. Tangents are flattened at turning points so nothing overshoots. */
export function track(keys: Key[], t: number): number[] {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0;
  while (keys[i + 1][0] <= t) i++;
  const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = (t - a[0]) / h;
  return a.slice(1).map((p, k) => {
    const j = k + 1, q = b[j], s = (q - p) / h;
    const slope = (m: number) => {
      if (m <= 0 || m >= n - 1) return 0;
      const l = (keys[m][j] - keys[m - 1][j]) / (keys[m][0] - keys[m - 1][0]), r = (keys[m + 1][j] - keys[m][j]) / (keys[m + 1][0] - keys[m][0]);
      return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
    };
    const u2 = u * u, u3 = u2 * u;
    void s;
    return (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * h * slope(i) + (3 * u2 - 2 * u3) * q + (u3 - u2) * h * slope(i + 1);
  });
}
const vec = (a: number[], i = 0) => V(a[i], a[i + 1], a[i + 2]);
const ANKLE = 0.078, HIP = 0.965;
export type Plant = { t0: number; t1: number; x: number; z: number; yaw: number };
/** A foot that stays exactly where it lands until it is lifted. */
function foot(list: Plant[], t: number, lift: number) {
  const roll = (deg: number, x: number, z: number, yaw: number) => {
    const s = Math.sin((deg * Math.PI) / 180), y = (yaw * Math.PI) / 180, back = 0.15 * (1 - Math.cos((deg * Math.PI) / 180));
    return { at: V(x - Math.sin(y) * back, ANKLE + 0.15 * s, z - Math.cos(y) * back), q: turn(yaw, deg) };
  };
  let i = 0;
  while (i < list.length - 1 && list[i + 1].t0 <= t) i++;
  const p = list[i], next = list[i + 1];
  if (t <= p.t1 || !next) {
    const u = next ? smoothstep(t, p.t0 + (p.t1 - p.t0) * 0.55, p.t1) : 0;
    return roll(48 * u * Math.min(1, lift / 0.12), p.x, p.z, p.yaw);
  }
  const u = (t - p.t1) / (next.t0 - p.t1), e = u * u * (3 - 2 * u), from = roll(48 * Math.min(1, lift / 0.12), p.x, p.z, p.yaw);
  const to = V(next.x, ANKLE, next.z), at = from.at.lerp(to, e);
  at.y += lift * Math.sin(Math.PI * Math.pow(u, 0.8));
  return { at, q: turn(p.yaw + (next.yaw - p.yaw) * e, lerp(48 * Math.min(1, lift / 0.12), 0, smoothstep(u, 0.1, 0.75)) - 16 * Math.sin(Math.PI * u) * u * Math.min(1, lift / 0.15)) };
}
type Gait = { at: T.Vector3; yaw: number; distance: number; speed: number; lookAt?: T.Vector3; carry?: boolean };
/** Walk or run. Phase follows distance covered, so feet never slide. */
export function gait(g: Gait): Pose {
  const run = smoothstep(g.speed, 1.8, 4.2), L = lerp(1.42, 1.25 + g.speed * 0.32, run), stance = lerp(0.6, 0.36, run), swing = 1 - stance;
  const phase = (((g.distance / L) % 1) + 1) % 1, move = smoothstep(g.speed, 0.05, 0.6), q = turn(g.yaw), f = V(0, 0, -1).applyQuaternion(q), r = V(1).applyQuaternion(q);
  const feet = [0, 1].map((i) => {
    const p = (phase + i * 0.5) % 1, side = (i ? 1 : -1) * lerp(0.115, 0.07, run) * lerp(1.15, 1, move);
    let along: number, y = 0, tip = 0;
    if (p < stance) {
      along = L * (stance / 2 - p);
      tip = smoothstep(p / stance, 0.6, 1) * lerp(28, 46, run);
      along += 0.15 * (1 - Math.cos((tip * Math.PI) / 180));
    } else {
      const u = (p - stance) / swing, e = u * u * (3 - 2 * u);
      along = lerp(-L * stance * 0.5, L * stance * 0.5, e);
      y = Math.sin(Math.PI * Math.pow(u, lerp(0.8, 0.62, run))) * lerp(0.09, 0.36, run);
      tip = lerp(lerp(28, 46, run), -14, smoothstep(u, 0.05, 0.8)) + run * 34 * Math.sin(Math.PI * u) * (1 - u);
    }
    return { at: g.at.clone().addScaledVector(f, along * move).addScaledVector(r, side).setY(ANKLE + (y + 0.15 * Math.max(0, Math.sin((tip * Math.PI) / 180))) * move), q: turn(g.yaw + (i ? -6 : 6), tip * move) };
  });
  const s = Math.sin(phase * 2 * Math.PI), bob = Math.cos(phase * 4 * Math.PI + 0.5) * lerp(0.016, 0.035, run) * move;
  const pelvis = g.at.clone().addScaledVector(f, 0.03 * run).setY(HIP - lerp(0.012, 0.055, run) + bob).addScaledVector(r, -s * 0.018 * move);
  const hip = turn(g.yaw + s * lerp(5, 9, run) * move, lerp(2, 9, run), -s * 2.5 * move), chest = turn(g.yaw - s * lerp(7, 15, run) * move, lerp(3, 14, run), s * 1.5 * move);
  const top = pelvis.clone().add(V(0, 0.46, -0.02).applyQuaternion(chest));
  const hands = [0, 1].map((i) => {
    const sw = (i ? -s : s) * move, x = i ? 1 : -1;
    const local = V(x * lerp(0.27, 0.23 - 0.05 * sw, run), lerp(-0.5 + 0.03 * Math.abs(sw), -0.27 + 0.2 * sw, run), lerp(-0.07 - 0.2 * sw, -0.12 - 0.3 * sw, run));
    return { at: top.clone().add(local.applyQuaternion(chest)), pole: V(x * 0.35, -0.3, 1).applyQuaternion(chest), curl: lerp(0.35, 0.75, run) };
  });
  const eye = pelvis.clone().setY(1.62), head = g.lookAt ? look(eye, g.lookAt) : turn(g.yaw, 0);
  return { pelvis, hip, chest, head: limitHead(chest, head), feet, hands };
}
function limitHead(chest: T.Quaternion, head: T.Quaternion, limit = 72) {
  const a = (chest.angleTo(head) * 180) / Math.PI;
  return a > limit ? chest.clone().slerp(head, limit / a) : head;
}
export function blend(a: Pose, b: Pose, u: number): Pose {
  if (u <= 0) return a;
  if (u >= 1) return b;
  const q = (x: T.Quaternion, y: T.Quaternion) => x.clone().slerp(y, u), v = (x: T.Vector3, y: T.Vector3) => x.clone().lerp(y, u);
  return {
    pelvis: v(a.pelvis, b.pelvis), hip: q(a.hip, b.hip), chest: q(a.chest, b.chest), head: q(a.head, b.head),
    feet: a.feet.map((f, i) => ({ at: v(f.at, b.feet[i].at), q: q(f.q, b.feet[i].q) })),
    hands: a.hands.map((h, i) => ({ at: v(h.at, b.hands[i].at), pole: v(h.pole, b.hands[i].pole), curl: lerp(h.curl, b.hands[i].curl, u), q: h.q && b.hands[i].q ? q(h.q, b.hands[i].q!) : u > 0.5 ? b.hands[i].q : h.q })),
  };
}
/** Standing, crouching, bending or squatting on two planted feet. */
export function stand(at: T.Vector3, yaw: number, o: { low?: number; lean?: number; wide?: number; lookAt?: T.Vector3; hands?: [T.Vector3, T.Vector3]; curl?: number; sway?: number; heels?: number } = {}): Pose {
  const { low = 0, lean = 3, wide = 0.15, sway = 0 } = o, q = turn(yaw), r = V(1).applyQuaternion(q), f = V(0, 0, -1).applyQuaternion(q);
  const pelvis = at.clone().setY(HIP - 0.015 - low).addScaledVector(r, sway * 0.02).addScaledVector(f, -low * 0.35), hip = turn(yaw, lean * 0.55), chest = turn(yaw, lean);
  const top = pelvis.clone().add(V(0, 0.46, 0).applyQuaternion(chest)), ready: [T.Vector3, T.Vector3] = o.hands ?? [V(-0.27, -0.5, -0.08), V(0.27, -0.5, -0.08)];
  return {
    pelvis, hip, chest, head: limitHead(chest, o.lookAt ? look(pelvis.clone().setY(pelvis.y + 0.65), o.lookAt) : turn(yaw)),
    feet: [0, 1].map((i) => ({ at: at.clone().addScaledVector(r, (i ? 1 : -1) * wide).setY(ANKLE + 0.15 * Math.sin(((o.heels ?? 0) * Math.PI) / 180)), q: turn(yaw + (i ? -14 : 14), o.heels ?? 0) })),
    hands: [0, 1].map((i) => ({ at: top.clone().add(ready[i].clone().applyQuaternion(q)), pole: V((i ? 1 : -1) * 0.7, -0.4, 0.8).applyQuaternion(q), curl: o.curl ?? 0.3 })),
  };
}
/** World target for both hands on an existing pose. */
export function handsTo(p: Pose, at: T.Vector3, amount: number, gap = 0.07) {
  const r = V(1).applyQuaternion(p.chest);
  p.hands.forEach((h, i) => {
    h.at.lerp(at.clone().addScaledVector(r, (i ? 1 : -1) * gap), amount);
    h.curl = lerp(h.curl, 0.35, amount);
    if (amount > 0.5) h.q = undefined;
  });
  return p;
}

// ---------------------------------------------------------------- batting
export type Swing = { family: string; power: number; angle: number; played: boolean; lofted: boolean };
export type BatPose = { top: T.Vector3; down: T.Vector3; face: T.Vector3 };
const SWEET = 0.63, CROSS = /Hook|cut|Cut|weep|Switch/, LOW = /weep|Scoop/, SQUARE = /cut|Cut|Reverse|Switch/;
const STANCE: Key = [-9, -0.2, 0.86, 9.02, 0.16, -0.93, 0.33];
/** Authored right-handed: x is toward off, z toward the keeper. Hands then blade direction. */
function strokeKeys(s: Swing, ball: T.Vector3, load: number): Key[] {
  const cross = CROSS.test(s.family), low = LOW.test(s.family), glance = s.family === "Glance", w = s.power;
  if (s.family === "Leave") // hands high, bat out of the way
    return [[load, ...STANCE.slice(1)] as Key, [-0.2, -0.16, 1.2, 9.2, 0.1, 0.85, 0.5], [0, -0.2, 1.42, 9.12, 0.25, 0.92, 0.3], [0.3, -0.2, 1.42, 9.12, 0.25, 0.92, 0.3], [0.6, -0.2, 1.1, 9.1, 0.2, 0.4, 0.6]];
  if (s.family === "Defence")
    return [[load, ...STANCE.slice(1)] as Key, [-0.22, -0.18, 0.98, 9.16, 0.1, -0.45, 0.88], [-0.07, -0.12, 0.92, 8.86, 0.04, -0.9, 0.42], [0, 0, 0, 0, 0.02, -0.97, 0.22], [0.1, -0.1, 0.9, 8.5, 0.02, -0.97, 0.18], [0.5, -0.12, 0.9, 8.52, 0.02, -0.98, 0.16]];
  if (s.family === "Scoop") // under the ball and up over the shoulder
    return [[load, ...STANCE.slice(1)] as Key, [-0.2, -0.1, 0.8, 9.0, 0.15, -0.72, -0.1], [-0.07, -0.08, 0.72, 8.92, 0.2, -0.62, -0.72], [0, 0, 0, 0, 0.16, -0.42, -0.9], [0.09, -0.1, 0.92, 8.72, 0.05, 0.45, -0.88], [0.2, -0.16, 1.16, 8.82, -0.12, 0.95, -0.2], [0.45, -0.22, 1.2, 8.95, -0.2, 0.85, 0.5]];
  if (s.family === "Helicopter") // whipped through, then round over the head
    return [[load, ...STANCE.slice(1)] as Key, [-0.2, -0.14, 1.12, 9.32, 0.1, 0.62, 0.78], [-0.08, -0.12, 0.96, 9.05, 0.08, -0.3, 0.95], [0, 0, 0, 0, 0.04, -0.98, 0.05], [0.07, -0.12, 0.98, 8.42, -0.06, -0.35, -0.94], [0.15, -0.16, 1.3, 8.42, -0.22, 0.7, -0.68], [0.25, -0.2, 1.62, 8.66, -0.1, 0.72, 0.68], [0.36, -0.18, 1.66, 8.78, 0.5, 0.1, 0.86], [0.55, -0.2, 1.52, 8.8, 0.86, 0.3, 0.2]];
  if (cross) {
    const cut = SQUARE.test(s.family), high = s.family === "Uppercut" || s.family === "Slog sweep" ? 0.42 : 0, short = s.family === "Late cut" ? 0.45 : 0;
    return [
      [load, ...STANCE.slice(1)] as Key,
      [-0.17, -0.12, low ? 0.95 : 1.3, 9.26, -0.05, 0.72, 0.68],
      [-0.07, -0.12, low ? 0.8 : 1.12, 9.0, 0.55, 0.12, 0.82],
      [0, 0, 0, 0, cut ? 0.93 : 0.97, -0.24, cut ? 0.26 : -0.05],
      [0.08, cut ? 0.12 : -0.08, (low ? 0.78 : 1.12) + high * 0.2, 8.5, cut ? 0.72 + short * 0.3 : 0.2, 0.06 + high, -0.8 + short * 0.6],
      [0.2, -0.3 + short * 0.5, (low ? 1.0 : 1.35) + high * 0.4 - short * 0.4, 8.56, cut ? 0.05 + short * 1.3 : -0.8, 0.35 + high - short * 0.5, cut ? -0.93 + short * 0.9 : -0.45],
      [0.42, -0.5 + short * 0.7, (low ? 1.15 : 1.48) + high * 0.3 - short * 0.6, 8.8, -0.7 + short * 2.4, 0.45 + high * 0.5 - short, 0.5 - short * 1.4],
    ];
  }
  const k = glance ? 0.3 : lerp(0.42, 1, w);
  return [
    [load, ...STANCE.slice(1)] as Key,
    [-0.2, -0.14, lerp(1.0, 1.24, w), 9.3, 0.08, lerp(0.35, 0.86, w), lerp(0.93, 0.5, w)],
    [-0.09, -0.11, lerp(0.94, 1.06, w), 9.06, 0.06, -0.12, 0.99],
    [-0.04, -0.09, 0.95, 8.85, 0.04, -0.72, 0.68],
    [0, 0, 0, 0, 0.03, -0.97, s.lofted ? -0.05 : 0.14],
    [0.07, -0.1, lerp(0.95, 1.08, k), 8.42, 0.04, lerp(-0.86, -0.42, k), lerp(-0.5, -0.9, k)],
    [0.16, -0.14, lerp(1.02, 1.42, k), 8.36, lerp(0.05, -0.02, k), lerp(-0.6, 0.55, k), lerp(-0.8, -0.83, k)],
    [0.3, lerp(-0.16, -0.32, k), lerp(1.06, 1.62, k), lerp(8.42, 8.62, k), lerp(0.05, -0.3, k), lerp(-0.42, 0.92, k), lerp(-0.9, 0.25, k)],
    [0.52, lerp(-0.18, -0.46, k), lerp(1.04, 1.58, k), lerp(8.5, 8.78, k), lerp(0.05, -0.42, k), lerp(-0.5, 0.28, k), lerp(-0.86, 0.86, k)],
  ];
}
/** `t` is seconds from the ideal contact. Returned in right-handed space. */
export function batting(rig: Rig, t: number, load: number, ball: T.Vector3, watch: T.Vector3, s: Swing, idle: number): { pose: Pose; bat: BatPose } {
  const swinging = s.played, w = s.power, low = LOW.test(s.family), cross = CROSS.test(s.family), back = /Hook|cut|Cut|Glance|Leave/.test(s.family);
  const tt = swinging ? t : Math.min(t, -0.2), keys = strokeKeys(s, ball, load);
  const hit = keys.find((k) => k[0] === 0)!, down0 = vec(hit, 4).normalize(), aim = clamp(s.angle, -1.15, 1.15) * (cross || /Leave|Scoop|Defence/.test(s.family) ? 0 : 1);
  const face0 = s.family === "Scoop" ? V(0, 0.9, -0.42).addScaledVector(down0, -V(0, 0.9, -0.42).dot(down0)).normalize() : cross ? V(0, 0.05, -1).addScaledVector(down0, -V(0, 0.05, -1).dot(down0)).normalize() : V(0, 0, -1).addScaledVector(down0, down0.z).normalize();
  const grip = ball.clone().addScaledVector(down0, -SWEET).addScaledVector(face0, -0.062);
  if (s.family !== "Leave") [hit[1], hit[2], hit[3]] = [grip.x, grip.y, grip.z];
  // Everything near contact travels with the ball's line and height.
  for (const k of keys) if (s.family !== "Leave" && k !== hit && k[0] > -0.15 && k[0] < 0.12) { const n = 1 - Math.abs(k[0]) / 0.15; k[1] += (grip.x + 0.02) * n; k[2] += clamp(grip.y - 0.95, -0.35, 0.4) * n * 0.7; }
  const m = track(keys, tt), top = vec(m), down = vec(m, 3).normalize(), turnBy = new T.Quaternion().setFromAxisAngle(V(0, 1), -aim * smoothstep(tt, -0.03, 0.16));
  if (tt > -0.03) { top.sub(ball).applyQuaternion(turnBy).add(ball); down.applyQuaternion(turnBy); }
  const tap = t < load ? Math.max(0, Math.sin(idle * 5.2)) ** 6 * 0.05 : 0;
  top.y += tap;
  // Body
  const drive = !back && !low, g = smoothstep(tt, -0.3, 0), after = smoothstep(tt, 0, 0.32) * (swinging ? 1 : 0), leg = clamp(ball.x, -0.35, 0.35), L = load;
  const front: Plant[] = [{ t0: -99, t1: L + 0.02, x: -0.42, z: 8.92, yaw: -82 }, { t0: Math.min(-0.13, L + 0.24), t1: 99, x: low ? -0.18 : (back ? -0.42 : -0.34) + leg * 0.55, z: low ? 8.36 : back ? 8.94 : 8.5, yaw: cross ? -58 : -48 }];
  const rear: Plant[] = [{ t0: -99, t1: back ? L + 0.04 : 99, x: -0.42, z: 9.27, yaw: -92 }];
  if (back) rear.push({ t0: L + 0.24, t1: 99, x: -0.36 + leg * 0.3, z: 9.42, yaw: -88 });
  const l = foot(front, t, 0.075), r = foot(rear, t, 0.06), heel = after * (drive ? 46 : 26) * w + (low ? 58 * g : 0);
  if (heel > 0.5) { const y = lerp(-92, -58, after); r.q = turn(y, heel); r.at.y += 0.15 * Math.sin((heel * Math.PI) / 180); r.at.z -= 0.03 * after; }
  const breathe = Math.sin(idle * 1.7) * 0.004;
  const px = -0.4 + leg * 0.4 * g + (cross ? -0.12 * g : 0), pz = lerp(9.1, drive ? 8.86 : low ? 8.9 : 9.16, g) - after * (drive ? 0.12 * w : 0.02);
  const pelvis = V(px, HIP - 0.09 + breathe - (low ? 0.4 : drive ? 0.055 : 0.02) * g + after * w * (low ? 0 : 0.055), pz);
  const hipYaw = track([[L, -84], [-0.16, -88], [0, cross ? -38 : -56], [0.18, lerp(-50, -12, w)], [0.5, lerp(-52, 4, w)]], tt)[0], chestYaw = track([[L, -80], [-0.17, lerp(-90, -104, w)], [0, cross ? -34 : -62], [0.16, lerp(-52, -6, w)], [0.5, lerp(-50, 34, w)]], tt)[0];
  const lean = track([[L, 25], [-0.17, 22], [0, 30 + clamp(0.9 - ball.y, -0.6, 0.6) * 16], [0.22, lerp(24, 4, w)], [0.5, lerp(20, 0, w)]], tt)[0], roll = track([[L, -3], [-0.17, 3], [0, drive ? -9 : 2], [0.3, lerp(-4, 9, w)]], tt)[0];
  const hip = turn(hipYaw, lean * 0.45, roll * 0.5), chest = turn(chestYaw, lean, roll);
  const eye = pelvis.clone().add(V(0, 0.62, -0.05)), head = limitHead(chest, look(eye, watch), 88);
  const pose: Pose = { pelvis, hip, chest, head, feet: [l, r], hands: [] };
  // Keep the grip inside both arms' reach by moving the body near contact and the bat elsewhere.
  const place = () => {
    const neck = pelvis.clone().add(V(0, 0.095, -0.03).applyQuaternion(hip)).add(V(0, 0.36, 0.03).applyQuaternion(chest));
    return [-1, 1].map((x) => neck.clone().add(V(x * 0.2, -0.01, -0.03).applyQuaternion(chest)));
  };
  const near = s.family === "Leave" ? 0 : Math.exp(-((tt / 0.05) ** 2)), up = down.clone().negate(), holds = [0.05, 0.155];
  for (let n = 0; n < 8; n++) {
    const sh = place();
    for (const i of [0, 1]) {
      const point = top.clone().addScaledVector(down, holds[i] - 0.05), gapV = point.clone().sub(sh[i]), far = gapV.length() - 0.565;
      if (far > 0) { gapV.normalize(); pelvis.addScaledVector(gapV, far * near * 0.8); pelvis.y = Math.min(pelvis.y, HIP + 0.02); top.addScaledVector(gapV, -far * (1 - near)); }
      if (far < -0.36) top.addScaledVector(gapV.normalize(), (-0.36 - far) * (1 - near));
    }
  }
  const sh = place();
  pose.hands = [0, 1].map((i) => {
    const point = top.clone().addScaledVector(down, holds[i] - 0.05), h = rig.grip(i, point, up, point.clone().sub(sh[i]).normalize().add(V(0.25, 0, 0).applyQuaternion(turn(chestYaw + 90)))) ;
    return { at: h.at, q: h.q, curl: 1, pole: i ? V(-0.2, -0.75, 0.75).applyQuaternion(turn(chestYaw + 90)) : V(0.35, -0.15, -1).applyQuaternion(turn(chestYaw + 90)) };
  });
  const sideFace = track([[L, 0.35, 0.2, -1], [-0.2, 0.9, 0.2, -0.5], [-0.06, 0.4, 0.3, -1], [0, face0.x, face0.y, face0.z], [0.12, 0.1, 0.8, -0.8], [0.3, 0.9, 0.35, -0.2], [0.52, 0.95, 0.1, 0.1]], tt);
  const face = vec(sideFace);
  if (tt > -0.03) face.applyQuaternion(turnBy);
  face.addScaledVector(down, -face.dot(down)).normalize();
  return { pose, bat: { top, down, face } };
}
/** Bat raised to the crowd. */
export function salute(rig: Rig, at: T.Vector3, yaw: number, t: number, watch: T.Vector3): { pose: Pose; bat: BatPose } {
  const u = smoothstep(t, 0.1, 0.8), p = stand(at, yaw, { lean: 1, wide: 0.17, lookAt: watch, sway: Math.sin(t * 2) });
  const q = turn(yaw), sh = p.pelvis.clone().add(V(0.2, 0.47, 0).applyQuaternion(q)), top = sh.clone().add(V(0.2, lerp(-0.35, 0.44 + Math.sin(t * 5) * 0.02, u), -0.18).applyQuaternion(q));
  const down = V(0.1, lerp(-1, 1, u), -0.25 - Math.sin(u * Math.PI)).normalize().applyQuaternion(q), h = rig.grip(1, top, down.clone().negate(), top.clone().sub(sh));
  p.hands[1] = { at: h.at, q: h.q, curl: 1, pole: V(1, -0.2, 0.3).applyQuaternion(q) };
  p.hands[0].at.copy(p.pelvis).add(V(-0.3, lerp(-0.02, 0.62, smoothstep(t, 0.5, 1)), -0.22).applyQuaternion(q));
  p.hands[0].curl = 1;
  return { pose: p, bat: { top, down, face: V(1, 0, 0).applyQuaternion(q) } };
}
/** Running or walking with the bat in the right hand. */
export function carry(rig: Rig, g: Gait): { pose: Pose; bat: BatPose } {
  const p = gait(g), q = turn(g.yaw), run = smoothstep(g.speed, 1.8, 4), sh = p.pelvis.clone().add(V(0.2, 0.47, 0).applyQuaternion(q)), top = p.hands[1].at.clone().lerp(sh.clone().add(V(0.1, -0.5, -0.12).applyQuaternion(q)), 0.6);
  const down = V(0.12, lerp(-1, -0.42, run), lerp(-0.22, -0.95, run)).normalize().applyQuaternion(q), h = rig.grip(1, top, down.clone().negate(), top.clone().sub(sh));
  p.hands[1] = { at: h.at, q: h.q, curl: 1, pole: V(0.5, -0.2, 1).applyQuaternion(q) };
  return { pose: p, bat: { top, down, face: V(1, 0, 0).applyQuaternion(q) } };
}

// ---------------------------------------------------------------- bowling
/** Right-arm action, running toward -Z in its own space, popping crease at z = 0. `t` is seconds from release. */
export function bowling(t: number, o: { spin: boolean; wrist: boolean; hand: T.Vector3; style: number; lane: number; watch: T.Vector3 }): { pose: Pose; ball: T.Vector3 } {
  const { spin, lane } = o, v = spin ? 2.7 : 5.3 + o.style * 0.12, step = spin ? 0.95 : 1.52, j = spin ? 0.62 : 1;
  // Forward distance of the hips from the popping crease.
  const s = (x: number) => track([[-3, -1.02 * j - 0.9 - v * 2.5], [-0.5, -1.02 * j - 0.9 * j], [-0.28, -0.98 * j - 0.02], [-0.1, -0.42 * j], [0, -0.16 * j], [0.16, 0.24 * j], [0.4, 0.82 * j], [0.8, 1.65 * j], [1.4, 2.5 * j], [2.2, 2.9 * j]], x)[0];
  const back = -1.18 * j, front = -0.02, L: Plant[] = [], R: Plant[] = [];
  const x0 = -lane, side = (z: number) => x0 * lerp(1.5, 1, clamp((z + 9) / 7, 0, 1));
  const takeoff = back - 1.45 * j, gap = step / v;
  for (let n = 7; n >= 1; n--) { const at = -0.545 - n * gap, z = takeoff - n * step; (n % 2 ? R : L).push({ t0: at - 0.065, t1: at + 0.065, x: -side(z) + (n % 2 ? 0.07 : -0.07), z: -z, yaw: 0 }); }
  L.push({ t0: -0.6, t1: -0.48, x: -side(takeoff) - 0.05, z: -takeoff, yaw: 0 });
  R.push({ t0: -0.285, t1: -0.04, x: -x0 + 0.02, z: -back, yaw: -72 });
  L.push({ t0: -0.1, t1: 0.27, x: -x0 - 0.07, z: -front, yaw: -14 });
  const off = spin ? 0.05 : 0.22;
  R.push({ t0: 0.36, t1: 0.58, x: -x0 - 0.05 - off, z: -(front + 1.0 * j), yaw: 12 });
  L.push({ t0: 0.68, t1: 0.92, x: -x0 - 0.2 - off * 2, z: -(front + 1.85 * j), yaw: 14 });
  R.push({ t0: 1.05, t1: 1.4, x: -x0 - 0.05 - off * 2.6, z: -(front + 2.5 * j), yaw: 6 });
  L.push({ t0: 1.6, t1: 99, x: -x0 - 0.3 - off * 2.8, z: -(front + 2.75 * j), yaw: 8 });
  const legs = [foot(L, t, t < -0.5 ? 0.3 : t < -0.1 ? 0.34 : 0.2), foot(R, t, t < -0.3 ? 0.36 : t < 0.36 && t > -0.04 ? 0.42 : 0.24)];
  const cyc = Math.sin(((t + 0.545) / (2 * gap)) * 2 * Math.PI + Math.PI / 2), run = 1 - smoothstep(t, -0.62, -0.46);
  const z = s(t), hop = (spin ? 0.05 : 0.16) * Math.sin(Math.PI * clamp((t + 0.5) / 0.22, 0, 1));
  const xh = lerp(-side(z), -x0, smoothstep(t, -0.8, -0.3)) - off * 2.6 * smoothstep(t, 0.15, 1.2);
  const h = track([[-0.62, HIP - 0.07], [-0.28, HIP - 0.06], [-0.1, HIP - 0.1], [0, HIP - 0.075], [0.18, HIP - 0.13], [0.45, HIP - 0.16], [0.9, HIP - 0.07], [1.6, HIP - 0.02]], t)[0];
  const pelvis = V(xh, h + hop + run * 0.03 * Math.cos(((t + 0.545) / gap) * 2 * Math.PI), -z);
  const a = track([ // hip yaw, chest yaw, lean, roll
    [-0.66, 0, 0, 9, 0], [-0.42, -34, -52, -2, -4], [-0.28, -58, -82, -9, 3], [-0.1, -34, -62, -4, 15], [0, 0, -4, 16, 27], [0.1, 20, 30, 42, 18], [0.24, 32, 52, spin ? 38 : 60, 6], [0.5, 14, 24, spin ? 24 : 44, 0], [1, 6, 4, 16, 0], [1.6, 0, 0, 5, 0],
  ], t);
  const hip = turn(a[0] + cyc * 8 * run, a[2] * 0.4, a[3] * 0.35), chest = turn(a[1] - cyc * 14 * run, a[2], a[3]), top = pelvis.clone().add(V(0, 0.095, -0.03).applyQuaternion(hip)).add(V(0, 0.36, 0.03).applyQuaternion(chest));
  const sh = [-1, 1].map((x) => top.clone().add(V(x * 0.2, 0, -0.02).applyQuaternion(chest)));
  // Bowling arm: angle over the top, 0 is vertical, negative is still behind.
  const arm = track([[-0.42, -205], [-0.28, -188], [-0.17, -140], [-0.1, -98], [-0.045, -48], [0, 6], [0.05, 62], [0.12, 118], [0.24, 164], [0.42, 178]], t)[0] * (Math.PI / 180);
  const across = track([[-0.3, 0.1], [-0.08, 0.13], [0, 0.03], [0.1, -0.14], [0.24, -0.4], [0.45, -0.34]], t)[0] + (o.wrist ? 0.1 : 0) * Math.exp(-((t / 0.1) ** 2)), reach = track([[-0.3, 0.44], [-0.1, 0.55], [0.12, 0.55], [0.3, 0.48], [0.6, 0.4]], t)[0];
  const swing = sh[1].clone().add(V(across, Math.cos(arm) * reach, -Math.sin(arm) * reach));
  const yaw = turn(0), pump = (i: number) => { const w = (i ? -1 : 1) * cyc; return top.clone().add(V((i ? 1 : -1) * 0.22, -0.26 + 0.2 * w, -0.12 - 0.3 * w).applyQuaternion(yaw)); };
  const chin = top.clone().add(V(0.12, 0.02, -0.26)), tuck = track([[-0.62, 0], [-0.5, 1], [-0.42, 1], [-0.3, 0]], t)[0], gone = smoothstep(t, 0.55, 1.1);
  const right = pump(1).lerp(chin, tuck).lerp(swing, smoothstep(t, -0.42, -0.28)).lerp(top.clone().add(V(0.27, -0.45, -0.1)), gone);
  const fingers = (at: T.Vector3) => at.clone().add(at.clone().sub(sh[1]).normalize().multiplyScalar(0.125));
  const pin = Math.exp(-((t / 0.028) ** 2));
  if (pin > 0.002) { const fix = o.hand.clone().sub(fingers(right)); right.addScaledVector(fix, pin); if (t < 0.1) { pelvis.x += fix.x * pin * 0.6; } }
  const lead = track([[-0.62, -0.2, -0.2, -0.3], [-0.42, -0.02, 0.18, -0.42], [-0.28, 0.0, 0.5, -0.24], [-0.1, -0.02, 0.2, -0.5], [0, -0.12, -0.24, -0.12], [0.12, -0.2, -0.3, 0.26], [0.3, -0.26, 0.02, 0.42], [0.7, -0.2, -0.4, 0]], t);
  const left = pump(0).lerp(sh[0].clone().add(vec(lead)), smoothstep(t, -0.62, -0.44)).lerp(top.clone().add(V(-0.27, -0.45, -0.1)), gone);
  const pose: Pose = {
    pelvis, hip, chest, head: limitHead(chest, look(pelvis.clone().add(V(0, 0.62, 0)), o.watch), 86), feet: legs,
    hands: [{ at: left, pole: V(-0.6, -0.5, 0.7), curl: 0.6 }, { at: right, pole: t > -0.36 && t < 0.3 ? V(0.8, 0.1, 0.5) : V(0.5, -0.4, 0.9), curl: 0.55 }],
  };
  return { pose, ball: fingers(right) };
}
/** Umpire signals, seen from the front. */
export function signal(at: T.Vector3, yaw: number, t: number, what: string, watch: T.Vector3): Pose {
  const u = smoothstep(t, 0, 0.35), p = stand(at, yaw, { lookAt: watch, lean: 1 }), q = turn(yaw), top = p.pelvis.clone().add(V(0, 0.46, 0));
  const put = (i: number, x: number, y: number, z: number) => { p.hands[i].at.lerp(top.clone().add(V(x, y, z).applyQuaternion(q)), u); p.hands[i].pole.set((i ? 1 : -1), -0.2, 0.2).applyQuaternion(q); p.hands[i].curl = 0.1; };
  if (what === "Six") { put(0, -0.16, 0.56, -0.06); put(1, 0.16, 0.56, -0.06); }
  else if (what === "Four") put(1, 0.12 + Math.sin(t * 7) * 0.34, 0.02 + Math.cos(t * 14) * 0.03, -0.42);
  else if (what === "Wide") { put(0, -0.72, 0.02, 0); put(1, 0.72, 0.02, 0); }
  else if (what === "No ball") put(1, 0.74, 0.02, 0);
  else if (what === "Out") { put(1, 0.2, 0.5, -0.2); p.hands[1].curl = 0.8; }
  else { put(0, 0.04, -0.52, 0.2); put(1, -0.04, -0.52, 0.2); }
  return p;
}

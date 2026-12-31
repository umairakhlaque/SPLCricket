import * as T from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { runPosition } from "./controls";
import type { Assets } from "./assets";
import { ground, lampShadows, type Mood } from "./stadium";
import { Rig, V, turn, mirror, look, type Pose } from "./rig";
import { gait, stand, blend, handsTo, batting, bowling, salute, carry, signal, type BatPose } from "./motion";
import { makeBat, makeBall, makeWicket, makeTrail, makeBursts } from "./props";
import { shotFamily, predict, timeAt, release, arrival, bounceTime, flight, stations, formation, resolve, random, type Delivery, type Shot } from "./physics/match";
const { clamp, lerp, smoothstep } = T.MathUtils;
export const cameras = ["Batting Pro", "Helmet", "Bowler", "Spidercam", "Stump", "Ultra-Low Pitch", "Split End Review", "Batting Broadcast", "Ball Follow"];
export const qualities = ["Low", "Medium", "High"];
export type Cast = { home: string; away: string; homeSecond?: string; awaySecond?: string; pitch: string; night: boolean };
type Event = ReturnType<typeof resolve>;
/** Everything on screen is a function of the delivery and the time, so live play and replays always agree. */
export function view(canvas: HTMLCanvasElement, assets: Assets, cast: Cast) {
  const { home, away, night } = cast;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = night ? 1.02 : 0.82;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 1, 0.04, 420);
  const park = ground(scene, renderer, assets, night, home, away, cast.pitch);
  // ---- finishing passes
  const target = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }), composer = new EffectComposer(renderer, target);
  const bloom = new UnrealBloomPass(new T.Vector2(4, 4), night ? 0.34 : 0.1, 0.55, night ? 1.05 : 1.3);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, night: { value: night ? 1 : 0 } },
    vertexShader: "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `varying vec2 v;uniform sampler2D tDiffuse;uniform float night;void main(){vec3 c=texture2D(tDiffuse,v).rgb;float l=dot(c,vec3(.299,.587,.114));
      vec3 cool=vec3(.90,1.,1.10),warm=vec3(1.07,1.01,.92);c*=mix(vec3(1.),mix(cool,warm,smoothstep(.12,.75,l)),.35+.3*night);c=mix(vec3(l),c,1.10);
      c=mix(c,c*c*(3.-2.*c),.28);vec2 q=v-.5;c*=1.-dot(q,q)*.42;gl_FragColor=vec4(c,1.);}`,
  });
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(grade);
  // ---- people
  const hs = cast.homeSecond ?? "#ffb35c", as = cast.awaySecond ?? "#ffd9a0", rigs: Rig[] = [];
  const make = (o: Partial<Rig["style"]> & { face: number; name: string; number: number }, batting: boolean) => {
    const r = new Rig(assets, { kit: batting ? home : away, second: batting ? hs : as, batting, height: 0.965 + (o.number % 6) * 0.014, ...o });
    scene.add(r.root);
    rigs.push(r);
    return r;
  };
  let batter = make({ face: 0, name: "SPL", number: 1 }, true), partner = make({ face: 1, name: "SPL", number: 2 }, true);
  let bowler = make({ face: 2, name: "SPL", number: 9 }, false);
  const keeper = make({ face: 5, name: "Keeper", number: 6, keeper: true }, false);
  const field = stations.map((_, i) => make({ face: (i * 5 + 3) % 6, name: "SPL", number: 11 + i * 7 }, false));
  const umpires = [3, 1].map((face) => make({ face, name: "", number: 0, umpire: true, height: 0.98 }, false));
  const shadows = lampShadows(scene, rigs.length, night);
  const faceOf = (n: number, name: string) => (n * 7 + name.length * 3 + (name.charCodeAt(name.length - 1) || 0)) % 6;
  /** Same look every time a player appears. */
  function recast(rig: Rig, name: string, number: number, batting: boolean) {
    if (rig.style.name === name && rig.style.number === number) return rig;
    scene.remove(rig.root);
    rig.dispose();
    const next = make({ face: faceOf(number, name), name, number }, batting);
    rigs.pop();
    rigs[rigs.indexOf(rig)] = next;
    return next;
  }
  const bat = makeBat(assets), spare = makeBat(assets), ball = makeBall(), wickets = [makeWicket(10.06), makeWicket(-10.06)], trail = makeTrail(scene), bursts = makeBursts(scene);
  scene.add(bat.group, spare.group, ball, ...wickets.map((w) => w.group));
  const flat = (o: T.Mesh, order: number) => { o.rotation.x = -Math.PI / 2; o.renderOrder = order; scene.add(o); return o; };
  const basic = (o: T.MeshBasicMaterialParameters) => new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide, ...o });
  const ballShade = flat(new T.Mesh(new T.CircleGeometry(0.07, 20), basic({ color: 0x000000, opacity: 0.5 })), 3);
  const marker = flat(new T.Mesh(new T.RingGeometry(0.165, 0.225, 48), basic({ color: new T.Color(1.5, 0.95, 0.16), opacity: 0.95 })), 4) as T.Mesh<T.RingGeometry, T.MeshBasicMaterial>;
  const centre = flat(new T.Mesh(new T.CircleGeometry(0.17, 40), basic({ color: new T.Color(1.35, 0.8, 0.12), opacity: 0.5 })), 4) as T.Mesh<T.CircleGeometry, T.MeshBasicMaterial>;
  // ---- shot fan: the aimed sector, and a ray through every real gap in the field
  const FAN = 27, paintFan = (w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement("canvas"); c.width = w; c.height = h; paint(c.getContext("2d")!); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const floorMap = paintFan(1024, 1024, (g) => { const f = g.createRadialGradient(512, 512, 30, 512, 512, 508); f.addColorStop(0, "rgba(60,235,190,0)"); f.addColorStop(0.35, "rgba(60,235,190,.16)"); f.addColorStop(0.97, "rgba(60,235,190,.30)"); f.addColorStop(0.985, "rgba(150,255,225,.75)"); f.addColorStop(1, "rgba(60,235,190,0)"); g.fillStyle = f; g.beginPath(); g.arc(512, 512, 510, 0, 7); g.fill(); });
  const wedgeMap = paintFan(512, 1024, (g) => { const f = g.createLinearGradient(0, 1024, 0, 0); f.addColorStop(0, "rgba(70,255,205,.0)"); f.addColorStop(0.16, "rgba(70,255,205,.62)"); f.addColorStop(1, "rgba(70,255,205,.42)"); g.fillStyle = f; g.beginPath(); g.moveTo(256, 1024); g.arc(256, 1024, 1016, -Math.PI / 2 - 0.13, -Math.PI / 2 + 0.13); g.closePath(); g.fill(); g.strokeStyle = "rgba(190,255,235,.95)"; g.lineWidth = 9; g.beginPath(); g.moveTo(256, 960); g.lineTo(256, 96); g.stroke(); g.fillStyle = "#dcfff4"; g.beginPath(); g.moveTo(256, 28); g.lineTo(302, 138); g.lineTo(256, 112); g.lineTo(210, 138); g.fill(); });
  const rayMap = paintFan(64, 1024, (g) => { const f = g.createLinearGradient(0, 1024, 0, 0); f.addColorStop(0, "rgba(220,255,245,0)"); f.addColorStop(0.3, "rgba(220,255,245,.6)"); f.addColorStop(1, "rgba(220,255,245,.9)"); g.strokeStyle = f; g.lineWidth = 7; g.beginPath(); g.moveTo(32, 1024); g.lineTo(32, 40); g.stroke(); g.lineWidth = 9; g.beginPath(); g.moveTo(10, 62); g.lineTo(32, 14); g.lineTo(54, 62); g.stroke(); });
  const fan = new T.Group(), fanMat = (map: T.Texture) => basic({ map });
  const disc = new T.Mesh(new T.PlaneGeometry(FAN * 2, FAN * 2), fanMat(floorMap)), wedge = new T.Mesh(new T.PlaneGeometry(FAN / 2, FAN).translate(0, FAN / 2, 0), fanMat(wedgeMap));
  const rayGeo = new T.PlaneGeometry(1.5, FAN).translate(0, FAN / 2, 0), rayMat = fanMat(rayMap), rays = Array.from({ length: 7 }, () => new T.Mesh(rayGeo, rayMat));
  disc.renderOrder = 1; wedge.renderOrder = 2; rays.forEach((m) => (m.renderOrder = 2));
  fan.add(disc, wedge, ...rays);
  fan.rotation.x = -Math.PI / 2;
  fan.position.set(0, 0.028, 8.35);
  scene.add(fan);
  let gapKey = "";
  /** Rays point where no fielder stands within about 13 degrees. */
  function gaps(d: Delivery) {
    const key = (d.preset ?? "") + !!d.left;
    if (key === gapKey) return;
    gapKey = key;
    const a = formation(d.preset, d.left).map(([x, z]) => Math.atan2(x, 8.35 - z)).sort((p, q) => p - q), list = a.map((v, i) => { const n = i + 1 < a.length ? a[i + 1] : a[0] + 2 * Math.PI; return { mid: (v + n) / 2, size: n - v }; }).filter((g) => g.size > 0.46).sort((p, q) => q.size - p.size);
    rays.forEach((m, i) => { m.visible = !!list[i]; if (list[i]) m.rotation.z = -list[i].mid; });
  }
  const track = new T.InstancedMesh(new T.SphereGeometry(0.036, 10, 8), new T.MeshBasicMaterial({ color: 0xff3d5a, toneMapped: false }), 110);
  track.frustumCulled = false;
  scene.add(track);
  const trophy = new T.Group(), gold = new T.MeshStandardMaterial({ color: 0xffc861, metalness: 1, roughness: 0.2 });
  const cup = new T.Mesh(new T.LatheGeometry([[0.001, 0.3], [0.17, 0.3], [0.16, 0.35], [0.05, 0.42], [0.04, 0.55], [0.08, 0.62], [0.2, 0.78], [0.25, 1], [0.27, 1.12], [0.25, 1.12], [0.22, 1], [0.001, 0.8]].map(([x, y]) => new T.Vector2(x, y)), 48), gold);
  const plinth = new T.Mesh(new T.CylinderGeometry(0.34, 0.4, 0.3, 48), new T.MeshStandardMaterial({ color: 0x0b1a33, roughness: 0.3 }));
  plinth.position.y = 0.15;
  trophy.add(cup, plinth);
  for (const s of [-1, 1]) { const h = new T.Mesh(new T.TorusGeometry(0.15, 0.018, 10, 40, Math.PI * 1.2), gold); h.position.set(s * 0.27, 0.93, 0); h.rotation.z = s > 0 ? -1.8 : 1.3; trophy.add(h); }
  scene.add(trophy);
  const mood: Mood = { cheer: 0, time: 0, tension: 0 }, dummy = new T.Object3D(), begun = performance.now();
  let size = "", active = -1;

  // The outcome is needed a moment early to shape the swing. Work it out once per change, not once per frame.
  let seenKey = "", seen: Event | null = null;
  function foresee(d: Delivery, s: Shot) {
    const key = [d.seed, d.line, d.length, d.power, d.foot, d.eye, s.kind, s.angle, s.timing, s.loft].join();
    if (key !== seenKey) { seenKey = key; seen = resolve(d, s); }
    return seen!;
  }
  function draw(d: Delivery, time: number, event: Event | null, index: number, quality: number, debug = false, aim?: number, phase = "", play: Shot | null = null, clock = (performance.now() - begun) / 1000) {
    const at = arrival(d), delta = Math.abs(time - at) < 1e-9 ? 0 : time - at, contact = flight(d, at), side = d.leftArm ? -1 : 1, hand = d.left ? -1 : 1;
    const walk = phase === "WALK_OUT", over = phase === "MATCH_END", review = phase === "APPEAL_AND_DRS" && index === 6, replay = phase === "REPLAY_AND_TELEMETRY";
    const known = event ?? (play && time > release ? foresee(d, play) : null), end = event ? (d.pickup ?? event.end) : 0;
    batter = recast(batter, d.name ?? "SPL", d.number ?? 1, true);
    partner = recast(partner, d.partnerName ?? "SPL", d.partnerNumber ?? 2, true);
    bowler = recast(bowler, d.bowlerName ?? "SPL", d.bowlerNumber ?? 9, false);
    trophy.visible = over;
    // ---- where the ball is
    const origin = flight(d, release), out = event && ["Bowled", "Caught", "LBW", "Run out"].includes(event.result);
    const throwDelay = 0.42, thrown = !!event && d.pickup !== undefined && delta > d.pickup, keeperZ = d.spin ? 11.3 : 14.4;
    const through = (t: number) => {
      // Past the bat the ball keeps its line to the keeper, or into the stumps.
      const post = timeAt(d, 10.06) - at, hitStumps = known?.result === "Bowled" || (known && known.missed && Math.abs(flight(d, at + post).x) < 0.15 && flight(d, at + post).y < 0.75 && known.bailFrame), limit = timeAt(d, keeperZ - 0.42) - at;
      if (hitStumps && t > post) { const q = flight(d, at + post), s = t - post; return V(q.x + s * 1.1 * Math.exp(-s), Math.max(0.036, q.y * Math.max(0, 1 - s * 1.5) + 0.3 * Math.abs(Math.sin(s * 5)) * Math.exp(-s * 3)), 10.12 + 2.4 * (1 - Math.exp(-s * 1.8))); }
      const p = flight(d, at + Math.min(t, limit));
      return V(p.x, Math.max(0.036, p.y), p.z);
    };
    const path = (t: number): T.Vector3 => {
      if (!event) return V(0, 0, 0);
      if (event.missed) return event.result === "LBW" || (event.path(0.1).z === event.path(0).z) ? V(event.contact.x - 0.12 * Math.min(1, t * 3), Math.max(0.036, event.contact.y - 4.9 * t * t), 8.6 - Math.min(0.7, t * 1.5)) : through(t);
      const p = event.path(Math.min(t, d.pickup ?? event.end)), k = t - event.end, sixer = event.result === "Six" || event.result === "Four";
      if (sixer && k > 0) { const q = event.path(event.end), b = event.path(event.end - 0.02), vel = V((q.x - b.x) / 0.02, (q.y - b.y) / 0.02, (q.z - b.z) / 0.02), r = Math.hypot(q.x, q.z), stop = 74.5 + Math.max(0, q.y) * 0.55; let u = Math.min(k, 3); const horizontal = Math.hypot(vel.x, vel.z); u = Math.min(u, (stop - r) / Math.max(4, horizontal)); if (event.result === "Four") u = Math.min(u, 2.9 / horizontal); return V(q.x + vel.x * u, Math.max(event.result === "Four" ? 0.036 : 1.9, q.y + vel.y * u - 4.905 * u * u), q.z + vel.z * u); }
      return V(p.x, Math.max(0.036, p.y), p.z);
    };
    let p: T.Vector3, held: Rig | null = null;
    if (time < release) p = V();
    else if (!event) { const q = flight(d, time); p = V(q.x, q.y, q.z); }
    else if (thrown) {
      const stop = path(d.pickup!), to = d.throwEnd ?? 10.06, total = 0.38 + Math.hypot(stop.x, stop.z - to) / (18 + (d.field?.armStrength ?? 75) * 0.18), k = clamp((delta - d.pickup! - throwDelay) / Math.max(0.1, total - throwDelay), 0, 1);
      p = k > 0 ? V(stop.x * (1 - k), 1.75 * (1 - k) + Math.sin(Math.PI * k) * (1.2 + stop.length() * 0.05) + 0.85 * k, stop.z + (to - stop.z) * k) : stop;
      if (k <= 0) held = event.fielder === 9 ? keeper : (field[event.fielder] ?? null);
    } else p = path(delta);
    const watch = time < release ? V(-0.4 * side, 1.9, lerp(-17, -9.2, clamp(time / release, 0, 1))) : p.clone();
    // ---- bowler
    const world = (q: Pose, o: T.Vector3): Pose => { const t = new T.Quaternion().setFromAxisAngle(V(0, 1), Math.PI), v = (a: T.Vector3) => a.clone().applyQuaternion(t).add(o), r = (a: T.Quaternion) => t.clone().multiply(a), n = (a: T.Vector3) => a.clone().applyQuaternion(t); return { pelvis: v(q.pelvis), hip: r(q.hip), chest: r(q.chest), head: r(q.head), feet: q.feet.map((f) => ({ at: v(f.at), q: r(f.q) })), hands: q.hands.map((h) => ({ at: v(h.at), pole: n(h.pole), curl: h.curl, q: h.q && r(h.q) })) }; };
    const crease = V(0, 0, -8.84), local = (a: T.Vector3) => { const r = V(-(a.x - crease.x), a.y, -(a.z - crease.z)); if (d.leftArm) r.x *= -1; return r; };
    const lane = d.around ? 0.72 : -0.36, style = (d.bowlerNumber ?? 9) % 3, wrist = d.style === "Left wrist spin" || d.style === "Leg spin";
    const act = bowling(walk ? -1.6 : time - release, { spin: !!d.spin, wrist, style, lane: lane, hand: local(V(origin.x, origin.y, origin.z)), watch: local(time < release + 0.3 ? V(0, 1, 9) : watch) });
    let bowl = world(d.leftArm ? mirror(act.pose) : act.pose, crease);
    const held0 = act.ball.clone();
    if (d.leftArm) held0.x *= -1;
    if (time < release) { p = V(-held0.x, held0.y, -held0.z + crease.z); }
    // ---- batter
    const lofted = !!play && (play.loft || play.kind === "D" || play.kind === "K"), power = !play ? 0.5 : ({ D: 1, K: 1, S: 0.72, J: 0.66, A: 0.42, B: 0.12, X: 0.1 } as Record<string, number>)[play.kind] ?? 0.6;
    const family = known && !known.missed && !known.edge ? known.family : shotFamily(d, play?.angle ?? aim ?? 0, play?.kind, play?.loft), load = release - at + (d.spin ? 0.05 : 0) - 0.06;
    const flip = (a: T.Vector3) => (hand < 0 ? V(-a.x, a.y, a.z) : a.clone()), meet = flip(V(contact.x, contact.y, contact.z)), bt = time - at;
    if (known?.missed) meet.x += meet.x > 0 ? -0.13 : 0.13;
    meet.x = clamp(meet.x, -0.55, 0.85);
    meet.y = clamp(meet.y, 0.12, 1.6);
    const early = play?.timing ?? 0, slip = known && known.missed ? early : early * (1 - smoothstep(bt, -0.14, -0.03));
    const angle = known && !known.missed && !known.edge ? known.direction : (play?.angle ?? 0), power2 = /Glance/.test(family) ? 0.3 : power;
    const stroke = batting(batter, bt - slip, Math.max(load, -0.62), meet, flip(watch), { family, power: power2, angle: angle * hand, played: !!play && (known?.played !== false || play.kind === "X"), lofted }, clock);
    let bp = hand < 0 ? mirror(stroke.pose) : stroke.pose, bb: BatPose = hand < 0 ? { top: flip(stroke.bat.top), down: flip(stroke.bat.down), face: flip(stroke.bat.face) } : stroke.bat, partnerPose: Pose, partnerBat: BatPose;
    const big = !!event && (event.result === "Six" || event.result === "Four"), done = event ? delta - event.end : -1, party = big && done > -0.35;
    const seconds = 3.2 - (d.bat?.runningSpeed ?? 75) * 0.012, running = !!event && !event.missed && ((d.runner?.length ?? 0) > 0 || (d.runsCalled ?? 0) > 0) && delta > 0;
    const px = 1.75 * -side, start = { at: V(px, 0, -8.75), yaw: 180 };
    if (running) {
      const progress = d.runner ? runPosition(d.runner, delta, seconds) : Math.min(d.runsCalled ?? 0, Math.max(0, delta - 0.25) / seconds), before = d.runner ? runPosition(d.runner, Math.max(0, delta - 0.02), seconds) : Math.max(0, progress - 0.02 / seconds);
      const moving = Math.abs(progress - before) > 1e-5, back = progress < before, lap = Math.floor(Math.min(progress, 2.9999)), odd = lap % 2 === 1, share = progress % 1 === 0 && progress > 0 ? 1 : progress % 1, speed = moving ? 17.5 / seconds : 0, eye = path(Math.min(delta, end));
      const runner = (rig: Rig, x: number, first: boolean) => { const north = (first !== odd) !== back, z = first !== odd ? lerp(8.65, -8.85, share) : lerp(-8.65, 8.85, share); return carry(rig, { at: V(x, 0, z), yaw: north ? 0 : 180, distance: progress * 17.5 + (first ? 0 : 0.7), speed, lookAt: eye }); };
      const w = smoothstep(delta, 0.12, 0.5), a = runner(batter, -1.35 * hand, true), b = runner(partner, 1.75 * hand, false);
      if (w < 1) { bp = blend(bp, a.pose, w); bb = { top: bb.top.clone().lerp(a.bat.top, w), down: bb.down.clone().lerp(a.bat.down, w).normalize(), face: bb.face.clone().lerp(a.bat.face, w).normalize() }; } else { bp = a.pose; bb = a.bat; }
      partnerPose = b.pose; partnerBat = b.bat;
      if (w < 1) { const idle = carry(partner, { ...start, distance: 0, speed: 0, lookAt: watch }); partnerPose = blend(idle.pose, b.pose, w); partnerBat = { top: idle.bat.top.lerp(b.bat.top, w), down: idle.bat.down.lerp(b.bat.down, w).normalize(), face: b.bat.face }; }
    } else {
      const creep = time > 0.7 && !walk ? smoothstep(time, 0.9, release + 0.25) * 1.5 : 0, b = carry(partner, { at: V(1.75 * hand, 0, -8.7 + creep), yaw: 180, distance: creep, speed: creep > 0 && creep < 1.5 ? 1.7 : 0, lookAt: watch });
      partnerPose = b.pose; partnerBat = b.bat;
      if (party) { const s = salute(batter, V(-0.42 * hand, 0, 8.72), 180 - 156 * hand * 0 + (hand > 0 ? -150 : 150), done + 0.1, V(-6 * hand, 7, -30)), w = smoothstep(done, -0.35, 0.45); bp = blend(bp, s.pose, w); bb = { top: bb.top.clone().lerp(s.bat.top, w), down: bb.down.clone().lerp(s.bat.down, w).normalize(), face: bb.face.clone().lerp(s.bat.face, w).normalize() }; if (w > 0) { const g = batter.grip(1, bb.top, bb.down.clone().negate(), bb.top.clone().sub(bp.pelvis.clone().setY(1.42))); bp.hands[1] = { ...bp.hands[1], at: g.at, q: g.q, curl: 1 }; } }
      else if (out && !event!.missed && delta > event!.end + 0.3) bp.head = look(bp.pelvis.clone().setY(1.6), V(0, 0.4, 6));
    }
    // ---- fielders
    const base = event?.positions ?? formation(d.preset, d.left), stop = event ? path(end) : V(), wicket = !!out && delta > event!.end + 0.12;
    const joy = (q: V3, yaw: number, t: number, k: number) => { const hop = Math.abs(Math.sin(t * 6 + k * 2)), s = stand(q, yaw, { lean: -2, lookAt: V(0, 1.8, 5), hands: [V(-0.3 - 0.1 * hop, 0.42 + 0.1 * hop, -0.12), V(0.3 + 0.1 * hop, 0.44 + 0.08 * hop, -0.14)], curl: 0.9 }); const y = hop * 0.13 * smoothstep(t, 0, 0.4); s.pelvis.y += y; s.hands.forEach((h) => (h.at.y += y)); s.feet.forEach((f) => { f.at.y += y; f.q = f.q.clone().multiply(turn(0, hop * 22)); }); return s; };
    field.forEach((rig, i) => {
      const [bx, bz] = base[i], home0 = V(bx, 0, bz), face = (a: T.Vector3, b: T.Vector3) => (Math.atan2(-(b.x - a.x), -(b.z - a.z)) * 180) / Math.PI, bats = V(0, 0, 9), yaw0 = face(home0, bats), f0 = V(0, 0, -1).applyQuaternion(turn(yaw0));
      if (!event || delta <= 0.12 || event.missed) {
        const inn = Math.min(time, release - 0.1), go = walk || time === 0 ? 0 : inn * 1.25, start0 = home0.clone().addScaledVector(f0, go - 1.875), w = gait({ at: start0, yaw: yaw0, distance: go, speed: time > 0 && time < release - 0.1 ? 1.25 : 0, lookAt: watch });
        const set = stand(start0, yaw0, { low: 0.17, lean: 34, wide: 0.27, lookAt: watch, hands: [V(-0.17, -0.42, -0.3), V(0.17, -0.42, -0.3)] });
        let q = blend(w, set, smoothstep(time, release - 0.2, release + 0.1) * (1 - smoothstep(delta, 0.5, 1)));
        if (wicket) q = blend(q, joy(start0, yaw0, done, i), smoothstep(done, 0.12, 0.6));
        return rig.pose(q);
      }
      const from = home0.clone().addScaledVector(f0, (release - 0.1) * 1.25 - 1.875), chase = event.fielder === i, T0 = 0.22, react = delta - T0;
      if (chase) {
        const goal = V(stop.x, 0, stop.z), away0 = from.clone().sub(goal), dist = away0.length(), dir = dist > 0.1 ? away0.normalize() : V(0, 0, -1), stand0 = goal.clone().addScaledVector(dir, stop.y > 1 ? 0.28 : 0.42), travel = Math.max(0.05, end - T0 - 0.12), full = from.distanceTo(stand0);
        const u = clamp(react / travel, 0, 1), ramp = 0.28, c = u < ramp ? (u * u) / (2 * ramp) : u > 0.82 ? 1 - ramp / 2 - 0.09 - (1 - u) ** 2 / 0.36 : u - ramp / 2, whole = 1 - ramp / 2 - 0.09, s = clamp(c / whole, 0, 1), here = from.clone().lerp(stand0, s), heading = face(from, stand0), to = face(here, V(path(Math.min(delta, end)).x, 0, path(Math.min(delta, end)).z));
        const speed = u > 0 && u < 1 ? (full / travel) * (u < ramp ? u / ramp : u > 0.82 ? (1 - u) / 0.18 : 1) * 1.15 : 0, runs = gait({ at: here, yaw: full > 0.6 ? heading : to, distance: s * full, speed: Math.min(8.5, speed), lookAt: p });
        const dive = d.diveAt !== undefined && time >= d.diveAt, high = stop.y > 1, ready = blend(runs, stand(here, full > 0.6 ? heading : to, high ? { lean: -4, wide: 0.22, lookAt: p } : { low: clamp(0.52 - stop.y * 0.3, 0.1, 0.5), lean: clamp(78 - stop.y * 50, 10, 78), wide: 0.24, lookAt: p }), smoothstep(delta, end - 0.32, end - 0.02));
        const arrive = smoothstep(delta, end - 0.3, end - 0.01), after = delta - end;
        let q = handsTo(ready, delta < end ? path(Math.min(end, delta + 0.02)).lerp(stop, 0.75) : stop, arrive);
        if (dive) { const k = smoothstep(time, d.diveAt!, d.diveAt! + 0.3); q.pelvis.y = lerp(q.pelvis.y, 0.3, k); q.chest.slerp(turn(heading, 82), k); q.hip.slerp(turn(heading, 80), k); }
        if (after > 0 && d.pickup !== undefined) {
          const aimAt = V(0, 0, d.throwEnd ?? 10), y1 = face(here, aimAt), wind = smoothstep(after, 0.05, 0.26), fling = smoothstep(after, 0.3, throwDelay), follow = smoothstep(after, throwDelay, 0.75), th = stand(here, y1, { low: 0.06, lean: lerp(-6, 26, fling) * (1 - follow * 0.6), wide: 0.3, lookAt: aimAt.setY(1) });
          th.chest = turn(y1 + lerp(-70, 38, fling) * (1 - follow * 0.7), lerp(-8, 24, fling) * (1 - follow * 0.6), 12 * (1 - follow)); const top = th.pelvis.clone().add(V(0, 0.46, 0).applyQuaternion(th.chest)), Q1 = turn(y1);
          th.hands[1].at = top.clone().add(V(lerp(0.42, 0.12, fling), lerp(0.24, 0.34, fling) - follow * 0.75, lerp(0.34, -0.42, fling) + follow * 0.1).applyQuaternion(Q1)); th.hands[1].pole = V(1, 0.2, 0.6).applyQuaternion(Q1); th.hands[0].at = top.clone().add(V(-0.25, lerp(0.05, -0.35, fling), lerp(-0.45, 0.1, fling)).applyQuaternion(Q1));
          q = blend(q, th, wind);
        } else if (after > 0 && event.result === "Caught") { q = blend(q, joy(here, face(here, V(0, 0, 0)), after, i), smoothstep(after, 0.3, 0.7)); held = rig; }
        return rig.pose(q);
      }
      // Everyone else closes in, backs up or covers the throw.
      const line = V(stop.x, 0, stop.z), near = from.distanceTo(line), max = Math.min(9, Math.max(0, near - 7)) * clamp(1.35 - near / 95, 0.12, 1), T1 = 0.3 + random(i + 3) * 0.25, k = clamp((delta - T1) / 2.1, 0, 1), s = k * k * (3 - 2 * k), dir = line.clone().sub(from).normalize(), here = from.clone().addScaledVector(dir, s * max), vel = k > 0 && k < 1 ? (max * 6 * k * (1 - k)) / 2.1 : 0;
      let q = gait({ at: here, yaw: max > 1 ? face(from, line) : face(here, V(p.x, 0, p.z)), distance: s * max, speed: vel, lookAt: p });
      if (delta < T1 + 0.1) q = blend(stand(from, yaw0, { low: 0.12, lean: 24, wide: 0.24, lookAt: p }), q, smoothstep(delta, 0.12, T1 + 0.1));
      if (wicket) q = blend(q, joy(here, face(here, V(0, 0, 0)), done, i), smoothstep(done, 0.15 + random(i) * 0.3, 0.8));
      else if (event.result === "Six" && delta > 1.2) q = blend(q, stand(here, face(here, V(p.x, 0, p.z)), { lean: 1, lookAt: p, hands: [V(-0.24, -0.38, -0.02), V(0.24, -0.38, -0.02)] }), smoothstep(delta, 1.2 + random(i), 2.4) * (k >= 1 ? 1 : 0));
      rig.pose(q);
    });
    // ---- keeper
    {
      const own = event?.fielder === 9 || (known?.missed ?? false), take = own && event ? path(event.missed ? 0.5 : end) : V(contact.x * 1.1, 0.75, keeperZ - 0.4), rise = smoothstep(time, release + 0.12, at), feet = V(take.x * 0.8 * smoothstep(time, release + 0.1, at + 0.2), 0, keeperZ);
      const collect = !!event && !event.missed && event.fielder !== 9 && d.pickup !== undefined, run = collect ? smoothstep(delta, 0.35, Math.max(1.3, end)) : 0, stumps = V(0.05, 0, 10.75), here = feet.clone().lerp(stumps, run), sp = run > 0 && run < 1 ? 3.2 : 0;
      const low = lerp(0.47, 0.2, rise) * (1 - run), base0 = stand(here, 0, { low, lean: lerp(38, 30, rise) * (1 - run * 0.7), wide: 0.29, heels: (1 - rise) * 24 * (1 - run), lookAt: watch, hands: [V(-0.09, -0.36, -0.36), V(0.09, -0.36, -0.36)], curl: 0.25 });
      let q = sp ? blend(base0, gait({ at: here, yaw: 0, distance: run * here.distanceTo(feet), speed: sp, lookAt: p }), smoothstep(run, 0, 0.1) * (1 - smoothstep(run, 0.85, 1))) : base0;
      if (own) q = handsTo(q, event ? (delta < 0.5 ? path(Math.min(delta, 0.5)).clone().setZ(keeperZ - 0.45) : take) : take, smoothstep(time, at - 0.1, at + 0.08), 0.045);
      else if (collect && delta > end + 0.4) q = handsTo(q, V(p.x * 0.3, Math.max(0.6, Math.min(1.4, p.y)), 10.3), smoothstep(delta, end + 0.4, end + 0.8), 0.05);
      if (wicket) q = blend(q, joy(here, 0, done, 4), smoothstep(done, 0.2, 0.7));
      keeper.pose(q);
      if (event && event.missed && event.result !== "Bowled" && event.result !== "LBW" && p.z > keeperZ - 0.6) held = keeper;
    }
    // ---- bowler's reaction
    if (time > release + 1.3) { const b = bowl.pelvis.clone().setY(0), y = (Math.atan2(-(p.x - b.x), -(p.z - b.z)) * 180) / Math.PI, w = smoothstep(time, release + 1.3, release + 2.1); let r = stand(b, 180, { lookAt: p, lean: 2, hands: big ? [V(-0.24, -0.36, -0.04), V(0.24, -0.36, -0.04)] : [V(-0.27, -0.5, -0.1), V(0.27, -0.5, -0.1)] }); void y; if (wicket) r = blend(r, joy(b, 180, done, 1), smoothstep(done, 0.05, 0.5)); bowl = blend(bowl, r, wicket ? Math.max(w, smoothstep(done, 0.05, 0.5)) : w); }
    else if (wicket) bowl = blend(bowl, joy(bowl.pelvis.clone().setY(0), 180, done, 1), smoothstep(done, 0.1, 0.6));
    // ---- umpires
    const verdict = event && done > 0.1 ? (event.noBall ? "No ball" : event.wide ? "Wide" : event.result === "LBW" || event.result === "Caught" ? "Out" : event.result) : "";
    umpires[0].pose(signal(V(0.05 * side + (time < release + 0.4 ? 0 : 0.5 * smoothstep(delta, 0.2, 1)), 0, -12.6), 180, done - 0.1, verdict, watch));
    umpires[1].pose(signal(V(-21 * hand, 0, 9.2), hand > 0 ? -90 : 90, done - 0.1, "", watch));
    if (walk) {
      const gate = time < 2.6, dist = gate ? 58 - 1.5 * time : Math.max(0, 5.4 - (time - 2.6) * 1.5), speed = dist > 0 ? 1.5 : 0, a = carry(batter, { at: V(dist - 0.42, 0, 9.05), yaw: 90, distance: -dist, speed, lookAt: gate ? V(dist - 30, 5, 0) : V(-6, 1.3, 2) });
      bp = a.pose; bb = a.bat;
      if (gate) { const b = carry(partner, { at: V(dist + 0.5, 0, 10.3), yaw: 90, distance: -dist + 0.6, speed, lookAt: V(dist - 20, 2, 6) }); partnerPose = b.pose; partnerBat = b.bat; }
    }
    batter.pose(bp); bat.set(bb); partner.pose(partnerPose); spare.set(partnerBat); bowler.pose(bowl);
    // ---- ball
    if (time < release && !walk) p = bowler.palm(d.leftArm ? 0 : 1).lerp(V(origin.x, origin.y, origin.z), smoothstep(time, release - 0.06, release));
    if (held) p = (held as Rig).palm(1).lerp((held as Rig).palm(0), held === keeper || delta < end + 0.05 ? 0.5 : 0);
    p.y = Math.max(0.036, p.y);
    ball.visible = ballShade.visible = !walk && !over;
    ball.position.copy(p);
    ball.rotation.set(time < release ? 0 : -time * (d.spin ? 42 : 30), 0.35 * (d.variation === 1 ? 1 : -1), Math.PI / 2 + (d.spin ? 0.5 : 0));
    ball.scale.setScalar(clamp(camera.position.distanceTo(p) * 0.042, 1, 4.6));
    ballShade.position.set(p.x, 0.016, p.z);
    ballShade.scale.setScalar(clamp(camera.position.distanceTo(p) * 0.03, 1, 3) * (1 + p.y * 0.12));
    (ballShade.material as T.MeshBasicMaterial).opacity = 0.55 / (1 + p.y * 1.4);
    const post0 = timeAt(d, 10.06) - at, stumpHit = event?.result === "Bowled" ? delta - (event.missed ? post0 : event.end) : event?.result === "Run out" && event.bailFrame != null ? time - event.bailFrame / 240 : -1;
    wickets[0].set(stumpHit, event?.result === "Bowled" ? 1 : 0.4, event ? (event.missed ? through(post0) : path(event.end)).x : 0);
    wickets[1].set(-1, 0, 0);
    // ---- guides
    const aiming = aim !== undefined;
    const fade = 1 - smoothstep(time, release - 0.3, release + 0.1);
    fan.visible = aiming && !replay && !walk && !event && fade > 0;
    if (fan.visible) { gaps(d); wedge.rotation.z = -aim!; (disc.material as T.MeshBasicMaterial).opacity = 0.6 * fade; (wedge.material as T.MeshBasicMaterial).opacity = 0.9 * fade; rayMat.opacity = 0.55 * fade; }
    // The marker is fixed when the bowler commits. Execution error moves the ball, never the marker.
    const spot = d.mark ?? predict(d), full = spot.full, aimed = d.mark ? !!d.revealed : time === 0 ? !aiming : time >= 0.42;
    marker.visible = centre.visible = aimed && !replay && !walk && !event && time < bounceTime(d) + 0.05;
    // Full toss: an upright hoop where the ball will arrive.
    const far = index === 2 ? 1.9 : 1.5;
    for (const m of [marker, centre]) { m.position.set(spot.x, full ? Math.max(0.24, spot.y) : 0.024, full ? 8.45 : spot.z); m.rotation.x = full ? 0 : -Math.PI / 2; m.scale.setScalar(far); m.material.color.setRGB(1.5, full ? 0.42 : 0.92, 0.14); }
    track.visible = review;
    if (review) { for (let i = 0; i < 110; i++) { const q = flight(d, release + ((at - release) * 1.083 * i) / 109); dummy.position.set(q.x, q.y, q.z); dummy.updateMatrix(); track.setMatrixAt(i, dummy.matrix); } track.instanceMatrix.needsUpdate = true; }
    bursts.start();
    if (time > release && !walk) { const b = flight(d, bounceTime(d)); if (!full) bursts.dust(V(b.x, 0.02, b.z), time - bounceTime(d), 46, new T.Color(night ? 0xb49a74 : 0xd8bd93), d.pitch === "Damp" || d.pitch === "Green" ? 0.45 : 0.85, d.seed % 97); }
    if (event && !event.missed) { bursts.dust(V(contact.x, contact.y, contact.z), delta, 14, new T.Color(0xf4ead2), 0.35, 5); if (event.firstGround < end) { const g = event.path(event.firstGround); bursts.dust(V(g.x, 0.02, g.z), delta - event.firstGround, 30, new T.Color(0x5c7f35), 0.8, 31); } }
    bursts.done();
    // ---- crowd and boards
    const goal = !event || walk ? (walk ? 0.5 : 0) : event.result === "Six" ? smoothstep(delta, 0.9, 2) : event.result === "Four" ? 0.85 * smoothstep(done, -0.5, 0.2) : wicket ? 0.95 : event.missed ? 0.1 : 0.2 * smoothstep(delta, 0, 0.4);
    mood.time = clock; mood.cheer = over ? 1 : goal; mood.tension = time > 0.6 && time < at ? 0.35 : 0.1;
    if (!event) park.say("SPL", "SOLIHULL PREMIER LEAGUE", "#0a5c60");
    else if (event.result === "Six" && done > -0.5) park.say("SIX!", Math.round(event.end > 0 ? distance(event) : 0) + " METRES", "#ff5a1f");
    else if (event.result === "Four" && done > -0.1) park.say("FOUR!", (d.name ?? "").toUpperCase(), "#0a8f84");
    else if (wicket) park.say("OUT!", (d.bowlerName ?? "").toUpperCase(), "#c3132f");
    else if (!big && !wicket) park.say("SPL", "SOLIHULL PREMIER LEAGUE", "#0a5c60");
    // ---- cameras
    const width = canvas.clientWidth, height = canvas.clientHeight, ratio = Math.min([0.75, 1.25, 2][quality], window.devicePixelRatio * [0.75, 1, 1][quality]);
    const key = width + "/" + height + "/" + ratio;
    if (key !== size) { size = key; renderer.setPixelRatio(ratio); renderer.setSize(width, height, false); composer.setPixelRatio(ratio); composer.setSize(width, height); }
    if (active !== quality) { active = quality; park.quality(quality); renderer.shadowMap.enabled = quality > 0; bloom.enabled = quality > 0; scene.traverse((o) => { if (o instanceof T.Mesh && !(o.material instanceof Array)) o.material.needsUpdate = true; }); }
    const everyone = rigs;
    function shoot(eye: T.Vector3, to: T.Vector3, fov: number, box?: [number, number, number, number]) {
      const [x, y, w, h] = box ?? [0, 0, width, height], tall = w / h < 0.8;
      camera.aspect = w / h;
      camera.fov = tall ? Math.min(72, fov * 1.5) : fov;
      if (!box && width <= 760) camera.setViewOffset(w, h, 0, h * 0.12, w, h); else camera.clearViewOffset();
      camera.position.copy(eye);
      camera.lookAt(to);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      park.tick(mood, camera);
      park.focus(to.distanceTo(eye) > 45 ? to : to.clone().lerp(V(0, 0, 4), index === 0 && !event ? 0.4 : 0), fov < 24 || to.distanceTo(eye) < 30 ? 17 : 26);
      everyone.forEach((r, i) => { const h0 = r.headAt(); r.detail(quality > 0 && h0.distanceTo(eye) * (fov / 40) < (quality > 1 ? 17 : 10)); shadows.set(i, h0.x, h0.z, clamp((h0.y - 0.7) / 0.95, 0.2, 1.3), [r.sole(0), r.sole(1)]); });
      trail.set((n) => { const t = time - n * 0.011; if (!event || event.missed || t <= at || delta > (d.pickup ?? event.end + 0.4) || held) return null; return path(t - at); }, eye);
      if (box || quality === 0) {
        renderer.setRenderTarget(null); renderer.setScissorTest(true); renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); renderer.render(scene, camera); renderer.setScissorTest(false); renderer.setViewport(0, 0, width, height);
      } else composer.render();
    }
    keeper.root.visible = !(index === 0 && !replay && (!event || delta < 0.35)) || walk;
    umpires[0].root.visible = !(index === 2 && (time < release + 0.6 || !event)) || replay;
    const slim = width / height < 0.8, pro = V((slim ? 0.35 : 0.92) * hand, 2.0, 13.3), proTo = V((slim ? -0.05 : 0.12) * hand, slim ? 1.1 : 1.3, 3);
    const head = batter.headAt(), heading = event && !event.missed ? V(Math.sin(event.direction), 0, -Math.cos(event.direction)) : V(0, 0, -1), reach = V(p.x - contact.x, 0, p.z - contact.z).length();
    /** Over the bowler's shoulder. It stops at release so the bowler follows through into the picture. */
    const lead = time < release ? lerp(-17, -9.2, clamp(time / release, 0, 1)) : -9.2, aside = d.leftArm ? 0.95 : -0.95, back = V(aside, 1.92, lead - 3.1), backTo = V(aside * 0.1, 1.45, 8.8);
    /** Rides up behind the shot with the crowd ahead of it. */
    const chase = (): [T.Vector3, T.Vector3, number] => {
      const lateral = V(heading.z, 0, -heading.x).multiplyScalar(3.2 * hand), eye = V(contact.x, 0, contact.z).addScaledVector(heading, Math.max(-9, reach * 0.52 - 9)).add(lateral).setY(3.2 + Math.min(9, reach * 0.12)), to = p.clone(); to.y = Math.max(0.8, p.y * 0.92);
      return [eye, to, lerp(42, 27, smoothstep(reach, 8, 55))];
    };
    if (over) shoot(V(1.3 * Math.sin(clock * 0.2), 1.1, 2.6), V(0, 0.75, 0), 34);
    else if (walk) { const near = time > 2.6; shoot(V(head.x - (near ? 2.6 : 3.1), near ? 1.35 : 1.25, near ? 7.5 : 7.6), V(head.x + 0.1, near ? 1.32 : 1.25, 9.1), near ? 34 : 36); }
    else if (review) { shoot(V(3, 0.8, 9.6), V(0, 0.4, 9), 40, [0, 0, width / 2, height]); shoot(V(0, 1.5, -13), V(0, 0.4, 9), 16, [width / 2, 0, width / 2, height]); }
    else if (replay) {
      if (time < release + 0.02) { const b = bowler.headAt(); shoot(V(b.x - 3.1 * hand, 0.75, b.z + 3.4), V(b.x, 1.18, b.z + 0.3), 34); }
      else if (!event || delta < 0.62 || event.missed) { const w = smoothstep(delta, -0.45, 0.5); shoot(V((2.9 - 0.5 * w) * hand, 0.62 + 0.25 * w, 5.9 - 0.3 * w), V(-0.12 * hand, 1.12, 8.95), 33); }
      else if (out && delta > end - 0.6) { const f = event.fielder === 9 ? keeper.headAt() : field[event.fielder]?.headAt() ?? head; shoot(V(f.x * 0.93 + 1.5, 1.5, f.z * 0.93 + 2), V(f.x, 1.25, f.z), 36); }
      else shoot(...chase());
    } else if (event && done > (big ? 0.35 : 0.3) && (big || wicket) && phase === "FIELDING_AND_RUNNING") {
      if (big) shoot(V(-0.4 * hand - 2.5 + done * 0.1, 1.28, 6.1), V(-0.38 * hand, 1.36, 8.75), 33);
      else { const f = event.result === "Bowled" || event.fielder < 0 ? bowler.headAt() : event.fielder === 9 ? keeper.headAt() : field[event.fielder].headAt(), n = V(f.x, 0, f.z - 4).normalize(); shoot(event.result === "Bowled" ? V(1.6, 1.3, f.z + 4.4) : V(f.x - n.x * 4.2 + 1, 1.6, f.z - n.z * 4.2), V(f.x, 1.3, f.z), 36); }
    } else if (event && !event.missed && delta > 0 && (index === 0 || index === 2 || index === 7)) {
      const [eye, to, fov] = chase(), w = smoothstep(delta, 0.05, 0.75), a = index === 2 ? back.clone() : index === 7 ? V(-4, 2.3, 13) : pro, b = index === 2 ? backTo.clone() : index === 7 ? V(0, 1, 7) : proTo;
      shoot(a.clone().lerp(eye, w), b.clone().lerp(to, smoothstep(delta, 0, 0.35)), lerp(index === 2 ? 42 : 41, fov, w));
    } else if (index === 1) shoot(V(head.x + 0.06 * hand, head.y + 0.08, head.z - 0.16), V(0, 0.9, 0), 58);
    else if (index === 2) { const z = smoothstep(time, 0, 0.7); shoot(V(0, 7.4, -15).lerp(back, z), V(0, 0.5, 4).lerp(backTo, z), lerp(30, 42, z)); }
    else if (index === 3) shoot(V(17, 13, 24), V(p.x * 0.3, 0, p.z * 0.3), 40);
    else if (index === 4) shoot(V(0.2, 0.8, 10.35), V(0, 0.75, -3), 46);
    else if (index === 5) shoot(V(1.7 * hand, 0.2, 5.2), V(-0.15 * hand, 0.98, 9), 42);
    else if (index === 7) shoot(V(-4, 2.3, 13), V(0, 1, 7), 40);
    else if (index === 8) shoot(p.clone().add(V(2.2, 1.6, 4.2)), p, 44);
    else shoot(pro, proTo, 41);
    if (running && phase === "FIELDING_AND_RUNNING" && !party) { const w = Math.min(width * 0.36, height * 0.6), h = w * 0.36; shoot(V(13, 3.6, 0), V(0, 0.7, 0), 34, [width * 0.018, height * (width <= 760 ? 0.66 : 0.6), w, h]); }
    void debug;
  }
  return {
    draw, renderer, scene, camera, rigs, ball,
    dispose() {
      for (const r of rigs) r.dispose();
      park.dispose(); shadows.dispose(); bloom.dispose(); target.dispose(); composer.dispose();
      for (const o of [bat.group, spare.group, ball, trophy, track, trail.mesh, marker, centre, ballShade, ...wickets.map((w) => w.group)]) o.traverse((m) => { if (m instanceof T.Mesh) { m.geometry.dispose(); (m.material as T.Material).dispose(); } });
      fan.traverse((m) => { if (m instanceof T.Mesh) { m.geometry.dispose(); (m.material as T.MeshBasicMaterial).map?.dispose(); (m.material as T.Material).dispose(); } });
      renderer.dispose();
    },
  };
}
type V3 = T.Vector3;
/** Carry of a six, measured on the simulated flight. */
export function distance(e: Event) { const p = e.path(e.firstGround); return Math.hypot(p.x - e.contact.x, p.z - e.contact.z); }

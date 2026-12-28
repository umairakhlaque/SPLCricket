import { runPosition } from "./controls";
import * as T from "three";
import { ground, player, part, shadow } from "./stadium";
import {
  shotFamily,
  release,
  arrival,
  flight,
  stations,
  formation,
  type Delivery,
  type resolve,
} from "./physics/match";
import wicket from "./wicket.json";
export const cameras = [
  "Batting Pro",
  "Helmet",
  "Bowler",
  "Spidercam",
  "Stump",
  "Ultra-Low Pitch",
  "Split End Review",
  "Batting Broadcast",
  "Ball Follow",
];
export const qualities = ["Low", "Medium", "High"];
export function view(
  canvas: HTMLCanvasElement,
  home: string,
  away: string,
  night: boolean,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(44, 1, 0.025, 230);
  const { crowd, grass, key } = ground(scene, night, home, away);
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const projection = new T.Group();
  scene.add(projection);
  const dots = new T.InstancedMesh(
    new T.SphereGeometry(0.055, 8, 6),
    new T.MeshBasicMaterial({ color: 0xffce32 }),
    100,
  );
  projection.add(dots);
  const sample = new T.Object3D();
  const posts = new T.ObjectLoader().parse(wicket);
  scene.add(posts);
  posts.position.z = 10.06;
  const other = posts.clone();
  other.position.z = -10.06;
  scene.add(other);
  const batter = player(scene, home, true),
    bowler = player(scene, away);
  const field = stations.map(() => player(scene, away));
  const keeper = player(scene, away);
  keeper.root.position.z = 13;
  const partner = player(scene, home, true);
  partner.root.position.set(1.9, 0, -9);
  partner.root.rotation.y = Math.PI;
  const people = [batter, bowler, keeper, partner, ...field];
  const shadows = people.map(() => shadow(scene, 0.36));
  const bat = new T.Group();
  scene.add(bat);
  part(bat, "#283041", 0, -0.13, 0, 0.036, 0.33, 0.036);
  part(bat, "#f5cf8a", 0, -0.565, 0, 0.108, 0.56, 0.058);
  part(bat, "#09436b", 0, -0.425, 0.031, 0.09, 0.17, 0.006);
  part(bat, "#5fe2ba", 0, -0.49, 0.035, 0.092, 0.026, 0.005);
  const ball = part(
    scene,
    "white",
    0,
    0,
    0,
    0.036,
    0.036,
    0.036,
    new T.SphereGeometry(1, 20, 14),
  );
  ball.material.emissive.set(0x999999);
  const seam = new T.Mesh(
    new T.TorusGeometry(0.036, 0.0018, 6, 28),
    new T.MeshBasicMaterial({ color: 0x933235 }),
  );
  ball.add(seam);
  const shade = shadow(scene, 0.092);
  const marker = new T.Mesh(
    new T.RingGeometry(0.21, 0.31, 40),
    new T.MeshBasicMaterial({ color: 0xffea55, side: T.DoubleSide }),
  );
  marker.rotation.x = -Math.PI / 2;
  scene.add(marker);
  const point = new T.Mesh(
    new T.CircleGeometry(0.071, 24),
    new T.MeshBasicMaterial({
      color: 0xffffff,
      side: T.DoubleSide,
      depthTest: false,
    }),
  );
  point.renderOrder = 7;
  marker.add(point);
  const outline = new T.Mesh(
    new T.RingGeometry(0.19, 0.347, 40),
    new T.MeshBasicMaterial({
      color: 0x071731,
      side: T.DoubleSide,
      depthTest: false,
    }),
  );
  outline.renderOrder = 3;
  marker.add(outline);
  const trail = Array.from({ length: 12 }, (_, i) => {
    const m = new T.Mesh(
      new T.SphereGeometry(0.045, 8, 6),
      new T.MeshBasicMaterial({
        color: 0xffffdb,
        transparent: true,
        opacity: 0.65 - i * 0.048,
        depthWrite: false,
      }),
    );
    scene.add(m);
    return m;
  });

  const dot = new T.Mesh(
    new T.SphereGeometry(0.012),
    new T.MeshBasicMaterial({ color: 0xff2299 }),
  );
  scene.add(dot);
  // One ground-aligned decal, tapered with a hollow point and distance marks.
  const guide=document.createElement("canvas")
  guide.width=256;guide.height=1024
  const ink=guide.getContext("2d")!
  const beam=ink.createLinearGradient(0,178,0,992)
  beam.addColorStop(0,"#55ffdf");beam.addColorStop(.45,"#45e0cb9e");beam.addColorStop(1,"#32ffc300")
  ink.lineJoin="round";ink.lineCap="round"
  ink.fillStyle=beam
  ink.fill(new Path2D("M78 178 L178 178 L135 1000 L121 1000Z"))
  ink.lineWidth=6;ink.strokeStyle=beam
  ink.stroke(new Path2D("M78 178L121 1000 M178 178L135 1000"))
  function tip(path:string,color:string){
   const shape=new Path2D(path)
   ink.lineWidth=17;ink.strokeStyle="#042036c9";ink.stroke(shape)
   ink.fillStyle=color;ink.fill(shape);ink.lineWidth=4;ink.strokeStyle="#edfffa";ink.stroke(shape)
  }
  tip("M128 18 L236 202 L128 144 L20 202 Z","#43ffd6")
  tip("M74 245 L128 205 L182 245 L182 277 L128 240 L74 277Z","#17cbb1")
  const texture=new T.CanvasTexture(guide)
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8
  const arrow=new T.Mesh(new T.PlaneGeometry(1.05,4.7),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}))
  arrow.rotation.x=-Math.PI/2;arrow.renderOrder=2;scene.add(arrow)
  const tracker = new T.Mesh(
    new T.RingGeometry(0.105, 0.131, 36),
    new T.MeshBasicMaterial({
      color: 0xffe653,
      depthTest: false,
      transparent: true,
      opacity: 0.88,
    }),
  );
  tracker.renderOrder = 5;
  scene.add(tracker);
  for (const obj of [...people.map((p) => p.root), bat, posts, other])
    obj.traverse((child) => {
      if (child instanceof T.Mesh) child.castShadow = true;
    });
  const trophy = new T.Group();
  scene.add(trophy);
  part(trophy, "#0d2448", 0, 0.16, 0, 2, 0.32, 1.3);
  part(
    trophy,
    "#d69930",
    0,
    0.49,
    0,
    0.19,
    0.35,
    0.19,
    new T.CylinderGeometry(1, 0.55, 1, 32),
  );
  part(
    trophy,
    "#fff2cd",
    0,
    1.01,
    0,
    0.36,
    0.72,
    0.36,
    new T.CylinderGeometry(1, 0.36, 1, 36),
  );
  for (const side of [-1, 1])
    part(
      trophy,
      "#efb54a",
      side * 0.35,
      1.05,
      0,
      1,
      1,
      1,
      new T.TorusGeometry(0.18, 0.035, 8, 32),
    );
  function draw(
    d: Delivery,
    time: number,
    event: ReturnType<typeof resolve> | null,
    index: number,
    quality: number,
    debug = false,
    aim?: number,
    phase = "",
  ) {
    trophy.visible = phase === "MATCH_END";
    renderer.shadowMap.enabled = quality > 0;
    grass.material.roughness = 0.96 - (d.dewFactor ?? 0.5) * 0.1;
    const review = phase === "APPEAL_AND_DRS" && index === 6;
    projection.visible = review;
    if (review)
      for (let i = 0; i < 100; i++) {
        const position = flight(
          d,
          release + ((arrival(d) - release) * 1.083 * i) / 99,
        );
        sample.position.set(position.x, position.y, position.z);
        sample.updateMatrix();
        dots.setMatrixAt(i, sample.matrix);
      }
    if (review) dots.instanceMatrix.needsUpdate = true;
    crowd.position.y = review
      ? 0
      : event && event.runs >= 4 && time > event.at
        ? 0.32 * Math.abs(Math.sin(time * 11))
        : time > 1
          ? 0.08 * Math.sin(time * 7)
          : 0;
    keeper.root.visible = index !== 0 || event?.fielder === 9;
    const width = canvas.clientWidth,
      height = canvas.clientHeight,
      ratio = [0.67, 1, Math.min(2, window.devicePixelRatio)][quality];
    if (
      canvas.width !== Math.floor(width * ratio) ||
      canvas.height !== Math.floor(height * ratio)
    ) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
    }
    const at = arrival(d),
      delta = Math.abs(time - at) < 1e-9 ? 0 : time - at;
    const contact = flight(d, at);
    const run = phase === "WALK_OUT" ? 0 : Math.min(time, release);
    const wrist = d.style === "Left wrist spin" || d.style === "Leg spin";
    const side = d.leftArm ? -1 : 1,
      arm = d.leftArm ? 0 : 1;
    const follow = T.MathUtils.clamp(time - release, 0, 0.87);
    const pace = d.spin
      ? wrist
        ? 3.15
        : 2.65
      : 4.7 + (d.bowl?.paceRating ?? 75) * 0.004;
    const cadence = d.spin ? 1.85 : 2.35 + ((d.bowlerNumber ?? 9) % 4) * 0.08;
    const stride = Math.sin((run - release) * cadence * 2 * Math.PI);
    const gather = T.MathUtils.smoothstep(run, 1.05, 1.45);
    bowler.identify(d.bowlerName ?? "SPL", d.bowlerNumber ?? 9);
    partner.identify(d.partnerName ?? "SPL", d.partnerNumber ?? 2);
    bowler.root.position.set(
      side * ((d.around ? 0.74 : -0.26) + 0.045 * stride * (1 - gather)),
      (d.spin ? 0.055 : 0.14) *
        Math.sin(Math.PI * T.MathUtils.clamp((run - 1.24) / 0.36, 0, 1)) +
        0.036 * Math.abs(stride) * (1 - gather),
      -9 + pace * (run - release) + 4 * follow - 2.3 * follow ** 2,
    );
    bowler.root.rotation.set(
      -0.08 * (1 - gather) - 0.21 * Math.sin(follow * 3.6),
      Math.PI +
        side * (0.16 * stride * (1 - gather) + 0.35 * Math.sin(follow * 3.6)),
      0,
    );
    bowler.reach(
      1 - arm,
      new T.Vector3(
        -side * 0.26,
        1.1 + 0.18 * stride + 0.66 * Math.sin(gather * Math.PI),
        -0.29 + 0.23 * stride,
      ),
    );
    // The bowler faces +Z. Local +Z cancels forward motion during stance.
    bowler.legs.forEach((leg, i) => {
      const phase =
        (10 +
          (run - release) * cadence +
          ((4 * follow - 2.3 * follow ** 2) * cadence) / pace +
          i * 0.5 +
          0.23) %
        1;
      const planted = phase < 0.46;
      const recovery = (phase - 0.46) / 0.54;
      const offset = planted
        ? (phase - 0.23) * 2
        : 0.46 * Math.cos(Math.PI * recovery);
      const lift = planted ? 0 : 0.25 * Math.sin(Math.PI * recovery);
      bowler.step(
        i,
        (offset * pace) / (2 * cadence),
        lift * (d.spin ? 0.52 : 1),
      );
    });
    const angle = T.MathUtils.clamp(
      (time - release) * (d.spin ? 7 : 9 + ((d.bowlerNumber ?? 9) % 3)),
      -2.4,
      2.8,
    );
    const hand = new T.Vector3(
      0.24 * side,
      1.05 - 0.16 * stride,
      -0.32 - 0.19 * stride,
    ).lerp(
      new T.Vector3(
        (0.24 + (wrist ? 0.12 : d.spin ? -0.08 : 0) * Math.sin(angle)) * side,
        1.37 + 0.68 * Math.cos(angle),
        -0.68 * Math.sin(angle),
      ),
      T.MathUtils.smoothstep(run, 1.06, 1.36),
    );
    bowler.reach(arm, hand);
    const held = bowler.root.localToWorld(
      hand.clone().add(new T.Vector3(0, 0.07, 0)),
    );
    const p =
      time < release
        ? held
        : event && delta >= 0
          ? event.path(Math.min(delta, event.end))
          : flight(d, time);
    if (event && d.pickup !== undefined && delta > d.pickup) {
      const stop = event.path(d.pickup),
        end = d.throwEnd ?? 10.06;
      const duration =
        0.38 +
        Math.hypot(stop.x, stop.z - end) /
          (18 + (d.field?.armStrength ?? 75) * 0.18);
      const fraction = T.MathUtils.clamp((delta - d.pickup) / duration, 0, 1);
      p.x = stop.x * (1 - fraction);
      p.z = stop.z + (end - stop.z) * fraction;
      p.y = 0.06 + Math.sin(Math.PI * fraction) * 2 + 0.5 * fraction;
    }
    ball.visible = shade.visible =
      phase !== "WALK_OUT" && phase !== "MATCH_END";
    ball.position.set(p.x, p.y, p.z);
    const keeperPlay = event?.fielder === 9;
    const target = keeperPlay
      ? event.path(d.pickup ?? event.end)
      : { x: 0, y: 0.55, z: d.spin ? 11.3 : 14 };
    const take = keeperPlay
      ? T.MathUtils.smoothstep(delta, 0, d.pickup ?? event.end)
      : 0;
    keeper.root.position.set(
      target.x * take,
      -0.13 * (1 - take),
      T.MathUtils.lerp(d.spin ? 11.3 : 14, target.z + 0.42, take),
    );
    keeper.root.rotation.x = -0.23 - take * Math.max(0, 1.1 - target.y) * 0.82;
    for (let i = 0; i < 2; i++) {
      keeper.step(i, 0, 0.14 * (1 - take));
      const grip = keeper.root.worldToLocal(
        new T.Vector3(target.x, target.y, target.z),
      );
      keeper.reach(
        i,
        new T.Vector3((i * 2 - 1) * 0.17, 0.83, -0.32).lerp(
          grip.add(new T.Vector3((i * 2 - 1) * 0.055, 0, 0)),
          take,
        ),
      );
    }
    trail.forEach((m, i) => {
      const t = delta - (i + 1) * 0.013;
      m.visible =
        !!event && !event.missed && t > 0 && delta < (d.pickup ?? event.end);
      if (m.visible && event) {
        const pt = event.path(t);
        m.position.set(pt.x, pt.y, pt.z);
      }
    });
    arrow.visible=aim!==undefined
    if(aim!==undefined){
       // Keep the tail at the guard mark, independent of the unrevealed ball.
       const back=Math.max(0,-Math.cos(aim))
       const length=4.7-2.65*back
       arrow.scale.set(1-.41*back,length/4.7,1)
       arrow.position.set(Math.sin(aim)*length/2,.038,8.48-Math.cos(aim)*length/2)
       arrow.rotation.z=-aim
       arrow.material.opacity=1-.56*T.MathUtils.smoothstep(time,release-.24,release+.12)
    }
    tracker.visible =
      phase !== "WALK_OUT" && time >= release && (!event || delta < event.end);
    tracker.position.copy(ball.position);
    ball.rotation.x = time * 24;
    shade.position.set(p.x, 0.022, p.z);
    shade.material.opacity = 0.62 / (1 + p.y);
    marker.position.set(
      d.plan === "Manual"
        ? d.line
        : flight(d, release + ((at - release) * (9 + d.length)) / 17.6).x,
      0.02,
      Math.min(8.6, d.length),
    );
    marker.visible =
      time < at && (time === 0 ? aim === undefined : time >= 0.42);
    marker.scale.setScalar(index === 2 ? 2.1 : 1.28);
    marker.material.color.set(d.length > 8.6 ? 0xff8946 : 0xffeb43);
    marker.rotation.x = index === 2 ? -Math.PI * 0.68 : -Math.PI / 2;
    marker.position.y = d.length > 8.6 ? contact.y : index === 2 ? 0.12 : 0.02;
    marker.material.depthTest = false;
    marker.renderOrder = 4;

    const family = event?.family ?? shotFamily(d, aim ?? 0);
    const sweep = family.includes("weep"),
      hook = family === "Hook" || family === "Cut";
    const swing =
      delta < 0
        ? Math.max(-0.68, delta / 0.22)
        : event && !event.missed
          ? Math.min(1, delta / 0.22)
          : 0;
    // Place the blade face one physical ball radius beyond the incoming centre.
    const sweetSpot = Math.max(0.65, 0.86 - contact.y);
    const gripHeight =
      0.96 + (contact.y + sweetSpot - 0.96) * Math.exp(-delta * delta * 30);
    batter.identify(d.name ?? "Hale", d.number ?? 1);
    const stance = d.left ? -1 : 1;
    const style = (d.number ?? 1) % 4;
    const load = T.MathUtils.smoothstep(time, release - 0.48, at);
    const settle =
      0.046 + 0.009 * style + (sweep ? 0.21 : hook ? 0.012 : 0.055) * load;
    const targetX = contact.x * load;
    batter.root.position.set(
      -0.25 * stance + targetX,
      -settle,
      8.945 + (hook ? 0.15 : sweep ? -0.1 : -0.065) * load,
    );
    const open = 1.23 + style * 0.055;
    batter.head.rotation.y = stance * (open - 0.14 - 0.55 * Math.max(0, swing));
    batter.root.rotation.set(
      -0.055 + (hook ? 0.1 : sweep ? -0.17 : -0.07) * load,
      stance * (-open + Math.max(0, swing) * (hook || sweep ? 1.51 : 0.98)),
      stance * 0.1,
      "YXZ",
    );
    for (let i = 0; i < 2; i++) {
      const sign = i * 2 - 1;
      batter.legs[i].position.set(
        sign *
          (0.183 +
            0.018 * style +
            load * (sweep ? 0.18 : hook ? 0.045 : 0.105)),
        0.885,
        sign * 0.032,
      );
      batter.step(i, 0, settle - sign * stance * 0.018);
    }
    bat.position.set(
      targetX + (event?.missed && delta >= 0 ? 0.22 : 0),
      gripHeight - (1 - load) * (0.115 + 0.015 * style),
      contact.z + 0.036 + 0.029,
    );
    const azimuth = event && !event.missed ? event.direction : 0;
    bat.rotation.set(
      swing * (1.95 * load + 0.46 * (1 - load)) * Math.cos(azimuth),
      0,
      swing * 1.75 * Math.sin(azimuth) + stance * 0.19 * (1 - load),
      "ZXY",
    );
    if (hook || sweep) {
      const roll = (hook ? 1.36 : 1.02) * stance * load;
      bat.rotation.set(0.4 * swing, stance * swing * 1.6, roll, "YXZ");
      const pivot = new T.Vector3(0, -sweetSpot, -0.029).applyEuler(
        bat.rotation,
      );
      bat.position.lerp(
        new T.Vector3(
          contact.x - pivot.x,
          contact.y - pivot.y,
          contact.z - pivot.z,
        ),
        Math.exp(-delta * delta * 64),
      );
    }
    for (let i = 0; i < 2; i++) {
      const grip = bat.localToWorld(new T.Vector3(0, -0.055 - i * 0.12, 0));
      batter.reach(i, batter.root.worldToLocal(grip));
    }
    partner.root.position.set(1.9, 0, -9);
    partner.root.rotation.y = Math.PI;
    if ((d.runner?.length || d.runsCalled) && delta > 0) {
      const seconds = 3.2 - (d.bat?.runningSpeed ?? 75) * 0.012;
      const progress = d.runner
        ? runPosition(d.runner, delta, seconds)
        : Math.min(d.runsCalled ?? 0, delta / seconds);
      const distance = 1 - Math.abs(1 - (progress % 2));
      const returning =
        (d.runner?.filter((l) => l.start <= delta).at(-1)?.to ??
          d.runsCalled ??
          0) < progress;
      const direction =
        (Math.floor(progress) % 2 === 1) !== returning ? Math.PI : 0;
      batter.root.position.set(-1.55, 0, 9 - distance * 18);
      batter.root.rotation.set(-0.13, direction, 0, "YXZ");
      batter.head.rotation.y = 0;
      partner.root.rotation.y = direction + Math.PI;
      const carry = new T.Vector3(0.32, 0.86, -0.21);
      batter.reach(1, carry);
      batter.reach(
        0,
        new T.Vector3(-0.28, 1, -0.25 + 0.24 * Math.sin(progress * 32)),
      );
      bat.rotation.set(0.41, direction, 0, "YXZ");
      bat.position
        .copy(batter.root.localToWorld(carry))
        .add(new T.Vector3(0, 0.09, 0).applyEuler(bat.rotation));
      partner.root.position.z += distance * 18;
      for (let i = 0; i < 2; i++) {
        const phase = progress * 32 + i * Math.PI;
        batter.step(
          i,
          Math.sin(phase) * 0.36,
          Math.max(0, Math.cos(phase)) * 0.18,
        );
        partner.step(
          i,
          Math.sin(phase) * 0.36,
          Math.max(0, Math.cos(phase)) * 0.18,
        );
      }
    } else for (let i = 0; i < 2; i++) partner.step(i, 0, 0);
    dot.visible = debug;
    dot.position.copy(bat.localToWorld(new T.Vector3(0, -sweetSpot, -0.029)));
    field.forEach(({ root, legs }, i) => {
      const [x, z] = (event?.positions ?? formation(d.preset, d.left))[i];
      root.position.set(x, 0, z);
      root.rotation.x = 0;
      if (event && event.fielder === i) {
        const stop = event.path(d.pickup ?? event.end);
        const fraction = T.MathUtils.clamp(
          (delta - 0.25) / Math.max(0.01, (d.pickup ?? event.end) - 0.25),
          0,
          1,
        );
        root.position.lerp(new T.Vector3(stop.x, 0, stop.z + 0.3), fraction);
        for (const move of d.moves ?? [])
          if (move.time <= time) {
            root.position.x += move.x * 0.3;
            root.position.z += move.z * 0.3;
          }
        if (
          (event.result === "Caught" && stop.y < 0.6) ||
          (d.diveAt !== undefined && time >= d.diveAt)
        ) {
          const dive = T.MathUtils.smoothstep(fraction, 0.7, 1);
          root.rotation.x = -dive * 1.2;
          root.position.y = dive * 0.32;
        }
        legs[0].rotation.x =
          fraction < 1 ? Math.sin(Math.max(0, delta) * 15) * 0.5 : 0;
        legs[1].rotation.x = -legs[0].rotation.x;
      } else legs[0].rotation.x = legs[1].rotation.x = 0;
      root.rotation.y = Math.atan2(root.position.x, root.position.z - 9);
      if (
        event &&
        event.fielder === i &&
        delta > (d.pickup ?? event.end) - 0.28
      ) {
        const fieldTime = d.pickup ?? event.end,
          stop = event.path(fieldTime),
          blend = T.MathUtils.smoothstep(delta, fieldTime - 0.28, fieldTime);
        const toss =
          d.pickup === undefined
            ? 0
            : T.MathUtils.smoothstep(delta - fieldTime, 0, 0.38);
        stop.y += toss * 1.4;
        root.rotation.x = -blend * Math.max(0, 1.1 - stop.y) * 0.98;
        root.position.y = blend * Math.max(0, stop.y - 1.64);
        root.position.z += (stop.z + 0.38 - root.position.z) * blend;
        root.rotation.y = 0;
        const hands = root.worldToLocal(new T.Vector3(stop.x, stop.y, stop.z));
        for (let j = 0; j < 2; j++) {
          const dir = j * 2 - 1;
          field[i].reach(
            j,
            new T.Vector3(0.26 * dir, 0.79, -0.16).lerp(
              hands.clone().add(new T.Vector3(0.055 * dir, 0, 0)),
              blend,
            ),
          );
        }
      } else if (i === event?.fielder || !event)
        for (let j = 0; j < 2; j++)
          field[i].reach(j, new T.Vector3((j * 2 - 1) * 0.26, 0.79, -0.16));
    });
    if (phase === "WALK_OUT") {
      // Two broadcast cuts keep the walk at 1.45 metres per second.
      const distance =
        time < 2.5 ? 63 - 1.45 * time : Math.max(0, 6.09 - (time - 2.5) * 1.45);
      const stride = (time * 1.04) % 1;
      const sway = Math.sin(stride * 2 * Math.PI);
      batter.root.position.set(
        distance - 0.27,
        0.024 * (1 - Math.cos(4 * Math.PI * stride)),
        8.96,
      );
      batter.root.rotation.set(-0.04, Math.PI / 2, 0.035 * sway);
      if (time < 2.5) {
        partner.root.position.copy(batter.root.position);
        partner.root.position.z += 1.34;
        partner.root.position.x -= 0.45;
        partner.root.rotation.y = Math.PI / 2;
        for (let i = 0; i < 2; i++)
          partner.step(
            i,
            Math.sin(stride * 6.28 + i * Math.PI) * 0.32,
            Math.max(0, Math.cos(stride * 6.28 + i * Math.PI)) * 0.13,
          );
      }
      batter.head.rotation.y = -0.16 + 0.1 * sway;
      for (let i = 0; i < 2; i++) {
        const phase = (stride + 0.5 * i) % 1;
        batter.legs[i].position.set((i * 2 - 1) * 0.097, 0.885, 0);
        const offset =
          phase < 0.5
            ? (phase - 0.25) * 1.394
            : 0.3485 * Math.cos((phase - 0.5) * 2 * Math.PI);
        batter.step(
          i,
          offset,
          phase < 0.5 ? 0 : 0.116 * Math.sin((phase - 0.5) * 2 * Math.PI),
        );
      }
      const carry = new T.Vector3(0.29, 0.86, -0.07 + 0.09 * sway);
      batter.reach(0, new T.Vector3(-0.26, 0.8, -0.04 - 0.24 * sway));
      batter.reach(1, carry);
      bat.rotation.set(0, Math.PI / 2, -0.32 + 0.12 * sway);
      bat.position
        .copy(batter.root.localToWorld(carry.clone()))
        .add(new T.Vector3(0, 0.12, 0).applyEuler(bat.rotation));
    }
    people.forEach(({ root }, i) =>
      shadows[i].position.set(root.position.x, 0.018, root.position.z),
    );
    posts.children.slice(3).forEach((bail, i) => {
      const broken =
        event?.bailFrame != null && Math.round(time * 240) >= event.bailFrame;
      if (bail instanceof T.Mesh)
        bail.material.emissive.set(broken ? 0xff1100 : 0x000000);
      bail.position.y =
        0.72 +
        (event?.result === "Bowled" && delta > 0.045
          ? 0.23 * Math.sin(Math.min(3, (delta - 0.045) * 14))
          : 0);
    });
    function render(
      x: number,
      y: number,
      z: number,
      tx: number,
      ty: number,
      tz: number,
      w = width,
      left = 0,
      h = height,
      bottom = 0,
    ) {
      camera.aspect = w / h;
      camera.fov = camera.aspect < 0.8 ? 65 : 44;
      camera.updateProjectionMatrix();
      if (width <= 760 && h === height)
        camera.setViewOffset(w, height, 0, height * 0.135, w, height);
      else camera.clearViewOffset();
      camera.position.set(x, y, z);
      camera.lookAt(tx, ty, tz);
      tracker.quaternion.copy(camera.quaternion);
      tracker.scale.setScalar(
        Math.max(0.7, camera.position.distanceTo(ball.position) * 0.061),
      );
      renderer.setViewport(left, bottom, w, h);
      renderer.setScissor(left, bottom, w, h);
      renderer.render(scene, camera);
    }
    renderer.setScissorTest(true);
    if (trophy.visible) render(1.1, 1.3, 3, 0, 0.85, 0);
    else if (phase === "WALK_OUT")
      render(
        batter.root.position.x + (time < 2.5 ? 2.85 : -2.3),
        1.15,
        7.2,
        batter.root.position.x,
        0.93,
        8.96,
      );
    else if (index === 7) render(-4, 2.3, 13, 0, 1, 7);
    else if (index === 8) render(p.x + 3, p.y + 3, p.z + 6, p.x, p.y, p.z);
    else if (index === 6) {
      render(3, 0.65, 9, 0, 0.4, 9, width / 2);
      render(-3, 0.65, -9, 0, 0.4, -9, width / 2, width / 2);
    } else if (
      event &&
      !event.missed &&
      delta > 0 &&
      (index === 0 || index === 2)
    ) {
      const blend = T.MathUtils.smoothstep(delta, 0, 0.65);
      const from =
        index === 2 ? [-1.75, 3.25, -21, 0, 1, 6] : [1.1, 2.1, 14, 0, 1.04, 4];
      const follow = new T.Vector3(p.x, Math.max(p.y * 0.78, 0.6), p.z);
      const offset = new T.Vector3(p.x - contact.x, 0, p.z - contact.z)
        .normalize()
        .multiplyScalar(-10);
      const eye = follow.clone().add(offset);
      eye.y = 3.6 + Math.max(0, p.y) * 0.12;
      eye.x += 3.5;
      eye.lerp(new T.Vector3(...from.slice(0, 3)), 1 - blend);
      follow.lerp(new T.Vector3(...from.slice(3)), 1 - blend);
      render(eye.x, eye.y, eye.z, follow.x, follow.y, follow.z);
    } else if (index === 1) render(-0.14, 1.63, 8.63, 0, 0.17, 4);
    else if (index === 2) {
      const zoom = T.MathUtils.smoothstep(time, 0, 1.25);
      render(
        -1.75 * zoom,
        7.4 - 4.15 * zoom,
        -13 - 8 * zoom,
        0,
        0.24 + 0.76 * zoom,
        4 + 2 * zoom,
      );
    } else if (index === 3) render(23, 22, 28, 0, 0, 0);
    else if (index === 4) render(0.31, 0.77, 10.04, 0, 0.42, -3);
    else if (index === 5) render(0.91, 0.1, 6, 0, 0.64, 9);
    else render(1.1, 2.1, 14, 0, 1.04, 4);
    if (d.runner && delta > 0 && phase === "FIELDING_AND_RUNNING") {
      const w = Math.min(width * 0.43, height * 0.68),
        h = w * 0.34;
      render(10, 3.8, 0, 0, 0.65, 0, w, width * 0.018, h, height * 0.65);
    }
  }
  return {
    draw,
    dispose() {
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.map?.dispose();
          o.material.dispose();
          if (o instanceof T.InstancedMesh) o.dispose();
        }
      });
      if(scene.background instanceof T.Texture)scene.background.dispose();
      key.shadow.dispose();
      renderer.dispose();
    },
  };
}

import * as T from "three";
import { ground, player, part, shadow } from "./stadium";
import {
  release,
  arrival,
  flight,
  stations,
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
  ground(scene, night);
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
    new T.MeshBasicMaterial({ color: 0xffea55 }),
  );
  marker.rotation.x = -Math.PI / 2;
  scene.add(marker);
  const dot = new T.Mesh(
    new T.SphereGeometry(0.012),
    new T.MeshBasicMaterial({ color: 0xff2299 }),
  );
  scene.add(dot);
  const arrow = new T.ArrowHelper(
    new T.Vector3(0, 0, -1),
    new T.Vector3(),
    5,
    0xffe16a,
    0.9,
    0.55,
  );
  scene.add(arrow);
  const shaft = part(scene, "#ffe267", 0, 0, 0, 0.085, 0.02, 4.2);
  shaft.material.emissive.set(0xf8b82d);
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
  function draw(
    d: Delivery,
    time: number,
    event: ReturnType<typeof resolve> | null,
    index: number,
    quality: number,
    debug = false,
    aim?: number,
  ) {
    keeper.root.visible = index !== 0;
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
      delta = time - at;
    const contact = flight(d, at);
    const run = Math.min(time, release);
    bowler.root.position.set(-0.74, 0, -17 + 5 * run);
    bowler.root.rotation.y = Math.PI;
    // The bowler faces +Z. Local +Z cancels forward motion during stance.
    bowler.legs.forEach((leg, i) => {
      const phase = (run * 2.5 + i * 0.5 + 0.23) % 1;
      const planted = phase < 0.46;
      const recovery = (phase - 0.46) / 0.54;
      const offset = planted
        ? (phase - 0.23) * 2
        : 0.46 * Math.cos(Math.PI * recovery);
      const lift = planted ? 0 : 0.25 * Math.sin(Math.PI * recovery);
      const ankle = new T.Vector3(0, -0.845 + lift, offset);
      const [shin, shoe] = leg.children;
      shoe.position.copy(ankle);
      shin.position.copy(ankle).multiplyScalar(0.5);
      shin.scale.y = ankle.length();
      shin.quaternion.setFromUnitVectors(
        new T.Vector3(0, -1, 0),
        ankle.normalize(),
      );
    });
    const angle = Math.max(-2.4, Math.min(2.5, (time - release) * 9));
    const hand = new T.Vector3(
      -0.24,
      1.37 + 0.68 * Math.cos(angle),
      -0.68 * Math.sin(angle),
    );
    bowler.reach(0, hand);
    const held = bowler.root.localToWorld(
      hand.clone().add(new T.Vector3(0, 0.07, 0)),
    );
    const p =
      time < release
        ? held
        : event && delta >= 0
          ? event.path(Math.min(delta, event.end))
          : flight(d, time);
    ball.position.set(p.x, p.y, p.z);
    arrow.visible = shaft.visible = aim !== undefined;
    if (aim !== undefined) {
      const direction = new T.Vector3(Math.sin(aim), 0, -Math.cos(aim));
      arrow.position.set(contact.x, 0.065, 8.45);
      arrow.setDirection(direction);
      shaft.position.copy(arrow.position).addScaledVector(direction, 2.1);
      shaft.rotation.y = -aim;
    }
    tracker.visible = time >= release && (!event || delta < event.end);
    tracker.position.copy(ball.position);
    ball.rotation.x = time * 24;
    shade.position.set(p.x, 0.022, p.z);
    shade.material.opacity = 0.62 / (1 + p.y);
    marker.position.set(
      flight(d, release + ((at - release) * (9 + d.length)) / 17.6).x,
      0.02,
      d.length,
    );
    marker.visible = time < at;
    marker.scale.setScalar(index === 2 ? 1.65 : 1);
    marker.rotation.x = index === 2 ? -Math.PI * 0.32 : -Math.PI / 2;
    marker.position.y = index === 2 ? 0.35 : 0.02;
    marker.material.depthTest = false;
    marker.renderOrder = 4;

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
    batter.root.position.set(-0.33 + contact.x, 0, 8.98);
    bat.position.set(contact.x, gripHeight, contact.z + 0.036 + 0.029);
    bat.rotation.x = swing * 1.95;
    for (let i = 0; i < 2; i++) {
      const grip = bat.localToWorld(new T.Vector3(0, -0.055 - i * 0.12, 0));
      batter.reach(i, batter.root.worldToLocal(grip));
    }
    dot.visible = debug;
    dot.position.copy(bat.localToWorld(new T.Vector3(0, -sweetSpot, -0.029)));
    field.forEach(({ root, legs }, i) => {
      const [x, z] = stations[i];
      root.position.set(x, 0, z);
      if (event && event.fielder === i) {
        const stop = event.path(event.end);
        const fraction = T.MathUtils.clamp(
          (delta - 0.25) / Math.max(0.01, event.end - 0.25),
          0,
          1,
        );
        root.position.lerp(new T.Vector3(stop.x, 0, stop.z + 0.3), fraction);
        legs[0].rotation.x =
          fraction < 1 ? Math.sin(Math.max(0, delta) * 15) * 0.5 : 0;
        legs[1].rotation.x = -legs[0].rotation.x;
      } else legs[0].rotation.x = legs[1].rotation.x = 0;
      root.rotation.y = Math.atan2(root.position.x, root.position.z - 9);
    });
    people.forEach(({ root }, i) =>
      shadows[i].position.set(root.position.x, 0.018, root.position.z),
    );
    posts.children.slice(3).forEach((bail, i) => {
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
    ) {
      camera.aspect = w / height;
      camera.fov = camera.aspect < 0.8 ? 65 : 44;
      camera.updateProjectionMatrix();
      if (width <= 760)
        camera.setViewOffset(w, height, 0, height * 0.135, w, height);
      else camera.clearViewOffset();
      camera.position.set(x, y, z);
      camera.lookAt(tx, ty, tz);
      tracker.quaternion.copy(camera.quaternion);
      tracker.scale.setScalar(
        Math.max(0.7, camera.position.distanceTo(ball.position) * 0.061),
      );
      renderer.setViewport(left, 0, w, height);
      renderer.setScissor(left, 0, w, height);
      renderer.render(scene, camera);
    }
    renderer.setScissorTest(true);
    if (index === 6) {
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
      const follow = new T.Vector3(p.x, Math.max(p.y, 0.6), p.z);
      const offset = new T.Vector3(p.x - contact.x, 0, p.z - contact.z)
        .normalize()
        .multiplyScalar(-10);
      const eye = follow.clone().add(offset);
      eye.y += 5;
      eye.lerp(new T.Vector3(...from.slice(0, 3)), 1 - blend);
      follow.lerp(new T.Vector3(...from.slice(3)), 1 - blend);
      render(eye.x, eye.y, eye.z, follow.x, follow.y, follow.z);
    } else if (index === 1) render(-0.14, 1.63, 8.63, 0, 0.17, 4);
    else if (index === 2) render(-1.75, 3.25, -21, 0, 1, 6);
    else if (index === 3) render(23, 22, 28, 0, 0, 0);
    else if (index === 4) render(0.31, 0.77, 10.04, 0, 0.42, -3);
    else if (index === 5) render(0.91, 0.1, 6, 0, 0.64, 9);
    else render(1.1, 2.1, 14, 0, 1.04, 4);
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
      renderer.dispose();
    },
  };
}

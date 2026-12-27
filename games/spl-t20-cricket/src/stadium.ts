import * as T from "three";
import { random } from "./physics/match";
const cube = new T.BoxGeometry(),
  sphere = new T.SphereGeometry(1, 16, 12),
  cylinder = new T.CylinderGeometry(1, 1, 1, 12);
export function part(
  parent: T.Object3D,
  color: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  depth: number,
  shape: T.BufferGeometry = cube,
) {
  const m = new T.Mesh(
    shape,
    new T.MeshStandardMaterial({ color, roughness: 0.8 }),
  );
  m.position.set(x, y, z);
  m.scale.set(w, h, depth);
  parent.add(m);
  return m;
}
export function ground(scene: T.Scene, night: boolean) {
  scene.background = new T.Color(night ? "#081432" : "#91c8ed");
  scene.fog = new T.FogExp2(night ? 0x132447 : 0xbad8e7, 0.004);
  scene.add(new T.HemisphereLight(0xe7f4ff, 0xc0b198, night ? 1.55 : 1.85));
  const key = new T.DirectionalLight(night ? 0xe1eeff : 0xffe1b3, 2);
  key.position.set(-25, 48, 22);
  scene.add(key);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext("2d")!;
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = i % 2 ? "#397d42" : "#468e49";
    ctx.fillRect(0, i * 64, 2048, 64);
  }
  for (let i = 0; i < 300000; i++) {
    ctx.fillStyle = i % 2 ? "#15260d24" : "#cdff9e24";
    ctx.fillRect(random(i) * 2048, random(i + 371) * 2048, 1, 3);
  }
  ctx.strokeStyle = "#ffffffae";
  ctx.lineWidth = 1.7;
  ctx.setLineDash([12, 16]);
  ctx.beginPath();
  ctx.ellipse(1024, 1024, 395, 518, 0, 0, 7);
  ctx.stroke();
  const grass = part(scene, "white", 0, -0.06, 0, 144, 0.12, 144);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  grass.material.map = map;
  const strip = part(scene, "#c3a477", 0, -0.014, 0, 3.05, 0.04, 22.5);
  strip.material.roughness = 0.94;
  part(scene, "#bc9e73", 0, 0.007, 0, 0.95, 0.004, 22);
  for (const sign of [-1, 1]) {
    for (const z of [10.06, 8.84])
      part(scene, "white", 0, 0.013, z * sign, 3.6, 0.006, 0.045);
    for (const x of [-1.32, 1.32])
      part(scene, "white", x, 0.013, 10 * sign, 0.04, 0.006, 2.32);
  }
  const rope = new T.Mesh(
    new T.TorusGeometry(65, 0.105, 6, 192),
    new T.MeshBasicMaterial({ color: 0xffefb0 }),
  );
  rope.rotation.x = Math.PI / 2;
  rope.position.y = 0.11;
  scene.add(rope);
  const board = document.createElement("canvas");
  board.width = 1024;
  board.height = 96;
  const label = board.getContext("2d")!;
  label.fillStyle = "#0c2750";
  label.fillRect(0, 0, 1024, 96);
  label.font = "italic 900 56px Arial";
  label.fillStyle = "#87f6ca";
  label.fillText("SPL   /   SOLIHULL PREMIER LEAGUE", 20, 68);
  const ads = new T.CanvasTexture(board);
  ads.colorSpace = T.SRGBColorSpace;
  const dummy = new T.Object3D();
  function ring(
    radius: number,
    height: number,
    width: number,
    h: number,
    depth: number,
    n: number,
    material: T.Material,
    variation = 0,
  ) {
    const batch = new T.InstancedMesh(cube, material, n);
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n;
      dummy.position.set(
        radius * Math.sin(a),
        height + variation * Math.cos(a * 6),
        radius * Math.cos(a),
      );
      dummy.rotation.set(0, a + Math.PI, 0);
      dummy.scale.set(width, h, depth);
      dummy.updateMatrix();
      batch.setMatrixAt(i, dummy.matrix);
    }
    scene.add(batch);
  }
  ring(68, 0.65, 11.9, 1.26, 0.15, 36, new T.MeshBasicMaterial({ map: ads }));
  const concrete = new T.MeshStandardMaterial({ color: 0x34435a });
  ring(79, 3.4, 10.6, 7, 10, 52, concrete);
  ring(88, 9, 12, 10, 10, 52, concrete);
  ring(83, 8, 10.8, 1.1, 2, 52, new T.MeshBasicMaterial({ map: ads }));
  ring(87, 17.5, 12, 0.52, 18, 52, concrete, 1);
  ring(
    78,
    17.3,
    10.2,
    0.25,
    0.4,
    52,
    new T.MeshBasicMaterial({ color: 0xabcde2 }),
    1,
  );
  const crowd = new T.InstancedMesh(cube, new T.MeshStandardMaterial(), 12000);
  let count = 0;
  for (let row = 0; row < 16; row++)
    for (let i = 0; i < 750; i++) {
      if (i % 30 < 3 || random(i + row * 750) < 0.12) continue;
      const a = (i * 2 * Math.PI) / 750,
        r = 70 + row * 0.79 + (row >= 8 ? 6 : 0);
      dummy.position.set(
        Math.sin(a) * r,
        1.8 + row * 0.72 + (row >= 8 ? 2.4 : 0),
        Math.cos(a) * r,
      );
      dummy.rotation.y = a;
      dummy.scale.set(0.44, 0.65 + random(count) * 0.35, 0.45);
      dummy.updateMatrix();
      crowd.setMatrixAt(count, dummy.matrix);
      crowd.setColorAt(
        count,
        new T.Color(
          [0x197e93, 0xff7254, 0xebe8db, 0x203556, 0x849fbe][
            Math.floor(random(count) * 5)
          ],
        ),
      );
      count++;
    }
  crowd.count = count;
  scene.add(crowd);
  for (const z of [-69, 69]) part(scene, "#182037", 0, 4, z, 12, 8, 0.4);
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * Math.PI) / 3,
      x = Math.sin(a) * 82,
      z = Math.cos(a) * 82;
    part(scene, "#42546b", x, 14, z, 0.55, 28, 0.55);
    const panel = new T.Group();
    scene.add(panel);
    panel.position.set(x, 28, z);
    panel.rotation.y = a;
    part(panel, "#263450", 0, 0, 0, 10, 5, 0.4);
    for (let j = 0; j < 4; j++) {
      const light = part(
        panel,
        "white",
        0,
        j * 1.12 - 1.68,
        -0.24,
        9.6,
        0.85,
        0.1,
      );
      light.material.emissive.set(0xffffff);
    }
  }
}
export function player(scene: T.Scene, kit: string, batting = false) {
  const root = new T.Group();
  scene.add(root);
  const navy = "#12203a",
    skin = "#995538";
  part(root, kit, 0, 1.18, 0, 0.43, 0.54, 0.29);
  part(root, navy, 0, 0.91, 0, 0.41, 0.16, 0.28);
  part(root, skin, 0, 1.61, 0, 0.137, 0.17, 0.14, sphere);
  part(root, navy, 0, 1.71, 0, 0.162, 0.119, 0.17, sphere);
  part(root, navy, 0, 1.69, -0.14, 0.29, 0.028, 0.17);
  part(root, "#f4efdb", 0, 1.31, 0, 0.44, 0.04, 0.3);
  const legs = [-1, 1].map((s) => {
    const leg = new T.Group();
    root.add(leg);
    leg.position.set(0.125 * s, 0.9, 0);
    part(leg, navy, 0, -0.41, 0, 0.092, 0.79, 0.102, cylinder);
    if (batting) part(leg, "#eae6d7", 0, -0.59, -0.067, 0.164, 0.44, 0.11);
    part(leg, "white", 0, -0.84, -0.05, 0.17, 0.11, 0.29);
    return leg;
  });
  const arms = [-1, 1].map((s) => [
    part(root, kit, 0.22 * s, 1.23, 0, 0.079, 0.3, 0.079, cylinder),
    part(root, skin, 0.22 * s, 1, 0, 0.06, 0.28, 0.06, cylinder),
    part(root, batting ? "white" : skin, 0, 0, 0, 0.073, 0.081, 0.075, sphere),
  ]);
  function reach(index: number, hand: T.Vector3) {
    const side = index * 2 - 1,
      shoulder = new T.Vector3(side * 0.22, 1.37, 0);
    const elbow = shoulder.clone().lerp(hand, 0.5);
    elbow.x += side * 0.11;
    elbow.y -= 0.065;
    const [upper, lower, glove] = arms[index];
    glove.position.copy(hand);
    for (const [i, bone] of [upper, lower].entries()) {
      const start = i ? elbow : shoulder,
        end = i ? hand : elbow;
      bone.position.copy(start).lerp(end, 0.5);
      bone.scale.y = start.distanceTo(end);
      bone.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        end.clone().sub(start).normalize(),
      );
    }
  }
  reach(0, new T.Vector3(-0.26, 0.86, -0.14));
  reach(1, new T.Vector3(0.26, 0.86, -0.14));
  return { root, reach, legs };
}
export function shadow(scene: T.Scene, size: number) {
  const m = new T.Mesh(
    new T.CircleGeometry(size, 24),
    new T.MeshBasicMaterial({
      color: 0x06101a,
      transparent: true,
      opacity: 0.47,
      depthWrite: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  scene.add(m);
  return m;
}

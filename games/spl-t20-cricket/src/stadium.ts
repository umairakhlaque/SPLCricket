import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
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
export function ground(
  scene: T.Scene,
  night: boolean,
  home: string,
  away: string,
) {
  scene.background = new T.Color(night ? "#081432" : "#91c8ed");
  scene.fog = new T.FogExp2(night ? 0x132447 : 0xbad8e7, 0.004);
  scene.add(new T.HemisphereLight(0xe7f4ff, 0xc0b198, night ? 1.55 : 1.85));
  const key = new T.DirectionalLight(night ? 0xe1eeff : 0xffe1b3, 2);
  key.position.set(-25, 48, 22);
  key.castShadow = true;
  Object.assign(key.shadow.camera, {
    left: -16,
    right: 16,
    top: 20,
    bottom: -20,
    near: 1,
    far: 110,
  });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.normalBias = 0.012;
  scene.add(key);
  const rim = new T.DirectionalLight(0xc6ecff, 2.2);
  rim.position.set(10, 9, -18);
  scene.add(rim);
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
  grass.receiveShadow = true;
  grass.material.roughness = night ? 0.61 : 0.91;
  const strip = part(scene, "#c3a477", 0, -0.014, 0, 3.05, 0.04, 22.5);
  strip.receiveShadow = true;
  strip.material.roughness = 0.94;
  for (const x of [-5, 5])
    part(scene, "#9d975f", x, -0.017, 0, 3, 0.04, 22).material.roughness = 0.88;
  const dirt = document.createElement("canvas");
  dirt.width = 384;
  dirt.height = 2048;
  const soil = dirt.getContext("2d")!;
  soil.fillStyle = "#f6e7ce";
  soil.fillRect(0, 0, 384, 2048);
  for (let i = 0; i < 85000; i++) {
    const x = random(i * 5) * 384,
      y = random(i + 104) * 2048;
    const worn = Math.abs(x - 192) < 61 || Math.abs(y - 1024) > 800;
    soil.fillStyle =
      i % 3 === 0 ? "#ffffff68" : worn ? "#50290536" : "#58361719";
    soil.fillRect(x, y, 1 + random(i + 889) * 4, random(i + 445) * 7);
  }
  const pitchMap = new T.CanvasTexture(dirt);
  pitchMap.colorSpace = T.SRGBColorSpace;
  pitchMap.anisotropy = 8;
  strip.material.map = pitchMap;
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
  // Banked terraces with individual seated silhouettes and stair aisles.
  const fans = document.createElement("canvas");
  fans.width = 2048;
  fans.height = 512;
  const seats = fans.getContext("2d")!;
  seats.fillStyle = "#101a2b";
  seats.fillRect(0, 0, 2048, 512);
  for (let row = 0; row < 13; row++) {
    const y = 24 + row * 39;
    seats.fillStyle = "#293648";
    seats.fillRect(0, y + 22, 2048, 4);
    for (let col = 0; col < 64; col++) {
      const id = row * 64 + col;
      const x = col * 32 + 16 + random(id) * 7 - 3;
      if (col % 32 < 2) {
        seats.fillStyle = "#67727e";
        seats.fillRect(col * 32, y + 22, 32, 8);
        continue;
      }
      if (random(id + 432) < 0.065) continue;
      const top = y + random(id + 968) * 9 - 5;
      seats.fillStyle = [
        "#176b86",
        "#872c2b",
        "#dad9d3",
        "#234159",
        "#89909e",
        "#23304b",
        "#dea557",
        "#243452",
      ][Math.floor(random(id + 321) * 8)];
      seats.beginPath();
      seats.roundRect(x - 13, top - 3, 26, 25, 8);
      seats.fill();
      seats.fillStyle = ["#ac7258", "#6f4639", "#d8a085", "#9e6d52"][id % 4];
      seats.beginPath();
      seats.arc(x, top - 9, 8, 0, Math.PI * 2);
      seats.fill();
      seats.fillStyle = "#161a22";
      seats.beginPath();
      seats.arc(x, top - 11, 8, Math.PI, 2 * Math.PI);
      seats.fill();
    }
  }
  const texture = new T.CanvasTexture(fans);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = T.RepeatWrapping;
  texture.repeat.x = 13;
  for (const [radius, y] of [
    [69, 4.35],
    [76, 11.9],
  ]) {
    const bank = new T.Mesh(
      new T.CylinderGeometry(radius + 5, radius, 6.2, 144, 1, true),
      new T.MeshBasicMaterial({ map: texture, side: T.BackSide }),
    );
    bank.position.y = y;
    scene.add(bank);
  }
  ring(75, 8, 9.4, 1.1, 0.3, 52, new T.MeshBasicMaterial({ map: ads }));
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

  const crowd = new T.InstancedMesh(
    new T.SphereGeometry(1, 5, 4),
    new T.MeshStandardMaterial(),
    2200,
  );
  const seat = new T.Object3D();
  for (let i = 0; i < crowd.count; i++) {
    const a = ((i % 1100) * Math.PI) / 550,
      r = i < 1100 ? 69 : 76;
    seat.position.set(
      r * Math.sin(a),
      (i < 1100 ? 1.62 : 9.2) + random(i) * 0.25,
      r * Math.cos(a),
    );
    seat.scale.set(0.175, 0.31, 0.18);
    seat.updateMatrix();
    crowd.setMatrixAt(i, seat.matrix);
    crowd.setColorAt(
      i,
      new T.Color(random(i + 72) > 0.5 ? home : away).multiplyScalar(
        0.35 + random(i) * 0.65,
      ),
    );
  }
  scene.add(crowd);
  return { crowd, grass, key };
}
export function player(scene: T.Scene, kit: string, batting = false) {
  const root = new T.Group();
  scene.add(root);
  const navy = "#12203a",
    skin = "#995538";
  const jersey = new T.LatheGeometry(
    [
      [0.173, 0.89],
      [0.184, 0.95],
      [0.165, 1.06],
      [0.2, 1.26],
      [0.225, 1.38],
      [0.19, 1.43],
      [0.095, 1.48],
    ].map(([x, y]) => new T.Vector2(x, y)),
    24,
  );
  part(root, kit, 0, 0, 0, 1, 1, 0.69, jersey);
  part(root, skin, 0, 1.49, 0, 0.082, 0.14, 0.082, cylinder);
  part(root, navy, 0, 1.46, 0, 0.119, 0.056, 0.108, cylinder);
  for (const side of [-1, 1]) {
    part(root, kit, side * 0.204, 1.37, 0, 0.091, 0.084, 0.1, sphere);
    part(root, navy, side * 0.056, 1.628, -0.128, 0.016, 0.011, 0.01, sphere);
    part(root, skin, side * 0.132, 1.59, 0, 0.023, 0.044, 0.023, sphere);
  }
  part(root, "#38251f", 0, 1.54, -0.018, 0.119, 0.091, 0.124, sphere);
  part(root, skin, 0, 1.59, -0.135, 0.024, 0.034, 0.028, sphere);
  if (batting) {
    for (let j = 0; j < 3; j++) {
      const bar = new T.Mesh(
        new T.TorusGeometry(0.17, 0.005, 5, 24, Math.PI),
        new T.MeshStandardMaterial({ color: 0xb5c5ce }),
      );
      bar.rotation.x = -Math.PI / 2;
      bar.position.y = 1.515 + j * 0.04;
      root.add(bar);
    }
    const badge = document.createElement("canvas");
    badge.width = badge.height = 256;
    const pen = badge.getContext("2d")!;
    pen.fillStyle = "white";
    pen.textAlign = "center";
    pen.font = "900 43px Arial";
    pen.fillText("SPL", 128, 58);
    pen.font = "900 170px Arial";
    pen.fillText("17", 128, 209);
    const mark = new T.Mesh(
      new T.PlaneGeometry(0.24, 0.29),
      new T.MeshBasicMaterial({
        map: new T.CanvasTexture(badge),
        transparent: true,
      }),
    );
    mark.position.set(0, 1.23, 0.15);
    root.add(mark);
  }

  part(
    root,
    navy,
    0,
    0.91,
    0,
    0.41,
    0.16,
    0.28,
    new RoundedBoxGeometry(1, 1, 1, 3, 0.27),
  );
  part(root, skin, 0, 1.61, 0, 0.137, 0.17, 0.14, sphere);
  part(root, navy, 0, 1.71, 0, 0.162, 0.119, 0.17, sphere);
  part(root, navy, 0, 1.69, -0.14, 0.29, 0.028, 0.17);

  const legs = [-1, 1].map((s) => {
    const leg = new T.Group();
    root.add(leg);
    leg.position.set(0.125 * s, 0.9, 0);
    part(leg, navy, 0, -0.41, 0, 0.092, 0.79, 0.102, cylinder);
    if (batting)
      part(
        leg,
        "#eae6d7",
        0,
        -0.59,
        -0.067,
        0.164,
        0.44,
        0.11,
        new RoundedBoxGeometry(1, 1, 1, 3, 0.21),
      );
    part(
      leg,
      "white",
      0,
      -0.84,
      -0.05,
      0.17,
      0.11,
      0.29,
      new RoundedBoxGeometry(1, 1, 1, 3, 0.32),
    );
    if (batting)
      for (const y of [-0.47, -0.69])
        part(leg, "#e6ecf8", 0, y, 0, 0.102, 0.047, 0.119, cylinder);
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

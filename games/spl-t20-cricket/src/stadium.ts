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
  const horizon=document.createElement("canvas")
  horizon.width=16;horizon.height=512
  const sky=horizon.getContext("2d")!
  const skyFade=sky.createLinearGradient(0,0,0,512)
  skyFade.addColorStop(0,night?"#091427":"#579cdf")
  skyFade.addColorStop(.42,night?"#344563":"#d3e6ee")
  skyFade.addColorStop(1,night?"#748091":"#fff3d8")
  sky.fillStyle=skyFade;sky.fillRect(0,0,16,512)
  const env=new T.CanvasTexture(horizon);env.colorSpace=T.SRGBColorSpace
  scene.background=env
  scene.fog = new T.FogExp2(night ? 0x132447 : 0xbad8e7, 0.0028);
  scene.add(new T.HemisphereLight(0xe7f4ff, 0xc0b198, night ? 1.24 : 1.57));
  const key = new T.DirectionalLight(night ? 0xe1eeff : 0xffe1b3, 2.52);
  key.position.set(-32, 43, 26);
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
  const rim = new T.DirectionalLight(0xd0e4ff, 1.55);
  rim.position.set(10, 9, -18);
  scene.add(rim);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext("2d")!;
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = i % 2 ? "#496731" : "#55783b";
    ctx.fillRect(0, i * 64, 2048, 64);
  }
  for (let i = 0; i < 300000; i++) {
    ctx.fillStyle = i % 2 ? "#15260d24" : "#cdff9e24";
    ctx.fillRect(random(i) * 2048, random(i + 371) * 2048, 1, 3);
  }
  for(let col=0;col<22;col++){
    ctx.fillStyle=col%2?"#eeffb30b":"#0a220f0b";ctx.fillRect(col*94,0,94,2048)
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
  grass.material.roughness = night ? 0.87 : 0.94;
  const strip = part(scene, "#c3a477", 0, -0.014, 0, 3.05, 0.04, 22.5);
  strip.receiveShadow = true;
  strip.material.roughness = 0.94;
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
  // Break up the uniform mat at both popping creases with rubbed earth and boot marks.
  for(const end of [220,1828]){
    for(const x of [120,210,260]){
      const patch=soil.createRadialGradient(x,end,2,x,end,104)
      patch.addColorStop(0,"#78513054");patch.addColorStop(1,"#815b3900")
      soil.fillStyle=patch;soil.fillRect(x-104,end-104,208,208)
    }
    for(let i=0;i<460;i++){
      const x=82+random(i+end)*218,y=end+(random(i+end+26)-.5)*182
      soil.fillStyle=i%3?"#66462e27":"#fff1be6b"
      soil.beginPath();soil.ellipse(x,y,1+random(i)*2,2+random(i+6)*5,random(i+2)*3,0,Math.PI*2);soil.fill()
    }
  }
  const pitchMap = new T.CanvasTexture(dirt);
  pitchMap.colorSpace = T.SRGBColorSpace;
  pitchMap.anisotropy = 8;
  strip.material.map=pitchMap;strip.material.bumpMap=pitchMap;strip.material.bumpScale=.008;
  for (const x of [-5, 5]) {
    const practice = part(scene, "#998b58", x, -0.017, 0, 3, 0.04, 22);
    practice.material.map = pitchMap;
    practice.receiveShadow = true;
  }
  const detail = new T.CanvasTexture(dirt);
  detail.wrapS = detail.wrapT = T.RepeatWrapping;
  detail.repeat.set(46, 8);
  detail.anisotropy = 8;
  grass.material.bumpMap = detail;
  grass.material.bumpScale = 0.012;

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
  const texture = new T.TextureLoader().load(
    new URL("./stands.jpg", import.meta.url).href,
  );
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = T.RepeatWrapping;
  texture.repeat.x = 9;
  texture.anisotropy = 8;
  const bank = new T.Mesh(
    new T.CylinderGeometry(76, 69, 16.2, 144, 1, true),
    new T.MeshBasicMaterial({
      map: texture,
      side: T.BackSide,
      color: night ? 0xc8d4ee : 0xffffff,
    }),
  );
  bank.position.y = 9.25;
  scene.add(bank);
  ring(72, 9.15, 8.68, 0.64, 0.32, 52, new T.MeshBasicMaterial({ map: ads }));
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
    seat.scale.set(0.115, 0.156, 0.12);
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
  const navy = "#101e37",
    skin = "#a96847",
    gold = "#ffcb69";
  const cloth =
    "#" + new T.Color(kit).lerp(new T.Color(navy), 0.64).getHexString();
  const round = new RoundedBoxGeometry(1, 1, 1, 3, 0.28);
  function profile(points: number[][]) {
    return new T.LatheGeometry(
      points.map(([radius, y]) => new T.Vector2(radius, y)),
      32,
    );
  }
  const jersey = profile([
    [0.17, 0.865],
    [0.183, 0.89],
    [0.177, 0.914],
    [0.184, 0.925],
    [0.168, 0.98],
    [0.164, 1.035],
    [0.174, 1.052],
    [0.166, 1.066],
    [0.184, 1.16],
    [0.211, 1.28],
    [0.22, 1.35],
    [0.213, 1.383],
    [0.17, 1.414],
    [0.092, 1.456],
    [0, 1.46],
  ]);
  const shirt = part(root, cloth, 0, 0, 0, 1, 1, 0.704, jersey);
  const fabric = document.createElement("canvas");
  fabric.width = 512;
  fabric.height = 256;
  const ctx = fabric.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 4) {
    ctx.fillStyle = "#14233320";
    ctx.fillRect(0, y, 512, 1);
  }
  for (let x = 0; x < 512; x += 16) {
    ctx.fillStyle = "#06193223";
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 8, 0);
    ctx.lineTo(x - 54, 256);
    ctx.lineTo(x - 70, 256);
    ctx.fill();
  }
  for(const x of [128,384]){
    ctx.fillStyle="#101f4270";ctx.beginPath();ctx.moveTo(x-14,64);ctx.lineTo(x+15,64);ctx.lineTo(x+24,248);ctx.lineTo(x-22,248);ctx.fill()
    ctx.strokeStyle="#fff6c3c9";ctx.lineWidth=3;ctx.stroke()
  }
  shirt.material.map = new T.CanvasTexture(fabric);
  shirt.material.map.colorSpace = T.SRGBColorSpace;
  part(root, skin, 0, 1.465, 0, 0.069, 0.135, 0.068, cylinder);
  part(root, navy, 0, 1.438, 0, 0.101, 0.045, 0.09, cylinder);
  part(root, gold, 0, 1.46, 0, 0.098, 0.009, 0.089, cylinder);
  part(root, cloth, 0, 0.865, 0, 0.19, 0.115, 0.13, sphere);
  part(root, navy, 0, 0.921, 0, 0.18, 0.027, 0.13, cylinder);
  const head = new T.Group();
  root.add(head);
  head.position.y = 1.46;
  part(head, skin, 0, 0.14, 0, 0.097, 0.136, 0.109, sphere);
  part(head, "#39231d", 0, 0.069, -0.023, 0.084, 0.064, 0.093, sphere);
  part(head, skin, 0, 0.109, -0.065, 0.081, 0.067, 0.056, sphere);
  part(head, skin, 0, 0.12, -0.117, 0.019, 0.032, 0.022, sphere);
  part(head, "#492620", 0, 0.083, -0.119, 0.025, 0.003, 0.005, sphere);
  for (const side of [-1, 1]) {
    part(
      head,
      "#33201b",
      side * 0.041,
      0.166,
      -0.106,
      0.029,
      0.006,
      0.006,
      sphere,
    ).rotation.z = side * 0.12;
    part(head, skin, side * 0.057, 0.115, -0.082, 0.029, 0.023, 0.024, sphere);
    part(head, skin, side * 0.102, 0.128, 0, 0.017, 0.033, 0.019, sphere);
    part(
      head,
      "#fff7eb",
      side * 0.041,
      0.148,
      -0.103,
      0.019,
      0.008,
      0.008,
      sphere,
    );
    part(
      head,
      "#1a1112",
      side * 0.041,
      0.147,
      -0.111,
      0.008,
      0.008,
      0.004,
      sphere,
    );
    part(
      head,
      "#291718",
      side * 0.043,
      0.164,
      -0.103,
      0.026,
      0.006,
      0.006,
      sphere,
    ).rotation.z = side * 0.1;
    part(root, cloth, side * 0.204, 1.345, 0, 0.078, 0.078, 0.091, sphere);
    part(
      root,
      gold,
      side * 0.153,
      1.405,
      0,
      0.129,
      0.011,
      0.094,
      sphere,
    ).rotation.z = -side * 0.26;
    part(root, kit, side * 0.169, 1.111, 0, 0.017, 0.194, 0.069, sphere);
  }
  part(head, batting ? navy : cloth, 0, 0.226, 0, 0.125, 0.112, 0.138, sphere);
  part(head, navy, 0, 0.202, -0.127, 0.128, 0.014, 0.079, sphere);
  part(head, gold, 0, 0.25, -0.135, 0.017, 0.021, 0.004, sphere);
  if (batting) {
    for (let j = 0; j < 4; j++) {
      const bar = new T.Mesh(
        new T.TorusGeometry(0.147, 0.0035, 5, 24, Math.PI),
        new T.MeshStandardMaterial({ color: 0x93a0aa, metalness: 0.55 }),
      );
      bar.rotation.x = -Math.PI / 2;
      bar.position.y = 0.017 + j * 0.031;
      bar.scale.y = 1.2;
      head.add(bar);
    }
    for (const side of [-1, 1]) {
      part(head, navy, 0.112 * side, 0.145, 0, 0.024, 0.068, 0.055, sphere);
      part(
        head,
        "#89939b",
        side * 0.113,
        0.096,
        -0.111,
        0.004,
        0.165,
        0.004,
        cylinder,
      ).rotation.x = 0.33;
    }
  }
  const label = document.createElement("canvas");
  label.width = 384;
  label.height = 384;
  const pen = label.getContext("2d")!;
  const print = new T.CanvasTexture(label);
  print.colorSpace = T.SRGBColorSpace;
  const mark = new T.Mesh(
    new T.PlaneGeometry(0.254, 0.288),
    new T.MeshBasicMaterial({
      map: print,
      transparent: true,
      depthWrite: false,
    }),
  );
  root.add(mark);
  mark.position.set(0, 1.248, 0.154);
  mark.rotation.x = 0.17;
  let previous = "";
  function identify(name: string, number: number) {
    if (previous === name + number) return;
    previous = name + number;
    pen.clearRect(0, 0, 384, 384);
    pen.textAlign = "center";
    pen.fillStyle = "#ffe7ac";
    pen.font = "900 55px Arial";
    pen.fillText(name.split(" ").at(-1)!.toUpperCase(), 192, 68, 358);
    pen.font = "900 263px Arial";
    pen.fillStyle = "white";
    pen.fillText(String(number), 192, 309);
    pen.font = "bold 32px Arial";
    pen.fillText("S P L", 192, 362);
    print.needsUpdate = true;
  }
  identify("SPL", batting ? 1 : 9);
  const legs = [-1, 1].map((side) => {
    const leg = new T.Group();
    root.add(leg);
    leg.position.set(0.097 * side, 0.885, 0);
    const thigh = part(
      leg,
      cloth,
      0,
      -0.205,
      0,
      0.099,
      0.43,
      0.108,
      new T.CylinderGeometry(0.99, 0.75, 1, 16),
    );
    const ankle = new T.Group();
    leg.add(ankle);
    ankle.position.y = -0.83;
    part(ankle, "#f6f5ed", 0, 0.004, -0.051, 0.133, 0.103, 0.265, round);
    part(ankle, navy, 0, -0.041, -0.05, 0.14, 0.028, 0.273, round);
    part(ankle, kit, 0, 0.009, -0.051, 0.137, 0.025, 0.053, round);
    const lower = new T.Group();
    leg.add(lower);
    lower.position.y = -0.412;
    part(
      lower,
      cloth,
      0,
      -0.194,
      0,
      0.077,
      0.39,
      0.078,
      new T.CylinderGeometry(1, 0.69, 1, 16),
    );
    part(leg, cloth, 0, -0.41, 0, 0.078, 0.074, 0.08, sphere);
    part(
      leg,
      gold,
      side * 0.089,
      -0.181,
      0,
      0.011,
      0.361,
      0.025,
      round,
    ).rotation.z = -side * 0.049;
    if (batting) {
      part(lower, navy, 0, -0.153, -0.074, 0.151, 0.412, 0.076, round);
      for (let k = -2; k <= 2; k++)
        part(
          lower,
          "#243b64",
          k * 0.027,
          -0.175,
          -0.119,
          0.025,
          0.303,
          0.023,
          round,
        );
      for (const y of [-0.07, -0.26]) {
        part(lower, "#cfdaeb", 0, y, 0, 0.084, 0.034, 0.094, cylinder);
        part(lower, "#192c50", 0, y, -0.132, 0.15, 0.034, 0.021, round);
      }
      part(lower, navy, 0, 0.011, -0.089, 0.081, 0.074, 0.052, sphere);
    }
    return leg;
  });
  function step(i: number, z: number, lift: number) {
    const leg = legs[i],
      lower = leg.children[2],
      shoe = leg.children[1];
    const bend = Math.asin(T.MathUtils.clamp(z / 0.83, -0.9, 0.9));
    const fold = Math.min(0.78, Math.sqrt(lift * 2));
    leg.rotation.x = -bend + fold;
    lower.rotation.x = -2 * fold;
    shoe.position
      .set(0, -0.83 + lift, z)
      .applyAxisAngle(new T.Vector3(1, 0, 0), -leg.rotation.x);
    shoe.rotation.x = -leg.rotation.x;
    lower.scale.y = Math.max(
      0.8,
      shoe.position.distanceTo(lower.position) / 0.418,
    );
  }
  const arms = [-1, 1].map((side) => {
    const sleeve = part(
      root,
      cloth,
      0,
      0,
      0,
      0.078,
      0.3,
      0.078,
      new T.CylinderGeometry(0.84, 1, 1, 20),
    );
    part(sleeve, gold, 0, 0.435, 0, 0.88, 0.063, 0.88, cylinder);
    const forearm = part(
      root,
      skin,
      0,
      0,
      0,
      0.061,
      0.28,
      0.061,
      new T.CylinderGeometry(0.67, 1, 1, 16),
    );
    const glove = part(
      root,
      batting ? "#f3f5fc" : skin,
      0,
      0,
      0,
      0.113,
      0.13,
      0.118,
      round,
    );
    if (batting)
      for (let j = 0; j < 4; j++)
        part(glove, navy, 0, j * 0.19 - 0.29, 0.45, 0.94, 0.136, 0.23, round);
    const elbow = part(root, skin, 0, 0, 0, 0.062, 0.063, 0.063, sphere);
    return [sleeve, forearm, glove, elbow];
  });
  function reach(index: number, hand: T.Vector3) {
    const side = index * 2 - 1,
      shoulder = new T.Vector3(side * 0.207, 1.345, 0);
    const elbow = shoulder.clone().lerp(hand, 0.5);
    const width = Math.sqrt(
      Math.max(0, 0.315 ** 2 - shoulder.distanceToSquared(hand) * 0.25),
    );
    elbow.addScaledVector(
      new T.Vector3(side * 0.66, -0.8, 0.42).normalize(),
      width,
    );
    const [upper, lower, glove, joint] = arms[index];
    glove.position.copy(hand);
    joint.position.copy(elbow);
    for (const [i, bone] of [upper, lower].entries()) {
      const a = i ? elbow : shoulder,
        b = i ? hand : elbow;
      bone.position.copy(a).lerp(b, 0.5);
      bone.scale.y = a.distanceTo(b);
      bone.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        b.clone().sub(a).normalize(),
      );
    }
  }
  reach(0, new T.Vector3(-0.26, 0.79, -0.16));
  reach(1, new T.Vector3(0.26, 0.79, -0.16));
  return { root, legs, reach, identify, step, head };
}
export function shadow(scene: T.Scene, size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!,
    fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, "white");
  fade.addColorStop(1, "transparent");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 64, 64);
  const m = new T.Mesh(
    new T.CircleGeometry(size, 24),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(canvas),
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

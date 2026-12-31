import * as T from "three";
import type { Assets } from "./assets";
import type { BatPose } from "./motion";
import { random } from "./physics/match";
/** Willow bat. Origin at the top hand, blade toward -Y, face toward -Z. */
export function makeBat(assets: Assets) {
  const g = new T.Group(), p: number[] = [], uv: number[] = [], ix: number[] = [];
  const rows = 26, ring: [number, number][] = [[-1, 0], [-0.5, 0], [0, 0], [0.5, 0], [1, 0], [1, 0.55], [0.55, 0.8], [0, 1], [-0.55, 0.8], [-1, 0.55], [-1, 0]];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, y = -0.225 - 0.585 * t, w = 0.054 * Math.min(1, 0.36 + t * 7) * (t > 0.95 ? 1 - ((t - 0.95) / 0.05) ** 2 * 0.16 : 1), d = 0.02 + 0.044 * Math.exp(-(((t - 0.7) / 0.3) ** 2)) + 0.008 * (1 - t);
    ring.forEach(([a, b], k) => { p.push(a * w, y - (t > 0.99 ? 0 : 0) - 0.006 * (t > 0.95 ? 1 - a * a : 0), b * d - 0.004 * (1 - a * a)); uv.push(b === 0 ? 0.5 + a * 0.5 : 0.5 + a * 0.46, b === 0 ? 0.02 + t * 0.96 : 0.45 + t * 0.5); void k; });
    if (i) for (let k = 0; k < 10; k++) { const n = i * 11 + k, m = n - 11; ix.push(m, m + 1, n, m + 1, n + 1, n); }
  }
  for (const end of [0, rows]) { const c = p.length / 3, s = end * 11; p.push(0, p[s * 3 + 1], 0.012); uv.push(0.5, 0.9); for (let k = 0; k < 10; k++) end ? ix.push(s + k, s + k + 1, c) : ix.push(s + k + 1, s + k, c); }
  const blade = new T.BufferGeometry();
  blade.setAttribute("position", new T.Float32BufferAttribute(p, 3)); blade.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); blade.setIndex(ix); blade.computeVertexNormals();
  g.add(new T.Mesh(blade, new T.MeshStandardMaterial({ map: assets.bat, roughness: 0.42, side: T.DoubleSide })));
  const pts = Array.from({ length: 40 }, (_, i) => { const y = 0.055 - i * 0.0075; return new T.Vector2(i === 0 ? 0.001 : 0.0165 + 0.0012 * Math.cos(i * 2.4) + (i > 34 ? (i - 34) * 0.0012 : 0), y); });
  const handle = new T.Mesh(new T.LatheGeometry(pts.reverse(), 14), new T.MeshStandardMaterial({ color: 0xff6a2b, roughness: 0.75 }));
  handle.scale.z = 0.9;
  g.add(handle);
  g.traverse((o) => { if (o instanceof T.Mesh) { o.castShadow = o.receiveShadow = true; } });
  const m = new T.Matrix4();
  return {
    group: g,
    set(b: BatPose) { const y = b.down.clone().negate(), z = b.face.clone().negate(), x = y.clone().cross(z).normalize(); g.position.copy(b.top); g.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z)); },
  };
}
export function makeBall() {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f4f2ec"; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(110,100,80,${random(i) * 0.16})`; g.fillRect(random(i + 1) * 512, random(i + 2) * 256, 2 + random(i + 3) * 5, 2); }
  g.fillStyle = "#d9d5c8"; g.fillRect(0, 112, 512, 32);
  g.strokeStyle = "#1d6b46"; g.lineWidth = 2.4;
  for (const y of [115, 122, 134, 141]) for (let x = 0; x < 512; x += 8) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5, y); g.stroke(); }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const ball = new T.Mesh(new T.SphereGeometry(0.036, 32, 20), new T.MeshStandardMaterial({ map, roughness: 0.34, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.16 }));
  ball.castShadow = true;
  return ball;
}
/** LED stumps and bails that really scatter. */
export function makeWicket(z: number) {
  const g = new T.Group(), wood = new T.MeshStandardMaterial({ color: 0x14264a, roughness: 0.32 }), cap = new T.MeshStandardMaterial({ color: 0xd8a24a, roughness: 0.3, metalness: 0.45, emissive: 0x3a2408 }), led = new T.MeshStandardMaterial({ color: 0xe2ab52, roughness: 0.3, metalness: 0.35, emissive: 0xff2010, emissiveIntensity: 0 });
  g.position.z = z;
  const stumps = [-0.09, 0, 0.09].map((x) => {
    const s = new T.Group(), post = new T.Mesh(new T.CylinderGeometry(0.0185, 0.0185, 0.6, 16), wood), top = new T.Mesh(new T.CylinderGeometry(0.0185, 0.0185, 0.1, 16), led), foot = new T.Mesh(new T.CylinderGeometry(0.0189, 0.0189, 0.045, 16), cap);
    post.position.y = 0.3; top.position.y = 0.655; foot.position.y = 0.52; const low = foot.clone(); low.position.y = 0.3; s.add(post, top, foot, low); s.position.x = x; g.add(s); return s;
  });
  const bail = new T.LatheGeometry([[0.001, -0.055], [0.006, -0.053], [0.0065, -0.034], [0.0095, -0.03], [0.0095, 0.03], [0.0065, 0.034], [0.006, 0.053], [0.001, 0.055]].map(([a, b]) => new T.Vector2(a, b)), 12);
  const bails = [-0.045, 0.045].map((x) => { const b = new T.Mesh(bail, led); b.position.set(x, 0.712, 0); b.rotation.z = Math.PI / 2; g.add(b); return b; });
  g.traverse((o) => { if (o instanceof T.Mesh) o.castShadow = true; });
  return {
    group: g,
    /** `t` seconds since the bails went, or negative while standing. */
    set(t: number, push: number, hitX: number) {
      const hit = t >= 0;
      led.emissiveIntensity = hit ? 5 * (0.65 + 0.35 * Math.sign(Math.sin(t * 26))) : 0;
      bails.forEach((b, i) => {
        const x = i ? 0.045 : -0.045;
        if (!hit) { b.position.set(x, 0.712, 0); b.rotation.set(0, 0, Math.PI / 2); return; }
        const vy = 2.6 + i * 0.5, land = (vy + Math.sqrt(vy * vy + 19.62 * 0.7)) / 9.81, u = Math.min(t, land), slide = Math.max(0, 1 - Math.exp(-(t - land) * 4)) * (t > land ? 0.3 : 0);
        b.position.set(x + (i ? 0.7 : -0.5) * u + slide * (i ? 1 : -1) * 0.3, Math.max(0.01, 0.712 + vy * u - 4.905 * u * u), push * (1.5 + i * 0.6) * u + slide * push);
        b.rotation.set(u * 17, u * 9 * (i ? 1 : -1), Math.PI / 2);
      });
      stumps.forEach((s, i) => { const near = hit && push > 0.6 ? Math.exp(-(((s.position.x - hitX) / 0.07) ** 2)) : 0, u = hit ? 1 - Math.exp(-t * 7) : 0; s.rotation.x = Math.sign(push) * u * (near > 0.5 ? 1.25 * near : 0.12 * near); s.rotation.z = u * near * (i - 1) * 0.25; });
    },
  };
}
/** Tapered streak behind the ball. */
export function makeTrail(scene: T.Scene) {
  const N = 22, geo = new T.BufferGeometry(), pos = new Float32Array(N * 6), alpha = new Float32Array(N * 2), ix: number[] = [];
  for (let i = 0; i < N; i++) { alpha[i * 2] = alpha[i * 2 + 1] = (1 - i / (N - 1)) ** 1.6; if (i) { const n = i * 2; ix.push(n - 2, n - 1, n, n - 1, n + 1, n); } }
  geo.setAttribute("position", new T.BufferAttribute(pos, 3)); geo.setAttribute("alpha", new T.BufferAttribute(alpha, 1)); geo.setIndex(ix);
  const mesh = new T.Mesh(geo, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: "attribute float alpha;varying float a;void main(){a=alpha;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying float a;void main(){gl_FragColor=vec4(vec3(.75,.95,1.)*a*.55,a);}" }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  return {
    mesh,
    set(at: (back: number) => T.Vector3 | null, eye: T.Vector3) {
      let last = at(0);
      if (!last) return void (mesh.visible = false);
      mesh.visible = true;
      const near = Math.max(0.3, eye.distanceTo(last) * 0.045), prev = last.clone();
      for (let i = 0; i < N; i++) {
        const p: T.Vector3 = at(i) ?? last!, dir = i ? prev.clone().sub(p) : last!.clone().sub(at(1) ?? last!), side = dir.cross(eye.clone().sub(p)).normalize().multiplyScalar(0.03 * near * (1 - i / N));
        pos.set([p.x + side.x, p.y + side.y, p.z + side.z, p.x - side.x, p.y - side.y, p.z - side.z], i * 6);
        prev.copy(p); last = p;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
/** Dust, turf and confetti: one point cloud, positions worked out from time so replays match exactly. */
export function makeBursts(scene: T.Scene) {
  const N = 700, geo = new T.BufferGeometry(), pos = new Float32Array(N * 3), col = new Float32Array(N * 4), size = new Float32Array(N);
  geo.setAttribute("position", new T.BufferAttribute(pos, 3)); geo.setAttribute("tint", new T.BufferAttribute(col, 4)); geo.setAttribute("size", new T.BufferAttribute(size, 1));
  const m = new T.Points(geo, new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: "attribute vec4 tint;attribute float size;varying vec4 c;void main(){c=tint;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=size*600./-p.z;gl_Position=projectionMatrix*p;}", fragmentShader: "varying vec4 c;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(c.rgb,c.a*smoothstep(.5,.12,d));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
  m.frustumCulled = false;
  scene.add(m);
  let n = 0;
  return {
    start() { n = 0; },
    dust(at: T.Vector3, t: number, count: number, colour: T.Color, power = 1, seed = 1) {
      if (t < 0 || t > 1.4) return;
      for (let i = 0; i < count && n < N; i++, n++) {
        const a = random(seed + i) * 6.28, s = (0.25 + random(seed + i + 50)) * power, slow = (1 - Math.exp(-t * 5)) / 5, grit = i % 3 === 0;
        pos.set([at.x + Math.cos(a) * s * slow * 1.6, Math.max(0.01, at.y + (0.8 + random(seed + i + 90) * 1.8) * power * slow * (grit ? 1.8 : 1) - (grit ? 3.5 : 0.15) * t * t), at.z + (Math.sin(a) * s * 1.2 + 1.2 * power) * slow * 1.5], n * 3);
        col.set([colour.r, colour.g, colour.b, (grit ? 0.8 : 0.24) * Math.max(0, 1 - t / (grit ? 0.7 : 1.4))], n * 4);
        size[n] = grit ? 0.012 : 0.05 + t * 0.2 * power;
      }
    },
    done() { geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = geo.attributes.tint.needsUpdate = geo.attributes.size.needsUpdate = true; m.visible = n > 0; },
  };
}

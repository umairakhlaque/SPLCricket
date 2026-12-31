import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Assets } from "./assets";
import { random } from "./physics/match";

export type Mood = { cheer: number; time: number; tension: number };
const SKY = /* glsl */ `
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=p*2.03+7.1;a*=.5;}return s;}
vec3 sky(vec3 d,float night){
  float h=max(d.y,0.);float sun=max(dot(normalize(vec3(d.x,0.,d.z)),normalize(vec3(.42,0.,-1.))),0.);
  float west=pow(sun,2.)+.55*pow(max(dot(normalize(vec3(d.x,0.,d.z)),normalize(vec3(-.62,0.,1.))),0.),2.);west=clamp(west,0.,1.);
  vec3 dusk=mix(mix(vec3(.20,.17,.30),vec3(1.02,.40,.26),west),mix(vec3(.10,.13,.30),vec3(.36,.19,.36),west),smoothstep(0.,.13,h));
  dusk=mix(dusk,vec3(.026,.066,.185),smoothstep(.07,.30,h));dusk=mix(dusk,vec3(.010,.022,.075),smoothstep(.35,.95,h));
  vec3 day=mix(vec3(.66,.80,.93),vec3(.085,.27,.66),smoothstep(0.,.62,h));
  vec2 uv=d.xz/(h+.16)*1.15;float body=fbm(uv+vec2(3.,1.)),edge=fbm(uv*2.3+9.);float c=smoothstep(.44,.72,body+.12*(edge-.5));
  float rim=smoothstep(.42,.56,body)*(1.-smoothstep(.56,.76,body));
  vec3 lit=mix(vec3(.045,.055,.12),vec3(.16,.09,.17),west)*(.6+.7*edge)+rim*mix(vec3(.05,.06,.14),vec3(1.25,.42,.36),west)*smoothstep(.62,.03,h)*(.5+.8*edge);
  dusk=mix(dusk,lit,c*.86*smoothstep(.0,.06,h));day=mix(day,vec3(1.,.99,.97)*(.70+.46*edge),c*.86*smoothstep(0.,.10,h));
  return mix(day,dusk,night);
}`;
const v3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
function canvas(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d")!);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function box(w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) {
  const g = new T.BoxGeometry(w, h, d);
  g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}
/** Bearing 0 is behind the bowler (-Z), positive clockwise from above toward +X. */
const at = (bearing: number, r: number, y = 0) => v3(Math.sin(bearing) * r, y, -Math.cos(bearing) * r);
const GAP = 0.37, SCREENS = [{ b: 0.315, r: 87, y: 14.6, k: 0.72 }, { b: -2.83, r: 87, y: 14.6, k: 0.72 }];
/** The upper tier opens at both ends for the pavilions, the sky and the town. */
const inPavilion = (b: number) => Math.min(Math.abs(b), Math.abs(Math.abs(b) - Math.PI)) < GAP;
const sight = (b: number) => Math.min(Math.abs(b), Math.abs(Math.abs(b) - Math.PI)) < 0.105;
const LOWER = { r: 73.5, y: 1.5, rows: 15, tread: 0.86, rise: 0.4 }, UPPER = { r: 85, y: 10.4, rows: 15, tread: 0.86, rise: 0.56 };

export function ground(scene: T.Scene, renderer: T.WebGLRenderer, assets: Assets, night: boolean, home: string, away: string, pitch: string) {
  const own: { dispose(): void }[] = [], keep = <A extends { dispose(): void }>(a: A) => (own.push(a), a);
  const u = { night: { value: night ? 1 : 0 }, time: { value: 0 }, cheer: { value: 0 }, tension: { value: 0 } };
  // ---- sky and the light it gives
  const skyMat = keep(new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: u, toneMapped: true,
    vertexShader: "varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}",
    fragmentShader: `varying vec3 d;uniform float night;${SKY}void main(){gl_FragColor=vec4(sky(normalize(d),night)*mix(1.,.80,night),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  const dome = new T.Mesh(keep(new T.SphereGeometry(1, 48, 32)), skyMat);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);
  const probe = new T.Scene(), probeSky = new T.Mesh(new T.SphereGeometry(60, 32, 24), new T.ShaderMaterial({
    side: T.BackSide, uniforms: u, vertexShader: "varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec3 d;uniform float night;${SKY}void main(){vec3 n=normalize(d);vec3 c=n.y>0.?sky(n,night):mix(vec3(.05,.09,.03),vec3(.012,.026,.010),night);float band=smoothstep(.0,.04,n.y)*smoothstep(.30,.20,n.y);c=mix(c,mix(vec3(.20,.21,.24),vec3(.07,.075,.10),night),band*.8);gl_FragColor=vec4(c,1.);}`,
  }));
  probe.add(probeSky);
  const towers = [0.33, 1.5, 2.81, -2.81, -1.5, -0.33].map((b) => at(b, 101, 0));
  if (night) for (const t of towers) {
    const lamp = new T.Mesh(new T.PlaneGeometry(9, 6), new T.MeshBasicMaterial({ color: new T.Color(26, 27, 30), side: T.DoubleSide }));
    lamp.position.copy(t).setY(40).multiplyScalar(0.5);
    lamp.lookAt(0, 0, 0);
    probe.add(lamp);
  }
  const pmrem = new T.PMREMGenerator(renderer), env = keep(pmrem.fromScene(probe, 0.01, 0.1, 100));
  pmrem.dispose();
  scene.environment = env.texture;
  scene.environmentIntensity = night ? 0.62 : 0.95;
  scene.fog = new T.FogExp2(night ? 0x141b2c : 0xb4c8d6, night ? 0.0019 : 0.0012);
  const lights: T.DirectionalLight[] = [];
  const add = (p: T.Vector3, colour: number, power: number) => {
    const l = new T.DirectionalLight(colour, power);
    l.position.copy(p);
    scene.add(l, l.target);
    lights.push(l);
    return l;
  };
  const from = night ? towers[4].clone().setY(74) : v3(-52, 62, 38);
  const key = add(from, night ? 0xf2f6ff : 0xfff0d6, night ? 2.5 : 3.7);
  if (night) { add(towers[1].clone().setY(48), 0xe4eeff, 1.25); add(towers[3].clone().setY(48), 0xfff4e2, 0.95); add(towers[0].clone().setY(40), 0xffd9b8, 0.75); }
  else add(v3(40, 26, -50), 0xbfd6ff, 0.55);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 10, far: 230 });
  key.shadow.normalBias = 0.022;
  key.shadow.radius = night ? 3 : 2;
  const offset = from.clone().normalize().multiplyScalar(110);
  /** Shadows follow the action, snapped to texels so they do not shimmer. */
  const focus = (p: T.Vector3, size = 17) => {
    const cam = key.shadow.camera, step = (size * 2) / 2048;
    if (cam.right !== size) { Object.assign(cam, { left: -size, right: size, top: size, bottom: -size }); cam.updateProjectionMatrix(); }
    const x = Math.round(p.x / step / 8) * step * 8, z = Math.round(p.z / step / 8) * step * 8;
    key.target.position.set(x, 0, z);
    key.position.set(x, 0, z).add(offset);
    key.target.updateMatrixWorld();
  };
  // ---- outfield
  const grassMat = keep(new T.MeshStandardMaterial({ map: assets.turf, normalMap: assets.turfNormal, roughness: 0.93, envMapIntensity: 0.55, normalScale: new T.Vector2(0.9, 0.9) }));
  grassMat.onBeforeCompile = (s) => {
    s.uniforms.night = u.night;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 wp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 wp;uniform float night;
float gh(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5453);}
float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y);}`)
      .replace("#include <map_fragment>", `
vec2 p=wp.xz;float far=smoothstep(6.,38.,length(vViewPosition));
vec3 a=texture2D(map,p*.62).rgb,b=texture2D(map,mat2(.8,-.6,.6,.8)*p*.171+.37).rgb,c=texture2D(map,mat2(.6,.8,-.8,.6)*p*.047).rgb;
vec3 g=mix(a,b*1.02,.30+.35*far);g*=.72+.62*c.g/.36*.62;
float big=gn(p*.09)+.5*gn(p*.23+4.);g*=.84+.2*big;g=mix(g,g*vec3(1.22,1.05,.72),smoothstep(.95,1.35,gn(p*.05+9.)+.5*gn(p*.31))*.4);
// Mowing: blades lean away from or toward the camera
vec2 view=normalize(wp.xz-cameraPosition.xz);float band=sin(p.y*3.14159/5.2),cross2=sin(p.x*3.14159/7.4);
float sx=smoothstep(-.14,.14,band),sy=smoothstep(-.14,.14,cross2);
float lay=mix(-1.,1.,sx)*.62*abs(view.y)+mix(-1.,1.,sy)*.5*abs(view.x)+mix(-1.,1.,sx)*mix(-1.,1.,sy)*.18;
g*=1.+lay*.27;g=mix(g,g*vec3(1.1,1.05,.8),max(lay,0.)*.35);
// Cut strips of the square
float sq=smoothstep(11.9,11.3,abs(p.y))*smoothstep(16.9,16.5,abs(p.x));float id=floor(p.x/3.05+.5);float line=smoothstep(.0,.05,abs(fract(p.x/3.05+.5)-.5)*-1.+.5);
vec3 strip=mix(g*vec3(1.35,1.18,1.0),vec3(.30,.27,.13)*(.75+.5*a.g/.36*.5),.12+.42*gh(vec2(id,3.))*step(.5,abs(id)));
g=mix(g,strip*(.86+.14*line),sq*.85);
float ends=smoothstep(3.6,1.2,length(vec2(p.x*.8,abs(p.y)-12.6)));g=mix(g,g*vec3(1.3,1.02,.75),ends*.45*(.5+gn(p*2.)));
g*=.9+.2*gn(p*7.)*(1.-far*.5);g=mix(vec3(dot(g,vec3(.3,.6,.1))),g,.86)*vec3(1.06,1.,.98);diffuseColor.rgb*=g*1.14;`)
      .replace("#include <normal_fragment_maps>", `
vec3 n1=texture2D(normalMap,wp.xz*.62).xyz*2.-1.;float fade=1.-smoothstep(5.,30.,length(vViewPosition));
normal=normalize((viewMatrix*vec4(normalize(vec3(n1.x*.8*fade,1.,-n1.y*.8*fade)),0.)).xyz);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=roughness;");
  };
  const grass = new T.Mesh(keep(new T.CircleGeometry(75, 96)), grassMat);
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  scene.add(grass);
  // Upright tufts round the square give low cameras real blades to look through.
  const tuft = keep(new T.BufferGeometry()), tv: number[] = [], tn: number[] = [], tc: number[] = [];
  for (let k = 0; k < 7; k++) {
    const a = random(k + 5) * 6.28, w = 0.0026, hh = 0.013 + random(k + 60) * 0.014, x = (random(k + 9) - 0.5) * 0.09, z = (random(k + 19) - 0.5) * 0.09, lean = (random(k + 31) - 0.5) * 0.03;
    const c = Math.cos(a) * w, s = Math.sin(a) * w;
    tv.push(x - c, 0, z - s, x + c, 0, z + s, x + lean, hh, z + lean * 0.7);
    tn.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    tc.push(0.10, 0.20, 0.045, 0.10, 0.20, 0.045, 0.30, 0.50, 0.13);
  }
  for (const [n, d] of [["position", tv], ["normal", tn], ["color", tc]] as const) tuft.setAttribute(n, new T.Float32BufferAttribute(d, 3));
  const blades = keep(new T.InstancedMesh(tuft, keep(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.8, envMapIntensity: 0.5 })), 30000));
  (blades.material as T.Material).onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);vec3 nonPerturbedNormal=normal;"); };
  const dummy = new T.Object3D(), tint = new T.Color();
  for (let i = 0; i < blades.count; i++) {
    let x = (random(i * 3 + 1) * 2 - 1) * 9, z = (random(i * 3 + 2) * 2 - 1) * 16;
    if (Math.abs(x) < 1.62 && Math.abs(z) < 11.4) x = Math.sign(x || 1) * (1.6 + random(i + 77) * 7);
    dummy.position.set(x, 0, z);
    dummy.rotation.y = random(i + 4) * 6.28;
    dummy.scale.setScalar(0.65 + random(i + 8) * 0.8);
    dummy.updateMatrix();
    blades.setMatrixAt(i, dummy.matrix);
    blades.setColorAt(i, tint.setRGB(0.8 + random(i + 2) * 0.5, 0.85 + random(i + 3) * 0.3, 0.7 + random(i) * 0.4));
  }
  blades.receiveShadow = true;
  scene.add(blades);
  // ---- pitch, creases, rope, circle
  const tone = { Hard: 0xfffaf0, Green: 0xc3dcae, Dry: 0xffeccb, Damp: 0xb39a86 }[pitch] ?? 0xffffff;
  const soil = new T.Color(tone).multiplyScalar(pitch === "Damp" ? 1 : 1.16);
  const strip = new T.Mesh(keep(new T.PlaneGeometry(3.05, 22.56)), keep(new T.MeshStandardMaterial({ map: assets.pitch, normalMap: assets.pitchNormal, normalScale: new T.Vector2(0.8, 0.8), color: soil, transparent: true, roughness: pitch === "Damp" ? 0.62 : 0.88, envMapIntensity: 0.6, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false })));
  strip.rotation.x = -Math.PI / 2;
  strip.position.y = 0.006;
  strip.receiveShadow = true;
  scene.add(strip);
  const paint: T.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    paint.push(box(2.64, 0.004, 0.05, 0, 0.009, 10.06 * s), box(3.66, 0.004, 0.05, 0, 0.009, 8.84 * s));
    for (const x of [-1.32, 1.32]) paint.push(box(0.05, 0.004, 2.44, x, 0.009, 10.05 * s));
    for (const x of [-0.89, 0.89]) paint.push(box(0.03, 0.004, 0.5, x, 0.009, 8.55 * s));
  }
  const chalk = keep(new T.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, color: 0xe9e8e0, roughness: 0.95, map: keep(canvas(64, 64, (g) => { g.fillStyle = "#fff"; g.fillRect(0, 0, 64, 64); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(150,130,95,${random(i) * 0.5})`; g.fillRect(random(i + 1) * 64, random(i + 2) * 64, 1 + random(i + 3) * 3, 1 + random(i + 4) * 2); } })) }));
  const lines = new T.Mesh(keep(mergeGeometries(paint)), chalk);
  lines.receiveShadow = true;
  lines.renderOrder = 1;
  scene.add(lines);
  const disc = keep(new T.InstancedMesh(keep(new T.CylinderGeometry(0.11, 0.12, 0.012, 14)), keep(new T.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.6 })), 56));
  for (let i = 0; i < 56; i++) {
    const s = (i / 56) * (2 * Math.PI * 27.4 + 40.24), arc = Math.PI * 27.4;
    let x: number, z: number;
    if (s < arc) { const a = s / 27.4; x = 27.4 * Math.cos(a); z = 10.06 + 27.4 * Math.sin(a); }
    else if (s < arc + 20.12) { x = -27.4; z = 10.06 - (s - arc); }
    else if (s < 2 * arc + 20.12) { const a = Math.PI + (s - arc - 20.12) / 27.4; x = 27.4 * Math.cos(a); z = -10.06 + 27.4 * Math.sin(a); }
    else { x = 27.4; z = -10.06 + (s - 2 * arc - 20.12); }
    dummy.position.set(x, 0.02, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); disc.setMatrixAt(i, dummy.matrix);
  }
  scene.add(disc);
  const foam: T.BufferGeometry[] = [];
  for (let i = 0; i < 120; i++) { const a = (i / 120) * 2 * Math.PI; const g = new T.CylinderGeometry(0.17, 0.17, 3.36, 3, 1); g.rotateZ(Math.PI / 2); g.rotateX(-Math.PI / 2); g.scale(1, 0.8, 1); g.rotateY(-a); g.translate(Math.sin(a) * 65, 0.07, -Math.cos(a) * 65); g.deleteAttribute("uv"); const col = new T.Color(i % 6 === 0 ? "#ff7a2a" : i % 6 === 3 ? home : "#f1f3f5"), n = g.attributes.position.count; g.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: n }, () => [col.r, col.g, col.b]).flat(), 3)); foam.push(g); }
  const rope = new T.Mesh(keep(mergeGeometries(foam)), keep(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })));
  scene.add(rope);
  // ---- LED boards
  const ads = (list: [string, string, string][]) => { const t = keep(canvas(4096, 96, (g) => { list.forEach(([text, ink, back], i) => { const w = 4096 / list.length, f = g.createLinearGradient(i * w, 0, i * w + w, 0); f.addColorStop(0, back); f.addColorStop(1, "#050d1c"); g.fillStyle = f; g.fillRect(i * w, 0, w, 96); g.fillStyle = ink; g.font = "italic 900 66px Arial"; g.textAlign = "center"; g.fillText(text, i * w + w / 2, 71, w - 50); }); })); t.wrapS = T.RepeatWrapping; return t; };
  const idle = ads([["SPL T20", "#7dffd2", "#063a4c"], ["SOLIHULL PREMIER LEAGUE", "#ffffff", "#10254a"], ["SEASON 2027", "#ff9b4a", "#3a1408"], ["PLAY LOUD", "#ffffff", "#0b5d5a"], ["SPL T20", "#ffffff", "#0c2c66"], ["THE MIDLANDS' GAME", "#7dffd2", "#0b1c38"]]);
  const flash: Record<string, T.Texture> = {
    Six: ads(Array.from({ length: 6 }, (_, i) => ["SIX!", i % 2 ? "#fff" : "#0a1428", i % 2 ? "#ff5a1f" : "#ffc02e"])),
    Four: ads(Array.from({ length: 6 }, (_, i) => ["FOUR!", i % 2 ? "#fff" : "#04222b", i % 2 ? "#0a8f84" : "#6dffd9"])),
    Out: ads(Array.from({ length: 6 }, (_, i) => ["WICKET!", "#fff", i % 2 ? "#c3132f" : "#54071a"])),
  };
  const glow = (t: T.Texture, power: number) => keep(new T.MeshBasicMaterial({ map: t, color: new T.Color(power, power, power), side: T.DoubleSide }));
  const led = glow(idle, night ? 1.25 : 0.8), ribbon = glow(idle, night ? 1.3 : 0.75);
  const band = (r: number, y: number, h: number, rep: number, m: T.Material, skip: (b: number) => boolean, seg = 144) => {
    const p: number[] = [], uv: number[] = [], ix: number[] = [];
    for (let i = 0; i < seg; i++) { const a = (i / seg) * 2 * Math.PI - Math.PI, b = ((i + 1) / seg) * 2 * Math.PI - Math.PI; if (skip((a + b) / 2)) continue; const A = at(a, r), B = at(b, r), n = p.length / 3; p.push(A.x, y, A.z, B.x, y, B.z, B.x, y + h, B.z, A.x, y + h, A.z); const s = (i / seg) * rep, t = ((i + 1) / seg) * rep; uv.push(s, 0, t, 0, t, 1, s, 1); ix.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    const g = keep(new T.BufferGeometry()); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); const o = new T.Mesh(g, m); scene.add(o); return o;
  };
  band(68.5, 0.06, 0.92, 4, led, (b) => Math.min(Math.abs(b), Math.abs(Math.abs(b) - Math.PI)) < 0.09);
  // ---- bowl
  const concrete = keep(new T.MeshStandardMaterial({ color: night ? 0x59616f : 0xa3a9b0, roughness: 0.92, side: T.DoubleSide })), seats = keep(new T.MeshStandardMaterial({ roughness: 0.75, side: T.DoubleSide, map: keep(canvas(512, 32, (g) => { g.fillStyle = "#0d1c33"; g.fillRect(0, 0, 512, 32); for (let i = 0; i < 32; i++) { g.fillStyle = i % 16 < 1 ? "#6a717c" : "#123a63"; g.fillRect(i * 16 + 1, 3, 13, 29); } })) }));
  seats.map!.wrapS = seats.map!.wrapT = T.RepeatWrapping;
  const tier = (o: typeof LOWER, skip: (b: number) => boolean) => {
    const seg = 180, p: number[] = [], uv: number[] = [], ix: number[] = [];
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * 2 * Math.PI - Math.PI, b = ((i + 1) / seg) * 2 * Math.PI - Math.PI;
      if (skip((a + b) / 2)) continue;
      for (let k = 0; k < o.rows; k++) {
        const r = o.r + k * o.tread, y = o.y + k * o.rise, n = p.length / 3;
        for (const [rr, yy, v] of [[r, y - o.rise, 0], [r, y, 0.9], [r + o.tread, y, 1]]) for (const e of [a, b]) { const q = at(e, rr, yy); p.push(q.x, q.y, q.z); uv.push((e * rr) / 9.5, v); }
        ix.push(n, n + 2, n + 1, n + 1, n + 2, n + 3, n + 2, n + 4, n + 3, n + 3, n + 4, n + 5);
      }
    }
    const g = keep(new T.BufferGeometry()); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); scene.add(new T.Mesh(g, seats));
  };
  tier(LOWER, sight);
  tier(UPPER, (b) => inPavilion(b));
  const wall = keep(canvas(1024, 128, (g) => { g.fillStyle = "#141b27"; g.fillRect(0, 0, 1024, 128); for (let i = 0; i < 16; i++) { const lit = random(i + 3); const f = g.createLinearGradient(0, 20, 0, 110); f.addColorStop(0, lit > 0.25 ? "#ffd9a0" : "#22344a"); f.addColorStop(1, lit > 0.25 ? "#8a5a2a" : "#101c2a"); g.fillStyle = f; g.fillRect(i * 64 + 4, 18, 56, 92); g.fillStyle = "#0a0f18"; for (let k = 0; k < 5; k++) { const x = i * 64 + 8 + random(i * 7 + k) * 44, h = 22 + random(k + i) * 16; g.fillRect(x, 110 - h, 7, h); g.beginPath(); g.arc(x + 3.5, 106 - h, 4, 0, 7); g.fill(); } } }));
  wall.wrapS = T.RepeatWrapping;
  band(86, 7.1, 2.8, 14, glow(wall, night ? 1.15 : 0.45), inPavilion);
  band(84.6, 9.55, 0.85, 4, ribbon, inPavilion);
  band(73.2, 0, 1.15, 30, concrete, () => false);
  const build: T.BufferGeometry[] = [], roofs: T.BufferGeometry[] = [];
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * 2 * Math.PI - Math.PI + 0.05;
    if (inPavilion(a) || inPavilion(a + 0.03) || inPavilion(a - 0.03)) continue;
    const p = at(a, 99), beam = new T.BoxGeometry(0.35, 0.8, 23); beam.rotateX(0.075); beam.rotateY(-a); const c = at(a, 89.5, 24.6); beam.translate(c.x, c.y, c.z);
    build.push(box(0.6, 25, 0.8, p.x, 12.5, p.z, -a), beam);
    const strut = new T.BoxGeometry(0.22, 0.22, 13); strut.rotateX(-0.5); strut.rotateY(-a); const d = at(a, 93, 27); strut.translate(d.x, d.y, d.z); build.push(strut);
    const roof = new T.BoxGeometry(10.9, 0.16, 24); roof.rotateX(0.075); roof.rotateY(-a - 0.052); const e = at(a + 0.052, 90, 25.2); roof.translate(e.x, e.y, e.z); roofs.push(roof);
  }
  const steel = keep(new T.MeshStandardMaterial({ color: night ? 0xaab4c4 : 0xe3e7ea, roughness: 0.5, metalness: 0.2 }));
  scene.add(new T.Mesh(keep(mergeGeometries(build)), steel), new T.Mesh(keep(mergeGeometries(roofs)), keep(new T.MeshStandardMaterial({ color: night ? 0xa9b2c2 : 0xf4f5f3, emissive: night ? 0x232c3d : 0x55565a, roughness: 0.6, side: T.DoubleSide }))));
  const lampGeo: T.BufferGeometry[] = [];
  for (let i = 0; i < 60; i++) { const a = (i / 60) * 2 * Math.PI - Math.PI; if (inPavilion(a)) continue; const p = at(a, 78.6, 24.1); lampGeo.push(box(7.6, 0.2, 0.34, p.x, p.y, p.z, -a)); }
  scene.add(new T.Mesh(keep(mergeGeometries(lampGeo)), keep(new T.MeshBasicMaterial({ color: night ? new T.Color(4.6, 4.7, 4.8) : new T.Color(0.9, 0.9, 0.9) }))));
  // ---- glazed pavilions at each end, with the town behind
  const room = (seed: number) => keep(canvas(1024, 96, (g) => {
    g.fillStyle = "#0a1420"; g.fillRect(0, 0, 1024, 96);
    for (let i = 0; i < 20; i++) { const x = i * 51.2, on = random(i + seed) > 0.16, f = g.createLinearGradient(0, 0, 0, 96); f.addColorStop(0, on ? "#ffe2b4" : "#33475c"); f.addColorStop(0.35, on ? "#c98f55" : "#2b3a4a"); f.addColorStop(1, on ? "#7a5130" : "#1a2734"); g.fillStyle = f; g.fillRect(x + 1.5, 2, 48, 94); if (on) { g.fillStyle = "#fff6e0"; g.fillRect(x + 8, 5, 12, 2); g.fillRect(x + 30, 5, 12, 2); } }
    for (let i = 0; i < 120; i++) { const x = random(i * 3 + seed) * 1024, h = 26 + random(i + seed) * 16; g.fillStyle = `rgba(${12 + random(i) * 40},${14 + random(i + 1) * 22},${24 + random(i + 2) * 26},.92)`; g.fillRect(x, 96 - h, 8, h); g.beginPath(); g.arc(x + 4, 93 - h, 3.8, 0, 7); g.fill(); }
    g.fillStyle = "rgba(150,190,220,.10)"; g.beginPath(); g.moveTo(0, 0); for (let i = 0; i < 7; i++) { g.rect(i * 150 + 20, 0, 34, 96); } g.fill();
  }));
  const frame = keep(new T.MeshStandardMaterial({ color: night ? 0xc3ccd8 : 0xf1f3f4, roughness: 0.42, metalness: 0.25 })), dark = keep(new T.MeshStandardMaterial({ color: 0x1a222d, roughness: 0.6 })), rail = keep(new T.MeshStandardMaterial({ color: 0x9fc4d8, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.26, depthWrite: false }));
  const soffit = keep(new T.MeshStandardMaterial({ color: 0xd9b88c, roughness: 0.6, emissive: night ? 0x6b4522 : 0x000000 }));
  const pavilion = (bearing: number, width: number, floors: number, sweep: number) => {
    const g = new T.Group(), body: T.BufferGeometry[] = [], posts: T.BufferGeometry[] = [], glass: T.BufferGeometry[] = [];
    g.position.copy(at(bearing, 92)); g.rotation.y = -bearing;
    body.push(box(width + 1, 7.6, 14, 0, 3.8, -2));
    for (let f = 0; f < floors; f++) {
      const w = width - f * sweep, y = 7.6 + f * 3.7, z = 4.6 - f * 1.5, map = room(f * 31 + Math.round(bearing * 10)), m = keep(new T.MeshBasicMaterial({ map, side: T.DoubleSide, color: night ? new T.Color(0.62, 0.6, 0.58) : new T.Color(0.3, 0.38, 0.46) })), pane = new T.Mesh(keep(new T.PlaneGeometry(w, 3.3)), m);
      map.wrapS = T.RepeatWrapping; map.repeat.set(w / 44, 1);
      pane.position.set(0, y + 1.75, z - 1.6); g.add(pane);
      for (const e of [-1, 1]) { const wing = new T.Mesh(keep(new T.PlaneGeometry(9, 3.3)), m); wing.rotation.y = e * 0.62; wing.position.set(e * (w / 2 + 3.65), y + 1.75, z - 4.2); g.add(wing); }
      posts.push(box(w + 4, 0.34, 3.6, 0, y, z), box(w + 4.4, 0.2, 0.2, 0, y + 1.16, z + 1.72));
      glass.push(box(w + 4, 0.95, 0.05, 0, y + 0.66, z + 1.7));
      for (let i = 0; i <= 12; i++) posts.push(box(0.16, 3.6, 0.2, -w / 2 + (i * w) / 12, y + 1.8, z - 1.45));
      for (const e of [-1, 1]) { const end = new T.BoxGeometry(9, 0.34, 3); end.rotateY(e * 0.62); end.translate(e * (w / 2 + 4.4), y, z - 2.7); posts.push(end); }
      body.push(box(w, 3.5, 9, 0, y + 1.75, z - 6.4));
    }
    // One long roof, lifted at the tips
    const top = 7.6 + floors * 3.7, half = width / 2 + 7, shape = new T.Shape([[-half, 1.5], [-half * 0.55, 0.35], [0, 0], [half * 0.55, 0.35], [half, 1.5], [half - 0.5, 1.9], [half * 0.5, 1.25], [0, 0.95], [-half * 0.5, 1.25], [-half + 0.5, 1.9]].map(([x, y]) => new T.Vector2(x, y)));
    const roof = new T.Mesh(keep(new T.ExtrudeGeometry(shape, { depth: 13, bevelEnabled: false })), frame); roof.position.set(0, top + 0.1, -7); g.add(roof);
    const under = new T.Mesh(keep(new T.PlaneGeometry(width, 10)), soffit); under.rotation.x = Math.PI / 2; under.position.set(0, top + 0.05, 0); g.add(under);
    g.add(new T.Mesh(keep(mergeGeometries(body)), dark), new T.Mesh(keep(mergeGeometries(posts)), frame), new T.Mesh(keep(mergeGeometries(glass)), rail));
    scene.add(g);
  };
  pavilion(Math.PI, 36, 3, 2.4);
  pavilion(0, 32, 2, 1.6);
  const brick = keep(canvas(256, 256, (g) => {
    g.fillStyle = "#5e3024"; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${90 + random(i) * 60},${44 + random(i) * 26},${32 + random(i) * 16},.5)`; g.fillRect(random(i + 3) * 256, Math.floor(random(i + 5) * 64) * 4, 9, 3); }
    for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) { g.fillStyle = "#bba98c"; g.fillRect(x * 64 + 19, y * 84 + 21, 26, 46); g.fillStyle = random(x + y * 5 + 2) > 0.5 ? "#ffc478" : "#1a222e"; g.fillRect(x * 64 + 22, y * 84 + 24, 20, 40); g.fillStyle = "#bba98c"; g.fillRect(x * 64 + 31, y * 84 + 24, 2, 40); }
  }));
  const brickMat = keep(new T.MeshStandardMaterial({ map: brick, emissiveMap: brick, emissive: night ? 0x4c4038 : 0x000000, roughness: 0.9 })), slate = keep(new T.MeshStandardMaterial({ color: night ? 0x3a4150 : 0x5a6068, roughness: 0.8 })), walls: T.BufferGeometry[] = [], tiles: T.BufferGeometry[] = [], leaves: T.Matrix4[] = [];
  const gable = (w: number, h: number, d: number) => { const g = new T.ExtrudeGeometry(new T.Shape([new T.Vector2(-w / 2, 0), new T.Vector2(w / 2, 0), new T.Vector2(0, h)]), { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g.toNonIndexed(); };
  for (const end of [0, Math.PI]) for (let i = 0; i < 12; i++) {
    const b = end - 0.42 + i * 0.076, p = at(b, 134 + random(i + end) * 14), w = 9 + random(i + 4) * 4, h = 11 + random(i + 7 + end) * 7, wallGeo = new T.BoxGeometry(w, h, 9).toNonIndexed(), cap = gable(w + 0.8, 3, 9.8);
    wallGeo.rotateY(-b); wallGeo.translate(p.x, h / 2, p.z); cap.rotateY(-b); cap.translate(p.x, h, p.z); walls.push(wallGeo); tiles.push(cap);
  }
  // The spire
  { const b = Math.PI + 0.245, p = at(b, 128), tower = new T.BoxGeometry(6, 27, 6).toNonIndexed(), cone = new T.ConeGeometry(4.1, 21, 8).toNonIndexed(); tower.rotateY(-b); tower.translate(p.x, 13.5, p.z); cone.translate(p.x, 37.5, p.z); walls.push(tower); tiles.push(cone); }
  scene.add(new T.Mesh(keep(mergeGeometries(walls)), brickMat), new T.Mesh(keep(mergeGeometries(tiles)), slate));
  for (const end of [0, Math.PI]) for (let i = 0; i < 150; i++) { const k = i + end * 90, p = at(end - 0.45 + random(k) * 0.9, 108 + random(k + 3) * 14, 5 + random(k + 5) * 9), s = 2 + random(k + 8) * 2.6; leaves.push(new T.Matrix4().compose(p, new T.Quaternion(), v3(s, s * 0.85, s))); }
  const trees = keep(new T.InstancedMesh(keep(new T.IcosahedronGeometry(1, 1)), keep(new T.MeshStandardMaterial({ color: night ? 0x22331d : 0x48692f, roughness: 1, flatShading: true })), leaves.length));
  leaves.forEach((m, i) => { trees.setMatrixAt(i, m); trees.setColorAt(i, tint.setRGB(0.7 + random(i) * 0.6, 0.75 + random(i + 1) * 0.45, 0.7)); });
  scene.add(trees);
  // ---- sight screens, big screens, dugouts
  for (const s of [-1, 1]) scene.add(new T.Mesh(keep(box(14, 7.4, 0.5, 0, 3.8, 71.5 * s)), keep(new T.MeshStandardMaterial({ color: night ? 0x0b0d12 : 0xeeeeea, roughness: 0.95 }))));
  const board = document.createElement("canvas"); board.width = 512; board.height = 256;
  const boardTex = keep(new T.CanvasTexture(board)); boardTex.colorSpace = T.SRGBColorSpace;
  for (const { b, r, y, k } of SCREENS) { const m = new T.Mesh(keep(new T.PlaneGeometry(17 * k, 8.5 * k)), glow(boardTex, night ? 1.2 : 0.9)); m.position.copy(at(b, r, y)); m.rotation.y = -b; scene.add(m); const back = new T.Mesh(keep(new T.BoxGeometry(17 * k + 0.8, 8.5 * k + 0.8, 0.8)), dark); back.position.copy(at(b, r + 0.6, y)); back.rotation.y = -b; scene.add(back); const leg = new T.Mesh(keep(new T.BoxGeometry(1, y, 1)), dark); leg.position.copy(at(b, r + 0.7, y / 2)); scene.add(leg); }
  let shown = "";
  const say = (big: string, small: string, colour: string) => {
    if (shown === big + small) return;
    shown = big + small;
    const g = board.getContext("2d")!, f = g.createLinearGradient(0, 0, 512, 256);
    f.addColorStop(0, "#06182f"); f.addColorStop(1, colour);
    g.fillStyle = f; g.fillRect(0, 0, 512, 256);
    g.textAlign = "center"; g.fillStyle = "#fff"; g.font = "italic 900 118px Arial"; g.fillText(big, 256, 150, 480); g.font = "800 34px Arial"; g.fillStyle = "#9dffe0"; g.fillText(small, 256, 214, 480);
    boardTex.needsUpdate = true;
    const t = flash[big === "SIX!" ? "Six" : big === "FOUR!" ? "Four" : big === "OUT!" ? "Out" : ""] ?? idle;
    led.map = ribbon.map = t;
  };
  say("SPL", "SOLIHULL PREMIER LEAGUE", "#0a5c60");
  // ---- floodlight towers
  const mast: T.BufferGeometry[] = [], bulbs = keep(new T.InstancedMesh(keep(new T.CircleGeometry(0.62, 12)), keep(new T.MeshBasicMaterial({ color: night ? new T.Color(9, 9.4, 10) : new T.Color(0.95, 0.97, 1), side: T.DoubleSide })), towers.length * 30));
  const halo = keep(canvas(256, 256, (g) => { const f = g.createRadialGradient(128, 128, 0, 128, 128, 128); f.addColorStop(0, "rgba(220,234,255,.85)"); f.addColorStop(0.12, "rgba(190,214,255,.32)"); f.addColorStop(0.45, "rgba(120,160,230,.07)"); f.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = f; g.fillRect(0, 0, 256, 256); }));
  towers.forEach((t, k) => {
    mast.push(box(1.1, 40, 1.1, t.x, 20, t.z));
    const o = new T.Object3D(); o.position.copy(t).setY(38); o.lookAt(0, 0, 0); o.updateMatrixWorld();
    const plate = new T.BoxGeometry(11.4, 9, 0.5); plate.applyMatrix4(o.matrixWorld); mast.push(plate);
    for (let i = 0; i < 30; i++) { dummy.position.set(((i % 6) - 2.5) * 1.75, (Math.floor(i / 6) - 2) * 1.65, 0.4); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); bulbs.setMatrixAt(k * 30 + i, dummy.matrix.premultiply(o.matrixWorld)); }
    if (night) { const s = new T.Sprite(keep(new T.SpriteMaterial({ map: halo, blending: T.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.8 }))); s.scale.setScalar(46); s.position.copy(t).setY(38).multiplyScalar(0.985); scene.add(s); }
  });
  scene.add(new T.Mesh(keep(mergeGeometries(mast)), steel), bulbs);
  // ---- crowd: thousands of lit cards, each with its own seat, shirt and temper
  const seatsAt: number[] = [], seeds: number[] = [], shirts: number[] = [], H = new T.Color(home), A = new T.Color(away), casual = ["#e9e9ea", "#1c2740", "#7d8794", "#b53b36", "#d9b45b", "#33506f", "#2c2c30"].map((c) => new T.Color(c));
  let id = 0;
  for (const o of [LOWER, UPPER]) for (let k = 0; k < o.rows; k++) {
    const r = o.r + k * o.tread + 0.42, n = Math.floor((2 * Math.PI * r) / 0.6);
    for (let i = 0; i < n; i++) {
      const b = (i / n) * 2 * Math.PI - Math.PI, q = ++id;
      if ((o === LOWER ? sight(b) : inPavilion(b)) || Math.abs(((b * 28.6) / 5) % 1) < 0.045 || random(q) > 0.9) continue;
      const p = at(b, r, o.y + k * o.rise);
      seatsAt.push(p.x, p.y, p.z);
      seeds.push(random(q + 0.3), random(q + 0.7), random(q + 0.9), b);
      const mine = Math.sin(b * 3 + 1) > 0.1 ? H : A, c = random(q + 0.5) < 0.27 ? mine : casual[Math.floor(random(q + 0.11) * 7)];
      shirts.push(c.r, c.g, c.b);
    }
  }
  // Shuffled so lower quality levels can simply draw fewer people.
  const order = seatsAt.map((_, i) => i).filter((i) => i % 3 === 0).map((i) => i / 3).sort((a, b) => random(a + 0.17) - random(b + 0.17));
  const pick = (src: number[], n: number) => new T.InstancedBufferAttribute(new Float32Array(order.flatMap((i) => src.slice(i * n, i * n + n))), n);
  const card = keep(new T.InstancedBufferGeometry());
  card.setAttribute("position", new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); card.setAttribute("uv", new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); card.setIndex([0, 1, 2, 0, 2, 3]);
  card.setAttribute("seat", pick(seatsAt, 3)); card.setAttribute("seed", pick(seeds, 4)); card.setAttribute("shirt", pick(shirts, 3));
  const people = order.length;
  card.instanceCount = people;
  const crowdMat = keep(new T.ShaderMaterial({
    uniforms: { ...u, sheet: { value: assets.crowd } }, side: T.DoubleSide,
    vertexShader: `attribute vec3 seat,shirt;attribute vec4 seed;varying vec2 q;varying vec3 tint;varying float lum;varying float spark;varying float depth;uniform float time,cheer,tension;
      void main(){float keen=seed.x*.75+.25*sin(seed.w*7.)*.5;float up=smoothstep(keen-.06,keen+.10,cheer*1.2-.08);
      float wave=smoothstep(.93,1.,sin(seed.w-time*.55))*tension;up=max(up,wave);
      float beat=time*(5.+seed.y*4.)+seed.z*6.28;float row=0.;
      if(up>.5)row=mod(floor(beat*.5+seed.z*4.),2.)+2.;else if(fract(seed.y*13.+floor(time*.35+seed.x*9.)*.37)<.18+.5*tension)row=1.;
      float hop=up*cheer*abs(sin(beat))*.2;float col=floor(seed.z*8.);
      vec3 d=cameraPosition-seat;vec2 f=normalize(d.xz);vec3 r=vec3(f.y,0.,-f.x);
      float s=1.62*(.93+seed.y*.14);vec3 w=seat+r*position.x*s*.8+vec3(0.,position.y*s-.05+hop+sin(time*1.3+seed.z*40.)*.008,0.);
      q=vec2((col+.02+uv.x*.96)/8.,(row+.01+(1.-uv.y)*.98)/4.);tint=shirt;
      lum=(.62+.5*seed.y)*(.75+.25*smoothstep(0.,14.,seat.y));spark=step(.9965,fract(seed.x*91.7+floor(time*7.)*.1031+seed.z))*step(.55,uv.y);
      vec4 mv=viewMatrix*vec4(w,1.);depth=-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec2 q;varying vec3 tint;varying float lum;varying float spark;varying float depth;uniform sampler2D sheet;uniform float night,cheer;
      void main(){vec4 c=texture2D(sheet,q);if(c.a<.45)discard;float k=smoothstep(.04,.16,min(c.r,c.b)-c.g);vec3 t2=mix(vec3(dot(tint,vec3(.3,.6,.1))),tint,.55);vec3 a=mix(c.rgb*1.25,t2*max(c.r,c.b)*1.45,k);
      a*=lum*mix(1.12,.62,night)*(.72+.56*fract(lum*37.3));a=mix(a,mix(vec3(.45,.58,.68),vec3(.010,.016,.032),night),1.-exp(-depth*depth*mix(.0000014,.0000036,night)));gl_FragColor=vec4(a,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }));
  const crowd = new T.Mesh(card, crowdMat);
  crowd.frustumCulled = false;
  scene.add(crowd);
  // Trees and town beyond the rim
  const hills = new T.Mesh(keep(new T.CylinderGeometry(190, 190, 26, 96, 1, true)), keep(new T.MeshBasicMaterial({ side: T.BackSide, transparent: true, fog: false, map: keep(canvas(2048, 128, (g) => { for (let i = 0; i < 900; i++) { const x = random(i) * 2048, h = 30 + 40 * random(Math.floor(x / 90)) + random(i + 9) * 18; g.fillStyle = night ? `rgb(${8 + random(i) * 6},${12 + random(i) * 7},${20 + random(i) * 8})` : `rgb(${50 + random(i) * 30},${84 + random(i) * 30},${58 + random(i) * 20})`; g.beginPath(); g.ellipse(x, 128 - h * 0.5, 14 + random(i + 3) * 16, h * 0.62, 0, 0, 7); g.fill(); } })) })));
  hills.position.y = 12;
  scene.add(hills);
  return {
    key, focus, say, blades,
    tick(m: Mood, camera: T.Camera) { u.time.value = m.time; u.cheer.value = m.cheer; u.tension.value = m.tension; dome.position.copy(camera.position); idle.offset.x = m.time * 0.006; for (const t of Object.values(flash)) t.offset.x = -m.time * 0.05; },
    quality(q: number) { card.instanceCount = Math.floor(people * [0.4, 0.75, 1][q]); blades.visible = q > 0; blades.count = q > 1 ? 30000 : 14000; const s = q > 1 ? 2048 : 1024; if (key.shadow.mapSize.x !== s) { key.shadow.mapSize.set(s, s); key.shadow.map?.dispose(); key.shadow.map = null; } },
    dispose() { for (const o of own) o.dispose(); key.shadow.dispose(); },
  };
}
/** Four faint shadows, one from each bank of floodlights. */
export function lampShadows(scene: T.Scene, count: number, night: boolean) {
  const tex = canvas(64, 128, (g) => { const f = g.createLinearGradient(0, 0, 0, 128); f.addColorStop(0, "rgba(0,0,0,.62)"); f.addColorStop(0.45, "rgba(0,0,0,.24)"); f.addColorStop(1, "rgba(0,0,0,0)"); g.filter = "blur(5px)"; g.fillStyle = f; g.beginPath(); g.moveTo(20, 6); g.lineTo(44, 6); g.lineTo(50, 122); g.lineTo(14, 122); g.fill(); });
  const spot = canvas(64, 64, (g) => { const f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, "rgba(0,0,0,.75)"); f.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = f; g.fillRect(0, 0, 64, 64); });
  const opt = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 } as const, long = new T.PlaneGeometry(0.62, 1.9);
  long.rotateX(-Math.PI / 2);
  long.translate(0, 0, 0.95);
  const round = new T.PlaneGeometry(0.62, 0.62);
  round.rotateX(-Math.PI / 2);
  const rays = night ? 3 : 0, streak = new T.InstancedMesh(long, new T.MeshBasicMaterial({ map: tex, opacity: 0.55, ...opt }), Math.max(1, count * rays)), feet = new T.InstancedMesh(round, new T.MeshBasicMaterial({ map: spot, opacity: 0.55, ...opt }), count * 2), o = new T.Object3D();
  streak.visible = rays > 0;
  for (const m of [streak, feet]) { m.frustumCulled = false; m.renderOrder = 1; scene.add(m); }
  const turns = [1.5 + Math.PI, -2.81 + Math.PI, 0.33 + Math.PI];
  return {
    set(i: number, x: number, z: number, h: number, foot: T.Vector3[]) {
      for (let k = 0; k < rays; k++) { o.position.set(x, 0.013, z); o.rotation.set(0, Math.PI - turns[k], 0); o.scale.set(1, 1, Math.max(0.25, h)); o.updateMatrix(); streak.setMatrixAt(i * rays + k, o.matrix); }
      for (let k = 0; k < 2; k++) { const up = Math.max(0, foot[k].y - 0.08); o.position.set(foot[k].x, 0.014, foot[k].z); o.rotation.set(0, 0, 0); o.scale.setScalar(Math.max(0.01, 0.85 - up * 2.2)); o.updateMatrix(); feet.setMatrixAt(i * 2 + k, o.matrix); }
      streak.instanceMatrix.needsUpdate = feet.instanceMatrix.needsUpdate = true;
    },
    dispose() { for (const m of [streak, feet]) { m.geometry.dispose(); (m.material as T.MeshBasicMaterial).map?.dispose(); (m.material as T.Material).dispose(); m.dispose(); } },
  };
}

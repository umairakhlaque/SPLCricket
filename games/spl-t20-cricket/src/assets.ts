import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import players from "../assets/players.glb?url";
import crowdSheet from "../assets/crowd.webp?url";
import turf from "../assets/turf.webp?url";
import turfNormal from "../assets/turf_n.webp?url";
import pitch from "../assets/pitch.webp?url";
import pitchNormal from "../assets/pitch_n.webp?url";
import bat from "../assets/bat.webp?url";
const faceFiles = import.meta.glob("../assets/face*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const TONES = ["#a67050", "#deac92", "#603e2e", "#8e5c40", "#ba8462", "#cc9c78"];
export type Assets = {
  bones: { name: string; parent: string; offset: T.Vector3 }[];
  inverses: T.Matrix4[];
  parts: Record<string, { geometry: T.BufferGeometry; material: string }>;
  faces: { map: T.Texture; tone: string }[];
  crowd: T.Texture;
  turf: T.Texture;
  turfNormal: T.Texture;
  pitch: T.Texture;
  pitchNormal: T.Texture;
  bat: T.Texture;
  weave: T.Texture;
};
function weave() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#888";
  g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 4)
    for (let x = 0; x < 64; x += 4) {
      g.fillStyle = (x + y) % 8 ? "#a4a4a4" : "#626262";
      g.fillRect(x + 1, y + 1, 2, 2);
    }
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(26, 26);
  t.anisotropy = 8;
  return t;
}
let pending: Promise<Assets> | undefined;
/** Loaded once and shared by every match. */
export function loadAssets(progress: (part: number) => void = () => {}) {
  return (pending ??= (async () => {
    const list = Object.keys(faceFiles).sort().map((k) => faceFiles[k]);
    let done = 0;
    const total = list.length + 10;
    const step = <A>(p: Promise<A>, weight = 1) => p.then((v) => (progress((done += weight) / total), v));
    const tex = new T.TextureLoader();
    const image = (url: string, colour = true) =>
      step(tex.loadAsync(url)).then((t) => {
        t.flipY = false;
        if (colour) t.colorSpace = T.SRGBColorSpace;
        t.anisotropy = 8;
        return t;
      });
    const [gltf, crowd, ground, bumps, soil, soilBumps, willow, ...faces] = await Promise.all([
      step(new GLTFLoader().loadAsync(players), 4), image(crowdSheet), image(turf), image(turfNormal, false), image(pitch), image(pitchNormal, false), image(bat), ...list.map((u) => image(u)),
    ]);
    ground.wrapS = ground.wrapT = bumps.wrapS = bumps.wrapT = T.RepeatWrapping;
    ground.anisotropy = bumps.anisotropy = soil.anisotropy = 16;
    const parts: Assets["parts"] = {};
    let skeleton: T.Skeleton | undefined;
    gltf.scene.traverse((o) => {
      if (o instanceof T.SkinnedMesh) {
        skeleton ??= o.skeleton;
        parts[o.name] = { geometry: o.geometry, material: (o.material as T.Material).name };
      }
    });
    return {
      parts, crowd, turf: ground, turfNormal: bumps, pitch: soil, pitchNormal: soilBumps, bat: willow, weave: weave(),
      bones: skeleton!.bones.map((b) => ({ name: b.name, parent: b.parent instanceof T.Bone ? b.parent.name : "", offset: b.position.clone() })),
      inverses: skeleton!.boneInverses,
      faces: faces.map((map, i) => ({ map, tone: TONES[i] })),
    };
  })().catch((e) => {
    pending = undefined;
    throw e;
  }));
}

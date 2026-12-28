import * as T from "three";
import type { Assets } from "./assets";
import { paintShirt, shade, trouserTexture } from "./kit";

/** World-space pose. Identity rotation faces -Z. Hand/foot 0 is left, 1 is right. */
export type Pose = {
  pelvis: T.Vector3;
  hip: T.Quaternion;
  chest: T.Quaternion;
  head: T.Quaternion;
  feet: { at: T.Vector3; q: T.Quaternion }[];
  hands: { at: T.Vector3; q?: T.Quaternion; pole: T.Vector3; curl: number }[];
};
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const rad = Math.PI / 180;
const X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
/** Yaw turns left, lean tips forward, roll tips to the player's left. Degrees. */
export function turn(yaw = 0, lean = 0, roll = 0) {
  return new T.Quaternion()
    .setFromAxisAngle(Y, yaw * rad)
    .multiply(new T.Quaternion().setFromAxisAngle(X, -lean * rad))
    .multiply(new T.Quaternion().setFromAxisAngle(Z, roll * rad));
}
export function look(from: T.Vector3, to: T.Vector3) {
  const d = to.clone().sub(from), flat = Math.hypot(d.x, d.z);
  return turn(Math.atan2(-d.x, -d.z) / rad, -T.MathUtils.clamp(Math.atan2(d.y, flat) / rad, -55, 48));
}
/** Left-handers are the mirror image of the same action. */
export function mirror(p: Pose): Pose {
  const v = (a: T.Vector3) => V(-a.x, a.y, a.z),
    q = (a: T.Quaternion) => new T.Quaternion(a.x, -a.y, -a.z, a.w);
  return {
    pelvis: v(p.pelvis), hip: q(p.hip), chest: q(p.chest), head: q(p.head),
    feet: [p.feet[1], p.feet[0]].map((f) => ({ at: v(f.at), q: q(f.q) })),
    hands: [p.hands[1], p.hands[0]].map((h) => ({ at: v(h.at), q: h.q && q(h.q), pole: v(h.pole), curl: h.curl })),
  };
}
function basis(dir: T.Vector3, normal: T.Vector3) {
  const a = dir.clone().normalize(), c = normal.clone().addScaledVector(a, -normal.dot(a)).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(a, c.clone().cross(a).normalize(), c));
}
export type Look = { face: number; kit: string; second: string; batting?: boolean; keeper?: boolean; umpire?: boolean; name: string; number: number; height?: number };
const FINGERS = ["index", "middle", "ring", "pinky"];
export class Rig {
  root = new T.Group();
  private bones: Record<string, T.Bone> = {};
  private at: Record<string, T.Vector3> = {};
  private turnOf: Record<string, T.Quaternion> = {};
  private rest: Record<string, T.Vector3> = {};
  private close: T.SkinnedMesh[] = [];
  private far: T.SkinnedMesh[] = [];
  private label = "";
  private shirt: T.MeshStandardMaterial;
  private skeleton: T.Skeleton;
  size: number;
  constructor(private assets: Assets, public style: Look) {
    this.size = style.height ?? 1;
    const frame = new T.Group();
    frame.scale.setScalar(this.size);
    this.root.add(frame);
    const list: T.Bone[] = [];
    for (const src of assets.bones) {
      const b = new T.Bone();
      b.name = src.name;
      b.position.copy(src.offset);
      this.rest[src.name] = src.offset.clone();
      this.at[src.name] = V();
      this.turnOf[src.name] = new T.Quaternion();
      if (src.parent) this.bones[src.parent].add(b);
      else frame.add(b);
      this.bones[src.name] = b;
      list.push(b);
    }
    this.skeleton = new T.Skeleton(list, assets.inverses);
    const face = assets.faces[style.face % assets.faces.length];
    const std = (o: T.MeshStandardMaterialParameters) => new T.MeshStandardMaterial({ vertexColors: true, ...o });
    this.shirt = std({ roughness: 0.78, bumpMap: assets.weave, bumpScale: 0.6 });
    const mats: Record<string, T.MeshStandardMaterial> = {
      face: std({ map: face.map, roughness: 0.56 }),
      arms: std({ color: face.tone, roughness: 0.58 }),
      shirt: this.shirt,
      trousers: std({ map: trouserTexture(style.umpire ? "#11151c" : style.kit, style.second), roughness: 0.8, bumpMap: assets.weave, bumpScale: 0.6 }),
      gear: std({ roughness: 0.52, side: T.DoubleSide }),
      tint: std({ color: style.umpire ? 0xf1eee4 : new T.Color(shade(style.kit, -0.6)), roughness: style.batting ? 0.32 : 0.7 }),
    };
    const want = ["head" + (style.face % assets.faces.length), "shirt", "collar", "trousers", "arms", "shoes"];
    if (style.batting) want.push("pads", "gloves", "helmet", "grille");
    else want.push("cap");
    if (style.keeper) want.push("pads", "keepergloves");
    for (const lod of ["", "_far"])
      for (const name of want) {
        const src = assets.parts[name + lod];
        const m = new T.SkinnedMesh(src.geometry, mats[src.material]);
        m.bind(this.skeleton, new T.Matrix4());
        m.bindMode = "detached";
        m.frustumCulled = false;
        m.castShadow = !lod || !/shoes|gloves|collar|grille/.test(name);
        m.receiveShadow = true;
        this.root.add(m);
        (lod ? this.far : this.close).push(m);
      }
    this.detail(false);
    this.identify(style.name, style.number);
  }
  /** Close geometry for close cameras. */
  detail(near: boolean) {
    for (const m of this.close) m.visible = near;
    for (const m of this.far) m.visible = !near;
  }
  identify(name: string, number: number) {
    if (this.label === name + number) return;
    this.label = name + number;
    this.shirt.map?.dispose();
    this.shirt.map = paintShirt(this.style, name, number);
    this.shirt.needsUpdate = true;
  }
  hand(i: number, out = V()) {
    return out.copy(this.at[i ? "hand_r" : "hand_l"]).multiplyScalar(this.size);
  }
  shoulder(i: number) {
    return this.at[i ? "upperarm_r" : "upperarm_l"].clone().multiplyScalar(this.size);
  }
  /** Centre of the grip, where a held ball sits. */
  palm(i: number) {
    const s = i ? "_r" : "_l", h = this.at["hand" + s], q = this.turnOf["hand" + s];
    const knuckle = this.rest["middle_01" + s], palm = this.frame(i).palm;
    return h.clone().add(knuckle.clone().multiplyScalar(1.25).addScaledVector(palm, 0.045).applyQuaternion(q)).multiplyScalar(this.size);
  }
  sole(i: number) { return this.at[i ? "foot_r" : "foot_l"].clone().multiplyScalar(this.size); }
  headAt() { return this.at.head.clone().multiplyScalar(this.size); }
  private frames: { ax: T.Vector3; side: T.Vector3; palm: T.Vector3 }[] = [];
  private frame(i: number) {
    if (this.frames[i]) return this.frames[i];
    const s = i ? "_r" : "_l", ax = this.rest["middle_01" + s].clone().normalize();
    const side = this.rest["pinky_01" + s].clone().sub(this.rest["index_01" + s]);
    side.addScaledVector(ax, -side.dot(ax)).normalize();
    const palm = ax.clone().cross(side), tip = this.rest["middle_02" + s].clone().add(this.rest["middle_03" + s]);
    tip.addScaledVector(ax, -tip.dot(ax));
    if (palm.dot(tip) < 0) palm.negate();
    return (this.frames[i] = { ax, side, palm });
  }
  /** Wrist position and rotation that wrap a hand round a handle. `up` runs from blade to grip end. */
  grip(i: number, point: T.Vector3, up: T.Vector3, reach: T.Vector3) {
    const f = this.frame(i), ax = reach.clone().addScaledVector(up, -reach.dot(up)).normalize();
    const want = new T.Matrix4().makeBasis(ax, up.clone().normalize(), ax.clone().cross(up).normalize());
    const have = new T.Matrix4().makeBasis(f.ax, f.side, f.ax.clone().cross(f.side));
    const q = new T.Quaternion().setFromRotationMatrix(want.multiply(have.transpose()));
    const at = point.clone().sub(f.ax.clone().multiplyScalar(0.088).addScaledVector(f.palm, 0.032).applyQuaternion(q));
    return { at, q };
  }
  private limb(names: string[], target: T.Vector3, pole: T.Vector3, restNormal: T.Vector3, slack = 0.995) {
    const [a, b, c] = names, from = this.at[a], l1 = this.rest[b].length(), l2 = this.rest[c].length();
    const to = target.clone().sub(from), d = T.MathUtils.clamp(to.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * slack);
    const dir = to.normalize(), side = pole.clone().addScaledVector(dir, -pole.dot(dir));
    if (side.lengthSq() < 1e-6) side.set(0, 0, 1).addScaledVector(dir, -dir.z);
    side.normalize();
    const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), mid = from.clone().addScaledVector(dir, l1 * cos).addScaledVector(side, l1 * Math.sqrt(Math.max(0, 1 - cos * cos)));
    const end = from.clone().addScaledVector(dir, d), u = mid.clone().sub(from), l = end.clone().sub(mid);
    const n = side.clone().cross(dir).normalize();
    this.turnOf[a].copy(basis(u, n).multiply(basis(this.rest[b], restNormal).invert()));
    this.turnOf[b].copy(basis(l, n).multiply(basis(this.rest[c], restNormal).invert()));
    this.at[b].copy(mid);
    this.at[c].copy(end);
  }
  private follow(name: string, parent: string) {
    this.at[name].copy(this.rest[name]).applyQuaternion(this.turnOf[parent]).add(this.at[parent]);
  }
  pose(p: Pose) {
    const k = 1 / this.size, Q = this.turnOf, A = this.at;
    A.Root.set(0, 0, 0);
    A.pelvis.copy(p.pelvis).multiplyScalar(k);
    Q.pelvis.copy(p.hip);
    let last = "pelvis";
    for (const [i, s] of ["spine_01", "spine_02", "spine_03"].entries()) {
      this.follow(s, last);
      Q[s].copy(p.hip).slerp(p.chest, (i + 1) / 3);
      last = s;
    }
    this.follow("neck_01", last);
    Q.neck_01.copy(p.chest).slerp(p.head, 0.45);
    this.follow("head", "neck_01");
    Q.head.copy(p.head);
    for (let i = 0; i < 2; i++) {
      const s = i ? "_r" : "_l", hand = p.hands[i], target = hand.at.clone().multiplyScalar(k);
      this.follow("clavicle" + s, "spine_03");
      // Shoulders shrug and reach with the arm.
      const arm = this.rest["upperarm" + s].clone().applyQuaternion(p.chest), pull = target.clone().sub(A["clavicle" + s]).sub(arm);
      const want = arm.clone().addScaledVector(pull, 0.13);
      Q["clavicle" + s].setFromUnitVectors(arm.clone().normalize(), want.normalize()).multiply(p.chest);
      this.follow("upperarm" + s, "clavicle" + s);
      const normal = this.rest["lowerarm" + s].clone().cross(this.rest["hand" + s]).normalize();
      // The rest elbow points back and out, so its bend normal is measured the same way.
      const bend = this.rest["lowerarm" + s].clone().normalize().sub(this.rest["hand" + s].clone().normalize()).normalize();
      const line = this.rest["lowerarm" + s].clone().add(this.rest["hand" + s]).normalize();
      if (bend.clone().cross(line).dot(normal) < 0) normal.negate();
      this.limb(["upperarm" + s, "lowerarm" + s, "hand" + s], target, hand.pole, normal, 0.985);
      const fore = Q["lowerarm" + s];
      if (hand.q) {
        Q["hand" + s].copy(hand.q);
        const axis = this.rest["hand" + s].clone().normalize(), rel = fore.clone().invert().multiply(hand.q), twist = 2 * Math.atan2(V(rel.x, rel.y, rel.z).dot(axis), rel.w);
        const t = Math.atan2(Math.sin(twist), Math.cos(twist));
        fore.multiply(new T.Quaternion().setFromAxisAngle(axis, t * 0.5));
      } else {
        const f = this.frame(i), straight = new T.Quaternion().setFromUnitVectors(f.ax, this.rest["hand" + s].clone().normalize());
        Q["hand" + s].copy(fore).multiply(new T.Quaternion().slerp(straight, 0.6));
      }
      const f = this.frame(i), sign = f.ax.clone().cross(f.palm).dot(f.side) > 0 ? 1 : -1;
      for (const [n, finger] of FINGERS.entries())
        for (const [j, amount] of [62, 78, 48].entries())
          this.bones[`${finger}_0${j + 1}${s}`].quaternion.setFromAxisAngle(f.side, sign * rad * amount * hand.curl * (1 + n * 0.04));
      for (let j = 0; j < 3; j++) this.bones[`thumb_0${j + 1}${s}`].quaternion.setFromAxisAngle(f.ax, -sign * rad * 24 * hand.curl);
      const foot = p.feet[i];
      this.follow("thigh" + s, "pelvis");
      const ahead = V(0, 0, -1).applyQuaternion(foot.q).setY(0).normalize().multiplyScalar(0.62).add(V(0, 0, -1).applyQuaternion(p.hip));
      this.limb(["thigh" + s, "calf" + s, "foot" + s], foot.at.clone().multiplyScalar(k), ahead, V(-1), 0.999);
      Q["foot" + s].copy(foot.q);
      Q["ball" + s].copy(foot.q);
    }
    for (const src of this.assets.bones) {
      const b = this.bones[src.name];
      if (!src.parent) continue;
      if (/index|middle|ring|pinky|thumb/.test(src.name)) continue;
      if (src.name === "pelvis") b.position.copy(A.pelvis);
      b.quaternion.copy(Q[src.parent] ?? new T.Quaternion()).invert().multiply(Q[src.name]);
    }
    // A foot rolling onto its toes keeps the toes flat.
    for (let i = 0; i < 2; i++) {
      const s = i ? "_r" : "_l", down = V(0, 0, -1).applyQuaternion(p.feet[i].q).y;
      if (down < -0.05 && p.feet[i].at.y < 0.24) this.bones["ball" + s].quaternion.setFromAxisAngle(X, Math.asin(Math.min(0.9, -down)) * 0.9);
      else this.bones["ball" + s].quaternion.identity();
    }
  }
  dispose() {
    this.skeleton.dispose();
    for (const m of new Set([...this.close, ...this.far].map((x) => x.material as T.MeshStandardMaterial))) {
      if (m === this.shirt || m.name === "own") m.map?.dispose();
      m.dispose();
    }
  }
}

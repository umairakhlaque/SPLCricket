import * as T from "three";
import type { Look } from "./rig";
/** Mixes toward navy (negative) or white (positive) in display space. */
export function shade(c: string, k: number) {
  const n = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = n(c), b = n(k < 0 ? "#07101f" : "#ffffff");
  return "#" + a.map((v, i) => Math.round(v + (b[i] - v) * Math.abs(k)).toString(16).padStart(2, "0")).join("");
}
/** Team shirt. Left half is the front, right half the back, bottom strip the sleeves. */
export function paintShirt(s: Look, name: string, number: number) {
  const S = 1024, c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!, base = s.umpire ? "#e9e4d6" : s.kit, dark = shade(base, -0.74), mid = shade(base, -0.52);
  g.fillStyle = s.umpire ? base : dark;
  g.fillRect(0, 0, S, S);
  if (!s.umpire) {
    const fade = g.createLinearGradient(0, 0, 0, 716);
    fade.addColorStop(0, dark);
    fade.addColorStop(1, mid);
    g.fillStyle = fade;
    g.fillRect(0, 0, S, 716);
    // Brushed slashes, echoing the cover artwork.
    let seed = 11;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const half of [0, 512]) {
      g.save();
      g.beginPath();
      g.rect(half, 0, 512, 716);
      g.clip();
      for (let i = 0; i < 150; i++) {
        const lane = Math.floor(r() * 4), x = half + 40 + r() * 470, y = 190 + lane * 150 + r() * 46 - (x - half) * 0.5 + 120, l = 50 + r() * 170;
        g.strokeStyle = base;
        g.globalAlpha = 0.1 + r() * 0.5;
        g.lineWidth = 1 + r() * 9;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + l, y - l * 0.52);
        g.stroke();
      }
      g.restore();
    }
    g.globalAlpha = 1;
    g.fillStyle = s.second;
    for (const x of [96, 412, 608, 924]) {
      g.beginPath();
      g.moveTo(x, 250); g.quadraticCurveTo(x + (x % 512 < 256 ? 26 : -26), 470, x, 716); g.lineTo(x + 6, 716);
      g.quadraticCurveTo(x + (x % 512 < 256 ? 32 : -20), 470, x + 6, 250);
      g.fill();
    }
    g.fillStyle = dark;
    g.fillRect(0, 724, S, 300);
    g.fillStyle = base;
    g.globalAlpha = 0.5;
    g.fillRect(0, 880, S, 46);
    g.globalAlpha = 1;
    g.fillStyle = s.second;
    g.fillRect(0, 962, S, 18);
    // Front: crest, sponsor
    g.textAlign = "center";
    g.fillStyle = "#fff";
    g.font = "italic 900 62px Arial";
    g.fillText("SPL", 256, 306);
    g.font = "800 21px Arial";
    g.letterSpacing = "5px";
    g.fillText("SOLIHULL", 258, 336);
    g.letterSpacing = "0px";
    g.fillStyle = s.second;
    g.beginPath();
    g.moveTo(336, 178); g.lineTo(364, 178); g.lineTo(364, 200); g.lineTo(350, 214); g.lineTo(336, 200);
    g.fill();
    // Back: name and number
    g.fillStyle = "#fff";
    g.font = "900 54px Arial";
    g.fillText(name.split(" ").at(-1)!.toUpperCase(), 768, 196, 250);
    g.font = "900 236px Arial";
    g.lineWidth = 14;
    g.strokeStyle = dark;
    g.strokeText(String(number), 768, 410, 260);
    g.fillText(String(number), 768, 410, 260);
    g.fillStyle = s.second;
    g.fillRect(700, 440, 136, 7);
  }
  const t = new T.CanvasTexture(c);
  t.flipY = false;
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const trousers = new Map<string, T.Texture>();
export function trouserTexture(kit: string, second: string) {
  const key = kit + second;
  if (trousers.has(key)) return trousers.get(key)!;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = shade(kit, -0.72);
  g.fillRect(0, 0, 512, 64);
  for (const x of [192, 448]) {
    g.fillStyle = kit;
    g.fillRect(x - 13, 0, 26, 64);
    g.fillStyle = second;
    g.fillRect(x - 3, 0, 6, 64);
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  trousers.set(key, t);
  return t;
}

// Zeichnet die Gobos: eigene Muster, weiß = Licht. Der Kreis mit Radius 1 ist die Blendenöffnung.
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat } from "three";
import { GOBOS, STATICS } from "../core/light.ts";

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** Feste Zufallsfolge, damit ein Muster immer gleich aussieht */
const random = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const dot = (c: G, x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const poly = (c: G, ...p: [number, number][]) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };
const line = (c: G, w: number, ...p: [number, number][]) => { c.lineWidth = w; c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
const around = (n: number, f: (a: number, i: number) => void) => { for (let i = 0; i < n; i++) f((i / n) * TAU, i); };
const at = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];

const DRAW: Record<string, (c: G) => void> = {
  Punktkranz: (c) => { dot(c, 0, 0, 0.16); around(6, (a) => dot(c, ...at(a, 0.42), 0.12)); around(12, (a) => dot(c, ...at(a + 0.26, 0.76), 0.11)); },
  Strahlen: (c) => around(14, (a, i) => poly(c, at(a - 0.05, 0.16), at(a + 0.05, 0.16), at(a + 0.13, i % 2 ? 0.7 : 0.97), at(a - 0.13, i % 2 ? 0.7 : 0.97))),
  Blätter: (c) => { const r = random(7); for (let i = 0; i < 46; i++) { const [x, y] = at(r() * TAU, Math.sqrt(r()) * 0.9); c.save(); c.translate(x, y); c.rotate(r() * TAU); c.scale(1, 0.42); dot(c, 0, 0, 0.09 + r() * 0.1); c.restore(); } },
  Dreiecke: (c) => around(3, (a) => { for (const [d, s] of [[0.3, 0.2], [0.68, 0.26]]) for (const o of d < 0.5 ? [0] : [-0.5, 0.5]) { const [x, y] = at(a + o, d); poly(c, ...([0, 1, 2].map((k) => { const p = at(a + o + (k * TAU) / 3, s); return [x + p[0], y + p[1]]; }) as [number, number][])); } }),
  Spirale: (c) => around(5, (a) => { const l: [number, number][] = [], r: [number, number][] = []; for (let t = 0; t <= 1; t += 0.04) { l.push(at(a + t * 2.1, 0.1 + t * 0.88)); r.unshift(at(a + t * 2.1 + 0.42, 0.1 + t * 0.88)); } poly(c, ...l, ...r); }),
  Ringe: (c) => { for (const r of [0.2, 0.5, 0.82]) { c.lineWidth = 0.12; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); } },
  Gitter: (c) => { for (let x = -0.85; x < 1; x += 0.34) for (let y = -0.85; y < 1; y += 0.34) c.fillRect(x - 0.11, y - 0.11, 0.24, 0.24); },
  Scherben: (c) => { const r = random(23); around(9, (a) => { const w = 0.2 + r() * 0.22, i = 0.12 + r() * 0.2; poly(c, at(a, i), at(a + w, i + 0.2 + r() * 0.2), at(a + w * 1.2, 0.95), at(a + 0.05, 0.6 + r() * 0.3)); }); },
  Punktfeld: (c) => { for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) dot(c, (x + (y % 2 ? 0.5 : 0)) * 0.2, y * 0.18, 0.055); },
  Streifen: (c) => { for (let x = -0.9; x < 1; x += 0.3) c.fillRect(x - 0.06, -1, 0.14, 2); },
  Wellen: (c) => { for (let y = -0.9; y < 1; y += 0.28) line(c, 0.1, ...Array.from({ length: 41 }, (_, i) => [i / 20 - 1, y + Math.sin(i / 3 + y * 5) * 0.08] as [number, number])); },
  Stern: (c) => poly(c, ...Array.from({ length: 16 }, (_, i) => at((i / 16) * TAU, i % 2 ? 0.34 : 0.95))),
  Kreuz: (c) => { c.fillRect(-0.95, -0.12, 1.9, 0.24); c.fillRect(-0.12, -0.95, 0.24, 1.9); },
  Pflaster: (c) => { const r = random(5); for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { c.save(); c.translate((x + (y % 2 ? 0.5 : 0)) * 0.24, y * 0.2); c.rotate((r() - 0.5) * 0.3); c.fillRect(-0.095, -0.075, 0.19, 0.15); c.restore(); } },
  Fenster: (c) => { for (const x of [-0.6, 0.04]) for (const y of [-0.7, -0.22, 0.26]) c.fillRect(x, y, 0.54, 0.4); },
  Wolken: (c) => { const r = random(11); for (let i = 0; i < 120; i++) { const [x, y] = at(r() * TAU, Math.sqrt(r())); c.globalAlpha = 0.12 + r() * 0.2; dot(c, x, y, 0.07 + r() * 0.16); } },
  Äste: (c) => { const r = random(3), go = (x: number, y: number, a: number, l: number, w: number) => { if (l < 0.08) return; const [dx, dy] = at(a, l); line(c, w, [x, y], [x + dx, y + dy]); go(x + dx, y + dy, a + 0.35 + r() * 0.3, l * 0.76, w * 0.72); go(x + dx, y + dy, a - 0.35 - r() * 0.3, l * 0.76, w * 0.72); }; go(-0.1, 1, -Math.PI / 2, 0.52, 0.1); go(0.4, 1, -Math.PI / 2.4, 0.4, 0.07); },
  "Schmaler Strahl": (c) => dot(c, 0, 0, 0.3),
  Zacken: (c) => { for (const y of [-0.62, -0.12, 0.38]) poly(c, ...Array.from({ length: 13 }, (_, i) => [i / 6 - 1, y + (i % 2 ? 0.1 : -0.12)] as [number, number]), ...Array.from({ length: 13 }, (_, i) => [1 - i / 6, y + 0.2 + (i % 2 ? 0.1 : -0.12)] as [number, number])); },
};

export function drawGobo(name: string | null, size: number): HTMLCanvasElement {
  const e = document.createElement("canvas"); e.width = e.height = size;
  const c = e.getContext("2d", { willReadFrequently: true })!;
  c.fillStyle = "black"; c.fillRect(0, 0, size, size); c.translate(size / 2, size / 2); c.scale(size / 2, size / 2);
  c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.clip(); c.fillStyle = c.strokeStyle = "white"; c.lineCap = "round";
  if (name) DRAW[name](c); else dot(c, 0, 0, 1);
  return e;
}
/** Motiv aus der Datei eines Geräts: Weiß und undurchsichtig lässt Licht durch */
export async function drawImage(png: Uint8Array, size: number): Promise<HTMLCanvasElement> {
  const b = await createImageBitmap(new Blob([png as Uint8Array<ArrayBuffer>], { type: "image/png" })), e = document.createElement("canvas"); e.width = e.height = size; const c = e.getContext("2d", { willReadFrequently: true })!;
  c.fillStyle = "black"; c.fillRect(0, 0, size, size); c.beginPath(); c.arc(size / 2, size / 2, size / 2, 0, TAU); c.clip(); c.drawImage(b, 0, 0, size, size); b.close(); return e;
}
const grey = (e: HTMLCanvasElement, size: number) => { const px = e.getContext("2d")!.getImageData(0, 0, size, size).data, out = new Uint8Array(size * size); for (let i = 0; i < out.length; i++) out[i] = 0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]; return out; };
/** Motive der Live-Ansicht in einer Textur. Die eigenen liegen fest vorn, Motive aus GDTF-Dateien kommen dazu, sobald eine Lampe sie braucht */
export class GoboSheet {
  texture = goboTexture(); private at = new Map<string, number>(); private next = 1 + GOBOS.length + STATICS.length; private ready: (t: DataArrayTexture) => void; private limit: number;
  constructor(limit: number, ready: (t: DataArrayTexture) => void) { this.limit = limit; this.ready = ready; }
  /** Ebene des Motivs, 0 solange es noch lädt */
  layer(key: string, png: () => Uint8Array | null): number {
    const k = this.at.get(key); if (k !== undefined) return k; this.at.set(key, 0); const raw = png(); if (raw) void drawImage(raw, 256).then((e) => this.put(key, grey(e, 256)), () => {}); return 0;
  }
  private put(key: string, px: Uint8Array) {
    const old = this.texture, img = old.image as { data: Uint8Array; depth: number }, k = this.next; if (k >= this.limit) return; this.next++;
    const depth = k < img.depth ? img.depth : Math.min(this.limit, img.depth + 16), data = depth === img.depth ? img.data : new Uint8Array(256 * 256 * depth); if (data !== img.data) data.set(img.data); data.set(px, k * 256 * 256);
    if (data === img.data) old.needsUpdate = true; else { this.texture = sheet(data, 256, depth); old.dispose(); } this.at.set(key, k); this.ready(this.texture);
  }
}
/** Ebene 0 = offen, dann das drehbare und das feste Rad */
function goboTexture(size = 256): DataArrayTexture {
  const names = [null, ...GOBOS, ...STATICS], data = new Uint8Array(size * size * names.length);
  names.forEach((n, k) => { const px = drawGobo(n, size).getContext("2d")!.getImageData(0, 0, size, size).data; for (let i = 0; i < size * size; i++) data[k * size * size + i] = px[i * 4]; });
  return sheet(data, size, names.length);
}
function sheet(data: Uint8Array, size: number, depth: number): DataArrayTexture {
  const t = new DataArrayTexture(data, size, size, depth);
  t.format = RedFormat; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

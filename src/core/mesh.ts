// Dreiecksnetze aus 3DS und GLB lesen und als GLB schreiben, für MVR und GDTF. Ohne Browser nutzbar.
import { strFromU8, strToU8, unzipSync } from "three/addons/libs/fflate.module.js";
import type { Vec3 } from "./plan.ts";

/** Dreiecke ohne Verweise: je Ecke drei Zahlen. Farbe linear 0 bis 1, null = ohne Angabe */
export interface Tris { pos: Float32Array; color: Vec3 | null; /** leuchtende Fläche */ name?: string }
/** 3 Zeilen zu 4 Zahlen, Verschiebung in der letzten Spalte */
export type Mat = number[];
export const ID: Mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export const mul = (a: Mat, b: Mat): Mat => { const o: number[] = []; for (let i = 0; i < 3; i++) for (let c = 0; c < 4; c++) o.push(a[i * 4] * b[c] + a[i * 4 + 1] * b[4 + c] + a[i * 4 + 2] * b[8 + c] + (c === 3 ? a[i * 4 + 3] : 0)); return o; };
export const put = (m: Mat, [x, y, z]: Vec3): Vec3 => [0, 4, 8].map((k) => m[k] * x + m[k + 1] * y + m[k + 2] * z + m[k + 3]) as Vec3;
const det = (m: Mat) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]);
/** Verschiebt ein Netz. Gespiegelte Lagen behalten ihre Außenseite außen */
export function move(m: Mat, p: Float32Array): Float32Array {
  const o = new Float32Array(p.length); for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) o[i + k] = m[k * 4] * p[i] + m[k * 4 + 1] * p[i + 1] + m[k * 4 + 2] * p[i + 2] + m[k * 4 + 3];
  if (det(m) < 0) for (let i = 0; i + 8 < o.length; i += 9) for (let k = 0; k < 3; k++) { const t = o[i + 3 + k]; o[i + 3 + k] = o[i + 6 + k]; o[i + 6 + k] = t; }
  return o;
}
export function bounds(list: Iterable<{ pos: Float32Array }>): [Vec3, Vec3] {
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of list) for (let i = 0; i < p.pos.length; i++) { const k = i % 3, v = p.pos[i]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  return [lo, hi];
}

// ---------- Archiv ----------
const LIMIT = 400e6;
/** Öffnet ein Zip. Entpackt wird erst, was gebraucht wird. Ordner und Groß-/Kleinschreibung zählen nicht so streng wie im Format */
export function archive(data: Uint8Array, bad: string): { names: string[]; read(name: string): Uint8Array | null } {
  const real = new Map<string, string>(), norm = (s: string) => s.replace(/\\/g, "/").replace(/^\.?\//, "").toLowerCase(); let left = LIMIT;
  try { unzipSync(data, { filter: (f: { name: string }) => { real.set(norm(f.name), f.name); return false; } }); } catch { throw new Error(bad); }
  return { names: [...real.values()], read(name) {
    const n = real.get(norm(name)); if (n === undefined) return null; let out: Uint8Array | undefined;
    out = unzipSync(data, { filter: (f: { name: string; originalSize: number }) => { if (f.name !== n) return false; if (f.originalSize > left) throw new Error("Die Datei ist entpackt zu groß."); return true; } })[n];
    left -= out?.length ?? 0; return out ?? null;
  } };
}
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

// ---------- 3DS ----------
const srgb = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function read3DS(b: Uint8Array): Tris[] {
  const d = view(b), out: Tris[] = [], mats = new Map<string, Vec3>(), todo: { v: Float32Array; f: number[]; use: [string, number[]][] }[] = [];
  const word = (p: number, end: number) => { let s = ""; while (p < end && b[p]) s += String.fromCharCode(b[p++]); return [s, p + 1] as const; };
  interface Obj { v?: Float32Array; f?: number[]; use: [string, number[]][] }
  const walk = (p: number, end: number, o?: Obj, mat?: { name: string }, paint = false) => {
    while (p + 6 <= end) {
      const id = d.getUint16(p, true), len = d.getUint32(p + 2, true), stop = Math.min(p + len, end); let q = p + 6; if (len < 6) return;
      if (id === 0x4d4d || id === 0x3d3d) walk(q, stop);
      else if (id === 0xafff) walk(q, stop, undefined, { name: "" });
      else if (id === 0xa000 && mat) mat.name = word(q, stop)[0];
      else if (id === 0xa020 && mat) walk(q, stop, undefined, mat, true);
      else if (paint && mat && (id === 0x0011 || id === 0x0012) && q + 3 <= stop) mats.set(mat.name, [b[q], b[q + 1], b[q + 2]].map((x) => srgb(x / 255)) as Vec3);
      else if (paint && mat && (id === 0x0010 || id === 0x0013) && q + 12 <= stop) mats.set(mat.name, [0, 4, 8].map((k) => srgb(d.getFloat32(q + k, true))) as Vec3);
      else if (id === 0x4000) walk(word(q, stop)[1], stop);
      else if (id === 0x4100) { const x: Obj = { use: [] }; walk(q, stop, x); if (x.v && x.f) todo.push({ v: x.v, f: x.f, use: x.use }); }
      else if (id === 0x4110 && o) { const n = Math.min(d.getUint16(q, true) * 3, Math.floor((stop - q - 2) / 4)); o.v = Float32Array.from({ length: n }, (_, i) => d.getFloat32(q + 2 + i * 4, true)); }
      else if (id === 0x4120 && o) { const n = Math.min(d.getUint16(q, true), Math.floor((stop - q - 2) / 8)); o.f = []; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o.f.push(d.getUint16(q + 2 + i * 8 + k * 2, true)); walk(q + 2 + n * 8, stop, o); }
      else if (id === 0x4130 && o) { const [name, at] = word(q, stop), n = Math.min(d.getUint16(at, true), Math.floor((stop - at - 2) / 2)); o.use.push([name, Array.from({ length: n }, (_, i) => d.getUint16(at + 2 + i * 2, true))]); }
      p += len;
    }
  };
  walk(0, b.length);
  for (const { v, f, use } of todo) {
    const n = f.length / 3, seen = new Uint8Array(n), take = (list: number[], color: Vec3 | null) => { const ok = list.filter((t) => t < n && [0, 1, 2].every((k) => f[t * 3 + k] * 3 + 2 < v.length)); if (!ok.length) return; const pos = new Float32Array(ok.length * 9); ok.forEach((t, i) => { for (let k = 0; k < 3; k++) pos.set(v.subarray(f[t * 3 + k] * 3, f[t * 3 + k] * 3 + 3), i * 9 + k * 3); }); out.push({ pos, color }); };
    for (const [name, list] of use) { const mine = list.filter((t) => t < n && !seen[t]); for (const t of mine) seen[t] = 1; take(mine, mats.get(name) ?? null); }
    take(Array.from({ length: n }, (_, t) => t).filter((t) => !seen[t]), null);
  }
  return out;
}

// ---------- GLB ----------
const TYPES: Record<number, [typeof Float32Array | typeof Uint8Array | typeof Int8Array | typeof Uint16Array | typeof Int16Array | typeof Uint32Array, number]> = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5123: [Uint16Array, 65535], 5125: [Uint32Array, 0], 5126: [Float32Array, 0] };
const SIZES: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
/** Aus glTF-Achsen (y oben, Meter) in MVR- und GDTF-Achsen (z oben, y weg vom Publikum) */
export const UP: Mat = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0];
/** Umgekehrt. Das sind auch die Achsen von Vision */
export const DOWN: Mat = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0];
/** Liest die Netze einer GLB- oder glTF-Datei in Metern, in den Achsen der Datei. `side`: weitere Dateien, auf die sie verweist */
export function readGLB(b: Uint8Array, side: (name: string) => Uint8Array | null = () => null): Tris[] {
  const d = view(b); let json: any, bin: Uint8Array | undefined;
  if (b.length > 12 && d.getUint32(0, true) === 0x46546c67) for (let o = 12; o + 8 <= b.length;) { const len = d.getUint32(o, true), t = d.getUint32(o + 4, true), c = b.subarray(o + 8, o + 8 + len); if (t === 0x4e4f534a) json = JSON.parse(strFromU8(c)); else if (t === 0x004e4942) bin = c; o += 8 + len; }
  else json = JSON.parse(strFromU8(b));
  if (json?.extensionsRequired?.some((x: string) => !/KHR_(materials|texture|mesh_quantization)/.test(x))) throw new Error("komprimiertes Netz");
  const buffer = (i: number): Uint8Array => { const u = json.buffers[i].uri as string | undefined; if (u === undefined) return bin!; if (u.startsWith("data:")) return Uint8Array.from(atob(u.slice(u.indexOf(",") + 1)), (c) => c.charCodeAt(0)); const f = side(decodeURIComponent(u)); if (!f) throw new Error("Datei fehlt"); return f; };
  const acc = (i: number): ArrayLike<number> => {
    const a = json.accessors[i], [T, max] = TYPES[a.componentType], n = SIZES[a.type], es = T.BYTES_PER_ELEMENT, out = new Float64Array(a.count * n); if (a.bufferView === undefined) return out;
    const v = json.bufferViews[a.bufferView], src = buffer(v.buffer), off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), step = v.byteStride ?? n * es, get = view(src), at = (p: number) => T === Float32Array ? get.getFloat32(p, true) : T === Uint32Array ? get.getUint32(p, true) : T === Uint16Array ? get.getUint16(p, true) : T === Int16Array ? get.getInt16(p, true) : T === Int8Array ? get.getInt8(p) : get.getUint8(p);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) { const x = at(off + k * step + c * es); out[k * n + c] = a.normalized && max ? x / max : x; } return out;
  };
  const trs = (n: any): Mat => {
    if (n.matrix) { const m = n.matrix; return [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14]]; }
    const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [a, c, e] = n.scale ?? [1, 1, 1], [t, u, v] = n.translation ?? [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y - z * w) * c, 2 * (x * z + y * w) * e, t, 2 * (x * y + z * w) * a, (1 - 2 * (x * x + z * z)) * c, 2 * (y * z - x * w) * e, u, 2 * (x * z - y * w) * a, 2 * (y * z + x * w) * c, (1 - 2 * (x * x + y * y)) * e, v];
  };
  const out: Tris[] = [], visit = (i: number, up: Mat, depth: number) => {
    const n = json.nodes[i], m = mul(up, trs(n)); if (depth > 60) return;
    if (n.mesh !== undefined) for (const q of json.meshes[n.mesh].primitives) {
      if (![4, 5, 6].includes(q.mode ?? 4) || q.attributes.POSITION === undefined) continue;
      const P = acc(q.attributes.POSITION), raw: ArrayLike<number> = q.indices !== undefined ? acc(q.indices) : Array.from({ length: P.length / 3 }, (_, k) => k), mode = q.mode ?? 4;
      const idx = mode === 4 ? raw : Array.from({ length: Math.max(0, raw.length - 2) }, (_, k) => (mode === 6 ? [raw[0], raw[k + 1], raw[k + 2]] : k % 2 ? [raw[k + 1], raw[k], raw[k + 2]] : [raw[k], raw[k + 1], raw[k + 2]])).flat(), cnt = idx.length - (idx.length % 3), pos = new Float32Array(cnt * 3);
      for (let k = 0; k < cnt; k++) { const j = idx[k] * 3; pos[k * 3] = P[j]; pos[k * 3 + 1] = P[j + 1]; pos[k * 3 + 2] = P[j + 2]; }
      const pbr = json.materials?.[q.material]?.pbrMetallicRoughness, c = pbr?.baseColorFactor as number[] | undefined;
      out.push({ pos: move(m, pos), color: pbr?.baseColorTexture && (!c || c.slice(0, 3).every((x) => x > 0.9)) ? null : c ? (c.slice(0, 3) as Vec3) : null });
    }
    for (const c of n.children ?? []) visit(c, m, depth + 1);
  };
  for (const i of json.scenes?.[json.scene ?? 0]?.nodes ?? json.nodes.map((_: unknown, k: number) => k)) visit(i, ID, 0);
  return out;
}
/** Knoten für `writeGLB`: Lage ist immer die der ganzen Datei, `parent` nennt das bewegliche Teil, an dem er hängt */
export interface Body { name: string; parent?: string; tris: Tris[] }
/** Schreibt Knoten mit ihren Netzen, Maße in Metern, y nach oben. Gleiche Ecken teilen sich einen Platz */
export function writeGLB(bodies: Body[], grey: Vec3 = [0.42, 0.45, 0.49]): Uint8Array {
  const mats: { name: string; color: Vec3 }[] = [], bin: Uint8Array[] = [], views: object[] = [], accs: object[] = [], meshes: object[] = []; let off = 0;
  const store = (b: Uint8Array, target: number) => { views.push({ buffer: 0, byteOffset: off, byteLength: b.length, target }); bin.push(b); off += b.length; const pad = (4 - (b.length % 4)) % 4; if (pad) { bin.push(new Uint8Array(pad)); off += pad; } return views.length - 1; };
  const mesh = (list: Tris[]) => {
    const by = new Map<string, { m: number; list: Float32Array[] }>();
    for (const t of list) { if (!t.pos.length) continue; const color = (t.color ?? grey).map((x) => Math.round(x * 1000) / 1000) as Vec3, k = `${t.name ?? ""}|${color}`; let e = by.get(k); if (!e) { let m = mats.findIndex((x) => `${x.name}|${x.color}` === k); if (m < 0) m = mats.push({ name: t.name ?? "", color }) - 1; by.set(k, (e = { m, list: [] })); } e.list.push(t.pos); }
    const primitives = [...by.values()].map(({ m, list: l }) => {
      const seen = new Map<string, number>(), pos: number[] = [], idx: number[] = [];
      for (const p of l) for (let i = 0; i < p.length; i += 3) { const k = `${p[i]},${p[i + 1]},${p[i + 2]}`; let n = seen.get(k); if (n === undefined) { n = pos.length / 3; seen.set(k, n); pos.push(p[i], p[i + 1], p[i + 2]); } idx.push(n); }
      const P = Float32Array.from(pos), [min, max] = bounds([{ pos: P }]), wide = seen.size > 65535, I = wide ? Uint32Array.from(idx) : Uint16Array.from(idx);
      const a = accs.push({ bufferView: store(new Uint8Array(P.buffer), 34962), componentType: 5126, count: seen.size, type: "VEC3", min, max }) - 1, b = accs.push({ bufferView: store(new Uint8Array(I.buffer), 34963), componentType: wide ? 5125 : 5123, count: idx.length, type: "SCALAR" }) - 1;
      return { attributes: { POSITION: a }, indices: b, material: m };
    });
    return primitives.length ? meshes.push({ primitives }) - 1 : undefined;
  };
  const nodes = bodies.map((b) => { const m = mesh(b.tris); return { name: b.name, ...(m !== undefined ? { mesh: m } : {}) } as { name: string; children?: number[] }; }), roots: number[] = [];
  bodies.forEach((b, i) => { const p = b.parent === undefined ? -1 : bodies.findIndex((x) => x.name === b.parent); if (p < 0) roots.push(i); else (nodes[p].children ??= []).push(i); });
  let js = strToU8(JSON.stringify({ asset: { version: "2.0", generator: "StageCraft Vision" }, scene: 0, scenes: [{ nodes: roots }], nodes, ...(meshes.length ? { meshes, accessors: accs, bufferViews: views, buffers: [{ byteLength: off }], materials: mats.map((m) => ({ ...(m.name ? { name: m.name } : {}), pbrMetallicRoughness: { baseColorFactor: [...m.color, 1], metallicFactor: 0, roughnessFactor: 0.7 }, doubleSided: true })) } : {}) }));
  if (js.length % 4) { const p = new Uint8Array(js.length + 4 - (js.length % 4)).fill(32); p.set(js); js = p; }
  const out = new Uint8Array(20 + js.length + (off ? 8 + off : 0)), d = view(out); d.setUint32(0, 0x46546c67, true); d.setUint32(4, 2, true); d.setUint32(8, out.length, true); d.setUint32(12, js.length, true); d.setUint32(16, 0x4e4f534a, true); out.set(js, 20);
  if (off) { let p = 20 + js.length; d.setUint32(p, off, true); d.setUint32(p + 4, 0x004e4942, true); p += 8; for (const b of bin) { out.set(b, p); p += b.length; } }
  return out;
}

/** Grundkörper, mittig um den Ursprung */
export function primitive(type: string, [l, w, h]: Vec3): Tris[] {
  const t: number[] = [], quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) => t.push(...a, ...b, ...c, ...a, ...c, ...d), ring = (k: number, n: number): [number, number] => [(Math.cos((k / n) * 2 * Math.PI) * l) / 2, (Math.sin((k / n) * 2 * Math.PI) * w) / 2];
  if (/cylinder/i.test(type)) for (let i = 0, n = 32; i < n; i++) { const a = ring(i, n), b = ring(i + 1, n); quad([...a, -h / 2], [...b, -h / 2], [...b, h / 2], [...a, h / 2]); t.push(0, 0, h / 2, ...a, h / 2, ...b, h / 2, 0, 0, -h / 2, ...b, -h / 2, ...a, -h / 2); }
  else if (/sphere/i.test(type)) for (let j = 0, m = 12; j < m; j++) for (let i = 0, n = 24; i < n; i++) { const p = (a: number, b: number): Vec3 => { const f = Math.sin((b / m) * Math.PI), [x, y] = ring(a, n); return [x * f, y * f, (-Math.cos((b / m) * Math.PI) * h) / 2]; }; quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)); }
  else { const v = (x: number, y: number, z: number): Vec3 => [(x * l) / 2, (y * w) / 2, (z * h) / 2]; for (const s of [-1, 1]) { const q = s > 0 ? quad : (a: Vec3, b: Vec3, c: Vec3, d: Vec3) => quad(d, c, b, a); q(v(s, -1, -1), v(s, 1, -1), v(s, 1, 1), v(s, -1, 1)); q(v(1, s, -1), v(-1, s, -1), v(-1, s, 1), v(1, s, 1)); q(v(-1, -1, s), v(1, -1, s), v(1, 1, s), v(-1, 1, s)); } }
  return [{ pos: new Float32Array(t), color: null }];
}

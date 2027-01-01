// Objekte einer MVR-Datei, die keine Lampen sind: gleiche 3D-Modelle werden ein Teil, 3DS und GLB zu einer eigenen 3D-Datei. docs/mvr.md
import { hashOf, toB64 } from "./gdtfs.ts";
import { checkGlb } from "./make.ts";
import { bounds, DOWN, ID, move, mul, read3DS, readGLB, UP, writeGLB, type Mat, type Tris } from "./mesh.ts";
import type { Rig, Thing } from "./mvr.ts";
import { uuidOf } from "./mvr.ts";
import { LAYERS, type Layer, type Part, type Vec3 } from "./plan.ts";

/** GLB-Dateien rechnen in Metern mit Y oben, 3DS-Dateien in mm mit Z oben. Ergebnis beider: mm in den Achsen von MVR */
const GLB: Mat = UP.map((x) => x * 1000), OUT: Mat = DOWN.map((x) => x / 1000);
/** Mehr Dreiecke kommen nicht in ein Teil */
const MOST = 3e6;
export interface Solids { /** Teil je Objekt */ of: Map<Thing, Part>; things: Thing[]; files: Record<string, string>; /** Objekte ohne lesbares Modell */ empty: number }
/** `merge`: alle Objekte einer Ebene werden ein Teil, für Dateien mit sehr vielen Einzelteilen */
export async function solids(rig: Pick<Rig, "things" | "read" | "names">, merge: boolean, tick: () => Promise<void> = async () => {}): Promise<Solids> {
  const out: Solids = { of: new Map(), things: [], files: {}, empty: 0 }, nets = new Map<string, Tris[] | null>();
  const load = (f: string): Tris[] | null => {
    if (nets.has(f)) return nets.get(f)!; let t: Tris[] | null = null;
    try { const b = rig.read(f); if (b) t = /\.3ds$/i.test(f) ? read3DS(b) : /\.(glb|gltf)$/i.test(f) ? readGLB(b, (n) => rig.read(n)).map((x) => ({ ...x, pos: move(GLB, x.pos) })) : null; } catch { /* unlesbar: bleibt weg */ }
    if (t && !t.some((x) => x.pos.length)) t = null; nets.set(f, t); return t;
  };
  const part = async (name: string, layer: Layer, list: Tris[], verbatim: Uint8Array | null, house: boolean): Promise<Part | null> => {
    const n = list.reduce((s, t) => s + t.pos.length / 9, 0); if (!n || n > MOST) return null;
    const data = verbatim ?? writeGLB([{ name: "objekt", tris: list.map((t) => ({ ...t, pos: move(OUT, t.pos) })) }]), file = await hashOf(data); out.files[file] ??= toB64(data);
    const [lo, hi] = bounds(list.map((t) => ({ pos: move(DOWN, t.pos) }))).map((v) => v.map((x) => Math.round(x * 10) / 10 + 0) as Vec3), size = hi.map((x, k) => Math.round(Math.max(1, x - lo[k]) * 10) / 10) as Vec3, box = { min: lo, max: hi };
    return { id: `eigen_mvr_${file}${house ? "_r" : ""}`, name, layer, size, docks: [], rails: [], origin: "center", box, model: { own: file }, make: { kind: "datei", name: `${name}.glb`, file, size, box }, info: "Aus einer MVR-Datei, ohne Gewicht und Traglast", source: "eigen" };
  };
  if (merge) {
    const by = new Map<string, Thing[]>(); for (const t of rig.things) { const k = t.meta.layer ?? ""; (by.get(k) ?? by.set(k, []).get(k)!).push(t); }
    for (const [name, l] of by) {
      const tris: Tris[] = []; for (const t of l) { const at = placeOf(t); let any = false; for (const [f, m] of t.geo) for (const x of load(f) ?? []) { any = true; tris.push({ ...x, pos: move(mul(at, m), x.pos) }); } if (!any) out.empty++; } await tick();
      const p = await part(name || "MVR", [...new Set(l.map((t) => t.layer))].length === 1 ? l[0].layer : "sonstiges", tris, null, true); if (!p) continue;
      const t: Thing = { uuid: uuidOf(`mvr ${name}`), name, tag: "SceneObject", layer: p.layer, spec: "", mode: "", pos: [0, 0, 0], rot: [0, 0, 0, 1], geo: [], meta: { tag: "SceneObject", ...(name ? { layer: name } : {}) } }; out.things.push(t); out.of.set(t, p);
    }
    return out;
  }
  const made = new Map<string, Part | null>();
  for (const t of rig.things) {
    const key = JSON.stringify([t.layer, t.geo.map(([f, m]) => [f.toLowerCase(), m.map((x) => Math.round(x * 1e4) / 1e4)])]); let p = made.get(key);
    if (p === undefined) {
      const list = t.geo.flatMap(([f, m]) => (load(f) ?? []).map((x) => ({ ...x, pos: move(m, x.pos) })));
      // Eine einzelne GLB-Datei ohne Versatz bleibt, wie sie ist, samt ihren Texturen
      let raw: Uint8Array | null = null; if (t.geo.length === 1 && /\.glb$/i.test(t.geo[0][0]) && t.geo[0][1].every((x, k) => Math.abs(x - ID[k]) < 1e-6)) { raw = rig.read(t.geo[0][0]); try { if (raw) checkGlb(raw.slice().buffer); if (!raw || raw.length > 12e6) raw = null; } catch { raw = null; } }
      p = await part(t.name || t.meta.layer || LAYERS[t.layer], t.layer, list, raw, false); made.set(key, p); if (made.size % 20 === 0) await tick();
    }
    if (p) { out.things.push(t); out.of.set(t, p); } else out.empty++;
  }
  return out;
}
/** Lage des Objekts in den Achsen von MVR, mm */
function placeOf(t: Thing): Mat {
  const [x, y, z, w] = t.rot, [a, b, c] = t.pos, r: Mat = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), a, 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), b, 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), c]; return mul(UP, mul(r, DOWN));
}

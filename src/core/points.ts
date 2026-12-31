// Markante Punkte eines Teils: Aufnahmen, Klammern, Ecken und Rohre. Grundlage für „Von Punkt zu Punkt“.
import { Quaternion, Vector3 } from "three";
import { clampsOf, docksOf, hitchBox, hitchOf } from "./joints.ts";
import { extent, type Item, type Part, type Vec3 } from "./plan.ts";

export interface Point { item: string; at: Vector3; name: string; rank: number }
/** Rohr im Raum, auf dem jede Stelle ein Punkt sein kann */
export interface Tube { item: string; a: Vector3; b: Vector3 }

const place = (i: Item) => { const r = new Quaternion(...i.rot), p = new Vector3(...i.pos); return (v: Vec3) => new Vector3(...v).applyQuaternion(r).add(p); };

/** `rank`: Bei gleichem Abstand gehen Verbindungspunkte vor Ecken und Mitten */
export function points(i: Item, part: Part): Point[] {
  const at = place(i), hitch = hitchOf(part, i), { min, max } = hitch ? hitchBox(hitch) : extent(part), mid = min.map((x, k) => (x + max[k]) / 2) as Vec3, out: Point[] = [];
  const add = (v: Vec3, name: string, rank: number) => out.push({ item: i.id, at: at(v), name, rank });
  for (const d of docksOf(part, i)) add(d.origin, "Verbindungspunkt", 0);
  for (const c of clampsOf(part, i)) add(c.origin, "Klammer", 0);
  for (const r of part.rails) { add(r.from, "Rohrende", 1); add(r.to, "Rohrende", 1); add(r.from.map((x, k) => (x + r.to[k]) / 2) as Vec3, "Rohrmitte", 1); }
  for (let k = 0; k < 8; k++) add([k & 1 ? max[0] : min[0], k & 2 ? max[1] : min[1], k & 4 ? max[2] : min[2]], "Ecke", 2);
  for (const k of [0, 1, 2]) for (const e of [min, max]) { const v = [...mid] as Vec3; v[k] = e[k]; add(v, "Flächenmitte", 3); }
  return out.filter((p, k) => !out.slice(0, k).some((o) => o.at.distanceToSquared(p.at) < 1));
}
export const tubes = (i: Item, part: Part): Tube[] => { const at = place(i); return part.rails.map((r) => ({ item: i.id, a: at(r.from), b: at(r.to) })); };

/** Stelle auf dem Rohr, die dem Sehstrahl am nächsten kommt, auf das Raster ab Rohranfang gerundet */
export function onTube(t: Tube, eye: Vector3, dir: Vector3, grid: number): Vector3 {
  const ab = t.b.clone().sub(t.a), length = ab.length(), u = ab.divideScalar(length), n = u.clone().addScaledVector(dir, -u.dot(dir)), l = n.lengthSq();
  const s = l < 1e-6 ? 0 : eye.clone().sub(t.a).dot(n) / l;
  return t.a.clone().addScaledVector(u, Math.max(0, Math.min(length, grid ? Math.round(s / grid) * grid : s)));
}

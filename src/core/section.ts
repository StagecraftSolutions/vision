// Schnitt durch Raum und Bühne in der Ebene eines Line-Arrays, für die Ansicht und für Dokumente
import { Quaternion, Vector3 } from "three";
import type { LineArray, Side } from "./array.ts";
import { earAt, type Listen } from "./floor.ts";
import { boxOf } from "./rooms.ts";
import { activeItems, extent, type Item, type Plan } from "./plan.ts";

export interface Section { /** Podeste: Anfang, Ende, Oberkante */ stage: [number, number, number][]; /** geschnittene Teile */ cut: [number, number][][]; room: [number, number] | null }
export const membersOf = (a: LineArray) => [a.frame.id, ...a.modules.map((i) => i.id)];
/** Schnitt durch Raum und Aufbau in der Ebene des Arrays, in m ab dem Array. `mine`: Teile des Arrays selbst */
export function section(p: Plan, side: Side, own: string[]): Section {
  const a = side.ahead, x = new Vector3(a.z, 0, -a.x), mine = new Set(own), stage: [number, number, number][] = [], cut: [number, number][][] = [];
  const corners = (i: Item) => { const { min, max } = extent(p.parts[i.part]), q = new Quaternion(...i.rot), at = new Vector3(...i.pos).sub(side.origin); return Array.from({ length: 8 }, (_, k) => new Vector3(k & 1 ? max[0] : min[0], k & 2 ? max[1] : min[1], k & 4 ? max[2] : min[2]).applyQuaternion(q).add(at)); };
  for (const i of activeItems(p)) {
    if (mine.has(i.id)) continue; const c = corners(i), u = c.map((v) => v.dot(a) / 1000);
    if (p.parts[i.part].origin === "top") stage.push([Math.min(...u), Math.max(...u), Math.max(...c.map((v) => v.y)) / 1000]);
    const hit: [number, number][] = []; for (let k = 0; k < 8; k++) for (const b of [1, 2, 4]) if (!(k & b)) { const v = c[k], w = c[k | b], d0 = v.dot(x), d1 = w.dot(x); if (d0 * d1 < 0) { const r = v.clone().lerp(w, d0 / (d0 - d1)); hit.push([r.dot(a) / 1000, r.y / 1000]); } }
    if (hit.length > 2) { const m = hit.reduce((t, q) => [t[0] + q[0] / hit.length, t[1] + q[1] / hit.length], [0, 0]); cut.push(hit.sort((q, r) => Math.atan2(q[1] - m[1], q[0] - m[0]) - Math.atan2(r[1] - m[1], r[0] - m[0]))); }
  }
  const at = side.elements.length ? side.origin.clone().setY(side.low * 1000) : side.origin, room = (p.rooms ?? []).map(boxOf).filter((b) => b.containsPoint(at)).sort((m, n) => m.getSize(new Vector3()).length() - n.getSize(new Vector3()).length())[0];   // sonst die Gesamtfläche
  let lo = -Infinity, hi = Infinity; for (const [o, d, from, to] of [[at.x, a.x, room?.min.x ?? -p.room.width / 2, room?.max.x ?? p.room.width / 2], [at.z, a.z, room?.min.z ?? -p.room.depth / 2, room?.max.z ?? p.room.depth / 2]]) { if (Math.abs(d) < 1e-6) { if (o < from || o > to) lo = Infinity; continue; } const t = [(from - o) / d, (to - o) / d].sort((m, n) => m - n); lo = Math.max(lo, t[0]); hi = Math.min(hi, t[1]); }
  return { stage, cut, room: lo < hi ? [lo / 1000, hi / 1000] as [number, number] : null };
}
/** Publikum laut Plan. Ohne Angabe: ab 1 m vor der Bühne bis zum Ende des Raums, mindestens 30 m, stehend */
export function listenOf(p: Plan, r: Section): Listen { if (p.listen) return p.listen; const from = Math.max(2, Math.round(Math.max(...r.stage.map((x) => x[1]), 0) + 1)); return { from, to: Math.max(Math.round(r.room?.[1] ?? 0), from + 5, 30), ear: 1.7 }; }
/** Ohrhöhe entlang des Bodens als Linie, mit allen Knicken zwischen Anfang und Ende */
export const earLine = (l: Listen): [number, number][] => [l.from, ...(l.floor ?? []).map((p) => p[0]).filter((u) => u > l.from && u < l.to), l.to].map((u) => [u, earAt(l, u)]);

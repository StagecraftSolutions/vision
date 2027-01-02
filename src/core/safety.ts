// Fangseile: zweite Sicherung hängender Geräte. Sie tragen in der Lastrechnung nichts, sondern werden nur geplant, gezählt und verglichen.
// Der Anschlag folgt aus der Lage: vom Gerät zur nächsten Stelle auf dem Rohr, das es trägt. So bleibt er beim Verschieben richtig. docs/lasten.md
import { Box3, Quaternion, Vector3 } from "three";
import type { Counted, Counts } from "./deckparts.ts";
import type { Load } from "./load.ts";
import { extent, type Item, type Part, type Vec3 } from "./plan.ts";
import { tubes } from "./points.ts";

type Parts = Record<string, Part>;
/** Länge in mm und zulässiges Gerätegewicht laut Hersteller des Seils */
export interface Safety { len: number; kg?: number }
/** Längen, unter denen „Fangseil dazu“ die kürzeste passende wählt */
export const LENGTHS = [600, 1000, 1500, 2000, 3000];
const MAX = 20000;
export const validSafety = (s: Safety) => !!s && typeof s === "object" && Number.isFinite(s.len) && s.len > 0 && s.len <= MAX && (s.kg === undefined || (Number.isFinite(s.kg) && s.kg > 0));
export interface Hung {
  item: Item; part: Part;
  /** Gewicht des Geräts mit allem, was daran hängt */
  kg: number; missing: number;
  /** Punkt oben am Gerät und nächste Stelle auf dem Rohr darüber */
  from: Vec3; to: Vec3; dist: number;
  safety?: Safety;
  /** Freier Fall, bis das Seil spannt */
  drop?: number;
  state: "none" | "bad" | "open" | "fits"; text: string;
}
const de = (n: number, d = 1) => n.toLocaleString("de", { maximumFractionDigits: d });
/** Alle Geräte, die an Traversen hängen. Was selbst an einem Gerät hängt, zählt zu diesem */
export function hanging(items: Item[], parts: Parts, loads: Load[]): Hung[] {
  const gear = (i: Item) => { const p = parts[i.part]; return p.layer === "licht" || p.layer === "ton" || !!p.beam || !!p.effect || !!p.laser; };
  const by = new Map(items.map((i) => [i.id, i])), on = new Map<string, string[]>(); for (const l of loads) if (!l.truss && !l.scaffold) for (const id of l.ids) on.set(id, l.on);
  const bearer = new Map<string, Set<string>>(); for (const l of loads) if (l.truss || l.scaffold) for (const id of l.on) for (const t of l.ids) (bearer.get(id) ?? bearer.set(id, new Set()).get(id)!).add(t);
  const all = [...bearer.keys()].map((id) => by.get(id)!).filter(gear), below = new Set(all.flatMap((i) => on.get(i.id) ?? [])), out: Hung[] = [];
  for (const i of all) {
    if (below.has(i.id)) continue;
    const p = parts[i.part], { min, max } = extent(p), q = new Quaternion(...i.rot), at = new Vector3(...i.pos), box = new Box3();
    for (let k = 0; k < 8; k++) box.expandByPoint(new Vector3(k & 1 ? max[0] : min[0], k & 2 ? max[1] : min[1], k & 4 ? max[2] : min[2]).applyQuaternion(q).add(at));
    const mid = box.getCenter(new Vector3()), from = mid.clone().setY(box.max.y); let to: Vector3 | null = null;
    for (const t of bearer.get(i.id)!) for (const r of tubes(by.get(t)!, parts[by.get(t)!.part])) { const d = r.b.clone().sub(r.a), c = r.a.clone().addScaledVector(d, Math.max(0, Math.min(1, from.clone().sub(r.a).dot(d) / d.lengthSq()))); if (c.y > mid.y && (!to || c.distanceTo(from) < to.distanceTo(from))) to = c; }
    if (!to) continue;   // steht auf der Traverse oder daneben
    if (from.y > to.y) from.setY(to.y);
    const group = [i, ...(on.get(i.id) ?? []).map((x) => by.get(x)!)], kg = group.reduce((s, x) => s + (parts[x.part].weightKg ?? 0), 0), missing = group.filter((x) => !parts[x.part].weightKg).length, dist = from.distanceTo(to), s = i.safety;
    const base = { item: i, part: p, kg, missing, from: from.toArray() as Vec3, to: to.toArray() as Vec3, dist };
    if (!s) { out.push({ ...base, state: "none", text: "ohne Fangseil" }); continue; }
    if (s.len < dist) { out.push({ ...base, safety: s, state: "bad", text: `zu kurz, bis zum Rohr sind es ${de(Math.ceil(dist / 10), 0)} cm` }); continue; }
    const drop = Math.sqrt(s.len ** 2 - Math.hypot(from.x - to.x, from.z - to.z) ** 2) - (to.y - from.y), over = !!s.kg && kg > s.kg;
    out.push({ ...base, safety: s, drop, state: over ? "bad" : !s.kg || missing ? "open" : "fits", text: over ? `${de(kg)} kg, zulässig sind ${de(s.kg!)} kg` : [!s.kg && "zulässiges Gewicht des Seils fehlt", missing && `${missing === 1 ? "ein Gewicht fehlt" : `${missing} Gewichte fehlen`}`].filter(Boolean).join(", ") || `${de(kg)} von ${de(s.kg!)} kg` });
  }
  return out;
}
/** Kürzeste übliche Länge, die mit etwas Luft vom Gerät bis zum Rohr reicht */
export const lengthFor = (h: Hung) => LENGTHS.find((l) => l >= h.dist + 100) ?? Math.ceil((h.dist + 100) / 500) * 500;
/** Verlauf für die Darstellung: schlaffes Seil hängt durch */
export function sag(h: Hung): Vec3[] {
  const a = new Vector3(...h.from), b = new Vector3(...h.to), slack = h.safety ? Math.max(0, h.safety.len - h.dist) : 0, out: Vec3[] = [], down = Math.min(250, slack / 2.2), side = Math.min(120, 30 + slack / 5);
  for (let k = 0; k <= 8; k++) { const t = k / 8, w = 4 * t * (1 - t); out.push(a.clone().lerp(b, t).add(new Vector3(side * w, -down * w, 0)).toArray() as Vec3); }
  return out;
}
/** Mengen je Länge für Materialliste und Stückliste */
export function ropes(list: Hung[], own: Counts = {}): Counted[] {
  const n = new Map<number, number>(); for (const h of list) if (h.safety) n.set(h.safety.len, (n.get(h.safety.len) ?? 0) + 1);
  return [...n].sort((a, b) => a[0] - b[0]).map(([len, calc]) => { const key = `fangseil:${len}`; return { key, name: `Fangseil ${de(len / 10)} cm`, calc, n: own[key] ?? calc, own: own[key] !== undefined }; });
}

// Trassen: gerade Traversenstrecken, wie sie im Plan liegen, mit allem, was daran hängt. Entstehen von selbst, siehe docs/plaene.md
import { Quaternion, Vector3 } from "three";
import { bounds } from "./build.ts";
import type { Item, Part, Vec3 } from "./plan.ts";
import { mates, type Mate } from "./snap.ts";

export type RunKind = "quer" | "laengs" | "schraeg" | "turm" | "rohr" | "boden" | "frei";
export interface Run { id: string; name: string; kind: RunKind; /** Traversen, Ecken und Rohre der Trasse */ ids: string[]; /** Anfang und Ende in mm, von links nach rechts und von hinten nach vorn */ ends?: [Vec3, Vec3]; /** mm */ length: number; /** selbst vergebener Name */ own?: true }
export interface Runs { list: Run[]; /** Trasse je Teil, auch für alles, was daran hängt */ of: Map<string, Run> }
export const FLOOR = "boden", FREE = "frei";

const v = (a: Vec3) => new Vector3(...a), TRUSS = /^truss-/, GAP = 900;
const tight = (a: Vector3) => a.toArray().map((x) => Math.round(x)) as Vec3;
/** Gerades Stück: genau zwei Traversenenden, die voneinander weg zeigen */
function straight(i: Item, p: Part): [Vector3, Vector3] | null {
  const d = p.docks.filter((x) => TRUSS.test(x.system)); if (d.length !== 2) return null;
  const a = v(d[0].origin), b = v(d[1].origin), u = b.clone().sub(a); if (u.length() < 1) return null; u.normalize();
  if (v(d[1].axis).normalize().dot(u) < 0.98 || v(d[0].axis).normalize().dot(u) > -0.98) return null;
  const q = new Quaternion(...i.rot), at = v(i.pos); return [a.applyQuaternion(q).add(at), b.applyQuaternion(q).add(at)];
}
interface Raw { ids: string[]; a: Vector3; b: Vector3; u: Vector3; kind: RunKind }

/** Alle Trassen in fester Reihenfolge: quer von vorn nach hinten, längs von links nach rechts, schräge, Türme, Rohre. `names`: eigene Namen, Schlüssel ist ein Teil der Trasse */
export function runs(items: Item[], parts: Record<string, Part>, names: Record<string, string> = {}, all: Mate[] = mates(items, parts)): Runs {
  const byId = new Map(items.map((i) => [i.id, i])), raw: Raw[] = [], of = new Map<string, Run>();
  const pieces = items.flatMap((i) => { const e = straight(i, parts[i.part]); return e ? [{ id: i.id, a: e[0], b: e[1] }] : []; }), used = new Set<string>();
  for (const p of pieces) {
    if (used.has(p.id)) continue; used.add(p.id); const u = p.b.clone().sub(p.a).normalize(), ids = [p.id]; let lo = 0, hi = p.a.distanceTo(p.b);
    // Ein Eckstück dazwischen trennt die Strecke nicht
    for (let more = true; more;) { more = false; for (const o of pieces) { if (used.has(o.id)) continue; const a = o.a.clone().sub(p.a), b = o.b.clone().sub(p.a), x = a.dot(u), y = b.dot(u); if (a.addScaledVector(u, -x).length() > 15 || b.addScaledVector(u, -y).length() > 15) continue; const l = Math.min(x, y), h = Math.max(x, y); if (l > hi + GAP || h < lo - GAP) continue; used.add(o.id); ids.push(o.id); lo = Math.min(lo, l); hi = Math.max(hi, h); more = true; } }
    let a = p.a.clone().addScaledVector(u, lo), b = p.a.clone().addScaledVector(u, hi); const d = b.clone().sub(a).normalize(), up = Math.abs(d.y), x = Math.abs(d.x), z = Math.abs(d.z), kind: RunKind = up > 0.9 ? "turm" : x > 0.98 ? "quer" : z > 0.98 ? "laengs" : "schraeg";
    if (kind === "turm" ? d.y < 0 : x >= z ? d.x < 0 : d.z < 0) [a, b] = [b, a];
    raw.push({ ids, a, b, u: b.clone().sub(a).normalize(), kind });
  }
  // Ecken und Anschlussteile gehören zur nächsten Strecke, waagerechte vor Türmen
  const hosts = new Map<string, Raw>(); for (const r of raw) for (const id of r.ids) hosts.set(id, r);
  const away = (r: Raw, p: Vector3) => { const d = p.clone().sub(r.a), t = Math.max(0, Math.min(r.b.distanceTo(r.a), d.dot(r.u))); return d.addScaledVector(r.u, -t).length(); };
  for (const i of items) { const p = parts[i.part]; if (hosts.has(i.id) || p.beam || !p.docks.some((d) => TRUSS.test(d.system)) || !raw.length) continue; const c = bounds([i], parts).getCenter(new Vector3()), near = raw.map((r) => ({ r, d: away(r, c) })).sort((x, y) => x.d - y.d || +(x.r.kind === "turm") - +(y.r.kind === "turm")), flat = near.find((n) => n.r.kind !== "turm" && n.d < near[0].d + 200) ?? near[0]; if (flat.d < GAP) { flat.r.ids.push(i.id); hosts.set(i.id, flat.r); } }
  // Einzelne Rohre, zum Beispiel an Stativen
  for (const i of items) { const p = parts[i.part], r = p.rails.find((x) => x.system.startsWith("tube-") && v(x.to).distanceTo(v(x.from)) > 500); if (hosts.has(i.id) || p.beam || p.effect || p.laser || p.origin === "top" || !r) continue; const q = new Quaternion(...i.rot), a = v(r.from).applyQuaternion(q).add(v(i.pos)), b = v(r.to).applyQuaternion(q).add(v(i.pos)), one: Raw = { ids: [i.id], a, b, u: b.clone().sub(a).normalize(), kind: "rohr" }; raw.push(one); hosts.set(i.id, one); }

  const label = (list: Raw[], name: (r: Raw, k: number, n: number) => string) => list.map((r, k) => ({ r, name: name(r, k, list.length) })), level = (r: Raw) => (r.a.y + r.b.y) / 2, mid = (r: Raw, k: "x" | "z") => (r.a[k] + r.b[k]) / 2;
  const of3 = (k: number, n: number, words: [string, string, string]) => (n === 1 ? "Traverse" : k === 0 ? words[0] : k === n - 1 ? words[1] : n === 3 ? words[2] : `${words[2]} ${k}`);
  const at = (kind: RunKind, axis: "x" | "z", way: 1 | -1, words: [string, string, string]) => {
    // Ein schräges Dach bleibt eine Ebene, erst 1,5 m tiefer ist „unten“
    const list = raw.filter((r) => r.kind === kind), tops = list.length ? Math.max(...list.map(level)) : 0, high = list.filter((r) => level(r) > tops - 1500), low = list.filter((r) => level(r) <= tops - 1500), sorted = (l: Raw[]) => l.sort((a, b) => (mid(a, axis) - mid(b, axis)) * way || mid(a, axis === "x" ? "z" : "x") - mid(b, axis === "x" ? "z" : "x"));
    return [...label(sorted(high), (_, k, n) => (kind === "laengs" && n === 1 ? "Längstraverse" : of3(k, n, words))), ...label(sorted(low), (_, k, n) => `${kind === "laengs" && n === 1 ? "Längstraverse" : of3(k, n, words)} unten`)];
  };
  const towers = raw.filter((r) => r.kind === "turm"), cx = towers.reduce((s, r) => s + r.a.x, 0) / (towers.length || 1), cz = towers.reduce((s, r) => s + r.a.z, 0) / (towers.length || 1);
  const named = [...at("quer", "z", -1, ["Front-Traverse", "Back-Traverse", "Mittel-Traverse"]), ...at("laengs", "x", 1, ["Seite links", "Seite rechts", "Längs-Traverse"]), ...label(raw.filter((r) => r.kind === "schraeg").sort((a, b) => a.a.x - b.a.x), (_, k) => `Schräge Traverse ${k + 1}`),
    ...label(towers.sort((a, b) => b.a.z - a.a.z || a.a.x - b.a.x), (r, _, n) => (n === 1 ? "Turm" : `Turm ${[Math.abs(r.a.z - cz) > 300 ? (r.a.z > cz ? "vorn" : "hinten") : "", Math.abs(r.a.x - cx) > 300 ? (r.a.x < cx ? "links" : "rechts") : ""].filter(Boolean).join(" ")}`.trim())), ...label(raw.filter((r) => r.kind === "rohr").sort((a, b) => b.a.z - a.a.z || a.a.x - b.a.x), (r) => parts[byId.get(r.ids[0])!.part].name)];
  // Gleiche Namen bekommen eine Nummer
  const many = new Map<string, number>(), seen = new Map<string, number>(); for (const n of named) many.set(n.name, (many.get(n.name) ?? 0) + 1);
  const list = named.map(({ r, name }): Run => { const k = (seen.get(name) ?? 0) + 1; seen.set(name, k); const own = r.ids.map((id) => names[id]).find(Boolean), run: Run = { id: [...r.ids].sort()[0], name: own ?? (many.get(name)! > 1 ? `${name} ${k}` : name), kind: r.kind, ids: r.ids, ends: [tight(r.a), tight(r.b)], length: Math.round(r.a.distanceTo(r.b)), ...(own ? { own: true } : {}) }; for (const id of r.ids) of.set(id, run); return run; });

  // Was daran hängt: über Verbindungen nach außen, das Nächste zuerst
  const link = new Map<string, string[]>(); for (const m of all) { (link.get(m.a.item) ?? link.set(m.a.item, []).get(m.a.item)!).push(m.b.item); (link.get(m.b.item) ?? link.set(m.b.item, []).get(m.b.item)!).push(m.a.item); }
  const solid = new Set(of.keys()), todo = [...solid]; for (const id of todo) for (const n of link.get(id) ?? []) if (!of.has(n)) { const p = parts[byId.get(n)!.part]; if (p.origin === "top") continue; of.set(n, of.get(id)!); todo.push(n); }
  // Ohne Verbindung: dicht an einer Strecke, am Boden oder auf einem Podest, sonst frei
  const floor: Run = { id: FLOOR, name: names[FLOOR] ?? "Boden und Bühne", kind: "boden", ids: [], length: 0 }, rest: Run = { id: FREE, name: names[FREE] ?? "Ohne Trasse", kind: "frei", ids: [], length: 0 }, decks = items.filter((i) => parts[i.part].origin === "top").map((i) => bounds([i], parts));
  for (const i of items) {
    const p = parts[i.part]; if (of.has(i.id) || !(p.beam || p.effect || p.laser || p.sound)) continue; const b = bounds([i], parts), c = b.getCenter(new Vector3()), under = decks.filter((d) => c.x >= d.min.x && c.x <= d.max.x && c.z >= d.min.z && c.z <= d.max.z && d.max.y <= b.min.y + 50).reduce((y, d) => Math.max(y, d.max.y), 0);
    const near = raw.map((r, k) => ({ k, d: away(r, c) })).sort((x, y) => x.d - y.d)[0]; if (b.min.y - under > 400 && near && near.d < 800) of.set(i.id, list.find((r) => r.ids.includes(raw[near.k].ids[0]))!); else of.set(i.id, b.min.y - under < 400 ? floor : rest);
  }
  const on = new Set(of.values()); for (const r of [floor, rest]) if (on.has(r)) list.push(r);
  return { list, of };
}

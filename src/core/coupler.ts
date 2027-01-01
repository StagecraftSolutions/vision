// Klemme einer Lampe wechseln: eingebaute Klemme oder ein eigenes Teil aus der Library, auf Wunsch mit Zapfen dazwischen. Beschreibung: docs/verbindungen.md
import { Matrix4, Quaternion, Vector3 } from "three";
import { link } from "./axes.ts";
import { clampsOf, slides } from "./joints.ts";
import type { Dock, Item, Part, Vec3 } from "./plan.ts";
import { fit, mates, moved, PLUG, seated, steady, turnTo, worldDocks } from "./snap.ts";

type Parts = Record<string, Part>;
const v = (a: Vec3) => new Vector3(...a), rot = (i: Pick<Item, "rot">) => new Quaternion(...i.rot);
/** Eine Klemme mit dem, was zwischen ihr und der Lampe sitzt */
export interface Coupler { clamp: Part; adapter?: Part }
/** Stelle, an der die Lampe ein Rohr greift. `chain`: eigene Klemme und Adapter, leer bei der eingebauten */
interface Grip { at: Vector3; along: Vector3; rail: { item: string; id: string } | null; dock?: string; chain: string[] }

const plugs = (p: Part) => p.docks.filter((d) => PLUG.test(d.system));
/** Klemme für ein Rohr mit Schraube, Zapfen oder Aufnahme quer dazu */
const isClamp = (p: Part, tube: string) => !p.beam && p.clamp === tube && !p.hitches && !p.rails.length && (p.clamps?.length ?? 1) === 1 && !slides(p, p.clamps?.[0].part) && plugs(p).some((d) => Math.abs(v(d.axis).dot(v(clampsOf(p, {})[0].along))) < 0.01);
/** Anschluss der Klemme und der Lampe, dazwischen höchstens ein Adapter */
function path(lamp: Dock[], c: Coupler): { lamp: Dock; clamp: Dock; low?: Dock; high?: Dock } | null {
  for (const a of lamp) for (const b of plugs(c.clamp)) {
    if (!c.adapter) { if (fit(a, b)) return { lamp: a, clamp: b }; continue; }
    for (const low of plugs(c.adapter)) for (const high of plugs(c.adapter)) if (low !== high && fit(low, b) && fit(high, a) && v(low.axis).dot(v(high.axis)) < -0.99) return { lamp: a, clamp: b, low, high };
  }
  return null;
}
/** Alle Klemmen aus `library`, an die diese Lampe passt. Ohne Zwischenstück geht vor */
export function couplers(lamp: Part, library: Iterable<Part>): Coupler[] {
  if (!lamp.beam || !lamp.clamp || !plugs(lamp).length) return [];
  const all = [...library], between = all.filter((p) => !p.clamp && !p.beam && p.layer !== "ton" && plugs(p).length === 2 && p.docks.length === 2).sort((a, b) => Math.max(...a.size) - Math.max(...b.size)), out: Coupler[] = [];
  for (const clamp of all) if (isClamp(clamp, lamp.clamp)) { const adapter = path(lamp.docks, { clamp }) ? null : between.find((x) => path(lamp.docks, { clamp, adapter: x })); if (adapter !== undefined) out.push({ clamp, ...(adapter ? { adapter } : {}) }); }
  return out.sort((a, b) => a.clamp.name.localeCompare(b.clamp.name, "de"));
}

function grips(lamp: Item, items: Item[], parts: Parts): Grip[] {
  const all = mates(items, parts), by = new Map(items.map((i) => [i.id, i])), part = parts[lamp.part], out: Grip[] = [];
  const grab = (i: Item, chain: string[], dock?: string) => { for (const c of clampsOf(parts[i.part], i)) { const m = all.find((x) => x.a.item === i.id && x.a.id === c.id && x.system.startsWith("tube-")); out.push({ at: v(c.origin).applyQuaternion(rot(i)).add(v(i.pos)), along: v(c.along).applyQuaternion(rot(i)), rail: m ? { item: m.b.item, id: m.b.id } : null, chain, ...(dock ? { dock } : {}) }); } };
  if (!seated([lamp, ...items.filter((i) => i.id !== lamp.id)], parts).has(lamp.id)) { grab(lamp, []); return out; }
  for (const m of all) { const mine = m.a.item === lamp.id ? m.a : m.b.item === lamp.id ? m.b : null; if (!mine || !PLUG.test(m.system)) continue;
    const chain = [mine === m.a ? m.b.item : m.a.item];
    for (let n = 0; n < chain.length && n < 4; n++) { const i = by.get(chain[n])!; if (parts[i.part].clamp) { grab(i, chain, mine.id); break; } for (const k of all) if (PLUG.test(k.system)) for (const [x, y] of [[k.a, k.b], [k.b, k.a]]) if (x.item === i.id && y.item !== lamp.id && !chain.includes(y.item)) chain.push(y.item); }
  }
  return part.docks.length ? out : [];
}
/** Hängt die Lampe an einem Rohr? Dann: die gewählte Klemme, null bei der eingebauten */
export function couplerOf(lamp: Item, items: Item[], parts: Parts): { clamp: string | null; ids: string[] } | null {
  const g = grips(lamp, items, parts); if (!g.length || !g.some((x) => x.rail)) return null; const by = new Map(items.map((i) => [i.id, i])), ids = g.flatMap((x) => x.chain);
  return { clamp: ids.length ? by.get(ids.find((x) => parts[by.get(x)!.part].clamp)!)?.part ?? null : null, ids };
}

/** Setzt eine Lampe an eine andere Klemme, `to` null: wieder an die eingebaute. Der Platz am Rohr und die Lichtrichtung bleiben. Die Teile müssen schon in `parts` stehen */
export function couple(items: Item[], active: Item[], parts: Parts, id: string, to: Coupler | null, newId: () => string): boolean {
  const lamp = items.find((i) => i.id === id)!, part = parts[lamp.part], old = grips(lamp, active, parts); if (!old.length) return false;
  const way = to && path(part.docks, to), own = clampsOf(part, lamp), gone = new Set(old.flatMap((g) => g.chain)); if (to && !way) return false;
  if ([lamp, ...items.filter((i) => gone.has(i.id))].some((i) => i.locked)) return false;
  // Die Lampe hing fest an der Traverse? Dann hängt auch die neue Klemme fest
  const rails = new Set(old.flatMap((g) => g.rail?.item ?? [])), holders = new Set([id, ...gone]), firm = items.some((i) => i.links?.some((l) => (holders.has(i.id) && rails.has(l.to)) || (rails.has(i.id) && holders.has(l.to))));
  for (let n = items.length - 1; n >= 0; n--) if (gone.has(items[n].id)) items.splice(n, 1);
  for (const i of items) if (i.links) { i.links = i.links.filter((l) => !gone.has(l.to) && !((i.id === id && rails.has(l.to)) || (rails.has(i.id) && l.to === id))); if (!i.links.length) delete i.links; }
  const made: Item[] = [], keep = { ...(lamp.group ? { group: lamp.group } : {}), ...(lamp.option ? { option: lamp.option } : {}) };
  if (!to) {
    // Die eingebaute Klemme liegt wieder längs am Rohr, der Kopf gleicht die Drehung aus
    const along = v(own[0].along).applyQuaternion(rot(lamp)), r = [1, -1].map((s) => new Quaternion().setFromUnitVectors(along, old[0].along.clone().multiplyScalar(s))).sort((a, b) => Math.abs(b.w) - Math.abs(a.w))[0];
    const at = own.reduce((s, c) => s.add(v(c.origin)), new Vector3()).divideScalar(own.length).applyQuaternion(rot(lamp)).add(v(lamp.pos)), mid = old.reduce((s, g) => s.add(g.at), new Vector3()).divideScalar(old.length);
    Object.assign(lamp, steady([lamp], moved([lamp], r, at, mid), parts).get(id)!);
  } else {
    const docks = worldDocks([lamp], parts).filter((d) => d.dock.system === way!.lamp.system && d.dock.gender === way!.lamp.gender), set = (p: Part, r: Quaternion, pos: Vector3): Item => { const i = { id: newId(), part: p.id, pos: pos.toArray() as Vec3, rot: r.toArray() as Item["rot"], ...keep }; made.push(i); return i; };
    let shifted = false;
    // Je Anschluss der Lampe eine Klemme, senkrecht darüber auf dem Rohr. Moving Heads haben zwei
    for (const dock of docks) {
      const line = old[0], at = line.at.clone().addScaledVector(line.along, dock.at.clone().sub(line.at).dot(line.along)), g = { at, along: line.along }, c = clampsOf(to.clamp, {})[0];
      const basis = (x: Vector3, y: Vector3) => new Matrix4().makeBasis(x, y, x.clone().cross(y)), up = dock.axis.clone(), along = g.along.clone().addScaledVector(up, -g.along.dot(up));
      const r = new Quaternion().setFromRotationMatrix(basis(along.normalize(), up).multiply(basis(v(c.along), v(way!.clamp.axis).negate()).transpose())), clamp = set(to.clamp, r, g.at.clone().sub(v(c.origin).applyQuaternion(r)));
      let end = worldDocks([clamp], parts).find((d) => d.dock.id === way!.clamp.id)!;
      if (to.adapter) { const a = set(to.adapter, new Quaternion(), new Vector3()), low = worldDocks([a], parts).find((d) => d.dock.id === way!.low!.id)!; Object.assign(a, moved([a], turnTo(low, end), low.at, end.at).get(a.id)!); end = worldDocks([a], parts).find((d) => d.dock.id === way!.high!.id)!; }
      if (!shifted) { lamp.pos = v(lamp.pos).add(end.at).sub(dock.at).toArray().map((x) => Math.round(x * 100) / 100 + 0) as Vec3; shifted = true; }
    }
    items.push(...made);
  }
  const now = [...active.filter((i) => !gone.has(i.id)), ...made], mine = new Set([id, ...made.map((i) => i.id)]);
  for (const m of mates(now, parts)) { const a = mine.has(m.a.item), b = mine.has(m.b.item); if ((a && b) || (firm && a !== b && rails.has(a ? m.b.item : m.a.item))) link(items, m, true); }
  return true;
}

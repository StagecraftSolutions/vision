// Ein Teil durch ein anderes ersetzen: Lage, Gruppe, Richtung und Farbe bleiben, das Modell wechselt. Beschreibung: docs/bedienung.md
import { Quaternion, Vector3 } from "three";
import { link, linked } from "./axes.ts";
import { clampsOf, docksOf } from "./joints.ts";
import { setPatch } from "./patch.ts";
import { extent, type Item, type Part, type Vec3 } from "./plan.ts";
import { follow, mates, type Mate } from "./snap.ts";

type Parts = Record<string, Part>;
const v = (a: Vec3) => new Vector3(...a);
/** Punkte im Teil, an denen es sitzen kann */
const spots = (p: Part, i: Item) => [...docksOf(p, i).map((d) => ({ id: d.id, system: d.system, at: v(d.origin), axis: v(d.axis), both: false })), ...clampsOf(p, i).map((c) => ({ id: c.id, system: c.system, at: v(c.origin), axis: v(c.along), both: true }))];
/** Was nur zum alten Modell gehört, fällt weg */
function clean(i: Item, part: Part): void {
  delete i.joints; delete i.hitch; delete i.face; delete i.rail; delete i.drawer; delete i.lids; delete i.extra; if (!part.effect) delete i.shot; if (!part.screen) delete i.play; if (!part.laser) delete i.laser;
  if (!part.beam) { delete i.aim; if (!part.screen && !part.laser) delete i.color; delete i.light; }
  if (part.beam || part.effect || part.laser) setPatch(i, { mode: undefined, n: undefined, a: undefined }); else delete i.patch;
}
/** Tiefster Punkt im Raum */
const floor = (i: Item, p: Part) => { const e = extent(p), q = new Quaternion(...i.rot); let y = Infinity; for (let k = 0; k < 8; k++) y = Math.min(y, new Vector3(k & 1 ? e.max[0] : e.min[0], k & 2 ? e.max[1] : e.min[1], k & 4 ? e.max[2] : e.min[2]).applyQuaternion(q).y); return i.pos[1] + y; };

/**
 * Ersetzt das Teil von `id` durch `part` (muss schon in `parts` stehen). Es bleibt an dem Punkt, an dem es sitzt:
 * Stehendes am Boden, Hängendes am obersten Anschluss, sonst an seinem Ursprung. Angehängtes geht mit.
 * Ergebnis: wie viele Teile vorher und nachher daran saßen.
 */
export function swap(items: Item[], active: Item[], parts: Parts, id: string, part: Part): { had: number; has: number } {
  const at = items.find((i) => i.id === id)!, was = structuredClone(at), old = parts[was.part], all = mates(active, parts), mine = all.filter((m) => m.a.item === id || m.b.item === id);
  const other = (m: Mate) => (m.a.item === id ? m.b.item : m.a.item), own = (m: Mate) => (m.a.item === id ? m.a.id : m.b.id), firm = new Set(mine.filter((m) => linked(items, m)).map(other)), had = new Set(mine.map(other));
  for (const i of items) if (i.links) { i.links = i.links.filter((l) => l.to !== id && i.id !== id); if (!i.links.length) delete i.links; }
  at.part = part.id; clean(at, part);
  const rot = new Quaternion(...at.rot), before = spots(old, was), after = spots(part, at), move = (d: Vector3) => { at.pos = at.pos.map((x, k) => Math.round((x + d.getComponent(k)) * 100) / 100 + 0) as Vec3; };
  const stands = Math.abs(floor(was, old)) < 5 && old.origin !== "top"; let held = "";
  if (stands) move(new Vector3(0, floor(was, old) - floor(at, part), 0));
  else {
    // Der oberste Anschluss, für den das neue Teil einen passenden hat. Gleicher Name geht vor, sonst die ähnlichste Richtung
    for (const m of [...mine].sort((a, b) => b.at.y - a.at.y)) {
      const s = before.find((x) => x.id === own(m)); if (!s) continue;
      const fits = after.filter((x) => x.system === s.system && x.both === s.both).map((x) => ({ x, k: (x.id === s.id ? 1 : 0) + (x.both ? Math.abs(x.axis.dot(s.axis)) : x.axis.dot(s.axis)) })).sort((a, b) => b.k - a.k)[0];
      if (!fits || fits.k < 0.9) continue;
      held = other(m); move(s.at.clone().sub(fits.x.at).applyQuaternion(rot)); break;
    }
    if (!held && old.origin !== part.origin) move(new Vector3(0, floor(was, old) - floor(at, part), 0));
  }
  // Was darunter oder darauf sitzt, folgt seinem Anschluss, solange nichts Gesperrtes und nicht der Halt selbst mitmüsste
  const rest = active.filter((i) => i.id !== id), locked = new Set(rest.filter((i) => i.locked).map((i) => i.id)), go = follow(was, at, [was, ...rest], parts);
  if (go.size && !go.has(held) && ![...go.keys()].some((x) => locked.has(x))) for (const i of items) if (go.has(i.id)) { const p = go.get(i.id)!, d = v(p.pos).sub(v(i.pos)); if (i.aim) i.aim = i.aim.map((x, k) => Math.round(x + d.getComponent(k))) as Vec3; Object.assign(i, p); }
  const now = mates(active, parts).filter((m) => m.a.item === id || m.b.item === id); for (const m of now) if (firm.has(other(m))) link(items, m, true);
  return { had: had.size, has: new Set(now.map(other)).size };
}

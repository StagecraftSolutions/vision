// Zusammenhalt von Teilen: Gruppen und Baugruppen. Gruppen halten Teile nur im Plan zusammen.
// Baugruppen: aus einer Auswahl anlegen, in ein Design setzen, per Knopf auf den Stand der Vorlage bringen.
// Im Design bleiben ihre Teile einzelne Objekte. Materialliste, Einrasten und Licht müssen dafür nichts Neues können.
import { Box3, Quaternion, Vector3 } from "three";
import { canon, emptyPlan, extent, newId, type Item, type Kind, type Part, type Plan, type Vec3 } from "./plan.ts";
import { outer, regroup, tidy, type Scope } from "./groups.ts";
import { bare, setPatch } from "./patch.ts";
import { connected, moved } from "./snap.ts";

const v = (a: Vec3) => new Vector3(...a), ZERO = () => new Vector3();
type Parts = Record<string, Part>;

/** Was gemeinsam ausgewählt, bewegt und kopiert wird: Gruppen und gesetzte Baugruppen */
const ties = (i: Item, scope: Scope) => [...(outer(i, scope) ? [`g${outer(i, scope)}`] : []), ...(i.asm ? [`a${i.asm.id}`] : [])];
/** Erweitert eine Auswahl auf alles, was zusammengehört. Eine Gruppe kann Baugruppen enthalten */
export function whole(ids: Iterable<string>, items: Item[], scope: Scope = {}): string[] {
  const on = new Set(ids), all = new Set<string>(), tied = new Map(items.map((i) => [i, ties(i, scope)]));
  for (let n = -1; n !== all.size;) { n = all.size; for (const i of items) if (on.has(i.id) || tied.get(i)!.some((t) => all.has(t))) { on.add(i.id); for (const t of tied.get(i)!) all.add(t); } }
  return [...on];
}
/** Die eine Baugruppe, zu der alle Teile gehören, sonst null */
export function only(items: Item[]): { id: string; of: string } | null {
  const a = items[0]?.asm;
  return a && items.every((i) => i.asm?.id === a.id) ? a : null;
}

/** Ausdehnung im Raum */
export function bounds(items: Item[], parts: Parts): Box3 {
  const b = new Box3();
  for (const i of items) { const e = extent(parts[i.part]), q = new Quaternion(...i.rot); for (let k = 0; k < 8; k++) b.expandByPoint(new Vector3(k & 1 ? e.max[0] : e.min[0], k & 2 ? e.max[1] : e.min[1], k & 4 ? e.max[2] : e.min[2]).applyQuaternion(q).add(v(i.pos))); }
  return b;
}
/** Dreht und schiebt Teile samt den Zielpunkten ihrer Lampen */
function carry(items: Item[], r: Quaternion, pivot: Vector3, to: Vector3): Item[] {
  const p = moved(items, r, pivot, to);
  return items.map((i) => ({ ...structuredClone(i), ...p.get(i.id)!, ...(i.aim ? { aim: v(i.aim).sub(pivot).applyQuaternion(r).add(to).toArray().map(Math.round) as Vec3 } : {}) }));
}
const pick = <T>(all: Record<string, T> | undefined, keys: Iterable<string>) => Object.fromEntries([...new Set(keys)].flatMap((k) => (all && Object.hasOwn(all, k) ? [[k, all[k]]] : [])));
const filesOf = (parts: Parts) => Object.values(parts).flatMap((p) => [...(p.model && "own" in p.model ? [p.model.own.split("#")[0]] : []), ...(p.gdtf ? [p.gdtf.file] : [])]);

/** Schreibt feste Verbindungen und Kabel auf neue Kennungen um. Verbindungen zu Objekten, die nicht dabei sind, entfallen */
function relink(items: Item[], to: Map<string, string>): void {
  for (const i of items) if (i.links) { i.links = i.links.flatMap((l) => (to.has(l.to) ? [{ ...l, to: to.get(l.to)! }] : [])); if (!i.links.length) delete i.links; }
  for (const i of items) if (i.wires) { i.wires = i.wires.flatMap((w) => (to.has(w.to) ? [{ ...w, to: to.get(w.to)! }] : [])); if (!i.wires.length) delete i.wires; }
}
/** Räumt auf, was kein Objekt mehr braucht */
export function prune(plan: Plan): void {
  tidy(plan);
  if (plan.items.some((i) => i.links || i.wires)) relink(plan.items, new Map(plan.items.map((i) => [i.id, i.id])));
  plan.parts = pick(plan.parts, [...plan.items, ...Object.values(pick(plan.assemblies, plan.items.flatMap((i) => i.asm?.of ?? []))).flatMap((a) => a.items)].map((i) => i.part));
  const asm = pick(plan.assemblies, plan.items.flatMap((i) => i.asm?.of ?? []));
  if (Object.keys(asm).length) plan.assemblies = asm; else delete plan.assemblies;
}
/** Ohne nicht mehr verwendete 3D-Dateien, für Ablage und Export */
export function slim(plan: Plan): Plan {
  const files = pick(plan.files, [...filesOf(plan.parts), ...Object.values(plan.mvr?.files ?? {}), ...(plan.rooms ?? []).flatMap((r) => (r.shell ? [r.shell.file] : []))]), out = { ...plan };
  if (Object.keys(files).length) out.files = files; else delete out.files;
  return out;
}

/** Neue Vorlage aus Teilen eines Designs. Ursprung: Mitte der Grundfläche. Enthaltene Baugruppen gehen darin auf, Varianten fallen weg */
export function template(name: string, kind: Kind, from: Plan, items: Item[]): { doc: Plan; origin: Vector3 } {
  const b = bounds(items, from.parts), c = b.getCenter(ZERO()), origin = new Vector3(Math.round(c.x), Math.round(b.min.y), Math.round(c.z));
  const doc: Plan = { ...emptyPlan(name), level: "baugruppe", kind, parts: structuredClone(pick(from.parts, items.map((i) => i.part))) };
  doc.items = carry(items, new Quaternion(), origin, ZERO()).map(({ asm, option, group, locked, house, twin, patch, ...i }) => ({ ...i, id: newId() }));
  relink(doc.items, new Map(items.map((i, k) => [i.id, doc.items[k].id])));
  doc.files = from.files; if (from.buy) doc.buy = structuredClone(from.buy); const out = slim(doc);
  return { doc: out, origin };
}
/** Macht aus den Teilen, aus denen `doc` gerade entstanden ist, das erste Exemplar */
export function adopt(plan: Plan, items: Item[], doc: Plan): void {
  const id = newId();
  remember(plan, doc);
  items.forEach((i, k) => { i.asm = { id, of: doc.id, src: doc.items[k].id }; });
}
/** Stand der Vorlage ins Design übernehmen. Teile, die das Design schon kennt, behalten ihren Stand */
function remember(plan: Plan, doc: Plan) {
  (plan.assemblies ??= {})[doc.id] = { name: doc.name, kind: doc.kind ?? "sonstiges", updated: doc.updated, items: structuredClone(doc.items).map(({ asm, option, group, locked, house, twin, patch, ...i }) => i) };
  for (const [k, p] of Object.entries(doc.parts)) plan.parts[k] ??= structuredClone(p);
  if (doc.files) plan.files = { ...doc.files, ...plan.files };
  if (doc.buy) plan.buy = { ...doc.buy, ...plan.buy };
}
/** Setzt eine Baugruppe mit ihrem Ursprung nach `at`. Ergebnis: die neuen Objekte */
export function insert(plan: Plan, doc: Plan, at: Vec3): Item[] {
  // Ein neues Exemplar nimmt den Stand, den das Design schon kennt. So bleiben alle Exemplare gleich
  if (!plan.assemblies?.[doc.id]) remember(plan, doc);
  const id = newId(), made = carry(plan.assemblies![doc.id].items, new Quaternion(), ZERO(), v(at)).map((i) => ({ ...i, id: newId(), asm: { id, of: doc.id, src: i.id } }));
  relink(made, new Map(made.map((i) => [i.asm!.src, i.id]))); plan.items.push(...made); return made;
}

const body = (name: string, kind: Kind | undefined, items: Item[]) => canon([name, kind ?? "sonstiges", items.map(({ asm, option, group, locked, house, twin, patch, ...i }) => i)]);
/** Verwendete Baugruppen, deren Vorlage neuer ist */
export function outdated(plan: Plan, docs: Plan[]): { doc: Plan; count: number }[] {
  return docs.flatMap((doc) => {
    const a = plan.assemblies?.[doc.id];
    if (!a || doc.updated <= a.updated || !doc.items.length || body(a.name, a.kind, a.items) === body(doc.name, doc.kind, doc.items)) return [];
    return [{ doc, count: new Set(plan.items.flatMap((i) => (i.asm?.of === doc.id ? [i.asm.id] : []))).size }];
  });
}
/** Was am einzelnen Exemplar im Design eingestellt sein kann */
const OWN = ["finish", "aim", "color", "light", "joints", "hitch", "rail", "face", "shot", "play", "laser", "patch", "safety"] as const;
/** Bringt alle Exemplare auf den Stand der Vorlage. Lage im Design und dort Eingestelltes (Licht, Farbe …) bleiben */
export function update(plan: Plan, doc: Plan): void {
  const old = plan.assemblies?.[doc.id]; if (!old) return;
  delete plan.assemblies![doc.id]; remember(plan, doc);
  const now = plan.assemblies![doc.id].items, sets = new Map<string, Item[]>(), was = new Map(old.items.map((i) => [i.id, i]));
  for (const i of plan.items) if (i.asm?.of === doc.id) (sets.get(i.asm.id) ?? sets.set(i.asm.id, []).get(i.asm.id)!).push(i);
  for (const [id, set] of sets) {
    // Lage des Exemplars aus den Teilen, die noch zueinander passen. Einzelne können über ein Gelenk verstellt sein (Stativ ausgefahren)
    const place = (a: Item) => { const b = was.get(a.asm!.src)!, r = new Quaternion(...a.rot).multiply(new Quaternion(...b.rot).invert()); return { a, b, r, zero: v(b.pos).negate().applyQuaternion(r).add(v(a.pos)) }; };
    const seen = set.filter((i) => was.has(i.asm!.src)).map(place); if (!seen.length) continue;
    const agree = (x: (typeof seen)[0]) => seen.filter((y) => x.zero.distanceTo(y.zero) < 5 && Math.abs(x.r.dot(y.r)) > 0.9999).length;
    const { a, b, r } = seen.reduce((m, x) => (agree(x) > agree(m) ? x : m)), at = (list: Item[]) => carry(list, r, v(b.pos), v(a.pos));
    const before = new Map(at(old.items).map((i) => [i.id, i])), have = new Map(set.map((i) => [i.asm!.src, i])), same = set.every((i) => canon(i.option) === canon(a.option));
    // Vervielfältigt: Neue Teile gehören an jedem Exemplar zusammen
    const twin = a.twin && set.every((i) => i.twin?.of === a.twin!.of && i.twin.n === a.twin!.n) ? a.twin : undefined;
    const next = at(now).map((n) => {
      const mine = have.get(n.id), base = before.get(n.id), option = mine ? mine.option : same ? a.option : undefined, near = mine ?? a, item: Item = { ...n, id: mine?.id ?? newId(), asm: { id, of: doc.id, src: n.id }, ...(option ? { option } : {}), ...(near.group ? { group: near.group } : {}), ...(near.locked ? { locked: true as const } : {}), ...(mine?.twin ? { twin: mine.twin } : !mine && twin ? { twin: { ...twin, src: `${twin.of}.${n.id}` } } : {}) };
      if (mine && base) for (const k of OWN) if (canon(mine[k]) !== canon(base[k])) { if (mine[k] === undefined) delete item[k]; else Object.assign(item, { [k]: mine[k] }); }
      return item;
    });
    // Verbindungen innerhalb kommen aus der Vorlage, die nach außen bleiben
    const inside = new Set(set.map((i) => i.id)); relink(next, new Map(next.map((i) => [i.asm!.src, i.id])));
    for (const i of next) { const out = have.get(i.asm!.src)?.links?.filter((l) => !inside.has(l.to)); if (out?.length) i.links = [...(i.links ?? []), ...structuredClone(out)]; }
    const first = plan.items.indexOf(set[0]), gone = new Set(set);
    plan.items = [...plan.items.slice(0, first), ...next, ...plan.items.slice(first).filter((i) => !gone.has(i))];
  }
}
/** Vorlage aus dem Stand im Design, wenn die Datei der Baugruppe hier fehlt */
export function restore(plan: Plan, of: string): Plan {
  const a = plan.assemblies![of];
  return slim({ ...emptyPlan(a.name), id: of, updated: a.updated, level: "baugruppe", kind: a.kind, items: structuredClone(a.items), parts: structuredClone(pick(plan.parts, a.items.map((i) => i.part))), files: plan.files, ...(plan.buy ? { buy: structuredClone(plan.buy) } : {}) });
}
/** Kopien in neuen Gruppen (mit `plan` auch ihre Namen) und als eigene Exemplare ihrer Baugruppen, nicht gesperrt */
export function copies(items: Item[], by: Vec3, plan?: Plan): Item[] {
  const ids = new Map<string, string>(), fresh = (id: string) => ids.get(id) ?? ids.set(id, newId()).get(id)!, to = plan ? regroup(plan, items, fresh, (n) => `${n} Kopie`) : (id?: string) => id && fresh(id);
  const out = items.map((i) => {
    const c: Item = { ...structuredClone(i), id: newId(), pos: i.pos.map((x, k) => x + by[k]) as Vec3 };
    delete c.locked; delete c.twin; if (c.patch) setPatch(c, { no: undefined, id: undefined, u: undefined, a: undefined, more: bare(c.patch.more) }); if (c.group) c.group = to(c.group); if (c.asm) c.asm.id = fresh(c.asm.id);
    return c;
  });
  relink(out, new Map(items.map((i, k) => [i.id, out[k].id]))); return out;
}
/** Datei unter neuer Kennung öffnen, wenn es sie hier schon gibt */
export function renew(doc: Plan): Plan {
  const id = newId(); let out: Plan = { ...structuredClone(doc), id };
  if (out.level === "komponente") { const old = out.items[0].part, now = `eigen_${id}`; out = { ...out, items: [{ ...out.items[0], part: now }], parts: { [now]: { ...out.parts[old], id: now } } }; }
  return out;
}

const FRAME = new Set(["traversen", "dach"]), NEAR = 60;
/** Traversenkonstrukt, zu dem ein Teil gehört, mit allem, was daran hängt. Aufgelegtes wie Planenträger und Plane zählt dazu, Podeste nicht. Leer: keine Traverse dabei */
export function trussOf(id: string, items: Item[], parts: Parts): Set<string> {
  const layer = (i: Item) => parts[i.part].layer, act = items.filter((i) => layer(i) !== "buehne"); if (!act.some((i) => i.id === id)) return new Set();
  const on = connected(id, act, parts), frame = act.filter((i) => FRAME.has(layer(i))), box = new Map(frame.map((i) => [i.id, bounds([i], parts).expandByScalar(NEAR / 2)]));
  for (const todo = frame.filter((i) => on.has(i.id)); todo.length;) {
    const at = box.get(todo.pop()!.id)!;
    for (const i of frame) if (!on.has(i.id) && box.get(i.id)!.intersectsBox(at)) for (const x of connected(i.id, act, parts)) { on.add(x); const f = frame.find((y) => y.id === x); if (f) todo.push(f); }
  }
  return frame.some((i) => on.has(i.id) && layer(i) === "traversen") ? on : new Set();
}

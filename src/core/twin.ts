// Vervielfältigen: Exemplare, gespiegelt oder in einer Reihe, die gemeinsam bearbeitet werden. Beschreibung: docs/bausteine.md
import { Matrix4, Quaternion, Vector3 } from "three";
import { between, carry, shifted, spot, toStart, shutOf } from "./arrange.ts";
import { link, linked } from "./axes.ts";
import { clampsOf, docksOf } from "./joints.ts";
import { chain, exactly, makeGroup, membersOf, regroup, sameDatum, courseOf, type Course } from "./groups.ts";
import { extent, newId, type Item, type Part, type Plan, type Quat, type Twin, type Vec3 } from "./plan.ts";
import { setPatch } from "./patch.ts";
import { cargo } from "./rack.ts";
import { mates, type Mate } from "./snap.ts";

const v = (a: Vec3) => new Vector3(...a), clean = (a: number[], n: number) => a.map((x) => Math.round(x * n) / n + 0);
const pose = (i: Item) => new Matrix4().compose(v(i.pos), new Quaternion(...i.rot), new Vector3(1, 1, 1));

// ---------- Spiegeln eines Teils ----------
/** Ebenen, an denen ein Teil selbst spiegelbildlich sein kann: erst die drei Hauptebenen, dann die Diagonalen (Ecken) */
const R2 = Math.SQRT1_2, PLANES = [[1, 0, 0], [0, 0, 1], [0, 1, 0], [R2, 0, R2], [R2, 0, -R2], [R2, R2, 0], [R2, -R2, 0], [0, R2, R2], [0, R2, -R2]].map((a) => v(a as Vec3));
const reflect = (n: Vector3, at: Vector3) => { const m = new Matrix4().set(1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, 0, -2 * n.x * n.y, 1 - 2 * n.y * n.y, -2 * n.y * n.z, 0, -2 * n.x * n.z, -2 * n.y * n.z, 1 - 2 * n.z * n.z, 0, 0, 0, 0, 1), d = 2 * n.dot(at); return m.setPosition(n.x * d, n.y * d, n.z * d); };
const own = new WeakMap<Part, Map<string, { n: Vector3; at: Vector3 }>>();
/** Ebene im Teil, an der es sich in sich selbst spiegelt. Ohne passende zählt links/rechts, das Bild weicht dann etwas ab */
function symmetry(part: Part, item: Item): { n: Vector3; at: Vector3 } {
  const known = own.get(part) ?? own.set(part, new Map()).get(part)!, key = item.hitch ?? "", old = known.get(key); if (old) return old;
  const { min, max } = extent(part), mid = v(min).add(v(max)).multiplyScalar(0.5), size = v(max).sub(v(min)), still = { hitch: item.hitch };
  const at = [...docksOf(part, still).map((d) => ({ p: v(d.origin), a: v(d.axis), k: `${d.system}${d.gender ?? ""}${d.part ?? ""}`, both: false })), ...clampsOf(part, still).map((c) => ({ p: v(c.origin), a: v(c.along), k: `${c.system}${c.part ?? ""}`, both: true }))];
  const fits = (n: Vector3, by: Vector3) => {
    const m = reflect(n, by), even = (a: number, b: number) => !(n.getComponent(a) && n.getComponent(b)) || Math.abs(size.getComponent(a) - size.getComponent(b)) < 4; if (!even(0, 1) || !even(0, 2) || !even(1, 2)) return false;
    // Gelenke: Schieben nur in der Ebene, Drehachsen in der Ebene oder senkrecht dazu
    if ((part.motion ?? []).some((j) => { const d = Math.abs(v(j.axis).dot(n)); return d < 1e-3 ? j.type === "hinge" && Math.abs(v(j.origin).sub(by).dot(n)) > 2 : j.type === "slide" || d < 0.999; })) return false;
    return at.every((d) => { const p = d.p.clone().applyMatrix4(m), a = d.a.clone().transformDirection(m); return at.some((e) => e.k === d.k && e.p.distanceTo(p) < 1.5 && (e.both ? Math.abs(e.a.dot(a)) : e.a.dot(a)) > 0.999); });
  };
  let best = { n: PLANES[0], at: mid };
  search: for (const n of PLANES) for (const by of [mid, new Vector3()]) { if ((part.origin === "top" && n.y) || !fits(n, by)) continue; best = { n, at: by }; break search; }
  known.set(key, best); return best;
}
/** Das Teil spiegelbildlich an der Ebene durch `at` mit der Richtung `n` */
export function mirrored(i: Item, part: Part, n: Vector3, at: Vector3): Pick<Item, "pos" | "rot" | "joints" | "aim" | "light"> {
  const s = symmetry(part, i), m = reflect(n, at).multiply(pose(i)).multiply(reflect(s.n, s.at)), p = new Vector3(), q = new Quaternion(); m.decompose(p, q, new Vector3());
  const out: Pick<Item, "pos" | "rot" | "joints" | "aim" | "light"> = { pos: clean(p.toArray(), 100) as Vec3, rot: clean(q.toArray(), 1e6) as Quat };
  if (i.joints) out.joints = Object.fromEntries(Object.entries(i.joints).map(([id, x]) => { const j = part.motion?.find((k) => k.id === id); if (!j || j.type !== "hinge" || Math.abs(v(j.axis).dot(s.n)) > 0.7 || -x < j.min || -x > j.max) return [id, x]; return [id, -x + 0]; }));
  if (i.aim) out.aim = clean(v(i.aim).applyMatrix4(reflect(n, at)).toArray(), 1) as Vec3;
  if (i.light) { const l = { ...i.light } as Record<string, unknown>; if (typeof l.pan === "number") l.pan = -l.pan + 0; out.light = l as Item["light"]; }
  return out;
}

// ---------- Exemplare ----------
export const twinOf = (plan: Plan, id: string): Twin | undefined => plan.twins?.[plan.items.find((i) => i.id === id)?.twin?.of ?? ""];
const members = (items: Item[], of: string) => { const m = new Map<number, Item[]>(); for (const i of items) if (i.twin?.of === of) (m.get(i.twin.n) ?? m.set(i.twin.n, []).get(i.twin.n)!).push(i); return m; };
export const twinCount = (plan: Plan, of: string) => members(plan.items, of).size;
/** Macht aus der Auswahl das erste Exemplar und legt die übrigen an. Ergebnis: Kennung, oder ein Satz, warum es nicht geht */
export function multiply(plan: Plan, ids: string[], how: Twin, count = 2): { of: string } | { why: string } {
  const on = new Set(ids), items = plan.items.filter((i) => on.has(i.id)); if (!items.length) return { why: "Nichts ausgewählt" };
  if (items.some((i) => i.twin)) return { why: "Davon gehört schon etwas zu einer Anordnung, bitte erst lösen" };
  const of = newId(); (plan.twins ??= {})[of] = structuredClone(how);
  if (items.length > 1 && !exactly(plan, items) && !items.every((i) => i.asm && i.asm.id === items[0].asm?.id)) makeGroup(plan, ids);
  for (const i of items) i.twin = { of, n: 0, src: i.id };
  if (how.count) count = how.count; if (how.track) toStart(items, plan.parts, how);
  align(plan, of, 0, Array.from({ length: how.mirror ? 2 : count }, (_, n) => n)); return { of };
}
/** Bringt alle Exemplare auf den Stand von `lead`. `ns`: Nummern, die es danach gibt */
export function align(plan: Plan, of: string, lead: number, ns?: number[]): void {
  const t = plan.twins![of], all = members(plan.items, of), from = all.get(lead) ?? [], want = (ns ?? [...all.keys()]).filter((n) => n !== lead), step = v(t.by);
  const drop = new Set([...all].filter(([n]) => n !== lead && !want.includes(n)).flatMap(([, l]) => l.map((i) => i.id))), src = new Map(from.map((i) => [i.twin!.src, i])), made = new Map<number, Map<string, string>>(), born: Item[] = [];
  // Umschließt eine Gruppe mehrere Exemplare oder mehr als das Vorbild, bleiben die Kopien darin. Sonst bekommt jedes Exemplar seine eigene
  const others = [...all].filter(([n]) => n !== lead).flatMap(([, l]) => l), around = new Set(others.flatMap((i) => chain(plan.groups, i.group))), ids = new Set(from.map((i) => i.id)), stays = (g: string) => (others.length ? around.has(g) : !membersOf(plan, g).every((i) => ids.has(i.id)));
  const go = new Map(t.mirror ? [] : want.map((n) => [n, between(t, lead, n, from)]));
  for (const n of want) {
    const have = new Map((all.get(n) ?? []).map((i) => [i.twin!.src, i])), to = new Map<string, string>(); made.set(n, to); const tag = (x: string) => { const base = x.split("~")[0], k = `${base}${n ? `~${of.slice(0, 8)}.${n}` : ""}`; return k === x ? `${base}~${of.slice(0, 8)}.${n}` : k; }, groupOf = regroup(plan, from, tag, (x) => `${x} ${t.mirror ? "gespiegelt" : n + 1}`, stays);
    for (const [s, i] of have) if (!src.has(s)) drop.add(i.id);
    for (const [s, i] of src) {
      const old = have.get(s), c: Item = { ...structuredClone(i), id: old?.id ?? newId(), twin: { of, n, src: s } }; delete c.links; to.set(i.id, c.id);
      // Nummer und Adresse hat jedes Exemplar für sich, den Modus gemeinsam
      if (c.patch || old?.patch) setPatch(c, { no: old?.patch?.no, u: old?.patch?.u, a: old?.patch?.a });
      if (t.mirror) Object.assign(c, mirrored(i, plan.parts[i.part], step.clone().normalize(), v(t.at))); else Object.assign(c, carry(i, go.get(n)!));
      if (c.group) c.group = groupOf(c.group); if (c.asm) c.asm = { ...c.asm, id: tag(c.asm.id) };
      if (old) { for (const k of Object.keys(old)) delete (old as unknown as Record<string, unknown>)[k]; Object.assign(old, c); } else born.push(c);
    }
  }
  plan.items = plan.items.filter((i) => !drop.has(i.id)); plan.items.push(...born);
  // Kabel laufen innerhalb eines Exemplars
  for (const to of made.values()) { const here = new Set(to.values()); for (const i of plan.items) if (here.has(i.id) && i.wires) { i.wires = i.wires.flatMap((w) => (to.has(w.to) ? [{ ...w, to: to.get(w.to)! }] : [])); if (!i.wires.length) delete i.wires; } }
  // Feste Verbindungen: dort, wo beim Vorbild eine sitzt, auch zu Teilen außerhalb, wenn an der Stelle eins ist
  const mine = new Set(from.map((i) => i.id)), copies = new Set([...made.values()].flatMap((m) => [...m.values()])), firm = plan.items.some((i) => i.links);
  if (!firm) return;
  for (const i of plan.items) if (i.links) { i.links = i.links.filter((l) => !copies.has(l.to)); if (!i.links.length) delete i.links; }
  const joints = mates(plan.items, plan.parts), at = (m: Mate) => [Math.round(m.at.x / 20), Math.round(m.at.y / 20), Math.round(m.at.z / 20)], cell = new Map<string, Mate[]>(); for (const m of joints) if (copies.has(m.a.item) || copies.has(m.b.item)) { const k = at(m).join(); (cell.get(k) ?? cell.set(k, []).get(k)!).push(m); }
  for (const m of joints) {
    if (!(mine.has(m.a.item) || mine.has(m.b.item)) || copies.has(m.a.item) || copies.has(m.b.item) || !linked(plan.items, m)) continue;
    for (const [n, to] of made) {
      const p = t.mirror ? m.at.clone().applyMatrix4(reflect(step.clone().normalize(), v(t.at))) : m.at.clone().applyMatrix4(go.get(n)!), [x, y, z] = [p.x, p.y, p.z].map((c) => Math.round(c / 20)), ok = (e: string, s: string) => (mine.has(s) ? to.get(s) === e : !copies.has(e) && !mine.has(e));
      search: for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const c of cell.get([x + i, y + j, z + k].join()) ?? []) if (c.system === m.system && c.at.distanceTo(p) < 5 && ((ok(c.a.item, m.a.item) && ok(c.b.item, m.b.item)) || (ok(c.a.item, m.b.item) && ok(c.b.item, m.a.item)))) { link(plan.items, c, true); break search; }
    }
  }
}
/** Gerade absichtlich geänderte Linien und Kreise. `settle` hält das sonst für ein Verschieben aller Exemplare und rückt die Linie nach */
const reshaped = new WeakSet<Twin>();
/** Ändert Linie, Kreis oder Anzahl. Das erste Exemplar geht mit an seinen neuen Platz, die übrigen folgen. Herausgelöste Plätze bleiben frei, solange die Anzahl gleich bleibt */
export function reshape(plan: Plan, of: string, to: Twin): void {
  const t = plan.twins![of], all = members(plan.items, of), ns = [...all.keys()].sort((a, b) => a - b), lead = ns[0];
  if (t.track && to.track) { const a = spot(to, lead), b = spot(t, lead), m = !t.turn === !to.turn ? a.multiply(b.invert()) : new Matrix4().setPosition(new Vector3().setFromMatrixPosition(a).sub(new Vector3().setFromMatrixPosition(b))); for (const i of all.get(lead)!) Object.assign(i, carry(i, m)); }
  plan.twins![of] = to; reshaped.add(to); align(plan, of, lead, to.count && to.count !== t.count ? Array.from({ length: to.count }, (_, n) => n) : ns);
}
/** Macht aus zwei gleichen Hälften ein spiegelsymmetrisches Paar. `b` rückt an die Stelle, die `a` an der Ebene spiegelt */
export function pair(plan: Plan, a: string[], b: string[], how: Twin): { of: string } | { why: string } {
  const get = (l: string[]) => l.map((id) => plan.items.find((i) => i.id === id)!), from = get(a), rest = get(b); if ([...from, ...rest].some((i) => i.twin)) return { why: "Davon gehört schon etwas zu einer Anordnung, bitte erst lösen" };
  const n = v(how.by).normalize(), to = new Map<Item, Item>(); for (const i of from) { const p = v(mirrored(i, plan.parts[i.part], n, v(how.at)).pos), k = rest.filter((x) => x.part === i.part).sort((x, y) => v(x.pos).distanceTo(p) - v(y.pos).distanceTo(p))[0]; if (!k) return { why: "Die beiden Seiten bestehen nicht aus den gleichen Teilen" }; rest.splice(rest.indexOf(k), 1); to.set(i, k); }
  const of = newId(); (plan.twins ??= {})[of] = structuredClone(how); for (const [i, k] of to) { i.twin = { of, n: 0, src: i.id }; k.twin = { of, n: 1, src: i.id }; if (!k.asm) delete k.group; }
  for (const l of [from, [...to.values()]]) if (l.length > 1 && !exactly(plan, l) && !l.every((i) => i.asm && i.asm.id === l[0].asm?.id)) makeGroup(plan, l.map((i) => i.id));
  align(plan, of, 0); return { of };
}
/** Neuer Verlauf eines Pfads. Was daran aufgereiht ist, folgt */
export function setPath(plan: Plan, id: string, to: Course): void {
  const p = plan.paths?.[id]; if (!p) return; const line = courseOf(to); for (const k of ["smooth", "closed", "mids", "rail"] as const) delete p[k]; Object.assign(p, line);
  for (const [of, t] of Object.entries(plan.twins ?? {})) if (t.track?.path === id) { const { from, to: end, gap, path } = t.track; reshape(plan, of, { ...t, track: { ...structuredClone(line), path, ...(gap !== undefined ? { gap } : {}), ...(shutOf(line) ? {} : { ...(from !== undefined ? { from } : {}), ...(end !== undefined ? { to: end } : {}) }) } }); }
}
/** Bewegt eine Anordnung im Ganzen. `first`: nur das erste Exemplar, danach folgt `reshape` */
export function slide(plan: Plan, of: string, m: Matrix4, first = false): void { const all = members(plan.items, of), t = plan.twins![of], lead = Math.min(...all.keys()); for (const [n, l] of all) if (!first || n === lead) for (const i of l) Object.assign(i, carry(i, m)); if (!first) { shifted(t, m); reshaped.add(t); } }
/** Verschiebt oder dreht eine Spiegelebene oder Achse. Was daran gespiegelt ist, folgt auf der anderen Seite, was darum im Kreis steht, ebenso. `sel` bestimmt, welche Seite stehen bleibt, sonst das Vorbild */
export function movePlane(plan: Plan, id: string, at: Vec3, by: Vec3, sel: string[] = []): void {
  const line = plan.paths?.[id]; if (line) { if (line.rail) return; const go = (q: Vec3) => clean(q.map((x, k) => x + at[k] - line.pts[0][k]), 100) as Vec3; setPath(plan, id, { ...line, pts: line.pts.map(go), mids: line.mids?.map((m) => m && go(m)) }); return; }
  const p = plan.planes?.[id]; if (!p) return; const from = { at: v(p.at), by: v(p.by).normalize() }; p.at = clean(at, 100) as Vec3; p.by = clean(v(by).normalize().toArray(), 1e6) as Vec3; const on = new Set(sel);
  // Was um eine Achse steht, geht im Ganzen mit
  if (p.axis) { const m = new Matrix4().setPosition(v(p.at)).multiply(new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(from.by, v(p.by)))).multiply(new Matrix4().setPosition(from.at.negate())); for (const [of, t] of Object.entries(plan.twins ?? {})) if (t.plane === id) { for (const i of plan.items) if (i.twin?.of === of) Object.assign(i, carry(i, m)); shifted(t, m); t.at = [...p.at]; t.by = [...p.by]; reshaped.add(t); } return; }
  for (const [of, t] of Object.entries(plan.twins ?? {})) if (t.plane === id) { t.at = [...p.at]; t.by = [...p.by]; const all = [...members(plan.items, of)].sort((a, b) => a[0] - b[0]); if (all.length) align(plan, of, (all.find(([, l]) => l.some((i) => on.has(i.id))) ?? all[0])[0]); }
}
/** Zustand eines Exemplars samt fester Verbindungen, die an einem Teil außerhalb stehen */
const sign = (l: Item[], items: Item[]) => { const ids = new Set(l.map((i) => i.id)); return JSON.stringify([l, items.filter((i) => !ids.has(i.id)).flatMap((i) => (i.links ?? []).filter((k) => ids.has(k.to)).map((k) => [i.id, k]))]); };
/**
 * Nach jeder Änderung: Was an einem Exemplar anders ist als in `before`, bekommen auch die übrigen.
 * Wurden alle gleich bewegt, wandert die Spiegelebene mit, außer es ist noch etwas anderes daran gespiegelt. Eine bewegte Ebene spiegelt neu. `sel` entscheidet, wenn mehrere verschieden geändert sind.
 */
export function settle(plan: Plan, before: Item[], sel: string[] = []): void {
  // Pfade an einer Traverse gehen mit ihr mit
  for (const p of Object.values(plan.paths ?? {})) if (p.rail) { const on = plan.items.find((i) => i.id === p.rail); if (!on) { delete p.rail; continue; } const m = before.some((i) => i.id === p.rail) ? moveOf(on, before) : null; if (m) p.pts = p.pts.map((q) => clean(v(q).applyMatrix4(m).toArray(), 100) as Vec3); }
  if (!plan.twins) return; const old = new Set(before.map((i) => i.id)), chosen = new Set(sel), fresh = plan.items.filter((i) => !old.has(i.id) && !i.twin), went = new Set<string>(), taken = new Set<string>();
  for (const of of Object.keys(plan.twins)) {
    let now = members(plan.items, of); const was = members(before, of); if (now.size < 2) { for (const i of plan.items) if (i.twin?.of === of) delete i.twin; delete plan.twins[of]; continue; }
    if (taken.has(of)) continue; if (!was.size || reshaped.delete(plan.twins[of])) continue;
    // Neu Angesetztes gehört dazu
    if (fresh.length) { const all = mates([...plan.items], plan.parts); for (const [n, l] of now) for (const ids = new Set(l.map((i) => i.id));;) { const add = fresh.filter((i) => !i.twin && (all.some((m) => (m.a.item === i.id && ids.has(m.b.item)) || (m.b.item === i.id && ids.has(m.a.item))) || cargo(ids, plan.items, plan.parts).includes(i))); if (!add.length) break; for (const i of add) { i.twin = { of, n, src: i.id }; ids.add(i.id); if (l[0].group && !i.group && l.every((x) => x.group === l[0].group)) i.group = l[0].group; } } now = members(plan.items, of); }
    const changed = [...now].filter(([n, l]) => was.has(n) && sign(l, plan.items) !== sign(was.get(n)!, before)).map(([n]) => n), t = plan.twins[of], plane = t.plane ? plan.planes?.[t.plane] : undefined; if (t.plane && !plane) delete t.plane;
    const lead = () => (changed.length ? changed : [...now.keys()].sort((a, b) => a - b)).find((n) => now.get(n)!.some((i) => chosen.has(i.id))) ?? changed[0] ?? Math.min(...now.keys());
    if (plane && (JSON.stringify(plane.at) !== JSON.stringify(t.at) || JSON.stringify(plane.by) !== JSON.stringify(t.by))) { const same = !changed.length && sameDatum(t, plane); t.at = [...plane.at]; t.by = [...plane.by]; if (!same) align(plan, of, lead()); continue; }
    // Die Traverse unter der Linie wurde bewegt: Was daran aufgereiht ist, geht mit
    const rail = t.track?.rail, under = rail ? plan.items.find((i) => i.id === rail) : undefined; if (rail && !under) delete t.track!.rail; const shift = under && old.has(rail!) ? moveOf(under, before) : null;
    if (shift) { const all = changed.length === now.size && shared([...now.values()].flat(), before), along = all && all.elements.every((x, k) => Math.abs(x - shift.elements[k]) < (k > 11 ? 1 : 1e-4)), n = lead(); shifted(t, shift); if (!along) { if (!changed.length) for (const i of now.get(n)!) Object.assign(i, carry(i, shift)); align(plan, of, n); } continue; }
    if (!changed.length) continue;
    if (changed.length === now.size) {
      const d = shared([...now.values()].flat(), before);
      if (d && !t.mirror && !plane) {
        shifted(t, d); const on = t.track?.path, path = on ? plan.paths?.[on] : undefined; if (on && !path) delete t.track!.path; if (!path) continue; if (path.rail) { delete t.track!.path; continue; } const to = courseOf(t.track!); Object.assign(path, to);
        // Der Pfad geht mit, und was sonst noch daran steht
        for (const [k, x] of Object.entries(plan.twins)) { const l = plan.items.filter((i) => i.twin?.of === k); if (k === of || x.track?.path !== on || !l.length || l.some((i) => moveOf(i, before))) continue; for (const i of l) Object.assign(i, carry(i, d)); shifted(x, d); Object.assign(x.track!, structuredClone(to)); taken.add(k); } continue;
      }
      if (d) {
        const at = clean(v(t.at).applyMatrix4(d).toArray(), 100) as Vec3, by = clean(v(t.by).applyQuaternion(new Quaternion().setFromRotationMatrix(d)).toArray(), 1e4) as Vec3; if (!plane) { t.at = at; t.by = by; continue; }
        if (went.has(t.plane!)) { if (t.track) { shifted(t, d); t.at = [...plane.at]; t.by = [...plane.by]; } continue; }
        if (sameDatum({ at, by }, plane)) { if (t.track) { shifted(t, d); t.at = [...plane.at]; t.by = [...plane.by]; } continue; }
        const rest = Object.entries(plan.twins).filter(([k, x]) => k !== of && x.plane === t.plane).flatMap(([k]) => plan.items.filter((i) => i.twin?.of === k)), e = rest.length ? shared([...[...now.values()].flat(), ...rest], before) : d;
        if (e) { went.add(t.plane!); plane.at = at; plane.by = by; if (t.track) shifted(t, d); for (const x of Object.values(plan.twins)) if (x.plane === t.plane) { x.at = [...at]; x.by = [...by]; } continue; }
      }
    }
    align(plan, of, lead());
  }
  if (!Object.keys(plan.twins).length) delete plan.twins;
}
/** Bewegung eines Teils seit `before`, `null`, wenn es steht */
const moveOf = (i: Item, before: Item[]) => { const o = before.find((x) => x.id === i.id); return !o || (o.pos.every((x, k) => Math.abs(x - i.pos[k]) < 0.005) && o.rot.every((x, k) => Math.abs(x - i.rot[k]) < 1e-6)) ? null : pose(i).multiply(pose(o).invert()); };
/** Die eine Bewegung, die alle Teile gemacht haben. `null`, wenn sich sonst etwas geändert hat */
function shared(items: Item[], before: Item[]): Matrix4 | null {
  const old = new Map(before.map((i) => [i.id, i])); let d: Matrix4 | null = null;
  for (const i of items) { const o = old.get(i.id); if (!o) return null; const one = pose(i).multiply(pose(o).invert()); d ??= one; const p = v(o.pos).applyMatrix4(d), q = new Quaternion().setFromRotationMatrix(d).multiply(new Quaternion(...o.rot)); if (p.distanceTo(v(i.pos)) > 1 || Math.abs(q.dot(new Quaternion(...i.rot))) < 0.99999) return null; const rest = ({ pos, rot, aim, ...r }: Item) => JSON.stringify(r); if (rest(i) !== rest(o)) return null; }
  return d;
}
/** Löst ein Exemplar heraus oder, ohne `n`, die ganze Vervielfältigung. Die Teile bleiben stehen */
export function leave(plan: Plan, of: string, n?: number): void {
  for (const i of plan.items) if (i.twin?.of === of && (n === undefined || i.twin.n === n)) delete i.twin;
  if (n === undefined || members(plan.items, of).size < 2) { for (const i of plan.items) if (i.twin?.of === of) delete i.twin; delete plan.twins?.[of]; if (plan.twins && !Object.keys(plan.twins).length) delete plan.twins; }
}

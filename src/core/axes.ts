// Bewegungsachsen im Plan: was sich an einem Teil verstellen lässt und was dabei mitgeht. Beschreibung: docs/verbindungen.md
import { Matrix4, Quaternion, Vector3 } from "three";
import { braceOf, controls, hitchOf, limit, partMatrix, setValue, slides, under, valueOf, type Control } from "./joints.ts";
import { extent, type Item, type Part, type Vec3 } from "./plan.ts";
import { lowest, optics, panTilt, swing as span } from "./light.ts";
import { onTray } from "./rack.ts";
import { mates, PLUG, worldDocks, type Mate, type Pose } from "./snap.ts";

type Parts = Record<string, Part>;
/** Achse im Raum. `turn`: Drehung um eine runde Verbindung zweier Teile, sonst eine eingebaute Bewegung von `item` */
export interface Axis {
  key: string; item: string; name: string; kind: "slide" | "hinge" | "turn"; at: Vector3; dir: Vector3; zeroDir: Vector3;
  value: number; min: number; max: number; step?: number; zero: number; endless: boolean; control?: Control; mate?: Mate;
  /** Kopf oder Bügel einer Lampe, Werte wie in `light` (Neigung 0° = nach unten) */
  head?: "pan" | "tilt";
  /** Drehung um das Rohr, auf dem die Klemme sitzt: diese Teile gehen mit */
  ring?: Set<string>;
}
const v = (a: Vec3) => new Vector3(...a);
const matrix = (i: Pose) => new Matrix4().compose(v(i.pos), new Quaternion(...i.rot), new Vector3(1, 1, 1));
const side = (dir: Vector3) => (Math.abs(dir.y) > 0.9 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0)).addScaledVector(dir, -(Math.abs(dir.y) > 0.9 ? dir.z : dir.y)).normalize();

/** Achsen des Teils und der fest damit verbundenen in höchstens zwei Schritten: An der Box lassen sich Bügel, Schwenken und Stativhöhe einstellen. Werden es zu viele, bleiben die eigenen */
export function axesOf(id: string, items: Item[], parts: Parts, all = mates(items, parts)): Axis[] {
  const own = near(id, items, parts, all), out = [...own], seen = new Set([id]), firm = new Set(items.flatMap((i) => i.links ? [i.id, ...i.links.map((l) => l.to)] : [])); if (!firm.has(id)) return own;
  const joined = all.filter((m) => firm.has(m.a.item) && firm.has(m.b.item) && linked(items, m));
  for (let step = [id], n = 0; n < 2; n++) {
    step = joined.flatMap((m) => (step.includes(m.a.item) ? [m.b.item] : step.includes(m.b.item) ? [m.a.item] : [])).filter((x) => !seen.has(x) && !!seen.add(x));
    for (const x of step) for (const a of near(x, items, parts, all)) if (!out.some((b) => b.key === a.key || (a.kind === "turn" && !a.ring && b.kind !== "slide" && !motor(b, items, parts) && Math.abs(b.dir.dot(a.dir)) > 0.999 && b.at.clone().sub(a.at).cross(a.dir).length() < 2))) out.push(a);
  }
  const list = out.filter((a) => !(a.kind === "turn" && !a.ring && out.some((b) => b.head === "pan" && !motor(b, items, parts) && coaxial(a, b))));
  return list.length > 5 ? own : list;
}
const coaxial = (a: Axis, b: { at: Vector3; dir: Vector3 }) => Math.abs(b.dir.dot(a.dir)) > 0.999 && b.at.clone().sub(a.at).cross(a.dir).length() < 2;
/** Köpfe mit Motor haben einen begrenzten Weg über eine halbe Drehung hinaus. Alles andere dreht sich von Hand um seine Schraube */
export const powered = (p: Part) => !!p.beam && optics(p)!.pan > 180;
const motor = (a: Axis, items: Item[], parts: Parts) => a.head === "pan" && powered(parts[items.find((i) => i.id === a.item)!.part]);
const tidy = (x: number) => Math.round(x * 10) / 10 + 0;
/** Kopfstellung einer Lampe, auch wenn sie auf einen Zielpunkt zeigt */
function stance(i: Item, part: Part) { const g = part.rig!; return panTilt(i, part, v(g.tilt.origin).applyMatrix4(matrix(i))); }
/** Schwenken und Neigen einer Lampe */
function heads(i: Item, part: Part): Axis[] {
  const g = part.rig; if (!g) return []; const o = optics(part)!, now = stance(i, part), m = matrix(i), auto = powered(part), dir = v(g.pan.axis).transformDirection(m), pan = (a: Vec3) => v(a).applyAxisAngle(v(g.pan.axis), (now.pan * Math.PI) / 180).transformDirection(m);
  return [
    { key: `${i.id}/pan`, item: i.id, name: auto ? "Kopf drehen (Pan)" : part.docks.some((d) => d.system.startsWith("tv")) ? "Um den Zapfen drehen" : "Um die Schraube drehen", kind: "hinge", at: v(g.pan.origin).setY(g.tilt.origin[1] / 2).applyMatrix4(m), dir, zeroDir: new Vector3(0, 0, 1).transformDirection(m), value: tidy(now.pan), min: span(o)[0], max: span(o)[1], zero: 0, endless: !auto && o.pan >= 180, head: "pan" },
    { key: `${i.id}/tilt`, item: i.id, name: auto ? "Kopf neigen (Tilt)" : "Im Bügel neigen", kind: "hinge", at: v(g.tilt.origin).applyMatrix4(m), dir: pan(g.tilt.axis).negate(), zeroDir: new Vector3(0, -1, 0).transformDirection(m), value: tidy(now.tilt), min: lowest(o), max: o.tilt, zero: 0, endless: false, head: "tilt" },
  ];
}
/** Was über Verbindungen ab `start` erreichbar ist, ohne `cut` zu überqueren */
function flood(start: string, all: Mate[], cut: (m: Mate) => boolean): Set<string> {
  const seen = new Set([start]), todo = [start];
  for (let x; (x = todo.pop());) for (const m of all) { const o = m.a.item === x ? m.b.item : m.b.item === x ? m.a.item : null; if (o && !seen.has(o) && !cut(m)) { seen.add(o); todo.push(o); } }
  return seen;
}
const isTube = (m: Mate) => m.system.startsWith("tube-");
/** Drehung um das Gurtrohr: Jede Klemme lässt sich vor dem Festziehen um ihr Rohr schwenken, mit allem, was daran hängt */
function ring(id: string, byId: Map<string, Item>, parts: Parts, all: Mate[]): Axis | null {
  const chain = flood(id, all, (m) => !PLUG.test(m.system));
  for (const grip of all) {
    if (!isTube(grip) || !chain.has(grip.a.item)) continue;
    const c = byId.get(grip.a.item)!, p = parts[c.part]; if (p.layer === "traversen" && p.rails.length || hitchOf(p, c) || braceOf(p, c) || slides(p, grip.a.part)) continue;
    const same = (m: Mate) => isTube(m) && Math.abs(m.axis.dot(grip.axis)) > 0.999 && m.at.clone().sub(grip.at).cross(grip.axis).length() < 5, set = flood(c.id, all, same);
    if (set.has(grip.b.item) || !set.has(id) || all.some((m) => isTube(m) && !same(m) && set.has(m.a.item) !== set.has(m.b.item)) || [...set].some((x) => byId.get(x)!.house || parts[byId.get(x)!.part].rails.length)) continue;
    const dir = grip.axis.clone(), big = [dir.x, dir.y, dir.z].reduce((a, b) => (Math.abs(b) > Math.abs(a) + 1e-3 ? b : a)); if (big < 0) dir.negate();
    const upright = Math.abs(dir.y) > 0.9, zero = (upright ? new Vector3(0, 0, 1) : new Vector3(0, -1, 0)).addScaledVector(dir, upright ? -dir.z : dir.y).normalize(), now = new Vector3(0, -1, 0).applyQuaternion(new Quaternion(...c.rot)); now.addScaledVector(dir, -now.dot(dir));
    if (now.lengthSq() < 0.01) continue;
    return { key: `${c.id}/rohr`, item: c.id, name: "Um das Rohr drehen", kind: "turn", at: grip.at.clone(), dir, zeroDir: zero, value: tidy((Math.atan2(zero.clone().cross(now).dot(dir), zero.dot(now)) * 180) / Math.PI), min: -180, max: 180, zero: 0, endless: true, mate: grip, ring: set };
  }
  return null;
}
/** Eine Seite einer Schraube oder eines Zapfens, die nicht an einem Rohr klemmt, dreht sich. null, wenn beide Seiten noch anders verbunden sind */
function loose(m: Mate, all: Mate[]): { a: Set<string>; b: Set<string>; grip: "a" | "b" | null } | null {
  const a = flood(m.a.item, all, (x) => x === m), b = flood(m.b.item, all, (x) => x === m); if (a.has(m.b.item)) return null;
  const grip = (s: Set<string>) => all.some((x) => isTube(x) && s.has(x.a.item)), ga = grip(a), gb = grip(b); return { a, b, grip: ga === gb ? null : ga ? "a" : "b" };
}
/** Achsen am Teil selbst und dort, wo es sitzt */
function near(id: string, items: Item[], parts: Parts, all = mates(items, parts)): Axis[] {
  const out: Axis[] = [], byId = new Map(items.map((i) => [i.id, i])), me = byId.get(id); if (!me) return out;
  const built = (i: Item, only?: string) => {
    const part = parts[i.part], m = matrix(i);
    for (const c of controls(part)) {
      const last = c.joints.at(-1)!, ids = new Set(c.joints.map((j) => j.id)); if (only !== undefined && !under(part, only, ids)) continue;
      const base = m.clone().multiply(partMatrix(part, i, c.joints[0].parent)), dir = v(c.joints[0].axis).transformDirection(base), at = v(c.joints[0].origin).applyMatrix4(base), value = valueOf(c, i);
      if (c.type === "slide") { const d = worldDocks([i], parts).find((x) => x.dock.part && under(part, x.dock.part, ids)); if (d) at.copy(d.at); else { const { min, max } = extent(part), a = v(last.axis), far = Math.max(...[0, 1].map((k) => v(k ? max : min).dot(a))); at.addScaledVector(dir, far - v(last.origin).dot(a) + value); } }
      if (!out.some((x) => x.key === `${i.id}/${c.id}`)) out.push({ key: `${i.id}/${c.id}`, item: i.id, name: c.name, kind: c.type, at, dir, zeroDir: side(dir), value, min: c.min, max: c.max, step: c.step, zero: c.zero, endless: c.endless, control: c });
    }
  };
  built(me); out.push(...heads(me, parts[me.part])); const tube = ring(id, byId, parts, all); if (tube) out.push(tube);
  for (const m of all) {
    const mine = m.a.item === id ? m.a : m.b.item === id ? m.b : null; if (!mine) continue;
    const other = mine === m.a ? m.b : m.a, there = byId.get(other.item)!;
    if (other.part) built(there, other.part);   // sitzt das Teil auf einem beweglichen, zum Beispiel die Box im Bügel
    const sides = m.round && PLUG.test(m.system) ? loose(m, all) : undefined; if (sides === null) continue;   // an zwei Schrauben gehalten
    if (!m.round || out.some((x) => x.kind !== "slide" && !x.ring && !motor(x, items, parts) && Math.abs(x.dir.dot(m.axis)) > 0.999 && x.at.clone().sub(m.at).cross(m.axis).length() < 2)) continue;
    const up = (e: typeof mine) => worldDocks([byId.get(e.item)!], parts).find((d) => d.dock.id === e.id)!.up, dir = m.system === "hang" ? new Vector3(0, 1, 0) : m.axis.y < -0.5 ? m.axis.clone().negate() : m.axis.clone(), a = up(other), b = up(mine);
    const value = Math.round((Math.atan2(a.clone().cross(b).dot(dir), a.dot(b)) * 180) / Math.PI * 10) / 10 + 0;
    out.push({ key: `${id}/${mine.id}/${other.item}`, item: id, name: sides?.grip ? (m.system.startsWith("thread-") ? "Um die Schraube drehen" : "Um den Zapfen drehen") : `Drehen an ${parts[there.part].name}`, kind: "turn", at: m.at.clone(), dir, zeroDir: side(dir), value, min: -180, max: 180, zero: 0, endless: true, mate: m });
  }
  return out;
}

/** Steht das am Boden ist es gesperrt oder Teil der Venue? Dann bewegt sich lieber die andere Seite */
const anchored = (ids: Iterable<string>, byId: Map<string, Item>, parts: Parts) => { for (const id of ids) { const i = byId.get(id)!; if (i.locked || i.house) return true; const { min, max } = extent(parts[i.part]), m = matrix(i); let low = Infinity; for (let k = 0; k < 8; k++) low = Math.min(low, new Vector3(k & 1 ? max[0] : min[0], k & 2 ? max[1] : min[1], k & 4 ? max[2] : min[2]).applyMatrix4(m).y); if (low < 60) return true; } return false; };
const shifted = (i: Item, d: Matrix4): Pose => { const p = new Vector3(), q = new Quaternion(); d.clone().multiply(matrix(i)).decompose(p, q, new Vector3()); return { pos: p.toArray().map((x) => Math.round(x * 100) / 100 + 0) as Vec3, rot: q.toArray().map((x) => Math.round(x * 1e6) / 1e6 + 0) as Pose["rot"] }; };

/**
 * Stellt eine Achse auf `value`. Ergebnis: neue Lagen und Stellungen aller Teile, die sich dabei ändern.
 * Was an der bewegten Seite sitzt, geht mit. Ist diese Seite fest (am Boden, gesperrt) und die andere frei, bewegt sich die andere.
 */
export function setAxis(axis: Axis, value: number, items: Item[], parts: Parts, all = mates(items, parts)): Map<string, Pose> {
  const byId = new Map(items.map((i) => [i.id, i])), me = byId.get(axis.item)!, out = new Map<string, Pose>(), to = limit(axis, value);
  const next = new Map<string, { self: Mate["a"]; other: Mate["a"] }[]>(), put = (id: string, self: Mate["a"], other: Mate["a"]) => (next.get(id) ?? next.set(id, []).get(id)!).push({ self, other });
  for (const m of all) { put(m.a.item, m.a, m.b); put(m.b.item, m.b, m.a); }
  /** Alles, was ab den Verbindungen `start` erreichbar ist, ohne über `me` zu gehen */
  const reach = (start: { other: Mate["a"] }[], stop?: (e: Mate["a"]) => boolean) => { const seen = new Set<string>(), todo = start.map((s) => s.other); for (let e; (e = todo.pop());) { if (e.item === me.id || seen.has(e.item) || stop?.(e)) continue; seen.add(e.item); for (const n of next.get(e.item) ?? []) todo.push(n.other); } return seen; };
  const mine = next.get(me.id) ?? [];
  if (axis.head) { const part = parts[me.part], now = stance(me, part); out.set(me.id, { pos: me.pos, rot: me.rot, light: { ...me.light, pan: tidy(now.pan), tilt: tidy(now.tilt), [axis.head]: tidy(to) }, aim: undefined }); return out; }
  const turned = (ids: Iterable<string>, by: number) => {
    const d = new Matrix4().makeTranslation(axis.at).multiply(new Matrix4().makeRotationAxis(axis.dir, (by * Math.PI) / 180)).multiply(new Matrix4().makeTranslation(axis.at.clone().negate()));
    // Eine Lampe ohne Motor zeigt danach woanders hin, ein Moving Head bleibt auf seinem Ziel
    for (const id of ids) { const i = byId.get(id)!, p = parts[i.part], pose = shifted(i, d); if (i.aim && p.rig && !powered(p)) { const s = stance(i, p); pose.light = { ...i.light, pan: tidy(s.pan), tilt: tidy(s.tilt) }; pose.aim = undefined; } out.set(id, pose); }
    return out;
  };
  if (axis.ring) return turned(axis.ring, to - axis.value);
  if (axis.kind === "turn") {
    const split = PLUG.test(axis.mate!.system) ? loose(axis.mate!, all) : null;
    if (split?.grip) { const mineIsA = axis.mate!.a.item === me.id, moves = split.grip === "a" ? "b" : "a"; return turned(split[moves], (to - axis.value) * ((moves === "a") === mineIsA ? 1 : -1)); }
    const other = axis.mate!.a.item === me.id ? axis.mate!.b : axis.mate!.a, far = reach([{ other }]), near = reach(mine.filter((n) => n.other.item !== other.item)), loop = [...near].some((x) => far.has(x));
    const here = loop ? new Set([me.id]) : near.add(me.id), flip = !loop && anchored(here, byId, parts) && !anchored(far, byId, parts);
    return turned(flip ? far : here, (to - axis.value) * (flip ? -1 : 1));
  }
  const c = axis.control!, part = parts[me.part], ids = new Set(c.joints.map((j) => j.id)), joints = setValue(c, me, to), last = c.joints.at(-1)!.id, m = matrix(me);
  const delta = m.clone().multiply(partMatrix(part, { joints }, last)).multiply(partMatrix(part, me, last).invert()).multiply(m.clone().invert());
  const moves = mine.filter((n) => under(part, n.self.part, ids)), stays = mine.filter((n) => !under(part, n.self.part, ids));
  // Weitere Motoren oder Lifte an derselben Last fahren gleich weit mit, statt sich vom Fleck zu bewegen
  const way = c.type === "slide" ? axis.dir.clone().multiplyScalar(to - axis.value) : null, partner = new Map<string, Record<string, number>>();
  const along = (e: Mate["a"]) => {
    if (!way) return false; const i = byId.get(e.item)!, p = parts[i.part], dirOf = (x: Control) => v(x.joints[0].axis).transformDirection(matrix(i));
    const k = controls(p).find((x) => x.type === "slide" && under(p, e.part, new Set(x.joints.map((j) => j.id))) && Math.abs(dirOf(x).dot(axis.dir)) > 0.999); if (!k) return false; const by = way.dot(dirOf(k));
    partner.set(i.id, setValue(k, i, limit(k, valueOf(k, i) + by))); return true;
  };
  const child = reach(moves, along), root = reach(stays), flip = anchored(child, byId, parts) && ![...root].some((x) => child.has(x)) && !anchored([...root, me.id], byId, parts);
  if (flip) { const back = delta.clone().invert(); for (const id of root) out.set(id, shifted(byId.get(id)!, back)); out.set(me.id, { ...shifted(me, back), joints }); return out; }
  // Beide Seiten sind fest: Nur das Teil selbst verstellt sich, zum Beispiel ein Half Coupler zwischen zwei Traversen
  if (anchored(child, byId, parts)) { out.set(me.id, { pos: me.pos, rot: me.rot, joints }); return out; }
  for (const id of child) out.set(id, shifted(byId.get(id)!, delta));
  for (const [id, j] of partner) { const i = byId.get(id)!; out.set(id, { pos: i.pos, rot: i.rot, joints: j }); }
  out.set(me.id, { pos: me.pos, rot: me.rot, joints });
  return out;
}

export interface Hung { frame: string; ids: Set<string>; at: Vector3; center: Vector3; kg: number; open: number; tilt: number; dock: string }
/** Gehäuse, die an einem einzigen wählbaren Flugpunkt hängen, samt Schwerpunkt (Mitte jedes Teils angenommen) und Neigung nach vorn in Grad */
export function hungBy(id: string, items: Item[], parts: Parts, all = mates(items, parts)): Hung | null {
  const byId = new Map(items.map((i) => [i.id, i]));
  for (const m of all) if (m.system === "hang") for (const [e, up] of [[m.a, m.b], [m.b, m.a]]) {
    const f = byId.get(e.item)!; if (!slotted(parts[f.part], e.part)) continue;
    if (worldDocks([f], parts).find((d) => d.dock.id === e.id)!.axis.y < 0) continue;
    const ids = new Set([f.id]), todo = [f.id]; let loop = false;
    for (let x; (x = todo.pop());) for (const k of all) { if (k === m || (k.system === "hang" && k.at.distanceToSquared(m.at) < 4)) continue;   // am Rand liegen das wählbare und ein festes Loch übereinander
      const o = k.a.item === x ? k.b.item : k.b.item === x ? k.a.item : null; if (!o || ids.has(o)) continue; if (o === up.item) { loop = true; continue; } ids.add(o); todo.push(o); }
    if (loop || !ids.has(id)) continue;
    let kg = 0, open = 0; const center = new Vector3();
    for (const x of ids) { const i = byId.get(x)!, p = parts[i.part], { min, max } = extent(p); if (!p.weightKg) { open++; continue; } kg += p.weightKg; center.addScaledVector(v(min).add(v(max)).multiplyScalar(0.5).applyMatrix4(matrix(i)), p.weightKg); }
    if (!kg) return null;
    const z = new Vector3(0, 0, 1).applyQuaternion(new Quaternion(...f.rot)); return { frame: f.id, dock: e.id, ids, at: m.at.clone(), center: center.divideScalar(kg), kg, open, tilt: Math.round((Math.asin(-z.y) * 180) / Math.PI * 10) / 10 + 0 };
  }
  return null;
}
/** Sitzt der Punkt auf einem Schieber, auch über den Lastbügel dazwischen, der sich im Loch dreht? */
const slotted = (p: Part, id?: string): boolean => { const j = p.motion?.find((x) => x.id === id); return !!j && (j.type === "slide" || (!!j.parent && p.motion!.some((x) => x.id === j.parent && x.type === "slide"))); };
/** Lässt ein so aufgehängtes Array auspendeln: Der Schwerpunkt kommt senkrecht unter den Flugpunkt */
export function swing(id: string, items: Item[], parts: Parts, all?: Mate[]): Map<string, Pose> {
  const h = hungBy(id, items, parts, all), out = new Map<string, Pose>(); if (!h) return out;
  const byId = new Map(items.map((i) => [i.id, i])), f = byId.get(h.frame)!, part = parts[f.part], x = new Vector3(1, 0, 0).applyQuaternion(new Quaternion(...f.rot));
  const down = new Vector3(0, -1, 0); down.addScaledVector(x, -down.dot(x)).normalize(); const turn = (from: Vector3, to: Vector3) => Math.atan2(from.clone().cross(to).dot(x), from.dot(to)), flat = (a: Vector3) => a.addScaledVector(x, -a.dot(x));
  // Mit drehbarem Lastbügel ist das Loch der Drehpunkt, der Bügel stellt sich senkrecht
  const bow = part.motion!.find((j) => j.type === "hinge" && j.id === part.docks.find((d) => d.id === h.dock)!.part), pin = bow ? v(bow.origin).applyMatrix4(matrix(f).multiply(partMatrix(part, f, bow.parent))) : h.at;
  const w = turn(flat(h.center.clone().sub(pin)), down), move = new Vector3(); let joints: Item["joints"];
  if (bow) {
    const arm = h.at.clone().sub(pin).applyAxisAngle(x, w), way = v(bow.axis).x < 0 ? -1 : 1, old = f.joints?.[bow.id] ?? 0, value = Math.max(bow.min, Math.min(bow.max, old + (way * turn(flat(arm.clone()), down.clone().negate()) * 180) / Math.PI));
    joints = { ...f.joints, [bow.id]: Math.round(value * 1000) / 1000 + 0 }; move.copy(h.at).sub(pin).sub(arm.applyAxisAngle(x, (way * (value - old) * Math.PI) / 180)); if (Math.abs(w) < 1e-5 && Math.abs(value - old) < 1e-3) return out;
  } else if (Math.abs(w) < 1e-5) return out;
  const m = new Matrix4().makeTranslation(pin.clone().add(move)).multiply(new Matrix4().makeRotationAxis(x, w)).multiply(new Matrix4().makeTranslation(pin.clone().negate()));
  for (const i of h.ids) out.set(i, { ...shifted(byId.get(i)!, m), ...(i === f.id && joints ? { joints } : {}) });
  return out;
}
/** Wie `setAxis`, danach pendelt ein aufgehängtes Array aus */
export function adjust(axis: Axis, value: number, items: Item[], parts: Parts): Map<string, Pose> {
  const out = setAxis(axis, value, items, parts); if (axis.kind === "turn" || axis.head) return out;
  // Was in einer Schublade liegt, fährt mit ihr aus
  const box = items.find((i) => i.id === axis.item), to = out.get(axis.item)?.joints; if (box && to && parts[box.part].rack?.role === "schublade") { const id = parts[box.part].motion![0].id, by = axis.dir.clone().normalize().multiplyScalar((to[id] ?? 0) - (box.joints?.[id] ?? 0)); for (const i of items) if (onTray(i, box, parts)) out.set(i.id, { pos: v(i.pos).add(by).toArray().map((x) => Math.round(x * 100) / 100 + 0) as Vec3, rot: i.rot }); }
  const after = items.map((i) => ({ ...i, ...out.get(i.id) })); for (const [id, p] of swing(axis.item, after, parts)) out.set(id, { ...out.get(id), ...p });
  return out;
}

// ---------- Feste Verbindungen ----------
const pairs = (m: Mate): [Mate["a"], Mate["b"]][] => [[m.a, m.b], [m.b, m.a]];
export const linked = (items: Item[], m: Mate) => pairs(m).some(([p, q]) => items.find((i) => i.id === p.item)?.links?.some((l) => l.own === p.id && l.to === q.item && l.at === q.id));
export function link(items: Item[], m: Mate, on: boolean): void {
  for (const [p, q] of pairs(m)) { const i = items.find((x) => x.id === p.item); if (!i?.links) continue; i.links = i.links.filter((l) => !(l.own === p.id && l.to === q.item && l.at === q.id)); if (!i.links.length) delete i.links; }
  if (on) (items.find((i) => i.id === m.a.item)!.links ??= []).push({ own: m.a.id, to: m.b.item, at: m.b.id });
}
/** Erweitert eine Auswahl auf alles, was fest damit verbunden ist */
export function rigid(ids: Iterable<string>, items: Item[]): string[] {
  const on = new Set(ids), all = items.flatMap((i) => (i.links ?? []).map((l) => [i.id, l.to])), have = new Set(items.map((i) => i.id));
  for (let n = -1; n !== on.size;) { n = on.size; for (const [a, b] of all) if (have.has(b) && (on.has(a) || on.has(b))) { on.add(a); on.add(b); } }
  return [...on];
}

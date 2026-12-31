// Einrasten: sucht zu bewegten Teilen den nächsten freien Verbindungspunkt.
import { Matrix4, Quaternion, Vector3 } from "three";
import type { Dock, Item, Part, Vec3 } from "./plan.ts";

export interface Pose { pos: Vec3; rot: [number, number, number, number] }
export interface Snap { poses: Map<string, Pose>; at: Vec3; to: string }
export interface SnapOptions {
  /** Fangweite in mm */
  reach: number;
  /** Blickrichtung einer orthografischen Ansicht: Der Abstand zählt dann nur in der Bildebene, die Tiefe wird übernommen */
  view?: Vec3;
  /** Raster entlang eines Rohrs in mm, ab Rohranfang */
  grid?: number;
}
type Parts = Record<string, Part>;
const v = (a: Vec3) => new Vector3(...a);
const q = (i: Pose) => new Quaternion(...i.rot);
const arr = (a: Vector3): Vec3 => a.toArray().map((x) => Math.round(x * 100) / 100 + 0) as Vec3;

interface World { item: string; dock: Dock; at: Vector3; axis: Vector3; up: Vector3 }
export function worldDocks(items: Item[], parts: Parts): World[] {
  return items.flatMap((i) => {
    const r = q(i), p = v(i.pos);
    return (parts[i.part]?.docks ?? []).map((dock) => ({ item: i.id, dock, at: v(dock.origin).applyQuaternion(r).add(p), axis: v(dock.axis).applyQuaternion(r), up: v(dock.up).applyQuaternion(r) }));
  });
}

/** Gleiches System, aber nicht Stecker auf Stecker */
const fit = (a: Dock, b: Dock) => a.system === b.system && !(a.gender === "m" && b.gender === "m");
const near = (a: World, b: World) => fit(a.dock, b.dock) && a.at.distanceToSquared(b.at) < 4 && a.axis.dot(b.axis) < -0.99;

/** Verbindungspunkte, an denen noch nichts sitzt */
export function freeDocks(items: Item[], parts: Parts): World[] {
  const all = worldDocks(items, parts);
  return all.filter((a) => !all.some((b) => b.item !== a.item && near(a, b)));
}

/** Drehung, die Punkt `m` passend vor Punkt `t` bringt; bei mehreren Drehlagen die mit dem kleinsten Winkel */
function turnTo(m: World, t: World): Quaternion {
  const basis = (x: Vector3, up: Vector3) => new Matrix4().makeBasis(x, up, x.clone().cross(up));
  const from = new Quaternion().setFromRotationMatrix(basis(m.axis, m.up)).invert(), x = t.axis.clone().negate();
  const n = Math.max(1, Math.min(m.dock.turns, t.dock.turns));
  let best = new Quaternion(), w = -1;
  for (let k = 0; k < n; k++) {
    const r = new Quaternion().setFromRotationMatrix(basis(x, t.up.clone().applyAxisAngle(x, (k / n) * 2 * Math.PI))).multiply(from);
    if (Math.abs(r.w) > w + 1e-6) { w = Math.abs(r.w); best = r; }
  }
  return best;
}
const angle = (r: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(r.w)));

/** Dreht `items` mit `r` um `pivot` und schiebt den Punkt nach `to` */
export function moved(items: Item[], r: Quaternion, pivot: Vector3, to: Vector3): Map<string, Pose> {
  return new Map(items.map((i) => [i.id, {
    pos: arr(v(i.pos).sub(pivot).applyQuaternion(r).add(to)),
    rot: r.clone().multiply(q(i)).normalize().toArray().map((x) => Math.round(x * 1e6) / 1e6 + 0) as Pose["rot"],
  }]));
}

/** Podeste dürfen nicht ineinander rasten */
function overlaps(poses: Map<string, Pose>, moving: Item[], fixed: Item[], parts: Parts): boolean {
  const box = (p: Part, o: Pose) => { const s = v(p.size).multiplyScalar(0.5), r = new Quaternion(...o.rot), e = [new Vector3(s.x, 0, 0), new Vector3(0, 0, s.z)].map((x) => x.applyQuaternion(r)); return [o.pos[0], o.pos[2], Math.abs(e[0].x) + Math.abs(e[1].x), Math.abs(e[0].z) + Math.abs(e[1].z), o.pos[1]]; };
  const deck = (i: Item) => parts[i.part]?.origin === "top";
  const f = fixed.filter(deck).map((i) => box(parts[i.part], i));
  return moving.filter(deck).some((i) => { const a = box(parts[i.part], poses.get(i.id)!); return f.some((b) => Math.abs(a[4] - b[4]) < 50 && Math.abs(a[0] - b[0]) < a[2] + b[2] - 5 && Math.abs(a[1] - b[1]) < a[3] + b[3] - 5); });
}

/**
 * `moving` steht schon dort, wohin die Person zieht. Ergebnis: die eingerasteten Lagen, oder null.
 * Ein einzelnes Teil darf sich dabei passend drehen (höchstens gut 90°), eine Gruppe behält ihre Drehung.
 */
export function findSnap(moving: Item[], fixed: Item[], parts: Parts, o: SnapOptions): Snap | null {
  const view = o.view && v(o.view).normalize();
  const gap = (a: Vector3, b: Vector3) => { const d = b.clone().sub(a); if (view) d.addScaledVector(view, -d.dot(view)); return d.length(); };
  /** Liegen in der Ansicht mehrere Punkte hintereinander, gewinnt der mit der kleinsten Änderung in der Tiefe */
  const depth = (a: Vector3, b: Vector3) => (view ? Math.abs(b.clone().sub(a).dot(view)) * 1e-3 : 0);
  const maxTurn = moving.length > 1 ? 0.02 : 1.6;
  const targets = freeDocks(fixed, parts), found: { score: number; snap: Snap }[] = [];

  for (const m of freeDocks(moving, parts)) for (const t of targets) {
    if (!fit(m.dock, t.dock) || (view && Math.abs(t.axis.dot(view)) > 0.9 && !t.dock.system.startsWith("oeffnung-"))) continue;   // Geländer stehen immer auf dem Podest, auch in der Draufsicht
    const d = gap(m.at, t.at);
    if (d > o.reach) continue;
    const r = turnTo(m, t), a = angle(r);
    if (a > maxTurn) continue;
    found.push({ score: d + a * o.reach + depth(m.at, t.at), snap: { poses: moved(moving, r, m.at, t.at), at: arr(t.at), to: t.item } });
  }
  // Klammern sitzen frei auf einem Rohr. Die Lampe behält ihre Drehung und hängt nach unten.
  if (moving.length === 1 && parts[moving[0].part]?.clamp) {
    const at = v(moving[0].pos), sys = parts[moving[0].part].clamp;
    for (const f of fixed) for (const rail of parts[f.part]?.rails ?? []) {
      if (rail.system !== sys) continue;
      const a = v(rail.from).applyQuaternion(q(f)).add(v(f.pos)), ab = v(rail.to).applyQuaternion(q(f)).add(v(f.pos)).sub(a);
      const flat = view ? ab.clone().addScaledVector(view, -ab.dot(view)) : ab, len = flat.lengthSq();
      if (len < 1) continue;   // Rohr zeigt genau auf den Betrachter
      const total = ab.length(), along = (at.clone().sub(a).dot(flat) / len) * total, on = o.grid ? Math.round(along / o.grid) * o.grid : along;
      const p = a.clone().addScaledVector(ab, Math.max(0, Math.min(1, on / total))), d = gap(at, p);
      // Bei gleichem Abstand das untere Rohr
      if (d <= o.reach) found.push({ score: d + p.y * 1e-4 + depth(at, p), snap: { poses: moved(moving, new Quaternion(), at, p), at: arr(p), to: f.id } });
    }
  }
  found.sort((a, b) => a.score - b.score);
  return found.find((f) => !overlaps(f.snap.poses, moving, fixed, parts))?.snap ?? null;
}

/** Setzt ein neues Teil an den ersten passenden freien Punkt von `at` */
export function attach(item: Item, at: Item, all: Item[], parts: Parts): Pose | null {
  const mine = worldDocks([item], parts);
  for (const t of freeDocks(all, parts).filter((d) => d.item === at.id)) {
    const fits = mine.filter((m) => fit(m.dock, t.dock)).map((m) => { const r = turnTo(m, t); return { m, r, a: angle(r) }; }).sort((a, b) => a.a - b.a)[0];
    if (!fits) continue;
    const poses = moved([item], fits.r, fits.m.at, t.at);
    if (!overlaps(poses, [item], all, parts)) return poses.get(item.id)!;
  }
  return null;
}

/** Alles, was mit `start` zusammenhängt: über Verbindungspunkte und Klammern */
export function connected(start: string, items: Item[], parts: Parts): Set<string> {
  const docks = worldDocks(items, parts), seen = new Set([start]), todo = [start];
  const link = new Map<string, Set<string>>();
  const add = (a: string, b: string) => { (link.get(a) ?? link.set(a, new Set()).get(a)!).add(b); (link.get(b) ?? link.set(b, new Set()).get(b)!).add(a); };
  for (const a of docks) for (const b of docks) if (a.item < b.item && near(a, b)) add(a.item, b.item);
  for (const l of items) {
    const sys = parts[l.part]?.clamp;
    if (!sys) continue;
    const p = v(l.pos);
    for (const f of items) for (const rail of parts[f.part]?.rails ?? []) {
      if (rail.system !== sys) continue;
      const a = v(rail.from).applyQuaternion(q(f)).add(v(f.pos)), ab = v(rail.to).applyQuaternion(q(f)).add(v(f.pos)).sub(a);
      const k = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq()));
      if (a.addScaledVector(ab, k).distanceTo(p) < 5) add(l.id, f.id);
    }
  }
  for (let id; (id = todo.pop());) for (const n of link.get(id) ?? []) if (!seen.has(n)) { seen.add(n); todo.push(n); }
  return seen;
}

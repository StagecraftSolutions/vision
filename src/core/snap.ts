// Einrasten: sucht zu bewegten Teilen den nächsten freien Verbindungspunkt.
import { Matrix4, Quaternion, Vector3 } from "three";
import { bracePose, braceOf, clampsOf, docksOf, hitchOf, slides } from "./joints.ts";
import { cases, holder, onTray, places, railOf, reversed, slotIn, slotOf, trayPlace, units } from "./rack.ts";
import type { Light } from "./light.ts";
import type { Dock, Item, Part, Rail, Vec3 } from "./plan.ts";

/** `light`: neue Kopfstellung einer Lampe, `aim: undefined` löst sie von ihrem Zielpunkt */
export interface Pose { pos: Vec3; rot: [number, number, number, number]; joints?: Record<string, number>; light?: Light; aim?: Vec3 }
export interface Snap { poses: Map<string, Pose>; at: Vec3; to: string }
export interface SnapOptions {
  /** Fangweite in mm */
  reach: number;
  /** Blickrichtung einer orthografischen Ansicht: Der Abstand zählt dann nur in der Bildebene, die Tiefe wird übernommen */
  view?: Vec3;
  /** Kamera der räumlichen Ansicht: Der Abstand zählt dann im Bild, also quer zum Sehstrahl. Ziele nahe der gezogenen Lage gehen vor */
  eye?: Vec3;
  /** Bewegung nur entlang dieser Achse oder in der Ebene quer dazu: Es rastet nur, was dort liegt */
  only?: { axis: Vec3; plane?: boolean };
  /** Raster entlang eines Rohrs in mm, ab Rohranfang */
  grid?: number;
  /** Mehrere Teile, die sich beim Einrasten wie ein einzelnes drehen dürfen (Baugruppe) */
  whole?: boolean;
}
type Parts = Record<string, Part>;
const v = (a: Vec3) => new Vector3(...a);
const q = (i: Pose) => new Quaternion(...i.rot);
const arr = (a: Vector3): Vec3 => a.toArray().map((x) => Math.round(x * 100) / 100 + 0) as Vec3;

export interface World { item: string; dock: Dock; at: Vector3; axis: Vector3; up: Vector3; along?: Vector3 }
export function worldDocks(items: Item[], parts: Parts): World[] {
  return items.flatMap((i) => {
    const r = q(i), p = v(i.pos);
    return (parts[i.part] ? docksOf(parts[i.part], i) : []).map((dock) => ({ item: i.id, dock, at: v(dock.origin).applyQuaternion(r).add(p), axis: v(dock.axis).applyQuaternion(r), up: v(dock.up).applyQuaternion(r), ...(dock.along ? { along: v(dock.along).applyQuaternion(r) } : {}) }));
  });
}

/** Gleiches System, aber nicht Stecker auf Stecker */
/** Rohre, Zapfen und Gewinde gehen nur ineinander, ebenso Keilkopf und Rosette am Gerüst, Traversenhülsen auch mit Konusverbinder aneinander */
export const PLUG = /^(stand|tv|thread-)/;
export const fit = (a: Dock, b: Dock) => a.system === b.system && !(a.gender && a.gender === b.gender && (a.gender === "m" || PLUG.test(a.system) || a.system.startsWith("allround-")));
const near = (a: World, b: World) => fit(a.dock, b.dock) && a.at.distanceToSquared(b.at) < 4 && a.axis.dot(b.axis) < (a.dock.system === "hang" ? -0.5 : -0.99);   // ein hängender Flugrahmen neigt sich nach seinem Schwerpunkt

/** Lampen, die an einer eigenen Klemme oder einem Zapfen sitzen. Ihre eingebaute Klemme gibt es dann nicht */
export function seated(items: Item[], parts: Parts, docks = worldDocks(items, parts)): Set<string> {
  const lamps = new Set(items.filter((i) => parts[i.part]?.beam && parts[i.part].docks.length).map((i) => i.id)), mine = docks.filter((d) => lamps.has(d.item)), out = new Set<string>(); if (!mine.length) return out;
  const plugs = docks.filter((d) => PLUG.test(d.dock.system)); for (const a of mine) if (!out.has(a.item) && plugs.some((b) => b.item !== a.item && near(a, b))) out.add(a.item); return out;
}

/** Verbindungspunkte, an denen noch nichts sitzt */
export function freeDocks(items: Item[], parts: Parts): World[] {
  const all = worldDocks(items, parts);
  // Nach Lage vorsortiert: Ein Gerüst hat tausende Anschlüsse
  const cells = new Map<string, World[]>(), c = (n: number) => Math.floor(n / 50), around = (w: World): World[] => { const out: World[] = []; for (let x = c(w.at.x - 2); x <= c(w.at.x + 2); x++) for (let y = c(w.at.y - 2); y <= c(w.at.y + 2); y++) for (let z = c(w.at.z - 2); z <= c(w.at.z + 2); z++) out.push(...(cells.get(`${x},${y},${z}`) ?? [])); return out; };
  for (const d of all) { const k = `${c(d.at.x)},${c(d.at.y)},${c(d.at.z)}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(d); }
  const taken = new Set(all.filter((a) => around(a).some((b) => b.item !== a.item && near(a, b))));
  // Zwei Aufnahmen an derselben Stelle, etwa Hülse 28 mm und Zapfen 16 mm: belegt ist dann beides
  return all.filter((a) => !taken.has(a) && !around(a).some((b) => taken.has(b) && b.item === a.item && b.at.distanceToSquared(a.at) < 4 && b.axis.dot(a.axis) > 0.99));
}

/** Liegen Bügel und Bolzen gleich, greifen zwei starre Kettenglieder nicht ineinander */
export const clash = (a: World, b: World) => !!a.along && !!b.along && Math.abs(a.along.dot(b.along)) > 0.7;
/** Drehung, die Punkt `m` passend vor Punkt `t` bringt; bei mehreren Drehlagen die mit dem kleinsten Winkel. Kettenglieder kommen quer zueinander */
export function turnTo(m: World, t: World): Quaternion {
  const basis = (x: Vector3, up: Vector3) => new Matrix4().makeBasis(x, up, x.clone().cross(up));
  const from = new Quaternion().setFromRotationMatrix(basis(m.axis, m.up)).invert(), x = t.axis.clone().negate();
  const n = Math.max(1, Math.min(m.dock.turns, t.dock.turns));
  let best = new Quaternion(), w = -1;
  for (let k = 0; k < n; k++) {
    const r = new Quaternion().setFromRotationMatrix(basis(x, t.up.clone().applyAxisAngle(x, (k / n) * 2 * Math.PI))).multiply(from);
    if (m.along && t.along && n > 1 && Math.abs(m.along.clone().applyQuaternion(r).dot(t.along)) > 0.1) continue;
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

/** Dreht sich eine Lampe samt Klemme um ihre Hochachse, dreht sie um die Schraube zurück und leuchtet weiter in dieselbe Richtung */
export function steady(items: Item[], poses: Map<string, Pose>, parts: Parts): Map<string, Pose> {
  for (const i of items) {
    const p = poses.get(i.id)!, part = parts[i.part]; if (!part.beam || i.aim) continue; const r = q(i).invert().multiply(new Quaternion(...p.rot)); if (Math.hypot(r.x, r.z) > 0.01 || Math.abs(r.y) < 1e-4) continue;
    const pan = (((i.light?.pan ?? 0) - (2 * Math.atan2(r.y, r.w) * 180) / Math.PI + 540) % 360 + 360) % 360 - 180; p.light = { ...i.light, pan: Math.round(pan * 10) / 10 + 0 };
  }
  return poses;
}

interface Line { item: string; rail: Rail; a: Vector3; b: Vector3; dir: Vector3; length: number }
/** Alle Rohre im Raum */
function lines(items: Item[], parts: Parts): Line[] {
  return items.flatMap((i) => (parts[i.part]?.rails ?? []).map((rail) => { const r = q(i), p = v(i.pos), a = v(rail.from).applyQuaternion(r).add(p), b = v(rail.to).applyQuaternion(r).add(p), d = b.clone().sub(a), length = d.length(); return { item: i.id, rail, a, b, dir: d.divideScalar(length), length }; }));
}
const onLine = (l: Line, p: Vector3) => { const t = p.clone().sub(l.a).dot(l.dir); return t > -1 && t < l.length + 1 && l.a.clone().addScaledVector(l.dir, t).distanceTo(p) < 5; };
/** Blickrichtung an einem Punkt, null ohne Tiefe */
type Look = (p: Vector3) => Vector3 | null;
/** Stelle auf einer Geraden, die `p` am nächsten liegt, mit Blickrichtung die im Bild nächste. null, wenn sie auf den Betrachter zeigt */
function nearest(a: Vector3, dir: Vector3, p: Vector3, look: Look): number | null {
  const w = look(p), flat = w ? dir.clone().addScaledVector(w, -dir.dot(w)) : dir, len = flat.lengthSq();
  return len < 1e-3 ? null : p.clone().sub(a).dot(flat) / len;
}
interface Found { score: number; snap: Snap }
type Gap = (a: Vector3, b: Vector3) => number;

/** Teil mit mehreren festen Klammern oder eine Schlinge: dreht sich zum Rohr, jede Klammer soll auf einem Rohr sitzen */
function snapFixed(m: Item, part: Part, all: Line[], o: SnapOptions, gap: Gap, look: Look): Found[] {
  const cl = clampsOf(part, m), r0 = q(m), at = cl.map((c) => v(c.origin).applyQuaternion(r0).add(v(m.pos))), mid = at.reduce((s, x) => s.add(x), new Vector3()).divideScalar(at.length), along = v(cl[0].along).applyQuaternion(r0), out: Found[] = [];
  const up = new Vector3(0, 1, 0).applyQuaternion(r0), size = Math.max(...at.map((x) => x.distanceTo(mid)));
  for (const l of all) {
    if (l.rail.system !== cl[0].system) continue;
    for (const s of [1, -1]) {
      const r = new Quaternion().setFromUnitVectors(along, l.dir.clone().multiplyScalar(s)), w = angle(r);
      if (w > 1.6 || (part.hitches && up.clone().applyQuaternion(r).dot(up) < 0.99)) continue;   // Schlingen hängen immer senkrecht
      const off = mid.clone().sub(at[0]).applyQuaternion(r), t0 = nearest(l.a, l.dir, mid.clone().sub(off), look) ?? 0, t = Math.max(0, Math.min(l.length, o.grid ? Math.round(t0 / o.grid) * o.grid : t0));
      const p = l.a.clone().addScaledVector(l.dir, t), to = p.clone().add(off), d = gap(mid, to);
      if (d > o.reach + (part.hitches ? size : 0)) continue;
      const rest = cl.slice(1).map((_, k) => at[k + 1].clone().sub(at[0]).applyQuaternion(r).add(p)), hit = rest.every((x) => all.some((k) => k.rail.system === cl[0].system && onLine(k, x)));
      if (!hit && part.hitches) continue;   // die zweite Klammer einer Doppelschelle darf noch frei sein
      out.push({ score: d + w * 40 + (hit && rest.length ? 0 : rest.length * 60) + p.y * 1e-4 + mid.distanceTo(to) * (o.eye ? 0.05 : 1e-3), snap: { poses: moved([m], r, at[0], p), at: arr(to), to: l.item } });
    }
  }
  return out;
}

/** Aussteifung mit einem Half Coupler je Ende: spannt sich zwischen zwei Rohre einer Ebene, sonst greift ein Ende allein */
function snapBrace(m: Item, part: Part, all: Line[], o: SnapOptions, gap: Gap, look: Look): Found[] {
  const b = braceOf(part, m)!, r0 = q(m), out: Found[] = [], world = b.ends.map((e) => e.pivot.clone().applyQuaternion(r0).add(v(m.pos))), mid = world[0].clone().add(world[1]).multiplyScalar(0.5), dir0 = world[1].clone().sub(world[0]).normalize(), sys = part.clamps![0].system;
  const near2 = all.filter((l) => l.rail.system === sys && gap(mid, l.a.clone().addScaledVector(l.dir, Math.max(0, Math.min(l.length, nearest(l.a, l.dir, mid, look) ?? 0)))) < b.length / 2 + b.reach + o.reach);
  const add = (pose: Pose, at: Vector3, to: string, extra: number, reach = o.reach) => { const r = new Quaternion(...pose.rot), c = b.ends[0].pivot.clone().add(b.ends[1].pivot).multiplyScalar(0.5).applyQuaternion(r).add(v(pose.pos)), d = gap(mid, c), w = Math.acos(Math.min(1, Math.abs(new Vector3(1, 0, 0).applyQuaternion(r).dot(dir0)))); if (d <= reach) out.push({ score: d + w * 60 + extra + mid.distanceTo(c) * (o.eye ? 0.05 : 1e-3), snap: { poses: new Map([[m.id, pose]]), at: arr(at), to } }); };
  const step = Math.max(50, o.grid || 0);
  for (const A of near2) for (const B of near2) {
    if (A === B) continue;
    const cross = A.dir.clone().cross(B.dir), skew = cross.length() > 0.02, link = B.a.clone().sub(A.a);
    const n = skew ? cross.normalize() : link.addScaledVector(A.dir, -link.dot(A.dir)).cross(A.dir);
    if (n.lengthSq() < 1e-6 || (skew && Math.abs(B.a.clone().sub(A.a).dot(n)) > 3)) continue;
    n.normalize();
    // Punkt auf Rohr A, der zur gezogenen Lage passt; dazu bei zwei schrägen Rohren die Lage mit gleichen Schenkeln
    const base = nearest(A.a, A.dir, mid, look) ?? 0, half = b.length / 2 + b.reach;
    for (const sa of [1, -1]) for (const sb of [1, -1]) {
      const na = n.clone().cross(A.dir).multiplyScalar(sa * b.reach), nb = n.clone().cross(B.dir).multiplyScalar(sb * b.reach), at: [number, number][] = [];
      const second = (t: number): number[] => { const e = A.a.clone().addScaledVector(A.dir, t).add(na).sub(B.a).sub(nb), h = e.dot(B.dir), k = h * h - e.lengthSq() + b.length * b.length; return k < 0 ? [] : [h - Math.sqrt(k), h + Math.sqrt(k)]; };
      for (let t = Math.ceil(Math.max(0, base - half) / step) * step; t <= Math.min(A.length, base + half); t += step) for (const u of second(t)) at.push([t, u]);
      const grid = at.length;
      if (skew) {
        const c = A.dir.dot(B.dir), e = B.a.clone().add(nb).sub(A.a).sub(na), x = e.dot(A.dir), y = e.dot(B.dir), ta = (x - c * y) / (1 - c * c), tb = (c * x - y) / (1 - c * c);   // Schnittpunkt der Gelenklinien
        for (const f of [1, -1]) for (const g of [1, -1]) { const s = b.length / Math.sqrt(2 - 2 * c * f * g); at.push([ta + f * s, tb + g * s]); }
      }
      at.forEach(([t, u], i) => {
        if (t < 0 || t > A.length || u < 0 || u > B.length) return;
        const pa = A.a.clone().addScaledVector(A.dir, t), pb = B.a.clone().addScaledVector(B.dir, u);
        for (const s of [1, -1]) { const pose = bracePose(part, m, [{ at: pa, dir: A.dir }, { at: pb, dir: B.dir }], n.clone().multiplyScalar(s), [pa.clone().add(na), pb.clone().add(nb)]); if (pose) add(pose, pa, A.item, i < grid ? 25 : 0, o.reach * 2); }   // zwei Enden dürfen weiter ziehen als eins
      });
    }
  }
  if (out.length) return out;
  for (const l of near2) for (const k of [0, 1] as const) {   // nur ein Ende: Richtung bleibt, die Schelle dreht sich zum Rohr
    const n = l.dir.clone().cross(dir0); if (n.lengthSq() < 0.03) continue; n.normalize();
    const t0 = nearest(l.a, l.dir, world[k], look) ?? 0, t = Math.max(0, Math.min(l.length, o.grid ? Math.round(t0 / o.grid) * o.grid : t0)), p = l.a.clone().addScaledVector(l.dir, t);
    for (const s of [1, -1]) for (const f of [1, -1]) {
      const own = p.clone().add(n.clone().cross(l.dir).multiplyScalar(f * b.reach)), other = own.clone().addScaledVector(dir0, k ? -b.length : b.length), nn = n.clone().multiplyScalar(s), y = nn.clone().cross(dir0);
      const free = b.ends[1 - k].arm, ends = [0, 1].map((i) => i === k ? { at: p, dir: l.dir } : { at: other.clone().addScaledVector(dir0, free.x).addScaledVector(y, free.y), dir: l.dir }) as [{ at: Vector3; dir: Vector3 }, { at: Vector3; dir: Vector3 }];
      const pose = bracePose(part, m, ends, nn, k ? [other, own] : [own, other]);
      if (pose) add(pose, p, l.item, 80);
    }
  }
  return out;
}

/** Podeste dürfen nicht ineinander rasten */
function overlaps(poses: Map<string, Pose>, moving: Item[], fixed: Item[], parts: Parts): boolean {
  const box = (p: Part, o: Pose) => { const s = v(p.size).multiplyScalar(0.5), r = new Quaternion(...o.rot), e = [new Vector3(s.x, 0, 0), new Vector3(0, 0, s.z)].map((x) => x.applyQuaternion(r)); return [o.pos[0], o.pos[2], Math.abs(e[0].x) + Math.abs(e[1].x), Math.abs(e[0].z) + Math.abs(e[1].z), o.pos[1]]; };
  const deck = (i: Item) => parts[i.part]?.origin === "top";
  const f = fixed.filter(deck).map((i) => box(parts[i.part], i));
  return moving.filter(deck).some((i) => { const a = box(parts[i.part], poses.get(i.id)!); return f.some((b) => Math.abs(a[4] - b[4]) < 50 && Math.abs(a[0] - b[0]) < a[2] + b[2] - 5 && Math.abs(a[1] - b[1]) < a[3] + b[3] - 5); });
}

/** 19-Zoll-Teile rasten auf halbe Höheneinheiten in ein Gehäuse, Geräte mit eigener Breite auf eine Rackwanne */
function snapRack(moving: Item[], fixed: Item[], parts: Parts, o: SnapOptions, gap: Gap, look: Look): Found[] {
  const m = moving[0], part = parts[m.part], out: Found[] = []; if (!part || part.bay) return out;
  const put = (p: Pose, to: string, extra = 0) => {
    const r = new Quaternion(...p.rot).multiply(q(m).invert()), d = gap(v(m.pos), v(p.pos)); if (d > o.reach) return;
    out.push({ score: d + extra + v(m.pos).distanceTo(v(p.pos)) * (o.eye ? 0.05 : 1e-3), snap: { poses: moved(moving, r, v(m.pos), v(p.pos)), at: p.pos, to } });
  };
  if (units(part)) for (const c of cases(fixed, parts)) {
    // Wer von hinten auf das Rack schaut, baut hinten ein, sonst entscheidet die Lage des Teils
    const w = look(v(c.pos)), front = new Vector3(0, 0, 1).applyQuaternion(q(c)), k = w ? w.dot(front) : 0;
    const back = railOf(c, parts[c.part].bay!) !== null && (Math.abs(k) > 0.25 ? k > 0 : reversed(m, c));
    for (const { pose } of places(m, c, fixed, parts, back ? "hinten" : "vorn")) put(pose, c.id);
  } else for (const t of fixed) { const p = trayPlace(m, t, fixed, parts); if (p) put(p, t.id, 20); }
  // Weitere 19-Zoll-Teile der Auswahl müssen auf freien Plätzen landen
  const rest = moving.slice(1).filter((i) => units(parts[i.part]));
  return rest.length ? out.filter((f) => rest.every((i) => { const at = { ...i, ...f.snap.poses.get(i.id)! }, s = slotOf(at, fixed, parts); return s && places(at, s.case, fixed, parts, s.side).some((x) => Math.abs(x.u - s.u) < 0.02); })) : out;
}

/**
 * `moving` steht schon dort, wohin die Person zieht. Ergebnis: die eingerasteten Lagen, oder null.
 * Ein einzelnes Teil oder eine Baugruppe (`whole`) darf sich dabei passend drehen (höchstens gut 90°), eine Gruppe behält ihre Drehung.
 */
export function findSnap(moving: Item[], fixed: Item[], parts: Parts, o: SnapOptions): Snap | null {
  const view = o.view && v(o.view).normalize(), eye = o.eye && v(o.eye), look: Look = (p) => view ?? (eye ? p.clone().sub(eye).normalize() : null);
  const gap = (a: Vector3, b: Vector3) => { const d = b.clone().sub(a), w = look(a); if (w) d.addScaledVector(w, -d.dot(w)); return d.length(); };
  /** Liegen in der Ansicht mehrere Punkte hintereinander, gewinnt der mit der kleinsten Änderung in der Tiefe */
  const depth = (a: Vector3, b: Vector3) => { const w = look(a); return w ? Math.abs(b.clone().sub(a).dot(w)) * (eye ? 0.05 : 1e-3) : 0; };
  const maxTurn = (moving.length > 1 && !o.whole) || o.only ? 0.02 : 1.6;
  const targets = freeDocks(fixed, parts), found: Found[] = [], held = seated(moving, parts);

  for (const m of freeDocks(moving, parts)) for (const t of targets) {
    if (!fit(m.dock, t.dock) || (view && Math.abs(t.axis.dot(view)) > 0.9 && !t.dock.system.startsWith("oeffnung-"))) continue;   // Geländer stehen immer auf dem Podest, auch in der Draufsicht
    const d = gap(m.at, t.at);
    if (d > o.reach) continue;
    const r = turnTo(m, t), a = angle(r);
    if (a > maxTurn) continue;
    found.push({ score: d + a * o.reach + depth(m.at, t.at), snap: { poses: moved(moving, r, m.at, t.at), at: arr(t.at), to: t.item } });
  }
  // Eine Klemme dreht sich zum Rohr. Was daran hängt, geht mit, eine Lampe zeigt danach weiter in dieselbe Richtung
  const one = moving.length === 1 ? parts[moving[0].part] : undefined;
  const carries = one && one.clamps?.every((c) => slides(one, c.part));   // Gabellift: steht am Boden, die Traverse kommt zu ihm
  if (carries) { /* keine eigene Klammer */ }
  else if (one?.clamps || (one && hitchOf(one, moving[0])?.clamps.length)) found.push(...(braceOf(one, moving[0]) ? snapBrace : snapFixed)(moving[0], one, lines(fixed, parts), o, gap, look));
  // Einzelne Klammer, auch an einer Baugruppe oder an fest Verbundenem (Box im Bügel)
  else for (const m of one || o.whole ? moving : []) {
    const part = parts[m.part], c = clampsOf(part, m)[0]; if (held.has(m.id) || !part.clamp || part.hitches || !c || (!one && (part.clamps?.length ?? 1) > 1)) continue;
    const at = v(c.origin).applyQuaternion(q(m)).add(v(m.pos)), sys = part.clamp, along = v(c.along).applyQuaternion(q(m)), down = new Vector3(0, -1, 0).applyQuaternion(q(m));
    for (const f of fixed) for (const rail of parts[f.part]?.rails ?? []) {
      if (rail.system !== sys) continue;
      const a = v(rail.from).applyQuaternion(q(f)).add(v(f.pos)), ab = v(rail.to).applyQuaternion(q(f)).add(v(f.pos)).sub(a);
      const total = ab.length(), t = nearest(a, ab.clone().divideScalar(total), at, look);
      if (t === null) continue;   // Rohr zeigt genau auf den Betrachter
      const on = o.grid ? Math.round(t / o.grid) * o.grid : t;
      const p = a.clone().addScaledVector(ab, Math.max(0, Math.min(1, on / total))), d = gap(at, p);
      // Bei gleichem Abstand das untere Rohr
      if (d > o.reach) continue;
      const out = p.clone().sub(v(f.pos)), l = ab.clone().divideScalar(total), score = d + p.y * 1e-4 + depth(at, p); if (maxTurn < 1) { found.push({ score, snap: { poses: moved(moving, new Quaternion(), at, p), at: arr(p), to: f.id } }); continue; }
      // Die Klemme liegt längs am Rohr. Bei gleichem Drehwinkel zeigt die Last vom Teil weg, zum Beispiel außen an einem Steher
      const turns = [1, -1].map((s) => new Quaternion().setFromUnitVectors(along, l.clone().multiplyScalar(s))).map((r) => ({ r, w: angle(r) * 100 - Math.sign(Math.round(down.clone().applyQuaternion(r).dot(out))) })).sort((x, y) => x.w - y.w), r = angle(turns[0].r) < 0.002 ? new Quaternion() : turns[0].r;
      found.push({ score, snap: { poses: steady(moving, moved(moving, r, at, p), parts), at: arr(p), to: f.id } });
    }
  }
  found.push(...snapRack(moving, fixed, parts, o, gap, look));
  // Gabeln eines Lifts greifen ein Rohr der bewegten Traverse
  for (const f of fixed) { const p = parts[f.part]; if (!p?.clamps?.some((c) => slides(p, c.part))) continue;
    for (const c of clampsOf(p, f)) { const at = v(c.origin).applyQuaternion(q(f)).add(v(f.pos)), dir = v(c.along).applyQuaternion(q(f));
      for (const l of lines(moving, parts)) { if (l.rail.system !== c.system || Math.abs(l.dir.dot(dir)) < 0.99) continue;
        const t0 = nearest(l.a, l.dir, at, look) ?? 0, t = Math.max(0, Math.min(l.length, o.grid ? Math.round(t0 / o.grid) * o.grid : t0)), from = l.a.clone().addScaledVector(l.dir, t), d = gap(from, at);
        if (d <= o.reach) found.push({ score: d + depth(from, at) - l.a.y * 1e-3 + 1, snap: { poses: moved(moving, new Quaternion(), from, at), at: arr(at), to: f.id } }); } } }
  const only = o.only && v(o.only.axis).normalize(), first = moving[0];
  const allowed = (s: Snap) => { if (!only) return true; const p = s.poses.get(first.id)!, d = v(p.pos).sub(v(first.pos)), k = d.dot(only); return (o.only!.plane ? Math.abs(k) : d.addScaledVector(only, -k).length()) < 1.5 && angle(new Quaternion(...p.rot).multiply(q(first).invert())) < 0.02; };
  found.sort((a, b) => a.score - b.score);
  return found.find((f) => allowed(f.snap) && !overlaps(f.snap.poses, moving, fixed, parts))?.snap ?? null;
}

/** Setzt ein neues Teil an den ersten passenden freien Punkt von `at` */
export function attach(item: Item, at: Item, all: Item[], parts: Parts): Pose | null {
  const mine = worldDocks([item], parts), forks = clampsOf(parts[at.part], at);
  if (forks.length && forks.every((c) => slides(parts[at.part], c.part)) && parts[item.part].rails.length) {   // Traverse mittig auf die Gabeln
    const c = new Vector3(); for (const f of forks) c.add(new Vector3(...f.origin)); c.divideScalar(forks.length).applyQuaternion(new Quaternion(...at.rot)).add(new Vector3(...at.pos));
    const start: Item = { ...item, pos: [c.x, c.y + parts[item.part].size[1] / 2, c.z], rot: at.rot };
    const pose = findSnap([start], [at], parts, { reach: 300 })?.poses.get(item.id); if (pose) return pose;
  }
  for (const t of freeDocks(all, parts).filter((d) => d.item === at.id)) {
    const fits = mine.filter((m) => fit(m.dock, t.dock)).map((m) => { const r = turnTo(m, t); return { m, r, a: angle(r) }; }).sort((a, b) => a.a - b.a)[0];
    if (!fits) continue;
    const poses = moved([item], fits.r, fits.m.at, t.at);
    if (!overlaps(poses, [item], all, parts)) return poses.get(item.id)!;
  }
  return null;
}

/** Eine Seite einer Verbindung. `part`: das bewegliche Teil, auf dem der Punkt sitzt */
export interface End { item: string; id: string; part?: string }
export interface Mate { a: End; b: End; at: Vector3; axis: Vector3; system: string; /** rund: um `axis` drehbar */ round: boolean }
/** Alle Stellen, an denen zwei Teile aneinandersitzen */
export function mates(items: Item[], parts: Parts): Mate[] {
  const docks = worldDocks(items, parts), out: Mate[] = [], cell = new Map<string, World[]>(), key = (x: number, y: number, z: number) => `${x},${y},${z}`, c = (n: number) => Math.floor(n / 50);
  for (const d of docks) { const k = key(c(d.at.x), c(d.at.y), c(d.at.z)); (cell.get(k) ?? cell.set(k, []).get(k)!).push(d); }
  for (const a of docks) for (let x = c(a.at.x - 2); x <= c(a.at.x + 2); x++) for (let y = c(a.at.y - 2); y <= c(a.at.y + 2); y++) for (let z = c(a.at.z - 2); z <= c(a.at.z + 2); z++)
    for (const b of cell.get(key(x, y, z)) ?? []) if (a.item < b.item && near(a, b)) out.push({ a: { item: a.item, id: a.dock.id, part: a.dock.part }, b: { item: b.item, id: b.dock.id, part: b.dock.part }, at: a.at, axis: a.axis, system: a.dock.system, round: Math.min(a.dock.turns, b.dock.turns) >= 24 });
  const all = lines(items, parts), lamps = new Set(items.filter((i) => parts[i.part]?.beam).map((i) => i.id)), held = new Set(out.filter((m) => PLUG.test(m.system)).flatMap((m) => [m.a.item, m.b.item]).filter((id) => lamps.has(id)));   // Lampe an eigener Klemme: nur diese greift das Rohr
  for (const l of items) for (const k of parts[l.part] && !held.has(l.id) ? clampsOf(parts[l.part], l) : []) {
    const p = v(k.origin).applyQuaternion(q(l)).add(v(l.pos));
    for (const f of all) if (f.item !== l.id && f.rail.system === k.system && onLine(f, p)) out.push({ a: { item: l.id, id: k.id, part: k.part }, b: { item: f.item, id: f.rail.id }, at: p, axis: f.dir, system: k.system, round: false });
  }
  return out;
}

/** Anschlagpunkte, an denen zwei starre Glieder gleich liegen und deshalb nicht ineinandergreifen */
export function clashes(items: Item[], parts: Parts, all = mates(items, parts)): Mate[] {
  const hangs = all.filter((m) => m.system === "hang"), on = new Set(hangs.flatMap((m) => [m.a.item, m.b.item])), d = new Map(worldDocks(items.filter((i) => on.has(i.id)), parts).map((w) => [`${w.item}/${w.dock.id}`, w]));
  return hangs.filter((m) => clash(d.get(`${m.a.item}/${m.a.id}`)!, d.get(`${m.b.item}/${m.b.id}`)!));
}

/** Alles, was mit `start` zusammenhängt: über Verbindungspunkte und Klammern */
export function connected(start: string, items: Item[], parts: Parts): Set<string> {
  const seen = new Set([start]), todo = [start];
  const link = new Map<string, Set<string>>();
  const add = (a: string, b: string) => { (link.get(a) ?? link.set(a, new Set()).get(a)!).add(b); (link.get(b) ?? link.set(b, new Set()).get(b)!).add(a); };
  for (const m of mates(items, parts)) add(m.a.item, m.b.item);
  for (const c of cases(items, parts)) for (const i of items) if (slotIn(i, c, parts)) add(i.id, c.id);
  for (const t of items) if (holder(parts[t.part])) for (const i of items) if (onTray(i, t, parts)) add(i.id, t.id);
  for (let id; (id = todo.pop());) for (const n of link.get(id) ?? []) if (!seen.has(n)) { seen.add(n); todo.push(n); }
  return seen;
}

/**
 * Bewegt sich an einem Teil ein Verbindungspunkt (Anschlagart gewechselt, Bügel geneigt), geht mit, was daran hängt.
 * Ergebnis: neue Lagen der angehängten Teile.
 */
export function follow(before: Item, after: Item, items: Item[], parts: Parts): Map<string, Pose> {
  const out = new Map<string, Pose>(), others = items.filter((i) => i.id !== before.id), old = worldDocks([before], parts), now = worldDocks([after], parts), docks = worldDocks(others, parts);
  const basis = (w: World) => new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(w.axis, w.up, w.axis.clone().cross(w.up)));
  for (const a of old) {
    const b = now.find((x) => x.dock.id === a.dock.id);
    if (!b || (a.at.distanceTo(b.at) < 0.01 && a.axis.dot(b.axis) > 0.999999)) continue;
    const r = basis(b).multiply(basis(a).invert()), start = docks.find((d) => near(a, d)); if (!start) continue;
    const group = connected(start.item, others, parts);
    for (const [id, p] of moved(others.filter((i) => group.has(i.id) && !out.has(i.id)), r, a.at, b.at)) out.set(id, p);
  }
  return out;
}

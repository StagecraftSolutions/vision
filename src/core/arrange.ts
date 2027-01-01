// Anordnen: Exemplare in einer Reihe, entlang einer Linie (Gurt, Rohr, gezeichneter Pfad) oder auf einem Kreis. Gemeinsames Bearbeiten: src/core/twin.ts
import { CatmullRomCurve3, Matrix4, Quaternion, Vector3 } from "three";
import { clampsOf } from "./joints.ts";
import { extent, type Item, type Oval, type Part, type Quat, type Track, type Twin, type Vec3 } from "./plan.ts";

const v = (a: Vec3) => new Vector3(...a), round = (a: Vector3) => a.toArray().map((x) => Math.round(x * 100) / 100 + 0) as Vec3, UP = new Vector3(0, 1, 0);
export const most = 200;
export type Shape = "spiegel" | "reihe" | "linie" | "kreis" | "oval";
export const shapeOf = (t: Twin): Shape => (t.mirror ? "spiegel" : t.track ? (t.track.oval ? "oval" : "linie") : t.arc ? "kreis" : "reihe");
const num = (x: unknown, lo: number, hi: number) => Number.isFinite(x) && (x as number) >= lo && (x as number) <= hi, vec = (x: unknown) => Array.isArray(x) && x.length === 3 && x.every((k) => Number.isFinite(k));
const validOval = (o: Oval) => !!o && vec(o.at) && vec(o.along) && o.along.some((x) => x) && num(o.wide, 1, 1e6) && num(o.deep, 1, 1e6) && num(o.start, -720, 720) && num(o.arc, -360, 360) && o.arc !== 0;
export const validShape = (t: Twin) => (t.arc === undefined || num(t.arc, -360, 360)) && (t.count === undefined || (Number.isInteger(t.count) && num(t.count, 2, most))) && (t.track === undefined || (!!t.track && Array.isArray(t.track.pts) && t.track.pts.length > 1 && t.track.pts.length <= 500 && t.track.pts.every(vec) && t.track.pts.some((p) => p.some((x, k) => x !== t.track!.pts[0][k])) && [t.track.from, t.track.to].every((x) => x === undefined || num(x, 0, 1e6)) && (t.track.gap === undefined || num(t.track.gap, 1, 1e6)) && (t.track.oval === undefined || validOval(t.track.oval)) && (t.track.rail === undefined || typeof t.track.rail === "string")));

// ---------- Linie ----------
/** Die gezeichnete Linie als Folge gerader Stücke, runde Pfade fein unterteilt */
export function outline(t: Track): Vector3[] {
  const p = t.pts.map(v).filter((x, k, l) => !k || x.distanceTo(l[k - 1]) > 0.01), shut = !!t.closed && p.length > 2; if (shut && p[0].distanceTo(p.at(-1)!) < 0.01) p.pop();
  if (!t.smooth || p.length < 3) return shut ? [...p, p[0].clone()] : p;
  return new CatmullRomCurve3(p, shut, "centripetal").getPoints((shut ? p.length : p.length - 1) * 32);
}
export const lengthOf = (t: Track) => outline(t).reduce((s, p, k, l) => (k ? s + p.distanceTo(l[k - 1]) : 0), 0);
/** Stelle nach `s` mm und die Richtung dort, an Ecken die Mitte beider Richtungen. Vor dem Anfang und nach dem Ende geht es gerade weiter */
export function along(t: Track, s: number): { at: Vector3; dir: Vector3 } {
  const p = outline(t), n = p.length - 1, dir = (k: number) => p[k + 1].clone().sub(p[k]).normalize(), shut = !!t.closed && t.pts.length > 2; let k = 0, from = 0, l = p[1].distanceTo(p[0]);
  if (shut) { const all = lengthOf(t); s = ((s % all) + all) % all; }
  while (k < n - 1 && s > from + l + 0.005) { from += l; k++; l = p[k + 1].distanceTo(p[k]); }
  const d = dir(k), at = p[k].clone().addScaledVector(d, s - from), next = k < n - 1 ? k + 1 : shut ? 0 : -1, last = k ? k - 1 : shut ? n - 1 : -1;
  if (Math.abs(s - from - l) < 0.01 && next >= 0) d.add(dir(next)); else if (s - from < 0.01 && last >= 0) d.add(dir(last)); return { at, dir: d.lengthSq() < 1e-6 ? dir(k) : d.normalize() };
}
/** Die Stelle auf der Linie, die `to` am nächsten liegt */
export function nearest(t: Track, to: Vector3): { s: number; at: Vector3 } {
  const p = outline(t); let best = { s: 0, at: p[0].clone() }, d = Infinity, from = 0;
  for (let k = 1; k < p.length; k++) { const ab = p[k].clone().sub(p[k - 1]), l = ab.length(), u = Math.max(0, Math.min(l, to.clone().sub(p[k - 1]).dot(ab) / (l || 1))), at = p[k - 1].clone().addScaledVector(ab, u / (l || 1)), e = at.distanceTo(to); if (e < d - 1e-6) { d = e; best = { s: from + u, at }; } from += l; }
  return best;
}
/** Abstand von einem Exemplar zum nächsten */
export function stepOf(t: Twin): number {
  const n = Math.max(2, t.count ?? 2); if (t.arc) return Math.abs(t.arc) >= 360 ? t.arc / n : t.arc / (n - 1); if (!t.track) return Math.hypot(...t.by);
  const l = lengthOf(t.track); return t.track.gap ?? (t.track.closed && t.track.pts.length > 2 ? l / n : Math.max(0, l - (t.track.from ?? 0) - (t.track.to ?? 0)) / (n - 1));
}
/** Richtung als Drehung: X läuft mit der Linie, die Höhe bleibt möglichst oben */
function facing(dir: Vector3, n?: Vector3): Matrix4 { if (n) { const x = dir.clone().normalize(); return new Matrix4().makeBasis(x, n, x.clone().cross(n)); } const x = dir.clone().normalize(), z = x.clone().cross(Math.abs(x.y) > 0.999 ? new Vector3(0, 0, -1) : UP).normalize(); return new Matrix4().makeBasis(x, z.clone().cross(x), z); }
/** Lage des Exemplars `n` auf seiner Linie */
export function spot(t: Twin, n: number): Matrix4 { const a = along(t.track!, (t.track!.from ?? 0) + stepOf(t) * n), m = t.turn ? facing(a.dir, flat(t)) : new Matrix4(); return m.setPosition(a.at); }
/** Ovale drehen die Exemplare nur in ihrer Ebene, auch stehend */
const flat = (t: Twin) => (t.track!.oval ? v(t.by).normalize() : undefined);

/** Bewegung vom Exemplar `lead` zum Exemplar `n`. `items` sind die Teile von `lead`, für Kreise ohne Mitdrehen zählt ihre Mitte */
export function between(t: Twin, lead: number, n: number, items: Item[]): Matrix4 {
  if (t.track) return spot(t, n).multiply(spot(t, lead).invert());
  if (!t.arc) return new Matrix4().setPosition(v(t.by).multiplyScalar(n - lead));
  const r = new Matrix4().makeRotationAxis(v(t.by).normalize(), (stepOf(t) * (n - lead) * Math.PI) / 180), m = new Matrix4().setPosition(v(t.at)).multiply(r).multiply(new Matrix4().setPosition(v(t.at).negate())); if (t.turn) return m;
  const mid = middle(items); return new Matrix4().setPosition(mid.clone().applyMatrix4(m).sub(mid));
}
const middle = (items: Item[]) => items.reduce((s, i) => s.add(v(i.pos)), new Vector3()).divideScalar(items.length || 1);
/** Bewegt Teile starr, samt Zielpunkt der Lampen */
export function carry(i: Item, m: Matrix4): Pick<Item, "pos" | "rot" | "aim"> {
  const q = new Quaternion().setFromRotationMatrix(m), still = Math.abs(q.w) > 0.9999999, out: Pick<Item, "pos" | "rot" | "aim"> = { pos: round(v(i.pos).applyMatrix4(m)), rot: still ? [...i.rot] : (q.multiply(new Quaternion(...i.rot)).normalize().toArray().map((x) => Math.round(x * 1e6) / 1e6 + 0) as Quat) };
  if (i.aim) out.aim = v(i.aim).applyMatrix4(m).toArray().map((x) => Math.round(x) + 0) as Vec3; return out;
}
/** Nimmt Linie, Mittelpunkt und Richtung mit */
export function shifted(t: Twin, m: Matrix4): void { const q = new Quaternion().setFromRotationMatrix(m); t.at = round(v(t.at).applyMatrix4(m)); t.by = v(t.by).applyQuaternion(q).toArray().map((x) => Math.round(x * 1e4) / 1e4 + 0) as Vec3; if (t.track) { t.track.pts = t.track.pts.map((p) => round(v(p).applyMatrix4(m))); const o = t.track.oval; if (o) { o.at = round(v(o.at).applyMatrix4(m)); o.along = fine(v(o.along).applyQuaternion(q)); } } }
const fine = (a: Vector3) => a.toArray().map((x) => Math.round(x * 1e6) / 1e6 + 0) as Vec3;

// ---------- Gurte und Rohre ----------
/** Durchgehendes Rohr: Fluchtende Gurte verbundener Traversen zählen zusammen */
export interface Line { item: string; ids: string[]; pts: [Vec3, Vec3]; name: string; system: string }
export function lines(items: Item[], parts: Record<string, Part>): Line[] {
  const all = items.flatMap((i) => { const q = new Quaternion(...i.rot), p = v(i.pos), at = (x: Vec3) => v(x).applyQuaternion(q).add(p), l = parts[i.part].rails.map((r) => ({ item: i.id, system: r.system, a: at(r.from), b: at(r.to) })).filter((r) => r.a.distanceTo(r.b) > 50); return l.map((r) => ({ ...r, mates: l })); }), used = new Set<number>(), out: Line[] = [];
  all.forEach((first, n) => {
    if (used.has(n)) return; used.add(n); const u = first.b.clone().sub(first.a).normalize(), ids = [first.item]; let lo = 0, hi = first.a.distanceTo(first.b);
    for (let more = true; more;) { more = false; all.forEach((r, k) => {
      if (used.has(k) || r.system !== first.system) return; const a = r.a.clone().sub(first.a), b = r.b.clone().sub(first.a), x = a.dot(u), y = b.dot(u); if (a.addScaledVector(u, -x).length() > 3 || b.addScaledVector(u, -y).length() > 3) return;
      const l = Math.min(x, y), e = Math.max(x, y); if (l > hi + 120 || e < lo - 120) return; used.add(k); lo = Math.min(lo, l); hi = Math.max(hi, e); ids.push(r.item); more = true; }); }
    // Immer von links nach rechts, von hinten nach vorn, von unten nach oben
    let a = first.a.clone().addScaledVector(u, lo), b = first.a.clone().addScaledVector(u, hi); const d = b.clone().sub(a), k = [0, 1, 2].reduce((m, x) => (Math.abs(d.getComponent(x)) > Math.abs(d.getComponent(m)) + 1 ? x : m), 0); if (d.getComponent(k) < 0) [a, b] = [b, a];
    out.push({ item: first.item, ids: [...new Set(ids)], pts: [round(a), round(b)], name: title(first, first.mates), system: first.system });
  });
  return out;
}
/** „Untergurt vorn“ bei Traversen, sonst einfach „Rohr“ */
function title(r: { a: Vector3; b: Vector3 }, all: { a: Vector3; b: Vector3 }[]): string {
  const u = r.b.clone().sub(r.a).normalize(), same = all.filter((x) => Math.abs(x.b.clone().sub(x.a).normalize().dot(u)) > 0.999); if (same.length < 2) return "Rohr";
  const at = (x: { a: Vector3; b: Vector3 }) => x.a.clone().add(x.b).multiplyScalar(0.5), mid = same.reduce((s, x) => s.add(at(x)), new Vector3()).divideScalar(same.length), d = at(r).sub(mid), upright = Math.abs(u.y) > 0.9, side = (k: 0 | 2) => (Math.abs(d.getComponent(k)) < 10 ? "" : k ? (d.z > 0 ? "vorn" : "hinten") : d.x > 0 ? "rechts" : "links");
  const where = [side(2), side(0)].filter(Boolean).join(" "); return `${upright || Math.abs(d.y) < 10 ? "Gurt" : d.y > 0 ? "Obergurt" : "Untergurt"}${where ? ` ${where}` : ""}`;
}
/** Parallele Gurte derselben Traverse, zum Umschalten zwischen vorn und hinten */
export const beside = (t: Track, items: Item[], parts: Record<string, Part>): Line[] => { const u = v(t.pts.at(-1)!).sub(v(t.pts[0])).normalize(); return t.rail ? lines(items, parts).filter((l) => l.ids.includes(t.rail!) && Math.abs(v(l.pts[1]).sub(v(l.pts[0])).normalize().dot(u)) > 0.999) : []; };

/** Punkt, mit dem die Auswahl auf der Linie sitzt: Mitte der Klemme, sonst unten in der Mitte */
export function seat(items: Item[], parts: Record<string, Part>): { at: Vector3; along: Vector3 | null; system: string } {
  for (const i of items) { const c = clampsOf(parts[i.part], i).find((x) => x.system.startsWith("tube-")); if (c) { const q = new Quaternion(...i.rot); return { at: v(c.origin).applyQuaternion(q).add(v(i.pos)), along: v(c.along).applyQuaternion(q).normalize(), system: c.system }; } }
  const lo = new Vector3(Infinity, Infinity, Infinity), hi = lo.clone().negate(); for (const i of items) { const e = extent(parts[i.part]), q = new Quaternion(...i.rot); for (let k = 0; k < 8; k++) { const p = new Vector3(k & 1 ? e.max[0] : e.min[0], k & 2 ? e.max[1] : e.min[1], k & 4 ? e.max[2] : e.min[2]).applyQuaternion(q).add(v(i.pos)); lo.min(p); hi.max(p); } }
  return { at: new Vector3((lo.x + hi.x) / 2, lo.y, (lo.z + hi.z) / 2), along: null, system: "" };
}
/** Setzt die Teile an den Anfang der Linie. Was schon daran sitzt, behält seinen Versatz, anderes rückt darauf. An einem gezeichneten Pfad folgt die Seite der Linie, die vorher nach rechts zeigte */
export function toStart(items: Item[], parts: Record<string, Part>, t: Twin): void {
  const go = (m: Matrix4) => { for (const i of items) Object.assign(i, carry(i, m)); }; let s = seat(items, parts); const near = nearest(t.track!, s.at);
  if (s.along && t.track!.rail) { const d = along(t.track!, near.s).dir; if (s.along.dot(d) < 0) d.negate(); if (s.along.angleTo(d) > 0.02) { go(new Matrix4().setPosition(s.at).multiply(new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(s.along, d))).multiply(new Matrix4().setPosition(s.at.clone().negate()))); s = seat(items, parts); } }
  if (near.at.distanceTo(s.at) > (t.track!.rail ? 60 : 0)) go(new Matrix4().setPosition(near.at.clone().sub(s.at)));
  const here = along(t.track!, near.s), m = (t.turn && (t.track!.rail || t.track!.oval) ? facing(here.dir, flat(t)) : new Matrix4()).setPosition(here.at); go(spot(t, 0).multiply(m.invert()));
}
/** Kreis, auf dem die Auswahl schon liegt: Mitte in Richtung Raummitte, so groß, dass sich `count` Exemplare nicht berühren */
export function circle(items: Item[], wide: number, count = 5, arc = 360): Twin {
  const at = middle(items), r = Math.max(1000, Math.ceil((wide * 1.25 * (arc >= 360 ? count : ((count - 1) * 360) / arc)) / (2 * Math.PI) / 100) * 100), to = Math.abs(at.x) > Math.abs(at.z) ? new Vector3(-Math.sign(at.x), 0, 0) : new Vector3(0, 0, at.z < 0 ? 1 : -1);
  return { mirror: false, at: round(at.addScaledVector(to, r)), by: [0, 1, 0], arc, turn: true, count };
}
/** Linie zu einem Oval. Die Exemplare stehen darauf in gleichen Abständen */
export function ovalTrack(by: Vec3, o: Oval): Track {
  const n = v(by).normalize(), u = v(o.along), full = Math.abs(o.arc) >= 360; u.addScaledVector(n, -u.dot(n)); if (u.lengthSq() < 1e-6) u.copy(across(n)); u.normalize(); const w = n.clone().cross(u), steps = 2 * Math.max(8, Math.ceil(Math.abs(o.arc) / 4));
  const pts = Array.from({ length: full ? steps : steps + 1 }, (_, k) => { const a = ((o.start + (o.arc * k) / steps) * Math.PI) / 180; return round(v(o.at).addScaledVector(u, (Math.cos(a) * o.wide) / 2).addScaledVector(w, (Math.sin(a) * o.deep) / 2)); });
  return { pts, ...(full ? { closed: true as const } : {}), oval: { ...o, along: fine(u) } };
}
/** Richtung, von der aus die Drehung eines Ovals zählt */
export const across = (n: Vector3) => (Math.abs(n.x) > 0.9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0)).addScaledVector(n, -(Math.abs(n.x) > 0.9 ? n.z : n.x)).normalize();
/** Macht aus einem Kreis ein Oval, das durch `from` geht, oder zurück. Breiter als tief, der Anfang liegt auf der langen Seite */
export function toOval(t: Twin, from: Vector3): Twin {
  const { arc = 360, track: _, ...rest } = t, n = v(t.by).normalize(), at = v(t.at), d = from.clone().sub(at), high = d.dot(n); d.addScaledVector(n, -high); if (d.length() < 50) d.copy(across(n)).cross(n).multiplyScalar(1000);
  const along = d.clone().cross(n).normalize(), back = along.dot(across(n)) < -0.001; if (back) along.negate();
  return { ...rest, track: ovalTrack(t.by, { at: round(at.addScaledVector(n, high)), along: fine(along), wide: Math.round(d.length() * 0.3) * 10, deep: Math.round(d.length() * 0.2) * 10, start: back ? 270 : 90, arc }) };
}
export function toCircle(t: Twin): Twin { const { track, ...rest } = t; return { ...rest, at: t.plane ? t.at : [...track!.oval!.at], arc: track!.oval!.arc }; }
/** Halbmesser des Kreises, gemessen an den Teilen eines Exemplars */
export const radius = (t: Twin, items: Item[]) => { const n = v(t.by).normalize(), d = middle(items).sub(v(t.at)); return d.addScaledVector(n, -d.dot(n)).length(); };
/** Linie oder Kreis zum Zeichnen */
export function drawn(t: Twin, items: Item[]): Vector3[] {
  if (t.track) return outline(t.track); if (!t.arc) return []; const n = v(t.by).normalize(), c = v(t.at), m = middle(items.filter((i) => i.twin?.n === Math.min(...items.map((x) => x.twin?.n ?? 0)))).sub(c), high = m.dot(n), first = Math.min(...items.map((x) => x.twin?.n ?? 0)), r = m.addScaledVector(n, -high), full = Math.abs(t.arc) >= 360, a = stepOf(t); c.addScaledVector(n, high);
  return Array.from({ length: 97 }, (_, k) => r.clone().applyAxisAngle(n, (((full ? 0 : -first * a) + (t.arc! * k) / 96) * Math.PI) / 180).add(c));
}
/** Lagen eines Kreises */
export const AXES: [Vec3, string][] = [[[0, 1, 0], "Waagerecht"], [[0, 0, 1], "Stehend, von vorn rund"], [[1, 0, 0], "Stehend, von der Seite rund"]];

/** Zwei gleiche Hälften in der Auswahl, zum Beispiel zwei Boxen oder zwei gleiche Gruppen. `a` ist die Seite mit `first` */
export function halves(items: Item[], parts: Record<string, Part>, first: string): { a: Item[]; b: Item[]; at: Vec3; by: Vec3 } | null {
  if (items.length < 2 || items.length % 2) return null; const mid = (i: Item) => { const e = extent(parts[i.part]); return v(e.min).add(v(e.max)).multiplyScalar(0.5).applyQuaternion(new Quaternion(...i.rot)).add(v(i.pos)); }, list = items.map((i) => ({ i, p: mid(i) })), kinds = (l: { i: Item }[]) => l.map((x) => `${x.i.part}|${x.i.finish ?? ""}`).sort().join();
  const tries = ([0, 2] as const).map((k) => { const s = [...list].sort((x, y) => x.p.getComponent(k) - y.p.getComponent(k)), h = s.length / 2, a = s.slice(0, h), b = s.slice(h), c = (l: typeof s) => l.reduce((n, x) => n + x.p.getComponent(k), 0) / h; return { k, a, b, gap: b[0].p.getComponent(k) - a[h - 1].p.getComponent(k), at: (c(a) + c(b)) / 2 }; }).filter((t) => t.gap > 50 && kinds(t.a) === kinds(t.b)).sort((x, y) => y.gap - x.gap);
  const t = tries[0]; if (!t) return null; const own = t.a.some((x) => x.i.id === first) ? [t.a, t.b] : [t.b, t.a], at: Vec3 = [0, 0, 0], by: Vec3 = [0, 0, 0]; at[t.k] = Math.round(t.at * 10) / 10; by[t.k] = 1; return { a: own[0].map((x) => x.i), b: own[1].map((x) => x.i), at, by };
}

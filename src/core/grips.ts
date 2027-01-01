// Griffe zum Ziehen und Maße im Bild: Kreise, Ovale, Reihen und Pfade. Die Ansichten zeigen nur an und melden die neue Stelle
import { Matrix4, Vector3 } from "three";
import { arc3, lengthOf, outline, ovalTrack, radius, remid, ringOf, ringPath } from "./arrange.ts";
import type { Path } from "./groups.ts";
import type { Item, Plan, Twin, Vec3 } from "./plan.ts";
import { movePlane, reshape, setPath, slide } from "./twin.ts";

/** `flat`: Der Griff bleibt in der Ebene senkrecht dazu. `free`: auch an Punkten der Teile fangen */
export interface Grip { id: string; at: Vector3; name: string; flat: Vector3; free?: true }
export interface Reading { from: Vector3; to: Vector3; text: string; /** Nur das Schild, ohne Strich */ bare?: true; /** Platz des Schilds auf dem Strich, sonst die Mitte */ at?: number }
export type Target = { of: string } | { path: string };
export interface Marks { grips: Grip[]; reads: Reading[] }

const v = (a: Vec3) => new Vector3(...a), UP = new Vector3(0, 1, 0), clean = (a: Vector3) => a.toArray().map((x) => Math.round(x * 100) / 100 + 0) as Vec3;
export const metres = (mm: number) => `${(mm / 1000).toLocaleString("de", { maximumFractionDigits: 2 })} m`;
const mid = (l: Item[]) => l.reduce((s, i) => s.add(v(i.pos)), new Vector3()).divideScalar(l.length || 1);
const turned = (a: Vector3, n: Vector3, deg: number) => a.clone().applyAxisAngle(n, (deg * Math.PI) / 180);
const flatten = (a: Vector3, n: Vector3) => a.clone().addScaledVector(n, -a.dot(n));
/** Erstes und letztes Exemplar */
function ends(plan: Plan, of: string) { const all = plan.items.filter((i) => i.twin?.of === of), ns = all.map((i) => i.twin!.n), lo = Math.min(...ns), hi = Math.max(...ns), at = (n: number) => all.filter((i) => i.twin!.n === n); return { lo, hi, lead: at(lo), last: at(hi) }; }
/** Mitte, Halbmesser und Richtung zum ersten Platz eines Kreises, auf der Höhe der Teile */
function ring(plan: Plan, of: string, t: Twin) {
  const { lo, lead } = ends(plan, of), n = v(t.by).normalize(), full = Math.abs(t.arc!) >= 360, step = full ? t.arc! / (t.count ?? 2) : t.arc! / (Math.max(2, t.count ?? 2) - 1), d = mid(lead).sub(v(t.at)), high = d.dot(n), out = flatten(d, n); if (out.length() < 1) out.copy(flatten(new Vector3(0, 0, 1), n).lengthSq() > 0.1 ? flatten(new Vector3(0, 0, 1), n) : new Vector3(1, 0, 0));
  return { n, full, step, r: radius(t, lead), c: v(t.at).addScaledVector(n, high), first: turned(out.normalize(), n, -lo * step), lead };
}
const round = (plan: Plan, t: Target) => ("of" in t ? plan.twins?.[t.of] : undefined), lineOf = (plan: Plan, t: Target) => ("path" in t ? t.path : plan.twins?.[t.of]?.track?.path);
const size = (r: number, full: boolean, deg = 0) => (full ? `Ø ${metres(2 * r)}` : `Ø ${metres(2 * r)}, ${Math.round(Math.abs(deg) * 10) / 10}°`.replace(".", ","));

/** Griffe und Maße zu einer Anordnung oder einem Pfad */
export function marks(plan: Plan, t: Target): Marks {
  const id = lineOf(plan, t), path = id ? plan.paths?.[id] : undefined; if (path) return onPath(path); const x = round(plan, t); if (!x || x.mirror) return { grips: [], reads: [] }; const of = (t as { of: string }).of;
  if (x.arc) {
    const { n, full, step, r, c, first } = ring(plan, of, x), u = turned(first, n, step / 2), edge = c.clone().addScaledVector(u, r);
    return { grips: [{ id: "mitte", at: c, name: "Mitte", flat: n }, { id: "radius", at: edge, name: "Radius", flat: n }, ...(full ? [] : [{ id: "ende", at: c.clone().addScaledVector(turned(first, n, x.arc), r), name: "Winkel", flat: n }])], reads: [{ from: full ? c.clone().addScaledVector(u, -r) : c, to: edge, text: size(r, full, x.arc), ...(full ? { at: 0.25 } : {}) }] };
  }
  if (x.track?.oval) {
    const o = x.track.oval, n = v(x.by).normalize(), u = v(o.along), w = n.clone().cross(u).multiplyScalar(Math.sin((o.start * Math.PI) / 180) > 0 ? -1 : 1), c = v(o.at), a = c.clone().addScaledVector(u, o.wide / 2), b = c.clone().addScaledVector(w, o.deep / 2);   // `w` zeigt weg vom ersten Platz
    return { grips: [{ id: "mitte", at: c, name: "Mitte", flat: n }, { id: "breite", at: a, name: "Breite", flat: n }, { id: "tiefe", at: b, name: "Tiefe", flat: n }, ...(x.track.closed ? [] : [{ id: "ende", at: v(x.track.pts.at(-1)!), name: "Winkel", flat: n }])], reads: [{ from: c.clone().addScaledVector(u, -o.wide / 2), to: a, text: metres(o.wide), at: 0.25 }, { from: c.clone().addScaledVector(w, -o.deep / 2), to: b, text: metres(o.deep), at: 0.25 }] };
  }
  if (x.track) return x.track.rail ? { grips: [], reads: [] } : onPath({ name: "", ...x.track });
  const { lo, hi, lead, last } = ends(plan, of), a = mid(lead), b = mid(last), up = Math.abs(v(x.by).normalize().y) > 0.7;
  return { grips: [{ id: "ende", at: b, name: "Länge", flat: up ? new Vector3(0, 0, 1) : UP.clone() }], reads: [{ from: a, to: b, text: `${metres(a.distanceTo(b))}${hi - lo > 1 ? `, je ${metres(Math.hypot(...x.by))}` : ""}` }] };
}
function onPath(p: Path): Marks {
  const c = ringOf(p); if (c) return { grips: p.rail ? [] : [{ id: "mitte", at: c.c, name: "Mitte", flat: c.n, free: true }, { id: "radius", at: v(p.pts[1]), name: "Radius", flat: c.n }], reads: [{ from: v(p.pts[0]), to: v(p.pts[1]), text: size(c.r, true), at: 0.25 }] };
  const n = p.pts.length, segs = p.closed && n > 2 ? n : n - 1, grips: Grip[] = [], reads: Reading[] = []; if (!p.rail) p.pts.forEach((q, k) => grips.push({ id: `p${k}`, at: v(q), name: `Punkt ${k + 1}`, flat: UP.clone(), free: true }));
  if (p.smooth || segs > 12) { const l = outline(p), m = l[Math.floor(l.length / 2)]; return { grips, reads: [{ from: m, to: m, text: metres(lengthOf(p)), bare: true }] }; }
  for (let k = 0; k < segs; k++) {
    const a = v(p.pts[k]), b = v(p.pts[(k + 1) % n]), m = p.mids?.[k], g = m ? arc3(a, v(m), b) : null; if (m && !p.rail) grips.push({ id: `m${k}`, at: v(m), name: "Bogen", flat: g?.n ?? UP.clone() });
    reads.push(g ? { from: g.c, to: v(m!), text: `R ${metres(g.r)}, Länge ${metres((g.r * g.angle))}` } : { from: a, to: b, text: metres(a.distanceTo(b)), bare: true });
  } return { grips, reads };
}
/** Zieht einen Griff an die Stelle `to`. `step`: Raster in mm, 0 ohne. Ergebnis: das neue Maß */
export function pull(plan: Plan, t: Target, id: string, to: Vector3, step: number): string {
  const snap = (x: number, least = 100) => Math.max(least, step ? Math.round(x / step) * step : Math.round(x)), line = lineOf(plan, t), path = line ? plan.paths?.[line] : undefined;
  if (path) { const now = bent(path, id, to, snap); setPath(plan, line!, now); return said(onPath({ ...path, ...now }), id); } const x = round(plan, t); if (!x) return ""; const of = (t as { of: string }).of;
  const grid = (d: Vector3) => (step ? new Vector3(...d.toArray().map((k) => Math.round(k / step) * step)) : d.round());
  /** Winkel vom Anfang bis zur gezogenen Stelle, in der bisherigen Richtung */
  const sweep = (deg: number, was: number) => { const e = step ? 5 : 1, a = Math.round((((deg % 360) + 360) % 360) / e) * e; return was < 0 ? Math.min(-e, Math.max(e - 360, a - 360)) : Math.max(e, Math.min(360 - e, a)); };
  if (id === "mitte") {
    const c = x.track?.oval ? v(x.track.oval.at) : ring(plan, of, x).c, d = grid(flatten(to.clone().sub(c), v(x.by).normalize())), axis = x.plane ? plan.planes?.[x.plane] : undefined;
    if (axis) movePlane(plan, x.plane!, clean(v(axis.at).add(d)), axis.by); else slide(plan, of, new Matrix4().setPosition(d)); return `Mitte ${metres(d.length())} weiter`;
  }
  if (x.arc) {
    const { n, r, c, first, lead } = ring(plan, of, x), d = flatten(to.clone().sub(c), n);
    if (id === "radius") { const q = snap(d.length()), out = flatten(mid(lead).sub(c), n), m = new Matrix4().setPosition(out.length() < 1 ? first.clone().multiplyScalar(q) : out.multiplyScalar((q - r) / out.length())); slide(plan, of, m, true); reshape(plan, of, structuredClone(x)); }
    else reshape(plan, of, { ...structuredClone(x), arc: sweep((Math.atan2(first.clone().cross(d).dot(n), first.dot(d)) * 180) / Math.PI, x.arc) });
  } else if (x.track?.oval) {
    const o = x.track.oval, n = v(x.by).normalize(), u = v(o.along), w = n.clone().cross(u), d = to.clone().sub(v(o.at)), deg = (Math.atan2(d.dot(w) / o.deep, d.dot(u) / o.wide) * 180) / Math.PI;
    reshape(plan, of, { ...structuredClone(x), track: ovalTrack(x.by, { ...o, ...(id === "breite" ? { wide: snap(2 * Math.abs(d.dot(u))) } : id === "tiefe" ? { deep: snap(2 * Math.abs(d.dot(w))) } : { arc: sweep(deg - o.start, o.arc) }) }) });
  } else if (x.track) { const now = bent({ name: "", ...x.track }, id, to, snap); reshape(plan, of, { ...structuredClone(x), track: { ...x.track, ...now } }); }
  else {
    const { lo, hi, lead } = ends(plan, of), d = to.clone().sub(mid(lead)), k = [0, 1, 2].reduce((m, j) => (Math.abs(d.getComponent(j)) > Math.abs(d.getComponent(m)) ? j : m), 0), l = d.length(), side = new Vector3().setComponent(k, Math.sign(d.getComponent(k)) || 1);
    // Fast gerade ist gerade
    const dir = step && Math.abs(d.getComponent(k)) / (l || 1) > 0.996 ? side : d.normalize(); reshape(plan, of, { ...structuredClone(x), by: clean(dir.multiplyScalar(snap(l / Math.max(1, hi - lo), 10))) });
  }
  return said(marks(plan, t), id);
}
const said = (m: Marks, id: string) => { const k = +id.slice(1); return (id === "tiefe" ? m.reads[1] : /^[pm]\d/.test(id) ? m.reads[Math.min(id[0] === "p" ? Math.max(0, k - 1) : k, m.reads.length - 1)] : m.reads[0])?.text ?? ""; };
/** Neuer Verlauf nach dem Ziehen an einem Punkt oder Bogen. Bögen daneben behalten ihre Form */
function bent(p: Path, id: string, to: Vector3, snap: (x: number, least?: number) => number): Pick<Path, "pts" | "mids" | "smooth" | "closed"> {
  const { pts, mids, smooth, closed } = structuredClone(p), rest = { ...(smooth ? { smooth } : {}), ...(closed ? { closed } : {}) }, c = ringOf(p);
  if (c) { const d = flatten(to.clone().sub(c.c), c.n), u = v(p.pts[1]).sub(c.c), l = d.length(); return id === "mitte" ? ringPath(clean(c.c.clone().add(d)), c.n, u) : ringPath(clean(c.c), c.n, l > 1 ? d.multiplyScalar(snap(l) / l) : u); }
  const k = +id.slice(1), n = pts.length; if (id[0] === "m") { if (mids) mids[k] = clean(to); return { pts, mids, ...rest }; }
  const old = p.pts.map(v); pts[k] = clean(to); if (mids) for (const s of [k - 1, k]) { const j = (s + n) % n, m = mids[j]; if (m && j < mids.length) mids[j] = clean(remid(old[j], v(m), old[(j + 1) % n], v(pts[j]), v(pts[(j + 1) % n]))); }
  return { pts, ...(mids ? { mids } : {}), ...rest };
}

// Lasten im Plan: Was hängt oder steht an welchem Teil, und passt das zur Traglast des Herstellers? Beschreibung: docs/lasten.md
import { Quaternion, Vector3 } from "three";
import { hitchOf, slides } from "./joints.ts";
import { extent, scenic, type Item, type Part, type Rated } from "./plan.ts";
import { adjust, type Axis } from "./axes.ts";
import { fields, type Field } from "./truss.ts";
import { mates, worldDocks, type End, type Mate } from "./snap.ts";

type Parts = Record<string, Part>;
/** `over`: mehr als die Herstellerangabe, `open`: etwas fehlt oder ist nicht gerechnet, `fits`: unter der Angabe */
export type State = "over" | "open" | "fits";
export interface Load {
  /** Das tragende Teil, bei einer Traversenkonstruktion alle ihre Teile */
  ids: string[]; truss: boolean; /** Gerüst: geprüft sind nur einzelne Riegel und Träger, nie der ganze Aufbau. `beam` ist das am stärksten belastete Teil, für das die Werte gelten */ scaffold?: true; beam?: string;
  /** Last ohne das Teil selbst. Fehlen Gewichte, ist es ein Mindestwert */
  kg: number; missing: number;
  limit?: number; note?: string;
  /** Was die Beurteilung offen lässt: Höhe, Ausladung, Richtung, Mindestlast */
  open: string[];
  /** Last verteilt sich auf drei oder mehr Punkte, hier nur gleichmäßig angesetzt */
  guess: boolean;
  /** Der Schwerpunkt liegt außerhalb der beiden Haltepunkte */
  tips: boolean;
  state: State;
  /** Was auf dem Teil lastet, samt allem darüber */
  on: string[];
  /** Nicht nachgewiesen überlastet, aber außerhalb dessen, was der Hersteller belegt */
  warn: boolean;
  /** Felder einer Traversenkonstruktion, verglichen mit der Belastungstabelle */
  fields?: Field[];
  /** Kraft im schrägen Strang: Winkel zur Senkrechten in Grad, `kg` ist dann schon die Kraft im Strang */
  lean?: number;
}
/** Ein Körper, den nichts anderes hält: Gesamtgewicht samt allem darauf und Schwerpunkt */
export interface Stand { ids: string[]; kg: number; missing: number; guess: boolean; at: Vector3; low: number; bears: boolean }
/** Grenzen für den Zuschlag beim Fahren der Motoren (`Plan.lift`) */
export const LIFT: [number, number] = [1, 3];
const STRUCTURE = /^(truss-|frame-|oeffnung-|allround-)/;
/** Gerüstteil: Keilköpfe, Stiele, Spindeln oder Krallen des Gerüstsystems */
export const isScaffold = (p: Part) => p.layer === "geruest" || p.docks.some((d) => d.system.startsWith("allround-"));
const rank = { over: 0, open: 1, fits: 2 }, tidy = (kg: number) => Math.round(kg * 10) / 10;
/** Vergleicht mit der Angabe für einen Anschluss. `center`: Schwerpunkt der Last, `at`: der Anschluss */
function judge(x: Rated, part: Part, item: Item, l: Load, center: Vector3, at: Vector3): Load {
  const size = (v: number) => `${(v / 1000).toLocaleString("de", { maximumFractionDigits: 2 })} m`, local = (v: Vector3) => v.clone().sub(new Vector3(...item.pos)).applyQuaternion(new Quaternion(...item.rot).invert());
  if (x.note) l.note = x.note.replace(/\.$/, "");
  if (x.kg === null) return { ...l, state: "open" };
  let cap = x.kg, over = false;
  if (x.curve?.by === "joint") {
    // Traglast je Stellung, zum Beispiel je Loch am Flugrahmen: Es gilt der erste Wert, dessen Ende nicht überschritten ist
    const c = x.curve, j = part.motion?.find((k) => k.id === c.joint), at = (item.joints?.[c.joint] ?? 0) + (j?.zero ?? 0), hit = j && [...c.points].sort((a, b) => a[0] - b[0]).find((p) => at <= p[0] + 0.5);
    if (hit) cap = hit[1]; else l.open.push("für diese Stellung ist keine Traglast hinterlegt");
  } else if (x.curve) {
    const c = x.curve, far = local(c.by === "height" ? at : center).sub(new Vector3(...c.origin)).dot(new Vector3(...c.axis)), points = [...c.points].sort((a, b) => a[0] - b[0]), past = points.filter((p) => p[0] <= far + 0.5), next = points[past.length];
    if (past.length) cap = Math.min(cap, past.at(-1)![1]);
    if (c.by === "reach" && !next && past.length && far > past.at(-1)![0] + 0.5) { over = true; l.open.push(`der Schwerpunkt liegt ${size(far)} vor dem Mast, zulässig sind ${size(past.at(-1)![0])}`); }
    else if (next && l.kg > next[1] && l.kg <= cap) l.open.push(c.by === "height" ? `belegt sind nur ${next[1]} kg bei ${size(next[0])} Höhe, für die eingestellte Höhe nennt der Hersteller nichts` : `ab ${size(next[0])} Ausladung gelten nur ${next[1]} kg, dazwischen ist nichts belegt`);
  }
  if (l.kg && x.use !== "any" && (center.y < at.y) !== (x.use === "hang")) l.open.push(x.use === "hang" ? "die Angabe gilt nur für hängende Last" : "die Angabe gilt nur für stehende Last");
  if (x.minKg && !l.missing && l.kg < x.minKg) l.open.push(`der Hersteller verlangt mindestens ${x.minKg} kg`);
  if (x.overPeopleKg && l.kg > x.overPeopleKg) l.open.push(`über Personen sind nur ${x.overPeopleKg} kg zulässig`);
  over ||= l.kg > cap; return { ...l, limit: cap, warn: !over && (l.open.length > 0 || l.tips), state: over ? "over" : l.missing || l.guess || l.tips || l.open.length ? "open" : "fits" };
}
interface Mass { kg: number; missing: number; at: Vector3; guess: boolean; tips: boolean }

export const loads = (items: Item[], parts: Parts, lift = 1, all = mates(items, parts)): Load[] => weigh(items, parts, lift, all).list;
/** `lift`: Zuschlag auf alles, was an einem Motor hängt, 1 ist die ruhende Last */
export function weigh(items: Item[], parts: Parts, lift = 1, all = mates(items, parts)): { list: Load[]; stands: Stand[] } {
  items = items.filter((i) => !scenic(parts[i.part]));
  const byId = new Map(items.map((i) => [i.id, i])), part = (id: string) => parts[byId.get(id)!.part];
  // Traversen mit ihren Aussteifungen und Podeste mit Geländer sind je ein Körper
  const up = new Map(items.map((i) => [i.id, i.id])), root = (id: string): string => { let r = id; while (up.get(r) !== r) r = up.get(r)!; for (let x = id; x !== r;) { const n = up.get(x)!; up.set(x, r); x = n; } return r; }, join = (a: string, b: string) => { up.set(root(a), root(b)); };
  const fork = (e: End) => slides(part(e.item), e.part), tube = (m: Mate) => m.system.startsWith("tube-"), grabs = new Map<string, Set<string>>();
  for (const m of all) if (STRUCTURE.test(m.system)) join(m.a.item, m.b.item); else if (tube(m) && !fork(m.a)) (grabs.get(m.a.item) ?? grabs.set(m.a.item, new Set()).get(m.a.item)!).add(m.b.item);
  for (const [id, on] of grabs) if (on.size > 1) for (const x of on) join(id, x);

  // Wer hält wen? Bei Haken und Klammern steht es fest, bei Steckverbindungen hält die Seite, die selbst schon gehalten wird
  const holders = new Map<string, Map<string, Vector3[]>>(), ends = new Map<string, Set<string>>(), hold = (by: string, what: string, at: Vector3, end: string) => { (ends.get(`${by}>${what}`) ?? ends.set(`${by}>${what}`, new Set()).get(`${by}>${what}`)!).add(end); const h = holders.get(what) ?? holders.set(what, new Map()).get(what)!; (h.get(by) ?? h.set(by, []).get(by)!).push(at); };
  /** Haken in Haken: nur dort ist ein Teil ein Strang */
  const strand = new Set<string>();
  const loose: Mate[] = [], hangs = all.filter((m) => m.system === "hang"), axis = new Map(worldDocks(items, parts).map((d) => [`${d.item}/${d.dock.id}`, d.axis])), hung = new Set<string>();
  for (const m of hangs) { const down = axis.get(`${m.a.item}/${m.a.id}`)!.y < 0, [by, what] = down ? [m.a, m.b] : [m.b, m.a]; hung.add(what.item); if (root(by.item) !== root(what.item)) strand.add(`${root(by.item)}>${root(what.item)}`), hold(root(by.item), root(what.item), m.at, by.id); }
  for (const m of all) {
    if (m.system === "hang" || root(m.a.item) === root(m.b.item)) continue;
    if (!tube(m)) { loose.push(m); continue; }
    const carries = fork(m.a) || (!!part(m.a.item).hitches && hung.has(m.a.item));   // Gabel oder Schlinge, die selbst am Haken hängt
    hold(root(carries ? m.a.item : m.b.item), root(carries ? m.b.item : m.a.item), m.at, carries ? m.a.id : m.b.id);
  }
  const low = new Map<string, number>();
  for (const i of items) { const { min, max } = extent(part(i.id)), q = new Quaternion(...i.rot); let y = Infinity; for (let k = 0; k < 8; k++) y = Math.min(y, new Vector3(k & 1 ? max[0] : min[0], k & 2 ? max[1] : min[1], k & 4 ? max[2] : min[2]).applyQuaternion(q).y + i.pos[1]); low.set(root(i.id), Math.min(y, low.get(root(i.id)) ?? Infinity)); }
  const next = new Map<string, { to: string; at: Vector3; end: string }[]>(); for (const m of loose) for (const [a, b] of [[m.a, m.b], [m.b, m.a]]) (next.get(root(a.item)) ?? next.set(root(a.item), []).get(root(a.item))!).push({ to: root(b.item), at: m.at, end: a.id });
  const held = new Set<string>(), spread = (start: string[]) => { let step = start.filter((x) => !held.has(x)); for (const x of step) held.add(x); while (step.length) { const seen = new Set<string>(); for (const x of step) for (const n of next.get(x) ?? []) if (!held.has(n.to)) { hold(x, n.to, n.at, n.end); seen.add(n.to); } for (const x of seen) held.add(x); step = [...seen]; } };
  spread([...low].filter(([id, y]) => y < 60 || holders.has(id)).map(([id]) => id));
  for (const [id] of [...low].filter(([id]) => next.has(id)).sort((a, b) => a[1] - b[1])) spread([id]);   // schwebt noch: Das Unterste hält

  const children = new Map<string, string[]>(); for (const [what, by] of holders) for (const b of by.keys()) (children.get(b) ?? children.set(b, []).get(b)!).push(what);
  const bodies = new Map<string, string[]>(); for (const i of items) (bodies.get(root(i.id)) ?? bodies.set(root(i.id), []).get(root(i.id))!).push(i.id);
  const add = (list: Mass[]): Mass => { const kg = list.reduce((s, m) => s + m.kg, 0), at = new Vector3(); for (const m of list) if (kg) at.addScaledVector(m.at, m.kg / kg); return { kg, missing: list.reduce((s, m) => s + m.missing, 0), at, guess: list.some((m) => m.guess), tips: list.some((m) => m.tips) }; };
  // Was an einem Motor hängt, bewegt sich mit ihm. Auch der Motor selbst zählt dazu, sein Gehäuse kann am Haken mitfahren
  const moving = new Set<string>(); if (lift !== 1) { const todo = [...bodies].filter(([, l]) => l.some((x) => part(x).strands?.length)).map(([id]) => id); for (let x; (x = todo.pop());) { if (moving.has(x)) continue; moving.add(x); todo.push(...(children.get(x) ?? [])); } }
  const mean = (l: Vector3[]) => l.reduce((s, x) => s.add(x), new Vector3()).divideScalar(l.length);
  /** Neigung eines Strangs, der oben an genau einer Stelle hängt und unten an einer trägt: waagerechter Versatz durch Höhe */
  const slope = (id: string, foot: Vector3): Vector3 | null => { const h = [...(holders.get(id)?.values() ?? [])]; if (h.length !== 1 || !bodies.get(id)!.some((x) => hung.has(x))) return null; const d = mean(h[0]).sub(foot); return d.y < 10 ? null : d; };
  const own = (id: string) => add(bodies.get(id)!.map((x) => { const i = byId.get(x)!, p = parts[i.part], { min, max } = extent(p); return { kg: (p.weightKg ?? 0) * (moving.has(id) ? lift : 1), missing: p.weightKg ? 0 : 1, at: new Vector3(...min).add(new Vector3(...max)).multiplyScalar(0.5).applyQuaternion(new Quaternion(...i.rot)).add(new Vector3(...i.pos)), guess: false, tips: false }; }));
  const done = new Map<string, Mass>(), busy = new Set<string>();
  /** Alles, was `id` zu tragen gibt, ohne `id` selbst */
  const borne = (id: string): Mass => {
    const old = done.get(id); if (old) return old; busy.add(id);
    const m = add((children.get(id) ?? []).filter((c) => !busy.has(c)).map((c) => share(c, id))); busy.delete(id); done.set(id, m); return m;
  };
  /** Anteil von `id`, der auf den Haltepunkt `by` geht */
  /** Zwei schräge Stränge an einem Punkt (Bridle): Die waagerechten Kräfte heben sich auf, daraus folgt die senkrechte Aufteilung */
  const apex = (a: string, b: string, at: Vector3) => { const [p, q] = [a, b].map((x) => { const s = slope(x, at); return s && Math.hypot(s.x, s.z) / s.y; }); return p && q ? q / (p + q) : 0.5; };
  const share = (id: string, by: string): Mass => {
    const m = add([own(id), borne(id)]), points = [...holders.get(id)!].map(([b, at]) => ({ b, at: at.reduce((s, x) => s.add(x), new Vector3()).divideScalar(at.length) })); if (points.length === 1) return m;
    const me = points.find((p) => p.b === by)!.at;
    if (points.length > 2) return { ...m, kg: m.kg / points.length, at: me.clone().setY(m.at.y), guess: true };
    const other = points.find((p) => p.b !== by)!.at, d = me.clone().sub(other).setY(0), len = d.lengthSq(), t = len < 100 ? apex(by, points.find((p) => p.b !== by)!.b, me) : m.at.clone().sub(other).setY(0).dot(d) / len;
    // Quer zur Linie zwischen den beiden Haltepunkten liegt der Schwerpunkt bei beiden gleich weit daneben
    return { ...m, kg: m.kg * Math.min(1, Math.max(0, t)), at: me.clone().add(m.at).sub(other.clone().lerp(me, t)), tips: m.tips || t < 0 || t > 1 };
  };
  const above = (from: string[]) => { const seen = new Set<string>(), todo = [...from]; for (let x; (x = todo.pop());) { if (seen.has(x)) continue; seen.add(x); todo.push(...(children.get(x) ?? [])); } return [...seen].flatMap((x) => bodies.get(x)!); };
  /** Schräger Strang: Die Kraft darin wächst mit dem Winkel zur Senkrechten */
  const lean = (id: string): number => { const under = (children.get(id) ?? []).filter((c) => strand.has(`${id}>${c}`)).flatMap((c) => holders.get(c)!.get(id)!); if (!under.length || bodies.get(id)!.length > 1) return 0; const s = slope(id, mean(under)), w = s ? Math.round((Math.atan2(Math.hypot(s.x, s.z), s.y) * 180) / Math.PI) : 0; return w >= 3 ? w : 0; };
  const strain = (id: string, kg: number) => tidy(kg / Math.cos((lean(id) * Math.PI) / 180));
  /** Gerüst: Was an einem Riegel oder Träger hängt, gegen dessen Einzellast in Feldmitte. Das ist für ein einzelnes Teil der ungünstigste Platz. Alles Weitere bleibt offen */
  const frame = (ids: string[], l: Load, kids: (Mass & { id: string })[]): Load => {
    const mine = new Set(ids), on = new Map<string, number>(), hang = new Map<string, Set<string>>(), body = new Map(kids.map((k) => [k.id, k]));
    for (const m of all) for (const [a, b] of [[m.a, m.b], [m.b, m.a]]) if (mine.has(a.item) && !mine.has(b.item) && body.has(root(b.item))) (hang.get(root(b.item)) ?? hang.set(root(b.item), new Set()).get(root(b.item))!).add(a.item);
    for (const [k, by] of hang) for (const x of by) on.set(x, (on.get(x) ?? 0) + body.get(k)!.kg / by.size);
    // Beläge und Ballast gehören zum Gerüst, drücken aber auf ihre beiden Auflager
    const rests = all.filter((m) => m.system === "allround-auflage" && mine.has(m.a.item) && mine.has(m.b.item)), press = (x: string): number => (part(x).weightKg ?? 0) + rests.filter((m) => m.b.item === x).reduce((s, m) => s + press(m.a.item) / 2, 0);
    for (const m of rests) if (part(m.b.item).loadKg) on.set(m.b.item, (on.get(m.b.item) ?? 0) + press(m.a.item) / 2);
    const beams = [...on].map(([x, kg]) => ({ x, kg: tidy(kg), limit: part(x).loadKg })).sort((a, b) => b.kg / (b.limit ?? 1e9) - a.kg / (a.limit ?? 1e9) || b.kg - a.kg), worst = beams[0], over = !!worst?.limit && worst.kg > worst.limit;
    const rest = "Stiele, Diagonalen, Spindeln, Ballast und Wind prüft Vision nicht"; if (!worst?.limit) return { ...l, scaffold: true, open: [rest], state: "open" };
    return { ...l, scaffold: true, beam: worst.x, kg: worst.kg, limit: worst.limit, note: part(worst.x).loadNote, open: [rest], state: over ? "over" : "open" };
  };
  const out: Load[] = [];
  for (const [id, ids] of bodies) {
    if (!children.has(id) && !ids.some((x) => part(x).clamps?.[0].system === "allround-auflage")) continue;
    const m = borne(id), i = byId.get(ids[0])!, p = parts[i.part], scaffold = ids.some((x) => isScaffold(part(x))), truss = !scaffold && (ids.some((x) => part(x).docks.some((d) => d.system.startsWith("truss-"))) || (ids.length === 1 && p.rails.length > 0 && !p.clamps)); if (ids.length > 1 && !truss && !scaffold) continue;
    const kg = tidy(m.kg), base = { ids, truss, on: above(children.get(id) ?? []), warn: false, kg: truss ? kg : strain(id, kg), missing: m.missing, guess: m.guess, tips: m.tips, ...(lean(id) && !truss ? { lean: lean(id) } : {}) }, vague = !!m.missing || m.guess || m.tips;
    if (scaffold) { out.push(frame(ids, { ...base, kg, open: [], state: "open" }, (children.get(id) ?? []).map((c) => ({ id: c, ...share(c, id) })))); continue; }
    if (truss) {
      const found = fields(ids, byId, parts, all, [...(holders.get(id)?.values() ?? [])].map(mean), children.get(id)!.map((c) => { const s = share(c, id); return { at: mean(holders.get(c)!.get(id)!), kg: s.kg, sure: !s.missing && !s.guess }; }));
      const over = found.some((f) => f.state === "over"), fits = found.length > 0 && !vague && found.every((f) => f.state === "fits");
      out.push({ ...base, open: [], fields: found, warn: m.tips && !over, state: over ? "over" : fits ? "fits" : "open" }); continue;
    }
    if (p.hitches || !p.loads) {
      const limit = hitchOf(p, i)?.loadKg ?? p.loadKg, kg = base.kg;
      out.push({ ...base, open: [], ...(limit ? { limit } : {}), ...(p.loadNote && !p.hitches ? { note: p.loadNote } : {}), warn: m.tips && !(limit && kg > limit), state: limit && kg > limit ? "over" : !limit || vague ? "open" : "fits" }); continue;
    }
    // Traglast je Anschluss: Was an den genannten Punkten zusammenkommt, zählt. Der schlechteste Wert steht für das Teil
    const kids = children.get(id)!, found: Load[] = [], seen = new Set<string>();
    // Angaben für mehrere Aufhängungen ersetzen die für eine
    const points = [...(holders.get(id)?.values() ?? [])].flat().filter((v, k, l) => l.findIndex((w) => w.distanceTo(v) < 20) === k).length, special = p.loads.filter((x) => x.held && points >= x.held), rated = p.loads.filter((x) => (x.held ? special.includes(x) : !special.some((y) => y.use === x.use && x.at.some((e) => y.at.includes(e)))));
    for (const x of rated) {
      const mine = kids.filter((c) => [...ends.get(`${id}>${c}`)!].some((e) => x.at.includes(e))); if (!mine.length) continue; for (const c of mine) seen.add(c);
      const sum = add(mine.map((c) => share(c, id))), at = mine.flatMap((c) => holders.get(c)!.get(id)!).reduce((t, v) => t.add(v), new Vector3()).divideScalar(mine.reduce((n, c) => n + holders.get(c)!.get(id)!.length, 0));
      found.push(judge(x, p, i, { ...base, on: above(mine), kg: strain(id, tidy(sum.kg)), missing: sum.missing, guess: sum.guess, tips: sum.tips, open: [], state: "fits" }, sum.at, at));
    }
    if (kids.some((c) => !seen.has(c))) found.push({ ...base, open: ["für diesen Anschluss ist keine Traglast hinterlegt"], state: "open" });
    out.push(found.sort((a, b) => rank[a.state] - rank[b.state] || +b.warn - +a.warn || b.kg - a.kg)[0]);
  }
  const stands = [...bodies].filter(([id]) => !holders.has(id)).map(([id, ids]): Stand => { const m = add([own(id), borne(id)]); return { ids, kg: tidy(m.kg), missing: m.missing, guess: m.guess, at: m.at, low: low.get(id)!, bears: children.has(id) }; });
  const list = out.sort((a, b) => rank[a.state] - rank[b.state] || (b.limit ? b.kg / b.limit : 0) - (a.limit ? a.kg / a.limit : 0) || b.kg - a.kg);
  return { list, stands };
}

export type Alarm = "over" | "warn";
export const alarmOf = (l: Load): Alarm | null => (l.state === "over" ? "over" : l.warn ? "warn" : null);
export interface Stretch { from: number; to: number; alarm: Alarm | null; load?: Load }
/**
 * Wo auf einer Bewegungsachse wird es zu viel? Teilt ihren Weg in Abschnitte. `null`, wenn die Stellung nichts ändert.
 * Gerechnet wird nur mit dem, was zusammenhängt, und nur, wenn darunter eine Traglast nach Höhe oder Ausladung ist.
 */
export function stretches(axis: Axis, items: Item[], parts: Parts, lift = 1): Stretch[] | null {
  const on = new Set([axis.item]), all = mates(items, parts); for (let n = 0; n !== on.size;) { n = on.size; for (const m of all) if (on.has(m.a.item) || on.has(m.b.item)) { on.add(m.a.item); on.add(m.b.item); } }
  const near = items.filter((i) => on.has(i.id)); if (!near.some((i) => parts[i.part].loads?.some((x) => x.curve))) return null;
  const look = (v: number) => { const p = adjust(axis, v, near, parts), l = loads(near.map((i) => ({ ...i, ...p.get(i.id) })), parts, lift).filter(alarmOf); return { v, load: l.find((x) => x.state === "over") ?? l[0], key: l.map((x) => `${x.ids[0]}${alarmOf(x)}`).sort().join() }; };
  const steps = 16, seen = Array.from({ length: steps + 1 }, (_, k) => look(axis.min + ((axis.max - axis.min) * k) / steps)); if (seen.every((s) => s.key === seen[0].key)) return null;
  const out: Stretch[] = []; let from = axis.min;
  const same = (a: (typeof seen)[0], b: (typeof seen)[0]) => (a.load && alarmOf(a.load)) === (b.load && alarmOf(b.load)) && a.load?.ids[0] === b.load?.ids[0], end = (to: number, s: (typeof seen)[0]) => { out.push({ from, to, alarm: s.load ? alarmOf(s.load) : null, ...(s.load ? { load: s.load } : {}) }); from = to; };
  for (let k = 1; k <= steps; k++) { let a = seen[k - 1], b = seen[k]; if (same(a, b)) continue; const was = a; while (b.v - a.v > (axis.kind === "slide" ? 1 : 0.1)) { const m = look((a.v + b.v) / 2); if (same(m, was)) a = m; else b = m; } end(b.v, was); }
  end(axis.max, seen[steps]); return out;
}

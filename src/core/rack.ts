// Racks: Gehäuse mit 19-Zoll-Schienen, Einbau im Raster der Höheneinheiten, Prüfung auf Kollisionen. Ohne Browser nutzbar.
// Die Lage eines Teils im Raum ist die einzige Angabe. HE und Seite werden daraus gerechnet, gespeichert wird beides nicht.
import { Box3, Quaternion, Vector3 } from "three";
import { wired } from "./panel.ts";
import { extent, type Bay, type Item, type Part, type Vec3 } from "./plan.ts";

export const HE = 44.45, FRONT = 482.6;
/** Stärke der Frontplatte vor der Schiene und Boden einer Rackwanne */
const PLATE = 3;
/** Einbautiefe eines Steckerfelds samt Kabel, wie in der Rack-Manufaktur */
const PLUGS = 80;
export const FLOOR = 2;
export type Side = "vorn" | "hinten";
export interface Slot { item: Item; part: Part; case: Item; side: Side; /** Unterkante in HE ab Unterkante der Öffnung */ u: number; he: number }
interface Pose { pos: Vec3; rot: [number, number, number, number] }
type Parts = Record<string, Part>;

const v = (a: Vec3) => new Vector3(...a), q = (i: Pose) => new Quaternion(...i.rot), HALF = new Quaternion(0, 1, 0, 0);
const mm = (x: number) => Math.round(x * 100) / 100 + 0, half = (x: number) => Math.round(x * 2) / 2;
const pose = (c: Item, at: Vector3, r: Quaternion): Pose => ({ pos: at.applyQuaternion(q(c)).add(v(c.pos)).toArray().map(mm) as Vec3, rot: q(c).multiply(r).normalize().toArray().map((x) => Math.round(x * 1e6) / 1e6 + 0) as Pose["rot"] });

/** Höheneinheiten eines Einbauteils, null für alles, was nicht an die Rackschienen passt */
export const units = (p: Part): number | null => (!p.bay && p.origin === "bottom" && Math.abs(p.size[0] - FRONT) < 0.5 ? Math.max(0.5, half((p.size[1] + 0.8) / HE)) : null);
/** Eine Blende mit Steckern braucht Tiefe und passt nicht vor eine Wanne */
const cover = (p: Part) => p.rack?.role === "blende" || (p.make?.kind === "blende" && !wired(p)), tray = (p: Part) => p.rack?.role === "wanne";
/** Worin Geräte stehen: Wanne oder Schublade */
export const holder = (p?: Part) => p?.rack?.role === "wanne" || p?.rack?.role === "schublade";
/** Weg, um den eine Schublade offen steht */
const open = (t: Item, p?: Part) => (p?.rack?.role === "schublade" ? t.joints?.[p.motion?.[0]?.id ?? ""] ?? 0 : 0);
/** Vorderkante der Frontplatte vor der Schiene, Tiefe dahinter */
export const face = (p: Part) => Math.min(PLATE, p.size[2]), deep = (p: Part) => (cover(p) ? 0 : p.make?.kind === "blende" ? PLUGS : p.size[2] - face(p));
/** Eine Blende darf vor einer Rackwanne liegen */
const stacked = (a: Part, b: Part) => (cover(a) && tray(b)) || (cover(b) && tray(a));

/** Abstand der hinteren Schiene ab der vorderen, null ohne hintere Schiene */
export function railOf(c: Item, b: Bay): number | null {
  if (b.rear === "keine" || c.rail === 0) return null;
  return c.rail ?? (b.rear === "serie" ? defaultRail(b) : null);
}
export const defaultRail = (b: Bay) => b.max ?? Math.max(50, b.use - 25);

export const cases = (items: Item[], parts: Parts) => items.filter((i) => parts[i.part]?.bay);
/** Wo ein Teil im Gehäuse sitzt */
export function slotIn(i: Item, c: Item, parts: Parts): Slot | null {
  const part = parts[i.part], he = part && units(part), b = parts[c.part].bay!; if (!he) return null;
  const back = q(c).invert(), p = v(i.pos).sub(v(c.pos)).applyQuaternion(back), r = back.multiply(q(i)), rail = railOf(c, b);
  const side: Side | null = Math.abs(r.w) > 0.9999 ? "vorn" : Math.abs(r.y) > 0.9999 ? "hinten" : null; if (!side || Math.abs(p.x) > 2) return null;
  const f = face(part) - part.size[2] / 2, z = side === "vorn" ? f : rail === null ? null : -rail - f;
  if (z === null ? p.z > 0 || p.z < -b.use - 400 : Math.abs(p.z - z) > 3) return null;
  const u = Math.round((p.y / HE) * 100) / 100;
  return u < -he || u > b.he ? null : { item: i, part, case: c, side, u: Math.abs(u - half(u)) < 0.02 ? half(u) : u, he };
}
export function slotOf(i: Item, items: Item[], parts: Parts): Slot | null { for (const c of cases(items, parts)) { const s = slotIn(i, c, parts); if (s) return s; } return null; }
/** Alles, was in einem Gehäuse sitzt, von oben nach unten */
export const slots = (c: Item, items: Item[], parts: Parts): Slot[] => items.flatMap((i) => slotIn(i, c, parts) ?? []).sort((a, b) => b.u + b.he - a.u - a.he || (a.side === b.side ? 0 : a.side === "vorn" ? -1 : 1));
/** Lage für einen Platz im Gehäuse. Ohne hintere Schiene gibt es hinten keinen Platz */
export function seat(p: Part, c: Item, parts: Parts, side: Side, u: number): Pose | null {
  const rail = railOf(c, parts[c.part].bay!), f = face(p) - p.size[2] / 2; if (side === "hinten" && rail === null) return null;
  return pose(c, new Vector3(0, u * HE, side === "vorn" ? f : -rail! - f), side === "vorn" ? new Quaternion() : HALF.clone());
}
/** Beschriftung, wie am Gehäuse gezählt wird: HE 1 ist oben */
export const number = (s: Pick<Slot, "u" | "he">, total: number) => Math.round((total - s.u - s.he + 1) * 100) / 100;

const hits = (a: { u: number; he: number }, b: { u: number; he: number }) => a.u < b.u + b.he - 0.01 && b.u < a.u + a.he - 0.01;
const free = (p: Part, side: Side, u: number, taken: Slot[]) => !taken.some((s) => s.side === side && hits(s, { u, he: units(p)! }) && !stacked(p, s.part));
/** Nächster freier Platz von oben. Zuerst zählt, wo auch zur Gegenseite Platz bleibt. Vor eine Wanne kommt eine Blende von selbst nur, wenn sonst nichts frei ist */
export function nextSlot(p: Part, c: Item, items: Item[], parts: Parts, side: Side = "vorn"): Pose | null {
  const he = units(p), taken = slots(c, items, parts), total = parts[c.part].bay!.he, rail = railOf(c, parts[c.part].bay!); if (!he) return null;
  const clear = (u: number) => rail === null || !taken.some((s) => s.side !== side && hits(s, { u, he }) && deep(s.part) + deep(p) > rail);
  for (const [strict, any] of [[true, false], [false, false], [true, true], [false, true]]) for (let u = total - he; u >= 0; u -= 0.5) if ((any || clear(u)) && (strict ? !taken.some((s) => s.side === side && hits(s, { u, he })) : free(p, side, u, taken))) return seat(p, c, parts, side, u);
  return null;
}
/** Platz an einer bestimmten HE: Oberkante bündig mit dieser HE, sonst so nah wie möglich, aber immer über dieser HE. null: dort passt es nicht */
export function placeAt(p: Part, c: Item, items: Item[], parts: Parts, at: Berth): Pose | null {
  const he = units(p), total = parts[c.part].bay!.he, taken = slots(c, items, parts); if (!he) return null;
  const top = at.u + at.he - he, tries = Array.from({ length: Math.round(Math.abs(he - at.he) * 2) + 1 }, (_, k) => top + (k / 2) * Math.sign(at.u - top));
  for (const strict of [true, false]) for (const u of tries) if (u >= -0.01 && u + he <= total + 0.01 && (strict ? !taken.some((s) => s.side === at.side && hits(s, { u, he })) : free(p, at.side, u, taken))) return seat(p, c, parts, at.side, u);
  return null;
}
/** Eine HE einer Rackseite, belegt oder frei. `u` zählt ab Unterkante der Öffnung */
export interface Berth { side: Side; u: number; he: number; taken?: Slot }
/** Was an dieser Höhe (mm ab Unterkante der Öffnung) sitzt: das Einbauteil in voller Höhe, sonst die freie HE oder ihr freier Rest */
export function berthAt(c: Item, items: Item[], parts: Parts, side: Side, y: number): Berth | null {
  const total = parts[c.part].bay!.he, k = y / HE; if (k < 0 || k >= total) return null;
  const all = slots(c, items, parts).filter((s) => s.side === side), on = all.filter((s) => k >= s.u && k < s.u + s.he).sort((a, b) => +cover(b.part) - +cover(a.part))[0];
  if (on) return { side, u: on.u, he: on.he, taken: on };
  const top = total - Math.floor(total - k), u = Math.max(0, top - 1, ...all.filter((s) => s.u + s.he <= k).map((s) => s.u + s.he)), end = Math.min(top, ...all.filter((s) => s.u > k).map((s) => s.u));
  return { side, u, he: Math.round((end - u) * 100) / 100 };
}
/** Passende Plätze für ein gezogenes Teil */
export function places(i: Item, c: Item, fixed: Item[], parts: Parts, side: Side): { pose: Pose; u: number }[] {
  const p = parts[i.part], he = units(p), taken = slots(c, fixed, parts), out: { pose: Pose; u: number }[] = []; if (!he) return out;
  for (let u = 0; u <= parts[c.part].bay!.he - he; u += 0.5) { const s = free(p, side, u, taken) && seat(p, c, parts, side, u); if (s) out.push({ pose: s, u }); }
  return out;
}
/** Zeigt die Vorderseite des Teils zur Rückseite des Gehäuses? */
export const reversed = (i: Item, c: Item) => new Vector3(0, 0, 1).applyQuaternion(q(c).invert().multiply(q(i))).z < 0;

// ---------- Rackwannen: Geräte mit eigener Breite stehen darauf ----------
/** Grundfläche eines Teils, gesehen von der Wanne */
function foot(i: Item, t: Item, parts: Parts): Box3 {
  const e = extent(parts[i.part]), back = q(t).invert(), r = back.clone().multiply(q(i)), p = v(i.pos).sub(v(t.pos)).applyQuaternion(back), b = new Box3(); p.z -= open(t, parts[t.part]);
  for (let k = 0; k < 8; k++) b.expandByPoint(new Vector3(k & 1 ? e.max[0] : e.min[0], k & 2 ? e.max[1] : e.min[1], k & 4 ? e.max[2] : e.min[2]).applyQuaternion(r).add(p));
  return b;
}
const rider = (p: Part) => !!p && !p.bay && !units(p) && p.origin === "bottom" && p.size[0] < FRONT;
export function onTray(i: Item, t: Item, parts: Parts): boolean {
  const p = parts[t.part]; if (!p || !holder(p) || !rider(parts[i.part])) return false;
  const b = foot(i, t, parts), w = FRONT / 2, d = p.size[2] / 2, c = b.getCenter(new Vector3());
  return Math.abs(b.min.y - FLOOR) < 3 && Math.abs(c.x) < w && b.max.z > -d && b.min.z < d;
}
/** Platz auf der Wanne: bündig vorn, seitlich dort, wo gezogen wird, sonst am nächsten freien Rand */
export function trayPlace(i: Item, t: Item, fixed: Item[], parts: Parts, x?: number): Pose | null {
  const p = parts[t.part]; if (!holder(p) || t.drawer?.inlay || !rider(parts[i.part])) return null;
  const inner = (p.rack!.inner ?? 440) / 2, b = foot(i, t, parts), w = (b.max.x - b.min.x) / 2, lift = b.min.y, front = p.size[2] / 2 - face(p), now = v(i.pos).sub(v(t.pos)).applyQuaternion(q(t).invert()), mid = (b.min.x + b.max.x) / 2;
  if (w > inner + 0.5 || b.max.y - b.min.y > (p.rack!.high ?? Infinity) || b.max.z - b.min.z > (p.rack!.deep ?? Infinity)) return null;
  const others = fixed.filter((o) => o.id !== i.id && onTray(o, t, parts)).map((o) => foot(o, t, parts)), limit = (k: number) => Math.max(w - inner, Math.min(inner - w, k)), want = limit(x ?? mid);
  const ok = (k: number) => !others.some((o) => k - w < o.max.x - 0.1 && k + w > o.min.x + 0.1);
  const at = [want, ...others.flatMap((o) => [o.max.x + w, o.min.x - w])].filter((k) => Math.abs(k - limit(k)) < 0.1 && ok(k)).sort((a, c) => Math.abs(a - want) - Math.abs(c - want))[0];
  if (at === undefined) return null;
  return pose(t, new Vector3(now.x + at - mid, now.y - lift + FLOOR, now.z + front - b.max.z), q(t).invert().multiply(q(i)));
}

/** Steht ein Gerät frei im Gehäuse, ohne Rackwanne? */
export function loose(i: Item, c: Item, parts: Parts): boolean {
  if (i.id === c.id || !rider(parts[i.part])) return false;
  const b = parts[c.part].bay!, m = foot(i, c, parts).getCenter(new Vector3()); return Math.abs(m.x) < FRONT / 2 && m.y > 0 && m.y < b.he * HE && m.z < 0 && m.z > -b.use;
}
/** Was mitgeht, wenn sich diese Teile bewegen: der Inhalt eines Gehäuses, die Geräte auf einer Wanne */
export function cargo(ids: Iterable<string>, items: Item[], parts: Parts): Item[] {
  const on = new Set(ids), out: Item[] = [], take = (i: Item) => { on.add(i.id); out.push(i); };
  for (const c of cases(items, parts)) if (on.has(c.id)) for (const s of slots(c, items, parts)) if (!on.has(s.item.id)) take(s.item);
  for (const t of items) if (on.has(t.id) && holder(parts[t.part])) for (const i of items) if (!on.has(i.id) && onTray(i, t, parts)) take(i);
  for (const c of cases(items, parts)) if (on.has(c.id)) for (const i of items) if (!on.has(i.id) && loose(i, c, parts)) take(i);
  return out;
}
/** Setzt ein Teil an eine neue Lage und nimmt mit, was darauf steht */
function carry(i: Item, to: Pose, on: Item[]): void {
  const from = v(i.pos), turn = new Quaternion(...to.rot).multiply(q(i).invert());
  for (const k of on) { k.pos = v(k.pos).sub(from).applyQuaternion(turn).add(v(to.pos)).toArray().map(mm) as Vec3; k.rot = turn.clone().multiply(q(k)).normalize().toArray().map((x) => Math.round(x * 1e6) / 1e6 + 0) as Item["rot"]; }
  Object.assign(i, to);
}
/** Ändert das Gehäuse. Alles darin behält Seite und Höhe, gezählt von oben */
function refit(c: Item, items: Item[], parts: Parts, change: () => void): void {
  const all = slots(c, items, parts).map((s) => ({ s, on: cargo([s.item.id], items, parts) })), total = parts[c.part].bay!.he, was = v(c.pos);
  const riding = new Set(all.flatMap((x) => x.on.map((i) => i.id))), floor = items.filter((i) => !riding.has(i.id) && loose(i, c, parts));
  change(); const lift = parts[c.part].bay!.he - total;
  for (const i of floor) i.pos = v(i.pos).add(v(c.pos)).sub(was).toArray().map(mm) as Vec3;
  for (const { s, on } of all) { const p = seat(s.part, c, parts, s.side, s.u + lift); if (p) carry(s.item, p, on); }
}
/** Verstellt die hintere Schiene (0 = ausgebaut) */
export const setRail = (c: Item, rail: number, items: Item[], parts: Parts) => refit(c, items, parts, () => { c.rail = rail; });
/** Anderes Gehäuse oder andere Bauhöhe. Die Unterkante bleibt, wo sie ist */
export function swapCase(c: Item, to: Part, items: Item[], parts: Parts): void {
  refit(c, items, parts, () => {
    const low = extent(parts[c.part]).min[1], same = c.part.replace(/\+rb$/, "") === to.id.replace(/\+rb$/, ""), had = railOf(c, parts[c.part].bay!); parts[to.id] ??= structuredClone(to); c.part = to.id;
    c.pos = v(c.pos).add(new Vector3(0, low - extent(to).min[1], 0).applyQuaternion(q(c))).toArray().map(mm) as Vec3;
    if (!to.bay!.lids && to.bay!.body?.style !== "qsd") delete c.lids; if (same) return;
    delete c.rail; if (had !== null && to.bay!.rear === "optional") c.rail = defaultRail(to.bay!);
  });
}
/** Dasselbe Gehäuse auf seinem Rollenbrett. Es steht dann höher, der Einbauraum bleibt gleich */
export function withDolly(p: Part): Part {
  const d = p.bay?.body?.dolly; if (!d || !p.box || p.bay!.dolly) return p;
  const low = -p.bay!.body!.pad - 4 - d.h, min: Vec3 = [Math.min(p.box.min[0], -d.w / 2), low, p.box.min[2]], max: Vec3 = [Math.max(p.box.max[0], d.w / 2), p.box.max[1], p.box.max[2]];
  return { ...p, id: `${p.id}+rb`, name: `${p.name}, auf Rollenbrett`, size: max.map((x, k) => Math.round((x - min[k]) * 10) / 10) as Vec3, box: { min, max }, bay: { ...p.bay!, dolly: true } };
}
const CUT = /\+t\d+$/;
/** Artikel hinter einem Teil: ohne Rollenbrett und Kürzung */
export const plainId = (id: string) => id.replace(/\+(rb|t\d+)$/, "");
/** Lässt sich diese Wanne kürzen? Nur einfache Rackwannen, keine Rasterböden und Einbausätze */
export const cuttable = (p: Part) => tray(p) && /^(tray\d|shelf_thon)/.test(p.id);
export const isCut = (p: Part) => CUT.test(p.id);
/** Dieselbe Wanne, auf `depth` mm gekürzt. Ab der vollen Tiefe bleibt sie, wie sie ist */
export function shorten(full: Part, depth: number): Part {
  const d = Math.round(Math.max(80, depth)); if (!cuttable(full) || isCut(full) || d >= full.size[2]) return full; const m = full.model;
  return { ...full, id: `${full.id}+t${d}`, name: `${full.name}, gekürzt auf ${d} mm`, size: [full.size[0], full.size[1], d], ...(m && "kit" in m ? { model: { kit: { ...m.kit, cutLen: d } } } : {}) };
}
/** Tauscht ein eingebautes Teil, vorn bleibt es bündig und die Geräte darauf bleiben stehen */
export function replace(s: Slot, to: Part, parts: Parts): void { parts[to.id] ??= structuredClone(to); Object.assign(s.item, seat(to, s.case, parts, s.side, s.u), { part: to.id }); }
/** Schiebt alles auf dieser Seite lückenlos nach oben. Was sich eine HE teilt (Blende vor Wanne), bleibt zusammen */
export function closeGaps(c: Item, side: Side, items: Item[], parts: Parts): void {
  let top = parts[c.part].bay!.he, low = Infinity, by = 0;
  for (const s of slots(c, items, parts).filter((x) => x.side === side)) { const end = s.u + s.he; if (end <= low + 0.01) { by = top - end; low = Infinity; } low = Math.min(low, s.u); top = Math.min(top, s.u + by); if (Math.abs(by) > 0.001) moveTo(s, side, Math.round((s.u + by) * 1e4) / 1e4, items, parts); }
}
/** Setzt ein eingebautes Teil auf eine andere Höhe oder Seite. Fehlt die hintere Schiene, kommt sie dazu. false: geht hier nicht */
export function moveTo(s: Slot, side: Side, u: number, items: Item[], parts: Parts): boolean {
  const b = parts[s.case.part].bay!; if (side === "hinten" && railOf(s.case, b) === null) { if (b.rear === "keine") return false; s.case.rail = defaultRail(b); }
  carry(s.item, seat(s.part, s.case, parts, side, u)!, cargo([s.item.id], items, parts)); return true;
}
/** Nächster freier Platz über (`up`) oder unter dem jetzigen */
export function stepTo(s: Slot, up: boolean, by: number, items: Item[], parts: Parts): number | null {
  const taken = slots(s.case, items, parts).filter((x) => x.item.id !== s.item.id), total = parts[s.case.part].bay!.he;
  for (let u = half(s.u + (up ? by : -by)); u >= 0 && u <= total - s.he; u += up ? 0.5 : -0.5) if (free(s.part, s.side, u, taken)) return u;
  return null;
}

export interface Problem { text: string; ids: string[] }
const n = (x: number) => x.toLocaleString("de", { maximumFractionDigits: 1 });
/** Was am Rack nicht passt, in Worten */
export function rackProblems(c: Item, items: Item[], parts: Parts): Problem[] {
  const b = parts[c.part].bay!, rail = railOf(c, b), all = slots(c, items, parts), out: Problem[] = [], add = (text: string, ...ids: string[]) => out.push({ text, ids });
  if (rail !== null) {
    if ((b.min !== undefined && rail < b.min) || (b.max !== undefined && rail > b.max)) add(`Die hintere Schiene steht bei ${n(rail)} mm. Möglich sind ${b.min !== undefined && b.min !== b.max ? `${n(b.min)} bis ` : ""}${n(b.max ?? b.use)} mm.`, c.id);
    else if (rail > b.use) add(`Die hintere Schiene steht bei ${n(rail)} mm und damit hinter der nutzbaren Tiefe von ${n(b.use)} mm.`, c.id);
  }
  for (const s of all) {
    const name = `„${s.part.name}“`, d = deep(s.part), id = s.item.id;
    if (s.u < -0.01 || s.u + s.he > b.he + 0.01) add(`${name} ragt ${s.u < 0 ? "unten" : "oben"} über die ${n(b.he)} HE hinaus.`, id);
    if (!b.free && Math.abs(s.u - half(s.u)) > 0.01) add(`${name} sitzt nicht im Lochraster dieses Gehäuses (halbe HE).`, id);
    if (s.side === "vorn" && d > b.use) add(`${name} ist ${n(d)} mm tief, nutzbar sind ${n(b.use)} mm.`, id);
    if (s.side === "hinten" && rail === null) add(`${name} ist hinten eingebaut, das Gehäuse hat aber keine hintere Schiene.`, id);
    else if (s.side === "hinten" && d > rail!) add(`${name} ist ${n(d)} mm tief und stößt an die vordere Schiene (Abstand ${n(rail!)} mm).`, id);
  }
  all.forEach((a, k) => { for (const o of all.slice(k + 1)) {
    if (!hits(a, o) || stacked(a.part, o.part) && a.side === o.side) continue;
    if (a.side === o.side) add(`„${a.part.name}“ und „${o.part.name}“ belegen ${a.side} dieselben HE.`, a.item.id, o.item.id);
    else if (rail !== null) { const over = deep(a.part) + deep(o.part) - rail; if (over > 0) add(`„${a.part.name}“ und „${o.part.name}“ stoßen im Rack zusammen, es fehlen ${n(Math.ceil(over))} mm.`, a.item.id, o.item.id); }
  } });
  // Geräte in Schubladen: nicht ineinander, nicht größer als der Kasten, nicht mitten im Schaumstoff
  for (const t of all) if (t.part.rack?.role === "schublade") {
    const on = items.filter((i) => onTray(i, t.item, parts)), k = t.part.rack, front = t.part.size[2] / 2 - face(t.part); if (on.length && t.item.drawer?.inlay) add(`In „${t.part.name}“ liegt eine Einlage, für Geräte ist kein Platz.`, t.item.id, ...on.map((i) => i.id));
    on.forEach((i, m) => {
      const box = foot(i, t.item, parts), name = `„${parts[i.part].name}“`;
      if (box.min.x < -(k.inner ?? 400) / 2 - 1 || box.max.x > (k.inner ?? 400) / 2 + 1 || front - box.min.z > (k.deep ?? Infinity) + 1 || box.max.z > front + 1 || box.max.y - box.min.y > (k.high ?? Infinity)) add(`${name} passt nicht in „${t.part.name}“.`, i.id);
      for (const o of on.slice(m + 1)) if (box.clone().expandByScalar(-0.5).intersectsBox(foot(o, t.item, parts).expandByScalar(-0.5))) add(`${name} und „${parts[o.part].name}“ überlappen in der Schublade.`, i.id, o.id);
    });
  }
  // Geräte auf Wannen: nicht ineinander, nicht ins nächste Einbauteil
  for (const t of all) if (tray(t.part)) {
    const on = items.filter((i) => onTray(i, t.item, parts)), inner = (t.part.rack!.inner ?? 440) / 2;
    on.forEach((i, k) => {
      const box = foot(i, t.item, parts), name = `„${parts[i.part].name}“`;
      if (box.min.x < -inner - 1 || box.max.x > inner + 1) add(`${name} ist breiter als der Platz auf „${t.part.name}“.`, i.id);
      for (const o of on.slice(k + 1)) if (box.clone().expandByScalar(-0.5).intersectsBox(foot(o, t.item, parts).expandByScalar(-0.5))) add(`${name} und „${parts[o.part].name}“ überlappen auf der Wanne.`, i.id, o.id);
      const top = t.u + box.max.y / HE, back = t.part.size[2] / 2 - face(t.part) - box.min.z;
      if (top > b.he + 0.02) add(`${name} ragt oben über die ${n(b.he)} HE hinaus.`, i.id);
      if (back > b.use) add(`${name} reicht ${n(back)} mm tief, nutzbar sind ${n(b.use)} mm.`, i.id);
      for (const s of all) if (s !== t && s.u < top - 0.02 && s.u + s.he > t.u + 0.01) {
        if (s.side === t.side ? s.u >= t.u + t.he - 0.01 : rail !== null && back + deep(s.part) > rail) add(`${name} auf „${t.part.name}“ stößt an „${s.part.name}“.`, i.id, s.item.id);
      }
    });
  }
  return out;
}
/** Freie HE je Seite */
export function room(c: Item, items: Item[], parts: Parts): Record<Side, number> {
  const all = slots(c, items, parts), total = parts[c.part].bay!.he, count = (side: Side) => { let k = 0; for (let u = 0; u < total; u += 0.5) if (!all.some((s) => s.side === side && hits(s, { u, he: 0.5 }))) k += 0.5; return k; };
  return { vorn: count("vorn"), hinten: railOf(c, parts[c.part].bay!) === null ? 0 : count("hinten") };
}

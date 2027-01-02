// Räume der Location: Der Raum ist ein eigener Plan mit Maßen, Flugpunkten und vorhandenen Traversen. Er liegt in StageCraft (docs/stagecraft.md)
// oder in einer Location im Ordner „Locations“, aus der sich alle Projekte bedienen (docs/bausteine.md).
import { slim } from "./build.ts";
import { stamp } from "./filing.ts";
import { addRoom, grow, placed, type Room } from "./rooms.ts";
import { emptyPlan, type Item, type Plan, type Vec3 } from "./plan.ts";

/** Eintrag aus `vision-rooms`, bei einer lokalen Location aus `roomsOf` */
export interface Place { id: string; name: string; modelFileId: string | null; rev: number; updatedAt: string | null; updatedBy?: string | null; data?: unknown }
/** Schlüssel eines 3D-Modells, das in StageCraft liegt. Es steckt nicht im Plan, sonst wäre der schnell zu groß */
const REMOTE = "sc_";
export const remote = (model: string): string => REMOTE + model;
export const isRemote = (file: string): boolean => file.startsWith(REMOTE);

const shift = (i: Item, d: Vec3): Item => ({ ...i, pos: i.pos.map((x, k) => x + d[k]) as Vec3, ...(i.aim ? { aim: i.aim.map((x, k) => x + d[k]) as Vec3 } : {}) });
/** Was die Venue in diesem Raum mitbringt, in allen Varianten */
export const fixtures = (plan: Plan, id: string): Item[] => { const at = placed(plan, plan.items); return plan.items.filter((i) => i.house && at.get(i.id) === id); };

/** Der Raum als eigener Plan: Mitte seines Bodens im Ursprung, nur was zur Venue gehört. Geplantes bleibt draußen */
export function extract(plan: Plan, r: Room): Plan {
  const own = fixtures(plan, r.id), ids = new Set(own.map((i) => i.id)), back = r.pos.map((x) => -x) as Vec3, { source: _, ...room } = structuredClone(r);
  const items = own.map((i) => { const { group, asm, option, twin, patch, locked, article, ...rest } = structuredClone(shift(i, back)), links = rest.links?.filter((l) => ids.has(l.to)); delete rest.links; return links?.length ? { ...rest, links } : rest; });
  const doc: Plan = { ...emptyPlan(r.name), id: `raum-${r.source?.ref ?? r.id}`, room: { width: r.width, depth: r.depth, height: r.height }, rooms: [{ ...room, pos: [0, 0, 0] }], items, parts: structuredClone(Object.fromEntries(items.map((i) => [i.part, plan.parts[i.part]]))) };
  if (r.shell && plan.files?.[r.shell.file]) doc.files = { [r.shell.file]: plan.files[r.shell.file] };
  return slim(doc);
}

/** Setzt den Raum einer Location in den Plan oder bringt ihn auf den neuen Stand. Was an den Flugpunkten hängt, bleibt daran */
export function bringRoom(plan: Plan, place: Place, doc: Plan | null, at?: Vec3): Room {
  const from = doc?.rooms?.[0], old = plan.rooms?.find((r) => r.source?.ref === place.id), first = !plan.rooms?.length && !plan.items.length;
  const had = old ? fixtures(plan, old.id) : [], area = { ...plan.room }, r = old ?? addRoom(plan, place.name);
  r.name = place.name; r.source = { kind: "venue", ref: place.id, rev: place.rev, ...(place.modelFileId ? { model: place.modelFileId } : {}) };
  if (from) { r.width = from.width; r.depth = from.depth; r.height = from.height; if (from.shell) r.shell = structuredClone(from.shell); else delete r.shell; }
  if (!old && at) { r.pos = [...at]; plan.room = area; }
  if (first) plan.room = { width: r.width, depth: r.depth, height: r.height };
  else if (!old && !at && plan.rooms!.length > 1) r.pos[0] = Math.round(Math.max(...plan.rooms!.filter((x) => x !== r).map((x) => x.pos[0] + x.width / 2)) + 500 + r.width / 2);
  if (doc) {
    if (doc.files) plan.files = { ...plan.files, ...doc.files };
    const news = doc.items.map((i) => shift(structuredClone(i), r.pos)), keep = new Set(news.map((i) => i.id)), gone = new Set(had.filter((i) => !keep.has(i.id)).map((i) => i.id));
    plan.items = plan.items.filter((i) => !gone.has(i.id));
    for (const i of news) {
      plan.parts[i.part] ??= structuredClone(doc.parts[i.part]); i.house = true; const now = plan.items.findIndex((x) => x.id === i.id);
      if (now < 0) plan.items.push(i); else plan.items[now] = { ...plan.items[now], part: i.part, pos: i.pos, rot: i.rot };
    }
  }
  grow(plan); return r;
}
/** Ob an der Location inzwischen ein anderer Stand liegt */
export const stale = (r: Room, p: Place): boolean => (r.source?.rev ?? 0) !== p.rev || (r.source?.model ?? null) !== p.modelFileId;

// ---------- Lokale Location: eine Datei im Ordner „Locations“ ----------
const LOCAL = "lokal:", WHOLE = "flaeche";
export const isLocal = (r: Room): boolean => !!r.source?.ref.startsWith(LOCAL);
export const refOf = (loc: string, room: string): string => `${LOCAL}${loc}/${room}`;
/** Kennungen von Location und Raum, auf die ein Raum im Projekt verweist */
export const linkOf = (r: Room): { loc: string; room: string } | null => { const m = isLocal(r) ? r.source!.ref.slice(LOCAL.length).split("/") : []; return m.length === 2 ? { loc: m[0], room: m[1] } : null; };
/** Fassung eines Raums als Zahl aus seinem Inhalt. Das 3D-Modell zählt über seine Prüfsumme */
function print(doc: Plan): number { const { files: _, ...rest } = doc, s = stamp(rest); let n = 7; for (let i = 0; i < s.length; i++) n = (Math.imul(n, 31) + s.charCodeAt(i)) | 0; return (n >>> 0) + 1; }
export interface Stock { place: Place; doc: Plan; pos: Vec3 }
const known = new WeakMap<Plan, Stock[]>();
/** Alle Räume einer Location, wie sie in ein Projekt kommen. Ohne angelegte Räume ist die Gesamtfläche der Raum. `loc` darf sich danach nicht mehr ändern */
export function roomsOf(loc: Plan): Stock[] {
  const had = known.get(loc); if (had) return had;
  const whole: Plan = loc.rooms?.length ? loc : { ...loc, rooms: [{ id: WHOLE, name: loc.name, pos: [0, 0, 0], width: loc.room.width, depth: loc.room.depth, height: loc.room.height }] };
  const out = whole.rooms!.map((r): Stock => { const doc = extract(whole, { ...r, source: undefined }); return { place: { id: refOf(loc.id, r.id), name: r.name, modelFileId: null, rev: print(doc), updatedAt: loc.updated }, doc, pos: [...r.pos] }; });
  known.set(loc, out); return out;
}
/** Setzt alle Räume, die noch fehlen, in derselben Lage zueinander, und bringt vorhandene auf den neuen Stand. Stehen schon andere Räume da, kommt die Location rechts daneben */
export function bringAll(plan: Plan, loc: Plan): Room[] {
  const list = roomsOf(loc), there = (s: Stock) => plan.rooms?.find((r) => r.source?.ref === s.place.id), first = !plan.rooms?.length && !plan.items.length, anchor = list.find(there), others = plan.rooms ?? [];
  const d: Vec3 = anchor ? there(anchor)!.pos.map((x, k) => x - anchor.pos[k]) as Vec3 : [others.length ? Math.round(Math.max(...others.map((r) => r.pos[0] + r.width / 2)) + 500 - Math.min(...list.map((s) => s.pos[0] - s.doc.room.width / 2))) : 0, 0, 0];
  const out = list.map((s) => { const r = there(s); return r && !stale(r, s.place) ? r : bringRoom(plan, s.place, s.doc, s.pos.map((x, k) => x + d[k]) as Vec3); });
  if (first) { plan.room = { width: loc.room.width, depth: loc.room.depth, height: loc.room.height }; grow(plan); } return out;
}
/** Legt aus den Räumen eines Projekts, die noch zu keiner Location gehören, eine neue an. Die Räume im Projekt verweisen danach darauf */
export function toLocation(plan: Plan, name: string): Plan {
  const loc: Plan = { ...emptyPlan(name), venue: true }, rooms = plan.rooms!.filter((r) => !r.source), made = rooms.map((r) => bringRoom(loc, { id: r.id, name: r.name, modelFileId: null, rev: 0, updatedAt: null }, extract(plan, r), r.pos));
  for (const r of made) delete r.source; const l = roomsOf(loc); rooms.forEach((r, k) => { r.source = { kind: "venue", ref: l[k].place.id, rev: l[k].place.rev }; }); return loc;
}
/** Der Raum steht mit diesem Stand in der Location: liefert die geänderte Location und gibt dem Raum im Projekt ihre Fassung. Was dort inzwischen geändert wurde, geht nicht verloren */
export function keepIn(loc: Plan, plan: Plan, r: Room): Plan {
  const to = linkOf(r), was = roomsOf(loc).find((s) => s.place.id === r.source?.ref); if (!to || to.loc !== loc.id || !was) throw new Error(`Diesen Raum gibt es in „${loc.name}“ nicht mehr.`);
  if (stale(r, was.place)) throw new Error(`Der Raum wurde in „${loc.name}“ inzwischen geändert. Unter „Locations“ steht der neue Stand bereit, gespeichert wurde nichts.`);
  const next = structuredClone(loc); next.rooms ??= []; if (!next.rooms.length) next.rooms.push({ ...was.doc.rooms![0], pos: [0, 0, 0] });
  const t = next.rooms.find((x) => x.id === to.room)!, source = t.source; t.source = { kind: "venue", ref: was.place.id };
  bringRoom(next, { ...was.place, name: r.name }, extract(plan, r)); if (source) t.source = source; else delete t.source;
  next.updated = new Date().toISOString(); const done = slim(next); r.source = { kind: "venue", ref: was.place.id, rev: roomsOf(done).find((s) => s.place.id === was.place.id)!.place.rev }; return done;
}

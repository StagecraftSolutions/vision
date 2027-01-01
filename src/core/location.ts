// Räume der Location aus StageCraft: Der Raum ist dort ein eigener Plan mit Maßen, Flugpunkten und vorhandenen Traversen. Beschreibung: docs/stagecraft.md
import { slim } from "./build.ts";
import { addRoom, grow, placed, type Room } from "./rooms.ts";
import { emptyPlan, type Item, type Plan, type Vec3 } from "./plan.ts";

/** Eintrag aus `vision-rooms` */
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
export function bringRoom(plan: Plan, place: Place, doc: Plan | null): Room {
  const from = doc?.rooms?.[0], old = plan.rooms?.find((r) => r.source?.ref === place.id), first = !plan.rooms?.length && !plan.items.length;
  const had = old ? fixtures(plan, old.id) : [], r = old ?? addRoom(plan, place.name);
  r.name = place.name; r.source = { kind: "venue", ref: place.id, rev: place.rev, ...(place.modelFileId ? { model: place.modelFileId } : {}) };
  if (from) { r.width = from.width; r.depth = from.depth; r.height = from.height; if (from.shell) r.shell = structuredClone(from.shell); else delete r.shell; }
  if (first) plan.room = { width: r.width, depth: r.depth, height: r.height };
  else if (!old && plan.rooms!.length > 1) r.pos[0] = Math.round(Math.max(...plan.rooms!.filter((x) => x !== r).map((x) => x.pos[0] + x.width / 2)) + 500 + r.width / 2);
  if (doc) {
    const news = doc.items.map((i) => shift(structuredClone(i), r.pos)), keep = new Set(news.map((i) => i.id)), gone = new Set(had.filter((i) => !keep.has(i.id)).map((i) => i.id));
    plan.items = plan.items.filter((i) => !gone.has(i.id));
    for (const i of news) {
      plan.parts[i.part] ??= structuredClone(doc.parts[i.part]); i.house = true; const now = plan.items.findIndex((x) => x.id === i.id);
      if (now < 0) plan.items.push(i); else plan.items[now] = { ...plan.items[now], part: i.part, pos: i.pos, rot: i.rot };
    }
  }
  grow(plan); return r;
}
/** Ob in StageCraft inzwischen ein anderer Stand liegt */
export const stale = (r: Room, p: Place): boolean => (r.source?.rev ?? 0) !== p.rev || (r.source?.model ?? null) !== p.modelFileId;

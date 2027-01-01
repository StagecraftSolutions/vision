// Räume in der Venue: `Plan.room` ist die Gesamtfläche, `Plan.rooms` sind die Räume darin. Was wo steht, ergibt sich aus der Lage.
import { Box3, Vector3 } from "three";
import { bounds } from "./build.ts";
import { chain } from "./groups.ts";
import { validShell, type Shell } from "./house.ts";
import { cargo } from "./rack.ts";
import { activeItems, newId, type Item, type Plan, type Vec3 } from "./plan.ts";

/** Raum mit Mitte der Bodenfläche in mm */
export interface Room { id: string; name: string; pos: Vec3; width: number; depth: number; height: number; /** Raum der Location in StageCraft: Kennung, Fassung und Datei des 3D-Modells (src/core/location.ts) */ source?: { kind: "venue"; ref: string; model?: string; rev?: number }; /** 3D-Modell aus einer Datei */ shell?: Shell }
/** Kennung für alles, was in keinem Raum steht */
export const NONE = "-";

export const validRooms = (l: unknown): boolean => Array.isArray(l) && new Set(l.map((r) => r?.id)).size === l.length && l.every((r: Room) => !!r && typeof r.id === "string" && !!r.id && r.id !== NONE && typeof r.name === "string" && Array.isArray(r.pos) && r.pos.length === 3 && [...r.pos, r.width, r.depth, r.height].every((x) => Number.isFinite(x)) && r.width > 0 && r.depth > 0 && r.height > 0 && (r.shell === undefined || validShell(r.shell)) && (r.source === undefined || (r.source?.kind === "venue" && typeof r.source.ref === "string" && [undefined, "string"].includes(r.source.model === undefined ? undefined : typeof r.source.model) && (r.source.rev === undefined || Number.isInteger(r.source.rev)))));
export const boxOf = (r: Room) => new Box3(new Vector3(r.pos[0] - r.width / 2, r.pos[1], r.pos[2] - r.depth / 2), new Vector3(r.pos[0] + r.width / 2, r.pos[1] + r.height, r.pos[2] + r.depth / 2));

/** Raum je Objekt. Baugruppen, Gruppen und der Inhalt von Racks bleiben zusammen, es zählt die Mitte des Ganzen. Bei Überschneidung gilt der kleinere Raum */
export function placed(plan: Plan, items: Item[] = activeItems(plan)): Map<string, string> {
  const out = new Map<string, string>(), rooms = [...(plan.rooms ?? [])].sort((a, b) => a.width * a.depth * a.height - b.width * b.depth * b.height).map((r) => ({ id: r.id, box: boxOf(r) }));
  const sets = new Map<string, Item[]>(); for (const i of items) { const k = i.group ? `g${chain(plan.groups, i.group).at(-1)}` : i.asm ? `a${i.asm.id}` : i.id; const s = sets.get(k); if (s) s.push(i); else sets.set(k, [i]); }
  const inside = new Set<string>();
  for (const set of sets.values()) if (set.length === 1 && plan.parts[set[0].part].bay) for (const c of cargo([set[0].id], items, plan.parts)) { if (!c.group && !c.asm) { set.push(c); inside.add(c.id); } }
  for (const set of sets.values()) {
    if (set.length === 1 && inside.has(set[0].id)) continue;
    const c = bounds(set, plan.parts).getCenter(new Vector3()), at = rooms.find((r) => r.box.containsPoint(c))?.id ?? NONE; for (const i of set) out.set(i.id, at);
  }
  return out;
}
/** Objekte eines Raums, in der gewählten Variante */
export function inside(plan: Plan, id: string): Item[] { const at = placed(plan); return activeItems(plan).filter((i) => at.get(i.id) === id); }

/** Neuer Raum. Der erste nimmt die ganze Fläche ein, weitere kommen rechts daneben, und die Gesamtfläche wächst mit */
export function addRoom(plan: Plan, name: string): Room {
  const list = (plan.rooms ??= []), { width, depth, height } = plan.room, last = list.at(-1);
  const r: Room = last ? { id: newId(), name, pos: [0, last.pos[1], last.pos[2]], width: 8000, depth: Math.min(last.depth, 8000), height: last.height } : { id: newId(), name, pos: [0, 0, 0], width, depth, height };
  if (last) r.pos[0] = Math.max(...list.map((x) => x.pos[0] + x.width / 2)) + 500 + r.width / 2;
  list.push(r); grow(plan); return r;
}
/** Die Gesamtfläche liegt mittig um den Ursprung und umfasst immer alle Räume */
export function grow(plan: Plan): void {
  for (const r of plan.rooms ?? []) { const b = boxOf(r), up = (x: number) => Math.ceil(x / 500) * 500;
    plan.room.width = Math.max(plan.room.width, up(2 * Math.max(-b.min.x, b.max.x))); plan.room.depth = Math.max(plan.room.depth, up(2 * Math.max(-b.min.z, b.max.z))); plan.room.height = Math.max(plan.room.height, up(b.max.y)); }
}
/** Verschiebt einen Raum samt Inhalt */
export function moveRoom(plan: Plan, r: Room, to: Vec3): void {
  const d = to.map((x, k) => x - r.pos[k]), at = everywhere(plan);
  for (const i of plan.items) if (at.get(i.id) === r.id) { i.pos = i.pos.map((x, k) => x + d[k]) as Vec3; if (i.aim) i.aim = i.aim.map((x, k) => x + d[k]) as Vec3; }
  r.pos = to; grow(plan);
}
/** Alle Varianten, auch die gerade nicht gewählten */
const everywhere = (plan: Plan) => placed(plan, plan.items);
/** Weg, der Neues in den offenen Raum bringt: mit der Mitte hinein und auf seinen Boden */
export function pull(plan: Plan, r: Room, items: Item[]): Vec3 {
  const b = bounds(items, plan.parts), box = boxOf(r), way = (k: "x" | "z") => { const lo = box.min[k] - b.min[k], hi = box.max[k] - b.max[k]; return lo > hi ? (lo + hi) / 2 : Math.min(Math.max(0, lo), hi); };
  return [Math.round(way("x")), Math.round(Math.max(0, r.pos[1] - b.min.y)), Math.round(way("z"))];
}

// Was die Venue mitbringt: Flugpunkte und Traversen, die schon da sind, und das 3D-Modell eines Raums. Beschreibung: docs/bausteine.md
import { newId, type Item, type Part, type Plan, type Vec3 } from "./plan.ts";
import type { Room } from "./rooms.ts";

/** 3D-Modell eines Raums: Datei in `Plan.files`, Ausdehnung in mm bei `unit` 1. `unit`: wie viele Meter eine Einheit der Datei ist */
export interface Shell { name: string; file: string; unit: number; box: { min: Vec3; max: Vec3 }; /** Wände undurchsichtig zeigen */ solid?: true }
export const UNITS: [number, string][] = [[1, "Meter"], [0.01, "Zentimeter"], [0.001, "Millimeter"]];
const vec = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x));
export const validShell = (s: Shell): boolean => !!s && typeof s.name === "string" && typeof s.file === "string" && Number.isFinite(s.unit) && s.unit > 0 && vec(s.box?.min) && vec(s.box?.max) && s.box.max.every((x, k) => x > s.box.min[k]);

/** GLB ist immer in Metern gemeint. Ein Raum über 400 m Kantenlänge wurde aber ohne Umrechnung geschrieben */
export function guessUnit(box: Shell["box"]): number { const far = Math.max(...box.max.map((x, k) => x - box.min[k])) / 1000; return far <= 400 ? 1 : far <= 20000 ? 0.01 : 0.001; }
/** Der Raum hat danach die Maße des Modells */
export function furnish(r: Room, shell: Shell): void {
  const [w, h, d] = shell.box.max.map((x, k) => Math.max(1, Math.round((x - shell.box.min[k]) * shell.unit)));
  r.shell = shell; r.width = w; r.height = h; r.depth = d;
}
/** Verschiebung des umgerechneten Modells: Mitte der Grundfläche auf die Mitte des Raums, Unterkante auf seinen Boden */
export const settleShell = (r: Room & { shell: Shell }): Vec3 => { const { min, max } = r.shell.box, u = r.shell.unit; return [r.pos[0] - ((min[0] + max[0]) / 2) * u, r.pos[1] - min[1] * u, r.pos[2] - ((min[2] + max[2]) / 2) * u]; };

const POINT = "venue_flugpunkt";
export const isPoint = (p: Part): boolean => p.id === POINT || p.id.startsWith(`${POINT}_`);
/** Flugpunkt mit Traglast laut Venue. Ohne Angabe bleibt sie offen und gilt nie als in Ordnung */
export function flyPoint(kg?: number): Part {
  return {
    id: kg ? `${POINT}_${kg}` : POINT, name: kg ? `Flugpunkt ${kg.toLocaleString("de")} kg` : "Flugpunkt, Traglast offen", layer: "traversen", size: [90, 76, 20], box: { min: [-45, -62, -10], max: [45, 14, 10] },
    docks: [{ id: "haken", system: "hang", origin: [0, -50, 0], axis: [0, -1, 0], up: [0, 0, 1], turns: 24 }], rails: [], model: { shape: "shackle" }, origin: "center", source: "eigen",
    info: "Gehört zur Venue", ...(kg ? { loadKg: kg, loadNote: "Eingetragener Wert der Venue, bitte den Nachweis dort anfordern" } : {}),
  };
}
/** Neuer Flugpunkt an der Decke, der nächste 1 m rechts vom letzten */
export function addPoint(plan: Plan, kg?: number, room?: Room): Item {
  const part = flyPoint(kg), top = room ? room.pos[1] + room.height : plan.room.height, [x, z] = room ? [room.pos[0], room.pos[2]] : [0, 0]; plan.parts[part.id] ??= part;
  let at = x; while (plan.items.some((i) => isPoint(plan.parts[i.part]) && Math.hypot(i.pos[0] - at, i.pos[1] - top + 20, i.pos[2] - z) < 500)) at += 1000;
  const i: Item = { id: newId(), part: part.id, pos: [at, top - 20, z], rot: [0, 0, 0, 1], house: true }; plan.items.push(i); return i;
}
/** Andere Traglast, alles daran bleibt hängen */
export function ratePoint(plan: Plan, i: Item, kg?: number): void { const part = flyPoint(kg); plan.parts[part.id] ??= part; i.part = part.id; }

/** Ohne das, was die Venue mitbringt: nur das ist Material */
export const ours = (items: Item[]): Item[] => items.filter((i) => !i.house);

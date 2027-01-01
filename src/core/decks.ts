// Bühnenplatten von oben: Umrisse, Einrasten an Kanten und Belegen einer Fläche mit passenden Größen. Anzeige: src/app/deckplan.ts
import { Quaternion, Vector3 } from "three";
import { bounds } from "./build.ts";
import { newId, type Item, type Part, type Plan, type Quat, type Vec3 } from "./plan.ts";

/** Umriss in mm, x nach rechts, z nach vorn, Mitte und Maße. `turned`: um 90° gedreht */
export interface Rect { x: number; z: number; w: number; d: number }
export interface Deck extends Rect { id: string; part: string; y: number; turned: boolean }
type Parts = Record<string, Part>;
export const isDeck = (p?: Part) => p?.origin === "top";
export const TURN: [Quat, Quat] = [[0, 0, 0, 1], [0, 0.707107, 0, 0.707107]];
/** Podest von oben. null: schräg oder gekippt, das geht nur in 3D */
export function deckOf(i: Item, parts: Parts): Deck | null {
  const p = parts[i.part]; if (!isDeck(p)) return null; const q = new Quaternion(...i.rot), x = new Vector3(1, 0, 0).applyQuaternion(q), up = new Vector3(0, 1, 0).applyQuaternion(q); if (up.y < 0.9999) return null;
  const turned = Math.abs(x.x) < 0.001; if (!turned && Math.abs(x.x) < 0.99999) return null; const [w, , d] = p.size; return { id: i.id, part: i.part, x: i.pos[0], z: i.pos[2], y: i.pos[1], w: turned ? d : w, d: turned ? w : d, turned };
}
const lap = (a: number, al: number, b: number, bl: number) => (al + bl) / 2 - Math.abs(a - b);
export const overlap = (a: Rect, b: Rect, by = 2) => lap(a.x, a.w, b.x, b.w) > by && lap(a.z, a.d, b.z, b.d) > by;
/** Podeste auf gleicher Höhe, die ineinander liegen */
export function clashing(list: Deck[]): Set<string> { const out = new Set<string>(); list.forEach((a, k) => { for (const b of list.slice(k + 1)) if (Math.abs(a.y - b.y) < 50 && overlap(a, b)) { out.add(a.id); out.add(b.id); } }); return out; }
export function hull(list: Rect[]): { x0: number; z0: number; x1: number; z1: number } | null { return list.length ? { x0: Math.min(...list.map((r) => r.x - r.w / 2)), z0: Math.min(...list.map((r) => r.z - r.d / 2)), x1: Math.max(...list.map((r) => r.x + r.w / 2)), z1: Math.max(...list.map((r) => r.z + r.d / 2)) } : null; }

/** Rückt einen Umriss an Kanten in der Nähe, sonst aufs Raster (linke hintere Ecke) */
export function snapRect(r: Rect, others: Rect[], reach: number, grid: number): { x: number; z: number; on: boolean } {
  const axis = (c: number, l: number, oc: number, ol: number, near: boolean) => (near ? [oc + (ol + l) / 2, oc - (ol + l) / 2, oc + (ol - l) / 2, oc - (ol - l) / 2].filter((x) => Math.abs(x - c) <= reach) : []);
  let bx: number | null = null, bz: number | null = null; for (const o of others) {
    for (const x of axis(r.x, r.w, o.x, o.w, lap(r.z, r.d, o.z, o.d) > -reach)) if (bx === null || Math.abs(x - r.x) < Math.abs(bx - r.x) - 0.01) bx = x;
    for (const z of axis(r.z, r.d, o.z, o.d, lap(r.x, r.w, o.x, o.w) > -reach)) if (bz === null || Math.abs(z - r.z) < Math.abs(bz - r.z) - 0.01) bz = z;
  }
  const round = (c: number, l: number) => (grid ? Math.round((c - l / 2) / grid) * grid + l / 2 : Math.round(c)); return { x: bx ?? round(r.x, r.w), z: bz ?? round(r.z, r.d), on: bx !== null || bz !== null };
}

/** Kürzeste Folge aus `steps`, die genau `length` ergibt, Großes zuerst */
function split(length: number, steps: number[], cost = (_: number) => 1): number[] | null {
  const n = Math.round(length / 10), best = new Array<number>(n + 1).fill(Infinity), by = new Array<number>(n + 1).fill(0); best[0] = 0;
  const s = [...new Set(steps)].sort((a, b) => b - a); for (let k = 1; k <= n; k++) for (const x of s) { const j = k - Math.round(x / 10); if (j >= 0 && best[j] + cost(x) < best[k] - 1e-9) { best[k] = best[j] + cost(x); by[k] = x; } }
  if (!Number.isFinite(best[n])) return null; const out: number[] = []; for (let k = n; k > 0; k -= Math.round(by[k] / 10)) out.push(by[k]); return out.sort((a, b) => b - a);
}
const near = (length: number, steps: number[]) => { const n = Math.round(length / 10) * 10; for (let d = 0; d <= Math.max(n, 2000); d += 10) for (const x of [n - d, n + d]) if (x > 0 && split(x, steps)) return x; return 0; };
/**
 * Belegt eine Fläche möglichst mit dem gewählten Podest, am Rand mit kleineren aus demselben System.
 * Geht das Maß nicht auf, gilt das nächste mögliche. Sondermaße wie 39 cm kommen nur vor, wenn sie gewählt sind. Lage ab der linken hinteren Ecke.
 */
export function tile(width: number, depth: number, main: Part, all: Part[], turned = false): { w: number; d: number; decks: { part: Part; x: number; z: number; turned: boolean }[] } | null {
  if (turned) { const t = tile(depth, width, main, all); return t && { w: t.d, d: t.w, decks: t.decks.map((x) => ({ part: x.part, x: x.z, z: x.x, turned: !x.turned })) }; }
  const sys = main.docks[0]?.system, fits = all.filter((p) => isDeck(p) && p.docks[0]?.system === sys && (p.id === main.id || sys !== undefined) && p.size[0] <= main.size[0] && p.size[2] <= main.size[2] && (p.id === main.id || (p.size[0] % 250 === 0 && p.size[2] % 250 === 0))), use = fits.some((p) => p.id === main.id) ? fits : [main, ...fits];
  const kinds = new Map<string, { part: Part; turned: boolean }>(); for (const p of use) for (const t of [false, true]) { const k = t ? `${p.size[2]}|${p.size[0]}` : `${p.size[0]}|${p.size[2]}`; if (!kinds.has(k) || (!t && kinds.get(k)!.turned) || p.id === main.id) if (!(t && p.size[0] === p.size[2])) kinds.set(k, { part: p, turned: t }); }
  const widths = (d: number) => [...kinds.keys()].map((k) => k.split("|").map(Number)).filter((k) => k[1] === d).map((k) => k[0]), depths = [...new Set([...kinds.keys()].map((k) => +k.split("|")[1]))].filter((d) => d <= main.size[2]);
  const w = near(Math.max(width, 100), widths(main.size[2])); if (!w) return null; const rows = new Map(depths.flatMap((d) => { const r = split(w, widths(d)); return r ? [[d, r] as const] : []; })), d = near(Math.max(depth, 100), [...rows.keys()]); if (!d) return null;
  const order = split(d, [...rows.keys()], (x) => rows.get(x)!.length)!; let z = 0; const decks: { part: Part; x: number; z: number; turned: boolean }[] = [];
  for (const r of order) { let x = 0; for (const c of rows.get(r)!) { const k = kinds.get(`${c}|${r}`)!; decks.push({ part: k.part, turned: k.turned, x: x + c / 2, z: z + r / 2 }); x += c; } z += r; }
  return { w, d, decks };
}
/** Setzt ein Podest in den Plan, auf Wunsch in dieselbe Gruppe wie seine Nachbarn */
export function putDeck(plan: Plan, part: Part, x: number, y: number, z: number, turned: boolean, group?: string): Item {
  plan.parts[part.id] ??= structuredClone(part); const i: Item = { id: newId(), part: part.id, pos: [x, y, z].map((v) => Math.round(v * 100) / 100) as Vec3, rot: [...TURN[+turned]], ...(group ? { group } : {}) }; plan.items.push(i); return i;
}
/** Umriss eines anderen Teils von oben, als blasse Orientierung */
export function shadow(i: Item, parts: Parts): Rect { const b = bounds([i], parts); return { x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, w: b.max.x - b.min.x, d: b.max.z - b.min.z }; }

// Gruppen, auch ineinander, und Spiegelebenen. Ein Teil nennt nur seine innerste Gruppe, `Plan.groups` kennt Namen und die Gruppe darüber.
// Beschreibung: docs/bedienung.md
import type { Scaffold } from "./scaffold.ts";
import { newId, type Item, type Plan, type Vec3 } from "./plan.ts";

export interface Group { name?: string; /** liegt in dieser Gruppe */ in?: string; /** Die Gruppe ist ein Gerüst aus diesen Angaben (docs/geruest.md) */ scaffold?: Scaffold }
/** Unbegrenzte Fläche durch `at` mit der Richtung `by`. Mehrere Gruppen können daran gespiegelt sein */
export interface MirrorPlane { name: string; at: Vec3; by: Vec3; hidden?: true; /** Achse statt Ebene: `by` ist ihre Richtung, Kreise liegen darum */ axis?: true }
export type Groups = Record<string, Group>;
/** `focus`: geöffnete Gruppe, darin lassen sich die Teile einzeln wählen */
export interface Scope { groups?: Groups; focus?: string }

/** Gruppen eines Teils von innen nach außen */
export function chain(groups: Groups | undefined, id: string | undefined): string[] { const out: string[] = []; for (let g = id; g && !out.includes(g); g = groups?.[g]?.in) out.push(g); return out; }
/** Was ein Klick als Ganzes wählt: die äußerste Gruppe, in einer geöffneten die nächste darunter */
export function outer(i: Item, scope: Scope = {}): string | undefined { const c = chain(scope.groups, i.group), k = scope.focus ? c.indexOf(scope.focus) : -1; return (k < 0 ? c : c.slice(0, k)).at(-1); }
export const membersOf = (plan: Plan, id: string, items = plan.items) => items.filter((i) => chain(plan.groups, i.group).includes(id));
/** Engste Gruppe, in der alle liegen */
export function common(plan: Plan, items: Item[]): string | undefined { const [first, ...rest] = items.map((i) => chain(plan.groups, i.group)); return first?.find((g) => rest.every((c) => c.includes(g))); }
/** Die Gruppe, die genau aus diesen Teilen besteht */
export function exactly(plan: Plan, items: Item[]): string | undefined {
  const c = chain(plan.groups, common(plan, items)); return c.filter((g) => membersOf(plan, g).length === items.length).at(-1);
}
const free = (names: (string | undefined)[], word: string) => { let n = 1; while (names.includes(`${word} ${n}`)) n++; return `${word} ${n}`; };
export const groupName = (plan: Plan, id: string) => plan.groups?.[id]?.name ?? "Gruppe";

/** Fasst Teile zusammen. Ganz enthaltene Gruppen bleiben als Gruppen darin bestehen */
export function makeGroup(plan: Plan, ids: Iterable<string>, name?: string): string {
  const on = new Set(ids), items = plan.items.filter((i) => on.has(i.id)), known = exactly(plan, items); if (known) return known;
  const up = common(plan, items), id = newId(), all = (plan.groups ??= {}); all[id] = { name: name ?? free(Object.values(all).map((g) => g.name), "Gruppe"), ...(up ? { in: up } : {}) };
  for (const i of items) {
    const c = chain(plan.groups, i.group), sub = (up ? c.slice(0, c.indexOf(up)) : c).filter((g) => g !== id && membersOf(plan, g).every((x) => on.has(x.id))).at(-1);
    if (c.includes(id)) continue; if (sub) (all[sub] ??= {}).in = id; else i.group = id;
  }
  return id;
}
/** Löst eine Gruppe auf. Ihr Inhalt rückt eine Stufe nach oben */
export function dissolve(plan: Plan, id: string): void {
  const up = plan.groups?.[id]?.in; for (const i of plan.items) if (i.group === id) { if (up) i.group = up; else delete i.group; }
  for (const g of Object.values(plan.groups ?? {})) if (g.in === id) { if (up) g.in = up; else delete g.in; }
  if (plan.groups) { delete plan.groups[id]; if (!Object.keys(plan.groups).length) delete plan.groups; }
}
/** Gruppen ohne Inhalt fallen weg */
export function tidy(plan: Plan): void {
  if (!plan.groups) return; const used = new Set(plan.items.flatMap((i) => chain(plan.groups, i.group)));
  for (const id of Object.keys(plan.groups)) if (!used.has(id)) delete plan.groups[id];
  if (!Object.keys(plan.groups).length) delete plan.groups;
}
/** Übersetzt Gruppen für Kopien: Ganz kopierte bekommen eine neue Kennung, sonst bleibt die Kopie in derselben Gruppe */
export function regroup(plan: Plan, items: Item[], fresh: (id: string) => string, name = (n: string) => n, stays = (id: string) => { const on = new Set(items.map((i) => i.id)); return !membersOf(plan, id).every((i) => on.has(i.id)); }): (id: string | undefined) => string | undefined {
  const to = new Map<string, string>(), own = new Set(items.flatMap((i) => chain(plan.groups, i.group)));
  for (const id of own) to.set(id, stays(id) ? id : fresh(id));
  for (const id of own) { const now = to.get(id)!; if (now === id) continue; const g = plan.groups?.[id], up = g?.in && to.get(g.in), have = plan.groups?.[now]; if (g || have) { const title = have?.name ?? (g?.name && name(g.name)); (plan.groups ??= {})[now] = { ...(g?.scaffold ? { scaffold: structuredClone(g.scaffold) } : {}), ...(title ? { name: title } : {}), ...(up ? { in: up } : {}) }; } }
  return (id) => id && (to.get(id) ?? id);
}

// ---------- Ebenen und Achsen ----------
export const validGroups = (g: unknown) => !!g && typeof g === "object" && Object.values(g as Groups).every((x) => !!x && typeof x === "object" && [x.name, x.in].every((s) => s === undefined || typeof s === "string") && (x.scaffold === undefined || typeof x.scaffold === "object"));
const vec = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x));
export const validPlanes = (p: unknown) => !!p && typeof p === "object" && Object.values(p as Record<string, MirrorPlane>).every((x) => typeof x?.name === "string" && vec(x.at) && vec(x.by) && x.by.some((k) => k) && (x.axis === undefined || x.axis === true));
export function addPlane(plan: Plan, at: Vec3, by: Vec3): string {
  const id = newId(), all = (plan.planes ??= {}); all[id] = { name: free(Object.values(all).map((p) => p.name), "Spiegelebene"), at: [...at], by: [...by] }; return id;
}
export function addAxis(plan: Plan, at: Vec3, by: Vec3): string {
  const id = newId(), all = (plan.planes ??= {}); all[id] = { name: free(Object.values(all).map((p) => p.name), "Achse"), at: [...at], by: [...by], axis: true }; return id;
}
/** Pfad als eigenes Element des Plans, in mm. Länge und Verlauf: `lengthOf` und `outline` in arrange.ts */
export interface Path { name: string; pts: Vec3[]; smooth?: true; closed?: true; /** Bögen wie bei `Track.mids` */ mids?: (Vec3 | null)[]; /** Traverse oder Rohr, zu dem der Pfad gehört. Er geht mit ihr mit */ rail?: string; hidden?: true }
/** Was den Verlauf ausmacht */
export type Course = Pick<Path, "pts" | "smooth" | "closed" | "mids" | "rail">;
export const courseOf = ({ pts, smooth, closed, mids, rail }: Course): Course => structuredClone({ pts, ...(smooth ? { smooth } : {}), ...(closed ? { closed } : {}), ...(mids?.some((m) => m) ? { mids } : {}), ...(rail ? { rail } : {}) });
export const validPaths = (p: unknown) => !!p && typeof p === "object" && Object.values(p as Record<string, Path>).every((x) => typeof x?.name === "string" && Array.isArray(x.pts) && x.pts.length > 1 && x.pts.length <= 500 && x.pts.every(vec) && x.pts.some((q) => q.some((k, j) => k !== x.pts[0][j])) && (x.mids === undefined || (Array.isArray(x.mids) && x.mids.length <= x.pts.length && x.mids.every((m) => m === null || vec(m)))) && (x.rail === undefined || typeof x.rail === "string") && [x.smooth, x.closed, x.hidden].every((k) => k === undefined || k === true));
export function addPath(plan: Plan, line: Course): string {
  const id = newId(), all = (plan.paths ??= {}); all[id] = { name: free(Object.values(all).map((p) => p.name), "Pfad"), ...courseOf(line) }; return id;
}
/** Ebene, Achse oder Pfad selbst, zum Umbenennen und Ausblenden */
export const named = (plan: Plan, id: string): MirrorPlane | Path | undefined => plan.planes?.[id] ?? plan.paths?.[id];
/** Ebenen, Achsen und Pfade in einer Liste. Ein Pfad hat seinen ersten Punkt als Lage und lässt sich nur verschieben */
export type Guide = MirrorPlane & { path?: Path };
export const guides = (plan: Plan): [string, Guide][] => [...Object.entries(plan.planes ?? {}), ...Object.entries(plan.paths ?? {}).map(([id, p]): [string, Guide] => [id, { name: p.name, at: p.pts[0], by: [0, 1, 0], ...(p.hidden ? { hidden: true } : {}), path: p }])];
export const guide = (plan: Plan, id: string): Guide | undefined => guides(plan).find(([k]) => k === id)?.[1];
/** Anordnungen an dieser Ebene, um diese Achse oder auf diesem Pfad */
export const mirroredAt = (plan: Plan, id: string) => Object.entries(plan.twins ?? {}).filter(([, t]) => t.plane === id || t.track?.path === id).map(([of]) => of);
/** Entfernt eine Ebene oder Achse. Was daran gespiegelt ist, bleibt stehen und ist danach für sich, Kreise behalten ihre Mitte */
export function dropPlane(plan: Plan, id: string): void {
  if (plan.paths?.[id]) { for (const of of mirroredAt(plan, id)) delete plan.twins![of].track!.path; delete plan.paths[id]; if (!Object.keys(plan.paths).length) delete plan.paths; return; }
  for (const of of mirroredAt(plan, id)) { if (!plan.twins![of].mirror) { delete plan.twins![of].plane; continue; } for (const i of plan.items) if (i.twin?.of === of) delete i.twin; delete plan.twins![of]; }
  if (plan.twins && !Object.keys(plan.twins).length) delete plan.twins; if (plan.planes) { delete plan.planes[id]; if (!Object.keys(plan.planes).length) delete plan.planes; }
}
export const samePlane = (a: { at: Vec3; by: Vec3 }, b: { at: Vec3; by: Vec3 }) => { const la = Math.hypot(...a.by), lb = Math.hypot(...b.by), dot = a.by.reduce((s, x, k) => s + x * b.by[k], 0) / la / lb; return Math.abs(Math.abs(dot) - 1) < 1e-7 && Math.abs(a.by.reduce((s, x, k) => s + (x / la) * (a.at[k] - b.at[k]), 0)) < 0.05; };
/** Liegen beide Ebenen oder beide Achsen aufeinander? */
export const sameDatum = (a: { at: Vec3; by: Vec3 }, b: MirrorPlane) => { if (!b.axis) return samePlane(a, b); const la = Math.hypot(...a.by), lb = Math.hypot(...b.by), u = b.by.map((x) => x / lb), d = a.at.map((x, k) => x - b.at[k]), t = d.reduce((s, x, k) => s + x * u[k], 0); return Math.abs(a.by.reduce((s, x, k) => s + (x / la) * u[k], 0) - 1) < 1e-7 && Math.hypot(...d.map((x, k) => x - t * u[k])) < 0.05; };
/** Pläne aus früheren Fassungen: Jede Spiegelung bekommt eine Ebene, gleiche teilen sich eine */
export function ensurePlanes(plan: Plan): void {
  for (const t of Object.values(plan.twins ?? {})) if (t.mirror && !(t.plane && plan.planes?.[t.plane])) t.plane = Object.entries(plan.planes ?? {}).find(([, p]) => !p.axis && samePlane(p, t))?.[0] ?? addPlane(plan, t.at, t.by);
}

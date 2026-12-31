// Traversen gegen die Belastungstabelle des Herstellers. Verglichen wird nur, was die Tabelle hergibt: ein gerades, waagerechtes Feld auf zwei Auflagern.
// Beschreibung: docs/lasten.md, „Traversen“
import { Quaternion, Vector3 } from "three";
import type { Item, Part, Vec3 } from "./plan.ts";
import type { Mate } from "./snap.ts";

/** Belastungstabelle eines Traversensystems (Library `mount-systems.json`, `loadTable`). Lasten in kg, `udl` in kg/m, Spannweite in m */
export interface Table { keys: string[]; rows: (number | null)[][]; note?: string; ref?: string; url?: string }
let tables: Record<string, Table> = {};
/** Tabellen der Library bekanntmachen. Ohne sie bleibt jedes Feld ungeprüft */
export const setTables = (t: Record<string, Table>): void => { tables = t; };
export const readTables = (systems: Record<string, { loadTable?: Table | null }>): Record<string, Table> => Object.fromEntries(Object.entries(systems ?? {}).flatMap(([k, s]) => (Array.isArray(s?.loadTable?.keys) && Array.isArray(s.loadTable.rows) ? [[k, { keys: s.loadTable.keys, rows: s.loadTable.rows, ...(s.loadTable.note ? { note: s.loadTable.note } : {}), ...(s.loadTable.ref ? { ref: s.loadTable.ref } : {}), ...(s.loadTable.url ? { url: s.loadTable.url } : {}) }]] : [])));

export interface Field { ids: string[]; /** Spannweite in m */ span?: number; kg: number; /** Einzellast in Feldmitte laut Tabelle */ limit?: number; state: "over" | "open" | "fits"; why: string }
/** Last oder Auflager: Stelle im Raum. `sure`: Gewicht und Aufteilung sind bekannt */
export interface Point { at: Vector3; kg: number; sure: boolean }

const BETA: Record<string, (p: number, l: number) => [number, number]> = {   // größtes Moment und größte Querkraft je Lastfall der Tabelle, in kgm und kg
  udl: (q, l) => [(q * l * l) / 8, (q * l) / 2], p1: (p, l) => [(p * l) / 4, p / 2], p2: (p, l) => [(p * l) / 3, p], p3: (p, l) => [(p * l) / 2, 1.5 * p], p4: (p, l) => [0.6 * p * l, 2 * p],
};
const de = (x: number, n = 1) => x.toLocaleString("de", { maximumFractionDigits: n });
/** Vergleicht ein Feld mit der Tabelle. `loads`: Abstand vom linken Auflager in m und kg */
export function check(t: Table, span: number, loads: { x: number; kg: number }[]): Omit<Field, "ids" | "kg"> {
  const col = (k: string) => t.keys.indexOf(k), rows = t.rows.filter((r) => r[col("span")] !== null).sort((a, b) => a[col("span")]! - b[col("span")]!), row = rows.find((r) => r[col("span")]! >= span - 0.02);
  if (!row) return { span, state: "open", why: `die Tabelle endet bei ${de(rows.at(-1)?.[col("span")] ?? 0)} m Spannweite` };
  const l = row[col("span")]!, p1 = row[col("p1")] ?? undefined, cases = Object.entries(BETA).flatMap(([k, f]) => { const v = col(k) < 0 ? null : row[col(k)]; return v ? [f(v, l)] : []; }), kg = loads.reduce((s, x) => s + x.kg, 0);
  // Auflagerkräfte und größtes Moment aus den tatsächlichen Stellen
  const right = loads.reduce((s, x) => s + (x.kg * x.x) / span, 0), shear = Math.max(right, kg - right), moment = Math.max(0, ...loads.map((a) => right * (span - a.x) - loads.reduce((s, b) => s + (b.x > a.x ? b.kg * (b.x - a.x) : 0), 0)));
  const most = Math.max(...cases.map((c) => c[0])), push = Math.max(...cases.map((c) => c[1])), out = { span, ...(p1 ? { limit: p1 } : {}) };
  if (!cases.length || !p1) return { ...out, state: "open", why: "die Tabelle nennt keine Einzellast" };
  // Mehr als jeder Lastfall der Tabelle zulässt. Bei Zwischenwerten zählt für „zu viel“ die kürzere Spannweite
  const less = rows[rows.indexOf(row) - 1], loose = !less || l - span < 0.02 ? [most, push] : [0, 1].map((k) => Math.max([most, push][k], ...Object.entries(BETA).flatMap(([n, f]) => { const v = col(n) < 0 ? null : less[col(n)]; return v ? [f(v, less[col("span")]!)[k]] : []; })));
  if (moment > loose[0] || shear > loose[1]) return { ...out, state: "over", why: "mehr, als die Tabelle in irgendeinem Lastfall zulässt" };
  // Alles auf einem Punkt in Feldmitte ist für Biegung und Durchbiegung der ungünstigste Fall
  if (kg <= p1 && shear <= push) return { ...out, state: "fits", why: "" };
  return { ...out, state: "open", why: `mehr als die Einzellast in Feldmitte (${de(p1, 0)} kg), diese Verteilung steht nicht in der Tabelle` };
}

const SYS = /^truss-/;
/** Felder einer Traversenkonstruktion. `held`: Haltepunkte (Motor, Lift), `loads`: was daran hängt */
export function fields(ids: string[], byId: Map<string, Item>, parts: Record<string, Part>, all: Mate[], held: Vector3[], loads: Point[]): Field[] {
  const v = (a: Vec3) => new Vector3(...a), of = (id: string) => parts[byId.get(id)!.part], on = new Set(ids);
  const straight = new Map<string, { a: Vector3; b: Vector3; dir: Vector3; sys: string }>();
  for (const id of ids) { const i = byId.get(id)!, d = of(id).docks.filter((k) => SYS.test(k.system)); if (d.length !== 2 || d[0].system !== d[1].system || v(d[0].axis).dot(v(d[1].axis)) > -0.99) continue; const r = new Quaternion(...i.rot), [a, b] = d.map((k) => v(k.origin).applyQuaternion(r).add(v(i.pos))); straight.set(id, { a, b, dir: b.clone().sub(a).normalize(), sys: d[0].system }); }
  const joints = all.filter((m) => SYS.test(m.system) && on.has(m.a.item) && on.has(m.b.item)), next = (id: string) => joints.flatMap((m) => (m.a.item === id ? [{ to: m.b.item, at: m.at }] : m.b.item === id ? [{ to: m.a.item, at: m.at }] : []));
  // Stellen, an denen die Konstruktion am Boden steht
  const feet = ids.flatMap((id) => { const i = byId.get(id)!, p = of(id), half = Math.max(...p.size) / 2, r = new Quaternion(...i.rot), up = Math.max(...[[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((a, k) => Math.abs(v(a as Vec3).applyQuaternion(r).y) * p.size[k])); return i.pos[1] - (p.origin === "bottom" ? 0 : up / 2) < 60 && half ? [v(i.pos)] : []; });
  const seen = new Set<string>(), out: Field[] = [], lines: string[][] = [];
  for (const start of straight.keys()) {
    if (seen.has(start)) continue; const line = [start], first = straight.get(start)!; seen.add(start);
    for (const x of line) for (const n of next(x)) { const s = straight.get(n.to); if (s && !seen.has(n.to) && Math.abs(s.dir.dot(first.dir)) > 0.999) { seen.add(n.to); line.push(n.to); } }
    lines.push(line);
  }
  // Liegt eine Traverse über Schellen auf einer anderen, geht ein Teil der Last dorthin. Aussteifungen an einer gemeinsamen Ecke oder am Steher zählen nicht dazu
  const lineOf = new Map(lines.flatMap((l) => l.map((x) => [x, l] as const))), ends = (l: string[]) => new Set(l.flatMap((x) => next(x).map((n) => n.to)).filter((x) => !l.includes(x))), flat = (l: string[]) => Math.abs(straight.get(l[0])!.dir.y) < 0.05, crossed = new Set<string[]>(), via = new Map<string, Set<string[]>>();
  const meet = (a: string[], b: string[]) => { if (a === b || !flat(a) || !flat(b)) return; const e = ends(a); if (![...ends(b)].some((x) => e.has(x))) { crossed.add(a); crossed.add(b); } };
  for (const m of all) if (!SYS.test(m.system) && on.has(m.a.item) && on.has(m.b.item)) for (const [x, y] of [[m.a.item, m.b.item], [m.b.item, m.a.item]]) { const l = lineOf.get(x); if (!l) continue; const o = lineOf.get(y); if (o) meet(l, o); else (via.get(y) ?? via.set(y, new Set()).get(y)!).add(l); }
  for (const s of via.values()) for (const a of s) for (const b of s) meet(a, b);
  for (const line of lines) {
    const first = straight.get(line[0])!;
    const t = (p: Vector3) => p.clone().sub(first.a).dot(first.dir), off = (p: Vector3) => p.clone().sub(first.a).addScaledVector(first.dir, -t(p)).length(), tips = line.flatMap((x) => [t(straight.get(x)!.a), t(straight.get(x)!.b)]), lo = Math.min(...tips), hi = Math.max(...tips);
    const mine = loads.filter((p) => off(p.at) < 600 && t(p.at) > lo - 20 && t(p.at) < hi + 20), kg = Math.round(mine.reduce((s, p) => s + p.kg, 0) * 10) / 10, say = (state: Field["state"], why: string, more: Partial<Field> = {}) => out.push({ ids: line, kg, state, why, ...more });
    if (Math.abs(first.dir.y) > 0.05) { if (mine.length || Math.abs(first.dir.y) > 0.9) say("open", Math.abs(first.dir.y) > 0.9 ? "Steher, Knicken ist nicht geprüft" : "schräge Traverse"); continue; }
    const rest = held.filter((p) => off(p) < 600 && t(p) > lo - 20 && t(p) < hi + 20).map(t);
    // Ecke am Ende, unter der ein Steher bis zum Boden geht
    for (const x of line) for (const n of next(x)) { if (line.includes(n.to)) continue; const c = v(byId.get(n.to)!.pos); if (feet.some((f) => Math.hypot(f.x - c.x, f.z - c.z) < 250)) rest.push(t(c)); }
    const at = rest.sort((a, b) => a - b).filter((x, k, l) => !k || x - l[k - 1] > 150);
    if (crossed.has(line)) { say("open", "mit einer anderen Traverse über Schellen verbunden, die Aufteilung ist nicht gerechnet"); continue; }
    if (!mine.length) continue;
    if (at.length < 2) { say("open", at.length ? "nur ein Auflager erkannt" : "kein Auflager erkannt"); continue; }
    const from = at[0], span = Math.round(at[1] - from) / 1000; if (at.length > 2) { say("open", `${at.length} Auflager, die Tabelle gilt für zwei`); continue; }
    if (mine.some((p) => t(p.at) < from - 100 || t(p.at) > at[1] + 100)) { say("open", "Last am Ausleger", { span }); continue; }
    const table = tables[first.sys]; if (!table) { say("open", "keine Belastungstabelle hinterlegt", { span }); continue; }
    const r = check(table, span, mine.map((p) => ({ x: Math.min(span, Math.max(0, (t(p.at) - from) / 1000)), kg: p.kg })));
    say(r.state === "fits" && mine.some((p) => !p.sure) ? "open" : r.state, r.state === "fits" && mine.some((p) => !p.sure) ? "ein Gewicht oder eine Verteilung ist offen" : r.why, { span, ...(r.limit ? { limit: r.limit } : {}) });
  }
  return out;
}

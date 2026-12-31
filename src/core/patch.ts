// DMX-Patch: Nummer, Modus, Universum und Adresse je Lampe und Effektgerät. Beschreibung: docs/patch.md
import { cell } from "./wiring.ts";
import type { Item, Part } from "./plan.ts";

/** Angaben am Objekt. `n` ist die Zahl der Kanäle, sie steht im Plan, damit er ohne Library vollständig bleibt */
export interface Patch { no?: number; mode?: string; n?: number; u?: number; a?: number }
export interface Mode { name: string; n: number }
export const SIZE = 512, MAXU = 32768;

const whole = (x: unknown, max: number) => x === undefined || (Number.isInteger(x) && (x as number) >= 1 && (x as number) <= max);
export const validPatch = (p: Patch) => !!p && typeof p === "object" && !Array.isArray(p) && whole(p.no, 99999) && whole(p.n, SIZE) && whole(p.u, MAXU) && whole(p.a, SIZE) && (p.mode === undefined || (typeof p.mode === "string" && p.mode.length <= 200));

/** bad: überschneidet sich oder passt nicht ins Universum, same: zwei gleiche Geräte auf einer Adresse, open: Angabe fehlt */
export interface Fixture { item: Item; part: Part; patch: Patch; state: "ok" | "same" | "bad" | "open"; text: string }
/** Alles, was über DMX gesteuert sein kann. Reihenfolge: Nummer, dann Modell, dann von hinten nach vorn und von links nach rechts */
export function fixtures(items: Item[], parts: Record<string, Part>): Fixture[] {
  const list: Fixture[] = items.filter((i) => parts[i.part].beam || parts[i.part].effect).map((item) => ({ item, part: parts[item.part], patch: item.patch ?? {}, state: "ok", text: "" }));
  const row = (i: Item) => Math.round(i.pos[2] / 250);
  list.sort((x, y) => (x.patch.no ?? Infinity) - (y.patch.no ?? Infinity) || x.part.name.localeCompare(y.part.name, "de", { numeric: true }) || row(x.item) - row(y.item) || x.item.pos[0] - y.item.pos[0] || 0);
  const name = (f: Fixture) => (f.patch.no ? `Nr. ${f.patch.no}` : f.part.name), numbers = new Map<number, number>(); for (const f of list) if (f.patch.no) numbers.set(f.patch.no, (numbers.get(f.patch.no) ?? 0) + 1);
  const twice = (f: Fixture) => !!f.patch.no && numbers.get(f.patch.no)! > 1;
  for (const f of list) {
    const { n, u, a } = f.patch, set = (state: Fixture["state"], text: string) => { f.state = state; f.text = text; };
    if (!n) { set("open", "Kanalzahl fehlt"); continue; }
    if (!u || !a) { set("open", "Noch ohne Adresse"); continue; }
    if (a + n - 1 > SIZE) { set("bad", `Endet auf Kanal ${a + n - 1}, das Universum hat ${SIZE}`); continue; }
    const hit = list.filter((o) => o !== f && o.patch.u === u && o.patch.a && o.patch.a <= a + n - 1 && a <= o.patch.a + (o.patch.n ?? 1) - 1);
    const other = hit.find((o) => o.part.id !== f.part.id || o.patch.a !== a || o.patch.n !== n || o.patch.mode !== f.patch.mode);
    if (other) set("bad", `Überschneidet sich mit ${name(other)}`); else if (hit.length) set("same", `Gleiche Adresse wie ${name(hit[0])}, läuft gemeinsam`);
  }
  for (const f of list) if (twice(f)) { f.text = [`Nummer ${f.patch.no} ist doppelt`, f.text].filter(Boolean).join(". "); if (f.state === "ok" || f.state === "same") f.state = "bad"; }
  return list;
}
/** Belegte Kanäle je Universum */
export function universes(list: Fixture[]): { u: number; used: number }[] {
  const on = new Map<number, Set<number>>();
  for (const { patch: { u, a, n } } of list) if (u && a) { const s = on.get(u) ?? on.set(u, new Set()).get(u)!; for (let k = a; k < a + (n ?? 1) && k <= SIZE; k++) s.add(k); }
  return [...on].sort((x, y) => x[0] - y[0]).map(([u, s]) => ({ u, used: s.size }));
}
/** Erste Stelle ab `from`, an der `n` Kanäle am Stück frei sind */
export function free(list: Fixture[], n: number, from = 1): { u: number; a: number } {
  const taken = list.flatMap(({ patch: p }) => (p.u && p.a ? [{ u: p.u, a: p.a, end: p.a + (p.n ?? 1) - 1 }] : []));
  for (let u = from; ; u++) { let a = 1; const mine = taken.filter((t) => t.u === u).sort((x, y) => x.a - y.a); for (const t of mine) { if (a + n - 1 < t.a) break; a = Math.max(a, t.end + 1); } if (a + n - 1 <= SIZE) return { u, a }; }
}
/** Ergänzt, was fehlt: Nummer, Modus (der erste der Library) und Adresse. Eingetragenes bleibt. Ergebnis: Geräte ohne Kanalzahl */
export function autoPatch(items: Item[], parts: Record<string, Part>, modes: Map<string, Mode[]>): number {
  const list = fixtures(items, parts), used = new Set(list.map((f) => f.patch.no)); let no = 1, open = 0;
  for (const f of list) {
    const p: Patch = (f.item.patch = { ...f.patch }); f.patch = p;
    if (!p.no) { while (used.has(no)) no++; p.no = no; used.add(no); }
    const m = modes.get(f.part.id)?.[0]; if (!p.n && m) { p.mode = m.name; p.n = m.n; }
    if (!p.n) { open++; continue; }
    if (!p.u || !p.a) { delete p.a; Object.assign(p, free(list, p.n, p.u ?? 1)); }
  }
  return open;
}
/** Setzt Angaben, `undefined` nimmt sie weg. Ohne Angaben bleibt nichts am Objekt stehen */
export function setPatch(i: Item, change: Patch): void {
  const p = Object.fromEntries(Object.entries({ ...i.patch, ...change }).filter(([, x]) => x !== undefined && x !== "")) as Patch; if (Object.keys(p).length) i.patch = p; else delete i.patch;
}
/** Patchliste für Excel mit Semikolon */
export function patchCsv(list: Fixture[]): string {
  return `\ufeff${[["Nummer", "Gerät", "Modus", "Kanäle", "Universum", "Adresse", "Letzter Kanal", "Hinweis"], ...list.map(({ part, patch: p, text }) => [p.no ?? "", part.name, p.mode ?? "", p.n ?? "", p.u ?? "", p.a ?? "", p.a && p.n ? p.a + p.n - 1 : "", text])].map((l) => l.map(cell).join(";")).join("\r\n")}\r\n`;
}

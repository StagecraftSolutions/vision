// DMX-Patch: Nummer, Modus, Universum und Adresse je Lampe und Effektgerät. Beschreibung: docs/patch.md
import { cell } from "./wiring.ts";
import type { Item, Part } from "./plan.ts";

/** Angaben am Objekt. `n` ist die Zahl der Kanäle, sie steht im Plan, damit er ohne Library vollständig bleibt */
export interface Patch { no?: number; mode?: string; n?: number; u?: number; a?: number; /** Nummer aus MVR, wenn sie keine reine Zahl ist */ id?: string; /** Weitere Adressbereiche (DMX-Break), zum Beispiel für eine getrennte Pixelsteuerung */ more?: Span[]; /** Pan oder Tilt am Pult umgekehrt (MVR: DMXInvertPan, DMXInvertTilt) */ flip?: { pan?: true; tilt?: true } }
/** Adressbereich: Universum, Adresse und Kanalzahl. Ohne Adresse steht `u` oder `a` auf 0 */
export interface Span { u: number; a: number; n: number }
export interface Mode { name: string; n: number; more?: { b: number; n: number }[] }
export const SIZE = 512, MAXU = 32768;

const whole = (x: unknown, max: number) => x === undefined || (Number.isInteger(x) && (x as number) >= 1 && (x as number) <= max);
export const validPatch = (p: Patch) => !!p && typeof p === "object" && !Array.isArray(p) && whole(p.no, 99999) && whole(p.n, SIZE) && whole(p.u, MAXU) && whole(p.a, SIZE) && [p.mode, p.id].every((x) => x === undefined || (typeof x === "string" && x.length <= 200)) && (p.flip === undefined || (!!p.flip && typeof p.flip === "object")) && (p.more === undefined || (Array.isArray(p.more) && p.more.length <= 64 && p.more.every((m) => !!m && Number.isInteger(m.u) && m.u >= 0 && m.u <= MAXU && Number.isInteger(m.a) && m.a >= 0 && m.a <= SIZE && whole(m.n, SIZE) && m.n !== undefined)));
/** Alle Adressbereiche mit Adresse, der erste ist der Hauptbereich */
export const spans = (p: Patch): Span[] => [...(p.u && p.a ? [{ u: p.u, a: p.a, n: p.n ?? 1 }] : []), ...(p.more ?? []).filter((m) => m.u && m.a)];
/** Weitere Bereiche ohne ihre Adressen */
export const bare = (more?: Span[]) => more?.map((m) => ({ u: 0, a: 0, n: m.n }));
/** Stellt den Modus ein. Weitere Bereiche behalten ihre Adresse, wenn es sie im neuen Modus noch gibt */
export const withMode = (p: Patch, m: Mode): Patch => ({ mode: m.name, n: m.n, more: m.more?.length ? m.more.map((x, k) => ({ u: p.more?.[k]?.u ?? 0, a: p.more?.[k]?.a ?? 0, n: x.n })) : undefined });

/** bad: überschneidet sich oder passt nicht ins Universum, same: zwei gleiche Geräte auf einer Adresse, open: Angabe fehlt */
export interface Fixture { item: Item; part: Part; patch: Patch; state: "ok" | "same" | "bad" | "open"; text: string }
/** Alles, was über DMX gesteuert sein kann. Reihenfolge: Nummer, dann Modell, dann von hinten nach vorn und von links nach rechts */
export function fixtures(items: Item[], parts: Record<string, Part>): Fixture[] {
  const list: Fixture[] = items.filter((i) => parts[i.part].beam || parts[i.part].effect || parts[i.part].laser).map((item) => ({ item, part: parts[item.part], patch: item.patch ?? {}, state: "ok", text: "" }));
  const row = (i: Item) => Math.round(i.pos[2] / 250);
  list.sort((x, y) => (x.patch.no ?? Infinity) - (y.patch.no ?? Infinity) || x.part.name.localeCompare(y.part.name, "de", { numeric: true }) || row(x.item) - row(y.item) || x.item.pos[0] - y.item.pos[0] || 0);
  const name = (f: Fixture) => (f.patch.no ? `Nr. ${f.patch.no}` : f.part.name), numbers = new Map<number, number>(); for (const f of list) if (f.patch.no) numbers.set(f.patch.no, (numbers.get(f.patch.no) ?? 0) + 1);
  const twice = (f: Fixture) => !!f.patch.no && numbers.get(f.patch.no)! > 1;
  const at = new Map<number, Fixture[]>(); for (const f of list) for (const s of spans(f.patch)) { const l = at.get(s.u) ?? at.set(s.u, []).get(s.u)!; if (l.at(-1) !== f) l.push(f); }
  for (const f of list) {
    const { n, u, a } = f.patch, own = spans(f.patch), set = (state: Fixture["state"], text: string) => { f.state = state; f.text = text; };
    if (!n) { set("open", "Kanalzahl fehlt"); continue; }
    if (!u || !a) { set("open", "Noch ohne Adresse"); continue; }
    const over = own.find((s) => s.a + s.n - 1 > SIZE); if (over) { set("bad", `Endet auf Kanal ${over.a + over.n - 1}, das Universum hat ${SIZE}`); continue; }
    if (own.some((s, k) => own.some((t, j) => j > k && cross(s, t)))) { set("bad", "Die eigenen Adressbereiche überschneiden sich"); continue; }
    const hit = (at.get(u) ?? []).concat(...[...new Set(own.map((s) => s.u))].filter((x) => x !== u).map((x) => at.get(x) ?? [])).filter((o, k, l) => o !== f && l.indexOf(o) === k && spans(o.patch).some((t) => own.some((s) => cross(s, t))));
    const other = hit.find((o) => o.part.id !== f.part.id || o.patch.a !== a || o.patch.n !== n || o.patch.mode !== f.patch.mode || JSON.stringify(o.patch.more) !== JSON.stringify(f.patch.more));
    if (other) set("bad", `Überschneidet sich mit ${name(other)}`); else if (hit.length) set("same", `Gleiche Adresse wie ${name(hit[0])}, läuft gemeinsam`);
    else if (f.patch.more?.some((m) => !m.u || !m.a)) set("open", "Ein weiterer Adressbereich ist noch ohne Adresse");
  }
  for (const f of list) if (twice(f)) { f.text = [`Nummer ${f.patch.no} ist doppelt`, f.text].filter(Boolean).join(". "); if (f.state === "ok" || f.state === "same") f.state = "bad"; }
  return list;
}
const cross = (s: Span, t: Span) => s.u === t.u && s.a <= t.a + t.n - 1 && t.a <= s.a + s.n - 1;
/** Belegte Kanäle je Universum */
export function universes(list: Fixture[]): { u: number; used: number }[] {
  const on = new Map<number, Set<number>>();
  for (const { u, a, n } of list.flatMap((f) => spans(f.patch))) { const s = on.get(u) ?? on.set(u, new Set()).get(u)!; for (let k = a; k < a + n && k <= SIZE; k++) s.add(k); }
  return [...on].sort((x, y) => x[0] - y[0]).map(([u, s]) => ({ u, used: s.size }));
}
/** Erste Stelle ab `from`, an der `n` Kanäle am Stück frei sind */
export function free(list: Fixture[], n: number, from = 1): { u: number; a: number } {
  const taken = list.flatMap((f) => spans(f.patch)).map((s) => ({ ...s, end: s.a + s.n - 1 }));
  for (let u = from; ; u++) { let a = 1; const mine = taken.filter((t) => t.u === u).sort((x, y) => x.a - y.a); for (const t of mine) { if (a + n - 1 < t.a) break; a = Math.max(a, t.end + 1); } if (a + n - 1 <= SIZE) return { u, a }; }
}
/** Ergänzt, was fehlt: Nummer, Modus (der erste der Library) und Adresse. Eingetragenes bleibt. Ergebnis: Geräte ohne Kanalzahl */
export function autoPatch(items: Item[], parts: Record<string, Part>, modes: Map<string, Mode[]>): number {
  const list = fixtures(items, parts), used = new Set(list.map((f) => f.patch.no)); let no = 1, open = 0;
  for (const f of list) {
    const p: Patch = (f.item.patch = { ...f.patch }); f.patch = p;
    if (!p.no) { while (used.has(no)) no++; p.no = no; used.add(no); }
    const m = modes.get(f.part.id)?.[0]; if (!p.n && m) { Object.assign(p, withMode(p, m)); if (!p.more) delete p.more; }
    if (!p.n) { open++; continue; }
    if (!p.u || !p.a) { delete p.a; Object.assign(p, free(list, p.n, p.u ?? 1)); }
    if (p.more) { p.more = p.more.map((m) => ({ ...m })); for (const m of p.more) if (!m.u || !m.a) { m.a = 0; Object.assign(m, free(list, m.n, m.u || 1)); } }
  }
  return open;
}
/** Patcht Geräte der Reihe nach ab einer Nummer oder Adresse. Was nicht mehr ins Universum passt, beginnt im nächsten. Weitere Adressbereiche bleiben */
export function patchRow(list: Fixture[], from: { no?: number; u?: number; a?: number }): void {
  let { no, u, a } = from; for (const f of list) {
    if (no !== undefined) setPatch(f.item, { no: no++ }); if (u === undefined || a === undefined) { if (u !== undefined) setPatch(f.item, { u }); continue; }
    const n = f.patch.n ?? 1; if (a + n - 1 > SIZE) { u++; a = 1; } if (u > MAXU) return; setPatch(f.item, { u, a }); a += n; if (a > SIZE) { u++; a = 1; }
  }
}
/** Setzt Angaben, `undefined` nimmt sie weg. Ohne Angaben bleibt nichts am Objekt stehen */
export function setPatch(i: Item, change: Patch): void {
  const p = Object.fromEntries(Object.entries({ ...i.patch, ...change }).filter(([, x]) => x !== undefined && x !== "")) as Patch; if (Object.keys(p).length) i.patch = p; else delete i.patch;
}
/** Patchliste für Excel mit Semikolon. `at`: Trasse des Geräts */
export function patchCsv(list: Fixture[], at?: (f: Fixture) => string): string {
  return `\ufeff${[["Nummer", "Gerät", "Modus", "Kanäle", "Universum", "Adresse", "Letzter Kanal", ...(at ? ["Trasse"] : []), "Hinweis"], ...list.map((f) => [f, f.part, f.patch, f.text] as const).map(([f, part, p, text]) => [p.no ?? "", part.name, p.mode ?? "", p.n ?? "", p.u ?? "", p.a ?? "", p.a && p.n ? p.a + p.n - 1 : "", ...(at ? [at(f)] : []), [...(p.more ?? []).map((m, k) => (m.u && m.a ? `Bereich ${k + 2}: ${m.u}.${m.a} bis ${m.a + m.n - 1}` : "")), text].filter(Boolean).join(". ")])].map((l) => l.map(cell).join(";")).join("\r\n")}\r\n`;
}

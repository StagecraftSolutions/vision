// Dokumente im Plan: Bausteine im Textfluss und frei platzierte Elemente, aufgebaut wie die Vorlagen in StageCraft. Gesetzt werden sie in docs.ts
import type { GroupBy } from "./patchgroups.ts";

/** Angaben zum Projekt, in Dokumenten als Variable */
export interface About { client?: string; place?: string; address?: string; date?: string; until?: string; author?: string; contact?: string; text?: string; /** JPEG als Data-URI */ logo?: string; /** eigene Variablen */ more?: { name: string; value: string }[] }
export type ViewSide = "oben" | "vorn" | "seite" | "hinten" | "3d";
/** Was eine Ansicht zeigt: alles, ohne das, was über der Bühne beginnt, oder nur das */
export type ViewPart = "alles" | "unten" | "oben";
export type BlockType = "logo" | "title" | "text" | "meta" | "table" | "view" | "stage" | "patch" | "runs" | "material" | "arrayDraw" | "arrayTable" | "arrayField" | "arraySteps" | "notes" | "signature" | "spacer" | "pagebreak";
export interface Block {
  type: BlockType; hidden?: boolean; text?: string; align?: "left" | "center" | "right"; size?: "small" | "normal" | "large"; bold?: boolean;
  /** Zeilen mit Bezeichnung und Wert */ rows?: { label: string; value: string }[];
  /** Tabelle */ cells?: string[][]; head?: boolean;
  /** Breite in Prozent. Schmale Bausteine stehen nebeneinander, `below` setzt unter den vorigen, `newRow` beginnt eine neue Zeile */ width?: number; below?: boolean; newRow?: boolean;
  /** mm */ spaceTop?: number; height?: number;
  side?: ViewSide; part?: ViewPart; dims?: boolean; /** Beschriftung der Lampen */ marks?: "" | "nr" | "adresse"; /** Namen der Trassen */ names?: boolean;
  by?: GroupBy; /** Trasse, auf die die Liste beschränkt ist */ run?: string; columns?: PatchColumn[];
  /** nur diese Ebene der Materialliste */ layer?: string; /** Flugrahmen des Line-Arrays */ array?: string;
}
export type PatchColumn = "nr" | "name" | "mode" | "n" | "from" | "to" | "run" | "pos" | "text";
export interface Free { id: string; type: "text" | "line" | "box" | "image"; x: number; y: number; w: number; h: number; /** Text oder Bild als Data-URI */ text: string; fontSize: number; bold: boolean; align: "left" | "center" | "right"; stroke: number; pages?: "first" | "all" }
export interface Layout { marginTop: number; marginRight: number; marginBottom: number; marginLeft: number; fontSize: number; color: string; paper: string; footer?: string; pageNumbers?: boolean; blocks: Block[]; free?: Free[] }
export interface Doc { id: string; name: string; layout: Layout }

const str = (x: unknown, n: number) => x === undefined || (typeof x === "string" && x.length <= n), obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x), num = (x: unknown, lo: number, hi: number) => Number.isFinite(x) && (x as number) >= lo && (x as number) <= hi, maybe = (x: unknown, lo: number, hi: number) => x === undefined || num(x, lo, hi), list = (x: unknown, n: number, f: (e: never) => boolean) => x === undefined || (Array.isArray(x) && x.length <= n && x.every((e) => f(e as never)));
export const TYPES: BlockType[] = ["logo", "title", "text", "meta", "table", "view", "stage", "patch", "runs", "material", "arrayDraw", "arrayTable", "arrayField", "arraySteps", "notes", "signature", "spacer", "pagebreak"];
const IMAGE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
export const validRuns = (r: unknown) => obj(r) && Object.values(r).every((x) => typeof x === "string" && x.length <= 100);
export const validAbout = (a: unknown) => obj(a) && ["client", "place", "address", "date", "until", "author", "contact"].every((k) => str(a[k], 500)) && str(a.text, 20000) && (a.logo === undefined || (typeof a.logo === "string" && IMAGE.test(a.logo))) && list(a.more, 100, (m: { name: unknown; value: unknown }) => obj(m) && typeof m.name === "string" && m.name.length <= 60 && typeof m.value === "string" && m.value.length <= 2000);
const validBlock = (b: Block) => obj(b) && TYPES.includes(b.type) && str(b.text, 50000) && maybe(b.width, 10, 100) && maybe(b.spaceTop, 0, 200) && maybe(b.height, 0, 1000) && list(b.rows, 200, (r: { label: unknown; value: unknown }) => obj(r) && typeof r.label === "string" && typeof r.value === "string") && list(b.cells, 500, (r: unknown[]) => Array.isArray(r) && r.length <= 12 && r.every((c) => typeof c === "string")) && str(b.run, 200) && str(b.array, 200) && str(b.layer, 50) && list(b.columns, 20, (c: unknown) => typeof c === "string");
const validFree = (e: Free) => obj(e) && typeof e.id === "string" && ["text", "line", "box", "image"].includes(e.type) && [e.x, e.y, e.w, e.h].every((x) => num(x, -2000, 2000)) && typeof e.text === "string" && (e.type !== "image" || !e.text || IMAGE.test(e.text)) && num(e.fontSize, 1, 200) && num(e.stroke, 0, 20);
export const validLayout = (l: unknown): l is Layout => obj(l) && ["marginTop", "marginRight", "marginBottom", "marginLeft"].every((k) => num(l[k], 0, 200)) && num(l.fontSize, 4, 40) && typeof l.color === "string" && /^#[0-9a-f]{6}$/i.test(l.color) && typeof l.paper === "string" && str(l.footer, 1000) && Array.isArray(l.blocks) && l.blocks.length <= 500 && l.blocks.every(validBlock) && list(l.free, 300, validFree);
export const validDocs = (d: unknown) => Array.isArray(d) && d.length <= 200 && new Set(d.map((x) => x?.id)).size === d.length && d.every((x: Doc) => obj(x) && typeof x.id === "string" && !!x.id && typeof x.name === "string" && validLayout(x.layout));

/** Blattgrößen, hoch und quer. Maße wie in StageCraft: `a4` oder Breite x Höhe in mm */
export const PAPERS: [string, string][] = [["a4", "DIN A4 hoch"], ["297x210", "DIN A4 quer"], ["297x420", "DIN A3 hoch"], ["420x297", "DIN A3 quer"], ["594x420", "DIN A2 quer"]];
export function sheetOf(paper: string): [number, number] { const fixed: Record<string, [number, number]> = { a4: [210, 297], a5: [148, 210], letter: [216, 279] }, [w, h] = paper.split("x").map(Number); return fixed[paper] ?? (w >= 20 && h >= 20 && w <= 2000 && h <= 2000 ? [w, h] : fixed.a4); }

// ---------- Zeilen und Spalten ----------
export interface Column { width: number; items: number[] }
/** Ordnet die sichtbaren Bausteine in Zeilen, Zahlen sind Plätze in der Liste */
export function rowsOf(blocks: Block[]): Column[][] {
  const rows: Column[][] = [];
  blocks.forEach((b, i) => {
    if (b.hidden) return; const width = b.width ?? 100, row = rows.at(-1), open = row && row[0].width < 100;
    if (open && b.below) { row.at(-1)!.items.push(i); return; }
    if (open && width < 100 && !b.newRow && row.reduce((s, c) => s + c.width, 0) + width <= 100) { row.push({ width, items: [i] }); return; }
    rows.push([{ width, items: [i] }]);
  });
  return rows;
}
/** Schreibt Zeilen zurück in die flache Liste */
export function flatten(blocks: Block[], rows: Column[][]): Block[] {
  const out: Block[] = [], on = new Set<number>();
  rows.forEach((row, r) => { const after = r > 0 && rows[r - 1][0].width < 100; row.forEach((c, k) => c.items.forEach((i, j) => { on.add(i); const { width: _w, below: _b, newRow: _n, ...b } = blocks[i], slim = c.width < 100; out.push({ ...b, ...(slim && !j ? { width: c.width } : {}), ...(slim && j ? { below: true } : {}), ...(slim && after && !k && !j ? { newRow: true } : {}) }); })); });
  blocks.forEach((b, i) => { if (!on.has(i)) out.splice(Math.min(i, out.length), 0, b); });
  return out;
}
export type Zone = "left" | "right" | "top" | "bottom";
/** Setzt den Baustein `from` neben, über oder unter `to` */
export function drop(blocks: Block[], from: number, to: number, zone: Zone): Block[] {
  if (from === to || !blocks[from] || !blocks[to] || blocks[to].hidden) return blocks;
  const find = (rows: Column[][], i: number) => { for (const [r, row] of rows.entries()) for (const [c, col] of row.entries()) { const j = col.items.indexOf(i); if (j >= 0) return { r, c, j }; } return null; }, rows = rowsOf(blocks.map((b, i) => (i === from ? { ...b, hidden: undefined } : b)));
  const a = find(rows, from)!, beside = zone === "left" || zone === "right"; rows[a.r][a.c].items.splice(a.j, 1); if (!rows[a.r][a.c].items.length) { rows[a.r].splice(a.c, 1); if (!rows[a.r].length) rows.splice(a.r, 1); else if (rows[a.r].length === 1 && (beside || !rows[a.r][0].items.includes(to))) rows[a.r][0].width = 100; }
  const t = find(rows, to)!, row = rows[t.r], after = zone === "right" || zone === "bottom" ? 1 : 0;
  if (beside) { if (row.length >= 4) return blocks; row.splice(t.c + after, 0, { width: 0, items: [from] }); const share = Math.floor(100 / row.length); for (const c of row) c.width = share; }
  else if (row[t.c].width === 100) rows.splice(t.r + after, 0, [{ width: 100, items: [from] }]); else row[t.c].items.splice(t.j + after, 0, from);
  return flatten(blocks.map((b, i) => (i === from ? { ...b, hidden: undefined } : b)), rows).map((b) => { if (b.hidden === undefined) delete b.hidden; return b; });
}
export const widthOf = (blocks: Block[], i: number) => rowsOf(blocks).flat().find((c) => c.items.includes(i))?.width ?? blocks[i]?.width ?? 100;
/** Breite der Spalte eines Bausteins, die Nachbarn rücken zusammen */
export function resize(blocks: Block[], i: number, percent: number): Block[] {
  const rows = rowsOf(blocks), row = rows.find((r) => r.some((c) => c.items.includes(i))); if (!row) return blocks; const col = row.find((c) => c.items.includes(i))!, rest = row.filter((c) => c !== col), MIN = 15;
  if (percent >= 100 && rest.length) { const at = rows.indexOf(row); rows.splice(at, 1, ...row.map((c): Column[] => [{ width: c === col ? 100 : c.width, items: c.items }])); return flatten(blocks, rows); }
  col.width = Math.round(Math.max(MIN, Math.min(100 - rest.length * MIN, percent))); let over = row.reduce((s, c) => s + c.width, 0) - 100; for (const c of [...row.slice(row.indexOf(col) + 1), ...row.slice(0, row.indexOf(col)).reverse()]) { const cut = Math.max(0, Math.min(over, c.width - MIN)); c.width -= cut; over -= cut; }
  return flatten(blocks, rows);
}

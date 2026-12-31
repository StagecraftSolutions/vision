// SYSBOXX von Sommer Cable: Gehäuse mit Reihen aus Frontblechen. Je 2 HE eine Reihe mit 12 Breiteneinheiten (BE). Ohne Browser nutzbar.
// Die Bleche stehen mit ihren Löchern im Plan (`Face.rows`), damit er ohne die Library vollständig bleibt.
import type { Cutout, Make } from "./make.ts";
import { D, fitsD, type Blech, type Connector, type Face } from "./panel.ts";
import type { Part } from "./plan.ts";
import { HE } from "./rack.ts";

/** Frontblech, wie es die Library nennt (rackmanufaktur/sysboxx.json) */
export interface Raw { n: string; s: string; g: string; be: number; kind: "blank" | "d" | "cut" | "mod"; screws: number; holes?: number[][]; cut?: { t: string; x: number; y: number; d?: number; w?: number; h?: number }[]; els?: { t: string; x: number; y: number; l?: string }[]; acc?: string[]; fits?: string }
export interface Sysboxx { plates: Record<string, Raw> }

export const BE = 35.6, WIDE = 12;
/** Höhe einer Reihe (2 HE) und Breite eines Seitenteils mit Rackohr: (482,6 − 12 × 35,6) / 2. Feste Zahlen, weil rack.ts beim Laden noch nicht bereit sein kann */
export const ROW = 88.9, SIDE = 27.7;
/** Leerbleche, die freie Plätze füllen: Artikel, BE, Schrauben */
const FILL: [string, number, number][] = [["syfb2x_l", 12, 10], ["syfb26_l", 6, 12], ["syfb23_l", 3, 6], ["syfb22_l", 2, 4], ["syfb21_l", 1, 4]];
/** Stecker der Library, die ein fertiges Modul in der Zeichnung vertreten */
const LOOK: Record<string, string> = { nl4: "nl4", nl8: "nlt8mpxx", usba: "usb", hdmi: "hdmi", rca: "rca", schuko: "schuko_50", powercon: "pc_out", xlr: "xlr3m", xlrf: "xlr3f" };

export const isSys = (p?: Part) => p?.rack?.role === "sysboxx";
export const heOf = (p: Part) => Math.max(2, Math.round(p.size[1] / HE / 2) * 2);
/** Reihen passend zur Höhe des Gehäuses */
export const rowsOf = (p: Part, f?: Face): Blech[][] => Array.from({ length: heOf(p) / 2 }, (_, r) => f?.rows?.[r] ?? []);
export const used = (row: Blech[]) => row.reduce((n, b) => n + b.be, 0);
/** Leerbleche für den freien Rest einer Reihe */
export function filler(row: Blech[]): { id: string; be: number; screws: number }[] {
  const out: ReturnType<typeof filler> = []; let free = WIDE - used(row); for (const [id, be, screws] of FILL) while (free >= be) { out.push({ id, be, screws }); free -= be; } return out;
}
export function blech(k: string, id: string, raw: Raw): Blech {
  const spots: Blech["spots"] = raw.kind === "d" ? (raw.holes ?? []).map(([x, y, turn]) => ({ t: "d", x, y, w: 24, h: 24, ...(turn ? { turn: true as const } : {}) }))
    : raw.kind === "cut" ? (raw.cut ?? []).map((c) => (c.t === "r" ? { t: "r" as const, x: c.x, y: c.y, w: c.w ?? 10, h: c.h ?? 10 } : { t: "c" as const, x: c.x, y: c.y, w: c.d ?? 10, h: c.d ?? 10 }))
    : (raw.els ?? []).map((e) => ({ t: "m" as const, x: e.x, y: e.y, w: D.w, h: D.h, ...(LOOK[e.t] ? { con: LOOK[e.t] } : {}), ...(e.l ? { label: e.l } : {}) }));
  return { id, art: k, name: raw.s, be: raw.be, screws: raw.screws, spots, ...(raw.kind === "cut" && raw.acc?.length ? { acc: raw.acc } : {}), ...(raw.kind === "cut" && raw.fits ? { fits: raw.fits } : {}) };
}
/** Plätze eines Blechs, in die ein Stecker gehört: D-Löcher und Ausschnitte mit bekannten Steckertypen */
export const open = (b: Blech) => b.spots.flatMap((s, k) => (s.t === "d" || (s.t !== "m" && b.acc) ? [k] : []));
export const takes = (b: Blech, k: number, c: Connector) => (b.spots[k]?.t === "d" ? c.type !== "open" && fitsD(c) : !!b.acc?.includes(c.type));

export interface Place { b: Blech | null; r: number; i: number; x: number; y: number; w: number; h: number }
export interface Front { m: Extract<Make, { kind: "blende" }>; /** Bleche von links nach rechts, ohne `b` füllt ein Leerblech den Platz */ plates: Place[]; /** Fest eingebaute Buchsen und Ausschnitte ohne passenden Stecker */ fixed: Cutout[] }
/** Die ganze Front als Rackblende. Kennung eines Lochs: `Blech:Nummer` */
export function frontOf(p: Part, f?: Face): Front {
  const plates: Place[] = [], cutouts: Cutout[] = [], fixed: Cutout[] = [], he = heOf(p);
  rowsOf(p, f).forEach((row, r) => {
    let x = SIDE; const y = r * ROW;
    row.forEach((b, i) => {
      plates.push({ b, r, i, x, y, w: b.be * BE, h: ROW }); const can = new Set(open(b));
      b.spots.forEach((s, k) => {
        const q = can.has(k) ? b.plugs?.[k] : null, at = { id: `${b.id}:${k}`, x: Math.round((x + s.x) * 100) / 100, y: Math.round((y + s.y) * 100) / 100, w: s.w, h: s.h, ...(s.turn ? { turn: true as const } : {}) };
        if (s.t === "m") fixed.push({ ...at, type: "d", label: s.label ?? "", ...(s.con ? { con: s.con } : {}) });
        else (can.has(k) ? cutouts : fixed).push({ ...at, type: s.t === "d" ? "d" : s.t === "c" ? "rund" : "eckig", label: q?.label ?? "", ...(q ? { con: q.con, name: q.name, ...(q.mount ? { mount: q.mount } : {}) } : {}) });
      });
      x += b.be * BE;
    });
    for (const g of filler(row)) { plates.push({ b: null, r, i: -1, x, y, w: g.be * BE, h: ROW }); x += g.be * BE; }
  });
  return { m: { kind: "blende", he, thick: 2, cutouts }, plates, fixed };
}
/** Stecker aus der bearbeiteten Front zurück in die Bleche */
export function takeOver(rows: Blech[][], cutouts: Cutout[]): Blech[][] {
  const by = new Map(cutouts.map((c) => [c.id, c]));
  return rows.map((row) => row.map((b) => {
    const { plugs: _, ...bare } = b, plugs = b.spots.map((_, k) => { const c = by.get(`${b.id}:${k}`); return c?.con ? { con: c.con, name: c.name ?? c.con, ...(c.label ? { label: c.label } : {}), ...(c.mount ? { mount: c.mount } : {}) } : null; });
    return plugs.some(Boolean) ? { ...bare, plugs } : bare;
  }));
}
/** Verschiebt ein Blech in seiner Reihe oder in eine andere. null: geht nicht */
export function shiftPlate(rows: Blech[][], id: string, dx: number, dy: number): Blech[][] | null {
  const r = rows.findIndex((x) => x.some((b) => b.id === id)); if (r < 0) return null; const i = rows[r].findIndex((b) => b.id === id), b = rows[r][i], out = rows.map((x) => [...x]);
  if (dy) { const to = out[r + dy]; if (!to || used(to) + b.be > WIDE) return null; out[r].splice(i, 1); to.splice(Math.min(i, to.length), 0, b); return out; }
  if (i + dx < 0 || i + dx >= out[r].length) return null; out[r].splice(i, 1); out[r].splice(i + dx, 0, b); return out;
}
/** Material außer Gehäuse und Steckern */
export function goodsIn(rows: Blech[][]): { plates: { id: string; name: string; note?: string }[]; joints: number; strips: number; screws: number } {
  const plates: { id: string; name: string; note?: string }[] = []; let screws = 0;
  for (const row of rows) {
    for (const b of row) { const empty = b.spots.some((s, k) => (s.t === "c" || s.t === "r") && !b.plugs?.[k]); plates.push({ id: b.art, name: b.name, ...(empty && b.fits ? { note: `Stecker nicht enthalten, passend: ${b.fits}` } : {}) }); screws += b.screws; }
    for (const g of filler(row)) { plates.push({ id: g.id, name: `Leerblech ${g.be} BE`, note: "füllt freie Plätze" }); screws += g.screws; }
  }
  const joints = Math.max(0, rows.length - 1); return { plates, joints, strips: 2 * joints, screws };
}

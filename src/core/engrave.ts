// Texte auf Blenden als Umrisse. Dieselben Umrisse gehen in Ansicht, PDF und DXF, in der Werkstatt muss keine Schrift installiert sein.
import type { Font, PathCommand } from "opentype.js";
import { fontFile, LEADING, roughSize, type Text } from "./panel.ts";

export type Point = [number, number];
/** Umriss um die Mitte des Textblocks, y nach unten. `d` für die Zeichnung, `lines` als geschlossene Linienzüge für PDF und DXF */
export interface Outline { w: number; h: number; d: string; lines: Point[][] }

/** Kurven in kurze Strecken teilen, höchstens 0,2 mm lang */
function flatten(cmds: PathCommand[]): Point[][] {
  const out: Point[][] = []; let cur: Point[] = [], x = 0, y = 0;
  const steps = (l: number) => Math.max(2, Math.min(24, Math.ceil(l / 0.2)));
  for (const c of cmds) {
    if (c.type === "M") out.push(cur = [[c.x, c.y]]);
    else if (c.type === "L") cur.push([c.x, c.y]);
    else if (c.type === "Q") { const n = steps(Math.hypot(c.x1 - x, c.y1 - y) + Math.hypot(c.x - c.x1, c.y - c.y1)); for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; cur.push([u * u * x + 2 * u * t * c.x1 + t * t * c.x, u * u * y + 2 * u * t * c.y1 + t * t * c.y]); } }
    else if (c.type === "C") { const n = steps(Math.hypot(c.x1 - x, c.y1 - y) + Math.hypot(c.x2 - c.x1, c.y2 - c.y1) + Math.hypot(c.x - c.x2, c.y - c.y2)); for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; cur.push([u ** 3 * x + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t ** 3 * c.x, u ** 3 * y + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t ** 3 * c.y]); } }
    if (c.type !== "Z") { x = c.x; y = c.y; }
    else if (cur.length) { const a = cur[0], z = cur.at(-1)!; if (cur.length > 1 && Math.hypot(a[0] - z[0], a[1] - z[1]) < 1e-6) cur.pop(); [x, y] = a; }
  }
  return out.filter((l) => l.length > 2);
}

/** Setzt einen Text in dieser Schrift. h ist die Höhe der Großbuchstaben, der Block reicht bis zur letzten Grundlinie */
export function outline(t: Text, font: Font): Outline {
  const rows = t.s.split("\n"), cap = (font.tables.os2?.sCapHeight as number | undefined) || font.unitsPerEm * 0.7, size = (t.h * font.unitsPerEm) / cap, total = t.h * (1 + LEADING * (rows.length - 1));
  const widths = rows.map((l) => font.getAdvanceWidth(l, size)), wide = Math.max(0, ...widths);
  const cmds = rows.flatMap((l, i) => font.getPath(l, t.al === "l" ? 0 : t.al === "r" ? wide - widths[i] : (wide - widths[i]) / 2, -total / 2 + t.h + i * t.h * LEADING, size).commands), lines = flatten(cmds), xs = lines.flat().map((p) => p[0]);
  const a = xs.reduce((m, x) => Math.min(m, x), Infinity), b = xs.reduce((m, x) => Math.max(m, x), -Infinity), dx = xs.length ? -(a + b) / 2 : 0, n = (v: number) => String(Math.round(v * 1000) / 1000);
  const d = cmds.map((c) => (c.type === "Z" ? "Z" : c.type === "Q" ? `Q${n(c.x1 + dx)} ${n(c.y1)} ${n(c.x + dx)} ${n(c.y)}` : c.type === "C" ? `C${n(c.x1 + dx)} ${n(c.y1)} ${n(c.x2 + dx)} ${n(c.y2)} ${n(c.x + dx)} ${n(c.y)}` : `${c.type}${n(c.x + dx)} ${n(c.y)}`)).join("");
  return { w: xs.length ? b - a : 0, h: total, d, lines: lines.map((l) => l.map(([x, y]) => [x + dx, y])) };
}

/** Geladene Schriften und fertige Umrisse. Fehlt eine Schrift, liefert `of` null und die Größe ist geschätzt */
export class Engraver {
  private fonts = new Map<string, Font>(); private made = new Map<string, Outline>();
  add(file: string, font: Font) { this.fonts.set(file, font); }
  missing(texts: Text[]): string[] { return [...new Set(texts.map(fontFile))].filter((f) => !this.fonts.has(f)); }
  of(t: Text): Outline | null {
    const file = fontFile(t), font = this.fonts.get(file); if (!font) return null;
    const key = JSON.stringify([file, t.h, t.al, t.s]); let o = this.made.get(key); if (!o) { if (this.made.size > 500) this.made.clear(); this.made.set(key, o = outline(t, font)); } return o;
  }
  size = (t: Text): [number, number] => { const o = this.of(t); return o ? [o.w, o.h] : roughSize(t); };
}

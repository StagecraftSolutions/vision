// Was auf einer Rackblende sitzt: Stecker, gravierte Texte, Beschriftungsstreifen. Dazu Hilfslinien beim Verschieben. Ohne Browser nutzbar.
// Lage immer in mm ab der linken oberen Ecke der Front bis zur Mitte des Elements, wie im Steckerfeld-Editor der Rack-Manufaktur.
import type { Item, Part, Plan } from "./plan.ts";
import type { End } from "./wiring.ts";
import { FRONT, HE } from "./rack.ts";

/** Bohrung oder Ausschnitt, x und y ab der Mitte des Steckers. c: großes Loch, h: Schraubenloch, r: rechteckig */
export interface Hole { t: "c" | "h" | "r"; x?: number; y?: number; d?: number; w?: number; h?: number }
/** Einbaumaß der D-Form: Flansch 26 × 31 mm, Loch 24 mm, zwei Schrauben schräg gegenüber */
export const D = { w: 26, h: 31 };
export const D_HOLES: Hole[] = [{ t: "c", d: 24 }, { t: "h", x: 9.5, y: -12, d: 3.2 }, { t: "h", x: -9.5, y: 12, d: 3.2 }];

/** Steckverbinder der Library (rackmanufaktur/connectors.json), so weit Vision ihn braucht */
export interface Connector {
  n: string; s: string; mk?: string; art?: string; type: string; fit: string; fp?: { w: number; h: number; cut: Hole[] } | null; mount?: string;
  b3d?: { front?: { height?: number; flange?: number }; body?: { depth?: number; d?: number; w?: number; h?: number }; rear?: { depth?: number } } | null;
  /** Rückseite: Anschlussart (löten, schrauben …) oder Gegenstück zum Stecken */
  sides?: { front?: End | null; rear?: End | null } | null;
}
export interface Connectors { types: Record<string, { n: string; s: string; def: string }>; connectors: Record<string, Connector> }
/** Flansch und Löcher eines Steckers */
export const footprint = (c?: Connector): { w: number; h: number; cut: Hole[] } => (c?.fit === "fp" && c.fp ? c.fp : { ...D, cut: D_HOLES });
/** Passt in ein fertiges D-Loch: D-Form oder klein genug für eine gebohrte D-Blindplatte */
export function fitsD(c: Connector): boolean {
  const f = c.fit === "fp" ? c.fp : null; return !f || (f.w <= 24 && f.h <= 24 && f.cut.length === 1 && f.cut[0].t === "c" && !f.cut[0].x && !f.cut[0].y);
}
/** Einbautiefe eines Steckers hinter der Blende, ohne Angabe 22 mm */
export const depthOf = (c?: Connector) => Math.max(c?.b3d?.body?.depth ?? 22, c?.b3d?.rear?.depth ?? 0);

/** Gruppen der Steckerauswahl, in dieser Reihenfolge */
export const GROUPS: [string, RegExp][] = [
  ["Strom", /^(true1|pcon|schuko|iec)/], ["Audio und Licht", /^(xlr|dmx|jack|rca)/], ["Lautsprecher", /^nl/], ["Netzwerk, Video, Funk", /^(rj45|ocon|hdmi|usb|bnc|sma)/], ["Drehstrom und Einspeisung", /^(cee|powerlock|cpot)/], ["Multipin", /^(han|lk)/], ["Abdeckung", /^blank/],
];

/** Stecker in einem fertigen D-Loch. Name als Rückfall, falls die Library ihn nicht mehr kennt */
export interface Plug { con: string; name: string; label?: string; mount?: "hinten" }
/** Gravur oder Druck. h ist die Höhe der Großbuchstaben, al richtet mehrere Zeilen aus */
export interface Text { id: string; s: string; x: number; y: number; h: number; font: string; b?: true; al?: "l" | "r" }
/** Beschriftungsstreifen: `div` Felder mit `lines` Zeilen im Abstand `pitch`, Mitte um `offset` verschoben */
export interface Strip { div: number; lines: number; pitch: number; offset: number; w: number; h: number; cells: string[][] }
/** Bestückung eines Library-Teils im Plan */
export interface Face { plugs?: (Plug | null)[]; strip?: Strip; /** Frontbleche einer SYSBOXX, je 2 HE eine Reihe */ rows?: Blech[][] }
/** Frontblech einer SYSBOXX. `art`: Artikel der Library. Lage der Löcher ab der linken oberen Ecke des Blechs. d: D-Loch, c: rund, r: eckig, m: fest eingebaute Buchse. `acc`: Steckertypen für einen Ausschnitt */
export interface Blech { id: string; art: string; name: string; be: number; screws: number; spots: { t: "d" | "c" | "r" | "m"; x: number; y: number; w: number; h: number; turn?: true; con?: string; label?: string }[]; acc?: string[]; fits?: string; plugs?: (Plug | null)[] }

export const FONTS: Record<string, { name: string; weights: number[] }> = {
  barlow: { name: "Barlow", weights: [400, 700] }, "barlow-condensed": { name: "Barlow Condensed", weights: [500, 700] }, "ibm-plex-sans": { name: "IBM Plex Sans", weights: [400, 700] },
  "ibm-plex-mono": { name: "IBM Plex Mono", weights: [400, 700] }, "roboto-slab": { name: "Roboto Slab", weights: [400, 700] }, "allerta-stencil": { name: "Allerta Stencil", weights: [400] },
};
/** Datei der Schrift, z. B. barlow-700 */
export const fontFile = (t: Pick<Text, "font" | "b">) => { const f = FONTS[t.font] ? t.font : "barlow", w = FONTS[f].weights; return `${f}-${t.b && w[1] ? w[1] : w[0]}`; };
/** Zeilenabstand in Buchstabenhöhen */
export const LEADING = 1.55;
/** Größe eines Textes, solange seine Schrift nicht geladen ist: Höhe genau, Breite geschätzt */
export const roughSize = (t: Text): [number, number] => { const l = t.s.split("\n"); return [Math.max(...l.map((x) => x.length)) * t.h * 0.62, t.h + (l.length - 1) * t.h * LEADING]; };

const str = (v: unknown, max: number) => typeof v === "string" && v.length <= max, num = (v: unknown, a: number, b: number) => typeof v === "number" && Number.isFinite(v) && v >= a && v <= b;
export const validHole = (q: Hole) => !!q && ["c", "h", "r"].includes(q.t) && [q.x, q.y].every((v) => v === undefined || num(v, -1000, 1000)) && (q.t === "r" ? num(q.w, 0.1, 1000) && num(q.h, 0.1, 1000) : num(q.d, 0.1, 1000));
export const validText = (t: Text) => str(t?.id, 100) && str(t.s, 400) && num(t.x, -1000, 1000) && num(t.y, -1000, 1000) && num(t.h, 0.5, 100) && str(t.font, 40) && (t.b === undefined || t.b === true) && [undefined, "l", "r"].includes(t.al);
const validPlug = (p: Plug | null) => p === null || (str(p?.con, 80) && str(p.name, 200) && (p.label === undefined || str(p.label, 200)) && [undefined, "hinten"].includes(p.mount));
const validStrip = (s: Strip) => num(s?.div, 1, 48) && num(s.lines, 1, 4) && Number.isInteger(s.div) && Number.isInteger(s.lines) && num(s.pitch, 1, 500) && num(s.offset, -300, 300) && num(s.w, 10, 480) && num(s.h, 3, 22.2) && Array.isArray(s.cells) && s.cells.length === s.div && s.cells.every((c) => Array.isArray(c) && c.length === s.lines && c.every((x) => str(x, 200)));
const opt = (v: unknown, max: number) => v === undefined || str(v, max);
const validBlech = (b: Blech) => str(b?.id, 100) && str(b.art, 100) && str(b.name, 200) && num(b.be, 1, 12) && num(b.screws, 0, 100) && opt(b.fits, 300) && (b.acc === undefined || (Array.isArray(b.acc) && b.acc.every((x) => str(x, 80)))) && (b.plugs === undefined || (Array.isArray(b.plugs) && b.plugs.length <= 50 && b.plugs.every(validPlug)))
  && Array.isArray(b.spots) && b.spots.length <= 50 && b.spots.every((s) => ["d", "c", "r", "m"].includes(s?.t) && num(s.x, 0, 500) && num(s.y, 0, 100) && num(s.w, 1, 500) && num(s.h, 1, 100) && [undefined, true].includes(s.turn) && opt(s.con, 80) && opt(s.label, 200));
const validRows = (l: Blech[][]) => Array.isArray(l) && l.length <= 10 && l.every((r) => Array.isArray(r) && r.every(validBlech) && r.reduce((n, b) => n + b.be, 0) <= 12);
export const validFace = (f: Face) => !!f && typeof f === "object" && (f.plugs === undefined || (Array.isArray(f.plugs) && f.plugs.length <= 200 && f.plugs.every(validPlug))) && (f.strip === undefined || validStrip(f.strip)) && (f.rows === undefined || validRows(f.rows));

/** Nutzbare Breite, auf die Rackmanufaktur und fertige Steckerfelder ihre D-Löcher verteilen */
const SPAN = 436.6;
export const pitchOf = (div: number) => Math.round((SPAN / Math.max(1, div)) * 100) / 100;
/** Mitten der D-Löcher eines fertigen Steckerfelds, zeilenweise von links oben */
export const gridOf = ([cols, rows]: [number, number]) => Array.from({ length: cols * rows }, (_, k) => ({ x: Math.round((FRONT / 2 + ((k % cols) - (cols - 1) / 2) * (SPAN / cols)) * 100) / 100, y: (Math.floor(k / cols) + 0.5) * HE }));

export const newStrip = (div = 12, lines = 2): Strip => ({ div, lines, pitch: pitchOf(div), offset: 0, w: 430, h: 20, cells: Array.from({ length: div }, () => Array<string>(lines).fill("")) });
/** Andere Teilung oder Zeilenzahl, vorhandene Texte bleiben an ihrem Feld */
export const resize = (s: Strip, div: number, lines: number): Strip => ({ ...s, div, lines, pitch: div === s.div ? s.pitch : pitchOf(div), cells: Array.from({ length: div }, (_, i) => Array.from({ length: lines }, (_, k) => s.cells[i]?.[k] ?? "")) });
/** Der Streifen als Texte auf der Blende. `size` misst einen Text, zu breite werden kleiner */
export function stripTexts(s: Strip, H: number, size: (t: Text) => [number, number] = roughSize): Text[] {
  const cap = Math.min((s.h / s.lines) * 0.42, 3.4);
  return s.cells.flatMap((c, i) => c.flatMap((text, k): Text[] => {
    if (!text.trim()) return []; const x = FRONT / 2 + s.offset + (i - (s.div - 1) / 2) * s.pitch, t: Text = { id: `${i}.${k}`, s: text, x, y: H / 2 + s.h * ((k + 0.5) / s.lines - 0.5), h: cap, font: "barlow-condensed", b: true };
    const [w] = size(t), room = 2 * Math.min(s.pitch / 2, x - (FRONT - s.w) / 2, (FRONT + s.w) / 2 - x) - 1.5; return [w > room && room > 0 ? { ...t, h: (cap * room) / w } : t];
  }));
}

/** Stückliste der Stecker, eigene Blenden und bestückte Steckerfelder zusammen */
export function plugList(items: Item[], parts: Record<string, Part>): { name: string; count: number }[] {
  const n = new Map<string, number>(), add = (name: string) => n.set(name, (n.get(name) ?? 0) + 1);
  for (const i of items) { const m = parts[i.part]?.make; for (const p of [...(i.face?.plugs ?? []), ...(i.face?.rows?.flat().flatMap((b) => b.plugs ?? []) ?? [])]) if (p) add(p.name); if (m?.kind === "blende") for (const c of m.cutouts) if (c.con) add(c.name ?? c.con); }
  return [...n].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true }));
}
/** Sitzen auf dieser eigenen Blende Stecker? Dann braucht sie Tiefe */
export const wired = (p: Part) => p.make?.kind === "blende" && p.make.cutouts.some((c) => c.con && c.con !== "blank");
export const usesPlugs = (plan: Plan) => plugList(plan.items, plan.parts).length > 0 || Object.values(plan.parts).some(wired);

// ---------- Hilfslinien ----------
/** Element auf der Blende mit Mitte und Größe */
export interface Box { x: number; y: number; w: number; h: number }
export interface Guide { a: [number, number]; b: [number, number]; kind: "mitte" | "kante" | "abstand" | "spiegel"; text?: string }
export interface AlignOptions { guides: boolean; /** Rasterweite in mm, 0 = aus */ grid: number; /** Raster ab Blendenmitte oder ab der linken oberen Ecke */ from: "mitte" | "ecke"; /** Fangbereich in mm */ reach: number }
const r2 = (x: number) => Math.round(x * 100) / 100;
/**
 * Rückt ein gezogenes Element zurecht. Hilfslinien gehen vor: Kanten und Mitten der anderen, Blendenmitte, gespiegelt zur Mitte, gleiche Abstände
 * in der Reihe. Sonst gilt das Raster, ohne Raster halbe Millimeter.
 */
export function align(me: Box, others: Box[], H: number, o: AlignOptions): { x: number; y: number; guides: Guide[] } {
  type Hit = { d: number; at: number; draw: ((x: number, y: number) => Guide[])[] }; const best: { x: Hit | null; y: Hit | null } = { x: null, y: null }, W = FRONT, hw = me.w / 2, hh = me.h / 2;
  const left = (b: Box) => b.x - b.w / 2, right = (b: Box) => b.x + b.w / 2, top = (b: Box) => b.y - b.h / 2, low = (b: Box) => b.y + b.h / 2;
  const cand = (ax: "x" | "y", at: number, draw: Hit["draw"][number], late = 0) => {
    const d = Math.abs(me[ax] - at); if (d > o.reach) return; const b = best[ax];
    if (b && Math.abs(b.at - at) < 1e-6) { b.draw.push(draw); b.d = Math.min(b.d, d + late); } else if (!b || d + late < b.d - 1e-6) best[ax] = { d: d + late, at, draw: [draw] };
  };
  if (o.guides) {
    // Die Blendenmitte knapp hinter den Nachbarn, damit bei Gleichstand der Nachbar gewinnt
    cand("x", W / 2, () => [{ a: [W / 2, -6], b: [W / 2, H + 6], kind: "mitte" }], 0.2); cand("y", H / 2, () => [{ a: [-6, H / 2], b: [W + 6, H / 2], kind: "mitte" }], 0.2);
    for (const q of others) {
      // Gleich große Elemente fluchten an beiden Kanten und in der Mitte zugleich, dann genügt die Mittellinie
      const up = (at: number) => (_: number, y: number): Guide[] => [{ a: [at, Math.min(y - hh, top(q)) - 3], b: [at, Math.max(y + hh, low(q)) + 3], kind: "kante" }], across = (at: number) => (x: number): Guide[] => [{ a: [Math.min(x - hw, left(q)) - 3, at], b: [Math.max(x + hw, right(q)) + 3, at], kind: "kante" }];
      cand("x", q.x, up(q.x)); if (Math.abs(q.w - me.w) > 0.01) { cand("x", left(q) + hw, up(left(q))); cand("x", right(q) - hw, up(right(q))); }
      cand("y", q.y, across(q.y)); if (Math.abs(q.h - me.h) > 0.01) { cand("y", top(q) + hh, across(top(q))); cand("y", low(q) - hh, across(low(q))); }
      if (Math.abs(q.x - W / 2) > 0.5) cand("x", W - q.x, (x, y) => [{ a: [W / 2, -6], b: [W / 2, H + 6], kind: "mitte" }, { a: [q.x, q.y], b: [x, y], kind: "spiegel" }], 0.1);
    }
    // Gleiche Abstände zu den Nachbarn in derselben Reihe
    const row = others.filter((q) => top(q) < me.y + hh && me.y - hh < low(q)), [l1, l2] = row.filter((q) => right(q) <= me.x - hw + o.reach).sort((a, b) => right(b) - right(a)), [r1, r2b] = row.filter((q) => left(q) >= me.x + hw - o.reach).sort((a, b) => left(a) - left(b));
    const gap = (a: Box | null, b: Box | null) => (x: number, y: number): Guide => { const p = a ?? { ...me, x, y }, q = b ?? { ...me, x, y }, at = (Math.max(top(p), top(q)) + Math.min(low(p), low(q))) / 2; return { a: [right(p), at], b: [left(q), at], kind: "abstand", text: r2(left(q) - right(p)).toLocaleString("de") }; };
    const pair = (f: ReturnType<typeof gap>, g: ReturnType<typeof gap>) => (x: number, y: number) => [f(x, y), g(x, y)];
    if (l1 && r1 && left(r1) - right(l1) > me.w) cand("x", (right(l1) + left(r1)) / 2, pair(gap(l1, null), gap(null, r1)));
    if (l1 && l2 && left(l1) - right(l2) > 0.5) cand("x", right(l1) + left(l1) - right(l2) + hw, pair(gap(l2, l1), gap(l1, null)));
    if (r1 && r2b && left(r2b) - right(r1) > 0.5) cand("x", left(r1) - (left(r2b) - right(r1)) - hw, pair(gap(null, r1), gap(r1, r2b)));
  }
  const step = (v: number, zero: number) => (o.grid ? zero + Math.round((v - zero) / o.grid) * o.grid : Math.round(v * 2) / 2), mid = o.from === "mitte";
  const x = r2(best.x?.at ?? step(me.x, mid ? W / 2 : 0)), y = r2(best.y?.at ?? step(me.y, mid ? H / 2 : 0)), seen = new Set<string>();
  const guides = [...(best.x?.draw ?? []), ...(best.y?.draw ?? [])].flatMap((f) => f(x, y)).filter((g) => { const k = JSON.stringify(g); return !seen.has(k) && !!seen.add(k); });
  // Von mehreren Spiegelpartnern genügt der nächste
  const mirror = guides.filter((g) => g.kind === "spiegel").sort((a, b) => Math.abs(a.a[1] - y) - Math.abs(b.a[1] - y))[0];
  return { x, y, guides: guides.filter((g) => g.kind !== "spiegel" || g === mirror) };
}

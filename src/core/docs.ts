// Setzt Dokumente aus Bausteinen auf Blätter: Texte mit Variablen, Tabellen, Ansichten, Patch, Line-Array. Ohne Browser nutzbar.
// Bilder der Ansichten bestellt es nur (`needs`), gezeichnet werden sie von der 3D-Ansicht. Beschreibung: docs/plaene.md
import { Quaternion, Vector3 } from "three";
import { arrayOf, guide, hits, itemsOf, setupOf, sideOf, type LineArray, type Setup, type Side } from "./array.ts";
import { bounds } from "./build.ts";
import { deckParts } from "./deckparts.ts";
import { deckOf, hull, shadow } from "./decks.ts";
import { rowsOf, sheetOf, type Block, type Doc, type Free, type PatchColumn, type ViewPart, type ViewSide } from "./docmodel.ts";
import { feet } from "./feet.ts";
import { earAt, floorAt, slopes } from "./floor.ts";
import { ours } from "./house.ts";
import { clip, MM, textWidth, wrap, type Op, type Sheet } from "./paper.ts";
import { fixtures, universes, type Fixture } from "./patch.ts";
import { address, grouped } from "./patchgroups.ts";
import { activeItems, extent, LAYERS, materials, scenic, type Item, type Layer, type Plan } from "./plan.ts";
import { runs, type Runs } from "./runs.ts";
import { earLine, listenOf, membersOf, section } from "./section.ts";
import { mates } from "./snap.ts";
import { bandsIn, dB, energy, loudest, peak } from "./sound.ts";

// ---------- Was ein Dokument über den Plan weiß ----------
export interface ArrayInfo { a: LineArray; setup: Setup; side: Side; name: string; ids: string[] }
export interface Source { plan: Plan; items: Item[]; runs: Runs; list: Fixture[]; arrays: ArrayInfo[]; /** höchste Bühne in mm */ deck: number; vars: Variable[] }
export interface Variable { name: string; label: string; group: string; value: string }
const nr = (x: number, d = 2) => x.toLocaleString("de", { maximumFractionDigits: d }).replace("-", "−").replace(/^−0$/, "0"), m = (mm: number, d = 2) => `${(mm / 1000).toLocaleString("de", { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−")} m`, deg = (x: number) => `${nr(x, 1)}°`, kilo = (x: number) => `${nr(x, x < 100 ? 1 : 0)} kg`;
const day = (s?: string) => { const d = s?.match(/^(\d{4})-(\d\d)-(\d\d)$/); return d ? `${+d[3]}.${+d[2]}.${d[1]}` : s ?? ""; };

export function source(plan: Plan, now = new Date()): Source {
  const items = activeItems(plan), parts = plan.parts, all = mates(items, parts), r = runs(items, parts, plan.runs, all), list = fixtures(items, parts), arrays: ArrayInfo[] = [], seen = new Set<string>();
  for (const i of items) { if (seen.has(i.id) || !parts[i.part].docks.some((d) => d.system.startsWith("rig-"))) continue; const a = arrayOf(i.id, items, parts, all); if (!a) continue; const ids = membersOf(a); for (const x of ids) seen.add(x); const setup = setupOf(a, parts), side = sideOf(itemsOf(a), parts, setup); arrays.push({ a, setup, side, name: "", ids }); }
  arrays.sort((x, y) => x.side.origin.x - y.side.origin.x); const n = arrays.length; arrays.forEach((x, k) => { x.name = n === 1 ? "Line-Array" : n === 2 ? `Line-Array ${k ? "rechts" : "links"}` : `Line-Array ${k + 1}`; });
  const decks = items.map((i) => deckOf(i, parts)).filter((d) => !!d), deck = Math.max(0, ...decks.map((d) => d.y));
  const sizes = new Map<number, typeof decks>(); for (const d of decks) (sizes.get(d.y) ?? sizes.set(d.y, []).get(d.y)!).push(d);
  const main = [...sizes.values()].map((l) => ({ l, area: l.reduce((s, d) => s + d.w * d.d, 0) })).sort((a, b) => b.area - a.area)[0], box = main && hull(main.l);
  let kg = 0, open = 0; for (const i of ours(items)) { if (scenic(parts[i.part])) continue; const w = parts[i.part].weightKg; if (w) kg += w; else open++; }
  const a = plan.about ?? {}, uni = universes(list), lamps = list.filter((f) => parts[f.item.part].beam).length, V = (name: string, label: string, group: string, value: string | number): Variable => ({ name, label, group, value: String(value) });
  const vars = [
    V("Projekt", "Name des Plans", "Projekt", plan.name), V("Kunde", "Auftraggeber", "Projekt", a.client ?? ""), V("Ort", "Veranstaltungsort", "Projekt", a.place ?? ""), V("Anschrift", "Anschrift des Orts", "Projekt", a.address ?? ""), V("Datum", "Tag der Veranstaltung", "Projekt", day(a.date)), V("Datum bis", "Letzter Tag", "Projekt", day(a.until)),
    V("Zeitraum", "Ein Tag oder von bis", "Projekt", a.until && a.until !== a.date ? `${day(a.date)} bis ${day(a.until)}` : day(a.date)), V("Erstellt von", "Planung", "Projekt", a.author ?? ""), V("Ansprechpartner", "Kontakt vor Ort", "Projekt", a.contact ?? ""), V("Beschreibung", "Projektbeschreibung", "Projekt", a.text ?? ""),
    V("Heute", "Datum des Ausdrucks", "Dokument", now.toLocaleDateString("de")), V("Stand", "Letzte Änderung am Plan", "Dokument", plan.updated ? new Date(plan.updated).toLocaleString("de", { dateStyle: "short", timeStyle: "short" }) : ""), V("Dokument", "Name des Dokuments", "Dokument", ""), V("Seite", "Seitenzahl", "Dokument", ""), V("Seiten", "Zahl der Seiten", "Dokument", ""),
    V("Bühnenmaß", "Breite × Tiefe der größten Ebene", "Aufbau", box ? `${nr((box.x1 - box.x0) / 1000)} × ${nr((box.z1 - box.z0) / 1000)} m` : ""), V("Bühnenhöhe", "Oberkante der größten Ebene", "Aufbau", box ? m(main.l[0].y) : ""), V("Bühnenfläche", "Alle Podeste", "Aufbau", decks.length ? `${nr(decks.reduce((s, d) => s + d.w * d.d, 0) / 1e6, 1)} m²` : ""), V("Anzahl Podeste", "", "Aufbau", decks.length),
    V("Gesamtgewicht", "Alle Teile mit Gewichtsangabe", "Aufbau", kg ? `${open ? "mindestens " : ""}${kilo(Math.round(kg))}` : ""), V("Anzahl Teile", "", "Aufbau", ours(items).length), V("Raum", "Breite × Tiefe × Höhe", "Aufbau", `${nr(plan.room.width / 1000, 1)} × ${nr(plan.room.depth / 1000, 1)} × ${nr(plan.room.height / 1000, 1)} m`),
    V("Anzahl Lampen", "", "Licht", lamps), V("Anzahl Universen", "", "Licht", uni.length), V("Kanäle", "Belegte DMX-Kanäle", "Licht", uni.reduce((s, x) => s + x.used, 0)), V("Anzahl Trassen", "Traversenstrecken", "Licht", r.list.filter((x) => x.ends).length), V("Anzahl Line-Arrays", "", "Ton", arrays.length),
    ...(a.more ?? []).filter((x) => x.name.trim()).map((x) => V(x.name.trim(), "", "Eigene", x.value)),
  ];
  return { plan, items, runs: r, list, arrays, deck, vars };
}
/** Setzt Variablen in geschweiften Klammern ein. Unbekannte bleiben stehen, damit ein Tippfehler auffällt */
export function fill(s: string, vars: Map<string, string>): string { let t = s; for (let k = 0; k < 3 && t.includes("{"); k++) { const n = t.replace(/\{([^{}\n]+)\}/g, (all, x: string) => vars.get(x.trim().toLowerCase()) ?? all); if (n === t) break; t = n; } return t; }

// ---------- Ansichten ----------
type Box2 = { x0: number; y0: number; x1: number; y1: number };
/** Bild, das gebraucht wird: Ansicht, sichtbare Teile und Ausschnitt in mm, bei 3D nur das Seitenverhältnis */
export interface Need { key: string; side: ViewSide; ids: string[]; frame: Box2; ratio: number; px: number }
/** Rechts und oben auf dem Blatt */
export const flat = (side: ViewSide, x: number, y: number, z: number): [number, number] => (side === "oben" ? [x, -z] : side === "seite" ? [-z, y] : side === "hinten" ? [-x, y] : [x, y]);
/** Alles, was unter dieser Höhe beginnt, gehört zur Bühne, der Rest hängt oder liegt auf dem Dach */
export const cutAt = (s: Source) => s.deck + 1900;
export function shown(s: Source, part: ViewPart = "alles"): Item[] {
  if (part === "alles") return s.items; const cut = cutAt(s), parts = s.plan.parts, over = (i: Item) => { const b = bounds([i], parts); return b.min.y > cut || (parts[i.part].layer === "dach" && b.max.y > cut) || (b.max.y > cut && (s.runs.of.get(i.id)?.kind ?? "boden") !== "boden" && !parts[i.part].docks.some((d) => /^truss-/.test(d.system)) && b.min.y > s.deck + 600); };
  return s.items.filter((i) => over(i) === (part === "oben"));
}
const SCALES = [1, 2, 5, 10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 1000, 2000, 5000];
/** Größter üblicher Maßstab, in den `w` × `h` mm der Wirklichkeit auf das Blatt passt */
export const scaleFor = (w: number, h: number, pw: number, ph: number) => SCALES.find((k) => w / k <= pw && h / k <= ph) ?? Math.ceil(Math.max(w / pw, h / ph) / 1000) * 1000;

// ---------- Satz ----------
interface Chunk { h: number; draw: (x: number, y: number) => Op[]; /** steht auf jeder neuen Seite wieder darüber */ head?: Chunk; /** nicht vom nächsten trennen */ stick?: true }
export interface PageBox { at: number; x: number; y: number; w: number; h: number }
export interface Composed { sheets: Sheet[]; boxes: PageBox[][]; needs: Need[] }
const GREY = "#5c6670", RULE = "#c4cbd2", SOFT = "#f1f4f7", DARK = "#1f2529", RED = "#b3261e";
const SIZE = { small: 0.85, normal: 1, large: 1.35 };
const lead = (pt: number) => pt * MM * 1.32;
/** Abstufung der Schallfarben, hell ist laut. Je 3 dB eine Stufe, wie in der Ansicht */
const STEP = 3, RAMP = ["#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e", "#0d2d5c", "#0d203e"], QUIET = "#0f1624";
const stepOf = (d: number) => Math.min(RAMP.length, Math.max(0, Math.floor(-d / STEP + 1e-6)));

interface Cell { s: string; b?: boolean; c?: string }
interface Col { w: number; right?: boolean; title?: string }
/** Tabelle mit wiederholtem Kopf. `w` sind Anteile */
function table(width: number, cols: Col[], rows: (Cell | string)[][], pt: number, o: { head?: boolean; lines?: boolean } = {}): Chunk[] {
  const sum = cols.reduce((s, c) => s + c.w, 0), PAD = 1.2, ws = cols.map((c) => c.w / sum * width), xs = ws.map((_, k) => ws.slice(0, k).reduce((s, w) => s + w, 0)), L = lead(pt);
  const row = (cells: (Cell | string)[], head = false): Chunk => {
    const at = cells.map((c, k) => { const x = typeof c === "string" ? { s: c } : c; return { ...x, rows: wrap(x.s, ws[k] - 2 * PAD, pt, head || !!x.b) }; }), h = Math.max(1, ...at.map((a) => a.rows.length)) * L + 1.7;
    return { h, ...(head ? { stick: true as const } : {}), draw: (x, y) => [...(head ? [{ t: "rect" as const, x, y, w: width, h, fill: SOFT }] : []), ...at.flatMap((a, k) => a.rows.flatMap((r, i) => r.spans.map((sp): Op => ({ t: "text", x: x + xs[k] + (cols[k].right ? ws[k] - PAD - r.w : PAD) + sp.x, y: y + 0.85 + i * L + pt * MM * 0.98, s: sp.s, pt, ...(sp.b ? { b: true as const } : {}), c: a.c ?? DARK })))), { t: "line", p: [[x, y + h], [x + width, y + h]], w: head ? 0.3 : 0.12, c: head ? GREY : RULE }] };
  };
  const head = o.head ? row(cols.map((c) => c.title ?? ""), true) : null, body = rows.map((r) => row(r)); if (head) for (const c of body) c.head = head; return head ? [head, ...body] : body;
}
const para = (s: string, width: number, pt: number, o: { b?: boolean; c?: string; align?: Block["align"] } = {}): Chunk[] => wrap(s, width, pt, o.b).map((r) => ({ h: lead(pt), draw: (x, y) => r.spans.map((sp): Op => ({ t: "text", x: x + (o.align === "center" ? (width - r.w) / 2 : o.align === "right" ? width - r.w : 0) + sp.x, y: y + pt * MM, s: sp.s, pt, ...(sp.b ? { b: true as const } : {}), c: o.c ?? DARK })) }));
const space = (h: number): Chunk => ({ h, draw: () => [] });
/** Maßlinie mit Strichen und Text. `up`: senkrecht */
function dim(a: number, b: number, at: number, s: string, up = false, pt = 7): Op[] { const P = (x: number, y: number): [number, number] => (up ? [y, x] : [x, y]), w = textWidth(s, pt), mid = (a + b) / 2, room = Math.abs(b - a) > w + 2; return [{ t: "line", p: [P(a, at), P(b, at)], w: 0.12, c: GREY }, ...[a, b].map((x): Op => ({ t: "line", p: [P(x - 0.8, at + (up ? -0.8 : 0.8)), P(x + 0.8, at - (up ? -0.8 : 0.8))], w: 0.25, c: DARK })), up ? { t: "text", x: at - 0.9, y: mid + w / 2, s, pt, c: DARK, r: 90 } : { t: "text", x: room ? mid - w / 2 : Math.max(a, b) + 1.2, y: at - 0.9, s, pt, c: DARK }]; }
const plate = (x: number, y: number, s: string, pt: number, o: { mid?: boolean; b?: boolean; c?: string } = {}): Op[] => { const w = textWidth(s, pt, o.b), h = pt * MM, X = o.mid ? x - w / 2 : x; return [{ t: "rect", x: X - 0.6, y: y - h * 0.5 - 0.5, w: w + 1.2, h: h + 1, fill: "#ffffff" }, { t: "text", x: X, y: y + h * 0.36, s, pt, c: o.c ?? DARK, ...(o.b ? { b: true as const } : {}) }]; };

const PATCH: Record<PatchColumn, [string, number]> = { nr: ["Nr.", 7], name: ["Gerät", 32], mode: ["Modus", 20], n: ["Kan.", 8], from: ["Adresse", 15], to: ["bis", 9], run: ["Trasse", 20], pos: ["Lage links/rechts", 16], text: ["Hinweis", 22] };
export const PATCH_COLUMNS = Object.entries(PATCH).map(([k, [name]]) => [k as PatchColumn, name] as const);
export const BLOCK_NAME: Record<Block["type"], string> = { logo: "Logo", title: "Überschrift", text: "Text", meta: "Angaben", table: "Tabelle", view: "Ansicht", stage: "Bühnenbauplan", patch: "Patchliste", runs: "Trassen", material: "Materialliste", arrayDraw: "Line-Array: Seitenansicht", arrayTable: "Line-Array: Winkel", arrayField: "Line-Array: Beschallung", arraySteps: "Line-Array: Aufbau", notes: "Hinweise", signature: "Unterschrift", spacer: "Abstand", pagebreak: "Seitenumbruch" };

export function compose(doc: Doc, s: Source): Composed {
  const l = doc.layout, [W, H] = sheetOf(l.paper), parts = s.plan.parts, needs = new Map<string, Need>(), vars = new Map(s.vars.map((v) => [v.name.toLowerCase(), v.value])); vars.set("dokument", doc.name);
  const box = { x: l.marginLeft, y: l.marginTop, w: Math.max(20, W - l.marginLeft - l.marginRight), b: H - l.marginBottom - (l.footer || l.pageNumbers ? 7 : 0) }, full = box.b - box.y, sheets: Sheet[] = [], boxes: PageBox[][] = [], BASE = l.fontSize, text = (t = "") => fill(t, vars), none = (t: string, w: number) => para(t, w, BASE, { c: GREY });
  // „Seite“ und „Seiten“ stehen erst am Ende fest
  const sheet = (k: number) => { while (sheets.length <= k) { sheets.push({ w: W, h: H, ops: [] }); boxes.push([]); } return sheets[k]; }; sheet(0);

  const head = (t: string, w: number, pt = BASE * 1.25): Chunk[] => para(t, w, pt, { b: true, c: l.color }).map((c) => ({ ...c, h: c.h + 1, stick: true as const }));
  const view = (b: Block, w: number, left: number): Chunk[] => {
    const side = b.side ?? "3d", three = side === "3d", items = shown(s, b.part); if (!items.length) return none("Im Plan ist noch nichts, was diese Ansicht zeigen kann.", w);
    const h = Math.min(full, b.height || (left > 60 ? left : full)), px = Math.round(Math.min(2600, w / 25.4 * 170)), ids = items.map((i) => i.id);
    if (three) { const ph = Math.min(h, b.height || w * 0.62), key = `3d:${w.toFixed(0)}x${ph.toFixed(0)}:${ids.length}:${b.part ?? "alles"}`; needs.set(key, { key, side, ids, frame: { x0: 0, y0: 0, x1: 0, y1: 0 }, ratio: w / ph, px }); return [{ h: ph, draw: (x, y) => [{ t: "img", x, y, w, h: ph, src: key }] }]; }
    const all = bounds(items, parts), c = [flat(side, all.min.x, all.min.y, all.min.z), flat(side, all.max.x, all.max.y, all.max.z)], f: Box2 = { x0: Math.min(c[0][0], c[1][0]), x1: Math.max(c[0][0], c[1][0]), y0: side === "oben" ? Math.min(c[0][1], c[1][1]) : Math.min(0, c[0][1]), y1: Math.max(c[0][1], c[1][1]) };
    const DL = b.dims ? 15 : 1, LOW = b.marks ? 4 : 0, DB = (b.dims ? 7 : 1) + LOW, CAP = lead(BASE * 0.9) + 1, k = scaleFor(f.x1 - f.x0, f.y1 - f.y0, w - DL - 2, h - DB - CAP - 2), iw = (f.x1 - f.x0) / k, ih = (f.y1 - f.y0) / k, key = `${side}:${b.part ?? "alles"}:${k}:${ids.length}`; needs.set(key, { key, side, ids, frame: f, ratio: iw / ih, px: Math.round(Math.min(3000, iw / 25.4 * 200)) });
    const used = ih + DB + CAP + 1, x0 = DL + (w - DL - iw) / 2;
    return [{ h: used, draw: (X, Y) => {
      const px = (x: number, y: number, z: number): [number, number] => { const [u, v] = flat(side, x, y, z); return [X + x0 + (u - f.x0) / k, Y + 1 + (f.y1 - v) / k]; }, ops: Op[] = [{ t: "img", x: X + x0, y: Y + 1, w: iw, h: ih, src: key }], on = new Set(ids);
      if (side !== "oben") ops.push({ t: "line", p: [[X + x0 - 3, Y + 1 + f.y1 / k], [X + x0 + iw + 3, Y + 1 + f.y1 / k]], w: 0.3, c: GREY });
      if (b.names) { const taken: [number, number][] = []; for (const r of s.runs.list) { if (!r.ends || r.kind === "turm" || r.kind === "rohr" || !r.ids.some((i) => on.has(i))) continue; const a = px(...r.ends[0]), e = px(...r.ends[1]), long = Math.hypot(a[0] - e[0], a[1] - e[1]); if (long < 12) continue; const p: [number, number] = side === "oben" && r.kind === "laengs" ? [(a[0] + e[0]) / 2, a[1] + (e[1] - a[1]) * 0.3] : [a[0] + (e[0] - a[0]) * 0.5, (a[1] + e[1]) / 2]; while (taken.some((t) => Math.abs(t[0] - p[0]) < 20 && Math.abs(t[1] - p[1]) < 3.4)) p[1] -= 3.5; taken.push(p); ops.push(...plate(p[0], p[1], r.name, 7, { mid: true, b: true, c: l.color })); } }
      if (b.marks) { const taken: [number, number][] = []; for (const q of s.list) { if (!on.has(q.item.id)) continue; const t = b.marks === "nr" ? q.patch.no : address(q.patch); if (!t) continue; const c = bounds([q.item], parts), at = px((c.min.x + c.max.x) / 2, c.min.y, side === "oben" ? c.max.z : (c.min.z + c.max.z) / 2), w = textWidth(String(t), 6.5, true) + 1.6; const p: [number, number] = [at[0], at[1] + 2.2]; while (taken.some((t) => Math.abs(t[0] - p[0]) < w && Math.abs(t[1] - p[1]) < 3)) p[1] += 3.1; taken.push(p); ops.push(...plate(p[0], p[1], String(t), 6.5, { mid: true, b: true })); } }
      if (b.dims) {
        const y = Y + 1 + ih + LOW + 5; ops.push(...dim(X + x0, X + x0 + iw, y, m(f.x1 - f.x0)));
        if (side === "oben") ops.push(...dim(Y + 1, Y + 1 + ih, X + x0 - 4, m(f.y1 - f.y0), true));
        else { // Höhen: Bühne, Unterkante der waagerechten Trassen, Oberkante des Ganzen
          const marks = new Map<number, string>(); if (s.deck && s.items.some((i) => on.has(i.id) && parts[i.part].origin === "top")) marks.set(s.deck, "Bühne"); for (const r of s.runs.list) if (r.ends && r.kind !== "turm" && r.kind !== "rohr" && r.ids.some((i) => on.has(i))) { const low = bounds(s.items.filter((i) => r.ids.includes(i.id) && parts[i.part].docks.filter((d) => /^truss-/.test(d.system)).length === 2), parts).min.y; if (Number.isFinite(low)) marks.set(Math.round(low / 10) * 10, "UK Traverse"); } marks.set(f.y1, "Höchster Punkt");
          let last = Infinity; for (const [v, name] of [...marks].sort((a, b) => a[0] - b[0])) { let y = Y + 1 + (f.y1 - v) / k; ops.push({ t: "line", p: [[X + x0 - 3, y], [X + x0 + iw, y]], w: 0.1, c: GREY, dash: 1 }); if (last - y < 5.2) y = last - 5.2; last = y; const t = `${nr(v / 1000)} m`; ops.push({ t: "text", x: X + x0 - 3.5 - textWidth(t, 7, true), y: y - 0.2, s: t, pt: 7, b: true, c: DARK }, { t: "text", x: X + x0 - 3.5 - textWidth(name, 5.5), y: y + 2.1, s: name, pt: 5.5, c: GREY }); }
        }
      }
      const cap = `${{ oben: "Draufsicht", vorn: "Vorderansicht", seite: "Seitenansicht", hinten: "Rückansicht", "3d": "" }[side]}${b.part === "unten" ? " ohne Dach und hängende Teile" : b.part === "oben" ? ", nur Dach und hängende Teile" : ""}, Maßstab 1:${nr(k)} bei Druck in Originalgröße`; ops.push({ t: "text", x: X, y: Y + used - 1.2, s: clip(text(b.text) || cap, w, BASE * 0.9), pt: BASE * 0.9, c: GREY }); return ops;
    } }];
  };

  /** Grundriss der Podeste mit Maßen, Höhen und Füßen */
  const stagePlan = (b: Block, w: number, left: number): Chunk[] => {
    const decks = s.items.flatMap((i) => { const d = deckOf(i, parts); return d ? [d] : []; }); if (!decks.length) return none("Im Plan liegen noch keine Podeste.", w);
    const near = s.items.filter((i) => parts[i.part].layer === "buehne" && parts[i.part].origin !== "top").map((i) => ({ i, r: shadow(i, parts) })).filter((x) => Math.min(x.r.w, x.r.d) > 5), posts = s.items.filter((i) => parts[i.part].layer === "traversen" && bounds([i], parts).min.y < 300 && extent(parts[i.part]).max.every((x, k) => x - extent(parts[i.part]).min[k] > 50)).map((i) => shadow(i, parts));
    const o = hull(decks)!, e = hull([...decks, ...near.map((x) => x.r), ...posts])!, h = Math.min(full, b.height || (left > 80 ? left : full)), CAP = lead(BASE * 0.9) + 1, k = scaleFor(e.x1 - e.x0, e.z1 - e.z0, w - 20, h - 20 - CAP), iw = (e.x1 - e.x0) / k, ih = (e.z1 - e.z0) / k, legs = feet(s.items, parts), at = new Map(s.items.map((i) => [i.id, i])), levels = new Set(decks.map((d) => d.y)), used = ih + 16 + CAP, x0 = 12 + (w - 12 - iw) / 2;
    return [{ h: used, draw: (X, Y) => {
      const px = (x: number, z: number): [number, number] => [X + x0 + (x - e.x0) / k, Y + 1 + (z - e.z0) / k], ops: Op[] = [], rect = (r: { x: number; z: number; w: number; d: number }, more: { fill?: string; c?: string; lw?: number }): Op => { const [x, y] = px(r.x - r.w / 2, r.z - r.d / 2); return { t: "rect", x, y, w: r.w / k, h: r.d / k, ...more }; };
      for (const r of posts) ops.push(rect(r, { fill: "#dde3e9", c: GREY, lw: 0.15 }));
      for (const d of decks) { ops.push(rect(d, { fill: levels.size > 1 && d.y !== s.deck ? "#ffffff" : SOFT, c: DARK, lw: 0.3 })); const t = `${nr(Math.max(d.w, d.d) / 1000)} × ${nr(Math.min(d.w, d.d) / 1000)}`, up = d.w < d.d, [cx, cy] = px(d.x, d.z), pt = Math.min(8, Math.max(5, (up ? d.d : d.w) / k / textWidth(t, 1) * 0.5)), tw = textWidth(t, pt); if (tw < (up ? d.d : d.w) / k) ops.push(up ? { t: "text", x: cx + pt * MM * 0.36, y: cy + tw / 2, s: t, pt, c: GREY, r: 90 } : { t: "text", x: cx - tw / 2, y: cy + pt * MM * 0.36 - (levels.size > 1 ? 1.4 : 0), s: t, pt, c: GREY }); if (levels.size > 1 && !up) { const z = `OK ${nr(d.y / 1000)}`; ops.push({ t: "text", x: cx - textWidth(z, pt, true) / 2, y: cy + pt * MM * 0.36 + 1.9, s: z, pt, b: true, c: DARK }); } }
      for (const { i, r } of near) ops.push(rect(r, /treppe|stufe/i.test(parts[i.part].name) ? { fill: "#ffffff", c: DARK, lw: 0.25 } : { c: l.color, lw: 0.3 }));
      for (const f of legs) { const i = at.get(f.item)!, p = new Vector3(f.at[0], 0, f.at[1]).applyQuaternion(new Quaternion(...i.rot)).add(new Vector3(...i.pos)), [x, y] = px(p.x, p.z), r = Math.max(0.5, 30 / k); ops.push({ t: "rect", x: x - r, y: y - r, w: 2 * r, h: 2 * r, fill: DARK }); }
      const [ax, ay] = px(o.x0, o.z0), [bx, by] = px(o.x1, o.z1), low = Y + 1 + ih; ops.push(...dim(ax, bx, low + 5, m(o.x1 - o.x0)), ...dim(ay, by, X + x0 - 5, m(o.z1 - o.z0), true));
      const front = "Publikum"; ops.push({ t: "text", x: (ax + bx) / 2 - textWidth(front, BASE) / 2, y: low + 11, s: front, pt: BASE, c: GREY });
      ops.push({ t: "text", x: X, y: Y + used - 1.2, s: clip(text(b.text) || `Grundriss von oben, Maßstab 1:${nr(k)} bei Druck in Originalgröße. Punkte sind Füße, farbige Linien Geländer und Verkleidung`, w, BASE * 0.9), pt: BASE * 0.9, c: GREY }); return ops;
    } }];
  };

  const patch = (b: Block, w: number): Chunk[] => {
    const only = b.run ? s.list.filter((f) => s.runs.of.get(f.item.id)?.id === b.run || s.runs.of.get(f.item.id)?.ids.includes(b.run!)) : s.list; if (!only.length) return none("Hier ist keine Lampe und kein Effektgerät.", w);
    const by = b.by ?? "trasse", cols = b.columns?.length ? b.columns.filter((c) => PATCH[c]) : (["nr", "name", "mode", "n", "from", "to", ...(by === "trasse" ? ["pos"] : ["run"])] as PatchColumn[]), pt = BASE * 0.9;
    const value = (f: Fixture, c: PatchColumn): Cell | string => { const p = f.patch; return c === "nr" ? { s: String(p.no ?? "–"), b: true } : c === "name" ? f.part.name : c === "mode" ? p.mode ?? "" : c === "n" ? String(p.n ?? "") : c === "from" ? { s: address(p) || "offen", b: true, ...(f.state === "bad" ? { c: RED } : {}) } : c === "to" ? (p.a && p.n ? String(p.a + p.n - 1).padStart(3, "0") : "") : c === "run" ? s.runs.of.get(f.item.id)?.name ?? "" : c === "pos" ? `${m(Math.abs(f.item.pos[0]))} ${Math.abs(f.item.pos[0]) < 5 ? "Mitte" : f.item.pos[0] < 0 ? "links" : "rechts"}` : { s: f.text, ...(f.state === "bad" ? { c: RED } : {}) }; };
    return grouped(only, by, s.runs).flatMap((g, k) => [...(k ? [space(3)] : []), ...(by === "nr" ? [] : head(`${g.name}, ${g.list.length} ${g.list.length === 1 ? "Gerät" : "Geräte"}${g.used ? `, ${nr(g.used)} Kanäle` : ""}`, w, BASE * 1.1)), ...table(w, cols.map((c) => ({ w: PATCH[c][1], title: PATCH[c][0], })), g.list.map((f) => cols.map((c) => value(f, c))), pt, { head: true })]);
  };
  const runTable = (w: number): Chunk[] => {
    const list = s.runs.list.filter((r) => r.ends && r.kind !== "rohr"); if (!list.length) return none("Im Plan ist noch keine gerade Traversenstrecke.", w);
    return table(w, [{ w: 26, title: "Trasse" }, { w: 12, title: "Länge", right: true }, { w: 14, title: "Mitte über Boden", right: true }, { w: 10, title: "Geräte", right: true }, { w: 18, title: "Gewicht mit Last", right: true }], list.map((r) => { const on = s.items.filter((i) => s.runs.of.get(i.id)?.id === r.id), kg = on.reduce((t, i) => t + (parts[i.part].weightKg ?? 0), 0), open = on.some((i) => !parts[i.part].weightKg); return [{ s: r.name, b: true }, m(r.length), r.kind === "turm" ? `bis ${m(r.ends![1][1])}` : m((r.ends![0][1] + r.ends![1][1]) / 2), String(s.list.filter((f) => s.runs.of.get(f.item.id)?.id === r.id).length || "–"), kg ? `${open ? "mind. " : ""}${kilo(kg)}` : "offen"]; }), BASE * 0.95, { head: true });
  };
  const material = (b: Block, w: number): Chunk[] => {
    const own = ours(s.items), groups = materials({ ...s.plan, items: own }).filter((g) => g.rows.length && (!b.layer || g.layer === b.layer)), small = deckParts(own, parts, s.plan.counts).filter((x) => x.n); if (!groups.length) return none("Auf dieser Ebene ist kein Material.", w);
    return groups.flatMap((g, k) => [...(k ? [space(3)] : []), ...head(LAYERS[g.layer as Layer], w, BASE * 1.1), ...table(w, [{ w: 10, title: "Menge", right: true }, { w: 70, title: "Teil" }, { w: 18, title: "Gewicht", right: true }], [...g.rows.map((r) => [{ s: String(r.count), b: true }, `${r.part.name}${r.finish ? `, ${r.finish}` : ""}`, r.part.weightKg ? kilo(r.part.weightKg * r.count) : "offen"]), ...(g.layer === "buehne" ? small.map((x) => [{ s: String(x.n), b: true }, x.name, ""]) : [])], BASE * 0.95, { head: true })]);
  };

  // ---------- Line-Array ----------
  const arr = (b: Block) => s.arrays.find((x) => x.ids.includes(b.array ?? "")) ?? s.arrays[0], noArray = (w: number) => none("Im Plan hängt noch kein Line-Array.", w);
  const arrayDraw = (b: Block, w: number): Chunk[] => {
    const x = arr(b); if (!x) return noArray(w); const { side } = x, pts = [...side.elements.flatMap((e) => e.shape), ...side.frame.bar, ...(side.press?.shape ?? [])], us = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), TXT = 19, h = Math.min(full, b.height || 110), u0 = Math.min(...us), u1 = Math.max(...us), y0 = Math.min(...ys), y1 = Math.max(...ys) + 0.15, k = Math.min((w - 2 * TXT) / (u1 - u0), (h - 6) / (y1 - y0)), ih = (y1 - y0) * k + 6, pt = Math.min(8, BASE);
    return [{ h: ih, draw: (X, Y) => {
      const P = (p: [number, number]): [number, number] => [X + (w - (u1 - u0) * k) / 2 + (p[0] - u0) * k, Y + 5 + (y1 - p[1]) * k], ops: Op[] = [], hook = side.frame.holes[side.frame.hole - 1], two = x.a.hooks.length > 1, dot = (p: [number, number], r: number, fillc = DARK): Op => { const [cx, cy] = P(p); return { t: "line", p: Array.from({ length: 12 }, (_, i): [number, number] => [cx + r * Math.cos(i * Math.PI / 6), cy + r * Math.sin(i * Math.PI / 6)]), w: 0.1, c: DARK, close: true, fill: fillc }; };
      if (!two) ops.push({ t: "line", p: [P(hook), P([hook[0], side.center[1]])], w: 0.15, c: GREY, dash: 1 });
      for (const [i, e] of side.elements.entries()) { const mid: [number, number] = [e.shape.reduce((t, p) => t + p[0], 0) / 4, e.shape.reduce((t, p) => t + p[1], 0) / 4], face: [number, number] = [(e.shape[0][0] + e.shape[1][0]) / 2, (e.shape[0][1] + e.shape[1][1]) / 2], [cx, cy] = P(mid), a = e.angle * Math.PI / 180, [fx, fy] = P(face), t = String(i + 1); ops.push({ t: "line", p: e.shape.map(P), w: 0.25, c: DARK, close: true, fill: SOFT }, { t: "text", x: cx - textWidth(t, pt, true) / 2, y: cy + pt * MM * 0.36, s: t, pt, b: true, c: DARK }, { t: "line", p: [[fx, fy], [fx + 5 * Math.cos(a), fy - 5 * Math.sin(a)]], w: 0.25, c: l.color }, { t: "text", x: fx + 5.8, y: fy - 5 * Math.sin(a) + 1, s: deg(e.angle), pt, c: DARK }); }
      if (side.press) ops.push({ t: "line", p: side.press.shape.map(P), w: 0.25, c: DARK, close: true, fill: GREY }, { t: "line", p: side.press.chain.map(P), w: 0.4, c: GREY }, dot(side.press.chain[1], 0.6));
      ops.push({ t: "line", p: side.frame.bar.map(P), w: 1.2, c: GREY }); for (const e of side.elements) ops.push(dot(e.front, 0.6), dot(e.rear, 0.6)); for (const e of side.elements) { const [rx, ry] = P(e.rear), t = `Pin ${deg(e.pin)}`; ops.push({ t: "text", x: rx - 2 - textWidth(t, pt), y: ry + 1, s: t, pt, c: DARK }); }
      for (const p of two ? [side.frame.holes[0], side.frame.holes.at(-1)!] : [hook]) ops.push({ t: "line", p: [P(p), [P(p)[0], P(p)[1] - 5]], w: 0.5, c: l.color }, dot(p, 0.8, l.color)); const [hx, hy] = P(hook); ops.push({ t: "text", x: hx + 2, y: hy - 4, s: two ? `Loch 1 und ${side.frame.holes.length}` : `Loch ${side.frame.hole} von vorn`, pt, b: true, c: l.color }, { t: "text", x: hx + 2, y: hy - 1, s: `Rahmen ${deg(side.frame.angle)}`, pt, c: DARK }); return ops;
    } }];
  };
  const sec = new Map<ArrayInfo, ReturnType<typeof section>>(), cut = (x: ArrayInfo) => sec.get(x) ?? sec.set(x, section(s.plan, x.side, x.ids)).get(x)!;
  const plan4 = (x: ArrayInfo) => guide(x.side, parts[x.a.frame.part], x.setup, listenOf(s.plan, cut(x)), x.a.hooks.length);
  const arrayTable = (b: Block, w: number): Chunk[] => {
    const x = arr(b); if (!x) return noArray(w); const g = plan4(x), comp = g.rows.some((r) => r.compensation), { side } = x, two = x.a.hooks.length > 1, pt = BASE * 0.95;
    return [...table(w, [{ w: 30 }, { w: 70 }], [["Aufhängung", { s: two ? `Loch 1 und ${side.frame.holes.length}` : `Loch ${x.setup.hole} von ${side.frame.holes.length}, von vorn gezählt`, b: true }], ["Rahmen", { s: `${deg(side.frame.angle)} gegenüber der Waagerechten`, b: true }], ["Höhe", `Aufhängung ${nr(side.frame.holes[x.setup.hole - 1][1])} m, Unterkante ${nr(side.low)} m`], ["Gewicht", `${side.open ? "mindestens " : ""}${kilo(side.kg)}${two ? `, vorn ${kilo(side.two.front)}, hinten ${kilo(side.two.rear)}` : ""}`], ...(g.coupling ? [["Coupling", g.coupling]] : [])], pt), space(3),
      ...table(w, [{ w: 8, title: "Nr." }, { w: 32, title: "Element" }, { w: 12, title: "Pin", right: true }, { w: 15, title: "Winkel absolut", right: true }, { w: 22, title: "Achse trifft bei", right: true }, ...(comp ? [{ w: 16, title: "HF Comp." }] : [])], g.rows.map((r) => [{ s: String(r.no), b: true }, r.name, { s: deg(r.pin), b: true }, { s: deg(r.angle), b: true }, r.distance, ...(comp ? [r.compensation ?? ""] : [])]), pt, { head: true })];
  };
  const arraySteps = (b: Block, w: number): Chunk[] => { const x = arr(b); if (!x) return noArray(w); const g = plan4(x), pt = BASE; return [...g.steps.flatMap((t, i) => para(t, w - 7, pt).map((c, k): Chunk => ({ h: c.h + 0, draw: (X, Y) => [...(k ? [] : [{ t: "text" as const, x: X, y: Y + pt * MM, s: `${i + 1}.`, pt, b: true as const, c: l.color }]), ...c.draw(X + 7, Y)] })).concat(space(1))), space(1.5), ...g.checks.flatMap((t) => para(t, w, pt))]; };
  /** Schnitt durch Raum und Publikum mit Pegelstufen */
  const arrayField = (b: Block, w: number): Chunk[] => {
    const x = arr(b); if (!x) return noArray(w); const snd = x.side.elements[0].part.sound; if (!snd) return none("Für diesen Lautsprecher fehlen Abstrahldaten in der Library.", w);
    const { side } = x, L = side.lines, r = cut(x), ls = listenOf(s.plan, r), ground = [ls.from, ls.to, ...(ls.floor ?? []).map((p) => p[0])].map((u) => floorAt(ls, u)), LEFT = 9, iw = w - LEFT, u0 = Math.max(-3, Math.min(-1.5, ...r.stage.map((q) => q[0]))), u1 = Math.max(ls.to, r.room?.[1] ?? 0) + 0.5, yLow = Math.min(0, ...ground), yTop = Math.max(side.high + 0.8, 4, Math.max(...ground) + ls.ear + 1), k = iw / (u1 - u0), ih = Math.min(Math.max((yTop - yLow) * k, 28), b.height ? b.height - 16 : 80), ky = ih / (yTop - yLow), all = bandsIn(snd), fs = [250, 500, 1000, 2000, 4000, 8000].filter((f) => all.includes(f)), ref = fs.map((f) => loudest(L, f, ls, 30)), level = (u: number, y: number) => dB(fs.reduce((t, f, i) => t + energy(L, f, u, y) / ref[i], 0) / fs.length);
    const CELL = 0.75, nx = Math.ceil(iw / CELL), ny = Math.ceil(ih / CELL), heat: { x: number; y: number; w: number; h: number; c: string }[] = [], cw = iw / nx, ch = ih / ny;
    for (let j = 0; j < ny; j++) { let from = 0, was = -1; for (let i = 0; i <= nx; i++) { const now = i < nx ? stepOf(level(u0 + (i + 0.5) * cw / k, yTop - (j + 0.5) * ch / ky)) : -1; if (now !== was) { if (was >= 0) heat.push({ x: from * cw, y: j * ch, w: (i - from) * cw + (i < nx ? 0.06 : 0), h: ch + (j < ny - 1 ? 0.06 : 0), c: RAMP[was] ?? QUIET }); from = i; was = now; } } }
    const pt = Math.min(7.5, BASE), ears = earLine(ls), at = (u: number) => `${nr(Math.round(peak(L, snd.max!, u, earAt(ls, u))), 0)} dB`, slope = slopes(ls), notes = [...(snd.max ? [`Richtwert Spitzenpegel: vorn ${at(ls.from)}, Mitte ${at((ls.from + ls.to) / 2)}, hinten ${at(ls.to)}.`] : []), slope.length ? `Boden: ${slope.slice(0, 6).map((q) => `${nr(q.from, 1)} bis ${nr(q.to, 1)} m ${deg(Math.round(q.deg * 10) / 10)}`).join(", ")}${slope.length > 6 ? " und weitere Abschnitte" : ""}.` : "Boden im Publikum eben angesetzt.", "Vorschau aus Datenblattwerten im Freifeld, ohne Reflexionen. Für den Aufbau gilt das Programm des Herstellers."];
    const diagram: Chunk = { h: ih + 11, draw: (X, Y) => {
      const PX = (u: number) => X + LEFT + (Math.max(u0, Math.min(u1, u)) - u0) * k, PY = (y: number) => Y + (yTop - Math.max(yLow, Math.min(yTop, y))) * ky, ops: Op[] = heat.map((q) => ({ t: "rect", x: X + LEFT + q.x, y: Y + q.y, w: q.w, h: q.h, fill: q.c }));
      // Unter dem Boden steht kein Pegel
      const us = [u0, ...(ls.floor ?? []).map((p) => p[0]).filter((u) => u > u0 && u < u1), u1]; if (yLow < 0 || Math.max(...ground) > 0) ops.push({ t: "line", p: [...us.map((u): [number, number] => [PX(u), PY(floorAt(ls, u))]), [PX(u1), PY(yLow)], [PX(u0), PY(yLow)]], w: 0, fill: "#d7dde3" });
      ops.push({ t: "line", p: us.map((u): [number, number] => [PX(u), PY(floorAt(ls, u))]), w: 0.35, c: DARK });
      if (r.stage.length) { const a = Math.min(...r.stage.map((q) => q[0])), e = Math.max(...r.stage.map((q) => q[1])), t = Math.max(...r.stage.map((q) => q[2])); ops.push({ t: "rect", x: PX(a), y: PY(t), w: PX(e) - PX(a), h: PY(0) - PY(t), fill: "#eef1f4", c: DARK, lw: 0.2 }, { t: "text", x: PX(a) + 1, y: PY(t / 2) + 1, s: clip("Bühne", PX(e) - PX(a) - 2, pt), pt, c: DARK }); }
      const d = hits(side, ls); for (const [i, q] of L.entries()) { const t = d[i], end: [number, number] = t !== null && t < u1 ? [t, earAt(ls, t)] : [u1, q.y + (u1 - q.u) * Math.tan(q.dir)]; if (end[1] > yTop) { const f = (yTop - q.y) / (end[1] - q.y); end[0] = q.u + (end[0] - q.u) * f; end[1] = yTop; } ops.push({ t: "line", p: [[PX(q.u), PY(q.y)], [PX(end[0]), PY(end[1])]], w: 0.12, c: "#ffffff" }); }
      for (const e of side.elements) ops.push({ t: "line", p: e.shape.map((p): [number, number] => [PX(p[0]), PY(p[1])]), w: 0.15, c: DARK, close: true, fill: "#ffffff" }); ops.push({ t: "line", p: ears.map(([u, y]): [number, number] => [PX(u), PY(y)]), w: 0.7, c: "#ffffff" }, { t: "line", p: ears.map(([u, y]): [number, number] => [PX(u), PY(y)]), w: 0.4, c: "#e07a00" });
      const step = u1 - u0 > 60 ? 10 : 5; for (let u = Math.ceil(u0 / step) * step; u <= u1; u += step) { const t = `${u} m`; ops.push({ t: "text", x: PX(u) - (u + step > u1 ? Math.max(0, PX(u) + textWidth(t, pt) / 2 - X - w) : 0) - textWidth(t, pt) / 2, y: Y + ih + 3.2, s: t, pt, c: GREY }); } const sy = yTop - yLow > 8 ? 2 : 1; for (let y = Math.ceil(yLow / sy) * sy; y < yTop - 0.3; y += sy) { const t = `${nr(y)} m`; ops.push({ t: "text", x: X + LEFT - 1.2 - textWidth(t, pt), y: Math.min(PY(y) + 0.9, Y + ih), s: t, pt, c: GREY }); }
      let kx = X + LEFT; for (const [i, c] of RAMP.entries()) { const t = i ? `−${(i + 1) * STEP}` : `über −${STEP}`; ops.push({ t: "rect", x: kx, y: Y + ih + 5.6, w: 4, h: 2.6, fill: c }, { t: "text", x: kx + 4.6, y: Y + ih + 7.8, s: t, pt: 6, c: DARK }); kx += 4.6 + textWidth(t, 6) + 1.6; } ops.push({ t: "text", x: kx, y: Y + ih + 7.8, s: "dB unter dem lautesten Platz", pt: 6, c: GREY }, { t: "line", p: [[kx + 29, Y + ih + 6.9], [kx + 34, Y + ih + 6.9]], w: 0.5, c: "#e07a00" }, { t: "text", x: kx + 35, y: Y + ih + 7.8, s: `Ohrhöhe ${nr(ls.ear, 1)} m`, pt: 6, c: GREY }); return ops;
    } };
    return [diagram, ...notes.flatMap((t) => para(t, w, BASE * 0.9, { c: GREY }))];
  };

  const chunks = (b: Block, w: number, left: number): Chunk[] => {
    const pt = BASE * SIZE[b.size ?? "normal"], t = text(b.text);
    switch (b.type) {
      case "title": { const big = BASE * { small: 1.35, normal: 1.9, large: 2.9 }[b.size ?? "normal"]; return para(t || "Überschrift", w, big, { b: true, c: l.color, align: b.align }).map((c) => ({ ...c, h: c.h + 1, stick: true as const })); }
      case "text": return para(t, w, pt, { b: b.bold, align: b.align });
      case "meta": { const rows = (b.rows ?? []).map((r) => [text(r.label), { s: text(r.value), b: true }]).filter((r) => (r[1] as Cell).s.trim()); return rows.length ? table(w, [{ w: 32 }, { w: 68 }], rows, pt) : []; }
      case "table": { const c = (b.cells ?? []).map((r) => r.map(text)), n = Math.max(1, ...c.map((r) => r.length)), even = c.map((r) => Array.from({ length: n }, (_, k) => r[k] ?? "")); return !c.length ? [] : table(w, Array.from({ length: n }, (_, k) => ({ w: 1, title: b.head ? even[0][k] : "" })), b.head ? even.slice(1) : even, pt, { head: !!b.head }); }
      case "logo": { const g = s.plan.about?.logo, h = b.height || 18; return g ? [{ h, draw: (x, y) => [{ t: "img", x, y, w, h, src: `logo:${b.align ?? "left"}` }] }] : []; }
      case "view": return view(b, w, left);
      case "stage": return stagePlan(b, w, left);
      case "patch": return patch(b, w);
      case "runs": return runTable(w);
      case "material": return material(b, w);
      case "arrayDraw": return arrayDraw(b, w);
      case "arrayTable": return arrayTable(b, w);
      case "arrayField": return arrayField(b, w);
      case "arraySteps": return arraySteps(b, w);
      case "notes": return [...(s.plan.notes ?? []), ...(t ? t.split("\n") : [])].filter((x) => x.trim()).flatMap((n) => [...para(n, w - 4, pt).map((c, k): Chunk => ({ h: c.h, draw: (X, Y) => [...(k ? [] : [{ t: "rect" as const, x: X + 0.6, y: Y + pt * MM * 0.5, w: 1, h: 1, fill: l.color }]), ...c.draw(X + 4, Y)] })), space(0.8)]);
      case "signature": return [{ h: 20, draw: (x, y) => [{ t: "line", p: [[x, y + 14], [x + Math.min(w, 70), y + 14]], w: 0.2, c: DARK }, { t: "text", x, y: y + 18, s: clip(t || "Ort, Datum, Unterschrift", w, BASE * 0.9), pt: BASE * 0.9, c: GREY }] }];
      case "spacer": return [space(b.height || 6)];
      default: return [];
    }
  };
  let page = 0, y = box.y; const GAP = 3.2, GUT = 6;
  for (const row of rowsOf(l.blocks)) {
    const first = l.blocks[row[0].items[0]]; if (row.length === 1 && first.type === "pagebreak") { page++; sheet(page); y = box.y; continue; }
    const free = box.w - GUT * (row.length - 1), share = Math.max(100, row.reduce((t, c) => t + c.width, 0)), make = (left: number) => row.map((c) => c.items.map((i) => ({ i, top: l.blocks[i].spaceTop ?? 0, list: chunks(l.blocks[i], row.length === 1 ? box.w * c.width / 100 : free * c.width / share, left) }))), sum = (cols: ReturnType<typeof make>) => Math.max(...cols.map((c) => c.reduce((t, b, k) => t + b.top + (k ? GAP : 0) + b.list.reduce((h, x) => h + x.h, 0), 0)));
    let left = box.b - y, cols = make(left); const fresh = y > box.y + 0.1, tall = sum(cols), one = cols.every((c) => c.every((b) => b.list.length <= 1)); if (fresh && tall > left + 0.01 && (tall <= full || one) && (row.length > 1 || one)) { page++; sheet(page); y = box.y; left = full; cols = make(left); }
    let end = { page, y }, x = box.x; for (const [k, c] of row.entries()) {
      const w = row.length === 1 ? box.w * c.width / 100 : free * c.width / share; let p = page, v = y;
      cols[k].forEach((b, n) => {
        v += b.top + (n ? GAP : 0); let from = v, at = p; const mark = () => { if (v > from || !b.list.length) boxes[at].push({ at: b.i, x, y: from, w, h: Math.max(3, v - from) }); };
        b.list.forEach((q, j) => { let need = q.h; for (let z = j; b.list[z]?.stick; z++) need += b.list[z + 1]?.h ?? 0; if (v + need > box.b + 0.01 && v > box.y + 0.1) { mark(); p++; sheet(p); v = box.y; from = v; at = p; if (q.head) { sheets[p].ops.push(...q.head.draw(x, v)); v += q.head.h; } } sheets[p].ops.push(...q.draw(x, v)); v += q.h; }); mark();
      });
      if (p > end.page || (p === end.page && v > end.y)) end = { page: p, y: v }; x += w + GUT;
    }
    page = end.page; y = end.y + GAP; if (y >= box.b - 1) { y = box.b; }
  }
  const total = sheets.length, free = (e: Free, k: number): Op[] => {
    if ((e.pages ?? "first") === "first" && k) return []; if (e.type === "line") return [{ t: "line", p: [[e.x, e.y], [e.x + e.w, e.y + e.h]], w: e.stroke, c: DARK }]; if (e.type === "box") return [{ t: "rect", x: e.x, y: e.y, w: e.w, h: e.h, c: DARK, lw: e.stroke }]; if (e.type === "image") return [{ t: "img", x: e.x, y: e.y, w: e.w, h: e.h, src: `frei:${e.id}` }];
    return wrap(text(e.text), e.w, e.fontSize, e.bold).filter((_, i) => i * lead(e.fontSize) < e.h - 0.5 || !i).flatMap((r, i) => r.spans.map((sp): Op => ({ t: "text", x: e.x + (e.align === "center" ? (e.w - r.w) / 2 : e.align === "right" ? e.w - r.w : 0) + sp.x, y: e.y + e.fontSize * MM + i * lead(e.fontSize), s: sp.s, pt: e.fontSize, ...(sp.b ? { b: true as const } : {}), c: DARK })));
  };
  sheets.forEach((q, k) => {
    vars.set("seite", String(k + 1)); vars.set("seiten", String(total)); for (const e of l.free ?? []) q.ops.push(...free(e, k)); const at = H - l.marginBottom, pt = BASE * 0.85, num = l.pageNumbers ? `Seite ${k + 1} von ${total}` : "";
    if (l.footer || num) { q.ops.push({ t: "line", p: [[box.x, at - 4.5], [box.x + box.w, at - 4.5]], w: 0.15, c: RULE }, { t: "text", x: box.x, y: at - 1, s: clip(text(l.footer), box.w - textWidth(num, pt) - 6, pt), pt, c: GREY }); if (num) q.ops.push({ t: "text", x: box.x + box.w - textWidth(num, pt), y: at - 1, s: num, pt, c: GREY }); }
  });
  return { sheets, boxes, needs: [...needs.values()] };
}

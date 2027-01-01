// Die Ansichten einer Bühne in 2D, füllen die Zeichenfläche. Oben: setzen, Flächen aufziehen, schieben, drehen. Vorn, Seite, Hinten: Höhen und Füße prüfen und ändern. Rechnung: src/core/decks.ts
import { clashing, deckOf, hull, isDeck, overlap, putDeck, shadow, snapRect, tile, TURN, type Deck, type Rect } from "../core/decks.ts";
import { common, guide, guides } from "../core/groups.ts";
import { outline } from "../core/arrange.ts";
import type { Grip, Marks, Reading } from "../core/grips.ts";
import { feet } from "../core/feet.ts";
import { bounds } from "../core/build.ts";
import { Quaternion, Vector3 } from "three";
import { activeItems, extent, type Item, type Part, type Plan, type Vec3 } from "../core/plan.ts";
import { h, type Child } from "./dom.ts";
import { choice, fold, gap, tool } from "./bar.ts";
import type { Trace } from "./trace.ts";

export interface DeckHost { plan(): Plan; items(): Item[]; sel(): string[]; select(ids: string[]): void; edit(f: () => void): void; library(): Map<string, Part>; say(t: string): void; hint(t: string): void; menu(x: number, y: number): void; changed(): void; close(): void; height(): number; setHeight(mm: number): void; /** Die ganze Baugruppe ist die Bühne, auch Geländer und Treppen lassen sich bewegen */ whole(): boolean;
  /** Gewählte und zur Auswahl gehörende Spiegelebene, Linie oder Kreis der Anordnung, Werkzeug „Anordnen“ für die Leiste */ marks(): { plane: string; shown: string; curve: Vector3[]; hub: Vector3 | null } & Marks; /** Griff gezogen */ pull(id: string, to: Vector3, free: boolean, done: boolean): void; pickPlane(id: string): void; movePlane(id: string, at: Vec3, by: Vec3, done: boolean): void; arrange(): Child }
export type Face = "oben" | "vorn" | "seite" | "hinten";
/** Umriss eines Teils, wie ihn die Ansicht zeigt: z läuft nach unten, von der Seite also die Höhe */
interface Box extends Rect { id: string; deck: boolean; depth: number }
type P = { x: number; z: number };
const NS = "http://www.w3.org/2000/svg", s = (tag: string, a: Record<string, string | number>, ...kids: (Element | string)[]) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v)); e.append(...kids); return e; };
const m = (mm: number) => `${(mm / 1000).toLocaleString("de", { maximumFractionDigits: 2 })} m`;

/** Ebene, Achse oder Pfad im Bild */
interface Edge { id: string; name: string; on: boolean; at: P; n: P; dot: boolean; line?: Vector3[] }
/** Abstand zu einer Linie im Bild */
const near2 = (p: P, l: P[]) => l.slice(1).reduce((best, b, k) => { const a = l[k], x = b.x - a.x, z = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1))); return Math.min(best, Math.hypot(a.x + x * t - p.x, a.z + z * t - p.z)); }, Infinity);
export class DeckPlan {
  /** Nur ansehen */ safe = false; /** gerade zu sehen */ on = false; /** eine Bühne wird bearbeitet, auch während 3D zu sehen ist */ live = false; face: Face = "oben"; mode: "waehlen" | "setzen" = "waehlen";
  private box = h("div", { id: "decks", hidden: true }); private svg = s("svg", { role: "img", tabindex: 0, "aria-label": "Bühne" }) as SVGSVGElement; private c: DeckHost; private host: HTMLElement;
  /** Podeste, die hier bearbeitet werden, null: alle */
  private only: Set<string> | null = null; private known = new Set<string>();
  private part = ""; private turned = false; private view: { x: number; z: number; mm: number } | null = null; private next: number | null = null;
  private fingers = new Map<number, { x: number; y: number }>(); private at: P | null = null;
  private drag: { kind: "pan" | "move" | "area" | "band" | "plane" | "grip"; grip?: Grip; plane?: { id: string; at: Vec3; by: Vec3 }; from: P; px: { x: number; y: number }; view: { x: number; z: number; mm: number }; moved: boolean; hit: string; was: boolean; more: boolean; d: P } | null = null;
  private pinch: { gap: number; mm: number } | null = null;

  constructor(host: HTMLElement, c: DeckHost) {
    this.c = c; this.host = host; this.box.append(this.svg); host.append(this.box); new ResizeObserver(() => { if (this.on) this.draw(); }).observe(host);
    const v = this.svg; v.addEventListener("pointerdown", (e) => this.down(e)); v.addEventListener("pointermove", (e) => this.move(e)); v.addEventListener("pointerup", (e) => this.up(e)); v.addEventListener("pointercancel", (e) => { this.fingers.delete(e.pointerId); this.drag = null; this.pinch = null; this.draw(); }); v.addEventListener("pointerleave", () => { if (!this.drag) { this.at = null; this.draw(); } });
    v.addEventListener("dblclick", () => this.seek?.finish()); v.addEventListener("wheel", (e) => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.0015), this.point(e)); }, { passive: false });
    v.addEventListener("contextmenu", (e) => { e.preventDefault(); const id = this.hit(this.point(e)); if (!id || this.seek) return; if (!this.c.sel().includes(id)) this.c.select([id]); this.c.menu(e.clientX, e.clientY); });
  }
  /** Beginnt mit diesen Podesten, ohne Angabe mit allen. Zu sehen ist es erst mit `show` */
  start(ids?: string[]) { const all = this.decks(null), pick = ids?.filter((i) => all.some((d) => d.id === i)); this.only = pick?.length ? new Set(pick) : null; this.known = new Set(this.c.items().map((i) => i.id)); this.live = true; this.view = null; this.next = null; this.mode = all.length ? "waehlen" : "setzen"; const first = all.find((d) => !this.only || this.only.has(d.id)); if (first) { this.part = first.part; this.turned = first.turned; } }
  show(face: Face) { if (!this.live) this.start(); if (face !== this.face || !this.on) this.view = null; this.face = face; this.drag = null; this.at = null; this.on = true; this.box.hidden = false; this.draw(); }
  hide() { this.on = false; this.drag = null; this.box.hidden = true; this.svg.replaceChildren(); }
  close() { this.hide(); this.live = false; }
  get all() { return !this.only; }
  showAll() { this.only = null; this.view = null; this.update(); this.c.changed(); }
  fit() { this.view = null; this.draw(); }

  private decks(only = this.only): Deck[] { const p = this.c.plan(); return this.c.items().flatMap((i) => { const d = (!only || only.has(i.id)) && deckOf(i, p.parts); return d ? [d] : []; }); }
  /** Podeste zur Auswahl: erst was im Plan ist, dann die Library */
  private choices(): Part[] { const all = new Map<string, Part>(); for (const p of [...Object.values(this.c.plan().parts), ...this.c.library().values()]) if (isDeck(p) && !all.has(p.id)) all.set(p.id, p); return [...all.values()].sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true })); }
  private get now(): Part | undefined { const l = this.choices(); return l.find((p) => p.id === this.part) ?? l.find((p) => p.size[0] === 2000 && p.size[2] === 1000 && p.docks.some((d) => d.system === "frame-nivtec")) ?? l[0]; }
  /** Höhe für neue Podeste */
  private get height() { return this.next ?? this.decks()[0]?.y ?? this.c.height(); }
  private get put() { return this.mode === "setzen" && !this.upright && !this.safe; }
  private get upright() { return this.face !== "oben"; }
  private item(i: Item, deck: boolean): Box {
    const b = bounds([i], this.c.plan().parts), x = (b.min.x + b.max.x) / 2, y = -(b.min.y + b.max.y) / 2, z = (b.min.z + b.max.z) / 2, w = b.max.x - b.min.x, hi = b.max.y - b.min.y, d = b.max.z - b.min.z, o = { id: i.id, deck };
    return this.face === "oben" ? { ...o, x, z, w, d, depth: b.max.y } : this.face === "seite" ? { ...o, x: -z, z: y, w: d, d: hi, depth: b.max.x } : this.face === "vorn" ? { ...o, x, z: y, w, d: hi, depth: b.max.z } : { ...o, x: -x, z: y, w, d: hi, depth: -b.min.z };
  }
  /** Was sich hier anfassen lässt, von hinten nach vorn */
  private boxes(): Box[] { const mine = new Set(this.decks().map((d) => d.id)), whole = this.c.whole(); return this.c.items().filter((i) => mine.has(i.id) || whole).map((i) => this.item(i, mine.has(i.id))).sort((a, b) => a.depth - b.depth); }
  private group() { const on = new Set(this.decks().map((d) => d.id)), l = this.c.items().filter((i) => on.has(i.id)); return l.length ? common(this.c.plan(), l) : undefined; }

  update() {
    if (!this.live) return;
    // Was hier dazukommt, gehört dazu, auch das Gegenstück an einer Spiegelebene
    const now = this.c.items(); if (this.only) { for (const i of now) if (!this.known.has(i.id)) this.only.add(i.id); } this.known = new Set(now.map((i) => i.id)); this.draw();
  }

  // ---------- Ansicht ----------
  private size() { return { w: this.host.clientWidth || 1, h: this.host.clientHeight || 1 }; }
  private look() {
    if (this.view) return this.view; const { w, h: hh } = this.size(), low = (document.getElementById("bar")?.offsetHeight ?? 50) + 24, r = this.c.plan().room, all = this.boxes(), floor = this.upright ? [0, -1500].map((z) => ({ x: all[0]?.x ?? 0, z, w: 0, d: 0 })) : [], b = (all.length ? hull([...all, ...floor]) : null) ?? { x0: -Math.min(r.width, 10000) / 2, x1: Math.min(r.width, 10000) / 2, z0: -Math.min(r.depth, 8000) / 2, z1: Math.min(r.depth, 8000) / 2 };
    // Von der Seite stehen links die Höhen, je Stufe eine Spalte
    const side = this.upright ? 20 + 34 * new Set(this.decks().map((d) => Math.round(d.y))).size : 0, mm = Math.max((b.x1 - b.x0 + (side ? 600 : 1600)) / Math.max(120, w - side), (b.z1 - b.z0 + 1600) / Math.max(80, hh - low - 40)); return (this.view = { x: (b.x0 + b.x1) / 2 - (side / 2) * mm, z: (b.z0 + b.z1) / 2 + ((low - 40) / 2) * mm, mm });
  }
  private point(e: { clientX: number; clientY: number }): P { const r = this.svg.getBoundingClientRect(), v = this.look(); return { x: v.x + (e.clientX - r.left - r.width / 2) * v.mm, z: v.z + (e.clientY - r.top - r.height / 2) * v.mm }; }
  private zoom(k: number, p: P) { const v = this.look(), mm = Math.max(1, Math.min(80, v.mm * k)), q = mm / v.mm; this.view = { x: p.x + (v.x - p.x) * q, z: p.z + (v.z - p.z) * q, mm }; this.draw(); }
  /** Von oben zählt das kleinste Teil unter dem Zeiger, sonst das vorderste */
  private hit(p: P): string { const tol = 4 * this.look().mm, l = this.boxes().reverse().filter((b) => Math.abs(p.x - b.x) <= b.w / 2 + (b.w < 60 ? tol : 0) && Math.abs(p.z - b.z) <= b.d / 2 + (b.d < 60 || this.upright ? tol : 0)); return (this.upright ? l[0] : l.sort((a, b) => a.w * a.d - b.w * b.d)[0])?.id ?? ""; }
  private reach() { return Math.min(260, this.look().mm * 16); }
  private ghost(p: P): (Rect & { on: boolean }) | null { const t = this.now; if (!t) return null; const w = t.size[this.turned ? 2 : 0], d = t.size[this.turned ? 0 : 2], r = { ...p, w, d }; return { ...r, ...snapRect(r, this.level(), this.reach(), 100) }; }
  /** Alle Podeste auf dieser Höhe, auch die gerade nicht bearbeiteten */
  private level() { const y = this.height; return this.decks(null).filter((d) => Math.abs(d.y - y) < 50); }
  /** Aufgezogene Fläche: beginnt an einer Kante oder am Raster und wächst in Podestmaßen */
  private area(a: P, b: P) {
    const t = this.now; if (!t) return null; const start = snapRect({ ...a, w: 0, d: 0 }, this.level(), this.reach(), 100), r = tile(Math.abs(b.x - start.x), Math.abs(b.z - start.z), t, this.choices(), this.turned); if (!r) return null;
    const x0 = b.x < start.x ? start.x - r.w : start.x, z0 = b.z < start.z ? start.z - r.d : start.z, busy = this.level(), list = r.decks.map((k) => ({ part: k.part, turned: k.turned, x: x0 + k.x, z: z0 + k.z, w: k.part.size[k.turned ? 2 : 0], d: k.part.size[k.turned ? 0 : 2] })); return { ...r, list: list.filter((k) => !busy.some((o) => overlap(k, o))), skipped: list.filter((k) => busy.some((o) => overlap(k, o))).length };
  }
  /** Weg beim Schieben im Bild: das angefasste Teil rastet ein, die übrigen gehen mit. Von der Seite geht es nur waagerecht oder nur in der Höhe */
  private shift(): P {
    const g = this.drag!, sel = new Set(this.c.sel()), all = this.boxes(), me = all.find((d) => d.id === g.hit); if (!me) return { x: 0, z: 0 };
    if (!this.upright) { const near = this.decks(null), at = near.find((d) => d.id === me.id)?.y, to = snapRect({ ...me, x: me.x + g.d.x, z: me.z + g.d.z }, near.filter((d) => !sel.has(d.id) && (at === undefined || Math.abs(d.y - at) < 50)), this.reach(), 100); return { x: to.x - me.x, z: to.z - me.z }; }
    if (Math.abs(g.d.z) > Math.abs(g.d.x)) { const top = me.z - me.d / 2, low = Math.max(...all.filter((b) => sel.has(b.id)).map((b) => b.z + b.d / 2)), d = Math.round((top + g.d.z) / 100) * 100 - top; return { x: 0, z: low + d > 0 ? -low : d }; }
    const line = (b: Rect) => ({ x: b.x, w: b.w, z: 0, d: 10 }); return { x: snapRect({ ...line(me), x: me.x + g.d.x }, all.filter((b) => !sel.has(b.id)).map(line), this.reach(), 100).x - me.x, z: 0 };
  }
  /** Weg im Bild als Weg im Raum */
  private world(d: P): Vec3 { return this.face === "oben" ? [d.x, 0, d.z] : this.face === "seite" ? [0, -d.z, -d.x] : [this.face === "vorn" ? d.x : -d.x, -d.z, 0]; }

  // ---------- Spiegelebenen, Linien und Kreise ----------
  private seek: Trace | null = null;
  trace(t: Trace | null) { this.seek = t; this.draw(); }
  /** Stelle im Raum als Stelle im Bild, `y` ordnet nach der Tiefe */
  private seen(v: Vector3): P & { y: number } { return this.face === "oben" ? { x: v.x, z: v.z, y: -v.y } : this.face === "seite" ? { x: -v.z, z: -v.y, y: -v.x } : this.face === "vorn" ? { x: v.x, z: -v.y, y: -v.z } : { x: -v.x, z: -v.y, y: v.z }; }
  /** Ebenen und Achsen, die hier als Linie zu sehen sind: ein Punkt darauf und ihre Richtung im Bild. Achsen, die auf einen zu laufen, sind ein Punkt */
  private edges() {
    const k = this.c.marks(); return guides(this.c.plan()).flatMap(([id, p]): Edge[] => {
      const on = id === k.plane || id === k.shown; if (p.hidden && !on) return []; const n = this.seen(new Vector3(...p.by).normalize()), l = Math.hypot(n.x, n.z), at = this.seen(new Vector3(...p.at)) as P; if (p.path) return [{ id, name: p.name, on, at, n: { x: 0, z: 0 }, dot: false, line: outline(p.path) }]; if (p.axis) return l > 0.02 && l < 0.98 ? [] : [{ id, name: p.name, on, at, n: l > 0.98 ? { x: -n.z / l, z: n.x / l } : { x: 0, z: 0 }, dot: l < 0.02 }]; return l < 0.98 ? [] : [{ id, name: p.name, on, at, dot: false, n: { x: n.x / l, z: n.z / l } }]; });
  }
  private edgeAt(p: P, reach: number) { const mm = this.look().mm; return this.edges().filter((e) => e.line ? near2(p, e.line.map((q) => this.seen(q))) < reach * mm : e.dot ? Math.hypot(p.x - e.at.x, p.z - e.at.z) < (reach + 5) * mm : Math.abs((p.x - e.at.x) * e.n.x + (p.z - e.at.z) * e.n.z) < reach * mm).sort((a, b) => +(b.dot || !!b.line) - +(a.dot || !!a.line))[0]; }
  /** Stelle für einen Pfad: Ecken, Kanten und Mitten der Teile fangen, sonst das Raster. Von oben bleibt die Höhe der Auswahl */
  private spot(p: P): { at: Vector3; name: string } {
    const t = this.seek!, reach = this.look().mm * 12, all = this.boxes(), near = all.flatMap((b) => [-0.5, 0, 0.5].flatMap((i) => [-0.5, 0, 0.5].map((j) => ({ x: b.x + b.w * i, z: b.z + b.d * j })))).map((q) => ({ q, d: Math.hypot(q.x - p.x, q.z - p.z) })).filter((x) => x.d < reach).sort((a, b) => a.d - b.d)[0]?.q, q = near ?? { x: Math.round(p.x / 100) * 100, z: Math.round(p.z / 100) * 100 }, b = t.base;
    return { at: this.face === "oben" ? new Vector3(q.x, b.y, q.z) : this.face === "seite" ? new Vector3(b.x, Math.max(0, -q.z), -q.x) : new Vector3(this.face === "vorn" ? q.x : -q.x, Math.max(0, -q.z), b.z), name: near ? "Ecke oder Mitte" : this.face === "oben" ? `Höhe ${m(b.y)}` : "Freie Stelle" };
  }
  private overTrace(e: PointerEvent) { this.seek!.up.set(...(this.face === "oben" ? [0, 1, 0] : this.face === "seite" ? [1, 0, 0] : [0, 0, 1]) as Vec3); const p = this.point(e), mm = this.look().mm, reach = e.pointerType === "touch" ? 30 : 18; this.seek!.move((v) => { const q = this.seen(v); return { x: q.x / mm, y: q.z / mm, z: q.y }; }, p.x / mm, p.z / mm, reach, () => this.spot(p)); }
  /** Zeichnet Spiegelebenen, die Linie der Anordnung und was gerade gezeigt wird */
  private signs(X: (x: number) => number, Z: (z: number) => number): Element[] {
    const out: Element[] = [], k = this.c.marks(), t = this.seek, way = (l: Vector3[], c: string) => { if (l.length > 1) out.push(s("polyline", { points: l.map((v) => { const q = this.seen(v); return `${X(q.x).toFixed(1)},${Z(q.z).toFixed(1)}`; }).join(" "), class: c })); }, dot = (v: Vector3, c: string, r = 5) => { const q = this.seen(v); out.push(s("circle", { cx: X(q.x), cy: Z(q.z), r, class: c })); };
    for (const e of this.edges()) { const x = X(e.at.x), y = Z(e.at.z); if (e.line) { const a = { points: e.line.map((q) => { const w = this.seen(q); return `${X(w.x).toFixed(1)},${Z(w.z).toFixed(1)}`; }).join(" "), "data-plane": e.id }; out.push(s("polyline", { ...a, class: `mirror solid${e.on ? " on" : ""}` }), ...(e.on && k.reads.length ? [] : [s("text", { x: x + 8, y: y - 8, class: "mirror-name up" }, e.name)])); continue; } if (e.dot) { const a = { class: `mirror solid${e.on ? " on" : ""}`, "data-plane": e.id }; out.push(s("circle", { cx: x, cy: y, r: 8, ...a }), s("line", { x1: x - 13, y1: y, x2: x + 13, y2: y, ...a }), s("line", { x1: x, y1: y - 13, x2: x, y2: y + 13, ...a }), s("text", { x: x + 16, y: y - 8, class: "mirror-name up" }, e.name)); continue; } const d = { x: -e.n.z, y: e.n.x }, up = Math.abs(d.y) > Math.abs(d.x), f = up ? (64 - y) / d.y : (64 - x) / d.x; out.push(s("line", { x1: x - d.x * 9999, y1: y - d.y * 9999, x2: x + d.x * 9999, y2: y + d.y * 9999, class: `mirror${e.on ? " on" : ""}`, "data-plane": e.id }), s("text", { x: x + d.x * f + (up ? 8 : 0), y: y + d.y * f - (up ? 0 : 6), class: `mirror-name${up ? " up" : ""}` }, e.name)); }
    const read = (r: Reading) => { if (!r.bare) way([r.from, r.to], "read"); const a = this.seen(r.from), b = this.seen(r.to); out.push(s("text", { x: X(a.x + (b.x - a.x) * (r.at ?? 0.5)), y: Z(a.z + (b.z - a.z) * (r.at ?? 0.5)) - 7, class: "read-text" }, r.text)); };
    way(k.curve, "curve"); if (!t) { for (const r of k.reads) read(r); if (!this.safe) for (const g of k.grips) dot(g.at, "grip", 7); } if (k.hub) dot(k.hub, "hub", 4); if (!t) return out;
    if (t.kind === "rail") { for (const l of t.lines) if (l !== t.over) way(l.pts.map((p) => new Vector3(...p)), "may"); if (t.over) way(t.over.pts.map((p) => new Vector3(...p)), "trace now"); }
    else { way(t.way(), "trace"); for (const p of t.pts) dot(p, "knot"); if (t.at) dot(t.at, "knot now", 6); for (const r of t.reads()) read(r); } return out;
  }

  /** Umriss schräg stehender Teile, wie er wirklich liegt. null: das Rechteck stimmt schon */
  private slant(i: Item): P[] | null {
    const q = new Quaternion(...i.rot), x = new Vector3(1, 0, 0).applyQuaternion(q), z = new Vector3(0, 0, 1).applyQuaternion(q); if ([x, z].every((a) => Math.max(Math.abs(a.x), Math.abs(a.y), Math.abs(a.z)) > 0.9999)) return null;
    const e = extent(this.c.plan().parts[i.part]), p = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => this.seen(new Vector3(k & 1 ? e.max[0] : e.min[0], k & 2 ? e.max[1] : e.min[1], k & 4 ? e.max[2] : e.min[2]).applyQuaternion(q).add(new Vector3(...i.pos)))).sort((a, b) => a.x - b.x || a.z - b.z);
    const half = (l: P[]) => { const o: P[] = []; for (const c of l) { while (o.length > 1 && (o[o.length - 1].x - o[o.length - 2].x) * (c.z - o[o.length - 2].z) - (o[o.length - 1].z - o[o.length - 2].z) * (c.x - o[o.length - 2].x) <= 0) o.pop(); o.push(c); } o.pop(); return o; }; return [...half(p), ...half([...p].reverse())];
  }

  // ---------- Zeiger ----------
  private down(e: PointerEvent) {
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.svg.setPointerCapture(e.pointerId); this.svg.focus({ preventScroll: true });
    if (this.fingers.size === 2) { const [a, b] = [...this.fingers.values()]; this.pinch = { gap: Math.hypot(a.x - b.x, a.y - b.y), mm: this.look().mm }; this.drag = null; this.at = null; return; }
    if (this.fingers.size > 1) return; if (e.button === 2 || (e.button === 0 && e.ctrlKey)) return;
    const from = this.point(e), hit = this.hit(from), more = e.shiftKey, pan = e.button === 1, edge = pan || this.safe || this.put || this.seek ? undefined : this.edgeAt(from, e.pointerType === "touch" ? 14 : 6), line = edge && (!hit || edge.dot || edge.line || edge.id === this.c.marks().plane) ? edge : undefined, kind = pan || this.safe || this.seek ? "pan" : this.put ? "area" : line ? "plane" : hit ? "move" : more ? "band" : "pan", was = this.c.sel().includes(hit);
    if (!pan && !this.safe && !this.seek) { const reach = (e.pointerType === "touch" ? 26 : 13) * this.look().mm, far = (g: Grip) => { const q = this.seen(g.at); return Math.hypot(q.x - from.x, q.z - from.z); }, g = this.c.marks().grips.filter((x) => far(x) < reach).sort((a, b) => far(a) - far(b))[0]; if (g) { this.drag = { kind: "grip", grip: g, from, px: { x: e.clientX, y: e.clientY }, view: { ...this.look() }, moved: false, hit: "", was: false, more, d: { x: 0, z: 0 } }; return; } }
    if (kind === "move" && !was && !more) this.c.select([hit]);
    this.drag = { kind, from, px: { x: e.clientX, y: e.clientY }, view: { ...this.look() }, moved: false, hit, was, more, d: { x: 0, z: 0 }, ...(line ? { plane: { id: line.id, at: [...guide(this.c.plan(), line.id)!.at] as Vec3, by: [...guide(this.c.plan(), line.id)!.by] as Vec3 } } : {}) };
  }
  private move(e: PointerEvent) {
    if (this.fingers.has(e.pointerId)) this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch) { const [a, b] = [...this.fingers.values()]; if (!b) return; const mid = { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }; this.zoom((this.pinch.mm * this.pinch.gap) / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) / this.look().mm, this.point(mid)); return; }
    const g = this.drag; this.at = this.point(e); if (!g) { if (e.pointerType !== "touch") { if (this.seek) this.overTrace(e); this.draw(); } return; }
    if (!g.moved && Math.hypot(e.clientX - g.px.x, e.clientY - g.px.y) < 5) return; g.moved = true;
    if (g.kind === "pan") { this.view = { ...g.view, x: g.view.x - (e.clientX - g.px.x) * g.view.mm, z: g.view.z - (e.clientY - g.px.y) * g.view.mm }; this.draw(); return; }
    g.d = { x: this.at.x - g.from.x, z: this.at.z - g.from.z };
    if (g.grip) { const step = e.altKey ? 1 : 50, go = this.world(g.d), at = g.grip.at.toArray(); this.c.pull(g.grip.id, new Vector3(...at.map((x, k) => (Math.abs(go[k]) < 0.5 ? x : g.grip!.free ? Math.round((x + go[k]) / step) * step : x + go[k]))), e.altKey, false); this.draw(); return; }
    const loose = g.kind === "plane" ? guide(this.c.plan(), g.plane!.id) : undefined; if (loose?.axis || loose?.path) { const q = g.plane!, step = e.altKey ? 1 : 50, go = this.world(g.d); this.c.movePlane(q.id, q.at.map((x, k) => (Math.abs(go[k]) < 0.5 ? x : Math.round((x + go[k]) / step) * step)) as Vec3, q.by, false); this.c.hint(`${loose.path ? "Pfad" : "Achse"} verschoben, ${m(Math.hypot(g.d.x, g.d.z))}. Alt: ohne Raster`); this.draw(); return; }
    if (g.kind === "plane") { const q = g.plane!, n = new Vector3(...q.by).normalize(), from = new Vector3(...q.at).dot(n), to = Math.round((from + new Vector3(...this.world(g.d)).dot(n)) / (e.altKey ? 1 : 50)) * (e.altKey ? 1 : 50); this.c.movePlane(q.id, q.at.map((x, k) => x + n.getComponent(k) * (to - from)) as Vec3, q.by, false); this.c.hint(`Spiegelebene um ${m(to - from)} verschoben. Alt: ohne Raster`); this.draw(); return; }
    if (g.kind === "area") { const a = this.area(g.from, this.at); this.c.hint(a ? `${m(a.w)} × ${m(a.d)}, ${a.list.length} ${a.list.length === 1 ? "Podest" : "Podeste"}${a.skipped ? `, ${a.skipped} Plätze schon belegt` : ""}` : ""); }
    else if (g.kind === "move") { const d = this.shift(); this.c.hint(!this.upright ? `links/rechts ${m(d.x)}, vorn/hinten ${m(d.z)}` : d.z ? `${d.z < 0 ? "höher" : "tiefer"} ${m(Math.abs(d.z))}` : `${this.face === "seite" ? "vorn/hinten" : "links/rechts"} ${m(d.x)}`); } this.draw();
  }
  private up(e: PointerEvent) {
    this.fingers.delete(e.pointerId); if (this.pinch) { if (!this.fingers.size) this.pinch = null; return; } const g = this.drag; if (!g) return; const p = this.point(e), plan = this.c.plan(), y = this.height, group = this.group(); this.at = e.pointerType === "touch" ? null : p; this.c.hint("");
    if (this.seek) { this.drag = null; if (!g.moved && e.button === 0) { this.overTrace(e); this.seek.click(); } this.draw(); return; }
    if (g.grip) { this.drag = null; if (g.moved) this.c.pull(g.grip.id, g.grip.at, false, true); this.draw(); return; }
    if (g.plane) { const now = guide(this.c.plan(), g.plane.id); this.drag = null; if (g.moved && now) this.c.movePlane(g.plane.id, now.at, now.by, true); else this.c.pickPlane(g.plane.id); this.draw(); return; }
    const moved = g.moved, d = g.kind === "move" && moved ? this.shift() : null, area = g.kind === "area" && moved ? this.area(g.from, p) : null; this.drag = null;
    if (d && (d.x || d.z)) { const sel = new Set(this.c.sel()), l = plan.items.filter((i) => sel.has(i.id)); if (l.some((i) => i.locked)) this.c.say("Gesperrte Teile in der Auswahl, sie bleibt stehen"); else { const by = this.world(d); this.c.edit(() => { for (const i of l) i.pos = i.pos.map((v, k) => v + by[k]).map((v) => Math.round(v * 100) / 100) as Vec3; }); } }
    else if (area?.list.length) this.c.edit(() => { for (const k of area.list) putDeck(plan, k.part, k.x, y, k.z, k.turned, group); });
    else if (g.kind === "area" && !moved) {
      const r = this.ghost(p), t = this.now; if (r && t) { if (this.level().some((o) => overlap(r, o))) this.c.say("Hier liegt schon ein Podest"); else this.c.edit(() => putDeck(plan, t, r.x, y, r.z, this.turned, group)); }
    } else if (g.kind === "band" && moved) { const x0 = Math.min(p.x, g.from.x), x1 = Math.max(p.x, g.from.x), z0 = Math.min(p.z, g.from.z), z1 = Math.max(p.z, g.from.z); this.c.select([...new Set([...this.c.sel(), ...this.boxes().filter((k) => k.x > x0 && k.x < x1 && k.z > z0 && k.z < z1).map((k) => k.id)])]); }
    else if (!moved && g.kind === "move" && g.more) this.c.select(g.was ? this.c.sel().filter((i) => i !== g.hit) : [...this.c.sel(), g.hit]); else if (!moved && g.kind === "move" && g.was && this.c.sel().length > 1) this.c.select([g.hit]); else if (!moved && g.kind === "pan") this.c.select(this.safe && g.hit ? [g.hit] : []);
    this.draw();
  }

  // ---------- Handgriffe ----------
  /** Dreht die Auswahl um 90°, beim Setzen das nächste Podest */
  turn() {
    if (this.upright) { this.c.say("Drehen geht von oben"); return; } if (this.put) { this.turned = !this.turned; this.draw(); return; } const ids = new Set(this.c.sel()), l = this.boxes().filter((d) => ids.has(d.id)), b = hull(l); if (!b) { this.c.say("Erst etwas auswählen"); return; }
    const items = this.c.plan().items; if (items.some((i) => ids.has(i.id) && i.locked)) { this.c.say("Gesperrt, erst entsperren"); return; }
    // Die linke hintere Ecke bleibt stehen, so passt es danach wieder an die Nachbarn
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, W = b.x1 - b.x0, D = b.z1 - b.z0; this.c.edit(() => { for (const d of l) { const i = items.find((x) => x.id === d.id)!; const was = deckOf(i, this.c.plan().parts); i.pos = [b.x0 + D / 2 + (i.pos[2] - cz), i.pos[1], b.z0 + W / 2 - (i.pos[0] - cx)].map((v) => Math.round(v * 100) / 100) as Vec3; i.rot = was ? [...TURN[+!was.turned]] : (new Quaternion(...TURN[1]).multiply(new Quaternion(...i.rot)).toArray() as Item["rot"]); } });
  }
  setMode(mode: DeckPlan["mode"]) { this.mode = mode; if (mode === "setzen") this.c.select([]); this.draw(); this.c.changed(); }
  /** Ersetzt alles, was hier bearbeitet wird, durch eine Fläche dieser Größe. Hintere Kante und Mitte bleiben */
  private fill(w: number, d: number) {
    const t = this.now; if (!t) return; const r = tile(w, d, t, this.choices(), this.turned); if (!r) { this.c.say("Mit diesem Podest geht das nicht auf"); return; }
    const old = this.decks(), b = hull(old), y = this.height, group = this.group(), plan = this.c.plan(), gone = new Set(old.map((k) => k.id)); if (plan.items.some((i) => gone.has(i.id) && i.locked)) { this.c.say("Ein Podest ist gesperrt, es bleibt alles stehen"); return; }
    const x0 = Math.round(((b ? (b.x0 + b.x1) / 2 : 0) - r.w / 2) / 10) * 10, z0 = b ? b.z0 : Math.round(-r.d / 20) * 10, rest = this.decks(null).filter((k) => !gone.has(k.id) && Math.abs(k.y - y) < 50); let n = 0; this.c.select([]);
    this.c.edit(() => { plan.items = plan.items.filter((i) => !gone.has(i.id)); for (const k of r.decks) { const q = { x: x0 + k.x, z: z0 + k.z, w: k.part.size[k.turned ? 2 : 0], d: k.part.size[k.turned ? 0 : 2] }; if (rest.some((o) => overlap(q, o))) { n++; continue; } putDeck(plan, k.part, q.x, y, q.z, k.turned, group); } });
    this.c.say(`${m(r.w)} × ${m(r.d)}${r.w !== w || r.d !== d ? ", das nächste mögliche Maß" : ""}${n ? `. ${n} Plätze waren belegt` : ""}`); this.view = null; this.draw();
  }
  key(e: KeyboardEvent): boolean {
    const k = e.key.toLowerCase(); if (k === "r") { this.turn(); return true; } if (k === "f") { this.fit(); return true; } if (k === "n" && !this.upright) { this.setMode(this.mode === "setzen" ? "waehlen" : "setzen"); return true; }
    if (k === "escape") { if (this.drag) { this.drag = null; this.c.hint(""); this.draw(); } else if (this.put && this.decks().length) this.setMode("waehlen"); else if (this.c.sel().length) this.c.select([]); else if (!this.c.whole()) this.c.close(); return true; } return false;
  }

  // ---------- Bild ----------
  private draw() {
    if (!this.on) return; if (this.upright) { this.side(); return; } const { w, h: hh } = this.size(), v = this.look(), k = 1 / v.mm, X = (x: number) => (x - v.x) * k + w / 2, Z = (z: number) => (z - v.z) * k + hh / 2, out: Element[] = [], plan = this.c.plan(), g = this.drag, sel = new Set(this.c.sel()), list = this.decks(), mine = new Set(list.map((d) => d.id));
    const rect = (r: Rect, c: string, more: Record<string, string | number> = {}) => s("rect", { x: X(r.x - r.w / 2), y: Z(r.z - r.d / 2), width: r.w * k, height: r.d * k, class: c, ...more }), line = (x1: number, y1: number, x2: number, y2: number, c: string) => s("line", { x1, y1, x2, y2, class: c }), text = (x: number, y: number, t: string, c = "") => s("text", { x, y, class: c }, t);
    const step = [500, 1000, 2000, 5000, 10000].find((x) => x * k > 26) ?? 10000; for (let x = Math.ceil((v.x - w / 2 / k) / step) * step; X(x) < w; x += step) out.push(line(X(x), 0, X(x), hh, x ? "grid" : "grid main")); for (let z = Math.ceil((v.z - hh / 2 / k) / step) * step; Z(z) < hh; z += step) out.push(line(0, Z(z), w, Z(z), z ? "grid" : "grid main"));
    const r = plan.room; out.push(rect({ x: 0, z: 0, w: r.width, d: r.depth }, "room"));
    const whole = this.c.whole(), rest: Element[] = [], go = g?.kind === "move" && g.moved ? this.shift() : { x: 0, z: 0 }; for (const i of this.c.items()) if (!mine.has(i.id)) { const b = shadow(i, plan.parts), on = sel.has(i.id); const lie = this.slant(i), dx = on ? go.x : 0, dz = on ? go.z : 0; if (lie) { out.push(s("polygon", { points: lie.map((p) => `${X(p.x + dx).toFixed(1)},${Z(p.z + dz).toFixed(1)}`).join(" "), class: !whole ? "other" : isDeck(plan.parts[i.part]) ? `deck${on ? " on" : ""}` : `extra${on ? " on" : ""}`, "data-part": i.id })); continue; } if (whole) rest.push(rect(on ? { ...b, x: b.x + go.x, z: b.z + go.z } : b, `extra${on ? " on" : ""}`, { "data-part": i.id })); else out.push(rect(b, isDeck(plan.parts[i.part]) ? "other deck-other" : "other")); }
    const d = go, now = list.map((x) => (sel.has(x.id) && (d.x || d.z) ? { ...x, x: x.x + d.x, z: x.z + d.z } : x)), bad = clashing([...now, ...this.decks(null).filter((x) => !mine.has(x.id))]);
    for (const x of now.sort((a, b) => a.y - b.y)) { const [a, , b] = plan.parts[x.part].size; out.push(rect(x, `deck${sel.has(x.id) ? " on" : ""}${bad.has(x.id) ? " bad" : ""}`, { "data-deck": x.id })); if (Math.min(x.w, x.d) * k > 22 && Math.max(x.w, x.d) * k > 46) { const t = text(X(x.x), Z(x.z) + 4, `${a / 10} × ${b / 10}`); if (x.w < x.d && x.w * k < 62) t.setAttribute("transform", `rotate(-90 ${X(x.x)} ${Z(x.z)})`); out.push(t); } }
    const moving = d.x || d.z; if (!moving) { const at = new Map(this.c.items().map((i) => [i.id, i])); for (const f of feet(this.c.items().filter((i) => mine.has(i.id)), plan.parts)) { const i = at.get(f.item)!, o = new Vector3(f.at[0], 0, f.at[1]).applyQuaternion(new Quaternion(...i.rot)); out.push(s("circle", { cx: X(i.pos[0] + o.x), cy: Z(i.pos[2] + o.z), r: Math.max(2, 24 * k), class: "foot" })); } }
    out.push(...rest); const b = hull(now); if (b) { const y = Z(b.z0) - 16, x = X(b.x0) - 16; out.push(line(X(b.x0), y, X(b.x1), y, "dim"), line(X(b.x0), y - 5, X(b.x0), y + 5, "dim"), line(X(b.x1), y - 5, X(b.x1), y + 5, "dim"), text((X(b.x0) + X(b.x1)) / 2, y - 6, m(b.x1 - b.x0), "size"), line(x, Z(b.z0), x, Z(b.z1), "dim"), line(x - 5, Z(b.z0), x + 5, Z(b.z0), "dim"), line(x - 5, Z(b.z1), x + 5, Z(b.z1), "dim")); const t = text(x - 6, (Z(b.z0) + Z(b.z1)) / 2, m(b.z1 - b.z0), "size"); t.setAttribute("transform", `rotate(-90 ${x - 6} ${(Z(b.z0) + Z(b.z1)) / 2})`); out.push(t, text((X(b.x0) + X(b.x1)) / 2, Z(b.z1) + 22, "vorn, zum Publikum", "front")); }
    if (this.put) { const a = g?.kind === "area" && g.moved && this.at ? this.area(g.from, this.at) : null, one = !a && this.at && !g && !this.seek && !this.c.marks().grips.length ? this.ghost(this.at) : null; for (const x of a?.list ?? []) out.push(rect(x, "ghost")); if (one) out.push(rect(one, this.level().some((o) => overlap(one, o)) ? "ghost bad" : "ghost")); }
    if (g?.kind === "band" && g.moved && this.at) out.push(rect({ x: (g.from.x + this.at.x) / 2, z: (g.from.z + this.at.z) / 2, w: Math.abs(this.at.x - g.from.x), d: Math.abs(this.at.z - g.from.z) }, "band"));
    out.push(...this.signs(X, Z));
    this.svg.setAttribute("viewBox", `0 0 ${w} ${hh}`); this.svg.style.cursor = this.put || this.seek ? "crosshair" : ""; this.svg.replaceChildren(...out);
  }

  /** Vorn, Seite und Hinten: Boden, Füße, Podeste und ihre Höhen */
  private side() {
    const { w, h: hh } = this.size(), v = this.look(), k = 1 / v.mm, X = (x: number) => (x - v.x) * k + w / 2, Y = (z: number) => (z - v.z) * k + hh / 2, out: Element[] = [], plan = this.c.plan(), g = this.drag, sel = new Set(this.c.sel()), all = this.boxes(), mine = new Set(all.map((b) => b.id)), d = g?.kind === "move" && g.moved ? this.shift() : { x: 0, z: 0 }, now = all.map((b) => (sel.has(b.id) ? { ...b, x: b.x + d.x, z: b.z + d.z } : b)), by = this.world(d);
    const rect = (r: Rect, c: string, more: Record<string, string | number> = {}) => s("rect", { x: X(r.x - r.w / 2), y: Y(r.z - r.d / 2), width: Math.max(1, r.w * k), height: Math.max(1, r.d * k), class: c, ...more }), line = (x1: number, y1: number, x2: number, y2: number, c: string) => s("line", { x1, y1, x2, y2, class: c }), text = (x: number, y: number, t: string, c = "") => s("text", { x, y, class: c }, t);
    const step = [100, 500, 1000, 2000, 5000].find((x) => x * k > 26) ?? 5000; for (let x = Math.ceil((v.x - w / 2 / k) / step) * step; X(x) < w; x += step) out.push(line(X(x), 0, X(x), Y(0), x ? "grid" : "grid main")); for (let z = Math.ceil((v.z - hh / 2 / k) / step) * step; z < 0 && Y(z) < hh; z += step) out.push(line(0, Y(z), w, Y(z), "grid"));
    out.push(s("rect", { x: 0, y: Y(0), width: w, height: Math.max(0, hh - Y(0)), class: "ground" }), line(0, Y(0), w, Y(0), "floor"));
    for (const i of this.c.items()) if (!mine.has(i.id)) out.push(rect(this.item(i, false), "other"));
    // Füße gehen mit dem mit, was gerade geschoben wird. Hintereinander liegende nur einmal zeichnen
    const moved = this.c.items().filter((i) => all.some((b) => b.deck && b.id === i.id)).map((i) => (sel.has(i.id) ? { ...i, pos: i.pos.map((x, n) => x + by[n]) as Vec3 } : i)), at = new Map(moved.map((i) => [i.id, i])), seen = new Set<string>();
    for (const f of feet(moved, plan.parts)) { const i = at.get(f.item)!, o = new Vector3(f.at[0], 0, f.at[1]).applyQuaternion(new Quaternion(...i.rot)), x = this.face === "seite" ? -(i.pos[2] + o.z) : this.face === "vorn" ? i.pos[0] + o.x : -(i.pos[0] + o.x), high = i.pos[1] - plan.parts[i.part].size[1], key = `${Math.round(x)}|${Math.round(high)}`; if (seen.has(key)) continue; seen.add(key); out.push(rect({ x, z: -high / 2, w: 48, d: high }, "leg")); }
    for (const b of now) out.push(rect(b, `${b.deck ? "deck" : "extra"}${sel.has(b.id) ? " on" : ""}`, { [b.deck ? "data-deck" : "data-part"]: b.id })); for (const b of now) if (sel.has(b.id)) out.push(rect(b, "picked"));
    const decks = now.filter((b) => b.deck), b = hull(decks); if (b) {
      const y = Math.max(20, Y(hull(now)!.z0) - 16); out.push(line(X(b.x0), y, X(b.x1), y, "dim"), line(X(b.x0), y - 5, X(b.x0), y + 5, "dim"), line(X(b.x1), y - 5, X(b.x1), y + 5, "dim"), text((X(b.x0) + X(b.x1)) / 2, y - 6, m(b.x1 - b.x0), "size"));
      // Jede Höhe einmal
      [...new Set(decks.map((q) => Math.round(q.d / 2 - q.z)))].sort((p, q) => p - q).forEach((top, n) => { const x = X(b.x0) - 18 - n * 34, t = text(x - 6, (Y(-top) + Y(0)) / 2, m(top), "size high"); t.setAttribute("transform", `rotate(-90 ${x - 6} ${(Y(-top) + Y(0)) / 2})`); out.push(line(x, Y(-top), x, Y(0), "dim"), line(x - 5, Y(-top), x + 5, Y(-top), "dim"), line(x - 5, Y(0), x + 5, Y(0), "dim"), t); });
      if (this.face === "seite") out.push(text(X(b.x0), Y(0) + 20, "vorn", "front"), text(X(b.x1), Y(0) + 20, "hinten", "front")); else out.push(text((X(b.x0) + X(b.x1)) / 2, Y(0) + 20, this.face === "vorn" ? "von vorn gesehen" : "von hinten gesehen", "front"));
    } else out.push(text(w / 2, Y(0) + 24, "Noch kein Podest, gesetzt wird von oben", "front"));
    if (g?.kind === "band" && g.moved && this.at) out.push(rect({ x: (g.from.x + this.at.x) / 2, z: (g.from.z + this.at.z) / 2, w: Math.abs(this.at.x - g.from.x), d: Math.abs(this.at.z - g.from.z) }, "band"));
    out.push(...this.signs(X, Y));
    this.svg.setAttribute("viewBox", `0 0 ${w} ${hh}`); this.svg.style.cursor = this.seek ? "crosshair" : ""; this.svg.replaceChildren(...out);
  }

  // ---------- Leiste und linke Spalte ----------
  bar(): Child[] {
    const list = this.choices(), t = this.now, set = this.put, sel = new Set(this.c.sel()), some = this.boxes().some((d) => sel.has(d.id)), picked = this.decks().filter((d) => sel.has(d.id)), high = picked[0]?.y ?? (set ? this.height : this.decks()[0]?.y ?? this.height);
    return [!this.upright && choice("Werkzeug", [{ value: false, text: "Auswählen", icon: "zeiger", title: "Antippen wählt, Umschalt wählt dazu, Ziehen verschiebt" }, { value: true, text: "Setzen", icon: "plus", id: "deck-put", title: "Klick setzt ein Podest, Aufziehen belegt eine Fläche (Taste N)" }], set, (v) => this.setMode(v ? "setzen" : "waehlen")),
      fold("deck-set", `${Math.round(high) / 10} cm`, "Podest und Höhe", [!this.upright && h("label", {}, "Podest", h("select", { id: "deck-part", onchange: (e: Event) => { this.part = (e.target as HTMLSelectElement).value; this.setMode("setzen"); } }, ...list.map((p) => h("option", { value: p.id, selected: p.id === t?.id }, p.name.replace(/ Podest/, ""))))),
      h("label", { title: set ? "Oberkante der nächsten Podeste" : picked.length ? "Oberkante der ausgewählten Podeste" : "Oberkante der ganzen Bühne" }, "Höhe cm", h("input", { type: "number", className: "deck-high", id: "deck-high", min: "10", max: "300", step: "10", value: String(Math.round(high) / 10), onchange: (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber * 10; if (!(v >= 100 && v <= 3000)) { this.c.changed(); return; } this.c.setHeight(v); this.next = v; if (set) { this.draw(); return; } const on = new Set((picked.length ? picked : this.decks()).map((d) => d.id)); 
        // Hebt sich die ganze Bühne, geht mit, was darauf steht oder daran hängt, etwa das Geländer. Was am Boden steht, bleibt
        const parts = this.c.plan().parts, all = this.decks(), low = Math.min(...all.map((d) => d.y - parts[d.part].size[1])) - 150, by = v - high, along = new Set(this.c.whole() && !picked.length && all.every((d) => d.y === high) ? this.c.items().filter((i) => !on.has(i.id) && bounds([i], parts).min.y > low).map((i) => i.id) : []);
        this.c.edit(() => { for (const i of this.c.plan().items) if (i.locked) continue; else if (on.has(i.id)) i.pos = [i.pos[0], v, i.pos[2]]; else if (along.has(i.id)) i.pos = [i.pos[0], i.pos[1] + by, i.pos[2]]; }); } }))]), gap(),
      !this.upright && tool("drehen", "Drehen", { id: "deck-turn", title: "Um 90° drehen (Taste R)", disabled: !set && !some, onclick: () => this.turn() }), !set && this.c.arrange(), some && !set && tool("weg", "Löschen", { id: "deck-del", title: "Löschen (Entf)", onclick: () => this.remove() }), tool("alles", "Alles zeigen", { id: "deck-fit", title: "Alles zeigen (Taste F)", onclick: () => this.fit() }), h("button", { className: "main", id: "deck-done", title: this.c.whole() ? "Schließt die Baugruppe" : "Zurück zum Plan", onclick: () => this.c.close() }, "Fertig")];
  }
  remove() { const on = new Set(this.boxes().filter((d) => this.c.sel().includes(d.id)).map((d) => d.id)), plan = this.c.plan(), locked = plan.items.some((i) => on.has(i.id) && i.locked); if (on.size) this.c.edit(() => { plan.items = plan.items.filter((i) => !on.has(i.id) || i.locked); }); if (locked) this.c.say("Gesperrtes bleibt stehen"); }
  left(): Child[] {
    const list = this.decks(), b = hull(list), plan = this.c.plan(), skew = activeItems(plan).filter((i) => isDeck(plan.parts[i.part]) && !deckOf(i, plan.parts)).length, bad = clashing(list).size, legs = feet(this.c.items().filter((i) => list.some((d) => d.id === i.id)), plan.parts).length, wide = h("input", { type: "number", id: "deck-w", min: "0.5", step: "0.5", value: b ? String((b.x1 - b.x0) / 1000) : "6" }), deep = h("input", { type: "number", id: "deck-d", min: "0.5", step: "0.5", value: b ? String((b.z1 - b.z0) / 1000) : "4" }), fact = (l: string, t: string) => h("li", {}, h("span", {}, l), h("b", {}, t));
    return [h("h2", {}, "Bühne"), list.length ? h("ul", { id: "deck-facts" }, fact("Außenmaß", b ? `${m(b.x1 - b.x0)} × ${m(b.z1 - b.z0)}` : ""), fact("Fläche", `${(list.reduce((n, d) => n + d.w * d.d, 0) / 1e6).toLocaleString("de", { maximumFractionDigits: 2 })} m²`), fact("Podeste", String(list.length)), fact("Füße", String(legs))) : !skew && h("p", { className: "muted" }, "Noch kein Podest. In der Ansicht von oben setzt ein Klick eins, Aufziehen belegt eine Fläche."),
      bad > 0 && h("p", { className: "note", id: "deck-bad" }, `${bad} Podeste liegen ineinander, rot umrandet.`), skew > 0 && h("p", { className: "note info" }, `${skew} schräg stehende ${skew === 1 ? "Podest lässt" : "Podeste lassen"} sich nur in 3D bearbeiten.`),
      h("h2", {}, "Ganze Fläche"), h("div", { className: "grid3" }, h("label", {}, "Breite m", wide), h("label", {}, "Tiefe m", deep)), h("div", { className: "row" }, h("button", { id: "deck-fill", title: list.length ? "Ersetzt die Podeste dieser Bühne, Rückgängig geht" : "", onclick: () => { const w = wide.valueAsNumber * 1000, d = deep.valueAsNumber * 1000; if (w >= 250 && d >= 250 && w <= 60000 && d <= 60000) this.fill(w, d); else this.c.say("Bitte Maße zwischen 0,25 und 60 m"); } }, list.length ? "Neu belegen" : "Belegen")), h("p", { className: "muted" }, "Vorrangig mit dem gewählten Podest, am Rand mit kleineren aus demselben System."),
      !this.all && this.decks(null).length > list.length && h("div", { className: "row" }, h("button", { id: "deck-all", onclick: () => this.showAll() }, "Alle Podeste bearbeiten"))];
  }
}

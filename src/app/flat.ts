// Rackblende von vorn in 2D: Stecker, Ausschnitte und Texte auswählen, ziehen, ausrichten. Maße in mm, y nach unten.
import { boxes, EAR, FRONT, HE, holesOf, issues, room, type Cutout } from "../core/make.ts";
import { ears } from "../core/drill.ts";
import { align, footprint, type Box, type Connector, type Connectors, type Guide, type Strip } from "../core/panel.ts";
import type { Place } from "../core/sysboxx.ts";
import { h } from "./dom.ts";
import { engraver, ready } from "./engraving.ts";
import { glyph, PAD } from "./front.ts";
import type { Blende } from "./plugs.ts";

/** Was gerade bearbeitet wird. `fixed`: fertiges Steckerfeld, die Löcher bleiben, wo sie sind */
export interface Sheet { key: string; m: Blende; fixed: boolean; strip?: Strip; change(m: Blende): void;
  /** SYSBOXX: Bleche, fest eingebaute Buchsen, passende Stecker je Loch */
  plates?: { list: Place[]; on: string; choose(id: string): void; fixed: Cutout[] }; ok?(c: Connector, hole: Cutout): boolean }
export interface FlatEvents { select(): void; hint(t: string): void }
type Point = { x: number; y: number };
const NS = "http://www.w3.org/2000/svg";
const s = (tag: string, a: Record<string, string | number>, ...kids: (Element | string)[]) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v)); e.append(...kids); return e; };
const f = (v: number) => (Math.round(v * 100) / 100).toLocaleString("de"), r2 = (x: number) => Math.round(x * 100) / 100;
const KEY = "vision.blende";

export class Flat {
  readonly pick = new Set<string>();
  /** Hilfslinien, Raster und Lochbild, gelten für alle Blenden */
  set = { guides: true, grid: 0, from: "mitte" as "mitte" | "ecke", holes: false };
  sheet: Sheet | null = null; cons: Connectors | null = null;
  /** Nur ansehen */ safe = false;
  private box = h("div", { id: "flat", hidden: true }); private svg = s("svg", { role: "img", tabindex: 0 }) as SVGSVGElement;
  private view: { x: number; y: number; mm: number } | null = null;   // Mitte des Bilds und mm je Bildpunkt
  private live: Blende | null = null; private guides: Guide[] = []; private frame: { a: Point; b: Point } | null = null;
  private drag: { id: number; from: Point; at: Point; base: Blende; me: Box; moved: boolean; was: string[] } | null = null;
  private urls = new Map<string, string>();

  private host: HTMLElement; private src: () => Promise<Connectors>; private on: FlatEvents;
  constructor(host: HTMLElement, src: () => Promise<Connectors>, on: FlatEvents) {
    this.host = host; this.src = src; this.on = on;
    try { const o = JSON.parse(localStorage.getItem(KEY) ?? "{}"); this.set = { guides: o.guides !== false, grid: [0, 1, 2, 2.5, 5, 10].includes(o.grid) ? o.grid : 0, from: o.from === "ecke" ? "ecke" : "mitte", holes: !!o.holes }; } catch { /* Vorgaben */ }
    this.box.append(this.svg); host.append(this.box);
    new ResizeObserver(() => { if (!this.box.hidden) this.draw(); }).observe(host);
    this.svg.addEventListener("pointerdown", (e) => this.down(e)); this.svg.addEventListener("pointermove", (e) => this.move(e)); this.svg.addEventListener("pointerup", (e) => this.up(e)); this.svg.addEventListener("pointercancel", () => this.cancel());
    this.svg.addEventListener("contextmenu", (e) => e.preventDefault());
    this.svg.addEventListener("wheel", (e) => { e.preventDefault(); const v = this.now(), p = this.point(e), k = Math.max(0.02, Math.min(2, v.mm * Math.exp(e.deltaY * 0.0015))) / v.mm; this.view = { x: p.x + (v.x - p.x) * k, y: p.y + (v.y - p.y) * k, mm: v.mm * k }; this.draw(); }, { passive: false });
  }
  get on2d() { return !this.box.hidden; }
  save(o: Partial<Flat["set"]>) { Object.assign(this.set, o); try { localStorage.setItem(KEY, JSON.stringify(this.set)); } catch { /* gilt bis zum Neuladen */ } this.draw(); }
  /** Zeigt diese Blende, null räumt die Ansicht weg. Mit `seen` = false bleiben Auswahl und Angaben, im Bild ist die 3D-Ansicht */
  show(sheet: Sheet | null, seen = true) {
    if (sheet?.key !== this.sheet?.key) { this.pick.clear(); this.view = null; }
    this.sheet = sheet; this.box.hidden = !sheet || !seen; this.live = null; this.guides = []; this.drag = null; if (!sheet) { this.svg.replaceChildren(); return; }
    const have = new Set([...sheet.m.cutouts, ...(sheet.m.texts ?? [])].map((o) => o.id)); for (const id of this.pick) if (!have.has(id)) this.pick.delete(id);
    if (!this.cons) void this.src().then((c) => { this.cons = c; this.draw(); this.on.select(); }, () => {});
    const texts = sheet.m.texts ?? []; if (engraver.missing(texts).length) void ready(texts).then((ok) => { if (ok) { this.draw(); this.on.select(); } });
    this.draw();
  }
  fit() { this.view = null; this.draw(); }
  choose(ids: string[]) { this.pick.clear(); for (const id of ids) this.pick.add(id); this.on.select(); this.draw(); }

  private now() {
    if (this.view) return this.view; const w = this.host.clientWidth || 1, hh = (this.host.clientHeight || 1) - 90, H = this.sheet!.m.he * HE;   // unten liegt die Leiste
    const mm = Math.max((FRONT + 40) / w, (H + 40) / Math.max(60, hh)); return { x: FRONT / 2, y: H / 2 + 15 * mm, mm };
  }
  private point(e: MouseEvent): Point { const r = this.svg.getBoundingClientRect(), v = this.now(); return { x: v.x + (e.clientX - r.left - r.width / 2) * v.mm, y: v.y + (e.clientY - r.top - r.height / 2) * v.mm }; }
  private m() { return this.live ?? this.sheet!.m; }
  private hit(e: Event): string | null { return (e.target as Element).closest?.("[data-el]")?.getAttribute("data-el") ?? null; }

  private down(e: PointerEvent) {
    if (!this.sheet) return; this.svg.focus({ preventScroll: true }); const p = this.point(e), id = this.hit(e); this.svg.setPointerCapture(e.pointerId);
    const base = this.sheet.m, was = [...this.pick], all = boxes(base, engraver.size), blank: Box = { x: 0, y: 0, w: 0, h: 0 };
    if (e.button === 1 || e.button === 2) { this.drag = { id: -1, from: { x: e.clientX, y: e.clientY }, at: { ...this.now() }, base, me: blank, moved: false, was }; return; }
    if (e.button) return;
    const plate = id ? null : (e.target as Element).closest?.("[data-sheet]")?.getAttribute("data-sheet"); if (plate && this.sheet.plates && !e.shiftKey) { if (this.pick.size) this.choose([]); this.sheet.plates.choose(plate); return; }
    if (this.safe && !id && !e.shiftKey) { if (this.pick.size) this.choose([]); this.drag = { id: -1, from: { x: e.clientX, y: e.clientY }, at: { ...this.now() }, base, me: blank, moved: false, was }; return; }
    if (!id) { this.drag = { id: -2, from: p, at: p, base, me: blank, moved: false, was: e.shiftKey ? was : [] }; if (!e.shiftKey && this.pick.size) this.choose([]); return; }
    if (e.shiftKey) { this.choose(this.pick.has(id) ? was.filter((x) => x !== id) : [...was, id]); if (!this.pick.has(id)) return; } else if (!this.pick.has(id)) this.choose([id]);
    if (this.sheet.fixed || this.safe) return;
    const l = [...this.pick].flatMap((k) => all.get(k) ?? []), x0 = Math.min(...l.map((b) => b.x - b.w / 2)), x1 = Math.max(...l.map((b) => b.x + b.w / 2)), y0 = Math.min(...l.map((b) => b.y - b.h / 2)), y1 = Math.max(...l.map((b) => b.y + b.h / 2));
    this.drag = { id: 1, from: p, at: p, base, me: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 }, moved: false, was };
  }
  private move(e: PointerEvent) {
    const d = this.drag; if (!d || !this.sheet) return;
    if (d.id === -1) { const v = this.now(); this.view = { mm: v.mm, x: d.at.x - (e.clientX - d.from.x) * v.mm, y: d.at.y - (e.clientY - d.from.y) * v.mm }; this.draw(); return; }
    const p = this.point(e), far = 4 * this.now().mm; if (!d.moved && Math.hypot(p.x - d.from.x, p.y - d.from.y) < far) return; d.moved = true;
    if (d.id === -2) {
      this.frame = { a: d.from, b: p }; const [x0, x1] = [Math.min(d.from.x, p.x), Math.max(d.from.x, p.x)], [y0, y1] = [Math.min(d.from.y, p.y), Math.max(d.from.y, p.y)];
      this.pick.clear(); for (const id of d.was) this.pick.add(id); for (const [id, b] of boxes(d.base, engraver.size)) if (b.x > x0 && b.x < x1 && b.y > y0 && b.y < y1) this.pick.add(id); this.draw(); return;
    }
    const want = { ...d.me, x: d.me.x + p.x - d.from.x, y: d.me.y + p.y - d.from.y }, H = d.base.he * HE;
    const to = e.shiftKey || e.altKey ? { x: Math.round(want.x * 10) / 10, y: Math.round(want.y * 10) / 10, guides: [] } : align(want, [...boxes(d.base, engraver.size)].filter(([id]) => !this.pick.has(id)).map(([, b]) => b), H, { ...this.set, reach: Math.max(0.3, Math.min(5, 7 * this.now().mm)) });
    this.guides = to.guides; this.live = this.shifted(d.base, to.x - d.me.x, to.y - d.me.y); this.on.hint(`x ${f(to.x)} mm, y ${f(to.y)} mm`); this.draw();
  }
  private up(e: PointerEvent) {
    const d = this.drag, live = this.live; this.drag = null; this.guides = []; this.live = null; this.on.hint(""); if (this.svg.hasPointerCapture(e.pointerId)) this.svg.releasePointerCapture(e.pointerId);
    if (this.frame) { this.frame = null; this.on.select(); this.draw(); } else if (d?.moved && live) this.sheet!.change(live); else if (d?.id === 1 && !e.shiftKey && d.was.length > 1) { const id = this.hit(e); if (id) this.choose([id]); } else this.draw();
  }
  private cancel() { this.drag = null; this.live = null; this.guides = []; this.frame = null; this.on.hint(""); this.draw(); }
  private shifted(m: Blende, dx: number, dy: number): Blende { const go = <T extends { id: string; x: number; y: number }>(o: T): T => (this.pick.has(o.id) ? { ...o, x: r2(o.x + dx), y: r2(o.y + dy) } : o); return { ...m, cutouts: m.cutouts.map(go), ...(m.texts ? { texts: m.texts.map(go) } : {}) }; }

  /** Entfernt die Auswahl. In fertigen Steckerfeldern bleibt das Loch offen */
  remove() {
    if (!this.sheet || !this.pick.size) return; const { m, fixed } = this.sheet, gone = (o: { id: string }) => this.pick.has(o.id);
    const next = fixed ? { ...m, cutouts: m.cutouts.map((c) => (gone(c) ? bare(c) : c)) } : { ...m, cutouts: m.cutouts.filter((c) => !gone(c)), ...(m.texts ? { texts: m.texts.filter((t) => !gone(t)) } : {}) }; if (!fixed) this.pick.clear(); this.sheet.change(next);
  }
  /** true: Taste ist behandelt */
  key(e: KeyboardEvent): boolean {
    if (!this.sheet || e.ctrlKey || e.metaKey || e.altKey) { if (this.sheet && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") { this.choose([...this.sheet.m.cutouts, ...(this.sheet.fixed ? [] : this.sheet.m.texts ?? [])].map((o) => o.id)); return true; } return false; }
    const k = e.shiftKey ? 5 : 0.5, go = ({ ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] } as Record<string, [number, number]>)[e.key];
    if (e.key === "Escape") { if (this.drag) this.cancel(); else if (this.pick.size) this.choose([]); else return false; return true; }
    if (go && this.pick.size) {
      if (!this.sheet.fixed) { this.sheet.change(this.shifted(this.sheet.m, ...go)); return true; }
      // Von Loch zu Loch
      const c = this.sheet.m.cutouts, at = c.findIndex((o) => this.pick.has(o.id)), cols = c.filter((o) => o.y === c[0].y).length, to = at + Math.sign(go[0]) + Math.sign(go[1]) * cols; if (c[to]) this.choose([c[to].id]); return true;
    }
    if (e.key === "Delete" || e.key === "Backspace") { this.remove(); return true; }
    if (e.key.toLowerCase() === "f") { this.fit(); return true; }
    return false;
  }

  // ---------- Zeichnung ----------
  draw() {
    if (!this.sheet || this.box.hidden) return; const v = this.now(), W = (this.host.clientWidth || 1) * v.mm, T = (this.host.clientHeight || 1) * v.mm, m = this.m(), H = m.he * HE, out: Element[] = [], { fixed, strip } = this.sheet;
    this.svg.setAttribute("viewBox", `${v.x - W / 2} ${v.y - T / 2} ${W} ${T}`); this.svg.setAttribute("aria-label", `Rackblende ${f(m.he)} HE von vorn`);
    const seg = (a: number[], b: number[], cls: string) => s("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: cls }), frame = (b: Box, by: number, cls: string) => s("rect", { x: b.x - b.w / 2 - by, y: b.y - b.h / 2 - by, width: b.w + 2 * by, height: b.h + 2 * by, class: cls });
    out.push(s("rect", { x: 0, y: 0, width: FRONT, height: H, rx: 1, class: "plate" }), ...ears(m.he).map(([x, y]) => s("rect", { x: x - 3.5, y: y - 1.7, width: 7, height: 3.4, rx: 1.7, class: "hole" })));
    const boxx = this.sheet.plates; for (const q of boxx?.list ?? []) out.push(s("rect", { x: q.x + 0.3, y: q.y + 0.5, width: q.w - 0.6, height: q.h - 1, rx: 0.8, class: `sheet${q.b ? "" : " blank"}`, ...(q.b ? { "data-sheet": q.b.id } : {}) }, s("title", {}, q.b ? `${q.b.name}, ${q.b.be} BE` : "Leerblech, füllt den freien Platz")));
    for (const q of boxx?.list ?? []) if (q.b && q.b.id === boxx!.on) out.push(s("rect", { x: q.x + 0.3, y: q.y + 0.5, width: q.w - 0.6, height: q.h - 1, class: "picked" }));
    if (!fixed) out.push(seg([EAR, 0], [EAR, H], "edge"), seg([FRONT - EAR, 0], [FRONT - EAR, H], "edge"));
    if (this.set.grid && !fixed) {
      const g = this.set.grid, [ox, oy] = this.set.from === "mitte" ? [FRONT / 2, H / 2] : [0, 0], main = g >= 10 ? 5 : Math.round(10 / g), lines: Record<"grid" | "grid main", string> = { grid: "", "grid main": "" }; if (g / v.mm > 3 || main * g / v.mm > 3) {
        for (let i = Math.ceil(-ox / g); ox + i * g <= FRONT; i++) lines[i % main ? "grid" : "grid main"] += `M${ox + i * g} 0V${H}`; for (let i = Math.ceil(-oy / g); oy + i * g <= H; i++) lines[i % main ? "grid" : "grid main"] += `M0 ${oy + i * g}H${FRONT}`;
        for (const [c, d] of Object.entries(lines)) if (c !== "grid" || g / v.mm > 3) out.push(s("path", { d, class: c })); }
    }
    if (strip) out.push(s("rect", { x: (FRONT - strip.w) / 2, y: (H - strip.h) / 2, width: strip.w, height: strip.h, class: "strip" }));
    const size = boxes(m, engraver.size), wrong = new Set(issues(m, engraver.size).flatMap((x) => x.ids));
    for (const c of boxx?.fixed ?? []) {
      const img = c.con ? this.image(c) : null, [w, hh] = c.con ? this.flange(c) : [c.w, c.h]; out.push(...(c.con ? [img ? s("image", { href: img, x: c.x - w / 2 - PAD, y: c.y - hh / 2 - PAD, width: w + 2 * PAD, height: hh + 2 * PAD, class: "still" }) : s("rect", { x: c.x - w / 2, y: c.y - hh / 2, width: w, height: hh, rx: 1.5, class: "socket still" })] : holesOf(c).map((q) => this.hole(c, q, "hole still"))));
      if (c.label) out.push(s("text", { x: c.x, y: c.y + hh / 2 + 3.2, class: "caption", "font-size": 2.6 }, c.label));
    }
    for (const c of m.cutouts) {
      const g = s("g", { "data-el": c.id }), img = c.con ? this.image(c) : null, b = size.get(c.id)!;
      g.append(...(c.con ? [] : holesOf(c)).map((q) => this.hole(c, q, "hole")));
      if (c.con && c.con !== "open") { const [w, hh] = c.type === "flansch" ? [c.w, c.h] : this.flange(c); g.append(img ? s("image", { href: img, x: c.x - w / 2 - PAD, y: c.y - hh / 2 - PAD, width: w + 2 * PAD, height: hh + 2 * PAD, ...(c.turn ? { transform: `rotate(-90 ${c.x} ${c.y})` } : {}) }) : s("rect", { x: c.x - w / 2, y: c.y - hh / 2, width: w, height: hh, rx: 1.5, class: "socket" })); }
      if (this.set.holes) g.append(...holesOf(c).map((q) => this.hole(c, q, "cut")), frame(b, 0, "edge"));
      g.append(s("rect", { x: b.x - b.w / 2, y: b.y - b.h / 2, width: b.w, height: b.h, class: "grab" }, s("title", {}, `${c.label ? `${c.label}, ` : ""}${c.name ?? (c.type === "d" ? "D-Loch" : c.type === "rund" ? "Rund" : "Eckig")}`))); out.push(g);
      if (fixed && c.label) out.push(s("text", { x: c.x, y: b.y + b.h / 2 + 4.6, class: "caption", "font-size": 3 }, c.label));
    }
    for (const t of m.texts ?? []) {
      const o = engraver.of(t), b = size.get(t.id)!, g = s("g", strip ? {} : { "data-el": t.id });
      g.append(o ? s("path", { d: o.d, transform: `translate(${t.x} ${t.y})`, class: strip ? "ink" : "engraved" }) : s("text", { x: t.x, y: t.y + t.h / 2, class: "caption", "font-size": t.h * 1.4 }, t.s)); if (!strip) g.append(frame(b, 0.8, "grab")); out.push(g);
    }
    for (const [id, b] of size) { if (wrong.has(id) && !fixed) out.push(frame(b, 0.3, "wrong")); if (this.pick.has(id)) out.push(frame(b, 1.2, "picked")); }
    for (const g of this.guides) { out.push(seg(g.a, g.b, `guide ${g.kind}`)); if (g.text) out.push(s("text", { x: (g.a[0] + g.b[0]) / 2, y: g.a[1] - 1.4, class: "size", "font-size": Math.max(3, 11 * v.mm) }, g.text)); }
    if (this.frame) { const { a, b } = this.frame; out.push(s("rect", { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y), class: "band" })); }
    this.svg.replaceChildren(...out);
  }
  private flange(c: Cutout): [number, number] { const k = this.cons?.connectors[c.con!]; const p = k && footprint(k); return p ? [p.w, p.h] : room(c); }
  private hole(c: Cutout, q: ReturnType<typeof holesOf>[number], cls: string) { const x = c.x + (q.x ?? 0), y = c.y + (q.y ?? 0); return q.t === "r" ? s("rect", { x: x - q.w! / 2, y: y - q.h! / 2, width: q.w!, height: q.h!, class: cls }) : s("circle", { cx: x, cy: y, r: q.d! / 2, class: cls }); }
  private image(c: Cutout): string | null {
    const k = `${c.con}|${c.mount ?? ""}`, u = this.urls.get(k), con = this.cons?.connectors[c.con!]; if (u !== undefined) return u || null; if (!con) return null;
    this.urls.set(k, ""); void glyph(c.con!, con, "f", c.mount === "hinten").then((i) => { if (i) { this.urls.set(k, i.src); this.draw(); } else this.urls.delete(k); }); return null;
  }
}
/** Loch ohne Stecker */
export const bare = ({ con, name, mount, label, ...c }: Cutout): Cutout => ({ ...c, label: "" });

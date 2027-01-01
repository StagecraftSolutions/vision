// Bühnenplatten in 2D von oben, füllt die Zeichenfläche: setzen, Flächen aufziehen, schieben, drehen. Rechnung: src/core/decks.ts
import { clashing, deckOf, hull, isDeck, overlap, putDeck, shadow, snapRect, tile, TURN, type Deck, type Rect } from "../core/decks.ts";
import { common } from "../core/groups.ts";
import { feet } from "../core/feet.ts";
import { activeItems, type Item, type Part, type Plan, type Vec3 } from "../core/plan.ts";
import { h, type Child } from "./dom.ts";

export interface DeckHost { plan(): Plan; items(): Item[]; sel(): string[]; select(ids: string[]): void; edit(f: () => void): void; library(): Map<string, Part>; say(t: string): void; hint(t: string): void; menu(x: number, y: number): void; changed(): void; close(): void; height(): number; setHeight(mm: number): void }
type P = { x: number; z: number };
const NS = "http://www.w3.org/2000/svg", s = (tag: string, a: Record<string, string | number>, ...kids: (Element | string)[]) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v)); e.append(...kids); return e; };
const m = (mm: number) => `${(mm / 1000).toLocaleString("de", { maximumFractionDigits: 2 })} m`;

export class DeckPlan {
  on = false; mode: "waehlen" | "setzen" = "waehlen";
  private box = h("div", { id: "decks", hidden: true }); private svg = s("svg", { role: "img", tabindex: 0, "aria-label": "Bühnenplatten von oben" }) as SVGSVGElement; private c: DeckHost; private host: HTMLElement;
  /** Podeste, die hier bearbeitet werden, null: alle */
  private only: Set<string> | null = null; private known = new Set<string>();
  private part = ""; private turned = false; private view: { x: number; z: number; mm: number } | null = null;
  private fingers = new Map<number, { x: number; y: number }>(); private at: P | null = null;
  private drag: { kind: "pan" | "move" | "area" | "band"; from: P; px: { x: number; y: number }; view: { x: number; z: number; mm: number }; moved: boolean; hit: string; was: boolean; more: boolean; d: P } | null = null;
  private pinch: { gap: number; mm: number } | null = null;

  constructor(host: HTMLElement, c: DeckHost) {
    this.c = c; this.host = host; this.box.append(this.svg); host.append(this.box); new ResizeObserver(() => { if (this.on) this.draw(); }).observe(host);
    const v = this.svg; v.addEventListener("pointerdown", (e) => this.down(e)); v.addEventListener("pointermove", (e) => this.move(e)); v.addEventListener("pointerup", (e) => this.up(e)); v.addEventListener("pointercancel", (e) => { this.fingers.delete(e.pointerId); this.drag = null; this.pinch = null; this.draw(); }); v.addEventListener("pointerleave", () => { if (!this.drag) { this.at = null; this.draw(); } });
    v.addEventListener("wheel", (e) => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.0015), this.point(e)); }, { passive: false });
    v.addEventListener("contextmenu", (e) => { e.preventDefault(); const id = this.hit(this.point(e)); if (!id) return; if (!this.c.sel().includes(id)) this.c.select([id]); this.c.menu(e.clientX, e.clientY); });
  }
  /** Öffnet den Planer mit diesen Podesten, ohne Angabe mit allen */
  open(ids?: string[]) { const all = this.decks(null), pick = ids?.filter((i) => all.some((d) => d.id === i)); this.only = pick?.length ? new Set(pick) : null; this.known = new Set(this.c.items().map((i) => i.id)); this.on = true; this.view = null; this.mode = all.length ? "waehlen" : "setzen"; const first = all.find((d) => !this.only || this.only.has(d.id)); if (first) { this.part = first.part; this.turned = first.turned; } this.box.hidden = false; this.update(); }
  close() { this.on = false; this.drag = null; this.box.hidden = true; this.svg.replaceChildren(); }
  get all() { return !this.only; }
  showAll() { this.only = null; this.view = null; this.update(); this.c.changed(); }
  fit() { this.view = null; this.draw(); }

  private decks(only = this.only): Deck[] { const p = this.c.plan(); return this.c.items().flatMap((i) => { const d = (!only || only.has(i.id)) && deckOf(i, p.parts); return d ? [d] : []; }); }
  /** Podeste zur Auswahl: erst was im Plan ist, dann die Library */
  private choices(): Part[] { const all = new Map<string, Part>(); for (const p of [...Object.values(this.c.plan().parts), ...this.c.library().values()]) if (isDeck(p) && !all.has(p.id)) all.set(p.id, p); return [...all.values()].sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true })); }
  private get now(): Part | undefined { const l = this.choices(); return l.find((p) => p.id === this.part) ?? l.find((p) => p.size[0] === 2000 && p.size[2] === 1000 && p.docks.some((d) => d.system === "frame-nivtec")) ?? l[0]; }
  private get height() { return this.decks()[0]?.y ?? this.c.height(); }
  private group() { const on = new Set(this.decks().map((d) => d.id)), l = this.c.items().filter((i) => on.has(i.id)); return l.length ? common(this.c.plan(), l) : undefined; }

  update() {
    if (!this.on) return;
    // Was hier dazukommt, gehört dazu, auch das Gegenstück an einer Spiegelebene
    const now = this.c.items(); if (this.only) { for (const i of now) if (!this.known.has(i.id)) this.only.add(i.id); } this.known = new Set(now.map((i) => i.id)); this.draw();
  }

  // ---------- Ansicht ----------
  private size() { return { w: this.host.clientWidth || 1, h: this.host.clientHeight || 1 }; }
  private look() {
    if (this.view) return this.view; const { w, h: hh } = this.size(), low = (document.getElementById("bar")?.offsetHeight ?? 50) + 24, r = this.c.plan().room, b = hull(this.decks()) ?? { x0: -Math.min(r.width, 10000) / 2, x1: Math.min(r.width, 10000) / 2, z0: -Math.min(r.depth, 8000) / 2, z1: Math.min(r.depth, 8000) / 2 };
    const mm = Math.max((b.x1 - b.x0 + 1600) / w, (b.z1 - b.z0 + 1600) / Math.max(80, hh - low - 40)); return (this.view = { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 + ((low - 40) / 2) * mm, mm });
  }
  private point(e: { clientX: number; clientY: number }): P { const r = this.svg.getBoundingClientRect(), v = this.look(); return { x: v.x + (e.clientX - r.left - r.width / 2) * v.mm, z: v.z + (e.clientY - r.top - r.height / 2) * v.mm }; }
  private zoom(k: number, p: P) { const v = this.look(), mm = Math.max(1, Math.min(80, v.mm * k)), q = mm / v.mm; this.view = { x: p.x + (v.x - p.x) * q, z: p.z + (v.z - p.z) * q, mm }; this.draw(); }
  private hit(p: P): string { return this.decks().sort((a, b) => b.y - a.y).find((d) => Math.abs(p.x - d.x) <= d.w / 2 && Math.abs(p.z - d.z) <= d.d / 2)?.id ?? ""; }
  private reach() { return Math.min(260, this.look().mm * 16); }
  private ghost(p: P): (Rect & { on: boolean }) | null { const t = this.now; if (!t) return null; const w = t.size[this.turned ? 2 : 0], d = t.size[this.turned ? 0 : 2], r = { ...p, w, d }; return { ...r, ...snapRect(r, this.level(), this.reach(), 100) }; }
  /** Alle Podeste auf dieser Höhe, auch die gerade nicht bearbeiteten */
  private level() { const y = this.height; return this.decks(null).filter((d) => Math.abs(d.y - y) < 50); }
  /** Aufgezogene Fläche: beginnt an einer Kante oder am Raster und wächst in Podestmaßen */
  private area(a: P, b: P) {
    const t = this.now; if (!t) return null; const start = snapRect({ ...a, w: 0, d: 0 }, this.level(), this.reach(), 100), r = tile(Math.abs(b.x - start.x), Math.abs(b.z - start.z), t, this.choices(), this.turned); if (!r) return null;
    const x0 = b.x < start.x ? start.x - r.w : start.x, z0 = b.z < start.z ? start.z - r.d : start.z, busy = this.level(), list = r.decks.map((k) => ({ part: k.part, turned: k.turned, x: x0 + k.x, z: z0 + k.z, w: k.part.size[k.turned ? 2 : 0], d: k.part.size[k.turned ? 0 : 2] })); return { ...r, list: list.filter((k) => !busy.some((o) => overlap(k, o))), skipped: list.filter((k) => busy.some((o) => overlap(k, o))).length };
  }
  /** Weg beim Schieben: das angefasste Podest rastet ein, die übrigen gehen mit */
  private shift(): P { const g = this.drag!, sel = new Set(this.c.sel()), me = this.decks().find((d) => d.id === g.hit); if (!me) return { x: 0, z: 0 }; const to = snapRect({ ...me, x: me.x + g.d.x, z: me.z + g.d.z }, this.decks(null).filter((d) => !sel.has(d.id) && Math.abs(d.y - me.y) < 50), this.reach(), 100); return { x: to.x - me.x, z: to.z - me.z }; }

  // ---------- Zeiger ----------
  private down(e: PointerEvent) {
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.svg.setPointerCapture(e.pointerId); this.svg.focus({ preventScroll: true });
    if (this.fingers.size === 2) { const [a, b] = [...this.fingers.values()]; this.pinch = { gap: Math.hypot(a.x - b.x, a.y - b.y), mm: this.look().mm }; this.drag = null; this.at = null; return; }
    if (this.fingers.size > 1) return; if (e.button === 2 || (e.button === 0 && e.ctrlKey)) return;
    const from = this.point(e), hit = this.hit(from), more = e.shiftKey, pan = e.button === 1, kind = pan ? "pan" : this.mode === "setzen" ? "area" : hit ? "move" : more ? "band" : "pan", was = this.c.sel().includes(hit);
    if (kind === "move" && !was && !more) this.c.select([hit]);
    this.drag = { kind, from, px: { x: e.clientX, y: e.clientY }, view: { ...this.look() }, moved: false, hit, was, more, d: { x: 0, z: 0 } };
  }
  private move(e: PointerEvent) {
    if (this.fingers.has(e.pointerId)) this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch) { const [a, b] = [...this.fingers.values()]; if (!b) return; const mid = { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }; this.zoom((this.pinch.mm * this.pinch.gap) / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) / this.look().mm, this.point(mid)); return; }
    const g = this.drag; this.at = this.point(e); if (!g) { if (e.pointerType !== "touch") this.draw(); return; }
    if (!g.moved && Math.hypot(e.clientX - g.px.x, e.clientY - g.px.y) < 5) return; g.moved = true;
    if (g.kind === "pan") { this.view = { ...g.view, x: g.view.x - (e.clientX - g.px.x) * g.view.mm, z: g.view.z - (e.clientY - g.px.y) * g.view.mm }; this.draw(); return; }
    g.d = { x: this.at.x - g.from.x, z: this.at.z - g.from.z };
    if (g.kind === "area") { const a = this.area(g.from, this.at); this.c.hint(a ? `${m(a.w)} × ${m(a.d)}, ${a.list.length} ${a.list.length === 1 ? "Podest" : "Podeste"}${a.skipped ? `, ${a.skipped} Plätze schon belegt` : ""}` : ""); }
    else if (g.kind === "move") { const d = this.shift(); this.c.hint(`links/rechts ${m(d.x)}, vorn/hinten ${m(d.z)}`); } this.draw();
  }
  private up(e: PointerEvent) {
    this.fingers.delete(e.pointerId); if (this.pinch) { if (!this.fingers.size) this.pinch = null; return; } const g = this.drag; if (!g) return; const p = this.point(e), plan = this.c.plan(), y = this.height, group = this.group(); this.at = e.pointerType === "touch" ? null : p; this.c.hint("");
    const moved = g.moved, d = g.kind === "move" && moved ? this.shift() : null, area = g.kind === "area" && moved ? this.area(g.from, p) : null; this.drag = null;
    if (d && (d.x || d.z)) { const sel = new Set(this.c.sel()), l = plan.items.filter((i) => sel.has(i.id)); if (l.some((i) => i.locked)) this.c.say("Gesperrte Teile in der Auswahl, sie bleibt stehen"); else { this.c.edit(() => { for (const i of l) i.pos = [i.pos[0] + d.x, i.pos[1], i.pos[2] + d.z].map((v) => Math.round(v * 100) / 100) as Vec3; }); } }
    else if (area?.list.length) this.c.edit(() => { for (const k of area.list) putDeck(plan, k.part, k.x, y, k.z, k.turned, group); });
    else if (g.kind === "area" && !moved) {
      const r = this.ghost(p), t = this.now; if (r && t) { if (this.level().some((o) => overlap(r, o))) this.c.say("Hier liegt schon ein Podest"); else this.c.edit(() => putDeck(plan, t, r.x, y, r.z, this.turned, group)); }
    } else if (g.kind === "band" && moved) { const x0 = Math.min(p.x, g.from.x), x1 = Math.max(p.x, g.from.x), z0 = Math.min(p.z, g.from.z), z1 = Math.max(p.z, g.from.z); this.c.select([...new Set([...this.c.sel(), ...this.decks().filter((k) => k.x > x0 && k.x < x1 && k.z > z0 && k.z < z1).map((k) => k.id)])]); }
    else if (!moved && g.kind === "move" && g.more) this.c.select(g.was ? this.c.sel().filter((i) => i !== g.hit) : [...this.c.sel(), g.hit]); else if (!moved && g.kind === "move" && g.was && this.c.sel().length > 1) this.c.select([g.hit]); else if (!moved && g.kind === "pan") this.c.select([]);
    this.draw();
  }

  // ---------- Handgriffe ----------
  /** Dreht die Auswahl um 90°, beim Setzen das nächste Podest */
  turn() {
    if (this.mode === "setzen") { this.turned = !this.turned; this.draw(); return; } const ids = new Set(this.c.sel()), l = this.decks().filter((d) => ids.has(d.id)), b = hull(l); if (!b) { this.c.say("Erst Podeste auswählen"); return; }
    const items = this.c.plan().items; if (items.some((i) => ids.has(i.id) && i.locked)) { this.c.say("Gesperrt, erst entsperren"); return; }
    // Die linke hintere Ecke bleibt stehen, so passt es danach wieder an die Nachbarn
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, W = b.x1 - b.x0, D = b.z1 - b.z0; this.c.edit(() => { for (const d of l) { const i = items.find((x) => x.id === d.id)!; i.pos = [b.x0 + D / 2 + (d.z - cz), d.y, b.z0 + W / 2 - (d.x - cx)].map((v) => Math.round(v * 100) / 100) as Vec3; i.rot = [...TURN[+!d.turned]]; } });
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
    const k = e.key.toLowerCase(); if (k === "r") { this.turn(); return true; } if (k === "f") { this.fit(); return true; } if (k === "a" || k === "n") { this.setMode(this.mode === "setzen" ? "waehlen" : "setzen"); return true; }
    if (k === "escape") { if (this.drag) { this.drag = null; this.c.hint(""); this.draw(); } else if (this.mode === "setzen" && this.decks().length) this.setMode("waehlen"); else if (this.c.sel().length) this.c.select([]); else this.c.close(); return true; } return false;
  }

  // ---------- Bild ----------
  private draw() {
    if (!this.on) return; const { w, h: hh } = this.size(), v = this.look(), k = 1 / v.mm, X = (x: number) => (x - v.x) * k + w / 2, Z = (z: number) => (z - v.z) * k + hh / 2, out: Element[] = [], plan = this.c.plan(), g = this.drag, sel = new Set(this.c.sel()), list = this.decks(), mine = new Set(list.map((d) => d.id));
    const rect = (r: Rect, c: string, more: Record<string, string | number> = {}) => s("rect", { x: X(r.x - r.w / 2), y: Z(r.z - r.d / 2), width: r.w * k, height: r.d * k, class: c, ...more }), line = (x1: number, y1: number, x2: number, y2: number, c: string) => s("line", { x1, y1, x2, y2, class: c }), text = (x: number, y: number, t: string, c = "") => s("text", { x, y, class: c }, t);
    const step = [500, 1000, 2000, 5000, 10000].find((x) => x * k > 26) ?? 10000; for (let x = Math.ceil((v.x - w / 2 / k) / step) * step; X(x) < w; x += step) out.push(line(X(x), 0, X(x), hh, x ? "grid" : "grid main")); for (let z = Math.ceil((v.z - hh / 2 / k) / step) * step; Z(z) < hh; z += step) out.push(line(0, Z(z), w, Z(z), z ? "grid" : "grid main"));
    const r = plan.room; out.push(rect({ x: 0, z: 0, w: r.width, d: r.depth }, "room"));
    for (const i of this.c.items()) if (!mine.has(i.id)) out.push(rect(shadow(i, plan.parts), isDeck(plan.parts[i.part]) ? "other deck-other" : "other"));
    const d = g?.kind === "move" && g.moved ? this.shift() : { x: 0, z: 0 }, now = list.map((x) => (sel.has(x.id) && (d.x || d.z) ? { ...x, x: x.x + d.x, z: x.z + d.z } : x)), bad = clashing([...now, ...this.decks(null).filter((x) => !mine.has(x.id))]);
    for (const x of now.sort((a, b) => a.y - b.y)) { const [a, , b] = plan.parts[x.part].size; out.push(rect(x, `deck${sel.has(x.id) ? " on" : ""}${bad.has(x.id) ? " bad" : ""}`, { "data-deck": x.id })); if (Math.min(x.w, x.d) * k > 22 && Math.max(x.w, x.d) * k > 46) { const t = text(X(x.x), Z(x.z) + 4, `${a / 10} × ${b / 10}`); if (x.w < x.d && x.w * k < 62) t.setAttribute("transform", `rotate(-90 ${X(x.x)} ${Z(x.z)})`); out.push(t); } }
    const moving = d.x || d.z; if (!moving) { const at = new Map(this.c.items().map((i) => [i.id, i])); for (const f of feet(this.c.items().filter((i) => mine.has(i.id)), plan.parts)) { const i = at.get(f.item)!, t = Math.abs(i.rot[1]) > 0.38 && Math.abs(i.rot[1]) < 0.93, sg = Math.sign(i.rot[1] * i.rot[3]) || 1, full = Math.abs(i.rot[1]) > 0.93 ? -1 : 1, [fx, fz] = t ? [f.at[1] * sg, -f.at[0] * sg] : [f.at[0] * full, f.at[1] * full]; out.push(s("circle", { cx: X(i.pos[0] + fx), cy: Z(i.pos[2] + fz), r: Math.max(2, 24 * k), class: "foot" })); } }
    const b = hull(now); if (b) { const y = Z(b.z0) - 16, x = X(b.x0) - 16; out.push(line(X(b.x0), y, X(b.x1), y, "dim"), line(X(b.x0), y - 5, X(b.x0), y + 5, "dim"), line(X(b.x1), y - 5, X(b.x1), y + 5, "dim"), text((X(b.x0) + X(b.x1)) / 2, y - 6, m(b.x1 - b.x0), "size"), line(x, Z(b.z0), x, Z(b.z1), "dim"), line(x - 5, Z(b.z0), x + 5, Z(b.z0), "dim"), line(x - 5, Z(b.z1), x + 5, Z(b.z1), "dim")); const t = text(x - 6, (Z(b.z0) + Z(b.z1)) / 2, m(b.z1 - b.z0), "size"); t.setAttribute("transform", `rotate(-90 ${x - 6} ${(Z(b.z0) + Z(b.z1)) / 2})`); out.push(t, text((X(b.x0) + X(b.x1)) / 2, Z(b.z1) + 22, "vorn, zum Publikum", "front")); }
    if (this.mode === "setzen") { const a = g?.kind === "area" && g.moved && this.at ? this.area(g.from, this.at) : null, one = !a && this.at && !g ? this.ghost(this.at) : null; for (const x of a?.list ?? []) out.push(rect(x, "ghost")); if (one) out.push(rect(one, this.level().some((o) => overlap(one, o)) ? "ghost bad" : "ghost")); }
    if (g?.kind === "band" && g.moved && this.at) out.push(rect({ x: (g.from.x + this.at.x) / 2, z: (g.from.z + this.at.z) / 2, w: Math.abs(this.at.x - g.from.x), d: Math.abs(this.at.z - g.from.z) }, "band"));
    this.svg.setAttribute("viewBox", `0 0 ${w} ${hh}`); this.svg.style.cursor = this.mode === "setzen" ? "crosshair" : ""; this.svg.replaceChildren(...out);
  }

  // ---------- Leiste und linke Spalte ----------
  bar(): Child[] {
    const list = this.choices(), t = this.now, set = this.mode === "setzen", sel = new Set(this.c.sel()), some = this.decks().some((d) => sel.has(d.id));
    return [h("div", { className: "ways", role: "group", "aria-label": "Werkzeug" }, h("button", { className: set ? "" : "on", "aria-pressed": !set, title: "Antippen wählt, Umschalt wählt dazu, Ziehen verschiebt", onclick: () => this.setMode("waehlen") }, "Auswählen"), h("button", { id: "deck-put", className: set ? "on" : "", "aria-pressed": set, title: "Klick setzt ein Podest, Aufziehen belegt eine Fläche (Taste N)", onclick: () => this.setMode("setzen") }, "Setzen")),
      h("label", {}, "Podest", h("select", { id: "deck-part", onchange: (e: Event) => { this.part = (e.target as HTMLSelectElement).value; this.setMode("setzen"); } }, ...list.map((p) => h("option", { value: p.id, selected: p.id === t?.id }, p.name.replace(/ Podest/, ""))))),
      h("label", { title: "Oberkante Bühne" }, "Höhe cm", h("input", { type: "number", className: "deck-high", id: "deck-high", min: "10", max: "300", step: "10", value: String(Math.round(this.height) / 10), onchange: (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber * 10; if (!(v >= 100 && v <= 3000)) { this.c.changed(); return; } const on = new Set(this.decks().map((d) => d.id)); this.c.setHeight(v); this.c.edit(() => { for (const i of this.c.plan().items) if (on.has(i.id) && !i.locked) i.pos = [i.pos[0], v, i.pos[2]]; }); } })),
      h("button", { id: "deck-turn", title: "Um 90° (Taste R)", disabled: !set && !some, onclick: () => this.turn() }, "Drehen"), some && !set && h("button", { id: "deck-del", title: "Entf", onclick: () => this.remove() }, "Löschen"), h("button", { title: "Taste F", onclick: () => this.fit() }, "Alles zeigen"), h("button", { className: "main", id: "deck-done", title: "Zurück zur 3D-Ansicht", onclick: () => this.c.close() }, "Fertig")];
  }
  remove() { const on = new Set(this.decks().filter((d) => this.c.sel().includes(d.id)).map((d) => d.id)), plan = this.c.plan(), locked = plan.items.some((i) => on.has(i.id) && i.locked); if (on.size) this.c.edit(() => { plan.items = plan.items.filter((i) => !on.has(i.id) || i.locked); }); if (locked) this.c.say("Gesperrtes bleibt stehen"); }
  left(): Child[] {
    const list = this.decks(), b = hull(list), plan = this.c.plan(), skew = activeItems(plan).filter((i) => isDeck(plan.parts[i.part]) && !deckOf(i, plan.parts)).length, bad = clashing(list).size, legs = feet(this.c.items().filter((i) => list.some((d) => d.id === i.id)), plan.parts).length, wide = h("input", { type: "number", id: "deck-w", min: "0.5", step: "0.5", value: b ? String((b.x1 - b.x0) / 1000) : "6" }), deep = h("input", { type: "number", id: "deck-d", min: "0.5", step: "0.5", value: b ? String((b.z1 - b.z0) / 1000) : "4" }), fact = (l: string, t: string) => h("li", {}, h("span", {}, l), h("b", {}, t));
    return [h("h2", {}, "Bühne von oben"), list.length ? h("ul", { id: "deck-facts" }, fact("Außenmaß", b ? `${m(b.x1 - b.x0)} × ${m(b.z1 - b.z0)}` : ""), fact("Fläche", `${(list.reduce((n, d) => n + d.w * d.d, 0) / 1e6).toLocaleString("de", { maximumFractionDigits: 2 })} m²`), fact("Podeste", String(list.length)), fact("Füße", String(legs))) : h("p", { className: "muted" }, "Noch kein Podest. Klick setzt eins, Aufziehen belegt eine Fläche."),
      bad > 0 && h("p", { className: "note", id: "deck-bad" }, `${bad} Podeste liegen ineinander, rot umrandet.`), skew > 0 && h("p", { className: "note info" }, `${skew} schräg stehende ${skew === 1 ? "Podest lässt" : "Podeste lassen"} sich nur in 3D bearbeiten.`),
      h("h2", {}, "Ganze Fläche"), h("div", { className: "grid3" }, h("label", {}, "Breite m", wide), h("label", {}, "Tiefe m", deep)), h("div", { className: "row" }, h("button", { id: "deck-fill", title: list.length ? "Ersetzt die Podeste in dieser Ansicht, Rückgängig geht" : "", onclick: () => { const w = wide.valueAsNumber * 1000, d = deep.valueAsNumber * 1000; if (w >= 250 && d >= 250 && w <= 60000 && d <= 60000) this.fill(w, d); else this.c.say("Bitte Maße zwischen 0,25 und 60 m"); } }, list.length ? "Neu belegen" : "Belegen")), h("p", { className: "muted" }, "Vorrangig mit dem gewählten Podest, am Rand mit kleineren aus demselben System."),
      !this.all && this.decks(null).length > list.length && h("div", { className: "row" }, h("button", { id: "deck-all", onclick: () => this.showAll() }, "Alle Podeste bearbeiten"))];
  }
}

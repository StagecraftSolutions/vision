// Eigene Ansicht für eine LED-Wand: links aus Modulen bauen, in der Mitte die Wand von vorn, rechts Bild und Ausschnitt.
// Die Einstellung landet sofort im Plan. Rechnung: src/core/wall.ts und src/core/screen.ts. Beschreibung: docs/led-wand.md
import { activeItems, type Item, type Part } from "../core/plan.ts";
import { region, walls, type Region, type Wall } from "../core/screen.ts";
import { barParts, barsOf, build, erase, extentOf, family, fill, gridOf, put, spread, stepOf, whole, type Cell } from "../core/wall.ts";
import { h, type Child } from "./dom.ts";
import { feeds, type Feed } from "./feeds.ts";
import type { Ctx } from "./lightpanel.ts";
import { screenPanel } from "./screenpanel.ts";

export interface WallCtx extends Ctx { library(): Iterable<Part>; /** Auswahl setzen, ohne neu zu zeichnen */ mark(ids: string[]): void; say(t: string): void; close(): void; /** Nur ansehen */ safe(): boolean; unlock(): void }

const NS = "http://www.w3.org/2000/svg", MAX = [20000, 10000], ROOM = 1000;
function s(tag: string, props: Record<string, string | number> = {}, ...kids: (Node | string)[]) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, String(v)); e.append(...kids); return e as SVGElement; }
const num = (x: number, d = 2) => x.toLocaleString("de", { maximumFractionDigits: d }), m = (x: number) => num(x / 1000);
const label = (p: Part) => `${num(p.screen!.size[0] / 10)} × ${num(p.screen!.size[1] / 10)} cm`, name = (w: Wall) => `${w.size.map(m).join(" × ")} m`, round = (x: number) => Math.round(x * 1e5) / 1e5;
const spot = (svg: SVGSVGElement, e: PointerEvent) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());

export class WallView {
  private host: HTMLElement; private c: WallCtx; private known = new Set<string>(); private before = ""; private tool = ""; private keep = true; private wall!: Wall; private cells: Cell[] = []; private mods: Part[] = [];
  private dirty = false; private drawn: Feed | undefined; private stroke = false;
  constructor(host: HTMLElement, c: WallCtx) { this.host = host; this.c = { ...c, sel: () => this.wall.items.map((i) => i.id) }; }
  get open() { return this.known.size > 0; }
  private list() { const p = this.c.plan(); return walls(activeItems(p), p.parts).sort((a, b) => a.at.x - b.at.x); }
  /** Öffnet die Ansicht für die Wand, zu der das Teil gehört. false: gehört zu keiner */
  show(id: string): boolean {
    const w = this.list().find((x) => x.items.some((i) => i.id === id)); if (!w) return false; const fresh = !this.open;
    this.known = new Set(w.items.map((i) => i.id)); this.c.mark([...this.known]); this.host.hidden = false; if (fresh) { this.tool = ""; this.before = JSON.stringify(this.c.plan().items); }
    this.update(); if (fresh) { this.host.querySelector<HTMLElement>("#led-back")?.focus({ preventScroll: true }); this.host.scrollTop = 0; requestAnimationFrame(this.loop); } return true;
  }
  hide() { this.known.clear(); this.stroke = false; this.host.hidden = true; this.host.replaceChildren(); }

  /** Neuer Aufbau in den Plan */
  private build(cells: Cell[], hang = false) {
    const p = this.c.plan(), act = activeItems(p), mine = this.wall.items, no = !cells.length ? "Ein Modul muss bleiben" : !whole(cells, this.parts) ? "Die Module müssen an einer Kante zusammenhängen. Für eine zweite Wand kopiere diese im Plan" : [...mine, ...barsOf(mine, act, p.parts).map((b) => b.bar)].some((i) => i.locked) ? "Die Wand ist gesperrt" : "";
    if (no) { this.c.say(no); this.update(); return; }
    this.c.edit(() => { const ids = build(p, act, mine, cells, this.mods, this.bars, hang); for (const i of ids) this.known.add(i); this.c.mark(ids); });
  }
  /** Teile im Plan gehen vor: So passen neue Module zu den vorhandenen */
  private get stock(): Part[] { return [...Object.values(this.c.plan().parts), ...this.c.library()]; }
  private get parts(): Record<string, Part> { return Object.fromEntries(this.mods.map((p) => [p.id, p])); }
  private get bars() { return barParts(this.c.plan().parts[this.wall.items[0].part], this.stock.reverse()); }

  update() {
    if (!this.open || this.stroke) return; const w = this.list().find((x) => x.items.some((i) => this.known.has(i.id))); if (!w) { this.c.close(); return; }
    const held = document.activeElement as HTMLElement | null, key = held && this.host.contains(held) ? held.dataset.key || held.id : "", tops = [...this.host.children].map((e) => e.scrollTop);
    this.wall = w; for (const i of w.items) this.known.add(i.id); const p = this.c.plan(), like = p.parts[w.items[0].part]; this.mods = family(like, this.stock); this.cells = gridOf(w.items, p.parts).cells; this.dirty = true;
    this.host.replaceChildren(h("div", { className: "arr-rig" }, ...this.controls()), h("div", { className: "arr-draw led-board" }, h("canvas", { id: "led-front" }), this.board(), h("p", { id: "led-hint" }, this.hint())), h("div", { className: "arr-sound" }, ...this.mapping(), ...screenPanel(this.c, null)));
    [...this.host.children].forEach((e, i) => { e.scrollTop = tops[i] ?? 0; }); if (key) (this.host.querySelector<HTMLElement>(`[data-key="${key}"]`) ?? this.host.querySelector<HTMLElement>(`#${CSS.escape(key)}`))?.focus({ preventScroll: true });
    this.paint();
  }
  private hint() { return this.c.safe() ? "" : this.tool === "weg" ? "Module antippen oder darüber streichen, um sie wegzunehmen" : this.tool ? "Antippen oder streichen setzt Module, auch außerhalb der Wand" : ""; }

  // ---------- Links: aus Modulen bauen ----------
  private controls(): Child[] {
    const { wall: w, mods, cells } = this, p = this.c.plan(), parts = this.parts, had = barsOf(w.items, activeItems(p), p.parts), safe = this.c.safe(), step = stepOf(mods);
    const count = mods.map((x) => [x, cells.filter((c) => c.part === x.id).length] as const);
    const sized = (k: 0 | 1, text: string) => h("label", {}, text, h("input", { type: "number", id: k ? "led-height" : "led-width", min: String(step[k] / 1000), max: String(MAX[k] / 1000), step: String(step[k] / 1000), value: String(w.size[k] / 1000), onchange: (e: Event) => {
      const v = Math.round(((e.target as HTMLInputElement).valueAsNumber * 1000) / step[k]) * step[k]; if (!(v >= step[k] && v <= MAX[k])) { this.c.say(`Möglich sind ${m(step[k])} bis ${m(MAX[k])} m`); this.update(); return; }
      const to = k ? [w.size[0], v] : [v, w.size[1]], x0 = Math.round((w.size[0] - to[0]) / 2 / step[0]) * step[0];   // zu beiden Seiten gleich, hängend nach unten, stehend nach oben
      this.build(fill(to[0], to[1], mods, mods[0].id, x0, had.length ? 0 : w.size[1] - to[1]));
    } }));
    const kg = w.items.map((i) => p.parts[i.part].weightKg), open = kg.filter((x) => x === undefined).length, sum = kg.reduce<number>((a, b) => a + (b ?? 0), 0), pitch = mods[0].screen!.size[0] / mods[0].screen!.px[0];
    const rows: [string, string][] = [...count.filter(([, n]) => n).map(([x, n]): [string, string] => [label(x), `${n} Stück`]), ["Bildpunkte", w.px.join(" × ")], ["Punktabstand", `${num(pitch, 1)} mm`], ["Fläche", `${num(cells.reduce((a, c) => a + parts[c.part].screen!.size[0] * parts[c.part].screen!.size[1], 0) / 1e6)} m²`], ["Gewicht", `${open ? "mindestens " : ""}${num(sum, 1)} kg`], ["Flugrahmen", had.length ? `${had.length} Stück` : "keine"]];
    const brush = (id: string, text: string, title: string) => h("button", { className: this.tool === id ? "on" : "", "aria-pressed": this.tool === id, "data-key": `t-${id}`, title, onclick: () => { this.tool = this.tool === id ? "" : id; this.update(); } }, text);
    return [
      h("div", { className: "row" }, h("button", { className: "main led-ok", id: "led-back", title: "Escape", onclick: () => this.c.close() }, safe ? "Zurück" : "Übernehmen und zurück"), safe ? h("button", { className: "led-ok", title: "Bearbeiten erlauben", onclick: () => this.c.unlock() }, "Entsperren") : h("button", { disabled: this.before === JSON.stringify(p.items), onclick: () => { const was = JSON.parse(this.before) as Item[]; this.c.edit(() => { p.items = was; this.c.mark(was.filter((i) => this.known.has(i.id)).map((i) => i.id)); }); } }, "Verwerfen")),
      h("h2", {}, `LED-Wand ${name(w)}`),
      h("div", { className: "led-size" }, sized(0, "Breite in m"), sized(1, "Höhe in m")),
      mods.length > 1 ? h("div", {}, h("h2", {}, "Ganz füllen mit"), h("div", { className: "chips" }, ...mods.map((x) => h("button", { "data-key": `f-${x.id}`, title: `Alle Module neu setzen, was nicht aufgeht, mit ${label(mods.at(-1)!)}`, onclick: () => this.build(fill(w.size[0], w.size[1], mods, x.id)) }, label(x))))) : null,
      h("dl", { className: "arr-facts" }, ...rows.flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)])),
      !had.length && this.bars.length ? h("div", { className: "row" }, h("button", { id: "led-hang", onclick: () => this.build(cells, true) }, "Flugrahmen aufsetzen")) : null,
      h("p", { className: "muted" }, had.length ? "Die Flugrahmen folgen der Breite, mit ihren Schellen. Schau danach im Plan, ob über jeder Schelle eine Traverse ist. " : "", "Wie viele Module untereinander hängen dürfen, sagt der Hersteller. Diese Angabe fehlt in Vision."),
      h("h2", {}, "Einzeln setzen"), h("div", { className: "chips", role: "group", "aria-label": "Werkzeug" }, ...mods.map((x) => brush(x.id, label(x), `${x.name}, ${x.screen!.px.join(" × ")} Bildpunkte`)), brush("weg", "Wegnehmen", "Module entfernen")),
      h("p", { className: "muted" }, "Werkzeug wählen, dann auf der Wand antippen oder streichen. So entstehen auch Stufen und Ausschnitte."),
    ];
  }

  // ---------- Mitte: Wand von vorn ----------
  private get frame() { const e = extentOf(this.cells, this.parts); return this.tool && !this.c.safe() ? { x: e.x0 - ROOM, y: e.y0 - ROOM, w: e.x1 - e.x0 + 2 * ROOM, h: e.y1 - e.y0 + 2 * ROOM } : { x: e.x0 - 250, y: e.y0 - 250, w: e.x1 - e.x0 + 500, h: e.y1 - e.y0 + 500 }; }
  private board(): SVGElement {
    const f = this.frame, svg = s("svg", { viewBox: `${f.x} ${f.y} ${f.w} ${f.h}`, id: "led-grid", class: this.tool ? "paint hit" : "hit", role: "img", "aria-label": `Wand von vorn mit ${this.cells.length} Modulen` }) as SVGSVGElement, [sx, sy] = stepOf(this.mods), parts = this.parts;
    const grid = s("g", { class: "grid" }); if (this.tool) { for (let x = Math.ceil(f.x / sx) * sx; x <= f.x + f.w; x += sx) grid.append(s("line", { x1: x, x2: x, y1: f.y, y2: f.y + f.h })); for (let y = Math.ceil(f.y / sy) * sy; y <= f.y + f.h; y += sy) grid.append(s("line", { x1: f.x, x2: f.x + f.w, y1: y, y2: y })); }
    const mods = s("g"), ghost = s("rect", { class: "ghost", visibility: "hidden" }), tiles = () => { const own = !!this.feed; mods.replaceChildren(...this.cells.map((c) => s("rect", { x: c.x, y: c.y, width: parts[c.part].screen!.size[0], height: parts[c.part].screen!.size[1], class: own ? "tile own" : "tile" }))); };
    tiles(); svg.append(grid, mods, ghost); let set: Cell[] = [], from: Cell[] = [];
    const at = (e: PointerEvent) => { const p = spot(svg, e); return { p, c: { part: this.tool, x: Math.floor(p.x / sx) * sx, y: Math.floor(p.y / sy) * sy } }; }, inside = (c: Cell, p: DOMPoint) => { const [a, b] = parts[c.part].screen!.size; return p.x >= c.x && p.x < c.x + a && p.y >= c.y && p.y < c.y + b; };
    const over = (e: PointerEvent) => {
      const { p, c } = at(e), under = this.cells.find((x) => inside(x, p)), box = this.tool === "weg" ? under : c; ghost.setAttribute("visibility", box ? "visible" : "hidden"); ghost.classList.toggle("off", this.tool === "weg");
      if (box) { const [a, b] = parts[box.part].screen!.size; for (const [k, v] of Object.entries({ x: box.x, y: box.y, width: a, height: b })) ghost.setAttribute(k, String(v)); } if (!this.stroke) return;
      if (this.tool === "weg") { if (!under) return; this.cells = erase(this.cells, p.x, p.y, parts); } else { if (set.some((x) => inside(x, p)) || p.x < f.x || p.y < f.y || p.x > f.x + f.w || p.y > f.y + f.h) return; set.push(c); if (this.cells.some((x) => x.part === c.part && x.x === c.x && x.y === c.y)) return; this.cells = put(this.cells, c, this.mods); } tiles(); this.dirty = true;
    };
    const end = (e: PointerEvent) => { if (!this.stroke) return; this.stroke = false; const now = this.cells, e2 = extentOf(now.length ? now : from, parts); if (e.type === "pointercancel" || JSON.stringify(now) === JSON.stringify(from)) { this.update(); return; } if (e2.x1 - e2.x0 > MAX[0] || e2.y1 - e2.y0 > MAX[1]) { this.c.say(`Möglich sind bis zu ${m(MAX[0])} × ${m(MAX[1])} m`); this.update(); return; } this.build(now); };
    svg.addEventListener("pointerdown", (e) => { if (!this.tool || e.button || this.c.safe()) return; e.preventDefault(); svg.setPointerCapture(e.pointerId); this.stroke = true; set = []; from = this.cells; over(e); });
    svg.addEventListener("pointermove", (e) => { if (this.tool && !this.c.safe()) over(e); }); svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end); svg.addEventListener("pointerleave", () => ghost.setAttribute("visibility", "hidden"));
    return svg;
  }

  // ---------- Rechts: Ausschnitt ----------
  private get feed(): Feed | undefined { const m = this.wall.play.media; return this.wall.play.show === "eigen" && m ? feeds.get(m) : undefined; }
  private get sharing(): Wall[] { return this.list().filter((w) => w.play.show === "eigen" && w.play.media?.id === this.wall.play.media?.id); }
  /** Setzt den Ausschnitt von Wänden */
  private cut(list: [Wall, Region][], live = false) { const by = new Map(list.flatMap(([w, r]) => w.items.map((i) => [i.id, r.map(round) as Region] as const))), run = () => { for (const i of this.c.plan().items) { const r = by.get(i.id); if (r) i.play = { ...i.play, map: r }; } }; if (live) this.c.drag(run); else this.c.edit(run); }
  private mapping(): Child[] {
    const feed = this.feed, w = this.wall; if (!feed?.size[0]) return [h("h2", {}, "Bildausschnitt"), h("p", { className: "muted" }, "Wähle unter „Eigener Inhalt“ eine Datei, eine Kamera, ein Fenster oder NDI. Dann ziehst du hier auf dem Bild auf, was diese Wand zeigt.")];
    const pic = feed.size, r = region(w.play, w.size, pic), mine = this.sharing, rest = this.list().filter((x) => x.items[0].id !== w.items[0].id), flat = mine.filter((x) => x.right.dot(w.right) > 0.99 && x.up.dot(w.up) > 0.99);
    const field = (k: number, text: string) => h("label", {}, text, h("input", { type: "number", "data-key": `m-${k}`, value: String(Math.round(r[k] * pic[k % 2])), onchange: (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber / pic[k % 2], to = [...r] as Region; if (!Number.isFinite(v) || (k > 1 && v < 0.01) || Math.abs(v) > 20) { this.update(); return; } to[k] = v; if (k > 1 && this.keep) { const o = k === 2 ? 3 : 2, ratio = (w.size[0] / w.size[1]) * (pic[1] / pic[0]); to[o] = k === 2 ? v / ratio : v * ratio; } this.cut([[w, to]]); } }));
    const exact = (): Region => { const a = w.px[0] / pic[0], b = w.px[1] / pic[1]; return [r[0] + (r[2] - a) / 2, r[1] + (r[3] - b) / 2, a, b]; };
    const other = (x: Wall) => { const on = mine.some((y) => y.items[0].id === x.items[0].id); return h("button", { className: on ? "on" : "", "aria-pressed": on, "data-key": `w-${x.items[0].id}`, title: on ? "Zeigt dasselbe Bild. Antippen nimmt es weg" : "Zeigt dann ebenfalls einen Ausschnitt aus diesem Bild", onclick: () => { const ids = new Set(x.items.map((i) => i.id)); this.c.edit(() => { for (const i of this.c.plan().items) if (ids.has(i.id)) { if (on) { const { show: _, media: __, map: ___, fit: ____, ...left } = i.play ?? {}; i.play = left; } else i.play = { ...i.play, show: "eigen", media: w.play.media, map: undefined }; } }); } }, `${this.number(x)}: ${name(x)}`); };
    return [h("h2", {}, "Bildausschnitt ", h("small", {}, `Wand ${this.number(w)}`)), h("div", { className: "led-map" }, h("canvas", { id: "led-pic" }), this.cutter(pic, mine)),
      h("div", { className: "led-cut" }, field(0, "Links"), field(1, "Oben"), field(2, "Breite"), field(3, "Höhe")),
      h("label", { className: "led-keep" }, h("input", { type: "checkbox", checked: this.keep, onchange: (e: Event) => { this.keep = (e.target as HTMLInputElement).checked; } }), " Nicht verzerren"),
      h("div", { className: "row" }, h("button", { id: "led-exact", title: "Ein Bildpunkt der Quelle je Bildpunkt der Wand, am schärfsten", onclick: () => this.cut([[w, exact()]]) }, "1:1 Bildpunkte"), flat.length > 1 ? h("button", { id: "led-spread", title: "Ein Bild über alle Wände, so wie sie im Raum hängen", onclick: () => { const l = spread(flat, pic); this.cut(flat.map((x, i) => [x, l[i]])); } }, "Über alle Wände verteilen") : null),
      rest.length ? h("div", {}, h("h2", {}, "Dasselbe Bild auch auf"), h("div", { className: "chips", id: "led-walls" }, ...rest.map(other))) : null];
  }
  /** Nummer der Wand, von links nach rechts */
  private number(w: Wall) { return this.list().findIndex((x) => x.items[0].id === w.items[0].id) + 1; }
  private view: [number, number, number, number] = [0, 0, 1, 1];
  /** Quellbild mit den Ausschnitten aller Wände, die es zeigen */
  private cutter(pic: [number, number], list: Wall[]): SVGElement {
    const [W, H] = pic, id = this.wall.items[0].id, all = list.map((w) => ({ w, n: this.number(w), me: w.items[0].id === id, r: region(w.play, w.size, pic) })).sort((a, b) => +a.me - +b.me), me = all.at(-1)!;
    const pad = Math.max(W, H) * 0.06, x0 = Math.min(0, ...all.map((a) => a.r[0] * W)) - pad, y0 = Math.min(0, ...all.map((a) => a.r[1] * H)) - pad, x1 = Math.max(W, ...all.map((a) => (a.r[0] + a.r[2]) * W)) + pad, y1 = Math.max(H, ...all.map((a) => (a.r[1] + a.r[3]) * H)) + pad; this.view = [x0, y0, x1 - x0, y1 - y0];
    const svg = s("svg", { viewBox: this.view.join(" "), id: "led-cutter", class: "hit", role: "img", "aria-label": "Ausschnitte auf dem Quellbild" }) as SVGSVGElement, unit = (x1 - x0) / 100, fine = { value: 1 };
    const draw = () => { svg.replaceChildren(s("rect", { x: 0, y: 0, width: W, height: H, class: "edge" }), ...all.flatMap(({ r, me: own, n }, k) => { const [x, y, w, hh] = [r[0] * W, r[1] * H, r[2] * W, r[3] * H]; return [s("rect", { x, y, width: w, height: hh, class: own ? "cut me" : "cut", "data-wall": k }), s("text", { x: x + w / 2, y: y + hh / 2, "font-size": unit * 4.5, class: own ? "me" : "" }, String(n)),
      ...(own ? [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => s("rect", { x: x + a * w - unit * 1.6, y: y + b * hh - unit * 1.6, width: unit * 3.2, height: unit * 3.2, class: a === b ? "grab" : "grab other", "data-corner": `${a}${b}` })) : [])]; })); };
    draw(); let go: ((p: DOMPoint) => void) | null = null, moved = false;
    /** Rastet an Bildrand und Nachbarn ein */
    const snap = (v: number, k: 0 | 1) => { const near = [0, 1, ...all.filter((a) => !a.me).flatMap((a) => [a.r[k], a.r[k] + a.r[k + 2]])].map((t) => [Math.abs(t - v) * pic[k], t]).sort((a, b) => a[0] - b[0])[0]; return near[0] < fine.value ? near[1] : v; };
    svg.addEventListener("pointerdown", (e) => {
      if (e.button || this.c.safe()) return; const t = e.target as Element, wall = t.getAttribute("data-wall"), corner = t.getAttribute("data-corner"); if (wall === null && !corner) return; e.preventDefault();
      if (wall !== null && !all[+wall].me) { this.show(all[+wall].w.items[0].id); return; }
      const p0 = spot(svg, e), r0 = [...me.r] as Region, ratio = (this.wall.size[0] / this.wall.size[1]) * (H / W); svg.setPointerCapture(e.pointerId); moved = false; fine.value = 7 / svg.getScreenCTM()!.a;
      go = corner ? (p) => { const a = +corner[0], b = +corner[1], fx = r0[0] + (1 - a) * r0[2], fy = r0[1] + (1 - b) * r0[3], x = snap((a ? r0[0] + r0[2] : r0[0]) + (p.x - p0.x) / W, 0), y = snap((b ? r0[1] + r0[3] : r0[1]) + (p.y - p0.y) / H, 1); let w = Math.max(0.01, a ? x - fx : fx - x), hh = Math.max(0.01, b ? y - fy : fy - y); if (this.keep) { w = Math.max(w, hh * ratio); hh = w / ratio; } me.r = [a ? fx : fx - w, b ? fy : fy - hh, w, hh]; }
        : (p) => { const to = (k: 0 | 1, d: number) => { const v = r0[k] + d, a = snap(v, k), b = snap(v + r0[k + 2], k) - r0[k + 2]; return a !== v ? a : b; }; me.r = [to(0, (p.x - p0.x) / W), to(1, (p.y - p0.y) / H), r0[2], r0[3]]; };
    });
    svg.addEventListener("pointermove", (e) => { if (!go) return; go(spot(svg, e)); moved = this.stroke = true; draw(); this.wall.play.map = me.r; this.cut([[this.wall, me.r]], true); this.dirty = true; });
    const end = () => { if (!go) return; go = null; this.stroke = false; if (moved) this.c.commit(); }; svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
    return svg;
  }

  // ---------- Bild ----------
  private loop = () => { if (!this.open) return; requestAnimationFrame(this.loop); const f = this.feed; if (f) f.step(matchMedia("(prefers-reduced-motion: reduce)").matches); if (this.dirty || f !== this.drawn || f?.moving) this.paint(); };
  private paint() {
    this.dirty = false; const f = this.feed; this.drawn = f; const size = (c: HTMLCanvasElement, w: number, hh: number) => { const k = 1200 / Math.max(w, hh), a = Math.round(w * k), b = Math.round(hh * k); if (c.width !== a || c.height !== b) { c.width = a; c.height = b; } const g = c.getContext("2d")!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, a, b); g.setTransform(a / w, 0, 0, b / hh, 0, 0); return g; };
    const front = this.host.querySelector<HTMLCanvasElement>("#led-front"), src = f?.texture.image as HTMLCanvasElement | undefined; if (!front) return; const v = this.frame, g = size(front, v.w, v.h), ok = f && src && src.width > 0 && f.size[0] > 0; g.translate(-v.x, -v.y);
    if (ok && this.cells.length) { const e = extentOf(this.stroke ? gridOf(this.wall.items, this.c.plan().parts).cells : this.cells, this.parts), [x, y, w, hh] = region(this.wall.play, [e.x1 - e.x0, e.y1 - e.y0], f.size), parts = this.parts, W = (e.x1 - e.x0) / w, H = (e.y1 - e.y0) / hh; g.beginPath(); for (const c of this.cells) g.rect(c.x, c.y, ...parts[c.part].screen!.size); g.clip(); g.drawImage(src, e.x0 - x * W, e.y0 - y * H, W, H); }
    const map = this.host.querySelector<HTMLCanvasElement>("#led-pic"); if (map && ok) { const [x, y, w, hh] = this.view, t = size(map, w, hh); t.drawImage(src, -x, -y, f.size[0], f.size[1]); }
  }
}

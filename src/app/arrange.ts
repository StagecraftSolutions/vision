// „Anordnen“: ein Punkt für alle Arten, Teile gemeinsam zu stellen. Spiegeln, Symmetrie herstellen, Reihe, entlang einer Linie und auf einem Kreis. Rechnung: src/core/arrange.ts und twin.ts
import { Matrix4, Vector3 } from "three";
import { AXES, beside, carry, circle, drawn, halves, lengthOf, type Line, lines, most, radius, seat, shapeOf, stepOf } from "../core/arrange.ts";
import { bounds } from "../core/build.ts";
import { addAxis, addPlane } from "../core/groups.ts";
import { activeItems, type Item, type Plan, type Track, type Twin, type Vec3 } from "../core/plan.ts";
import { align, leave, multiply, pair, reshape, twinCount } from "../core/twin.ts";
import { h, type Child } from "./dom.ts";
import { icon } from "./picker.ts";
import type { Found, Trace } from "./trace.ts";

export interface ArrangeHost {
  plan(): Plan; /** Auswahl samt allem, was fest daran hängt */ movers(): Item[]; sel(): string[]; select(ids: string[]): void; /** Wie ein Klick: Gruppen als Ganzes */ grab(ids: string[]): string[]; edit(f: () => void): void; say(t: string): void; held(items: Item[]): boolean; refused(): boolean;
  /** Zuletzt benutzte Spiegelebene */ plane(id?: string): string; pickPlane(id: string): void; cuts(id: string, items: Item[]): boolean;
  trace(kind: Trace["kind"], base: Vector3, lines: Line[], done: (f: Found) => void): void; num(label: string, value: number, set: (v: number) => void, step?: number): HTMLElement; show(): void;
}
const WAY = ["Links/rechts", "Höhe", "Vorn/hinten"], v = (a: Vec3) => new Vector3(...a), clean = (a: Vector3) => a.toArray().map((x) => Math.round(x * 100) / 100 + 0) as Vec3;
const check = (text: string, on: boolean, set: (on: boolean) => void, id: string, title = "") => h("label", { title }, h("input", { type: "checkbox", id, checked: on, onchange: (e: Event) => set((e.target as HTMLInputElement).checked) }), text);

/** Eine Art anzuordnen. `more`: zuerst eine vorhandene Ebene oder Achse wählen */
export interface Way { icon: string; name: string; title: string; id: string; run(): void; more?: Way[][] }

export class Arrange {
  private c: ArrangeHost;
  constructor(c: ArrangeHost) { this.c = c; }
  /** Die Anordnung, zu der die ganze Auswahl gehört */
  of(items: Item[]): string { const of = items[0]?.twin?.of; return of && this.c.plan().twins?.[of] && items.every((i) => i.twin?.of === of) ? of : ""; }
  /** Geht gerade etwas? Was schon angeordnet ist, wird im Feld dazu geändert */
  can(items: Item[]) { return items.length > 0 && !!this.c.plan() && this.c.plan().level !== "komponente" && !items.some((i) => i.twin || i.locked); }

  /** Was sich mit dieser Auswahl anfangen lässt, in Blöcken */
  ways(items: Item[]): Way[][] {
    const datum = (axis: boolean, icon: string, run: (id: string) => void, ...fresh: [string, string][]): Way[][] | undefined => { const l = Object.entries(this.c.plan().planes ?? {}).filter(([, e]) => !!e.axis === axis); return l.length || fresh.length > 1 ? [l.map(([id, e]) => ({ icon, id: `at-${id}`, name: e.name, title: axis ? "Kreis um diese Achse" : "An dieser Ebene spiegeln", run: () => run(id) })), fresh.map(([id, name]) => ({ icon: "plus", id: `at-${id}`, name, title: "", run: () => run(id) }))].filter((b) => b.length) : undefined; };
    const p = this.c.plan(), rack = p.level === "baugruppe" && p.kind === "rack", half = halves(items, p.parts, this.c.sel()[0]);
    return [[{ icon: "spiegel", id: "symmetric", name: "An einer Ebene spiegeln", title: "Zweites Exemplar auf der anderen Seite, beide werden gemeinsam bearbeitet", run: () => this.mirror(), more: datum(false, "ebene", (id) => this.mirror(id), ["new", "Neue Ebene, links und rechts"], ["new-z", "Neue Ebene, vorn und hinten"]) },
      ...(half ? [{ icon: "symmetrie", id: "pair", name: "Symmetrisch machen", title: "Die Auswahl besteht aus zwei gleichen Seiten. Die zweite rückt spiegelbildlich zur ersten", run: () => this.even(half), more: datum(false, "ebene", (id) => this.even(half, id), ["new", "Neue Ebene in der Mitte dazwischen"]) }] : [])],
    [{ icon: "reihe", id: "row", name: "In einer Reihe", title: "Mehrere Exemplare mit festem Abstand", run: () => this.row() },
      ...(rack ? [] : [{ icon: "gurt", id: "rail", name: "Entlang Gurt oder Rohr", title: "Zum Beispiel am vorderen oder hinteren Gurt einer Traverse", run: () => this.rail() }, { icon: "pfad", id: "path", name: "Entlang eines Pfads", title: "Gerade Stücke oder Kurven, Punkt für Punkt im Bild gezeichnet", run: () => this.path() }, { icon: "kreis", id: "circle", name: "Auf einem Kreis oder Bogen", title: "Zum Beispiel fünf Elemente im Kreis", run: () => this.circle(), more: datum(true, "achse", (id) => this.circle(id), ["new", "Eigene Mitte"]) }])]];
  }
  private start(f: (items: Item[]) => void) { const items = this.c.movers(); if (!items.length || this.c.refused() || this.c.held(items)) return; if (items.some((i) => i.twin)) { this.c.say("Davon gehört schon etwas zu einer Anordnung, bitte erst lösen"); return; } f(items); }
  private make(items: Item[], how: (plan: Plan) => Twin, done: string) {
    let r: ReturnType<typeof multiply> | undefined; this.c.edit(() => { const p = this.c.plan(), t = how(p); r = multiply(p, items.map((i) => i.id), t); if ("of" in r) this.first(r.of); }); this.c.say(!r ? "" : "why" in r ? r.why : done);
  }
  /** Wählt das erste Exemplar aus */
  private first(of: string) { const l = this.c.plan().items.filter((i) => i.twin?.of === of), n = Math.min(...l.map((i) => i.twin!.n)); this.c.select(this.c.grab(l.filter((i) => i.twin!.n === n).map((i) => i.id))); }

  /** Gespiegelt wird an der gewählten Ebene, ohne Angabe an der zuletzt genutzten, sonst an einer neuen in der Raummitte oder neben der Auswahl */
  mirror(at = "") { this.start((items) => {
    if (this.c.plan().planes?.[at] && this.c.cuts(at, items)) { this.c.say(`„${this.c.plan().planes![at].name}“ liegt mitten in der Auswahl. Bitte die Teile auf eine Seite schieben oder eine andere Ebene wählen`); return; }
    const plan = this.c.plan(), b = bounds(items, plan.parts), k = at === "new-z" ? 2 : 0, lo = b.min.getComponent(k), hi = b.max.getComponent(k), side = lo > -1 || hi < 1, known = at ? (plan.planes?.[at] ? at : undefined) : [this.c.plane(), ...Object.keys(plan.planes ?? {})].find((p) => plan.planes?.[p] && !plan.planes[p].axis && !this.c.cuts(p, items));
    this.make(items, (p) => { const id = known || addPlane(p, [0, 1, 2].map((j) => (j !== k || side ? 0 : Math.ceil((hi + 500) / 100) * 100)) as Vec3, k ? [0, 0, 1] : [1, 0, 0]), e = p.planes![id]; this.c.plane(id); return { mirror: true, at: [...e.at], by: [...e.by], plane: id }; }, "Spiegelsymmetrisch. Beide Seiten werden gemeinsam bearbeitet");
  }); }
  /** Zwei vorhandene Seiten werden spiegelbildlich. `at`: gewählte Ebene oder „new“, ohne Angabe zählt eine, die schon dazwischen liegt */
  private even(half: NonNullable<ReturnType<typeof halves>>, at = "") { this.start(() => {
    const on = this.c.plan().planes?.[at]; if (on && this.c.cuts(at, half.a)) { this.c.say(`„${on.name}“ liegt mitten in der zuerst gewählten Seite. Bitte eine andere Ebene wählen`); return; }
    let r: ReturnType<typeof pair> | undefined; this.c.edit(() => {
      const p = this.c.plan(), n = v(half.by), near = Object.entries(p.planes ?? {}).filter(([, e]) => !e.axis).map(([id, e]) => ({ id, d: Math.abs(v(e.by).normalize().dot(n)) > 0.999 ? Math.abs(v(e.at).sub(v(half.at)).dot(n)) : Infinity })).filter((e) => e.d < 300).sort((a, b) => a.d - b.d)[0]?.id, id = on ? at : (at ? undefined : near) ?? addPlane(p, half.at, half.by), e = p.planes![id];
      r = pair(p, half.a.map((i) => i.id), half.b.map((i) => i.id), { mirror: true, at: [...e.at], by: [...e.by], plane: id }); if ("of" in r) { this.c.plane(id); this.first(r.of); }
    }); this.c.say(!r ? "" : "why" in r ? r.why : "Symmetrisch. Beide Seiten werden ab jetzt gemeinsam bearbeitet");
  }); }
  row() { this.start((items) => { const size = bounds(items, this.c.plan().parts).getSize(new Vector3()); this.make(items, () => ({ mirror: false, at: [0, 0, 0], by: [Math.max(500, Math.ceil((size.x + 200) / 100) * 100), 0, 0] }), "In einer Reihe. Abstand und Anzahl stehen unter „Anordnung“"); }); }
  /** Mitte der Auswahl, auf der Höhe, auf der sie steht. Von oben gezeichnete Pfade behalten diese Höhe */
  private middle(items: Item[]) { const p = this.c.plan().parts, m = bounds(items, p).getCenter(new Vector3()).round(); m.y = Math.round(seat(items, p).at.y * 100) / 100; return m; }
  /** Gurte und Rohre, die nicht selbst zur Auswahl gehören */
  private rails(items: Item[]) { const p = this.c.plan(), on = new Set(items.map((i) => i.id)); return lines(activeItems(p).filter((i) => !on.has(i.id)), p.parts); }
  private along(items: Item[], track: Track): Twin {
    const s = bounds(items, this.c.plan().parts).getSize(new Vector3()), l = lengthOf(track), rim = Math.min(Math.ceil(Math.max(s.x, s.z) / 100) * 50, Math.floor(l / 8)), shut = !!track.closed;
    return { mirror: false, at: [0, 0, 0], by: [1, 0, 0], count: 4, ...(track.rail ? {} : { turn: true }), track: shut ? track : { ...track, from: rim, to: rim } };
  }
  rail(of = "") { const run = (items: Item[]) => {
    const all = this.rails(of ? this.c.plan().items.filter((i) => i.twin?.of === of) : items); if (!all.length) { this.c.say("Im Plan ist noch keine Traverse und kein Rohr"); return; }
    this.c.trace("rail", this.middle(items), all, (f) => { if (!("line" in f)) return; const track: Track = { pts: f.line.pts, rail: f.line.item }; if (of) this.change(of, (t) => { const { from, to, gap } = t.track ?? {}; t.track = { ...track, from, to, gap }; }); else this.make(items, () => this.along(items, track), `Aufgereiht an: ${f.line.name}. Anzahl und Abstand stehen unter „Anordnung“`); });
  }; if (of) run(this.c.movers()); else this.start(run); }
  path(of = "") { const run = (items: Item[]) => this.c.trace("path", this.middle(items), [], (f) => {
    if (!("pts" in f)) return; const track: Track = { pts: f.pts, ...(f.smooth ? { smooth: true } : {}), ...(f.closed ? { closed: true } : {}) }; if (of) this.change(of, (t) => { const { from, to, gap } = t.track ?? {}; t.track = { ...track, ...(f.closed ? {} : { from, to }), gap }; }); else this.make(items, () => this.along(items, track), "Am Pfad aufgereiht. Anzahl und Abstand stehen unter „Anordnung“");
  }); if (of) run(this.c.movers()); else this.start(run); }
  circle(axis = "new") { this.start((items) => {
    const a = this.c.plan().planes?.[axis]; if (a) { const t: Twin = { mirror: false, at: [...a.at], by: [...a.by], arc: 360, turn: true, count: 5, plane: axis }; if (radius(t, items) < 50) { this.c.say("Die Auswahl steht auf der Achse, bitte erst ein Stück zur Seite schieben"); return; } this.make(items, () => t, `Fünf um „${a.name}“. Anzahl und Winkel stehen unter „Anordnung“`); return; }
 const s = bounds(items, this.c.plan().parts).getSize(new Vector3()); this.make(items, () => circle(items, Math.max(s.x, s.z)), "Fünf im Kreis. Anzahl, Winkel und Größe stehen unter „Anordnung“"); }); }

  /** Ändert Form oder Anzahl einer Linie oder eines Kreises */
  private change(of: string, f: (t: Twin) => void) { if (this.c.held(this.c.plan().items.filter((i) => i.twin?.of === of))) return; this.c.edit(() => { const p = this.c.plan(), t = structuredClone(p.twins![of]); f(t); if (t.track) for (const k of ["from", "to", "gap"] as const) if (t.track[k] === undefined) delete t.track[k]; reshape(p, of, t); const have = new Set(p.items.map((i) => i.id)); this.c.select(this.c.sel().filter((s) => have.has(s))); }); }
  /** Rückt das erste Exemplar und stellt die übrigen danach */
  private moveFirst(of: string, by: (t: Twin, lead: Item[]) => Matrix4, f: (t: Twin) => void = () => {}) { this.change(of, (t) => { const l = this.c.plan().items.filter((i) => i.twin?.of === of), n = Math.min(...l.map((i) => i.twin!.n)), lead = l.filter((i) => i.twin!.n === n), m = by(t, lead); for (const i of lead) Object.assign(i, carry(i, m)); f(t); }); }
  /** Linie oder Kreis zur Auswahl, für das Bild */
  shown(items: Item[]): { curve: Vector3[]; hub: Vector3 | null } { const of = this.of(items), p = this.c.plan(), t = of ? p.twins![of] : null; if (!t || (!t.track && !t.arc)) return { curve: [], hub: null }; const all = p.items.filter((i) => i.twin?.of === of), curve = drawn(t, all), n = v(t.by).normalize(); return { curve, hub: t.arc ? v(t.at).addScaledVector(n, curve[0].clone().sub(v(t.at)).dot(n)) : null }; }

  /** Abschnitt zur Anordnung, wenn die Auswahl zu genau einer gehört */
  panel(items: Item[]): Child[] {
    const of = this.of(items); if (!of) return []; const plan = this.c.plan(), t = plan.twins![of], n = items[0].twin!.n, one = items.every((i) => i.twin!.n === n), count = twinCount(plan, of), all = plan.items.filter((i) => i.twin?.of === of), shape = shapeOf(t), num = this.c.num.bind(this.c);
    const body = shape === "spiegel" ? this.mirrorPanel(of, t, n) : shape === "reihe" ? this.rowPanel(of, t, n, count, all) : shape === "linie" ? this.linePanel(of, t, count, num) : this.circlePanel(of, t, count, all, num);
    return [h("section", { id: "twin" }, h("h2", { title: "Anordnung" }, icon(shape === "spiegel" ? "spiegel" : shape === "reihe" ? "reihe" : shape === "kreis" ? "kreis" : t.track!.rail ? "gurt" : "pfad", 16), shape === "spiegel" ? "Spiegelsymmetrisch" : `${count} ${shape === "reihe" ? "in einer Reihe" : shape === "kreis" ? (Math.abs(t.arc!) >= 360 ? "auf einem Kreis" : "auf einem Bogen") : t.track!.rail ? "an einem Rohr" : "an einem Pfad"}`), h("p", { className: "muted" }, "Werden gemeinsam bearbeitet. Was du an einem änderst, ansetzt oder löschst, gilt für alle."), ...body,
      h("div", { className: "row" }, h("button", { onclick: () => this.c.select(all.map((i) => i.id)) }, "Alle auswählen"), one && h("button", { id: "twin-one", title: "Löst dieses Exemplar heraus, die übrigen bleiben verbunden", onclick: () => { this.c.edit(() => leave(plan, of, n)); this.c.say("Dieses Exemplar ist jetzt für sich"); } }, "Einzeln bearbeiten"), h("button", { title: "Alle Teile bleiben stehen, jedes Exemplar ist danach für sich", onclick: () => this.c.edit(() => leave(plan, of)) }, "Anordnung lösen")))];
  }
  private realign(of: string, n: number, f: () => void, ns?: number[]) { this.c.edit(() => { const p = this.c.plan(); f(); align(p, of, n, ns); const have = new Set(p.items.map((i) => i.id)); this.c.select(this.c.sel().filter((s) => have.has(s))); }); }
  private mirrorPanel(of: string, t: Twin, n: number): Child[] {
    const plan = this.c.plan(); return [h("div", { className: "choice" }, h("label", {}, "Spiegelebene", h("select", { id: "mirror-plane", onchange: (e: Event) => { const to = (e.target as HTMLSelectElement).value; this.realign(of, n, () => { const id = to || addPlane(plan, t.at, t.by), p = plan.planes![id]; t.plane = this.c.plane(id); t.at = [...p.at]; t.by = [...p.by]; }); } }, ...Object.entries(plan.planes ?? {}).filter(([, p]) => !p.axis).map(([id, p]) => h("option", { value: id, selected: id === t.plane }, p.name)), h("option", { value: "" }, "Neue Ebene an dieser Stelle")))),
      h("div", { className: "row" }, h("button", { className: "main", id: "mirror-edit", title: "Verschieben oder drehen", onclick: () => this.c.pickPlane(t.plane!) }, "Ebene bearbeiten"))];
  }
  private rowPanel(of: string, t: Twin, n: number, count: number, all: Item[]): Child[] {
    const top = Math.max(...all.map((i) => i.twin!.n)); return [h("p", { className: "muted" }, "Abstand in mm"), h("div", { className: "grid3" }, ...WAY.map((l, k) => this.c.num(l, t.by[k], (x) => { if (t.by.some((y, j) => (j === k ? x : y))) this.realign(of, n, () => { t.by[k] = x; }); else this.c.show(); }))),
      h("div", { className: "grid3" }, this.c.num("Anzahl", count, (x) => { const want = Math.max(2, Math.min(50, Math.round(x))), ns = [...new Set(all.map((i) => i.twin!.n))].sort((a, b) => a - b); while (ns.length > want) ns.splice(ns.at(-1) === n ? ns.length - 2 : ns.length - 1, 1); for (let k = top + 1; ns.length < want; k++) ns.push(k); this.realign(of, n, () => {}, ns); }, 1))];
  }
  private many(of: string, count: number, num: ArrangeHost["num"]) { return num("Anzahl", count, (x) => this.change(of, (t) => { t.count = Math.max(2, Math.min(most, Math.round(x))); }), 1); }
  private linePanel(of: string, t: Twin, count: number, num: ArrangeHost["num"]): Child[] {
    const k = t.track!, plan = this.c.plan(), shut = !!k.closed && k.pts.length > 2, own = new Set(plan.items.filter((i) => i.twin?.of === of).map((i) => i.id)), near = beside(k, activeItems(plan).filter((i) => !own.has(i.id)), plan.parts), at = near.findIndex((l) => [l.pts, [...l.pts].reverse()].some((p) => p.every((x, j) => v(x).distanceTo(v(k.pts[j ? k.pts.length - 1 : 0])) < 5)));
    const need = k.gap ? (k.from ?? 0) + k.gap * ((t.count ?? count) - (shut ? 0 : 1)) - lengthOf(k) : 0;
    return [near.length > 1 && h("div", { className: "choice" }, h("label", {}, "Gurt", h("select", { id: "rail-at", onchange: (e: Event) => { const l = near[+(e.target as HTMLSelectElement).value]; if (l) this.change(of, (x) => { x.track = { ...x.track!, pts: l.pts, rail: l.item }; }); } }, at < 0 && h("option", { value: "-1", selected: true }, "Eigene Lage"), ...near.map((l, j) => h("option", { value: String(j), selected: j === at }, l.name))))),
      h("div", { className: "grid3" }, this.many(of, count, num), num("Abstand mm", stepOf(t), (x) => { if (x >= 1) this.change(of, (y) => { y.track!.gap = x; }); else this.c.show(); }), !shut && num("Rand Anfang", k.from ?? 0, (x) => this.change(of, (y) => { y.track!.from = Math.max(0, x); })), !shut && !k.gap && num("Rand Ende", k.to ?? 0, (x) => this.change(of, (y) => { y.track!.to = Math.max(0, x); }))),
      need > 1 && h("p", { className: "note", id: "line-over" }, `Die letzten stehen ${Math.round(need).toLocaleString("de")} mm über das Ende hinaus.`),
      h("div", { className: "row checks" }, check("Gleichmäßig verteilen", !k.gap, (on) => this.change(of, (x) => { if (on) delete x.track!.gap; else x.track!.gap = Math.round(stepOf(x)); }), "line-even", "Über die ganze Länge zwischen den Rändern"), check("Mit der Linie drehen", !!t.turn, (on) => this.change(of, (x) => { if (on) x.turn = true; else delete x.turn; }), "line-turn"),
        !k.rail && k.pts.length > 2 && check("Runde Ecken", !!k.smooth, (on) => this.change(of, (x) => { if (on) x.track!.smooth = true; else delete x.track!.smooth; }), "line-smooth"), !k.rail && k.pts.length > 2 && check("Geschlossen", shut, (on) => this.change(of, (x) => { if (on) { x.track!.closed = true; delete x.track!.from; delete x.track!.to; } else delete x.track!.closed; }), "line-shut")),
      h("div", { className: "row" }, k.rail ? h("button", { id: "line-again", onclick: () => this.rail(of) }, "Anderen Gurt wählen") : h("button", { id: "line-again", onclick: () => this.path(of) }, "Pfad neu zeichnen"))];
  }
  private circlePanel(of: string, t: Twin, count: number, all: Item[], num: ArrangeHost["num"]): Child[] {
    const first = Math.min(...all.map((i) => i.twin!.n)), lead = all.filter((i) => i.twin!.n === first), r = radius(t, lead), axis = AXES.findIndex(([a]) => Math.abs(v(a).dot(v(t.by).normalize())) > 0.999);
    /** Weg von der Mitte zum ersten Exemplar in der Kreisebene */
    const out = (x: Twin, l: Item[], n = v(x.by).normalize()) => { const d = l.reduce((s, i) => s.add(v(i.pos)), new Vector3()).divideScalar(l.length).sub(v(x.at)); return d.addScaledVector(n, -d.dot(n)); }, slide = (d: Vector3) => new Matrix4().setPosition(d);
    return [h("div", { className: "grid3" }, this.many(of, count, num), num("Winkel °", t.arc!, (x) => { const a = Math.max(-360, Math.min(360, x)); if (Math.abs(a) >= 1) this.change(of, (y) => { y.arc = a; }); else this.c.show(); }, 15), num("Radius mm", r, (x) => { if (x >= 50) this.moveFirst(of, (y, l) => { const d = out(y, l), q = d.length(); return slide(q < 1 ? new Vector3(0, 0, x) : d.multiplyScalar((x - q) / q)); }); else this.c.show(); }, 100)),
      h("div", { className: "choice" }, h("label", {}, "Mitte", h("select", { id: "circle-at-axis", onchange: (e: Event) => { const to = (e.target as HTMLSelectElement).value; this.change(of, (x) => { if (!to) { delete x.plane; return; } const p = this.c.plan(), id = to === "new" ? addAxis(p, x.at, x.by) : to, q = p.planes![id]; if (to !== "new" && radius({ ...x, at: q.at, by: q.by }, this.c.plan().items.filter((i) => i.twin?.of === of && i.twin.n === first)) < 50) { this.c.say("Das erste Exemplar steht auf dieser Achse"); return; } x.plane = id; x.at = [...q.at]; x.by = [...q.by]; }); } }, h("option", { value: "", selected: !t.plane }, "Eigene Mitte"), ...Object.entries(this.c.plan().planes ?? {}).filter(([, p]) => p.axis).map(([id, p]) => h("option", { value: id, selected: id === t.plane }, p.name)), !t.plane && h("option", { value: "new" }, "Neue Achse an dieser Stelle")))),
      !t.plane && h("div", { className: "choice" }, h("label", {}, "Lage", h("select", { id: "circle-axis", onchange: (e: Event) => { const a = AXES[+(e.target as HTMLSelectElement).value]?.[0]; if (!a) return; this.moveFirst(of, (y, l) => { const d = out(y, l), q = d.length(), full = l.reduce((s, i) => s.add(v(i.pos)), new Vector3()).divideScalar(l.length).sub(v(y.at)), to = a[1] ? new Vector3(0, 0, q) : new Vector3(0, q, 0); return slide(to.sub(full)); }, (y) => { y.by = [...a]; }); } }, axis < 0 && h("option", { value: "-1", selected: true }, "Schräg"), ...AXES.map(([, name], k) => h("option", { value: String(k), selected: k === axis }, name))))),
      !t.plane && h("p", { className: "muted" }, "Mitte in mm"), !t.plane && h("div", { className: "grid3" }, ...WAY.map((l, k) => num(l, t.at[k], (x) => this.change(of, (y) => { y.at = y.at.map((o, j) => (j === k ? x : o)) as Vec3; })))),
      h("div", { className: "row checks" }, check("Mit dem Kreis drehen", !!t.turn, (on) => this.change(of, (x) => { if (on) x.turn = true; else delete x.turn; }), "circle-turn", "Jedes Exemplar schaut gleich zur Mitte. Ohne Haken schauen alle in dieselbe Richtung")),
      h("div", { className: "row" }, t.plane ? h("button", { className: "main", id: "axis-edit", onclick: () => this.c.pickPlane(t.plane!) }, "Achse bearbeiten") : h("button", { id: "circle-at", title: "Das erste Exemplar bleibt stehen, der Kreis geht durch es hindurch", onclick: () => this.c.trace("point", v(t.at), [], (f) => { if ("at" in f) this.change(of, (x) => { x.at = clean(v(f.at)); }); }) }, "Mitte im Bild wählen"))];
  }
}

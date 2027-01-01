// Verkabeln im Rack: Anschlüsse und Kabel als Zeichnung über dem Bild, dazu die Listen in den Spalten. Beschreibung: docs/verkabelung.md
import type { Item, Part, Plan, Vec3 } from "../core/plan.ts";
import { newId } from "../core/plan.ts";
import { bulkFor, check, connect, csv, cut, DOMAINS, domainOf, endName, FITS, m, ports, route, rows, sideName, use, wireName, wiresOf, type Domain, type Kit, type Port, type Row } from "../core/wiring.ts";
import { h, type Child } from "./dom.ts";
import type { Cable, Viewer } from "./viewer.ts";

/** Farbe je Signalart, in Zeichnung, 3D-Ansicht und Liste gleich */
const COLORS: Record<Domain, number> = { strom: 0xb4bac4, audio: 0x5b9bf0, dmx: 0xe3b341, netz: 0x46b98a, video: 0xb07be8, lautsprecher: 0xe8833a, sonstiges: 0x3fc1c9 };
const css = (c: number) => `#${c.toString(16).padStart(6, "0")}`, NS = "http://www.w3.org/2000/svg";
const s = (tag: string, a: Record<string, string | number>) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v)); return e; };

/** Kurz für die Liste: Blenden nach ihrem Platz, Geräte nach ihrem Namen */
const brief = (p?: Port) => (!p ? "Anschluss fehlt" : `${p.front === undefined ? p.owner : `Blende${p.where ? ` ${p.where}` : ""}`}, ${p.label}`);

export interface CablingCtx { plan(): Plan; items(): Item[]; edit(f: () => void): void; show(): void; say(t: string): void; hint(t: string): void; load(parts: Part[]): Promise<Kit>; viewer: Viewer; save(name: string, text: string): void }

export class Cabling {
  on = false; kit: Kit | null = null; list: Row[] = []; failed = false;
  /** Gewählter Anschluss, wartet auf sein Gegenstück, und gewähltes Kabel */
  from = ""; pick = "";
  private all: Port[] = []; private at = new Map<string, Port>(); private busy = new Map<string, Row>(); private ways = new Map<string, Vec3[]>();
  private key = ""; private open = new Set<string>(); private loading = false;
  private svg = s("svg", { id: "cabling", "aria-hidden": "true" }) as SVGSVGElement; private lines = s("g", {}); private dots = s("g", {}); private nums = s("g", {}); private band = s("line", { class: "band", visibility: "hidden" });
  private drag: { key: string; x: number; y: number; moved: boolean; was: string } | null = null;
  private ctx: CablingCtx;

  constructor(host: HTMLElement, ctx: CablingCtx) {
    this.ctx = ctx; this.svg.append(this.lines, this.band, this.nums, this.dots); this.svg.style.display = "none"; host.append(this.svg); ctx.viewer.after.push(() => this.draw());
    const port = (e: Event) => (e.target as Element).closest?.("[data-port]")?.getAttribute("data-port") ?? "", wire = (e: Event) => (e.target as Element).closest?.("[data-wire]")?.getAttribute("data-wire") ?? "";
    this.svg.addEventListener("pointerdown", (e) => { const k = port(e); if (e.button || !k) return; e.preventDefault(); this.svg.setPointerCapture(e.pointerId); this.drag = { key: k, x: e.clientX, y: e.clientY, moved: false, was: this.from }; });
    this.svg.addEventListener("pointermove", (e) => {
      const d = this.drag; if (!d) { const p = this.at.get(port(e)), w = this.list.find((r) => r.wire.id === wire(e)); ctx.hint(p ? this.tell(p) : w ? `Kabel ${w.wire.nr}: ${endName(w.a)} und ${endName(w.b)}` : this.lead()); return; }
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return; if (!d.moved) { d.moved = true; if (this.busy.has(d.key)) { this.drag = null; ctx.say("Dieser Anschluss ist belegt"); return; } this.from = d.key; this.pick = ""; this.paint(); }
      const r = this.svg.getBoundingClientRect(), a = ctx.viewer.screen(this.at.get(d.key)!.at), over = this.under(e); if (a) for (const [k, v] of Object.entries({ x1: a.x, y1: a.y, x2: e.clientX - r.left, y2: e.clientY - r.top, visibility: "visible" })) this.band.setAttribute(k, String(v));
      ctx.hint(over && over !== d.key ? this.tell(this.at.get(over)!) : "Auf den zweiten Anschluss ziehen");
    });
    const done = (e: PointerEvent) => { const d = this.drag; this.drag = null; this.band.setAttribute("visibility", "hidden"); if (!d) return; if (!d.moved) { this.choose(d.key); return; } const to = this.under(e); if (to && to !== d.key) this.choose(to); else { this.from = d.was; ctx.show(); } };
    this.svg.addEventListener("pointerup", done); this.svg.addEventListener("pointercancel", () => { this.drag = null; this.band.setAttribute("visibility", "hidden"); });
    this.svg.addEventListener("click", (e) => { const w = wire(e); if (w) { this.pick = w; this.from = ""; ctx.show(); } });
    this.svg.addEventListener("pointerleave", () => { if (!this.drag) ctx.hint(this.lead()); });
  }
  private under(e: PointerEvent) { return document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-port]")?.getAttribute("data-port") ?? ""; }
  private lead() { return !this.on ? "" : this.from ? "Zweiten Anschluss antippen" : ""; }
  private tell(p: Port) {
    const a = this.at.get(this.from), w = this.busy.get(p.key), c = a && a !== p && !w && this.kit ? check(a, p, this.kit.wiring) : null;
    return `${endName(p)}: ${w ? `belegt mit Kabel ${w.wire.nr}` : c ? `${FITS[c.fit]}${c.text ? `, ${c.text}` : ""}` : sideName(this.kit!.wiring, p.mate)}`;
  }

  /** Nach jeder Änderung am Plan. Ergebnis: Kabel für die 3D-Ansicht */
  update(): Cable[] {
    const { ctx } = this, plan = ctx.plan(), items = ctx.items(), wires = wiresOf(items);
    if (!plan.level) this.on = false;
    if (!this.on && !wires.length) { this.list = []; this.all = []; this.paint(); return []; }
    const ids = new Set(this.on ? items.map((i) => i.id) : wires.flatMap((x) => [x.from.id, x.wire.to])), need = [...new Set(items.filter((i) => ids.has(i.id)).map((i) => plan.parts[i.part]))], key = need.map((p) => p.id).sort().join("|");
    if (key !== this.key && !this.loading) {
      this.loading = true; this.failed = false;
      void ctx.load(need).then((k) => { this.kit = k; }, () => { this.failed = true; }).then(() => { this.loading = false; this.key = key; ctx.show(); });
    }
    if (!this.kit) return [];
    this.all = ports(items, plan.parts, this.kit, this.on ? undefined : ids); this.at = new Map(this.all.map((p) => [p.key, p])); this.list = rows(items, plan.parts, this.kit, this.all);
    this.busy = new Map(this.list.flatMap((r) => [[`${r.from.id}|${r.wire.own}`, r], [`${r.wire.to}|${r.wire.at}`, r]] as [string, Row][]));
    if (!this.at.has(this.from) || this.busy.has(this.from)) this.from = ""; if (!this.list.some((r) => r.wire.id === this.pick)) this.pick = "";
    this.ways = new Map(this.list.flatMap((r) => (r.a && r.b ? [[r.wire.id, route(r.a, r.b, items, plan.parts, r.wire.nr)] as [string, Vec3[]]] : [])));
    this.paint();
    return this.list.flatMap((r) => { const way = this.ways.get(r.wire.id); return way ? [{ id: r.wire.id, item: r.from.id, way, color: COLORS[this.kind(r)], d: this.kind(r) === "strom" ? 9 : 6 }] : []; });
  }
  private kind(r: Row): Domain { return r.a ? domainOf(r.a, r.b) : "sonstiges"; }
  /** Nach dem Prüfen der Library neu laden */
  forget() { this.key = ""; }
  clear(): boolean { const had = !!(this.from || this.pick); this.from = this.pick = ""; return had; }
  /** Anschluss angetippt: erster, zweiter oder der eines Kabels */
  choose(key: string) {
    const { ctx } = this, w = this.busy.get(key), a = this.at.get(this.from), b = this.at.get(key); if (!b || !this.kit) return;
    if (w) { if (a) { ctx.say(`Belegt mit Kabel ${w.wire.nr}`); return; } this.pick = w.wire.id; ctx.show(); return; }
    if (!a || a === b) { this.from = a === b ? "" : key; this.pick = ""; if (this.from) this.open.add(b.item); ctx.show(); if (this.from) ctx.hint(this.lead()); return; }
    const c = check(a, b, this.kit.wiring); if (c.fit === "bad") { ctx.say(`Passt nicht: ${c.text}`); return; }
    const kit = this.kit; let nr = 0; ctx.edit(() => { const x = connect(a, b, ctx.items(), kit.wiring, newId()); if (x) { this.pick = x.id; nr = x.nr; } }); if (nr) ctx.say(`Kabel ${nr} gezogen`);
  }
  remove() { const id = this.pick; if (id) this.ctx.edit(() => cut(this.ctx.items(), new Set([id]))); }

  // ---------- Zeichnung ----------
  /** Baut Punkte und Linien neu. Ihre Lage folgt mit jedem Bild in `draw` */
  private paint() {
    const seen = this.on && !!this.kit; this.svg.style.display = seen ? "" : "none"; for (const g of [this.lines, this.dots, this.nums]) g.replaceChildren(); if (!seen) return;
    for (const r of this.list) if (this.ways.has(r.wire.id)) {
      const on = r.wire.id === this.pick, bad = r.check?.fit === "bad"; const g = s("g", { "data-wire": r.wire.id, class: `wire${on ? " on" : this.pick || this.from ? " dim" : ""}` }), l = s("polyline", { class: `line${bad ? " bad" : ""}` }); (l as SVGElement).style.stroke = css(COLORS[this.kind(r)]);
      g.append(s("polyline", { class: "casing" }), l, s("polyline", { class: "hit" })); this.lines.append(g);
      const t = s("text", { "data-wire": r.wire.id, class: on ? "on" : "" }); t.textContent = String(r.wire.nr); this.nums.append(t);
    }
    const a = this.at.get(this.from), mine = this.list.find((r) => r.wire.id === this.pick), ends = new Set([mine?.a?.key, mine?.b?.key]);
    for (const p of this.all) {
      const w = this.busy.get(p.key), c = a && a !== p && !w ? check(a, p, this.kit!.wiring).fit : "", o = s("circle", { "data-port": p.key, class: `port ${p === a || ends.has(p.key) ? "on" : w ? "busy" : c}${p.hidden ? " hidden" : ""}` }), t = s("title", {}); if (w) (o as SVGElement).style.fill = css(COLORS[this.kind(w)]);
      t.textContent = this.tell(p); o.append(t); this.dots.append(o);
    }
    this.draw();
  }
  private draw() {
    if (this.svg.style.display === "none") return; const v = this.ctx.viewer, live = v.view === "live"; this.svg.style.visibility = live ? "hidden" : ""; if (live) return;
    const lines = [...this.lines.children]; [...this.nums.children].forEach((t, k) => {
      const id = t.getAttribute("data-wire")!, r = this.list.find((x) => x.wire.id === id)!, pts = this.ways.get(id)!.map((p) => v.screen(p)), ok = pts.every((p) => p), g = lines[k]; g.setAttribute("visibility", ok ? "visible" : "hidden"); t.setAttribute("visibility", ok ? "visible" : "hidden"); if (!ok) return;
      const text = pts.map((p) => `${p!.x.toFixed(1)},${p!.y.toFixed(1)}`).join(" "); for (const l of g.children) l.setAttribute("points", text);
      g.classList.toggle("back", ![r.a!, r.b!].some((p) => v.faces(p.at, p.n)));   // beide Enden zeigen vom Betrachter weg
      const nr = r.wire.nr, j = Math.min(2, pts.length - 2), a = pts[j]!, b = pts[j + 1]!, f = 0.2 + ((nr * 0.37) % 0.6); t.setAttribute("x", (a.x + (b.x - a.x) * f).toFixed(1)); t.setAttribute("y", (a.y + (b.y - a.y) * f + 4).toFixed(1));   // versetzt, damit sich Nummern im selben Kanal nicht decken
    });
    [...this.dots.children].forEach((o, k) => {
      const p = this.all[k], at = v.faces(p.at, p.n) ? v.screen(p.at) : null; o.setAttribute("visibility", at ? "visible" : "hidden"); if (!at) return;
      o.setAttribute("cx", at.x.toFixed(1)); o.setAttribute("cy", at.y.toFixed(1)); o.setAttribute("r", Math.max(3.5, Math.min(10, 5.5 / at.mm)).toFixed(1));
    });
  }

  // ---------- Spalten ----------
  /** Links: alle Anschlüsse nach Gerät, auch ohne Bild bedienbar */
  left(): Child[] {
    const out: Child[] = [h("button", { className: "main wide", id: "wire-done", onclick: () => { this.on = false; this.clear(); this.ctx.hint(""); this.ctx.show(); } }, "Verkabeln beenden"), h("h2", {}, "Anschlüsse")];
    if (!this.kit) return [...out, h("p", { className: this.failed ? "note" : "muted" }, this.failed ? "Die Library ist nicht erreichbar. Ohne sie fehlen die Anschlüsse der Geräte, bitte später noch einmal versuchen." : "Anschlüsse werden geladen …")];
    const by = new Map<string, Port[]>(); for (const p of this.all) (by.get(p.item) ?? by.set(p.item, []).get(p.item)!).push(p);
    if (!by.size) return [...out, h("p", { className: "muted" }, "Noch nichts zu verbinden. Baue Geräte oder ein Steckerfeld mit Steckern ein.")];
    const a = this.at.get(this.from), w = this.kit.wiring; out.push(h("p", { className: "muted" }, a ? "Grün passt mit fertigem Kabel, gelb mit Vorbehalt oder selbst konfektioniert." : "Zwei Anschlüsse nacheinander antippen, hier oder im Bild. Im Bild geht auch Ziehen."));
    for (const [id, l] of by) {
      const fits = new Map(l.map((p) => [p.key, a && a !== p && !this.busy.has(p.key) ? check(a, p, w) : null])), good = [...fits.values()].filter((c) => c && c.fit !== "bad").length, free = l.filter((p) => !this.busy.has(p.key)).length;
      out.push(h("details", { className: "ports", open: this.open.has(id), ontoggle: (e: Event) => { if ((e.target as HTMLDetailsElement).open) this.open.add(id); else this.open.delete(id); } }, h("summary", {}, h("span", {}, l[0].owner, h("small", { className: "muted" }, l[0].where)), h("small", { className: "muted" }, a ? `${good} passend` : `${free} frei`)),
        ...l.filter((p) => !a || p === a || (fits.get(p.key) && fits.get(p.key)!.fit !== "bad")).map((p) => { const c = fits.get(p.key), r = this.busy.get(p.key); return h("button", { className: `part${p.key === this.from ? " on" : ""}`, "aria-pressed": p.key === this.from, "data-key": p.key, title: c?.text ?? "", onclick: () => this.choose(p.key) }, h("span", {}, p.label), h("small", {}, r ? `Kabel ${r.wire.nr}` : c ? FITS[c.fit] : sideName(w, p.mate))); })));
    }
    return out;
  }
  /** Rechts: gewählter Anschluss oder gewähltes Kabel, darunter alle Kabel */
  right(): Child[] {
    const { ctx, kit } = this; if (!kit) return []; const out: Child[] = [], a = this.at.get(this.from), r = this.list.find((x) => x.wire.id === this.pick);
    if (a) out.push(h("section", { className: "own" }, h("b", {}, "Erster Anschluss"), h("p", {}, endName(a)), h("p", { className: "muted" }, sideName(kit.wiring, a.mate)), h("div", { className: "row" }, h("button", { onclick: () => { this.clear(); ctx.show(); } }, "Auswahl aufheben"))));
    if (r) out.push(...this.form(r));
    const bad = this.list.filter((x) => !x.a || !x.b || x.check?.fit === "bad").length;
    out.push(h("h2", {}, "Kabel ", h("small", {}, this.list.length)), bad ? h("p", { className: "note" }, bad === 1 ? "Ein Kabel hat keinen passenden Anschluss mehr." : `${bad} Kabel haben keinen passenden Anschluss mehr.`) : null);
    if (!this.list.length) return [...out, h("p", { className: "muted" }, "Noch keine. Beim Verbinden schlägt Vision Kabel und Länge vor. Verbunden wird nur, was zusammenpasst.")];
    out.push(...this.list.map((x) => h("button", { className: `part cable${x.wire.id === this.pick ? " on" : ""}`, "aria-pressed": x.wire.id === this.pick, "data-cable": x.wire.nr, onclick: () => { this.pick = x.wire.id === this.pick ? "" : x.wire.id; this.from = ""; ctx.show(); } }, this.swatch(x),
      h("span", {}, h("b", {}, `${x.wire.nr}${x.wire.label ? ` „${x.wire.label}“` : ""}`), h("small", {}, `${brief(x.a)} bis ${brief(x.b)}`), h("small", {}, `${wireName(x.wire)}, ${m(x.wire.len)}${x.short ? ", zu kurz" : ""}`)))));
    out.push(h("div", { className: "row" }, h("button", { id: "wire-csv", onclick: () => ctx.save(`${ctx.plan().name} Kabelliste.csv`, csv(this.list)) }, "Kabelliste (CSV)")),
      h("p", { className: "muted", id: "wire-legend" }, ...[...new Set(this.list.map((x) => this.kind(x)))].flatMap((d): Child[] => [this.dot(d), `${DOMAINS[d]} `])));
    return out;
  }
  private dot(d: Domain) { const e = h("i", { className: "swatch" }); e.style.background = css(COLORS[d]); return e; }
  private swatch(r: Row) { return this.dot(this.kind(r)); }
  private form(r: Row): Child[] {
    const { ctx } = this, w = this.kit!.wiring, { a, b, wire } = r, id = wire.id;
    const change = (f: (x: Row["wire"]) => void) => ctx.edit(() => { const x = wiresOf(ctx.items()).find((o) => o.wire.id === id)?.wire; if (x) f(x); }), kind = wire.cable ?? "", types = [...new Set([...(r.check?.cables ?? []), ...(wire.cable ? [wire.cable] : [])])];
    const lengths = wire.cable ? w.cables[wire.cable]?.lengths : undefined, sizes = lengths && [...new Set([...lengths, wire.len])].sort((x, y) => x - y);
    return [h("section", { className: "own", id: "wire-form" }, h("b", {}, `Kabel ${wire.nr}`), h("p", {}, endName(a)), h("p", {}, endName(b)),
      r.check ? h("p", { className: r.check.fit === "ok" ? "note info" : "note" }, h("b", {}, `${FITS[r.check.fit][0].toUpperCase()}${FITS[r.check.fit].slice(1)}. `), r.check.text) : h("p", { className: "note" }, "Einen der Anschlüsse gibt es nicht mehr. Bitte löschen oder den Stecker wieder einsetzen."),
      a && b ? h("div", { className: "choice" }, h("label", {}, "Kabel", h("select", { id: "wire-type", onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; change((x) => use(x, v || undefined, a, b, w)); } },
        ...types.map((k) => h("option", { value: k, selected: k === kind }, w.cables[k]?.n ?? wire.name ?? k)), h("option", { value: "", selected: !kind }, `Selbst konfektionieren${bulkFor(a, b, w) ? `, ${w.cables[bulkFor(a, b, w)!].n}` : ""}`)))) : null,
      wire.cable && w.cables[wire.cable]?.spec ? h("p", { className: "muted" }, w.cables[wire.cable].spec!) : null,
      h("div", { className: "choice" }, h("label", {}, "Länge", sizes ? h("select", { id: "wire-len", onchange: (e: Event) => { const v = +(e.target as HTMLSelectElement).value; change((x) => { x.len = v; }); } }, ...sizes.map((l) => h("option", { value: String(l), selected: l === wire.len }, m(l))))
        : h("input", { id: "wire-len", type: "number", min: "0.1", max: "1000", step: "0.5", value: String(wire.len), onchange: (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber; if (v > 0 && v <= 1000) change((x) => { x.len = v; }); else ctx.show(); } }))),
      r.short ? h("p", { className: "note" }, "Für den geschätzten Weg ist diese Länge zu kurz.") : null,
      h("div", { className: "choice" }, h("label", {}, "Beschriftung", h("input", { id: "wire-label", value: wire.label ?? "", maxLength: 200, placeholder: "z. B. AES50 A", onchange: (e: Event) => { const v = (e.target as HTMLInputElement).value.trim(); change((x) => { if (v) x.label = v; else delete x.label; }); } }))),
      h("div", { className: "row" }, h("button", { id: "wire-del", title: "Taste Entf", onclick: () => this.remove() }, "Kabel löschen")))];
  }
}

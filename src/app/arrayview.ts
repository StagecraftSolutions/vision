// Eigene Ansicht für ein Line-Array: Loch und Winkel stecken, Seitenansicht mit Pins, Abstrahlung im Schnitt, Aufbauanleitung.
// Die Einstellung landet sofort im Plan. Rechnung: src/core/array.ts und src/core/sound.ts
import { arrange, arrayOf, guide, hits, holes, itemsOf, pin, place, plannerOf, pressFor, setupOf, sideOf, tiltTwo, type LineArray, type Setup, type Side } from "../core/array.ts";
import { activeItems, type Part, type Plan } from "../core/plan.ts";
import { band, bandsIn, dB, energy, loudest, peak, position, type Sound } from "../core/sound.ts";
import { earAt, floorAt, profile, slopes, strike, type Listen } from "../core/floor.ts";
import { earLine, listenOf, membersOf, section } from "../core/section.ts";
import { h, type Child } from "./dom.ts";
import type { Vector3 } from "three";

export interface ArrayCtx { plan(): Plan; library(): Iterable<Part>; edit(f: () => void): void; drag(f: () => void): void; commit(): void; say(t: string): void; close(): void; /** Nur ansehen */ safe(): boolean; unlock(): void; /** Höhen der Flächen des Raummodells entlang einer Linie. null: kein Modell im Plan */ scan(from: Vector3, ahead: Vector3, us: number[]): { u: number; ys: number[] }[] | null; dialog(title: string, ...kids: Child[]): void }

/** Je 3 dB eine Stufe, hell ist laut. Eine Farbe in Abstufungen, damit laut und leise auch ohne Farbsehen lesbar bleiben */
const STEP = 3, RAMP = [[204, 227, 253], [157, 200, 247], [106, 171, 241], [51, 140, 237], [35, 112, 205], [23, 87, 172], [14, 61, 126], [13, 45, 92], [13, 32, 62]], QUIET = [15, 22, 36];
const shade = (d: number) => RAMP[Math.max(0, Math.floor(-d / STEP + 1e-6))] ?? QUIET;
const n1 = (x: number, digits = 1) => x.toLocaleString("de", { maximumFractionDigits: digits }).replace("-", "−").replace(/^−0$/, "0"), deg = (x: number) => `${n1(x)}°`, hz = (f: number) => (f >= 1000 ? `${n1(f / 1000, 2)} kHz` : `${f} Hz`);
const NS = "http://www.w3.org/2000/svg";
function s(tag: string, props: Record<string, string | number> = {}, ...kids: (Node | string)[]) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, String(v)); e.append(...kids); return e as SVGElement; }
/** Bänder, die „breitbandig“ zusammen ergeben */
const WIDE = [125, 250, 500, 1000, 2000, 4000, 8000];
const CHIPS = [125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const LIMITS = ["Freifeld: Reflexionen von Boden, Wänden und Bühne sowie Abschattung sind nicht gerechnet.", "Jedes Element ist eine gleichphasige Linie mit gleichmäßigem Frequenzgang. Gemessene Richtdaten (GLL), Entzerrung und Subwoofer fehlen.", "Luftdämpfung nach ISO 9613-1 bei 20 °C und 50 % Feuchte.", "Der Schwerpunkt der Elemente liegt angenommen in der Gehäusemitte."];

export class ArrayView {
  private host: HTMLElement; private c: ArrayCtx; private id = ""; private before = ""; private f = 2000; private wide = false; private timer = 0; private rough = false; private table = false;
  constructor(host: HTMLElement, c: ArrayCtx) { this.host = host; this.c = c; new ResizeObserver(() => { if (this.open) this.later(); }).observe(host); }
  get open() { return !!this.id; }
  /** Öffnet die Ansicht für das Array, zu dem das Teil gehört. false: gehört zu keinem */
  show(id: string): boolean {
    const a = this.array(id); if (!a) return false;
    this.id = a.frame.id; this.before = JSON.stringify(setupOf(a, this.c.plan().parts)); this.host.hidden = false; this.update(); this.host.querySelector<HTMLButtonElement>("#array-back")?.focus({ preventScroll: true }); return true;
  }
  hide() { this.id = ""; clearTimeout(this.timer); this.host.hidden = true; this.host.replaceChildren(); }
  private array(id = this.id): LineArray | null { const p = this.c.plan(); return arrayOf(id, activeItems(p), p.parts); }
  private section(side: Side) { return section(this.c.plan(), side, membersOf(this.a)); }
  private get listen(): Listen { const p = this.c.plan(); return p.listen ?? listenOf(p, this.section(this.side)); }
  private side!: Side; private setup!: Setup; private a!: LineArray;

  /** Neue Einstellung in den Plan. `live`: während ein Regler gezogen wird */
  private put(to: Setup, tilt?: number, live = false) {
    const a = this.array(), p = this.c.plan(); if (!a) return;
    if (itemsOf(a).some((i) => i.locked)) { this.c.say("Das Array ist gesperrt"); this.update(); return; }
    const extra = to.press && !p.parts[to.press] ? pressFor(a, p.parts, this.c.library()) : null, parts = extra ? { ...p.parts, [extra.id]: extra } : p.parts;
    const set = arrange(a, to, activeItems(p), parts, tilt); if (set.length !== to.pins.length + (to.press ? 2 : 1)) { this.c.say("Diese Elemente lassen sich so nicht verbinden"); return; }
    const run = () => { if (extra) p.parts[extra.id] = structuredClone(extra); place(p.items, a, set); };
    if (live) { this.rough = true; this.c.drag(run); this.update(); } else { this.rough = false; this.c.edit(run); }
  }
  /** Neigung an zwei Kettenzügen */
  private lean(tilt: number) {
    const a = this.array(), p = this.c.plan(); if (!a) return; const r = tiltTwo(a, tilt, activeItems(p), p.parts); if ("why" in r) { this.c.say(r.why); this.update(); return; }
    this.c.edit(() => { for (const i of p.items) Object.assign(i, r.poses.get(i.id) ?? {}); });
  }
  private pins(i: number, v: number) { const pins = [...this.setup.pins]; pins[i] = v; this.put({ ...this.setup, pins }); }

  update() {
    if (!this.id) return; const a = this.array(); if (!a) { this.c.close(); return; }
    const p = this.c.plan(), held = document.activeElement as HTMLElement | null, key = held && this.host.contains(held) ? held.dataset.key : undefined, top = this.host.querySelector(".arr-rig")?.scrollTop ?? 0;
    this.a = a; this.setup = setupOf(a, p.parts); this.side = sideOf(itemsOf(a), p.parts, this.setup);
    // Wird gerade am Loch gezogen, bleibt der Regler stehen und nur der Rest wird neu gezeichnet
    if (this.rough && this.host.querySelector(".arr-rig")) { this.host.querySelector("#array-facts")!.replaceChildren(...this.facts()); this.host.querySelector("#array-scale")!.replaceChildren(this.scale()); this.host.querySelector("#array-draw")!.replaceChildren(this.drawing()); this.maps(); return; }
    this.host.replaceChildren(h("div", { className: "arr-rig" }, ...this.controls()), h("div", { className: "arr-draw", id: "array-draw" }, this.drawing()), h("div", { className: "arr-sound" }, ...this.soundBar(), h("div", { id: "array-maps" }), ...this.notes()));
    this.host.querySelector(".arr-rig")!.scrollTop = top; if (key) this.host.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus({ preventScroll: true });
    this.maps();
  }

  // ---------- Links: Flugrahmen, Winkel, Zahlen ----------
  private controls(): Child[] {
    const { a, setup, side } = this, parts = this.c.plan().parts, n = holes(a, parts).count, same = JSON.stringify(setup) === this.before, name = parts[a.modules[0].part].name;
    const range = h("input", { type: "range", min: "1", max: String(n), step: "1", value: String(setup.hole), "aria-label": "Loch am Flugrahmen", "data-key": "loch", oninput: () => this.put({ ...this.setup, hole: +range.value }, undefined, true), onchange: () => { this.rough = false; this.c.commit(); } });
    range.style.direction = "rtl";   // vorn ist rechts, wie in der Zeichnung
    const angle = side.elements.map((e, i) => {
      const lim = pin(a, parts, i);
      return h("li", {}, h("div", { className: "arr-row" }, h("span", {}, i ? `${i} → ${i + 1}` : "Rahmen → 1"), h("b", { title: "Neigung gegenüber der Waagerechten" }, `${deg(e.angle)} absolut`)),
        lim ? h("div", { className: "arr-pins", role: "group", "aria-label": `Winkel über Element ${i + 1}` }, ...Array.from({ length: Math.round((lim.max - lim.min) / lim.step) + 1 }, (_, k) => lim.min + k * lim.step).map((w) => h("button", { className: w === e.pin ? "on" : "", "aria-pressed": w === e.pin, title: `Pin auf ${deg(w)}`, "data-key": `p${i}-${w}`, onclick: () => this.pins(i, w) }, w))) : h("p", { className: "muted" }, !i && parts[a.frame.part].planner ? "Fest vorgegeben: Hier gibt es beim Hersteller nur einen Winkel." : "Dieser Winkel ist im Plan noch fest. In der Library steht ein neuer Stand des Teils, links im Design unter „Übernehmen“."));
    });
    const count = (d: number) => { const pins = [...this.setup.pins]; if (d > 0) pins.push(Math.min(pins.at(-1) ?? 0, pin(a, parts, 1)?.max ?? 0)); else pins.pop(); this.put({ ...this.setup, pins }); };
    return [
      h("div", { className: "row" }, h("button", { className: "main", id: "array-back", title: "Escape", onclick: () => this.c.close() }, this.c.safe() ? "Zurück" : "Übernehmen und zurück"), this.c.safe() ? h("button", { id: "array-unlock", title: "Bearbeiten erlauben", onclick: () => this.c.unlock() }, "Entsperren") : h("button", { disabled: same, onclick: () => this.put(JSON.parse(this.before)) }, "Verwerfen")),
      h("h2", {}, `Line-Array, ${side.elements.length} × ${name}`),
      h("div", { id: "array-scale" }, this.scale()), range,
      !a.free && (!a.hooks.length || a.hooks.length === 2) ? h("label", { className: "arr-tilt" }, "Neigung des Rahmens in Grad, nach unten positiv", h("input", { type: "number", step: "0.5", value: String(-side.frame.angle), "data-key": "tilt", onchange: (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber; if (Number.isFinite(v) && Math.abs(v) <= 60) { if (a.hooks.length) this.lean(v); else this.put(this.setup, v); } } })) : null,
      h("div", { id: "array-facts" }, ...this.facts()),
      this.mode(),
      h("h2", {}, "Winkelpins ", h("small", {}, "von oben nach unten")), h("ul", { className: "arr-list" }, ...angle),
      h("div", { className: "row" }, h("button", { "data-key": "mehr", onclick: () => count(1), disabled: side.elements.length >= 24 }, "Element dazu"), h("button", { "data-key": "weniger", onclick: () => count(-1), disabled: side.elements.length < 2 }, "Unterstes weg")),
      h("div", { className: "row" }, h("button", { id: "array-guide", onclick: () => this.manual() }, "Aufbauanleitung")),
    ];
  }
  /** Zug oder Kompression, wenn es für das System einen Kompressionsrahmen gibt */
  private mode(): Child {
    const press = pressFor(this.a, this.c.plan().parts, this.c.library()), on = !!this.a.press; if (!press) return null;
    const set = (to: boolean) => { if (to === on) return; const { press: _, ...rest } = this.setup; this.put(to ? { ...rest, press: press.id } : rest); }, b = (to: boolean, text: string, title: string) => h("button", { className: to === on ? "on" : "", "aria-pressed": to === on, title, "data-key": to ? "druck" : "zug", onclick: () => set(to) }, text);
    return h("div", { className: "arr-mode" }, h("h2", {}, "Aufbau"), h("div", { className: "arr-pins", role: "group", "aria-label": "Aufbau auf Zug oder Kompression" }, b(false, "Zug", "Winkel werden beim Anheben Element für Element eingenommen"), b(true, "Kompression", "Array gerade hängen, danach mit Kette und Hebelzug in die Winkel ziehen")),
      h("p", { className: "muted" }, on ? `Unten sitzt der Kompressionsrahmen, mit Kette und Hebelzug ${n1(press.weightKg ?? 0)} kg. Höchstens ${n1(press.press!)} kg Kraft. Wie viel nötig ist, sagt ${plannerOf(this.c.plan().parts[this.a.frame.part])}.` : "Jedes Element nimmt seinen Winkel beim Anheben ein."));
  }
  private facts(): Node[] {
    const { side, setup, a } = this, over = a.free && side.limit !== undefined && side.kg > side.limit, two = a.hooks.length > 1, overTwo = two && side.twoLimit !== undefined && side.kg > side.twoLimit;
    const rows: [string, string][] = [["Rahmen", `${deg(side.frame.angle)} absolut`], ["Gewicht", `${side.open ? "mindestens " : ""}${n1(side.kg)} kg`], ["Oben, unten", `${n1(side.high, 2)} m, ${n1(side.low, 2)} m`], ["An zwei Motoren", `vorn ${n1(side.two.front)} kg, hinten ${n1(side.two.rear)} kg`]];
    return [h("dl", { className: "arr-facts" }, ...rows.flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)])),
      over || overTwo ? h("p", { className: "note" }, h("b", {}, "Überlast. "), two ? `An zwei Aufhängungen trägt der Rahmen laut Hersteller ${side.twoLimit} kg.` : `In Loch ${setup.hole} trägt der Rahmen laut Hersteller ${side.limit} kg.`)
        : h("p", { className: "muted" }, two ? `Zwei Aufhängungen: laut Hersteller bis ${side.twoLimit} kg. Beim Neigen bleibt der vordere Punkt stehen, der hintere Kettenzug fährt nach.` : a.hooks.length ? `Loch ${setup.hole} trägt laut Hersteller bis ${side.limit} kg. Das Array pendelt aus, bis der Schwerpunkt unter dem Loch liegt.` : `Hängt noch an keinem Haken. Loch ${setup.hole} trägt laut Hersteller bis ${side.limit} kg.`)];
  }
  /** Lochreihe des Rahmens von der Seite, vorn ist rechts. Klick setzt den Schäkel */
  private scale(): Node {
    const n = this.side.frame.holes.length, X = (k: number) => 292 - (k - 1) * (278 / (n - 1)), at = this.setup.hole, g = s("svg", { viewBox: "0 0 300 84", class: "arr-svg", role: "img", "aria-label": `Schäkel in Loch ${at} von ${n}, gezählt von vorn` });
    g.append(s("rect", { x: 3, y: 42, width: 295, height: 18, rx: 2, class: "beam" }), s("path", { d: `M${X(at) - 5} 50V26a5 5 0 0 1 10 0V50`, class: "shackle" }));
    for (let k = 1; k <= n; k++) { const c = s("circle", { cx: X(k), cy: 51, r: k === at ? 4.4 : 3, class: k === at ? "pin" : "hole" }), hit = s("rect", { x: X(k) - 5.4, y: 36, width: 10.8, height: 30, class: "hit" }); hit.append(s("title", {}, `Loch ${k}`)); hit.addEventListener("click", () => this.put({ ...this.setup, hole: k })); g.append(c, hit); if (k === 1 || k === n || (k % 5 === 0 && n - k > 1)) g.append(s("text", { x: X(k), y: 75 }, String(k))); }
    g.append(s("text", { x: X(at), y: 14, class: "strong" }, `Loch ${at}`), s("text", { x: 298, y: 33, class: "end" }, "vorn"), s("text", { x: 2, y: 33, class: "start" }, "hinten")); return g;
  }

  // ---------- Mitte: Seitenansicht mit Pins ----------
  private drawing(print = false): Node {
    const { side } = this, pts = [...side.elements.flatMap((e) => e.shape), ...side.frame.bar, ...(side.press?.shape ?? [])], us = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), pad = 0.12, left = 0.34, right = 0.62, top = 0.3;
    const u0 = Math.min(...us) - left, u1 = Math.max(...us) + right, y1 = Math.max(...ys) + top, y0 = Math.min(...ys) - pad, k = 200, W = (u1 - u0) * k, H = (y1 - y0) * k, X = (u: number) => (u - u0) * k, Y = (y: number) => (y1 - y) * k, P = (p: [number, number]) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`;
    const g = s("svg", { viewBox: `0 0 ${W.toFixed(0)} ${H.toFixed(0)}`, class: `arr-svg side${print ? " print" : ""}`, role: "img", "aria-label": `Seitenansicht mit ${side.elements.length} Elementen` }), hook = side.frame.holes[side.frame.hole - 1], [a, b] = side.frame.bar;
    if (this.a.hooks.length < 2) g.append(s("line", { x1: X(side.center[0]), x2: X(side.center[0]), y1: Y(hook[1]), y2: Y(side.center[1]), class: "plumb" }));
    for (const [i, e] of side.elements.entries()) {
      const mid = [0, 1].map((j) => e.shape.reduce((t, p) => t + p[j], 0) / 4) as [number, number], face = [(e.shape[0][0] + e.shape[1][0]) / 2, (e.shape[0][1] + e.shape[1][1]) / 2] as [number, number], r = e.angle * Math.PI / 180, far: [number, number] = [face[0] + 0.16 * Math.cos(r), face[1] + 0.16 * Math.sin(r)];
      g.append(s("polygon", { points: e.shape.map(P).join(" "), class: "box" }), s("text", { x: X(mid[0]), y: Y(mid[1]) + 5, class: "strong" }, String(i + 1)), s("line", { x1: X(face[0]), y1: Y(face[1]), x2: X(far[0]), y2: Y(far[1]), class: "aim" }), s("text", { x: X(far[0]) + 5, y: Y(far[1]) + 4, class: "start" }, deg(e.angle)));
    }
    if (side.press) { const [p, q] = side.press.chain; g.append(s("polygon", { points: side.press.shape.map(P).join(" "), class: "press" }), s("line", { x1: X(p[0]), y1: Y(p[1]), x2: X(q[0]), y2: Y(q[1]), class: "chain" }), s("circle", { cx: X(q[0]), cy: Y(q[1]), r: 3.4, class: "pin" })); }
    g.append(s("line", { x1: X(a[0]), y1: Y(a[1]), x2: X(b[0]), y2: Y(b[1]), class: "frame" })); for (const [i, p] of side.frame.holes.entries()) if (i + 1 !== side.frame.hole) g.append(s("circle", { cx: X(p[0]), cy: Y(p[1]), r: 1.3, class: "hole" }));
    for (const e of side.elements) g.append(s("circle", { cx: X(e.front[0]), cy: Y(e.front[1]), r: 3.4, class: "pin" }), s("circle", { cx: X(e.rear[0]), cy: Y(e.rear[1]), r: 3.4, class: "pin" }), s("text", { x: X(e.rear[0]) - 9, y: Y(e.rear[1]) + 4, class: "end" }, `Pin ${deg(e.pin)}`));
    const hang = this.a.hooks.length > 1 ? [side.frame.holes[0], side.frame.holes.at(-1)!] : [hook];
    for (const p of hang) g.append(s("path", { d: `M${X(p[0]) - 6} ${Y(p[1])}v-20a6 6 0 0 1 12 0v20`, class: "shackle" }), s("circle", { cx: X(p[0]), cy: Y(p[1]), r: 3.4, class: "pin" }));
    g.append(s("text", { x: X(hook[0]) + 12, y: Y(hook[1]) - 26, class: "start strong" }, hang.length > 1 ? "Loch 1 und " + side.frame.holes.length : `Loch ${side.frame.hole}`), s("text", { x: X(hook[0]) + 12, y: Y(hook[1]) - 12, class: "start" }, `Rahmen ${deg(side.frame.angle)}`));
    return g;
  }

  // ---------- Rechts: Abstrahlung ----------
  private get data(): Sound | undefined { return this.side.elements[0].part.sound; }
  private soundBar(): Child[] {
    const snd = this.data, l = this.listen; if (!snd) return [h("h2", {}, "Abstrahlung"), h("p", { className: "note info" }, "Für diesen Lautsprecher stehen noch keine Abstrahldaten im Plan. Sind sie in der Library da, bietet das Design links die Aktualisierung an.")];
    const all = bandsIn(snd), pick = (f: number) => { this.f = f; this.wide = false; this.update(); };
    const field = (label: string, k: keyof Listen, step: number, min: number, max: number) => h("label", {}, label, h("input", { type: "number", min: String(min), max: String(max), step: String(step), value: String(l[k]), "data-key": `l-${k}`, onchange: (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber, next = { ...l, [k]: v }; if (!Number.isFinite(v) || v < min || v > max || next.to - next.from < 1) { this.c.say("Dieser Wert passt nicht, das Ende muss hinter dem Anfang liegen"); this.update(); return; } this.c.edit(() => { this.c.plan().listen = next; }); } }));
    return [h("div", { className: "arr-bar" }, h("div", { className: "chips", role: "group", "aria-label": "Frequenzband" }, h("button", { className: this.wide ? "on" : "", "aria-pressed": this.wide, title: "Mittel der Oktaven von 125 Hz bis 8 kHz", "data-key": "f-wide", onclick: () => { this.wide = true; this.update(); } }, "Breitband"), ...CHIPS.filter((f) => all.includes(f)).map((f) => { const on = !this.wide && f === this.f; return h("button", { className: on ? "on" : "", "aria-pressed": on, "data-key": `f-${f}`, onclick: () => pick(f) }, hz(f)); })),
      h("label", {}, "Terz", h("select", { "data-key": "terz", onchange: (e: Event) => pick(+(e.target as HTMLSelectElement).value) }, ...(this.wide ? [h("option", { value: "", selected: true, disabled: true }, "–")] : []), ...all.map((f) => h("option", { value: String(f), selected: !this.wide && f === this.f }, hz(f)))))),
      h("div", { className: "arr-bar" }, field("Publikum ab m", "from", 0.5, 0.5, 200), field("bis m", "to", 1, 2, 200), field("Ohrhöhe m", "ear", 0.1, 0, 20)), this.floorBar(l)];
  }
  private floorOpen = false;
  /** Boden im Publikum: eben, von Hand geneigt oder aus dem 3D-Modell des Raums gelesen */
  private floorBar(l: Listen): Child {
    const put = (floor?: [number, number][]) => { const { floor: _, ...flat } = l; this.c.edit(() => { this.c.plan().listen = floor?.length ? { ...flat, floor } : flat; }); }, f = l.floor, steep = slopes(l), most = Math.max(0, ...steep.map((x) => Math.abs(x.deg)));
    const cell = (i: number, k: 0 | 1, label: string) => h("label", {}, h("span", { className: "sr" }, label), h("input", { type: "number", step: k ? "0.1" : "0.5", value: String(f![i][k]), "aria-label": `${label} Punkt ${i + 1}`, "data-key": `b-${i}-${k}`, onchange: (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber, next = f!.map((p): [number, number] => [...p]); next[i][k] = v; if (!Number.isFinite(v) || Math.abs(next[i][1]) > 100 || next.some((p, j) => j > 0 && p[0] <= next[j - 1][0])) { this.c.say("Die Entfernungen müssen von Punkt zu Punkt größer werden"); this.update(); return; } put(next); } }));
    const read = () => {
      const us = Array.from({ length: Math.floor((l.to + 2) / 0.25) + 1 }, (_, i) => i * 0.25), cols = this.c.scan(this.side.origin, this.side.ahead, us); if (!cols) { this.c.say("Im Plan ist kein 3D-Modell des Raums. Es lässt sich links am Raum laden, auch ein Scan als GLB oder OBJ"); return; }
      const p = profile(cols); if (!p) { this.c.say("Vor dem Array liegt keine Bodenfläche im 3D-Modell. Steht das Modell richtig im Raum?"); return; } this.floorOpen = true; put(p); this.c.say(p.every((x) => Math.abs(x[1] - p[0][1]) < 0.05) ? "Der Boden im Modell ist eben" : `Boden mit ${p.length} Punkten gelesen. Bitte mit dem Raum vergleichen`);
    };
    const add = () => { if (!f) { put([[l.from, 0], [l.to, 1]]); return; } const last = f.at(-1)!, before = f.at(-2), step = before ? last[0] - before[0] : 5; put([...f, [Math.round((last[0] + step) * 10) / 10, last[1]]]); };
    return h("details", { className: "arr-floor", open: this.floorOpen, ontoggle: (e: Event) => { this.floorOpen = (e.target as HTMLDetailsElement).open; } }, h("summary", {}, "Boden im Publikum: ", h("b", {}, !f ? "eben" : most > 0.3 ? `geneigt, bis ${n1(most)}°` : "eben, aus dem 3D-Modell")),
      f ? h("div", { className: "arr-points" }, h("span", {}, "ab Array, m"), h("span", {}, "Höhe, m"), h("span", {}), ...f.flatMap((_, i) => [cell(i, 0, "Entfernung"), cell(i, 1, "Höhe"), h("button", { title: "Punkt löschen", "aria-label": `Punkt ${i + 1} löschen`, disabled: f.length < 2, onclick: () => put(f.filter((_, j) => j !== i)) }, "×")])) : h("p", { className: "muted" }, "Für Tribünen, Hanglagen und schräge Hallenböden. Zwischen zwei Punkten steigt der Boden gleichmäßig."),
      h("div", { className: "row" }, h("button", { id: "floor-add", onclick: add }, f ? "Punkt dazu" : "Schräge eingeben"), h("button", { id: "floor-scan", title: "Liest die Höhe des Bodens vor dem Array aus dem 3D-Modell oder Scan des Raums", onclick: read }, "Aus 3D-Modell lesen"), f ? h("button", { onclick: () => put() }, "Wieder eben") : null));
  }
  private notes(): Child[] {
    if (!this.data) return []; const max = this.data.max, l = this.listen, at = (u: number) => n1(Math.round(peak(this.side.lines, max!, u, earAt(l, u))));
    return [max ? h("p", { className: "arr-peak" }, "Richtwert Spitzenpegel: ", ...[["vorn", l.from], ["Mitte", (l.from + l.to) / 2], ["hinten", l.to]].flatMap(([k, u], i) => [i ? ", " : "", `${k} `, h("b", {}, `${at(u as number)} dB`)]), h("span", { className: "muted" }, `. Aus ${n1(max)} dB je Element in 1 m, gemittelt von 1 bis 4 kHz.`)) : null,
      h("details", { className: "arr-table", open: this.table, ontoggle: (e: Event) => { this.table = (e.target as HTMLDetailsElement).open; } }, h("summary", {}, "Werte als Tabelle"), this.values()),
      h("p", { className: "note info" }, h("b", {}, "Vorschau: vereinfachte Rechnung aus Datenblattwerten. "), LIMITS.join(" "), " Geplant ist die Rechnung mit GLL-Daten der Lautsprecher. Für den Aufbau gilt das Programm des Herstellers, hier ", plannerOf(this.c.plan().parts[this.a.frame.part]), ".")];
  }
  private values(): Node {
    const l = this.listen, fs = CHIPS.filter((f) => bandsIn(this.data!).includes(f)), us = Array.from({ length: 7 }, (_, i) => l.from + (l.to - l.from) * i / 6), top = new Map(fs.map((f) => [f, dB(loudest(this.side.lines, f, l))]));
    return h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "Entfernung"), ...fs.map((f) => h("th", {}, hz(f))))), h("tbody", {}, ...us.map((u) => h("tr", {}, h("th", {}, `${n1(u)} m`), ...fs.map((f) => h("td", {}, `${n1(Math.min(0, Math.round(dB(band(this.side.lines, f, u, earAt(l, u))) - top.get(f)!)))} dB`))))));
  }
  private later() { clearTimeout(this.timer); this.timer = window.setTimeout(() => this.maps(), 60); }
  private maps() {
    const host = this.host.querySelector<HTMLElement>("#array-maps"), snd = this.data; if (!host || !snd) return; const W = Math.floor(host.clientWidth); if (W < 80) return;
    const { side } = this, L = side.lines, l = this.listen, r = this.section(side), LEFT = 46, w = W - LEFT - 6, u0 = Math.max(-3, Math.min(-1.5, ...r.stage.map((x) => x[0]))), u1 = Math.max(l.to, r.room?.[1] ?? 0) + 0.5, k = w / (u1 - u0), ground = [0, ...(l.floor ?? []).map((p) => p[1])], yLow = Math.min(...ground), yTop = Math.max(side.high + 0.8, 4, Math.max(...ground) + l.ear + 1), H = Math.max(120, Math.round((yTop - yLow) * k)), ky = H / (yTop - yLow), X = (u: number) => LEFT + (u - u0) * k, Y = (y: number) => H - (y - yLow) * ky, all = bandsIn(snd);
    if (!all.includes(this.f)) this.f = all.at(-1)!;
    const fs = this.wide ? WIDE.filter((f) => all.includes(f)) : [this.f], ref = new Map<number, number>(), refOf = (f: number) => ref.get(f) ?? ref.set(f, loudest(L, f, l)).get(f)!;
    const level = (u: number, y: number) => dB(this.wide ? fs.reduce((t, f) => t + energy(L, f, u, y) / refOf(f), 0) / fs.length : band(L, this.f, u, y) / refOf(this.f));
    // Schnitt: auf einem Raster gerechnet, dazwischen gemittelt, damit die Stufen glatte Kanten haben
    const cell = this.rough ? 12 : 6, nx = Math.ceil(w / cell) + 1, ny = Math.ceil(H / cell) + 1, grid = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) grid[j * nx + i] = level(u0 + i * cell / k, yTop - j * cell / ky);
    const map = this.canvas(w, H, (x, y) => { const i = x / cell | 0, j = y / cell | 0, a = x / cell - i, b = y / cell - j, o = j * nx + i, i2 = Math.min(nx - 1, i + 1) - i, j2 = (Math.min(ny - 1, j + 1) - j) * nx; return (grid[o] * (1 - a) + grid[o + i2] * a) * (1 - b) + (grid[o + j2] * (1 - a) + grid[o + j2 + i2] * a) * b; });
    // Frequenz über Entfernung: je Terz eine Zeile, entlang der Ohrhöhe
    const row = 9, F = [...all].reverse(), FH = F.length * row, fstep = this.rough ? 12 : 5, cols = Math.ceil(w / fstep) + 1, lines = F.map((f) => { const m = dB(refOf(f)); return Float32Array.from({ length: cols }, (_, i) => dB(band(L, f, u0 + i * fstep / k, earAt(l, u0 + i * fstep / k))) - m); });
    const freq = this.canvas(w, FH, (x, y) => { const g = lines[Math.min(F.length - 1, y / row | 0)], i = x / fstep | 0, a = x / fstep - i; return g[i] * (1 - a) + g[Math.min(cols - 1, i + 1)] * a; });

    const over = s("svg", { width: W, height: H + 22, viewBox: `0 0 ${W} ${H + 22}`, class: "arr-over" }), clip = "array-clip"; over.append(s("clipPath", { id: clip }, s("rect", { x: LEFT, y: 0, width: w, height: H })));
    const inside = s("g", { "clip-path": `url(#${clip})` }), tick = u1 - u0 > 60 ? 10 : 5, d = [...hits(side, l)];
    if (r.room) for (const u of r.room) inside.append(s("line", { x1: X(u), x2: X(u), y1: 0, y2: H, class: "wall" })); if (r.room && r.room[1] < u1 - 0.6) inside.append(s("text", { x: X(r.room[1]) - 6, y: 14, class: "end" }, "Ende des Raums"));
    if (r.stage.length) { const a = Math.min(...r.stage.map((x) => x[0])), b = Math.max(...r.stage.map((x) => x[1])), t = Math.max(...r.stage.map((x) => x[2])); inside.append(s("rect", { x: X(a), y: Y(t), width: (b - a) * k, height: t * ky, class: "stage-cut" }), s("text", { x: Math.max(X(a), LEFT) + 5, y: Y(t) - 5, class: "start" }, "Bühne")); }
    if (l.floor?.length) { const us = [u0, ...l.floor.map((p) => p[0]).filter((u) => u > u0 && u < u1), u1]; inside.append(s("polygon", { points: [...us.map((u) => `${X(u).toFixed(1)},${Y(floorAt(l, u)).toFixed(1)}`), `${X(u1)},${H}`, `${X(u0)},${H}`].join(" "), class: "ground" })); }
    for (const c of r.cut) inside.append(s("polygon", { points: c.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(" "), class: "cut" }));
    for (const [i, m] of L.entries()) { const t = d[i], far = t !== null && t < u1 ? [t, earAt(l, t)] : [m.u + (u1 - m.u), m.y + (u1 - m.u) * Math.tan(m.dir)]; inside.append(s("line", { x1: X(m.u), y1: Y(m.y), x2: X(far[0]), y2: Y(far[1]), class: "aim" })); }
    // Grenze des Öffnungswinkels: oben und unten je die halbe Breite eines Elements dazu
    const half = snd.coverage[1] / 2 * Math.PI / 180; for (const [m, e] of [[L[0], half], [L.at(-1)!, -half]] as const) { const w = Math.max(-1.5, Math.min(1.5, m.dir + e)), t = strike({ ...l, ear: 0 }, m.u, m.y, w), end = t !== null && t < u1 ? t : u1; inside.append(s("line", { x1: X(m.u), y1: Y(m.y), x2: X(end), y2: Y(m.y + (end - m.u) * Math.tan(w)), class: "cover" })); }
    for (const e of side.elements) inside.append(s("polygon", { points: e.shape.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(" "), class: "box" }));
    inside.append(s("polyline", { points: earLine(l).map(([u, y]) => `${X(u).toFixed(1)},${Y(y).toFixed(1)}`).join(" "), class: "ear" }), s("text", { x: X(l.to) - 6, y: Y(earAt(l, l.to)) - 6, class: "end" }, `Publikum, Ohrhöhe ${n1(l.ear)} m`)); over.append(inside);
    const axis = (into: SVGElement, y: number) => { for (let u = Math.ceil(u0 / tick) * tick; u <= u1; u += tick) into.append(s("text", { x: X(u), y: y + 15, class: "tick" }, `${u} m`)); };
    axis(over, H); for (let g = yTop - yLow > 8 ? 2 : 1, y = Math.ceil(yLow / g) * g; y <= yTop - 0.3; y += g) over.append(s("text", { x: LEFT - 6, y: Math.max(10, Y(y) + (Y(y) < H - 2 ? 4 : -1)), class: "tick end" }, `${y} m`));
    const under = s("svg", { width: W, height: FH + 22, viewBox: `0 0 ${W} ${FH + 22}`, class: "arr-over" }); axis(under, FH);
    F.forEach((f, i) => { if (CHIPS.includes(f)) under.append(s("text", { x: LEFT - 6, y: i * row + row / 2 + 4, class: "tick end" }, f >= 1000 ? `${f / 1000}k` : String(f))); if (!this.wide && f === this.f) under.append(s("rect", { x: LEFT, y: i * row, width: w, height: row, class: "picked" })); });
    for (const u of [l.from, l.to]) under.append(s("line", { x1: X(u), x2: X(u), y1: 0, y2: FH, class: "ear" }));

    const tip = (box: HTMLElement, text: (u: number, y: number) => string | null) => { const t = h("div", { className: "arr-tip", hidden: true }); box.append(t); box.onpointermove = (e) => { const b = box.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, say = x < LEFT || x > LEFT + w ? null : text(u0 + (x - LEFT) / k, y); t.hidden = !say; if (say) { t.textContent = say; t.style.left = `${Math.min(x + 12, W - t.offsetWidth - 4)}px`; t.style.top = `${Math.max(0, y - 34)}px`; } }; box.onpointerleave = () => { t.hidden = true; }; return box; };
    const said = (v: number) => (v > 0.05 ? `+${n1(v)}` : n1(v)), box = (c: HTMLCanvasElement, o: SVGElement, height: number) => { c.style.left = `${LEFT}px`; const b = h("div", { className: "arr-map" }, c, o); b.style.height = `${height + 22}px`; return b; }, name = this.wide ? "Breitband" : hz(this.f);
    host.replaceChildren(h("h2", {}, `Schnitt durch den Raum, ${name} `, h("span", { className: "tag jetzt" }, "Vorschau"), " ", h("small", {}, "0 dB ist der lauteste Platz im Publikum")), tip(box(map, over, H), (u, y) => { const m = (H - y) / ky + yLow; return y > H || m < floorAt(l, u) ? null : `${n1(u)} m weit, ${n1(m)} m hoch: ${said(level(u, m))} dB`; }),
      h("div", { className: "arr-key", "aria-label": "Farben" }, ...RAMP.map((c, i) => { const e = h("i"); e.style.background = `rgb(${c})`; return h("span", {}, e, i ? `ab −${(i + 1) * STEP}` : `über −${STEP}`); }), h("span", { className: "muted" }, "dB")), h("div", { className: "arr-lines" }, h("span", {}, h("i", { className: "cover" }), `Öffnungswinkel (−6 dB), waagerecht ${snd.coverage[0]}°`), h("span", {}, h("i", { className: "aim" }), "Achse je Element")),
      h("h2", {}, "Frequenz über Entfernung ", h("small", {}, `auf ${n1(l.ear)} m über dem Boden, jedes Band auf seinen lautesten Platz bezogen`)), tip(box(freq, under, FH), (u, y) => { const f = F[y / row | 0]; return f ? `${n1(u)} m bei ${hz(f)}: ${said(dB(band(L, f, u, earAt(l, u)) / refOf(f)))} dB` : null; }));
  }
  private canvas(w: number, H: number, at: (x: number, y: number) => number) { const c = h("canvas", { width: w, height: H }), g = c.getContext("2d")!, img = g.createImageData(w, H); for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < w; x++, o += 4) { const [r, gr, b] = shade(Math.min(0, at(x, y))); img.data[o] = r; img.data[o + 1] = gr; img.data[o + 2] = b; img.data[o + 3] = 255; } g.putImageData(img, 0, 0); return c; }

  // ---------- Aufbauanleitung ----------
  private manual() {
    const p = this.c.plan(), g = guide(this.side, p.parts[this.a.frame.part], this.setup, this.listen, this.a.hooks.length), comp = g.rows.some((r) => r.compensation), snd = this.data;
    this.c.dialog("Aufbauanleitung Line-Array", h("p", { className: "muted" }, `${p.name}, ${new Date().toLocaleDateString("de")}`),
      h("div", { className: "arr-manual" }, h("div", {}, h("h2", {}, "Teile"), h("ul", {}, ...g.parts.map((x) => h("li", {}, h("span", {}, x.name), h("b", {}, x.count)))), ...g.checks.map((x) => h("p", {}, x)),
        h("h2", {}, "Einstellungen"), h("p", {}, this.a.hooks.length > 1 ? "Aufhängung in Loch 1 und " + this.side.frame.holes.length : `Schäkel in Loch ${this.setup.hole}, gezählt von vorn`, `. Rahmen ${deg(this.side.frame.angle)}.`),
        h("table", {}, h("thead", {}, h("tr", {}, ...["Element", "Pin darüber", "Absolut", "Zielt auf", ...(comp ? ["HF Comp."] : [])].map((t) => h("th", {}, t)))), h("tbody", {}, ...g.rows.map((r) => h("tr", {}, h("th", {}, r.no), h("td", {}, h("b", {}, deg(r.pin))), h("td", {}, deg(r.angle)), h("td", {}, r.distance), comp ? h("td", {}, r.compensation ?? "") : null)))),
        g.coupling ? h("p", {}, `Speaker Coupling an allen Elementen: ${position(snd!.coupling, g.rows.length)}`) : null), h("div", { className: "arr-paper" }, this.drawing(true))),
      h("h2", {}, "Ablauf"), h("ol", {}, ...g.steps.map((x) => h("li", {}, x))),
      h("p", { className: "note" }, "Planungshilfe nach dem Handbuch des Herstellers. Sie ersetzt weder das Prüfprogramm des Herstellers noch den Nachweis der Standsicherheit. Aufbau nur durch sachkundige Personen."),
      h("div", { className: "row noprint" }, h("button", { className: "main", onclick: () => window.print() }, "Drucken oder als PDF sichern")));
  }
}

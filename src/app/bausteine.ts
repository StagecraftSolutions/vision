// Bedienung der Ebenen: Listen für Komponenten und Baugruppen, Angaben einer eigenen Komponente.
import { freeSpot, HE, partOf, problems, room, spread, type Cutout, type Make } from "../core/make.ts";
import { KINDS, LAYERS, type Kind, type Layer, type Level, type Part, type Plan } from "../core/plan.ts";
import { h, type Child } from "./dom.ts";

export type Area = "design" | "raum" | Level;
export const AREAS: [Area, string][] = [["raum", "Raum"], ["design", "Design"], ["baugruppe", "Baugruppen"], ["komponente", "Komponenten"]];
export interface Handlers {
  docs(): Plan[];
  filter(): Kind | ""; setFilter(k: Kind | ""): void;
  edit(d: Plan): void; insert(d: Plan): void; copy(d: Plan): void; remove(d: Plan): void;
  rack(): void; load(): void; assembly(): void; panel(): void; housing(): void; box(): void; model(f: File): void;
}
const he = (v: number) => `${v.toLocaleString("de")} HE`;
const about = (d: Plan) => {
  if (d.level === "baugruppe") return `${d.items.length} ${d.items.length === 1 ? "Teil" : "Teile"}`;
  const m = partOf(d).make!; return m.kind === "blende" ? `Rackblende ${he(m.he)}` : m.kind === "gehaeuse" ? `Rackgehäuse ${he(m.he)}` : `${partOf(d).size.map((x) => Math.round(x)).join(" × ")} mm`;
};
/** Liste der eigenen Baugruppen oder Komponenten */
export function shelf(level: Level, on: Handlers): Child[] {
  const group = level === "baugruppe", all = on.docs().filter((d) => d.level === level), kind = on.filter(), list = all.filter((d) => !kind || d.kind === kind).sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true }));
  const file = h("input", { type: "file", accept: ".glb", hidden: true, onchange: () => { const f = file.files?.[0]; if (f) on.model(f); } });
  return [
    h("h2", {}, group ? "Baugruppen" : "Eigene Komponenten"),
    h("p", { className: "muted" }, group ? "Mehrere Teile als Ganzes, zum Beispiel ein Rack oder ein Traversensystem. Aus einem Design entsteht eine Baugruppe über die Auswahl, rechts mit „Als Baugruppe speichern“." : "Einzelne Teile, die es in der Library nicht gibt. In der Teileauswahl stehen sie unter „Eigene Komponenten“."),
    h("div", { className: "row" }, ...(group ? [h("button", { className: "main", id: "new-rack", onclick: on.rack }, "Neues Rack"), h("button", { onclick: on.assembly }, "Neue Baugruppe"), h("button", { id: "load-racks", title: "Projekte der Rack-Manufaktur als Racks übernehmen", onclick: on.load }, "Aus der Rack-Manufaktur")] : [h("button", { className: "main", onclick: on.panel }, "Neue Rackblende"), h("button", { onclick: on.housing }, "Rackgehäuse nach Maß"), h("button", { onclick: on.box }, "Kasten nach Maß"), h("button", { title: "GLB mit Maßen in Metern, zum Beispiel aus Fusion über Blender", onclick: () => file.click() }, "3D-Datei (GLB)"), file])),
    (all.length > 0 || !!kind) && h("div", { className: "choice shelf-kind" }, h("label", {}, "Art", h("select", { id: "kind-filter", onchange: (e: Event) => on.setFilter((e.target as HTMLSelectElement).value as Kind | "") }, h("option", { value: "" }, "Alle"), ...kinds(kind)))),
    ...list.map((d) => h("section", { className: "own" }, h("b", {}, d.name), h("small", { className: "muted" }, `${KINDS[d.kind ?? "sonstiges"]}, ${about(d)}`),
      h("div", { className: "row" }, h("button", { disabled: !d.items.length, onclick: () => on.insert(d) }, "Einsetzen"), h("button", { onclick: () => on.edit(d) }, "Bearbeiten"), h("button", { onclick: () => on.copy(d) }, "Kopieren"),
        h("button", { onclick: (e: Event) => { const b = e.target as HTMLButtonElement; if (b.dataset.sure) on.remove(d); else { b.dataset.sure = "1"; b.textContent = "Wirklich löschen?"; b.title = "Designs behalten ihre eingesetzten Exemplare"; } } }, "Löschen")))),
    !list.length && h("p", { className: "muted" }, all.length ? "In dieser Art gibt es noch nichts." : "Noch nichts angelegt."),
  ];
}
export const kinds = (now: Kind | "" | undefined) => (Object.keys(KINDS) as Kind[]).map((k) => h("option", { value: k, selected: k === now }, KINDS[k]));

export interface MakeEvents { make(m: Make): void; part(p: Partial<Pick<Part, "layer" | "weightKg">>): void; kind(k: Kind): void }
/** Angaben einer eigenen Komponente, jede Änderung ist sofort im Bild */
export function maker(doc: Plan, on: MakeEvents): Child[] {
  const p = partOf(doc), m = p.make!, out: Child[] = [];
  // Erst wenn der Fokus im nächsten Feld ist, neu zeichnen. `data-key` findet das Feld danach wieder
  let part = "";
  const num = (label: string, value: number, min: number, max: number, set: (v: number) => void, step = 1) => h("label", {}, label, h("input", { type: "number", "data-key": `${part}${label}`, value: String(value), min: String(min), max: String(max), step: String(step), onchange: (e: Event) => { const i = e.target as HTMLInputElement, v = i.valueAsNumber; if (Number.isFinite(v)) setTimeout(() => set(Math.min(max, Math.max(min, v)))); else i.value = String(value); } }));
  const choice = <T extends string>(label: string, id: string, options: HTMLElement[], set: (v: T) => void) => h("div", { className: "choice" }, h("label", {}, label, h("select", { id, onchange: (e: Event) => set((e.target as HTMLSelectElement).value as T) }, ...options)));
  out.push(h("h2", {}, m.kind === "blende" ? "Rackblende" : m.kind === "gehaeuse" ? "Rackgehäuse" : m.kind === "kasten" ? "Kasten nach Maß" : "3D-Datei"), h("p", { className: "muted" }, `${p.size.map((x) => x.toLocaleString("de")).join(" × ")} mm${m.kind === "datei" ? `, aus ${m.name}` : ""}`),
    choice<Kind>("Art", "make-kind", kinds(doc.kind ?? "sonstiges"), on.kind), choice<Layer>("Ebene in der Materialliste", "make-layer", (Object.keys(LAYERS) as Layer[]).map((l) => h("option", { value: l, selected: l === p.layer }, LAYERS[l])), (layer) => on.part({ layer })));
  const kilo = num("Gewicht kg", p.weightKg ?? 0, 0, 100000, (v) => on.part({ weightKg: v || undefined }), 0.1);
  if (m.kind === "kasten") out.push(h("div", { className: "grid3" }, ...["Breite mm", "Höhe mm", "Tiefe mm"].map((l, k) => num(l, m.size[k], 1, 50000, (v) => on.make({ ...m, size: m.size.map((x, j) => (j === k ? v : x)) as Part["size"] }))), kilo));
  else if (m.kind === "gehaeuse") {
    const set = (v: Partial<typeof m>) => on.make({ ...m, ...v });
    out.push(h("div", { className: "grid3" }, num("Höhe HE", m.he, 1, 60, (he) => set({ he: Math.round(he) })), num("Breite mm", m.w, 490, 2000, (w) => set({ w })), num("Tiefe mm", m.d, 50, 3000, (d) => set({ d })), num("Nutztiefe mm", m.use, 50, 3000, (use) => set({ use })), num("Rand mm", m.pad, 0, 500, (pad) => set({ pad })), kilo),
      h("p", { className: "muted" }, "Breite und Tiefe sind Außenmaße. Die Nutztiefe zählt ab der vorderen Schiene, der Rand liegt über und unter der 19-Zoll-Öffnung."),
      choice<"keine" | "optional" | "serie">("Hintere Schiene", "make-rear", ([["keine", "keine"], ["optional", "als Zubehör"], ["serie", "fest eingebaut"]] as const).map(([k, t]) => h("option", { value: k, selected: k === m.rear }, t)), (rear) => set({ rear })),
      h("div", { className: "row" }, h("label", {}, h("input", { type: "checkbox", checked: m.free, onchange: (e: Event) => set({ free: (e.target as HTMLInputElement).checked }) }), "Schienen mit Gleitmuttern, Einbau stufenlos")));
    if (m.use > m.d) out.push(h("p", { className: "note" }, "Die Nutztiefe ist größer als die Tiefe des Gehäuses."));
  } else if (m.kind === "datei") out.push(h("div", { className: "grid3" }, kilo));
  else {
    out.push(h("div", { className: "grid3" }, num("Höhe HE", m.he, 0.5, 20, (v) => on.make({ ...m, he: Math.round(v * 2) / 2 }), 0.5), num("Stärke mm", m.thick, 0.5, 20, (v) => on.make({ ...m, thick: v }), 0.5), kilo));
    const put = (cutouts: Cutout[]) => on.make({ ...m, cutouts });
    const add = (type: Cutout["type"], w: number, hh: number) => { const c = { id: crypto.randomUUID(), type, w, h: hh, label: "" }, [x, y] = freeSpot(m, c); put([...m.cutouts, { ...c, x, y }]); };
    out.push(h("h2", {}, "Ausschnitte ", h("small", {}, m.cutouts.length)), h("p", { className: "muted" }, `Lage in mm ab der linken oberen Ecke der Front, bis zur Mitte des Ausschnitts. Mitte der Höhe: ${(Math.round(m.he * HE * 5) / 10).toLocaleString("de")} mm.`),
      h("div", { className: "row" }, h("button", { onclick: () => add("d", 24, 24) }, "D-Loch"), h("button", { onclick: () => add("rund", 20, 20) }, "Rund"), h("button", { onclick: () => add("eckig", 40, 20) }, "Eckig"), h("button", { disabled: m.cutouts.length < 2, onclick: () => put(spread(m)) }, "Gleichmäßig verteilen")));
    for (const t of problems(m)) out.push(h("p", { className: "note" }, t));
    m.cutouts.forEach((c, i) => {
      part = `${c.id}:`;
      const set = (v: Partial<Cutout>) => put(m.cutouts.map((x) => (x === c ? { ...c, ...v } : x))), name = c.type === "d" ? "D-Loch" : c.type === "rund" ? "Rund" : "Eckig", [w] = room(c);
      out.push(h("section", { className: "own" }, h("div", { className: "head" }, h("b", {}, `${i + 1}. ${name}`), h("button", { "aria-label": `Ausschnitt ${i + 1} löschen`, onclick: () => put(m.cutouts.filter((x) => x !== c)) }, "Löschen")),
        h("input", { value: c.label, placeholder: "Beschriftung, z. B. Mic 1", "aria-label": `Beschriftung Ausschnitt ${i + 1}`, "data-key": `${part}name`, onchange: (e: Event) => { const label = (e.target as HTMLInputElement).value.trim(); setTimeout(() => set({ label })); } }),
        h("div", { className: "grid3" }, num("von links", c.x, w / 2, 482.6, (x) => set({ x }), 0.5), num("von oben", c.y, 0, m.he * HE, (y) => set({ y }), 0.5), ...(c.type === "rund" ? [num("Ø", c.w, 1, 400, (v) => set({ w: v, h: v }), 0.5)] : []), ...(c.type === "eckig" ? [num("Breite", c.w, 1, 450, (v) => set({ w: v }), 0.5), num("Höhe", c.h, 1, 800, (v) => set({ h: v }), 0.5)] : []))));
    });
  }
  return out;
}

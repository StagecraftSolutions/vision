// Rechte Spalte für eine Spiegelebene oder Achse: Name, Richtung, Lage und was daran gespiegelt ist.
import { mirroredAt, type Path } from "../core/groups.ts";
import { Vector3 } from "three";
import { AXES, lengthOf, ringOf, ringPath } from "../core/arrange.ts";
import type { Plan, Vec3 } from "../core/plan.ts";
import { h, type Child } from "./dom.ts";

export interface PlaneHost { /** Neuer Verlauf eines Pfads */ path(to: Path): void; /** Pfad neu zeichnen */ draw(): void; move(at: Vec3, by: Vec3): void; rename(name: string): void; hide(): void; drop(): void; pick(of: string): void; nameOf(of: string): string; num(label: string, value: number, set: (v: number) => void, step?: number): Child }
/** Richtung als Winkel um die Hochachse: 0° spiegelt links und rechts, 90° vorn und hinten */
export const angleOf = (by: Vec3) => { const a = (Math.atan2(-by[2], by[0]) * 180) / Math.PI; return Math.round((((a % 180) + 180) % 180) * 10) / 10 % 180; };
/** Achse: Richtung und Lage, dazu die Kreise darum */
function axisPanel(plan: Plan, id: string, on: PlaneHost): Child[] {
  const p = plan.planes![id], used = mirroredAt(plan, id), now = AXES.findIndex(([a]) => Math.abs(a.reduce((s, x, k) => s + x * p.by[k], 0)) / Math.hypot(...p.by) > 0.999), ways: [string, number][] = [["Stehend", 0], ["Liegend, vorn nach hinten", 1], ["Liegend, links nach rechts", 2]];
  return [h("section", { id: "plane" }, h("h2", {}, "Achse"), h("div", { className: "choice" }, h("label", {}, "Name", h("input", { id: "plane-name", value: p.name, onchange: (e: Event) => on.rename((e.target as HTMLInputElement).value.trim()) }))),
    h("div", { className: "choice" }, h("label", {}, "Richtung", h("select", { id: "axis-way", onchange: (e: Event) => { const a = AXES[+(e.target as HTMLSelectElement).value]; if (a) on.move(p.at, [...a[0]]); } }, now < 0 && h("option", { value: "-1", selected: true }, "Schräg"), ...ways.map(([t, k]) => h("option", { value: String(k), selected: k === now }, t))))),
    h("p", { className: "muted" }, "Lage in mm"), h("div", { className: "grid3" }, ...["Links/rechts", "Höhe", "Vorn/hinten"].map((l, k) => on.num(l, p.at[k], (v) => on.move(p.at.map((x, j) => (j === k ? v : x)) as Vec3, p.by)))), h("p", { className: "muted" }, "Auch im Bild: Die Pfeile verschieben."),
    h("h2", {}, used.length ? "Im Kreis darum" : "Noch nichts darum angeordnet"), used.length ? h("ul", {}, ...used.map((of) => h("li", {}, h("button", { className: "link", title: "Alle auswählen", onclick: () => on.pick(of) }, on.nameOf(of))))) : h("p", { className: "muted" }, "Teile auswählen, dann „Anordnen“ und „Auf einem Kreis oder Bogen“."),
    h("div", { className: "row" }, h("button", { onclick: on.hide }, p.hidden ? "Einblenden" : "Ausblenden"), h("button", { id: "plane-drop", title: used.length ? "Die Kreise bleiben stehen und behalten ihre Mitte" : "", onclick: on.drop }, "Entfernen")))];
}
/** Pfad: Verlauf, Länge, Punkte und was daran aufgereiht ist */
function pathPanel(plan: Plan, id: string, on: PlaneHost): Child[] {
  const p = plan.paths![id], used = mirroredAt(plan, id), set = (f: Partial<Path>) => on.path({ ...p, ...f }), box = (name: string, now: boolean, run: (on: boolean) => void, key: string) => h("label", {}, h("input", { type: "checkbox", id: key, checked: now, onchange: (e: Event) => run((e.target as HTMLInputElement).checked) }), name), m = (lengthOf(p) / 1000).toLocaleString("de", { maximumFractionDigits: 2 }), ring = ringOf(p);
  return [h("section", { id: "plane" }, h("h2", {}, "Pfad"), h("div", { className: "choice" }, h("label", {}, "Name", h("input", { id: "plane-name", value: p.name, onchange: (e: Event) => on.rename((e.target as HTMLInputElement).value.trim()) }))),
    h("p", { id: "path-length" }, ring ? `Umfang ${m} m` : `Länge ${m} m`), p.rail && h("p", { className: "muted" }, "Gehört zu einer Traverse oder einem Rohr und geht damit mit."), ring && h("div", { className: "grid3" }, on.num("Ø in mm", ring.r * 2, (d) => { if (d >= 100) on.path({ ...p, ...ringPath(ring.c.toArray() as Vec3, ring.n, new Vector3(...p.pts[1]).sub(ring.c).setLength(d / 2)) }); }, 100)), p.pts.length > 2 && h("div", { className: "row checks" }, box("Runde Ecken", !!p.smooth, (v) => set({ smooth: v || undefined, mids: undefined }), "path-smooth"), box("Geschlossen", !!p.closed, (v) => set({ closed: v || undefined }), "path-shut")),
    h("p", { className: "muted" }, p.rail ? "" : "Auch im Bild: Die Punkte ziehen den Verlauf, die Pfeile verschieben alles."),
    !ring && !p.rail && h("details", { id: "path-points" }, h("summary", {}, `${p.pts.length} Punkte`), h("p", { className: "muted" }, "Links/rechts, Höhe, vorn/hinten in mm"), ...p.pts.map((q, k) => h("div", { className: "grid3" }, ...["Links/rechts", "Höhe", "Vorn/hinten"].map((l, j) => on.num(`${k + 1}. ${l}`, q[j], (v) => set({ pts: p.pts.map((x, i) => (i === k ? x.map((y, n) => (n === j ? v : y)) as Vec3 : x)) })))))),
    h("h2", {}, used.length ? "Daran aufgereiht" : "Noch nichts daran aufgereiht"), used.length ? h("ul", {}, ...used.map((of) => h("li", {}, h("button", { className: "link", title: "Alle auswählen", onclick: () => on.pick(of) }, on.nameOf(of))))) : h("p", { className: "muted" }, "Teile auswählen, dann „Anordnen“ und „Entlang eines Pfads“."),
    h("div", { className: "row" }, h("button", { id: "path-again", onclick: on.draw }, "Neu zeichnen"), h("button", { onclick: on.hide }, p.hidden ? "Einblenden" : "Ausblenden"), h("button", { id: "plane-drop", title: used.length ? "Was daran aufgereiht ist, bleibt stehen" : "", onclick: on.drop }, "Entfernen")))];
}
export function planePanel(plan: Plan, id: string, on: PlaneHost): Child[] {
  if (plan.paths?.[id]) return pathPanel(plan, id, on);
  if (plan.planes![id].axis) return axisPanel(plan, id, on);
  const p = plan.planes![id], l = Math.hypot(...p.by), n = p.by.map((x) => x / l) as Vec3, level = Math.abs(n[1]) > 0.99, a = angleOf(p.by), sign = a === 0 ? Math.sign(n[0]) : a === 90 ? Math.sign(n[2]) : 1, off = n.reduce((s, x, k) => s + x * p.at[k], 0) * (sign || 1), used = mirroredAt(plan, id);
  const shift = (v: number) => on.move(p.at.map((x, k) => x + n[k] * (v - off) * (sign || 1)) as Vec3, p.by), turn = (deg: number) => { const r = (deg * Math.PI) / 180, by: Vec3 = [Math.cos(r), 0, -Math.sin(r)].map((x) => Math.round(x * 1e9) / 1e9 + 0) as Vec3; on.move(p.at, deg === 90 ? [0, 0, 1] : by); };
  return [h("section", { id: "plane" }, h("h2", {}, "Spiegelebene"), h("div", { className: "choice" }, h("label", {}, "Name", h("input", { id: "plane-name", value: p.name, onchange: (e: Event) => on.rename((e.target as HTMLInputElement).value.trim()) }))),
    level ? null : h("div", { className: "choice" }, h("label", {}, "Spiegelt", h("select", { id: "plane-way", onchange: (e: Event) => turn(+(e.target as HTMLSelectElement).value) }, h("option", { value: "0", selected: a === 0 }, "Links und rechts"), h("option", { value: "90", selected: a === 90 }, "Vorn und hinten"), a % 90 ? h("option", { value: String(a), selected: true }, "Schräg") : null))),
    h("div", { className: "grid3" }, on.num("Lage mm", off, shift), level ? null : on.num("Winkel °", a, turn, 1)),
    h("p", { className: "muted" }, "Auch im Bild: Pfeil verschiebt, Bogen dreht."),
    h("h2", {}, used.length ? "Daran gespiegelt" : "Noch nichts daran gespiegelt"), used.length ? h("ul", {}, ...used.map((of) => h("li", {}, h("button", { className: "link", title: "Beide Seiten auswählen", onclick: () => on.pick(of) }, on.nameOf(of))))) : h("p", { className: "muted" }, "Teile auswählen, dann „Anordnen“ und „An einer Ebene spiegeln“. Mehrere Gruppen können dieselbe Ebene nutzen."),
    h("div", { className: "row" }, h("button", { onclick: on.hide }, p.hidden ? "Einblenden" : "Ausblenden"), h("button", { id: "plane-drop", title: used.length ? "Die gespiegelten Teile bleiben stehen und sind danach für sich" : "", onclick: on.drop }, "Entfernen")))];
}

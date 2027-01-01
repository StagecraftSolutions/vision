// Rechte Spalte für eine Spiegelebene: Name, Richtung, Lage und was daran gespiegelt ist.
import { mirroredAt } from "../core/groups.ts";
import type { Plan, Vec3 } from "../core/plan.ts";
import { h, type Child } from "./dom.ts";

export interface PlaneHost { move(at: Vec3, by: Vec3): void; rename(name: string): void; hide(): void; drop(): void; pick(of: string): void; nameOf(of: string): string; num(label: string, value: number, set: (v: number) => void, step?: number): Child }
/** Richtung als Winkel um die Hochachse: 0° spiegelt links und rechts, 90° vorn und hinten */
export const angleOf = (by: Vec3) => { const a = (Math.atan2(-by[2], by[0]) * 180) / Math.PI; return Math.round((((a % 180) + 180) % 180) * 10) / 10 % 180; };
export function planePanel(plan: Plan, id: string, on: PlaneHost): Child[] {
  const p = plan.planes![id], l = Math.hypot(...p.by), n = p.by.map((x) => x / l) as Vec3, level = Math.abs(n[1]) > 0.99, a = angleOf(p.by), sign = a === 0 ? Math.sign(n[0]) : a === 90 ? Math.sign(n[2]) : 1, off = n.reduce((s, x, k) => s + x * p.at[k], 0) * (sign || 1), used = mirroredAt(plan, id);
  const shift = (v: number) => on.move(p.at.map((x, k) => x + n[k] * (v - off) * (sign || 1)) as Vec3, p.by), turn = (deg: number) => { const r = (deg * Math.PI) / 180, by: Vec3 = [Math.cos(r), 0, -Math.sin(r)].map((x) => Math.round(x * 1e9) / 1e9 + 0) as Vec3; on.move(p.at, deg === 90 ? [0, 0, 1] : by); };
  return [h("section", { id: "plane" }, h("h2", {}, "Spiegelebene"), h("div", { className: "choice" }, h("label", {}, "Name", h("input", { id: "plane-name", value: p.name, onchange: (e: Event) => on.rename((e.target as HTMLInputElement).value.trim()) }))),
    level ? null : h("div", { className: "choice" }, h("label", {}, "Spiegelt", h("select", { id: "plane-way", onchange: (e: Event) => turn(+(e.target as HTMLSelectElement).value) }, h("option", { value: "0", selected: a === 0 }, "Links und rechts"), h("option", { value: "90", selected: a === 90 }, "Vorn und hinten"), a % 90 ? h("option", { value: String(a), selected: true }, "Schräg") : null))),
    h("div", { className: "grid3" }, on.num("Lage mm", off, shift), level ? null : on.num("Winkel °", a, turn, 1)),
    h("p", { className: "muted" }, "Auch im Bild: Pfeil verschiebt, Bogen dreht."),
    h("h2", {}, used.length ? "Daran gespiegelt" : "Noch nichts daran gespiegelt"), used.length ? h("ul", {}, ...used.map((of) => h("li", {}, h("button", { className: "link", title: "Beide Seiten auswählen", onclick: () => on.pick(of) }, on.nameOf(of))))) : h("p", { className: "muted" }, "Teile auswählen, dann „Anordnen“ und „An einer Ebene spiegeln“. Mehrere Gruppen können dieselbe Ebene nutzen."),
    h("div", { className: "row" }, h("button", { onclick: on.hide }, p.hidden ? "Einblenden" : "Ausblenden"), h("button", { id: "plane-drop", title: used.length ? "Die gespiegelten Teile bleiben stehen und sind danach für sich" : "", onclick: on.drop }, "Entfernen")))];
}

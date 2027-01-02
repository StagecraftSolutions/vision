// Bedienung der Laser: alle an oder aus, Liste und Muster. Die Rechnung steht in core/laser.ts, das Bild in lasers.ts.
import { FIRST, GREEN, laser, LASERS, RANGE, TINTS, type Laser, type LaserShow, type LaserTint } from "../core/laser.ts";
import { activeItems, type Item, type Part } from "../core/plan.ts";
import { h, type Child } from "./dom.ts";
import { slider, type Ctx } from "./lightpanel.ts";

/** Taste für alle Laser. Hat ein Effektgerät dieselbe Taste, geht es vor */
const KEY = "x";
interface Found { item: Item; part: Part; no: number }
const all = (c: Ctx): Found[] => { const p = c.plan(), n = new Map<string, number>(); return activeItems(p).flatMap((item) => { const part = p.parts[item.part]; if (!part.laser) return []; const no = (n.get(item.part) ?? 0) + 1; n.set(item.part, no); return [{ item, part, no }]; }); };
const mark = (c: Ctx) => { for (const b of document.querySelectorAll<HTMLElement>("#lasers")) { b.classList.toggle("on", !c.viewer.laserOff); b.setAttribute("aria-pressed", String(!c.viewer.laserOff)); } };
const flip = (c: Ctx) => { c.viewer.switchLasers(); mark(c); };
export function laserKey(c: Ctx, e: KeyboardEvent): boolean { if (e.key.toLowerCase() !== KEY || !all(c).length) return false; if (!e.repeat) flip(c); return true; }
export function laserBar(c: Ctx): Child[] {
  if (!all(c).length) return []; const on = !c.viewer.laserOff;
  return [h("button", { id: "lasers", className: on ? "on" : "", "aria-pressed": on, title: "Alle Laser an oder aus, Taste X", onclick: () => flip(c) }, "Laser ", h("kbd", {}, KEY.toUpperCase()))];
}
export function laserList(c: Ctx): Child[] {
  const list = all(c), sel = new Set(c.sel()); if (!list.length) return []; const ids = list.map((l) => l.item.id), more = (e: MouseEvent) => e.shiftKey || e.ctrlKey || e.metaKey, full = ids.every((i) => sel.has(i));
  return [h("h2", {}, "Laser ", h("small", {}, String(list.length))), h("div", { className: "chips" }, h("button", { className: full ? "on" : "", "aria-pressed": full, onclick: (e: MouseEvent) => c.select(more(e) ? [...new Set([...sel, ...ids])] : ids) }, "Alle"),
    ...list.map((l, k) => { const on = sel.has(l.item.id), dot = h("i", {}); dot.style.background = l.item.color ?? GREEN; return h("button", { className: on ? "on" : "", "aria-pressed": on, title: `${l.part.name} ${l.no}, ${LASERS[laser(l.item, l.part).show]}`, onclick: (e: MouseEvent) => c.select(more(e) ? (on ? [...sel].filter((x) => x !== l.item.id) : [...sel, l.item.id]) : [l.item.id]) }, dot, String(k + 1)); }))];
}
/** Muster und Farbe der ausgewählten Laser */
export function laserPanel(c: Ctx): Child[] {
  const list = all(c).filter((l) => c.sel().includes(l.item.id)); if (!list.length) return [];
  const ids = new Set(list.map((l) => l.item.id)), each = (f: (i: Item) => void) => { for (const i of c.plan().items) if (ids.has(i.id)) f(i); }, put = (s: Laser) => each((i) => { i.laser = { ...i.laser, ...s }; });
  const sets = list.map((l) => laser(l.item, l.part)), s = sets[0], most = Math.min(...list.map((l) => l.part.laser!.angle));
  const pick = <K extends "show" | "tint">(k: K, name: string, from: Record<string, string>) => { const same = sets.every((x) => x[k] === s[k]); return h("div", { className: "choice" }, h("label", {}, name, h("select", { id: `laser-${k}`, onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; if (v) c.edit(() => put({ [k]: v as LaserShow & LaserTint })); } }, !same && h("option", { value: "", selected: true }, "verschieden"), ...Object.entries(from).map(([v, n]) => h("option", { value: v, selected: same && v === s[k] }, n))))); };
  const slide = (k: keyof typeof RANGE, label: string, unit: string) => slider(c, label, unit, s[k], [RANGE[k][0], k === "wide" || k === "high" ? Math.min(RANGE[k][1], most) : RANGE[k][1], RANGE[k][2]], FIRST[k], (v) => put({ [k]: v }));
  return [h("h2", {}, list.length === 1 ? `Laser${all(c).length > 1 ? ` ${all(c).findIndex((l) => l.item.id === list[0].item.id) + 1}` : ""}` : `${list.length} Laser`), pick("show", "Muster", LASERS),
    slide("dim", "Helligkeit", "%"), slide("wide", "Breite", "°"), slide("high", s.show === "faecher" || s.show === "flaeche" || s.show === "strahl" ? "Auf und ab" : "Höhe", "°"), ["faecher", "kegel", "gitter"].includes(s.show) && slide("rays", "Strahlen", ""), slide("tilt", "Neigung nach oben", "°"), slide("turn", "Muster drehen", "°"), slide("speed", "Tempo", "%"),
    pick("tint", "Farbe", TINTS), sets.some((x) => x.tint !== "bunt") && h("div", { className: "row" }, h("label", {}, h("input", { type: "color", "aria-label": "Farbe des Lasers", value: list[0].item.color ?? GREEN, oninput: (e: Event) => { const v = (e.target as HTMLInputElement).value; c.drag(() => each((i) => { i.color = v; })); }, onchange: () => c.commit() }), " Farbe")),
    h("p", { className: "muted" }, "In der Live-Ansicht sind Laser zuerst aus. Die Taste X oder der Knopf unter dem Bild schaltet alle ein."),
    h("p", { className: "note" }, "Nur ein Bild: Vision prüft keine Lasersicherheit, weder Abstände noch Strahlen ins Publikum.")];
}

// Bedienung der LED-Wände: auswählen, Bild, Helligkeit und Farbe. Was zusammen eine Wand ist, rechnet core/screen.ts.
import { activeItems } from "../core/plan.ts";
import { play, SHOWS, walls, type Play, type Show, type Wall } from "../core/screen.ts";
import { h, type Child } from "./dom.ts";
import { slider, type Ctx } from "./lightpanel.ts";

const all = (c: Ctx) => walls(activeItems(c.plan()), c.plan().parts);
const size = (w: Wall) => `${w.size.map((x) => (x / 1000).toLocaleString("de")).join(" × ")} m`;
export function screenList(c: Ctx): Child[] {
  const list = all(c), sel = new Set(c.sel()); if (!list.length) return [];
  return [h("h2", {}, "LED-Wände ", h("small", {}, String(list.length))), h("div", { className: "chips" }, ...list.map((w) => { const ids = w.items.map((i) => i.id), on = ids.every((i) => sel.has(i)); return h("button", { className: on ? "on" : "", "aria-pressed": on, title: `${w.items.length} Module, ${w.px.join(" × ")} Bildpunkte`, onclick: (e: MouseEvent) => c.select(e.shiftKey || e.ctrlKey || e.metaKey ? [...new Set([...sel, ...ids])] : ids) }, size(w)); }))];
}
/** Einstellungen gelten immer für die ganze Wand, auch wenn nur ein Modul gewählt ist */
export function screenPanel(c: Ctx): Child[] {
  const sel = new Set(c.sel()), list = all(c).filter((w) => w.items.some((i) => sel.has(i.id))); if (!list.length) return [];
  const ids = new Set(list.flatMap((w) => w.items.map((i) => i.id))), parts = c.plan().parts, first = list[0].play, same = list.every((w) => w.play.show === first.show), tint = list[0].color, mine = list.flatMap((w) => w.items);
  const each = (f: (i: (typeof mine)[number]) => void) => { for (const i of c.plan().items) if (ids.has(i.id)) f(i); }, put = (p: Play) => each((i) => { i.play = { ...i.play, ...p }; });
  const kg = mine.reduce((s, i) => s + (parts[i.part].weightKg ?? 0), 0);
  return [h("h2", {}, list.length === 1 ? `LED-Wand ${size(list[0])}` : `${list.length} LED-Wände`),
    h("p", { className: "muted" }, `${mine.length} Module, ${list.map((w) => w.px.join(" × ")).join(" und ")} Bildpunkte, ${kg.toLocaleString("de", { maximumFractionDigits: 1 })} kg ohne Flugrahmen.`),
    h("div", { className: "choice" }, h("label", {}, "Bild", h("select", { id: "wall-show", onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value as Show; if (v) c.edit(() => put({ show: v })); } }, !same && h("option", { value: "", selected: true }, "verschieden"), ...Object.entries(SHOWS).map(([k, n]) => h("option", { value: k, selected: same && k === first.show }, n))))),
    slider(c, "Helligkeit", "%", first.dim, [0, 100, 1], play({}).dim, (v) => put({ dim: v })),
    h("div", { className: "row" }, h("label", {}, h("input", { type: "color", "aria-label": "Farbe der Wand", value: tint ?? "#ff2f8f", oninput: (e: Event) => { const v = (e.target as HTMLInputElement).value; c.drag(() => each((i) => { i.color = v; })); }, onchange: () => c.commit() }), " Farbe"), tint ? h("button", { onclick: () => c.edit(() => each((i) => { delete i.color; })) }, "Bunt") : null),
    h("p", { className: "muted" }, "Zu sehen in der Live-Ansicht. Die Bilder sind eigene Muster, die Helligkeit ist für das Bild geschätzt.")];
}

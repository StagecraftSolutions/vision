// Bedienung der Effekte: auslösen per Knopf und Taste, Liste und Einstellungen. Die Rechnung steht in effects.ts.
import { effects, EFFECTS, KEYS, shot, triggers, type Effect, type Shot } from "../core/effects.ts";
import { activeItems } from "../core/plan.ts";
import { h, type Child } from "./dom.ts";
import { slider, type Ctx } from "./lightpanel.ts";

const all = (c: Ctx) => effects(activeItems(c.plan()), c.plan().parts);
/** Was gerade gedrückt ist: Tasten und Zeiger. Losgelassen wird auch, wenn das Fenster den Fokus verliert */
const held = new Set<string>();
function press(c: Ctx, by: string, ids: string[]) { held.add(by); c.viewer.press(ids, by); }
function release(c: Ctx, by: string) { if (held.delete(by)) c.viewer.release(by); for (const b of document.querySelectorAll(`[data-by="${by}"]`)) b.classList.remove("on"); }
export function listen(c: Ctx) {
  addEventListener("keyup", (e) => release(c, `taste-${e.key.toLowerCase()}`));
  for (const t of ["pointerup", "pointercancel"] as const) addEventListener(t, (e) => release(c, `zeiger-${e.pointerId}`));
  const stop = () => { for (const by of [...held]) release(c, by); }; addEventListener("blur", stop); document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
}
/** Taste in der Live-Ansicht. Wahr, wenn sie etwas auslöst */
export function key(c: Ctx, e: KeyboardEvent): boolean {
  const k = e.key.toLowerCase(), t = triggers(all(c)).find((x) => x.key === k); if (!t) return false;
  if (!e.repeat) { press(c, `taste-${k}`, t.ids); for (const b of document.querySelectorAll<HTMLElement>(`[data-fire="${k}"]`)) { b.dataset.by = `taste-${k}`; b.classList.add("on"); } }
  return true;
}
/** Knopf, der auslöst, solange er gedrückt ist. Mit der Tastatur gibt Enter einen Stoß */
function button(c: Ctx, label: Child[], ids: string[], letter: string, title: string) {
  const b = h("button", { className: "fire", title, "data-fire": letter, onpointerdown: (e: PointerEvent) => { if (e.button) return; const by = `zeiger-${e.pointerId}`; b.dataset.by = by; b.classList.add("on"); press(c, by, ids); },
    onclick: (e: MouseEvent) => { if (e.detail) return; press(c, "enter", ids); release(c, "enter"); }, oncontextmenu: (e: Event) => e.preventDefault() }, ...label);
  return b;
}
/** Auslöser für die Leiste unter dem Bild */
export function fireBar(c: Ctx): Child[] {
  return triggers(all(c)).map((t) => button(c, [t.label, " ", h("kbd", {}, t.key.toUpperCase())], t.ids, t.key, `Taste ${t.key.toUpperCase()}. Halten für einen längeren Stoß`));
}
export function effectList(c: Ctx): Child[] {
  const list = all(c), sel = new Set(c.sel()); if (!list.length) return [];
  const kinds = [...new Set(list.map((e) => e.part))];
  return [h("h2", {}, "Effekte ", h("small", {}, String(list.length))), h("p", { className: "muted" }, "Auslösen mit der Taste oder dem Knopf unter dem Bild. Tippen gibt einen kurzen Stoß, Halten einen langen."),
    ...kinds.map((p) => { const mine = list.filter((e) => e.part === p), ids = mine.map((e) => e.item.id), full = ids.every((i) => sel.has(i)), more = (e: MouseEvent) => e.shiftKey || e.ctrlKey || e.metaKey;
      return h("section", {}, h("h2", {}, p.name), h("div", { className: "chips" }, h("button", { className: full ? "on" : "", "aria-pressed": full, onclick: (e: MouseEvent) => c.select(more(e) ? [...new Set([...sel, ...ids])] : ids) }, "Alle"),
        ...mine.map((d) => { const on = sel.has(d.item.id); return h("button", { className: on ? "on" : "", "aria-pressed": on, title: `${p.name} ${d.no}, Taste ${shot(d.item, p).key.toUpperCase()}`, onclick: (e: MouseEvent) => c.select(more(e) ? (on ? [...sel].filter((x) => x !== d.item.id) : [...sel, d.item.id]) : [d.item.id]) }, d.no); }))); })];
}
/** Einstellungen der ausgewählten Geräte */
export function effectPanel(c: Ctx, live: boolean): Child[] {
  const list = all(c).filter((e) => c.sel().includes(e.item.id)); if (!list.length) return [];
  const put = (s: Shot, who: Effect[]) => { const ids = new Set(who.map((e) => e.item.id)); for (const i of c.plan().items) if (ids.has(i.id)) i.shot = { ...i.shot, ...s }; };
  const kinds = [...new Set(list.map((e) => e.kind))], keys = new Set(list.map((e) => shot(e.item, e.part).key)), key1 = [...keys][0];
  return [h("h2", {}, list.length === 1 ? `${list[0].part.name}${live ? ` ${list[0].no}` : ", Effekt"}` : `${list.length} Effektgeräte`),
    live ? h("div", { className: "row" }, button(c, ["Auslösen"], list.map((e) => e.item.id), "", "Nur die ausgewählten. Halten für einen längeren Stoß")) : h("p", { className: "muted" }, `Auslösen in der Live-Ansicht mit Taste ${[...keys].map((k) => k.toUpperCase()).join(", ")}.`),
    ...kinds.flatMap((k) => { const who = list.filter((e) => e.kind === k), K = EFFECTS[k], s = shot(who[0].item, who[0].part);
      return [slider(c, kinds.length > 1 ? `${K.name}, ${K.label}` : K.label, "m", s.reach, K.reach, K.first.reach, (v) => put({ reach: v }, who)), slider(c, kinds.length > 1 ? `${K.name}, Dauer beim Tippen` : "Dauer beim Tippen", "s", s.time, K.time, K.first.time, (v) => put({ time: v }, who))]; }),
    h("div", { className: "choice" }, h("label", {}, "Taste", h("select", { onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; if (v) c.edit(() => put({ key: v }, list)); } }, keys.size > 1 && h("option", { value: "", selected: true }, "verschieden"), ...KEYS.map((k) => h("option", { value: k, selected: keys.size === 1 && k === key1 }, k.toUpperCase()))))),
    h("p", { className: "muted" }, "Geräte mit derselben Taste zünden zusammen."),
    kinds.some((k) => k !== "nebel") && h("p", { className: "note" }, "Nur ein Bild: Sicherheitsabstände, Brandschutz, CO₂-Konzentration und Genehmigungen prüft Vision nicht.")];
}

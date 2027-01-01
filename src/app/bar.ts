// Bausteine der Leiste unter der Zeichenfläche: Werkzeuge mit Symbol und Felder, die sich darüber öffnen.
// Auf dem Handy bleiben nur die Symbole stehen, und die Leiste verschwindet, solange ein Finger das Bild bewegt.
import { $, h, type Child } from "./dom.ts";
import { icon } from "./picker.ts";

let open = "";   // Kennung des offenen Felds, damit es ein neues Zeichnen der Leiste übersteht
const list = (kids: Child[]) => kids.filter((c): c is Node => c instanceof Node);

export const press = (b: HTMLElement, on: boolean) => b.setAttribute("aria-pressed", String(on));
/** Werkzeug mit Symbol. `on` macht es zum Schalter, `keep` lässt den Text auch auf dem Handy stehen */
export function tool(sign: string, text: string, o: { id?: string; title?: string; on?: boolean; keep?: boolean; disabled?: boolean; onclick: () => void }): HTMLButtonElement {
  const { on, keep, id, title = text, ...rest } = o, b = h("button", { type: "button", className: `tool${keep ? " keep" : ""}`, title, ...(id ? { id } : {}), ...rest }, icon(sign), h("span", { className: "t" }, text));
  if (on !== undefined) press(b, on); return b;
}
export const gap = () => h("span", { className: "gap", "aria-hidden": "true" });
/** Zeile in einem Feld: links der Name, rechts die Auswahl */
export const row = (text: string, what: Node, title = "") => h("div", { title }, h("span", {}, text), what);

export interface Option<T> { value: T; text: string; title?: string; icon?: string; id?: string }
/** Eine von wenigen Möglichkeiten, alle sichtbar */
export function choice<T>(label: string, options: Option<T>[], now: T, set: (v: T) => void): HTMLElement {
  const all = options.map((o) => {
    const b = o.icon ? tool(o.icon, o.text, { id: o.id, title: o.title, onclick: () => go(o.value) }) : h("button", { type: "button", title: o.title ?? "", onclick: () => go(o.value) }, o.text);
    press(b, o.value === now); return b;
  });
  const go = (v: T) => { all.forEach((b, i) => press(b, options[i].value === v)); set(v); };
  return h("div", { className: "ways", role: "group", "aria-label": label }, ...all);
}

/** Knopf, der ein Feld über der Leiste öffnet */
export function panel(id: string, text: Child | Child[], title: string, kids: Child[]): HTMLElement {
  const box = h("div", { role: "group", "aria-label": title, hidden: open !== id }, ...list(kids));
  const b = h("button", { type: "button", title, "aria-expanded": open === id, onclick: () => { const was = open === id; closePanel(); if (!was) { open = id; box.hidden = false; b.setAttribute("aria-expanded", "true"); } } }, ...(Array.isArray(text) ? text : [text]));
  return h("div", { className: "pop", id }, b, box);
}
/** Wie `panel`, am großen Bildschirm stehen die Felder aber gleich in der Leiste */
export function fold(id: string, text: Child | Child[], title: string, kids: Child[]): HTMLElement { const p = panel(id, text, title, kids); p.classList.add("fold"); return p; }
/** Schließt das offene Feld und sagt, ob eins offen war */
export function closePanel(focus = false): boolean {
  const p = open && document.getElementById(open); open = ""; if (!p) return false;
  const b = p.firstElementChild as HTMLElement, box = p.lastElementChild as HTMLElement, had = box.contains(document.activeElement);
  box.hidden = true; b.setAttribute("aria-expanded", "false"); if (focus && had) b.focus(); return true;
}
export function fillBar(kids: Child[]) { $("bar").replaceChildren(...list(kids)); if (open && !document.getElementById(open)) open = ""; }

/** Ein Griff daneben schließt das offene Feld, ein Finger, der das Bild bewegt, blendet die Leiste aus */
export function watchBar(stage: HTMLElement) {
  const bar = $("bar"), down = new Map<number, [number, number]>();
  addEventListener("pointerdown", (e) => {
    if (open && !document.getElementById(open)?.contains(e.target as Node)) { if (!(e.target as Element).closest?.(".pop > button")) closePanel(); }
    if (e.pointerType === "touch" && stage.contains(e.target as Node) && !bar.contains(e.target as Node)) down.set(e.pointerId, [e.clientX, e.clientY]);
  }, true);
  addEventListener("pointermove", (e) => { const at = down.get(e.pointerId); if (at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 6) stage.classList.add("moving"); }, true);
  const up = (e: PointerEvent) => { if (down.delete(e.pointerId) && !down.size) stage.classList.remove("moving"); };
  addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
}

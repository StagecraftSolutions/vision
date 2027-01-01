// Leiste über der Zeichenfläche beim Öffnen: nicht gespeicherte Änderungen und neue Fassungen der Teile aus der Library.
import type { Part } from "../core/plan.ts";
import { $, h, type Child } from "./dom.ts";

export interface News { old: Part; now: Part; fields: string[] }
export const describe = (x: News) => `${x.fields.join(", ")}${x.fields.includes("Maße") ? ` (${x.old.size.join(" × ")} → ${x.now.size.join(" × ")} mm)` : ""}`;

export class Notice {
  private draft: Child[] = []; private news: News[] = []; private drawn = ""; private no = 0;
  /** Schon beantwortet: bleibt bis zum nächsten Öffnen aus der Leiste, links steht es weiter */
  private done = new Set<string>(); private plan = "";
  private take: (parts: Part[]) => void;
  constructor(take: (parts: Part[]) => void) { this.take = take; }
  private key(x: News) { return `${this.plan}|${x.now.id}|${JSON.stringify(x.now)}`; }
  /** Neuer Plan geöffnet. `inside`: nur in einen Editor hinein oder zurück, Antworten gelten weiter */
  reset(inside: boolean) { if (!inside) this.done.clear(); this.ask([]); }
  ask(draft: Child[]) { this.draft = draft; this.no++; this.draw(); }
  /** Setzt die Updates für den offenen Plan. Ergebnis: ob die Leiste danach fragt */
  parts(plan: string, list: News[]): boolean { this.plan = plan; this.news = list.some((x) => !this.done.has(this.key(x))) ? list : []; this.draw(); return this.news.length > 0; }
  private answer(parts: Part[]) { const news = this.news; for (const x of news) this.done.add(this.key(x)); this.news = []; this.draw(); if (parts.length) this.take(parts); }
  /** Zeichnet nur bei einer Änderung neu, sonst ginge die Auswahl verloren */
  private draw() {
    const now = `${this.no}|${this.news.map((x) => this.key(x)).join()}`; if (now === this.drawn) return; this.drawn = now;
    const bar = $("restore"); bar.replaceChildren(...[this.draft.length > 0 && h("section", {}, ...this.draft), this.news.length > 0 && this.list()].filter((x): x is HTMLElement => !!x)); bar.hidden = !bar.children.length;
  }
  private list() {
    const list = this.news, n = list.length, boxes = list.map((x) => h("input", { type: "checkbox", checked: true, "data-part": x.now.id })), on = () => list.filter((_, i) => boxes[i].checked);
    const go = h("button", { className: "main", onclick: () => this.answer(on().map((x) => x.now)) });
    const label = () => { const k = on().length; go.disabled = !k; go.textContent = k === n ? (n === 1 ? "Aktualisieren" : `Alle ${n} aktualisieren`) : k ? `${k} von ${n} aktualisieren` : "Nichts ausgewählt"; };
    for (const b of boxes) b.onchange = label; label();
    return h("section", { id: "news" }, h("p", {}, h("b", {}, n === 1 ? "Ein Teil ist in der Library neuer" : `${n} Teile sind in der Library neuer`), h("span", {}, "Dieser Plan verwendet noch den alten Stand. Neue Funktionen können deshalb fehlen.")),
      h("details", { open: n <= 3 }, h("summary", {}, n === 1 ? "Was sich ändert" : "Einzelne auswählen"), h("ul", {}, ...list.map((x, i) => h("li", {}, h("label", {}, boxes[i], h("span", {}, x.now.name, h("small", { className: "muted" }, describe(x)))))))),
      h("div", { className: "row" }, go, h("button", { title: "Links bleibt der Hinweis stehen", onclick: () => this.answer([]) }, "Nicht jetzt")));
  }
}

// Baum links: zeigt, woraus der Plan besteht. Klick wählt, Doppelklick öffnet, Rechtsklick oder „…“ bringt das Menü.
import type { Layer } from "../core/plan.ts";
import type { Node } from "../core/tree.ts";
import { h } from "./dom.ts";
import { icon } from "./picker.ts";

export interface TreeHost {
  nodes(): Node[]; sel(): Set<string>; /** gewählte Spiegelebene */ plane(): string; focus(): string; layers(): Set<Layer>; veiled(): Set<string>; hiddenPlane(id: string): boolean;
  choose(n: Node, more: boolean): void; enter(n: Node): void; menu(n: Node, x: number, y: number): void; eye(n: Node, show: boolean): void; rename(n: Node, name: string): void;
}
const SIGN: Record<Node["kind"], string> = { planes: "ebene", twins: "anordnen", plane: "ebene", axis: "achse", path: "pfad", room: "raum", pair: "spiegel", layer: "ordner", group: "gruppe", asm: "baugruppe", type: "teile", item: "teil" };
const SHAPE: Record<NonNullable<Node["shape"]>, string> = { spiegel: "spiegel", reihe: "reihe", linie: "pfad", rohr: "gurt", kreis: "kreis", oval: "oval" };
const LAYER: Partial<Record<string, string>> = { buehne: "buehne", geruest: "rigging", traversen: "rigging", licht: "licht", ton: "audio", video: "video", racks: "rack", backline: "backline", gelaende: "gelaende", menschen: "umgebung", baeume: "umgebung" };

export class Tree {
  private open = new Set<string>(); private naming = ""; private host: TreeHost; private from = ""; private when = 0;
  constructor(host: TreeHost) { this.host = host; }
  /** Zeile zum Umbenennen öffnen */
  name(key: string) { this.naming = key; }
  /** Klappt auf, was über dieser Gruppe liegt. `over`: Raum oder Ordner darüber */
  reveal(groups: string[], over = "") { if (over) this.open.add(over); for (const g of groups) this.open.add(`g:${g}`); }
  reset() { this.open = new Set(["planes", "twins"]); this.naming = ""; }
  get element(): HTMLElement {
    const nodes = this.host.nodes(), sel = this.host.sel(), veiled = this.host.veiled(), layers = this.host.layers(), root = h("ul", { className: "tree", role: "tree", "aria-label": "Aufbau des Plans" });
    const row = (n: Node, depth: number, covered = false): HTMLElement => {
      const plane = n.key.startsWith("p:"), head = n.kind === "planes" || n.kind === "twins", on = plane ? this.host.plane() === n.id : n.ids.length > 0 && n.ids.length <= sel.size && n.ids.every((i) => sel.has(i)), some = !on && !plane && n.ids.some((i) => sel.has(i)), isOpen = this.open.has(n.key), inside = n.kind === "group" && n.id === this.host.focus();
      const off = plane ? this.host.hiddenPlane(n.id) : n.kind === "layer" && (!n.part || layers.has(n.id as Layer)) ? layers.has(n.id as Layer) : n.ids.length > 0 && n.ids.every((i) => veiled.has(i));
      const turn = n.kids.length ? h("button", { className: "pk-turn", "aria-label": `${n.name} ${isOpen ? "zuklappen" : "aufklappen"}`, "aria-expanded": isOpen, onclick: (e: Event) => { e.stopPropagation(); if (isOpen) this.open.delete(n.key); else this.open.add(n.key); this.redraw(n.key); } }) : h("span", { className: "pk-turn" });
      if (n.kids.length) turn.append(icon("pfeil", 14, 2));
      const field = this.naming === n.key && h("input", { value: n.name, "aria-label": "Neuer Name", className: "tr-name" });
      const body = field || h("button", { className: "tr-open", "aria-pressed": on, title: n.name, onclick: (e: MouseEvent) => { if (head) { if (isOpen) this.open.delete(n.key); else this.open.add(n.key); this.redraw(n.key); } else if (this.from === n.key && performance.now() - this.when < 420 && !e.shiftKey && !e.ctrlKey && !e.metaKey) { this.from = ""; this.host.enter(n); } else { this.from = n.key; this.when = performance.now(); this.host.choose(n, e.shiftKey || e.ctrlKey || e.metaKey); } } },
        icon(n.kind === "layer" ? LAYER[n.id] ?? "ordner" : n.shape ? SHAPE[n.shape] : SIGN[n.kind], 15), h("span", { className: "nm" }, n.name), n.twin && n.kind !== "type" ? h("i", { className: "tr-twin", title: "Gehört zu einer Anordnung und wird gemeinsam bearbeitet" }, icon("anordnen", 12)) : null, n.kind !== "item" && n.ids.length ? h("span", { className: "ct" }, n.ids.length) : null);
      const line = h("div", { className: `tr-node${on ? (covered ? " in" : " on") : ""}${some ? " some" : ""}${off ? " off" : ""}${inside ? " inside" : ""}`, "data-node": n.key, role: "treeitem", "aria-selected": on, style: `--d:${depth}`, oncontextmenu: (e: MouseEvent) => { e.preventDefault(); if (!head) this.host.menu(n, e.clientX, e.clientY); } }, turn, body,
        on && !covered && !field && h("button", { className: "tr-more", title: "Menü", "aria-label": `Menü zu ${n.name}`, onclick: (e: MouseEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); this.host.menu(n, r.left, r.bottom); } }, "…"),
        !head && !n.key.startsWith("m:") && (plane || n.ids.length > 0) && h("button", { className: "tr-eye", title: off ? "Einblenden" : "Ausblenden", "aria-label": `${n.name} ${off ? "einblenden" : "ausblenden"}`, "aria-pressed": off, onclick: () => this.host.eye(n, off) }, icon(off ? "augezu" : "auge", 15)));
      if (field) { const done = (ok: boolean) => { if (this.naming !== n.key) return; this.naming = ""; const v = field.value.trim(); if (ok && v && v !== n.name) this.host.rename(n, v); else this.redraw(n.key); }; field.onblur = () => done(true); field.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") done(true); else if (e.key === "Escape") done(false); }; setTimeout(() => { field.focus(); field.select(); }); }
      return h("li", {}, line, isOpen && n.kids.length ? h("ul", { role: "group" }, ...n.kids.map((k) => row(k, depth + 1, covered || on))) : null);
    };
    root.append(...nodes.map((n) => row(n, 0))); return root;
  }
  private redraw(key: string) { const old = document.querySelector(".tree"); if (!old) return; old.replaceWith(this.element); document.querySelector<HTMLElement>(`[data-node="${CSS.escape(key)}"] .pk-turn, [data-node="${CSS.escape(key)}"] .tr-open`)?.focus({ preventScroll: true }); }
}

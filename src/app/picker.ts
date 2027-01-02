// Teileauswahl: Ordnerbaum links, Suche und Liste rechts, mehrere Teile mit Menge auf einmal.
// Aufbau und Aussehen wie die Geräteauswahl der Rack-Manufaktur und die Materialauswahl in StageCraft.
import { folders, search, type Entry, type Folder } from "../core/catalog.ts";
import type { Part } from "../core/plan.ts";
import { h } from "./dom.ts";
import { frontImage } from "./front.ts";
import type { Library } from "./library.ts";
import { thumb } from "./thumbs.ts";
import type { Viewer } from "./viewer.ts";

/** Zeichen je Bereich, dieselben wie im Katalog der Library */
const ICON: Record<string, string> = {
  alle: '<rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1"/>',
  rack: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M4 8h16M4 13h16M7 5.5h.01M7 10.5h.01M7 15.5h.01"/>',
  audio: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/>',
  funk: '<path d="M12 20v-8"/><circle cx="12" cy="10" r="2"/><path d="M8.5 6.5a5 5 0 0 0 0 7M15.5 6.5a5 5 0 0 1 0 7M5.5 3.5a9 9 0 0 0 0 13M18.5 3.5a9 9 0 0 1 0 13"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
  licht: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3Z"/>',
  netzwerk: '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M6 16v-4h12v4"/>',
  it: '<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>',
  strom: '<path d="M13 2 4 14h7l-1 8 9-12h-7Z"/>',
  rigging: '<path d="M12 3v6M8 21l4-12 4 12M6 21h12"/>',
  backline: '<path d="m14 10 7-7M18.5 3 21 5.5M14.5 9.5c1.6 1.6.4 2.9-.7 3.6-1 .6-.9 1.6-1.1 2.6-.5 3-4.5 5-7.2 2.5S3.8 12 6.5 11c1-.3 2-.2 2.6-1.2.7-1.2 2.6-3 5.4-.3ZM9 15h.01"/>',
  gelaende: '<path d="M12 4 3 10h18ZM5 10v10M19 10v10M2 20h20"/>',
  umgebung: '<circle cx="7" cy="7.5" r="2.5"/><path d="M3.5 20v-4a3.5 3.5 0 0 1 7 0v4M17 20v-6M17 3l4 6h-2l2.5 5h-9L15 9h-2Z"/>',
  buehne: '<path d="M3 8h18v3H3zM6 11v9M18 11v9M6 18l12-6"/>',
  geruest: '<path d="M5 3v18M19 3v18M5 7h14M5 14h14M5 21 19 14M3 21h4M17 21h4"/>',
  kabel: '<path d="M6 3v5a3 3 0 0 0 6 0V5M9 3v2M18 21v-5a3 3 0 0 0-6 0v3M15 21v-2M12 8v8"/>',
  ordner: '<path d="M3 6.5V18a1.5 1.5 0 0 0 1.5 1.5h15A1.5 1.5 0 0 0 21 18V8.5A1.5 1.5 0 0 0 19.5 7H12L9.8 5H4.5A1.5 1.5 0 0 0 3 6.5Z"/>',
  suche: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  pfeil: '<path d="m9 6 6 6-6 6"/>',
  zu: '<path d="M6 6l12 12M18 6 6 18"/>',
  auge: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  augezu: '<path d="M4 4l16 16M9.5 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M6.3 7.6A16.5 16.5 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4-.9"/>',
  ebene: '<path d="M7 7l10-4v14L7 21z"/>',
  raum: '<path d="M4 20V6l8-3 8 3v14M4 20h16M9.5 20v-6h5v6"/>',
  achse: '<path d="M5 19 19 5" stroke-dasharray="5 2.5 1 2.5"/><circle cx="5" cy="19" r="1.6"/><circle cx="19" cy="5" r="1.6"/>',
  spiegel: '<path d="M12 3v18M9 7 3 17h6zM15 7l6 10h-6z"/>',
  symmetrie: '<path d="M12 3v18" stroke-dasharray="3 2.5"/><rect x="3.5" y="8" width="5" height="8" rx="1"/><rect x="15.5" y="8" width="5" height="8" rx="1"/>',
  reihe: '<rect x="2.5" y="9" width="4.5" height="6" rx="1"/><rect x="9.75" y="9" width="4.5" height="6" rx="1"/><rect x="17" y="9" width="4.5" height="6" rx="1"/>',
  gurt: '<path d="M3 7h18M3 11h18M6 11v4M12 11v4M18 11v4"/><circle cx="6" cy="17" r="2"/><circle cx="12" cy="17" r="2"/><circle cx="18" cy="17" r="2"/>',
  pfad: '<path d="M4 18l5-10 6 7 5-9"/><circle cx="4" cy="18" r="1.6"/><circle cx="9" cy="8" r="1.6"/><circle cx="15" cy="15" r="1.6"/><circle cx="20" cy="6" r="1.6"/>',
  bogen: '<path d="M4 18C5 6 11 4 12 11s6 8 8-5"/><circle cx="4" cy="18" r="1.6"/><circle cx="20" cy="6" r="1.6"/>',
  kreis: '<circle cx="12" cy="12" r="7.5" stroke-dasharray="2.5 2.5"/><circle cx="12" cy="4.5" r="2"/><circle cx="19.1" cy="9.7" r="2"/><circle cx="16.4" cy="18.1" r="2"/><circle cx="7.6" cy="18.1" r="2"/><circle cx="4.9" cy="9.7" r="2"/>',
  kurve: '<path d="M3 15c4-12 7 10 11-1s5-6 7-4"/>',
  ausschnitt: '<path d="M4 16a8.5 8.5 0 0 1 16 0" stroke-dasharray="3 2.5"/><circle cx="4" cy="17" r="2"/><circle cx="12" cy="9.5" r="2"/><circle cx="20" cy="17" r="2"/>',
  oval: '<ellipse cx="12" cy="12" rx="9" ry="5.5" stroke-dasharray="3 2.5"/><circle cx="3" cy="12" r="1.8"/><circle cx="21" cy="12" r="1.8"/><circle cx="12" cy="6.5" r="1.8"/><circle cx="12" cy="17.5" r="1.8"/>',
  anordnen: '<rect x="3.5" y="3.5" width="6" height="6" rx="1"/><rect x="14.5" y="3.5" width="6" height="6" rx="1"/><rect x="3.5" y="14.5" width="6" height="6" rx="1"/><path d="M17.5 14v7M14 17.5h7"/>',
  gruppe: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
  baugruppe: '<path d="M12 3 4 7.5v9L12 21l8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
  teile: '<rect x="4" y="8" width="12" height="12" rx="1.5"/><path d="M8 4h10.5A1.5 1.5 0 0 1 20 5.5V16"/>',
  teil: '<rect x="5" y="5" width="14" height="14" rx="1.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  start: '<path d="M4 11 12 4l8 7M6 9.5V20h12V9.5M10 20v-5.5h4V20"/>',
  sichern: '<path d="M5.5 4H16l4 4v10.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-13A1.5 1.5 0 0 1 5.5 4ZM8 4v5h7V4M7.5 20v-6.5h9V20"/>',
  zurueck: '<path d="M8.5 4.5 4 9l4.5 4.5M4 9h10.5a5.5 5.5 0 0 1 0 11H9"/>',
  mehr: '<path d="M12 5.5v.01M12 12v.01M12 18.5v.01"/>',
  schloss: '<rect x="5" y="11" width="14" height="9.5" rx="1.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
  offen: '<rect x="5" y="11" width="14" height="9.5" rx="1.5"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/>',
  magnet: '<path d="M5 4v8a7 7 0 0 0 14 0V4h-4.5v8a2.5 2.5 0 0 1-5 0V4zM5 8.5h4.5M14.5 8.5H19"/>',
  messen: '<path d="M3.5 15.5 15.5 3.5l5 5-12 12zM7 12l2 2M10 9l3 3M13 6l2 2"/>',
  alles: '<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/><circle cx="12" cy="12" r="2.5"/>',
  regler: '<path d="M4 7h8M18 7h2M4 17h2M12 17h8"/><circle cx="15" cy="7" r="2.6"/><circle cx="9" cy="17" r="2.6"/>',
  raus: '<path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10M9.5 12H20M16 8l4 4-4 4"/>',
  frei: '<path d="M6.5 17.5l11-11"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/>',
  lot: '<path d="M12 4v16M8.5 7.5 12 4l3.5 3.5M8.5 16.5 12 20l3.5-3.5"/>',
  waage: '<path d="M4 12h16M7.5 8.5 4 12l3.5 3.5M16.5 8.5 20 12l-3.5 3.5"/>',
  winkel: '<path d="M17 4 5 19h15M12.5 10a10 10 0 0 1 4 9"/>',
  weg: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.5 11v5.5M13.5 11v5.5"/>',
  drehen: '<path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5M19.5 3.5v4h-4"/>',
  zeiger: '<path d="M6 3.5 18.5 12l-5.7 1.2L9.8 19z"/>',
  drohne: '<circle cx="5.5" cy="6.5" r="3"/><circle cx="18.5" cy="6.5" r="3"/><circle cx="5.5" cy="17.5" r="3"/><circle cx="18.5" cy="17.5" r="3"/><path d="m7.6 8.6 2.4 2m6.4-2-2.4 2m-6.4 4.8 2.4-2m6.4 2-2.4-2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1.2"/>',
  fern: '<path d="M8 8V4m8 4V4"/><rect x="3" y="8" width="18" height="12" rx="2.5"/><circle cx="8" cy="14" r="2"/><circle cx="16" cy="14" r="2"/>',
  kamera: '<path d="M4.5 7.5H8L9.5 5h5L16 7.5h3.5A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V9a1.5 1.5 0 0 1 1.5-1.5Z"/><circle cx="12" cy="13" r="3.5"/>',
  publikum: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  stift: '<path d="M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.5l3.5 3.5"/>',
  blatt: '<path d="M6 3.5h8l4.5 4.5v12.5H6zM14 3.5V8h4.5M9 12.5h6M9 16h6"/>',
  hoch: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  runter: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  pult: '<path d="M6 4v16M12 4v16M18 4v16M4 15h4M10 8h4M16 13h4"/>',
};
export function icon(k: string, size = 17, stroke = 1.8): Element {
  const t = document.createElement("template");
  t.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${Object.hasOwn(ICON, k) ? ICON[k] : ICON.ordner}</svg>`;
  return t.content.firstElementChild!;
}
const MAX = 99, kilo = (v: number) => `${v.toLocaleString("de", { maximumFractionDigits: 1 })} kg`;
const mouse = () => matchMedia("(hover: hover)").matches;

export interface PickerEvents {
  add(list: { part: Part; count: number }[]): void;
  /** Hinweis in der Fußzeile, solange nichts gewählt ist */
  hint(): string;
}

/** Statt hinzuzufügen genau ein Teil wählen, das andere ersetzt. `same`: gleiche Teile im Plan, die mit ersetzt werden können */
export interface Swap { title: string; name: string; same: number; go(part: Part, all: boolean): void }

export class Picker {
  private swap: Swap | null = null; private title = h("h1", {}, "Teil hinzufügen");
  private folder: string | null = null;
  private open = new Set<string>();
  private text = "";
  /** Auswahl bleibt beim Wechsel des Ordners und beim Suchen bestehen. Menge so, wie sie getippt wurde */
  private picked = new Map<string, string>();
  private input = h("input", { type: "search", autocomplete: "off", placeholder: "Teil suchen, z. B. Podest, HOFKON, VIO …", "aria-label": "Teil suchen" });
  private tree = h("nav", { className: "pk-tree", id: "pk-tree", "aria-label": "Ordner" });
  private list = h("div", { className: "pk-list" });
  private foot = h("div", { className: "pk-foot" });
  private fold = h("button", { type: "button", className: "pk-fold", "aria-expanded": false, "aria-controls": "pk-tree" });
  private seen: IntersectionObserver | null = null;
  private box: HTMLDialogElement; private lib: Library; private viewer: Viewer; private on: PickerEvents;

  constructor(box: HTMLDialogElement, lib: Library, viewer: Viewer, on: PickerEvents) {
    this.box = box; this.lib = lib; this.viewer = viewer; this.on = on;
    const search = h("div", { className: "pk-search" }, icon("suche", 14, 2), this.input);
    box.replaceChildren(h("header", {}, this.title, h("button", { type: "button", className: "pk-close", "aria-label": "Schließen", onclick: () => box.close() }, icon("zu", 16, 2))),
      h("div", { className: "pk-head" }, search, this.fold), this.tree, this.list, this.foot);
    this.input.oninput = () => { this.text = this.input.value; this.folders(false); this.rows(); };
    this.fold.onclick = () => this.folders(this.fold.getAttribute("aria-expanded") !== "true");
    box.addEventListener("keydown", (e) => { if (e.key === "Enter" && !(e.target as Element).closest("button")) { e.preventDefault(); this.add(); } });
    box.addEventListener("close", () => this.seen?.disconnect());
  }

  /** `folder` öffnet gleich diesen Ordner, sonst bleibt der zuletzt gewählte */
  show(folder?: string, swap: Swap | null = null) {
    this.swap = swap; this.title.textContent = swap?.title ?? "Teil hinzufügen"; this.box.setAttribute("aria-label", this.title.textContent); this.box.classList.toggle("one", !!swap);
    this.picked.clear(); this.text = this.input.value = "";
    if (folder) { this.folder = folder; this.open = new Set(folder.split("/").map((_, i, a) => a.slice(0, i + 1).join("/"))); }
    if (!this.box.open) this.box.showModal();
    this.folders(false); this.draw(); if (mouse()) this.input.focus(); else this.box.focus();
  }
  /** Neuer Library-Stand */
  refresh() { if (this.box.open) this.draw(true); }

  private get chosen() { return this.lib.entries.flatMap((e) => (e.part && this.picked.has(e.id) ? [{ part: e.part, count: Math.min(MAX, Math.max(1, parseInt(this.picked.get(e.id)!, 10) || 1)) }] : [])); }
  private add(all = false) { const l = this.chosen; if (!l.length) return; this.box.close(); if (this.swap) this.swap.go(l[0].part, all); else this.on.add(l); }
  private draw(keep = false) {
    const all = folders(this.lib.tree, this.lib.entries), find = (fs: Folder[]): Folder | undefined => { for (const f of fs) { const x = f.id === this.folder ? f : find(f.kids); if (x) return x; } return undefined; };
    const cur = this.folder === null ? undefined : find(all); if (!cur) this.folder = null;
    this.branches(all, cur?.name ?? "Alle Teile"); this.rows(keep); this.sum();
  }
  /** Handy: Ordnerbaum statt Liste */
  private folders(open: boolean) { this.box.classList.toggle("folders", open); this.fold.setAttribute("aria-expanded", String(open)); }

  private branches(all: Folder[], name: string) {
    const top = this.tree.scrollTop, had = this.tree.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    const row = (id: string | null, name: string, sign: string, count: number, kids: boolean) => {
      const on = this.folder === id, path = !on && id !== null && !!this.folder?.startsWith(`${id}/`), wide = id !== null && this.open.has(id);
      return h("div", { className: `pk-node${on ? " on" : path ? " path" : ""}${id === null ? " all" : ""}` },
        kids ? h("button", { type: "button", className: "pk-turn", "data-key": `auf:${id}`, "aria-expanded": wide, "aria-label": name, onclick: () => { if (wide) this.open.delete(id!); else this.open.add(id!); this.draw(true); } }, icon("pfeil", 14, 2.4)) : h("span", { className: "pk-turn" }),
        h("button", { type: "button", className: "pk-open", "data-key": `ordner:${id ?? ""}`, ...(on ? { "aria-current": "true" } : {}), onclick: () => { this.folder = id; if (id) this.open.add(id); this.draw(); this.folders(false); } }, sign && icon(sign), h("span", { className: "nm" }, name), h("span", { className: "ct" }, count)));
    };
    const level = (fs: Folder[]): HTMLElement => h("ul", {}, ...fs.map((f) => h("li", {}, row(f.id, f.name, f.icon, f.count, f.kids.length > 0), f.kids.length > 0 && this.open.has(f.id) && level(f.kids))));
    this.tree.replaceChildren(row(null, "Alle Teile", "alle", this.lib.entries.length, false), level(all)); this.tree.scrollTop = top;
    if (had) [...this.tree.querySelectorAll<HTMLElement>("[data-key]")].find((b) => b.dataset.key === had)?.focus();
    this.fold.replaceChildren(icon("ordner"), h("span", {}, "Ordner:"), h("b", {}, name), icon("pfeil", 14, 2.4));
  }

  private rows(keep = false) {
    const top = keep ? this.list.scrollTop : 0, rows = search(this.lib.entries, this.text, this.folder); this.seen?.disconnect();
    const note = this.lib.state === "laden" ? "Library wird geladen …" : this.lib.state === "fehlt" ? "Library nicht erreichbar. Es gibt nur die eingebauten Beispielteile." : "";
    if (!rows.length) {
      const more = this.folder !== null && this.text.trim() ? search(this.lib.entries, this.text, null).length : 0;
      this.list.replaceChildren(h("div", { className: "pk-none" }, h("p", {}, "Kein Teil gefunden."), more > 0 && h("button", { type: "button", onclick: () => { this.folder = null; this.draw(); } }, "In allen Ordnern suchen ", h("b", {}, more))));
      return;
    }
    const seen = this.seen = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { seen.unobserve(e.target); void this.picture(e.target as HTMLElement, rows[Number((e.target as HTMLElement).dataset.row)].part!); } }, { root: this.list, rootMargin: "200px" });
    const col = (c: string, t: string) => h("th", { className: c, scope: "col" }, t);
    this.list.replaceChildren(note && h("p", { className: "note info" }, note), h("table", {},
      h("thead", {}, h("tr", {}, h("th", { className: "c-pick", "aria-label": "Auswahl" }), col("c-view opt", "Ansicht"), col("", "Teil"), col("c-size r opt", "B × H × T in mm"), col("c-kg r opt", "Gewicht"), col("c-qty r", "Menge"))),
      h("tbody", {}, ...rows.map((e, i) => this.row(e, i)))));
    this.list.scrollTop = top;
    for (const t of this.list.querySelectorAll(".pk-thumb[data-row]")) seen.observe(t);
  }
  private row(e: Entry, i: number): HTMLElement {
    const p = e.part, size = p ? p.size.map((x) => Math.round(x)).join(" × ") : "", path = e.folder !== this.folder ? e.path.join(" › ") : "";
    const about = [e.maker && !e.name.includes(e.maker) && e.maker, e.no, p?.source === "beispiel" && "eingebaute Form", p?.source === "eigen" && "selbst angelegt"].filter(Boolean).join(" · ");
    const info = [h("b", {}, e.name), about && h("small", {}, about), path && h("small", {}, path), p ? h("small", { className: "pk-more" }, [size && `${size} mm`, e.kg && kilo(e.kg)].filter(Boolean).join(" · ")) : h("small", {}, "Maße fehlen in der Library, lässt sich noch nicht setzen")];
    if (!p) return h("tr", { className: "off" }, h("td"), h("td", { className: "opt" }, h("span", { className: "pk-thumb" })), h("td", {}, ...info), h("td", { className: "r opt" }, "–"), h("td", { className: "r opt" }, e.kg ? kilo(e.kg) : "–"), h("td"));
    const on = this.picked.has(e.id), box = h("input", { type: "checkbox", checked: on, "aria-label": e.name }), qty = h("input", { type: "text", inputMode: "numeric", className: "pk-qty", value: this.picked.get(e.id) ?? "", "aria-label": `Menge ${e.name}` });
    const set = (v: string | null) => { if (this.swap && v !== null && !this.picked.has(e.id)) { this.picked.clear(); for (const x of this.list.querySelectorAll("tr.on")) { x.classList.remove("on"); x.querySelector<HTMLInputElement>("input")!.checked = false; } } if (v === null) this.picked.delete(e.id); else this.picked.set(e.id, v); tr.classList.toggle("on", v !== null); box.checked = v !== null; if (qty !== document.activeElement || v === null) qty.value = v ?? ""; this.sum(); };
    const tr = h("tr", { className: on ? "on" : "", onclick: (ev: Event) => {
      if (ev.target === qty) return;
      const now = !this.picked.has(e.id); set(now ? "1" : null);
      // Klick auf die Zeile führt gleich zur Menge, das Kästchen behält die Tastatur
      if (now && !this.swap && ev.target !== box && mouse()) { qty.focus(); qty.select(); }
    } }, h("td", {}, box), h("td", { className: "opt" }, h("span", { className: "pk-thumb", "data-row": i, "aria-hidden": true })), h("td", {}, ...info),
      h("td", { className: "r opt" }, size), h("td", { className: "r opt" }, e.kg ? kilo(e.kg) : "–"), h("td", { className: "r" }, qty));
    qty.oninput = () => { qty.value = qty.value.replace(/\D/g, "").slice(0, 2); set(qty.value || null); };
    return tr;
  }
  private async picture(at: HTMLElement, p: Part) {
    const front = p.model && "view" in p.model ? await frontImage(this.lib.viewUrl(p.model.view), p) : null;
    const src = front?.src ?? (await thumb(`${this.lib.commit}:${p.id}${p.make ? JSON.stringify(p.make) : ""}`, p, (x) => this.viewer.object(x)));
    if (src) at.replaceChildren(h("img", { src, alt: "" }));
  }
  private sum() {
    if (this.swap) { const s = this.swap, one = this.chosen[0]; this.foot.replaceChildren(h("p", { className: "muted" }, one ? `${s.name} → ${one.part.name}` : `Wähle das neue Teil für „${s.name}“.`), s.same > 1 && h("button", { type: "button", id: "swap-all", disabled: !one, onclick: () => this.add(true) }, `Alle ${s.same} gleichen`) || "", h("button", { type: "button", className: "main", disabled: !one, onclick: () => this.add() }, "Ersetzen (Enter)")); return; }
    const l = this.chosen, n = l.reduce((s, x) => s + x.count, 0), kg = l.reduce((s, x) => s + (x.part.weightKg ?? 0) * x.count, 0), open = l.some((x) => !x.part.weightKg);
    this.foot.replaceChildren(...(n ? [h("span", { role: "status" }, h("b", {}, n), ` ausgewählt${kg ? ` · ${open ? "mindestens " : ""}${kilo(kg)}` : ""}`), h("button", { type: "button", onclick: () => { this.picked.clear(); this.draw(true); } }, "Auswahl leeren")] : [h("p", { className: "muted" }, this.on.hint())]),
      h("button", { type: "button", className: "main", disabled: !n, onclick: () => this.add() }, "Hinzufügen (Enter)"));
  }
}

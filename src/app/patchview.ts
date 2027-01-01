// Patchliste: füllt die Zeichenfläche statt der 3D-Ansicht. Die Rechnung steht in src/core/patch.ts
import { autoPatch, bare, fixtures, MAXU, patchCsv, setPatch, SIZE, spans, universes, withMode, type Fixture, type Mode, type Patch } from "../core/patch.ts";
import { activeItems, type Plan } from "../core/plan.ts";
import { h, type Child } from "./dom.ts";
import { fold } from "./bar.ts";

export interface PatchCtx { plan(): Plan; sel(): string[]; select(ids: string[]): void; edit(f: () => void): void; modes(): Map<string, Mode[]>; say(t: string): void; save(name: string, text: string): void; dialog(title: string, ...kids: Child[]): void }

export class PatchView {
  private box = h("section", { id: "patch", "aria-label": "Patch", hidden: true }); private c: PatchCtx;
  constructor(host: HTMLElement, c: PatchCtx) { this.c = c; host.append(this.box); }
  private get list() { const p = this.c.plan(); return fixtures(activeItems(p), p.parts); }

  show(on: boolean) {
    this.box.hidden = !on; if (!on) { this.box.replaceChildren(); return; }
    const list = this.list, held = document.activeElement as HTMLElement | null, key = held && this.box.contains(held) ? held.dataset.key : undefined, top = this.box.scrollTop;
    if (!list.length) { this.box.replaceChildren(h("p", { className: "muted" }, "Im Plan ist noch keine Lampe und kein Effektgerät. Setze sie in der 3D-Ansicht, dann erscheinen sie hier.")); return; }
    const uni = universes(list), bad = list.filter((f) => f.state === "bad").length, open = list.filter((f) => f.state === "open").length;
    this.box.replaceChildren(h("div", { className: "patch-sum" }, ...(uni.length ? uni.map((x) => h("span", { className: "tag" }, `Universum ${x.u}: ${x.used} von ${SIZE}`)) : [h("span", { className: "muted" }, "„Automatisch patchen“ vergibt Nummern, Modi und freie Adressen. Eingetragenes bleibt.")]),
      bad > 0 && h("span", { className: "tag open" }, `${bad} mit Fehler`), open > 0 && uni.length > 0 && h("span", { className: "tag open" }, `${open} unvollständig`)),
      h("div", { className: "patch-rows" }, h("div", { className: "patch-head", "aria-hidden": "true" }, ...["Nr.", "Gerät", "Modus", "Kanäle", "Universum", "Adresse"].map((t) => h("span", {}, t))), ...list.map((f) => this.row(f))));
    this.box.scrollTop = top; if (key) { const e = this.box.querySelector<HTMLInputElement>(`[data-key="${key}"]`); e?.focus({ preventScroll: true }); if (e?.tagName === "INPUT") e.select(); }
  }
  /** Gleiche Modelle in der Auswahl bekommen denselben Modus */
  private alike(f: Fixture) { const sel = this.c.sel(); return sel.includes(f.item.id) ? this.list.filter((o) => sel.includes(o.item.id) && o.part.id === f.part.id) : [f]; }
  private row(f: Fixture): HTMLElement {
    const id = f.item.id, on = this.c.sel().includes(id), p = f.patch, modes = this.c.modes().get(f.part.id) ?? [], set = (x: Patch, all = [f]) => this.c.edit(() => { for (const o of all) setPatch(o.item, x); });
    const num = (k: "no" | "n" | "u" | "a", label: string, max: number, all?: () => Fixture[]) => h("label", { className: `p-${k}` }, h("small", {}, label), h("input", { type: "number", inputMode: "numeric", min: "1", max: String(max), value: p[k] === undefined ? "" : String(p[k]), "data-key": `${k}:${id}`, "aria-label": `${label} ${f.part.name}`,
      onchange: (e: Event) => { const el = e.target as HTMLInputElement, v = el.valueAsNumber; if (el.value === "" || (Number.isInteger(v) && v >= 1 && v <= max)) set({ [k]: el.value === "" ? undefined : v }, all?.()); else { this.c.say(`${label}: ganze Zahl von 1 bis ${max.toLocaleString("de")}`); this.show(true); } } }));
    const now = modes.findIndex((m) => m.name === p.mode && m.n === p.n), known = modes.length > 0;
    const mode = h("label", { className: "p-mode" }, h("small", {}, "Modus"), known ? h("select", { "data-key": `mode:${id}`, "aria-label": `Modus ${f.part.name}`, onchange: (e: Event) => { const m = modes[Number((e.target as HTMLSelectElement).value)]; if (m) { const all = this.alike(f); this.c.edit(() => { for (const o of all) setPatch(o.item, withMode(o.patch, m)); }); } } },
      ...(now < 0 ? [h("option", { value: "", selected: true, disabled: true }, p.mode ?? (p.n ? "eigene Kanalzahl" : "wählen"))] : []), ...modes.map((m, k) => h("option", { value: String(k), selected: k === now }, m.name))) : h("span", { className: "muted" }, "ohne Modi"));
    const pick = (e: MouseEvent) => { const sel = this.c.sel(); this.c.select(e.shiftKey || e.ctrlKey || e.metaKey ? (on ? sel.filter((x) => x !== id) : [...sel, id]) : [id]); };
    // Weitere Adressbereiche des Modus, zum Beispiel für Pixel
    const more = (p.more ?? []).map((m, k) => h("div", { className: "p-more" }, h("span", {}, `Bereich ${k + 2}, ${m.n} ${m.n === 1 ? "Kanal" : "Kanäle"}`), ...([["u", "Universum", MAXU], ["a", "Adresse", SIZE]] as const).map(([x, label, max]) => h("label", {}, h("small", {}, label), h("input", { type: "number", inputMode: "numeric", min: "1", max: String(max), value: m[x] ? String(m[x]) : "", "data-key": `${x}${k}:${id}`, "aria-label": `${label} Bereich ${k + 2} ${f.part.name}`,
      onchange: (e: Event) => { const el = e.target as HTMLInputElement, v = el.value === "" ? 0 : el.valueAsNumber; if (Number.isInteger(v) && v >= 0 && v <= max) set({ more: p.more!.map((o, j) => (j === k ? { ...o, [x]: v } : o)) }); else { this.c.say(`${label}: ganze Zahl von 1 bis ${max.toLocaleString("de")}`); this.show(true); } } })))));
    return h("div", { className: `patch-row${on ? " on" : ""}${f.state === "bad" ? " bad" : ""}` }, num("no", p.id && p.id !== String(p.no ?? "") ? `Nr. (Pult: ${p.id})` : "Nr.", 99999), h("button", { className: "link p-name", "aria-pressed": on, "data-key": `name:${id}`, title: "Auswählen, Umschalt wählt dazu", onclick: pick }, f.part.name), mode,
      num("n", "Kanäle", SIZE, () => { const l = this.alike(f); return l; }), num("u", "Universum", MAXU), num("a", "Adresse", SIZE), ...more, f.text && f.state !== "open" ? h("p", { className: "p-text" }, f.text) : null);
  }
  /** Knöpfe unter der Liste */
  bar(): HTMLElement[] {
    const p = this.c.plan(), list = this.list, name = p.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Plan"; if (!list.length) return [];
    return [h("button", { className: "main", id: "patch-auto", title: "Ergänzt, was fehlt. Eingetragenes bleibt", onclick: () => { let open = 0; this.c.edit(() => { open = autoPatch(activeItems(p), p.parts, this.c.modes()); }); this.c.say(open ? `${open === 1 ? "Ein Gerät hat" : `${open} Geräte haben`} keine Kanalzahl. Bitte eintragen und noch einmal patchen` : "Gepatcht. Bitte prüfen, ob die Modi zu den Geräten passen"); } }, "Automatisch patchen"),
      fold("patch-more", "Mehr", "Adressen leeren, sichern, drucken", [h("button", { disabled: !list.some((f) => f.patch.a || f.patch.u || f.patch.more?.some((m) => m.a || m.u)), onclick: () => this.c.edit(() => { for (const f of list) setPatch(f.item, { u: undefined, a: undefined, more: bare(f.patch.more) }); }) }, "Adressen leeren"),
      h("button", { id: "patch-csv", title: "Öffnet sich in Excel", onclick: () => this.c.save(`${name} Patchliste.csv`, patchCsv(this.list)) }, "Als CSV sichern"), h("button", { id: "patch-print", onclick: () => this.print() }, "Drucken")])];
  }
  private print() {
    const p = this.c.plan(), list = this.list;
    this.c.dialog(`Patchliste ${p.name}`, h("div", { className: "row" }, h("button", { className: "main", onclick: () => print() }, "Drucken oder als PDF sichern")), h("table", { className: "patch-paper" }, h("thead", {}, h("tr", {}, ...["Nr.", "Gerät", "Modus", "Kanäle", "Adresse", "Hinweis"].map((t) => h("th", { scope: "col" }, t)))),
      h("tbody", {}, ...list.map(({ part, patch: x, text }) => h("tr", {}, h("td", {}, x.no ?? ""), h("td", {}, part.name), h("td", {}, x.mode ?? ""), h("td", {}, x.n ?? ""), h("td", {}, address(x)), h("td", {}, text))))));
  }
}
export const address = (p: Patch) => spans(p).map((s) => `${s.u}.${String(s.a).padStart(3, "0")}`).join(", ");

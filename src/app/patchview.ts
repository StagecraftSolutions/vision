// Patchliste in „Pläne“: je Zeile ein Gerät, gruppiert und gefiltert. Geändert wird in einem Fenster, einzeln oder für die Auswahl.
// Die Rechnung steht in src/core/patch.ts, Gruppen in src/core/patchgroups.ts
import { autoPatch, bare, fixtures, MAXU, patchCsv, patchRow, setPatch, SIZE, universes, withMode, type Fixture, type Mode, type Patch } from "../core/patch.ts";
import { address, BY, grouped, sift, type Filter, type GroupBy } from "../core/patchgroups.ts";
import { activeItems, type Plan } from "../core/plan.ts";
import { runs, type Runs } from "../core/runs.ts";
import { h, type Child } from "./dom.ts";
import { choice, fold } from "./bar.ts";
import { icon } from "./picker.ts";

export interface PatchCtx { plan(): Plan; sel(): string[]; select(ids: string[]): void; edit(f: () => void): void; modes(): Map<string, Mode[]>; say(t: string): void; save(name: string, data: BlobPart, type: string): void; dialog(title: string, ...kids: Child[]): void; close(): void; /** Gesperrt? Sagt es dann auch */ refused(): boolean; guarded(): boolean; /** öffnet den Patch als Dokument zum Drucken */ print(): void }
const STATE: Record<Fixture["state"], string> = { ok: "", same: "läuft gemeinsam", bad: "Fehler", open: "offen" };

export class PatchView {
  private box: HTMLElement; private c: PatchCtx; private by: GroupBy = "trasse"; private f: Filter = {}; private many = false;
  constructor(box: HTMLElement, c: PatchCtx) { this.box = box; this.c = c; }
  private get list() { const p = this.c.plan(); return fixtures(activeItems(p), p.parts); }
  private runs(): Runs { const p = this.c.plan(); return runs(activeItems(p), p.parts, p.runs); }
  /** Was gerade zu sehen ist, in der gezeigten Reihenfolge */
  private seen(r = this.runs()) { return grouped(sift(this.list, this.f, r), this.by, r).flatMap((g) => g.list); }

  show() {
    const list = this.list, r = this.runs(), held = document.activeElement as HTMLElement | null, key = held && this.box.contains(held) ? held.dataset.key : undefined, at = held instanceof HTMLInputElement && held.type === "search" ? held.selectionStart : null, top = this.box.scrollTop;
    if (!list.length) { this.box.replaceChildren(h("p", { className: "muted" }, "Im Plan ist noch keine Lampe und kein Effektgerät. Setze sie in der 3D-Ansicht, dann erscheinen sie hier.")); return; }
    if (this.f.run && !r.list.some((x) => x.id === this.f.run)) delete this.f.run; if (this.f.type && !list.some((x) => x.part.id === this.f.type)) delete this.f.type; const uni = universes(list); if (this.f.u && !uni.some((x) => x.u === this.f.u)) delete this.f.u;
    const now = sift(list, this.f, r), bad = list.filter((f) => f.state === "bad").length, open = list.filter((f) => f.state === "open").length, sel = new Set(this.c.sel()), picked = now.filter((f) => sel.has(f.item.id));
    const pick = (label: string, all: string, k: "run" | "type" | "u", opts: [string, string][]) => h("select", { "aria-label": label, "data-key": `f-${k}`, className: this.f[k] ? "on" : "", onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; this.f = { ...this.f, [k]: v ? (k === "u" ? +v : v) : undefined }; this.show(); } }, h("option", { value: "" }, all), ...opts.map(([v, t]) => h("option", { value: v, selected: String(this.f[k] ?? "") === v }, t)));
    const used = new Set(list.map((f) => r.of.get(f.item.id)?.id)), types = [...new Map(list.map((f) => [f.part.id, f.part.name]))].sort((a, b) => a[1].localeCompare(b[1], "de", { numeric: true })), some = Object.values(this.f).some(Boolean);
    this.box.replaceChildren(h("div", { className: "patch-top" },
      h("div", { className: "patch-by" }, h("span", { className: "muted" }, "Gruppieren"), choice("Gruppieren nach", BY.map(([value, text]) => ({ value, text })), this.by, (v) => { this.by = v; this.show(); })),
      h("div", { className: "patch-filter" }, h("input", { type: "search", placeholder: "Suchen", "aria-label": "Patch durchsuchen", "data-key": "f-text", value: this.f.text ?? "", oninput: (e: Event) => { this.f.text = (e.target as HTMLInputElement).value; this.show(); } }), pick("Trasse", "Alle Trassen", "run", r.list.filter((x) => used.has(x.id)).map((x) => [x.id, x.name])), pick("Lampentyp", "Alle Typen", "type", types), uni.length > 1 && pick("Universum", "Alle Universen", "u", uni.map((x) => [String(x.u), `Universum ${x.u}`]))),
      h("div", { className: "patch-sum" }, ...(uni.length ? uni.map((x) => h("span", { className: "tag" }, `Universum ${x.u}: ${x.used} von ${SIZE}`)) : [h("span", { className: "muted" }, "„Automatisch patchen“ vergibt Nummern, Modi und freie Adressen. Eingetragenes bleibt.")]),
        (bad > 0 || (open > 0 && uni.length > 0)) && h("button", { className: `tag open${this.f.open ? " on" : ""}`, "aria-pressed": !!this.f.open, title: "Nur diese zeigen", onclick: () => { this.f = { ...this.f, open: !this.f.open }; this.show(); } }, [bad ? `${bad} mit Fehler` : "", open ? `${open} unvollständig` : ""].filter(Boolean).join(", ")), some && h("button", { className: "link", onclick: () => { this.f = {}; this.show(); } }, `${now.length} von ${list.length}, alle zeigen`))),
      this.many ? h("div", { className: "patch-many" }, h("label", {}, h("input", { type: "checkbox", checked: !!now.length && picked.length === now.length, onchange: (e: Event) => this.c.select((e.target as HTMLInputElement).checked ? now.map((f) => f.item.id) : []) }), "Alle"), h("b", {}, `${picked.length} gewählt`), h("button", { className: "main", id: "patch-edit", disabled: !picked.length, onclick: () => this.change(this.seen(r).filter((f) => sel.has(f.item.id))) }, "Bearbeiten"), h("button", { onclick: () => { this.many = false; this.show(); } }, "Fertig")) : "",
      ...(now.length ? [] : [h("p", { className: "muted" }, "Dazu passt kein Gerät.")]), ...grouped(now, this.by, r).map((g) => this.group(g.name, g.key, g.list, g.used, r, sel)));
    this.box.scrollTop = top; if (key) { const e = this.box.querySelector<HTMLInputElement>(`[data-key="${CSS.escape(key)}"]`); e?.focus({ preventScroll: true }); if (at !== null) e?.setSelectionRange(at, at); }
  }
  private group(name: string, key: string, list: Fixture[], used: number, r: Runs, sel: Set<string>): HTMLElement {
    const ids = list.map((f) => f.item.id), on = ids.every((i) => sel.has(i)), run = this.by === "trasse" ? r.list.find((x) => x.id === key) : undefined, uni = this.by === "adresse" && key;
    const title = this.by === "nr" ? null : h("h2", {}, this.many && h("input", { type: "checkbox", checked: on, "aria-label": `Alle in ${name}`, onchange: () => this.c.select(on ? [...sel].filter((i) => !ids.includes(i)) : [...new Set([...sel, ...ids])]) }), h("span", {}, name), h("small", {}, `${list.length} ${list.length === 1 ? "Gerät" : "Geräte"}${used ? `, ${used} ${uni ? `von ${SIZE} ` : ""}Kanäle` : ""}${run?.ends ? `, ${(run.length / 1000).toLocaleString("de", { maximumFractionDigits: 2 })} m` : ""}`), run && !this.c.guarded() && h("button", { className: "patch-name", title: "Trasse umbenennen", "aria-label": `${name} umbenennen`, onclick: () => this.rename(run.ids[0] ?? run.id, name, !!run.own) }, icon("stift", 15)));
    return h("section", { className: "patch-group" }, title, h("ul", {}, ...list.map((f) => this.row(f, r, sel))));
  }
  private row(f: Fixture, r: Runs, sel: Set<string>): HTMLElement {
    const id = f.item.id, on = sel.has(id), p = f.patch, run = r.of.get(id)?.name ?? "", x = f.item.pos[0] / 1000, place = Math.abs(x) < 0.05 ? "Mitte" : `${Math.abs(x).toLocaleString("de", { maximumFractionDigits: 1 })} m ${x < 0 ? "links" : "rechts"}`, where = this.by === "trasse" ? place : run;
    const toggle = (e?: MouseEvent) => { const now = this.c.sel(), add = this.many || e?.shiftKey || e?.ctrlKey || e?.metaKey; this.c.select(add ? (on ? now.filter((i) => i !== id) : [...now, id]) : on && now.length === 1 ? [] : [id]); };
    return h("li", { className: `patch-row${on ? " on" : ""} ${f.state}`, onclick: (e: MouseEvent) => { if (!(e.target as Element).closest("button, input")) toggle(e); }, ondblclick: () => !this.many && this.change([f]) },
      this.many && h("input", { type: "checkbox", checked: on, "data-key": `c:${id}`, "aria-label": `${f.part.name} wählen`, onchange: () => toggle() }), h("b", { className: "p-no" }, p.no ?? "–"), h("span", { className: "p-name" }, f.part.name),
      h("span", { className: "p-mode" }, [p.mode, p.n ? (/\d\s*(Kan|ch)/i.test(p.mode ?? "") ? "" : `${p.n} Kan.`) : "Kanalzahl fehlt"].filter(Boolean).join(", ")), h("span", { className: "p-where", title: this.by === "trasse" ? "Lage von vorn gesehen" : "Trasse" }, where),
      h("b", { className: "p-addr" }, address(p, true) || "ohne Adresse"), h("span", { className: "p-state", title: f.text }, f.state === "open" && !p.n ? "" : STATE[f.state] && f.state !== "open" ? f.text : ""),
      !this.many && !this.c.guarded() && h("button", { className: "p-edit", "data-key": `e:${id}`, "aria-label": `${f.part.name}${p.no ? ` Nummer ${p.no}` : ""} bearbeiten`, title: "Bearbeiten", onclick: () => this.change([f]) }, icon("stift", 17)));
  }
  private rename(id: string, name: string, own: boolean) {
    if (this.c.refused()) return; const field = h("input", { value: name, maxLength: 100, "aria-label": "Name der Trasse" }), put = (v: string) => { const r = this.runs().of.get(id), ids = r ? r.ids : [id]; this.c.close(); this.c.edit(() => { const p = this.c.plan(), now = { ...p.runs }; for (const i of ids.length ? ids : [id]) delete now[i]; if (v.trim()) now[id] = v.trim(); if (Object.keys(now).length) p.runs = now; else delete p.runs; }); };
    this.c.dialog("Trasse umbenennen", h("form", { onsubmit: (e: Event) => { e.preventDefault(); put(field.value); } }, field, h("div", { className: "row" }, h("button", { className: "main" }, "Übernehmen"), own && h("button", { type: "button", onclick: () => put("") }, "Automatischer Name")))); field.select();
  }

  /** Fenster zum Ändern. Bei mehreren Geräten zählen Nummer und Adresse fortlaufend weiter */
  private change(list: Fixture[]) {
    if (!list.length || this.c.refused()) return; const one = list.length === 1 ? list[0] : null, p = one?.patch ?? {}, part = list.every((f) => f.part.id === list[0].part.id) ? list[0].part : null, modes = part ? this.c.modes().get(part.id) ?? [] : [], same = list.every((f) => f.patch.mode === list[0].patch.mode && f.patch.n === list[0].patch.n) ? list[0].patch : {};
    const num = (id: string, label: string, v: number | undefined, max: number, hint = "") => { const e = h("input", { id, type: "number", inputMode: "numeric", min: "1", max: String(max), value: v === undefined ? "" : String(v), placeholder: hint }); return { e, label: h("label", {}, h("span", {}, label), e), max, name: label }; };
    const no = num("p-no", one ? "Nummer" : "Nummern ab", p.no, 99999, one ? "" : "bleibt"), n = num("p-n", "Kanäle", same.n, SIZE, list.every((f) => f.patch.n === list[0].patch.n) ? "" : "verschieden"), u = num("p-u", "Universum", p.u, MAXU, one ? "" : "bleibt"), a = num("p-a", one ? "Adresse" : "Erste Adresse", p.a, SIZE, one ? "" : "bleibt");
    const more = (one?.patch.more ?? []).map((m, k) => ({ m, u: num(`p-u${k}`, `Bereich ${k + 2}, Universum`, m.u || undefined, MAXU), a: num(`p-a${k}`, `Adresse, ${m.n} Kanäle`, m.a || undefined, SIZE) }));
    const at = modes.findIndex((m) => m.name === same.mode && m.n === same.n), mode = modes.length ? h("select", { id: "p-mode", onchange: () => { const m = modes[+mode!.value]; if (m) n.e.value = String(m.n); } }, ...(at < 0 ? [h("option", { value: "", selected: true }, same.mode ?? (same.n ? "eigene Kanalzahl" : "wählen"))] : []), ...modes.map((m, k) => h("option", { value: String(k), selected: k === at }, `${m.name}, ${m.n} Kanäle`))) : null, note = h("p", { className: "note", hidden: true });
    const go = () => {
      const all = [no, n, u, a, ...more.flatMap((m) => [m.u, m.a])], val = (f: typeof no) => (f.e.value === "" ? undefined : f.e.valueAsNumber), wrong = all.find((f) => { const v = val(f); return f.e.validity.badInput || (v !== undefined && (!Number.isInteger(v) || v < 1 || v > f.max)); }); if (wrong) { note.textContent = `${wrong.name}: ganze Zahl von 1 bis ${wrong.max.toLocaleString("de")}`; note.hidden = false; wrong.e.focus(); return; }
      if (!one && (val(u) === undefined) !== (val(a) === undefined) && val(a) !== undefined) { note.textContent = "Zur ersten Adresse gehört ein Universum"; note.hidden = false; u.e.focus(); return; }
      const m = mode && mode.value !== "" ? modes[+mode.value] : undefined; this.c.close(); this.c.edit(() => {
        for (const f of list) { let x: Patch = {}; if (m && (m.name !== f.patch.mode || m.n !== f.patch.n)) x = withMode(f.patch, m); if (val(n) !== undefined && val(n) !== (x.n ?? f.patch.n)) { x.n = val(n); } else if (one && val(n) === undefined) x.n = undefined; setPatch(f.item, x); f.patch = f.item.patch ?? {}; }
        if (one) setPatch(one.item, { no: val(no), u: val(u), a: val(a), ...(more.length && one.item.patch?.more?.length === more.length ? { more: more.map((q) => ({ ...q.m, u: val(q.u) ?? 0, a: val(q.a) ?? 0 })) } : {}) }); else patchRow(list, { no: val(no), u: val(u), a: val(a) });
      });
    };
    this.c.dialog(one ? `${one.part.name}` : `${list.length} Geräte bearbeiten`, h("form", { className: "patch-form", onsubmit: (e: Event) => { e.preventDefault(); go(); } },
      one?.text ? h("p", { className: one.state === "bad" ? "note" : "muted" }, one.text) : !one && h("p", { className: "muted" }, `${part ? part.name : "Verschiedene Modelle"}. Nummern und Adressen zählen in der gezeigten Reihenfolge weiter.`), p.id && p.id !== String(p.no ?? "") ? h("p", { className: "muted" }, `Nummer am Pult: ${p.id}`) : "",
      h("div", { className: "patch-fields" }, no.label, mode && h("label", { className: "whole" }, h("span", {}, "Modus"), mode), n.label, u.label, a.label, ...more.flatMap((m) => [m.u.label, m.a.label])), note,
      h("div", { className: "row" }, h("button", { className: "main", id: "patch-ok" }, "Übernehmen"), list.some((f) => f.patch.a || f.patch.u) && h("button", { type: "button", onclick: () => { this.c.close(); this.c.edit(() => { for (const f of list) setPatch(f.item, { u: undefined, a: undefined, more: bare(f.patch.more) }); }); } }, one ? "Adresse leeren" : "Adressen leeren"))));
    (one ? a : no).e.select();
  }
  /** Knöpfe unter der Liste */
  bar(): HTMLElement[] {
    const p = this.c.plan(), list = this.list, name = p.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Plan"; if (!list.length) return []; const free = !this.c.guarded();
    return [...(free ? [h("button", { className: "main", id: "patch-auto", title: "Ergänzt, was fehlt. Eingetragenes bleibt", onclick: () => { let open = 0; this.c.edit(() => { open = autoPatch(activeItems(p), p.parts, this.c.modes()); }); this.c.say(open ? `${open === 1 ? "Ein Gerät hat" : `${open} Geräte haben`} keine Kanalzahl. Bitte eintragen und noch einmal patchen` : "Gepatcht. Bitte prüfen, ob die Modi zu den Geräten passen"); } }, "Automatisch patchen"), h("button", { id: "patch-many", "aria-pressed": this.many, onclick: () => { this.many = !this.many; if (!this.many) this.c.select([]); this.show(); } }, "Mehrere wählen")] : []),
      fold("patch-more", "Mehr", "Adressen leeren, sichern, drucken", [free && h("button", { disabled: !list.some((f) => f.patch.a || f.patch.u || f.patch.more?.some((m) => m.a || m.u)), onclick: () => this.c.edit(() => { for (const f of list) setPatch(f.item, { u: undefined, a: undefined, more: bare(f.patch.more) }); }) }, "Alle Adressen leeren"),
      h("button", { id: "patch-csv", title: "Öffnet sich in Excel", onclick: () => { const r = this.runs(); this.c.save(`${name} Patchliste.csv`, patchCsv(this.seen(r), (f) => r.of.get(f.item.id)?.name ?? ""), "text/csv"); } }, "Als CSV sichern"), h("button", { id: "patch-print", onclick: () => this.c.print() }, "Als PDF")])];
  }
}

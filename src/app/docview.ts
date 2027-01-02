// Dokumente in „Pläne“: Liste mit Vorlagen und Editor. Bedienung wie der Vorlageneditor in StageCraft: Baustein anklicken, daneben einstellen, auf der Seite ziehen.
// Gesetzt wird in src/core/docs.ts, das PDF entsteht in src/core/paper.ts
import { drop, PAPERS, resize, sheetOf, validLayout, widthOf, type About, type Block, type BlockType, type Doc, type Free, type Layout, type PatchColumn, type Zone } from "../core/docmodel.ts";
import { BLOCK_NAME, compose, PATCH_COLUMNS, source, type Composed, type Need, type Source, type Variable } from "../core/docs.ts";
import { fromTemplate, TEMPLATES, type Template } from "../core/doctemplates.ts";
import { bytes } from "../core/drill.ts";
import { jpeg, pdf, type Pic } from "../core/paper.ts";
import { BY } from "../core/patchgroups.ts";
import { LAYERS, newId, type Plan } from "../core/plan.ts";
import { h, type Child } from "./dom.ts";
import { draw, supply } from "./paperdraw.ts";
import { icon } from "./picker.ts";

export interface DocCtx { plan(): Plan; edit(f: () => void): void; say(t: string): void; save(name: string, data: BlobPart, type: string): void; dialog(title: string, ...kids: Child[]): void; close(): void; refused(): boolean; guarded(): boolean; /** Bild einer Ansicht, null solange Modelle laden */ paper(n: Need): Pic | null; loading(): boolean; redraw(): void; bar(): void; /** Legt ein PDF ins Projekt von StageCraft, null ohne Verbindung */ file(): ((name: string, doc: string, pdf: Uint8Array, crew: boolean) => Promise<{ crew: boolean | null }>) | null }
type Sel = { block: number } | { free: string } | null;
const OWN = "vision.dokumentvorlagen", round = (x: number) => Math.round(x * 2) / 2, uid = () => newId().slice(0, 8);
const clean = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim() || "Dokument";
const PALETTE: BlockType[] = ["text", "title", "table", "meta", "view", "stage", "patch", "runs", "material", "arrayDraw", "arrayTable", "arrayField", "arraySteps", "notes", "logo", "signature", "spacer", "pagebreak"];
const FRESH: Partial<Record<BlockType, Partial<Block>>> = { text: { text: "Eigener Text mit Variablen, zum Beispiel {Projekt}" }, title: { text: "Überschrift", size: "small" }, table: { head: true, cells: [["Spalte 1", "Spalte 2", "Spalte 3"], ["", "", ""], ["", "", ""]] }, meta: { rows: [{ label: "Kunde", value: "{Kunde}" }, { label: "Ort", value: "{Ort}" }] }, view: { side: "vorn", dims: true }, patch: { by: "trasse" }, spacer: { height: 6 }, logo: { height: 16 } };

export class DocView {
  private box: HTMLElement; private c: DocCtx; private open = ""; private sel: Sel = null; private editing = false; private pics = new Map<string, Pic>(); private stamp = ""; private queue: { n: Need; at: Element }[] = []; private busy = false; private src!: Source; private out!: Composed; private palette = false;
  constructor(box: HTMLElement, c: DocCtx) { this.box = box; this.c = c; }
  /** Zurück zur Liste */
  leave() { this.open = ""; this.sel = null; this.editing = false; this.palette = false; }
  /** Öffnet eine Vorlage oder ein Dokument des Plans */
  start(id: string) { this.leave(); this.open = id; this.box.scrollTop = 0; }
  get inside() { return !!this.open; }
  private own(): { id: string; name: string; layout: Layout }[] { try { const l = JSON.parse(localStorage.getItem(OWN) ?? "[]"); return Array.isArray(l) ? l.filter((d) => typeof d?.id === "string" && typeof d.name === "string" && validLayout(d.layout)) : []; } catch { return []; } }
  private keep(l: { id: string; name: string; layout: Layout }[]) { try { localStorage.setItem(OWN, JSON.stringify(l)); return true; } catch { this.c.say("Der Browser hat keinen Platz mehr für eigene Vorlagen"); return false; } }
  /** Das offene Dokument. Vorlagen sind nur geliehen, erst beim Bearbeiten liegt eine Kopie im Plan */
  private get doc(): Doc | null {
    const d = this.c.plan().docs?.find((x) => x.id === this.open); if (d) return d; const t = TEMPLATES.find((x) => `vorlage-${x.id}` === this.open); if (t) return fromTemplate(t, this.src); const o = this.own().find((x) => `eigen-${x.id}` === this.open); return o ? { id: this.open, name: o.name, layout: o.layout } : null;
  }
  private get mine() { return !!this.c.plan().docs?.some((d) => d.id === this.open); }

  show() {
    const plan = this.c.plan(), stamp = JSON.stringify([plan.items, plan.choices?.map((c) => c.active)]) + this.c.loading(); if (stamp !== this.stamp) { this.stamp = stamp; this.pics.clear(); } for (const k of [...this.pics.keys()]) if (/^(logo|frei):/.test(k)) this.pics.delete(k);
    this.src = source(plan); const logo = plan.about?.logo && jpeg(plan.about.logo); if (logo) for (const a of ["left", "center", "right"]) this.pics.set(`logo:${a}`, logo); this.queue = [];
    const held = document.activeElement as HTMLElement | null, key = held && this.box.contains(held) ? held.dataset.key : undefined, top = this.box.scrollTop, side = this.box.querySelector(".doc-side")?.scrollTop ?? 0, d = this.open ? this.doc : null;
    if (this.open && !d) this.leave(); if (this.c.guarded() || !this.mine) { this.editing = false; this.sel = null; }
    this.box.replaceChildren(...(d ? this.page(d) : this.list())); this.box.scrollTop = top; const s = this.box.querySelector(".doc-side"); if (s) s.scrollTop = side; if (key) this.box.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true }); this.work();
  }
  /** Zeichnet fehlende Bilder nacheinander, damit die Seite bedienbar bleibt */
  private work() {
    if (this.busy || this.c.loading()) return; this.busy = true;
    const next = () => { const q = this.queue.shift(); if (!q) { this.busy = false; return; } if (!this.box.isConnected || !q.at.isConnected) { next(); return; } const p = this.pics.get(q.n.key) ?? this.c.paper(q.n); if (p) { this.pics.set(q.n.key, p); supply(this.box, q.n.key, p); } requestAnimationFrame(next); }; requestAnimationFrame(next);
  }
  private supply(d: Doc, out: Composed) { for (const e of d.layout.free ?? []) if (e.type === "image" && e.text) { const p = jpeg(e.text); if (p) this.pics.set(`frei:${e.id}`, p); } return out; }
  private made(d: Doc): { name: string; pages: number; data: Uint8Array } | null {
    if (this.c.loading()) { this.c.say("Die 3D-Modelle laden noch, gleich noch einmal versuchen"); return null; }
    const out = this.supply(d, compose(d, this.src)); for (const n of out.needs) if (!this.pics.has(n.key)) { const p = this.c.paper(n); if (p) this.pics.set(n.key, p); }
    return { name: clean(`${this.c.plan().name} ${d.name}`), pages: out.sheets.length, data: bytes(pdf(out.sheets, this.pics, `${this.c.plan().name}, ${d.name}`)) };
  }
  private pdf(d: Doc) { const p = this.made(d); if (!p) return; this.c.save(`${p.name}.pdf`, p.data as BlobPart, "application/pdf"); this.c.say(`PDF mit ${p.pages} ${p.pages === 1 ? "Seite" : "Seiten"} gesichert`); }
  /** Legt das Dokument als PDF ins Projekt. Die Crew sieht es nur mit dem Haken */
  private hand(d: Doc) {
    const send = this.c.file(); if (!send) return; const crew = h("input", { type: "checkbox", checked: true, id: "file-crew" }), ok = h("button", { className: "main", id: "file-ok" }, "Ablegen"), note = h("p", { className: "muted", role: "status" });
    this.c.dialog("Ins Projekt legen", h("form", { className: "doc-hand", onsubmit: async (e: Event) => {
      e.preventDefault(); const p = this.made(d); if (!p) return; ok.disabled = true; note.textContent = "Wird abgelegt";
      try { const r = await send(p.name, d.name, p.data, crew.checked); this.c.close(); this.c.say(!crew.checked ? `„${d.name}“ liegt bei den Dateien des Projekts` : r.crew ? `„${d.name}“ liegt im Projekt, die Crew kann es abrufen` : `„${d.name}“ liegt im Projekt. Für die Freigabe an die Crew ist StageCraft noch zu alt`); } catch (x) { note.textContent = (x as Error).message; ok.disabled = false; }
    } }, h("p", {}, `„${d.name}“ kommt als PDF zu den Dateien des Projekts. Lag es dort schon, ersetzt der neue Stand den alten.`), h("label", { className: "doc-check" }, crew, "Für die Crew freigeben"),
      h("p", { className: "muted" }, "Freelancer finden es dann in ihrer Einladung nach der Zusage und über den Link für die Crew. Zurücknehmen geht jederzeit im Projekt unter „Dateien“."), note, h("div", { className: "row" }, ok)));
  }

  // ---------- Liste ----------
  private list(): Node[] {
    const plan = this.c.plan(), free = !this.c.guarded(), a = plan.about, own = this.own();
    const card = (d: Doc, text: string, id: string, ...more: Child[]) => {
      const out = this.supply(d, compose(d, this.src)), b = h("button", { className: "doc-card", "data-key": `d:${id}`, onclick: () => { this.start(id); this.c.redraw(); } }, h("span", { className: "doc-thumb" }, draw(out.sheets[0], this.pics, "")), h("b", {}, d.name), h("small", {}, `${text}${text ? ", " : ""}${out.sheets.length} ${out.sheets.length === 1 ? "Seite" : "Seiten"}`));
      for (const n of out.needs) if (!this.pics.has(n.key) && out.sheets[0].ops.some((o) => o.t === "img" && o.src === n.key)) this.queue.push({ n, at: b }); return h("li", {}, b, ...more);
    };
    const ready = TEMPLATES.filter((t) => !t.needs || t.needs(this.src)), facts = [a?.client, a?.place, this.src.vars.find((v) => v.name === "Zeitraum")?.value].filter(Boolean).join(", ");
    return [
      h("section", { className: "doc-about" }, h("div", {}, h("h2", {}, "Projektangaben"), h("p", { className: "muted" }, facts || "Kunde, Ort, Datum und Beschreibung stehen dann von selbst in jedem Dokument.")), free && h("button", { id: "doc-about", onclick: () => this.about() }, facts ? "Ändern" : "Eintragen")),
      ...(plan.docs?.length ? [h("h2", {}, "In diesem Plan"), h("ul", { className: "doc-cards" }, ...plan.docs.map((d) => card(d, "", d.id)))] : []),
      ...(own.length ? [h("h2", {}, "Eigene Vorlagen"), h("ul", { className: "doc-cards" }, ...own.map((o) => card({ id: `eigen-${o.id}`, name: o.name, layout: o.layout }, "", `eigen-${o.id}`)))] : []),
      h("h2", {}, "Vorlagen"), h("ul", { className: "doc-cards" }, ...ready.map((t: Template) => card(fromTemplate(t, this.src), t.text, `vorlage-${t.id}`))),
    ];
  }
  /** Angaben, die in allen Dokumenten stehen */
  about() {
    if (this.c.refused()) return; const a: About = structuredClone(this.c.plan().about ?? {}), line = (k: "client" | "place" | "address" | "date" | "until" | "author" | "contact", label: string, type = "text") => h("label", {}, h("span", {}, label), h("input", { type, value: a[k] ?? "", maxLength: 500, oninput: (e: Event) => { a[k] = (e.target as HTMLInputElement).value; } }));
    const own = h("div", { className: "doc-vars" }), vars = () => own.replaceChildren(...(a.more ?? []).map((m, i) => h("div", {}, h("input", { value: m.name, placeholder: "Name", "aria-label": "Name der Variable", maxLength: 60, oninput: (e: Event) => { m.name = (e.target as HTMLInputElement).value.replace(/[{}]/g, ""); } }), h("input", { value: m.value, placeholder: "Wert", "aria-label": "Wert", maxLength: 2000, oninput: (e: Event) => { m.value = (e.target as HTMLInputElement).value; } }), h("button", { type: "button", "aria-label": "Variable löschen", onclick: () => { a.more!.splice(i, 1); vars(); } }, icon("zu", 15)))), h("button", { type: "button", onclick: () => { (a.more ??= []).push({ name: "", value: "" }); vars(); own.querySelector<HTMLInputElement>("div:last-of-type input")?.focus(); } }, "Eigene Variable")); vars();
    const logo = h("div", { className: "row" }), mark = () => logo.replaceChildren(h("button", { type: "button", onclick: () => this.image(900, (d) => { a.logo = d; mark(); }) }, a.logo ? "Logo ersetzen" : "Logo laden"), ...(a.logo ? [h("img", { src: a.logo, alt: "Logo", className: "doc-logo" }), h("button", { type: "button", onclick: () => { delete a.logo; mark(); } }, "Entfernen")] : [])); mark();
    this.c.dialog("Projektangaben", h("form", { onsubmit: (e: Event) => { e.preventDefault(); this.c.close(); const more = a.more?.filter((m) => m.name.trim()), next = Object.fromEntries(Object.entries({ ...a, more: more?.length ? more : undefined }).filter(([, v]) => v)) as About; this.c.edit(() => { const p = this.c.plan(); if (Object.keys(next).length) p.about = next; else delete p.about; }); } },
      h("div", { className: "doc-form" }, line("client", "Kunde"), line("place", "Ort"), line("address", "Anschrift"), line("contact", "Ansprechpartner"), line("date", "Datum", "date"), line("until", "bis, falls mehrere Tage", "date"), line("author", "Erstellt von"), h("label", { className: "whole" }, h("span", {}, "Projektbeschreibung"), h("textarea", { rows: 6, maxLength: 20000, value: a.text ?? "", oninput: (e: Event) => { a.text = (e.target as HTMLTextAreaElement).value; } }))),
      h("h3", {}, "Logo"), logo, h("h3", {}, "Eigene Variablen"), h("p", { className: "muted" }, "In Texten und Tabellen als {Name} einsetzen."), own, h("p", { className: "muted" }, "Die Angaben liegen im Plan und gehen beim Weitergeben mit."), h("div", { className: "row" }, h("button", { className: "main", id: "about-ok" }, "Übernehmen"))));
  }
  /** Bild laden und als JPEG auf weißem Grund verkleinern */
  private image(most: number, done: (data: string) => void) {
    const f = h("input", { type: "file", accept: "image/*" }); f.onchange = async () => { const file = f.files?.[0]; if (!file) return; try { const b = await createImageBitmap(file), k = Math.min(1, most / Math.max(b.width, b.height)), c = h("canvas", { width: Math.max(1, Math.round(b.width * k)), height: Math.max(1, Math.round(b.height * k)) }), g = c.getContext("2d")!; g.fillStyle = "white"; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); done(c.toDataURL("image/jpeg", 0.9)); } catch { this.c.say("Dieses Bild lässt sich nicht lesen"); } }; f.click();
  }

  // ---------- Ein Dokument ----------
  private change(f: (d: Doc) => void) { this.c.edit(() => { const d = this.c.plan().docs?.find((x) => x.id === this.open); if (d) f(d); }); }
  private blocks(f: (b: Block[]) => Block[]) { this.change((d) => { d.layout.blocks = f(d.layout.blocks); }); }
  private set(i: number, x: Partial<Block>) { this.blocks((l) => l.map((b, k) => (k === i ? (Object.fromEntries(Object.entries({ ...b, ...x }).filter(([, v]) => v !== undefined)) as unknown as Block) : b))); }
  private setFree(id: string, x: Partial<Free>) { this.change((d) => { d.layout.free = d.layout.free?.map((e) => (e.id === id ? { ...e, ...x } : e)); }); }
  private pick(s: Sel) { this.sel = s; this.show(); }
  /** Legt das Dokument zum Bearbeiten in den Plan, falls es noch eine Vorlage ist */
  private adopt() {
    if (this.c.refused()) return; if (!this.mine) { const d = this.doc!; const id = newId(); this.c.edit(() => { const p = this.c.plan(), names = new Set(p.docs?.map((x) => x.name)); let name = d.name, k = 2; while (names.has(name)) name = `${d.name} ${k++}`; (p.docs ??= []).push({ id, name, layout: structuredClone(d.layout) }); }); this.open = id; }
    this.editing = true; this.c.redraw();
  }
  private page(d: Doc): Node[] {
    const out = (this.out = this.supply(d, compose(d, this.src))), [W] = sheetOf(d.layout.paper), edit = this.editing, name = edit ? h("input", { value: d.name, "aria-label": "Name des Dokuments", className: "doc-name", "data-key": "doc-name", maxLength: 100, onchange: (e: Event) => { const v = (e.target as HTMLInputElement).value.trim(); if (v) this.change((x) => { x.name = v; }); } }) : h("h2", { className: "doc-name" }, d.name);
    const sheets = h("div", { className: "doc-sheets" }, ...out.sheets.map((s, k) => { const e = h("div", { className: `doc-sheet${edit ? " edit" : ""}` }, draw(s, this.pics, `${d.name}, Seite ${k + 1}`)); e.style.aspectRatio = `${s.w} / ${s.h}`; e.style.maxWidth = `${Math.round(W * 4.2)}px`; if (edit) this.overlay(e, d, k); return e; }));
    for (const n of out.needs) if (!this.pics.has(n.key)) this.queue.push({ n, at: sheets });
    return [h("div", { className: "doc-head" }, h("button", { id: "doc-back", onclick: () => { this.leave(); this.c.redraw(); } }, "Alle Dokumente"), name, h("span", { className: "muted" }, `${PAPERS.find(([p]) => p === d.layout.paper)?.[1] ?? d.layout.paper}, ${out.sheets.length} ${out.sheets.length === 1 ? "Seite" : "Seiten"}`)),
      h("div", { className: `doc-body${edit ? " edit" : ""}` }, edit && this.panel(d), sheets)];
  }

  /** Anklickbare Bausteine und freie Elemente über der Seite */
  private overlay(host: HTMLElement, d: Doc, k: number) {
    const [W, H] = sheetOf(d.layout.paper), pc = (v: number, of: number) => `${(v / of) * 100}%`, mm = (e: PointerEvent, r: DOMRect): [number, number] => [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H], layer = h("div", { className: "doc-over", onpointerdown: (e: PointerEvent) => { if (e.target === layer) this.pick(null); } });
    for (const b of this.out.boxes[k]) {
      const on = this.sel && "block" in this.sel && this.sel.block === b.at, t = BLOCK_NAME[d.layout.blocks[b.at].type], e = h("button", { className: `doc-hit${on ? " on" : ""}`, title: t, "aria-label": `${t} bearbeiten`, "data-at": String(b.at), onclick: (ev: MouseEvent) => { if (!ev.detail) this.pick({ block: b.at }); } }, h("span", {}, t)); Object.assign(e.style, { left: pc(b.x - 0.8, W), top: pc(b.y - 0.8, H), width: pc(b.w + 1.6, W), height: pc(b.h + 1.6, H) }); layer.append(e);
      // Ziehen setzt den Baustein neben, über oder unter einen anderen. Ohne Bewegung ist es ein Klick
      e.onpointerdown = (ev) => {
        if (ev.button) return; const from = [ev.clientX, ev.clientY], touch = ev.pointerType === "touch"; let to: { at: number; zone: Zone; el: HTMLElement } | null = null, going = false; if (!touch) ev.preventDefault();
        const move = (m: PointerEvent) => { if (touch || (!going && Math.hypot(m.clientX - from[0], m.clientY - from[1]) < 6)) return; going = true; to?.el.removeAttribute("data-zone"); to = null; const el = document.elementsFromPoint(m.clientX, m.clientY).find((x) => x instanceof HTMLElement && x.dataset.at !== undefined) as HTMLElement | undefined; if (el && +el.dataset.at! !== b.at) { const r = el.getBoundingClientRect(), x = (m.clientX - r.left) / r.width, zone: Zone = x < 0.2 ? "left" : x > 0.8 ? "right" : m.clientY < r.top + r.height / 2 ? "top" : "bottom"; el.dataset.zone = zone; to = { at: +el.dataset.at!, zone, el }; } };
        const stop = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", stop); to?.el.removeAttribute("data-zone"); };
        const up = (m: PointerEvent) => { const t = to; stop(); if (!going && Math.hypot(m.clientX - from[0], m.clientY - from[1]) < 8) this.pick({ block: b.at }); else if (t) { this.sel = null; this.blocks((l) => drop(l, b.at, t.at, t.zone)); } };
        addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", stop);
      };
    }
    for (const f of d.layout.free ?? []) {
      if ((f.pages ?? "first") === "first" && k) continue; const on = this.sel && "free" in this.sel && this.sel.free === f.id, grip = h("i", { title: "Größe ziehen" }), e = h("button", { className: `doc-free${on ? " on" : ""}`, "aria-label": "Freies Element", onclick: (ev: MouseEvent) => { if (!ev.detail) this.pick({ free: f.id }); } }, grip), put = (x: Free) => Object.assign(e.style, { left: pc(Math.min(x.x, x.x + x.w) - 0.5, W), top: pc(Math.min(x.y, x.y + x.h) - 0.5, H), width: pc(Math.abs(x.w) + 1, W), height: pc(Math.abs(x.h) + 1, H) }); put(f); layer.append(e);
      e.onpointerdown = (ev) => {
        if (ev.button) return; ev.preventDefault(); ev.stopPropagation(); e.setPointerCapture(ev.pointerId); const size = ev.target === grip, r = host.getBoundingClientRect(), a = mm(ev, r); let next = f, moved = false;
        e.onpointermove = (m) => { const b = mm(m, r), dx = b[0] - a[0], dy = b[1] - a[1]; if (!moved && Math.hypot(dx, dy) < 1) return; moved = true; next = size ? { ...f, w: f.type === "line" && Math.abs(f.w + dx) < 2 ? 0 : Math.max(f.type === "line" ? 0 : 3, round(f.w + dx)), h: f.type === "line" && Math.abs(f.h + dy) < 2 ? 0 : Math.max(f.type === "line" ? 0 : 3, round(f.h + dy)) } : { ...f, x: Math.max(0, Math.min(W - f.w, round(f.x + dx))), y: Math.max(0, Math.min(H - f.h, round(f.y + dy))) }; put(next); };
        e.onpointerup = () => { e.onpointermove = e.onpointerup = null; this.sel = { free: f.id }; if (moved) this.setFree(f.id, { x: next.x, y: next.y, w: next.w, h: next.h }); else this.show(); };
      };
    }
    host.append(layer);
  }

  // ---------- Einstellungen ----------
  private panel(d: Doc): HTMLElement {
    const b = this.sel && "block" in this.sel ? d.layout.blocks[this.sel.block] : undefined, f = this.sel && "free" in this.sel ? d.layout.free?.find((x) => x.id === (this.sel as { free: string }).free) : undefined; if (!b && !f) this.sel = null;
    const top = (t: string, ...more: Child[]) => h("div", { className: "doc-top" }, h("h2", {}, t), ...more, h("button", { "aria-label": "Auswahl schließen", title: "Zurück zu allen Bausteinen", onclick: () => this.pick(null) }, icon("zu", 16)));
    if (b) { const i = (this.sel as { block: number }).block; return h("div", { className: "doc-side chosen" }, top(BLOCK_NAME[b.type], h("button", { "aria-label": "Baustein löschen", title: "Löschen", onclick: () => { this.sel = null; this.blocks((l) => l.filter((_, k) => k !== i)); } }, icon("weg", 16))), ...this.settings(b, i, d)); }
    if (f) return h("div", { className: "doc-side chosen" }, top({ text: "Freier Text", line: "Linie", box: "Rahmen", image: "Bild" }[f.type], h("button", { "aria-label": "Element löschen", title: "Löschen", onclick: () => { this.sel = null; this.change((x) => { x.layout.free = x.layout.free?.filter((e) => e.id !== f.id); if (!x.layout.free?.length) delete x.layout.free; }); } }, icon("weg", 16))), ...this.freeSettings(f));
    const l = d.layout, num = (k: "marginTop" | "marginRight" | "marginBottom" | "marginLeft" | "fontSize", label: string, max: number) => h("label", {}, h("span", {}, label), h("input", { type: "number", min: k === "fontSize" ? "5" : "0", max: String(max), step: k === "fontSize" ? "0.5" : "1", value: String(l[k]), "data-key": k, onchange: (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber; if (Number.isFinite(v)) this.change((x) => { x.layout[k] = Math.max(k === "fontSize" ? 5 : 0, Math.min(max, v)); }); } }));
    return h("div", { className: "doc-side" },
      h("details", { open: this.palette, ontoggle: (e: Event) => { this.palette = (e.target as HTMLDetailsElement).open; } }, h("summary", {}, "Baustein einfügen"), h("div", { className: "doc-add" }, ...PALETTE.filter((t) => this.src.arrays.length || !t.startsWith("array")).map((t) => h("button", { onclick: () => this.add(t) }, BLOCK_NAME[t]))), h("p", { className: "muted" }, "Frei auf der Seite:"), h("div", { className: "doc-add" }, ...([["text", "Text"], ["line", "Linie"], ["box", "Rahmen"], ["image", "Bild"]] as const).map(([t, n]) => h("button", { onclick: () => this.addFree(t) }, n)))),
      h("h2", {}, "Bausteine"), h("ul", { className: "doc-blocks" }, ...l.blocks.map((x, i) => h("li", { className: x.hidden ? "off" : "" }, h("button", { className: "link", "data-key": `b:${i}`, onclick: () => this.pick({ block: i }) }, BLOCK_NAME[x.type], ["text", "title"].includes(x.type) && h("small", {}, (x.text ?? "").replaceAll("**", "").slice(0, 60)), x.type === "view" && h("small", {}, { oben: "von oben", vorn: "von vorn", seite: "von der Seite", hinten: "von hinten", "3d": "Perspektive" }[x.side ?? "3d"])),
        h("button", { "aria-label": "Nach oben", title: "Nach oben", disabled: !i, onclick: () => this.blocks((q) => { const n = [...q]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; }) }, icon("hoch", 15)), h("button", { "aria-label": "Nach unten", title: "Nach unten", disabled: i === l.blocks.length - 1, onclick: () => this.blocks((q) => { const n = [...q]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; return n; }) }, icon("runter", 15)), h("button", { "aria-label": x.hidden ? "Einblenden" : "Ausblenden", title: x.hidden ? "Einblenden" : "Ausblenden", "aria-pressed": !!x.hidden, onclick: () => this.set(i, { hidden: x.hidden ? undefined : true }) }, icon(x.hidden ? "augezu" : "auge", 15))))),
      h("h2", {}, "Seite"), h("div", { className: "doc-form" }, h("label", { className: "whole" }, h("span", {}, "Format"), h("select", { "data-key": "paper", onchange: (e: Event) => this.change((x) => { x.layout.paper = (e.target as HTMLSelectElement).value; }) }, ...PAPERS.map(([v, t]) => h("option", { value: v, selected: v === l.paper }, t)))), num("marginTop", "Rand oben, mm", 90), num("marginBottom", "Rand unten, mm", 90), num("marginLeft", "Rand links, mm", 90), num("marginRight", "Rand rechts, mm", 90), num("fontSize", "Schrift, pt", 20), h("label", {}, h("span", {}, "Farbe"), h("input", { type: "color", value: l.color, onchange: (e: Event) => this.change((x) => { x.layout.color = (e.target as HTMLInputElement).value; }) }))),
      this.words("Fußzeile", l.footer ?? "", "footer", (v) => this.change((x) => { if (v) x.layout.footer = v; else delete x.layout.footer; }), 2), h("label", { className: "doc-check" }, h("input", { type: "checkbox", checked: !!l.pageNumbers, onchange: (e: Event) => this.change((x) => { x.layout.pageNumbers = (e.target as HTMLInputElement).checked; }) }), "Seitenzahlen"),
      h("h2", {}, "Dokument"), h("div", { className: "row" }, h("button", { onclick: () => this.about() }, "Projektangaben"), h("button", { onclick: () => { const o = this.own().filter((x) => x.name !== d.name), lay = structuredClone(d.layout); for (const x of lay.blocks) { delete x.run; delete x.array; } if (this.keep([...o, { id: uid(), name: d.name, layout: lay }])) this.c.say(`„${d.name}“ steht jetzt unter „Eigene Vorlagen“, in diesem Browser`); } }, "Als Vorlage merken"), h("button", { onclick: (e: Event) => { const b = e.target as HTMLButtonElement; if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Wirklich löschen?"; return; } const id = this.open; this.leave(); this.c.edit(() => { const p = this.c.plan(); p.docs = p.docs?.filter((x) => x.id !== id); if (!p.docs?.length) delete p.docs; }); this.c.redraw(); } }, "Löschen")));
  }
  private add(type: BlockType) { let at = 0; this.blocks((l) => { at = l.length; return [...l, { type, ...structuredClone(FRESH[type] ?? {}) }]; }); this.sel = { block: at }; this.show(); this.box.querySelector(".doc-hit.on")?.scrollIntoView({ block: "center" }); }
  private addFree(type: Free["type"]) {
    const put = (text: string, w: number, high: number) => { const id = uid(), l = this.doc!.layout; this.change((d) => { (d.layout.free ??= []).push({ id, type, x: l.marginLeft, y: l.marginTop, w, h: high, text, fontSize: l.fontSize, bold: false, align: "left", stroke: 0.3, pages: "first" }); }); this.pick({ free: id }); };
    if (type === "image") this.image(1600, (d) => { const p = jpeg(d); put(d, 50, p ? round(50 * p.h / p.w) : 35); }); else put(type === "text" ? "Freier Text" : "", type === "line" ? 60 : 50, type === "text" ? 10 : type === "line" ? 0 : 25);
  }
  /** Textfeld mit Fett und Variablen */
  private words(label: string, value: string, key: string, done: (v: string) => void, rows = 5): HTMLElement {
    const t = h("textarea", { rows, value, "aria-label": label, "data-key": key, onchange: () => { if (t.value !== value) done(t.value); } }), put = (s: string, back = 0) => { t.setRangeText(s, t.selectionStart, t.selectionEnd, "end"); t.selectionStart = t.selectionEnd -= back; done(t.value); };
    return h("div", { className: "doc-words" }, h("div", {}, h("span", {}, label), h("button", { type: "button", title: "Markierten Text fett setzen", onpointerdown: (e: Event) => e.preventDefault(), onclick: () => { const s = t.value.slice(t.selectionStart, t.selectionEnd); put(s ? `**${s}**` : "**fett**"); } }, h("b", {}, "F")), h("button", { type: "button", onpointerdown: (e: Event) => e.preventDefault(), onclick: () => this.variables((v) => put(`{${v.name}}`)) }, "Variable")), t);
  }
  /** Auswahl einer Variable mit dem Wert, den sie gerade hat */
  private variables(done: (v: Variable) => void) {
    const list = h("div", {}), all = this.src.vars, fillIn = (q: string) => { const l = all.filter((v) => `${v.name} ${v.label} ${v.group}`.toLowerCase().includes(q.toLowerCase())); list.replaceChildren(...[...new Set(l.map((v) => v.group))].flatMap((g) => [h("h3", {}, g), h("ul", { className: "doc-pick" }, ...l.filter((v) => v.group === g).map((v) => h("li", {}, h("button", { className: "link", onclick: () => { this.c.close(); done(v); } }, h("b", {}, v.name), h("span", { className: "muted" }, v.value.replaceAll("**", "").slice(0, 60) || v.label || "leer")))))])); };
    fillIn(""); this.c.dialog("Variable einsetzen", h("input", { type: "search", placeholder: "Suchen", "aria-label": "Variable suchen", oninput: (e: Event) => fillIn((e.target as HTMLInputElement).value) }), list);
  }
  private select<T extends string>(label: string, now: T, opts: [T, string][], done: (v: T) => void, key = label) { return h("label", {}, h("span", {}, label), h("select", { "data-key": key, onchange: (e: Event) => done((e.target as HTMLSelectElement).value as T) }, ...opts.map(([v, t]) => h("option", { value: v, selected: v === now }, t)))); }
  private number(label: string, v: number | undefined, max: number, done: (v: number | undefined) => void, hint = "0") { return h("label", {}, h("span", {}, label), h("input", { type: "number", min: "0", max: String(max), value: v === undefined ? "" : String(v), placeholder: hint, "data-key": label, onchange: (e: Event) => { const x = (e.target as HTMLInputElement).valueAsNumber; done(Number.isFinite(x) ? Math.max(0, Math.min(max, x)) || undefined : undefined); } })); }
  private check(label: string, on: boolean, done: (v: boolean) => void) { return h("label", { className: "doc-check whole" }, h("input", { type: "checkbox", checked: on, "data-key": label, onchange: (e: Event) => done((e.target as HTMLInputElement).checked) }), label); }

  private settings(b: Block, i: number, d: Doc): Child[] {
    const set = (x: Partial<Block>) => this.set(i, x), out: Child[] = [], form: Child[] = [], w = widthOf(d.layout.blocks, i), tall = ["view", "stage", "arrayDraw", "arrayField", "spacer", "logo"].includes(b.type);
    if (["text", "title", "notes", "signature", "view", "stage"].includes(b.type)) out.push(this.words({ notes: "Weitere Hinweise, je Zeile einer", view: "Bildunterschrift, leer für Ansicht und Maßstab", stage: "Bildunterschrift", signature: "Unter der Linie" }[b.type as string] ?? "Text", b.text ?? "", `t:${i}`, (v) => set({ text: v || undefined }), b.type === "text" ? 7 : 2));
    if (["text", "title", "meta", "table", "notes"].includes(b.type)) form.push(this.select("Größe", b.size ?? "normal", [["small", "Klein"], ["normal", "Normal"], ["large", "Groß"]], (v) => set({ size: v })));
    if (["text", "title", "logo"].includes(b.type)) form.push(this.select("Ausrichtung", b.align ?? "left", [["left", "Links"], ["center", "Mitte"], ["right", "Rechts"]], (v) => set({ align: v }))); if (b.type === "text") form.push(this.check("Alles fett", !!b.bold, (v) => set({ bold: v || undefined })));
    if (b.type === "view") form.push(this.select("Blick", b.side ?? "3d", [["oben", "Von oben"], ["vorn", "Von vorn"], ["seite", "Von der Seite"], ["hinten", "Von hinten"], ["3d", "Perspektive"]], (v) => set({ side: v })), this.select("Zeigt", b.part ?? "alles", [["alles", "Alles"], ["unten", "Ohne Dach und Hängendes"], ["oben", "Nur Dach und Hängendes"]], (v) => set({ part: v })), ...((b.side ?? "3d") === "3d" ? [] : [this.select("Lampen", b.marks ?? "", [["", "Ohne Beschriftung"], ["nr", "Mit Nummer"], ["adresse", "Mit DMX-Adresse"]], (v) => set({ marks: v || undefined })), this.check("Maße", !!b.dims, (v) => set({ dims: v || undefined })), this.check("Namen der Trassen", !!b.names, (v) => set({ names: v || undefined }))]));
    if (b.type === "patch") { const used = new Set(this.src.list.map((f) => this.src.runs.of.get(f.item.id)?.id)); form.push(this.select("Gruppieren", b.by ?? "trasse", BY, (v) => set({ by: v })), this.select("Trasse", b.run ?? "", [["", "Alle"], ...this.src.runs.list.filter((r) => used.has(r.id)).map((r): [string, string] => [r.id, r.name])], (v) => set({ run: v || undefined })));
      const now = new Set<PatchColumn>(b.columns ?? ["nr", "name", "mode", "n", "from", "to", (b.by ?? "trasse") === "trasse" ? "pos" : "run"]); out.push(h("fieldset", { className: "doc-cols" }, h("legend", {}, "Spalten"), ...PATCH_COLUMNS.map(([k, t]) => h("label", {}, h("input", { type: "checkbox", checked: now.has(k), "data-key": `s:${k}`, onchange: () => { if (now.has(k)) now.delete(k); else now.add(k); set({ columns: PATCH_COLUMNS.map(([x]) => x).filter((x) => now.has(x)) }); } }), t)))); }
    if (b.type === "material") form.push(this.select("Ebene", b.layer ?? "", [["", "Alle"], ...Object.entries(LAYERS)] as [string, string][], (v) => set({ layer: v || undefined })));
    if (b.type.startsWith("array") && this.src.arrays.length > 1) form.push(this.select("Line-Array", this.src.arrays.find((a) => a.ids.includes(b.array ?? ""))?.a.frame.id ?? this.src.arrays[0].a.frame.id, this.src.arrays.map((a) => [a.a.frame.id, a.name]), (v) => set({ array: v })));
    if (b.type === "meta") { const rows = b.rows ?? []; out.push(h("div", { className: "doc-rows" }, ...rows.flatMap((r, k) => [h("input", { value: r.label, placeholder: "Bezeichnung", "aria-label": `Bezeichnung ${k + 1}`, "data-key": `m:${k}:a`, onchange: (e: Event) => set({ rows: rows.map((x, j) => (j === k ? { ...x, label: (e.target as HTMLInputElement).value } : x)) }) }), h("input", { value: r.value, placeholder: "Wert oder {Variable}", "aria-label": `Wert ${k + 1}`, "data-key": `m:${k}:b`, onchange: (e: Event) => set({ rows: rows.map((x, j) => (j === k ? { ...x, value: (e.target as HTMLInputElement).value } : x)) }) }), h("button", { "aria-label": "Zeile löschen", onclick: () => set({ rows: rows.filter((_, j) => j !== k) }) }, icon("zu", 15))])), h("div", { className: "row" }, h("button", { onclick: () => set({ rows: [...rows, { label: "", value: "" }] }) }, "Zeile dazu"), h("button", { onclick: () => this.variables((v) => set({ rows: [...rows, { label: v.name, value: `{${v.name}}` }] })) }, "Variable dazu")), h("p", { className: "muted" }, "Zeilen ohne Wert erscheinen nicht.")); }
    if (b.type === "table") out.push(...this.cells(b, set));
    form.push(b.type === "pagebreak" ? null : this.select("Breite", String(w), [...new Set([100, 80, 75, 66, 60, 50, 40, 36, 33, 25, w])].sort((x, y) => y - x).map((x) => [String(x), x === 100 ? "Ganze Zeile" : `${x} %`]), (v) => this.blocks((l) => resize(l, i, +v))), tall && this.number("Höhe, mm", b.height, 500, (v) => set({ height: v }), "von selbst"), b.type !== "pagebreak" && b.type !== "spacer" && this.number("Abstand oben, mm", b.spaceTop, 200, (v) => set({ spaceTop: v })));
    return [...out, h("div", { className: "doc-form" }, ...form), b.type === "pagebreak" ? h("p", { className: "muted" }, "Was danach kommt, beginnt auf einer neuen Seite.") : null];
  }
  private cells(b: Block, set: (x: Partial<Block>) => void): Child[] {
    const c = b.cells ?? [[""]], n = Math.max(1, ...c.map((r) => r.length)), full = c.map((r) => Array.from({ length: n }, (_, k) => r[k] ?? "")); let at: [number, number] = [b.head ? 1 : 0, 0];
    const grid = h("div", { className: "doc-cells" }, ...full.flatMap((r, y) => r.map((v, x) => h("input", { value: v, className: b.head && !y ? "head" : "", "aria-label": `Zeile ${y + 1}, Spalte ${x + 1}`, "data-key": `z:${y}:${x}`, onfocus: () => { at = [y, x]; }, onchange: (e: Event) => set({ cells: full.map((q, j) => (j === y ? q.map((o, k) => (k === x ? (e.target as HTMLInputElement).value : o)) : q)) }) })))); grid.style.gridTemplateColumns = `repeat(${n}, minmax(74px, 1fr))`;
    return [grid, h("div", { className: "row" }, h("button", { onclick: () => set({ cells: [...full, Array<string>(n).fill("")] }) }, "Zeile dazu"), h("button", { disabled: n >= 12, onclick: () => set({ cells: full.map((r) => [...r, ""]) }) }, "Spalte dazu"), h("button", { disabled: full.length < 2, onclick: () => set({ cells: full.filter((_, y) => y !== Math.min(at[0], full.length - 1)) }) }, "Zeile weg"), h("button", { disabled: n < 2, onclick: () => set({ cells: full.map((r) => r.filter((_, x) => x !== at[1])) }) }, "Spalte weg"), h("button", { onclick: () => this.variables((v) => set({ cells: full.map((r, y) => r.map((o, x) => (y === Math.min(at[0], full.length - 1) && x === at[1] ? `${o}{${v.name}}` : o))) })) }, "Variable")), h("div", { className: "doc-form" }, this.check("Erste Zeile ist der Kopf", !!b.head, (v) => set({ head: v || undefined })))];
  }
  private freeSettings(f: Free): Child[] {
    const set = (x: Partial<Free>) => this.setFree(f.id, x), num = (k: "x" | "y" | "w" | "h", label: string) => h("label", {}, h("span", {}, label), h("input", { type: "number", step: "0.5", value: String(f[k]), "data-key": `g:${k}`, onchange: (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber; if (Number.isFinite(v)) set({ [k]: Math.max(0, Math.min(1000, v)) }); } }));
    return [f.type === "text" ? this.words("Text", f.text, `ft:${f.id}`, (v) => set({ text: v }), 4) : null, f.type === "image" ? h("div", { className: "row" }, h("button", { onclick: () => this.image(1600, (d) => set({ text: d })) }, "Bild ersetzen")) : null,
      h("div", { className: "doc-form" }, num("x", "Von links, mm"), num("y", "Von oben, mm"), num("w", "Breite, mm"), num("h", "Höhe, mm"), ...(f.type === "text" ? [this.number("Schrift, pt", f.fontSize, 100, (v) => set({ fontSize: v ?? 9 })), this.select("Ausrichtung", f.align, [["left", "Links"], ["center", "Mitte"], ["right", "Rechts"]], (v) => set({ align: v })), this.check("Fett", f.bold, (v) => set({ bold: v }))] : []), ...(f.type === "line" || f.type === "box" ? [h("label", {}, h("span", {}, "Linie, mm"), h("input", { type: "number", min: "0.1", max: "10", step: "0.1", value: String(f.stroke), onchange: (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber; if (v > 0 && v <= 10) set({ stroke: v }); } }))] : []), this.select("Seiten", f.pages ?? "first", [["first", "Nur erste"], ["all", "Alle"]], (v) => set({ pages: v })))];
  }
  /** Knöpfe unter der Seite */
  bar(): HTMLElement[] {
    const d = this.open ? this.doc : null; if (!d) return []; const own = this.open.startsWith("eigen-");
    return [h("button", { className: "main", id: "doc-pdf", onclick: () => this.pdf(this.doc!) }, "PDF sichern"), ...(this.c.file() ? [h("button", { id: "doc-file", title: "Als PDF zu den Dateien des Projekts, auch für die Crew", onclick: () => this.hand(this.doc!) }, "Ins Projekt")] : []), ...(this.c.guarded() ? [] : this.editing ? [h("button", { id: "doc-done", onclick: () => { this.editing = false; this.sel = null; this.c.redraw(); } }, "Fertig")] : [h("button", { id: "doc-edit", onclick: () => this.adopt() }, this.mine ? "Bearbeiten" : "Anpassen")]), ...(own ? [h("button", { onclick: () => { if (this.keep(this.own().filter((x) => `eigen-${x.id}` !== this.open))) { this.leave(); this.c.redraw(); } } }, "Vorlage löschen")] : [])];
  }
}

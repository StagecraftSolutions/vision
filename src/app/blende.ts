// Angaben zur 2D-Ansicht einer Rackblende: Steckerauswahl links, ausgewählte Elemente rechts. Gilt für eigene Blenden, fertige Steckerfelder und den Beschriftungsstreifen.
import { bytes, drillPdf, dxf, type Cut } from "../core/drill.ts";
import { freeSpot, FRONT, HE, issues, room, socket, spread, type Cutout } from "../core/make.ts";
import { FONTS, GROUPS, newStrip, pitchOf, resize, type Connector, type Connectors, type Strip, type Text } from "../core/panel.ts";
import { h, type Child } from "./dom.ts";
import { engraver, ready } from "./engraving.ts";
import { type Flat, type Sheet } from "./flat.ts";
import { glyph } from "./front.ts";
import { allowed, type Blende } from "./plugs.ts";
import { fold, gap, tool } from "./bar.ts";
import { icon } from "./picker.ts";

const r1 = (x: number) => Math.round(x * 10) / 10, title = (c: Connector) => c.art || c.n;
const later = (f: () => void) => setTimeout(f);
const field = (label: string, value: number, min: number, max: number, set: (v: number) => void, step = 0.5) => h("label", {}, label, h("input", { type: "number", "data-key": label, value: String(Math.round(value * 100) / 100), min: String(min), max: String(max), step: String(step), onchange: (e: Event) => { const i = e.target as HTMLInputElement, v = i.valueAsNumber; if (Number.isFinite(v)) later(() => set(Math.min(max, Math.max(min, v)))); else i.value = String(value); } }));
const choice = (label: string, id: string, options: [string, string][], now: string, set: (v: string) => void) => h("div", { className: "choice" }, h("label", {}, label, h("select", { id, onchange: (e: Event) => set((e.target as HTMLSelectElement).value) }, ...options.map(([v, t]) => h("option", { value: v, selected: v === now }, t)))));
const picture = (key: string, c: Connector) => { const box = h("span", { className: "sign" }); void glyph(key, c).then((i) => { if (i) box.append(h("img", { src: i.src, alt: "" })); }); return box; };
/** Stecker dieser Art, die in die Löcher passen. Ohne Löcher: in irgendeines der Blende */
const byType = (l: Connectors, type: string, sheet: Sheet, holes: Cutout[] = []) => Object.entries(l.connectors).filter(([, c]) => c.type === type && (sheet.ok ? (holes.length ? holes.every((o) => sheet.ok!(c, o)) : sheet.m.cutouts.some((o) => sheet.ok!(c, o))) : allowed(c, sheet.fixed)));

/** Setzt diesen Stecker: auf die ausgewählten Löcher, sonst neu auf die Blende */
function place(flat: Flat, key: string) {
  const { m, fixed, change, ok } = flat.sheet!, c = flat.cons!.connectors[key], s = socket(key, c), on = m.cutouts.filter((o) => flat.pick.has(o.id));
  if (fixed) {
    const list = on.length ? on : m.cutouts.filter((o) => !o.con && (!ok || ok(c, o))).slice(0, 1); if (!list.length) return;
    const last = m.cutouts.indexOf(list.at(-1)!); change({ ...m, cutouts: m.cutouts.map((o) => (list.includes(o) ? { ...o, con: key, name: s.name } : o)) });
    if (on.length < 2) flat.choose([m.cutouts[Math.min(last + 1, m.cutouts.length - 1)].id]); return;   // weiter zum nächsten Loch
  }
  const o = { id: crypto.randomUUID(), label: "", ...s }, [x, y] = freeSpot(m, o); change({ ...m, cutouts: [...m.cutouts, { ...o, x, y }] }); flat.choose([o.id]);
}
/** Steckerauswahl für die linke Spalte */
export function palette(flat: Flat): Child[] {
  const sheet = flat.sheet!, { fixed, strip } = sheet, l = flat.cons, holes = fixed ? sheet.m.cutouts.filter((o) => flat.pick.has(o.id)) : []; if (strip || (sheet.plates && !sheet.m.cutouts.length)) return [];
  if (!l) return [h("h2", {}, "Stecker"), h("p", { className: "muted" }, "Die Stecker kommen aus der Library und werden geladen.")];
  const out: Child[] = [h("h2", {}, "Stecker"), h("p", { className: "muted" }, fixed ? "Loch auswählen, dann Stecker anklicken. Mit Umschalt oder einem Rahmen gehen mehrere Löcher zugleich." : "Klick setzt den Stecker auf die nächste freie Stelle.")];
  for (const [name, re] of GROUPS) {
    const types = Object.entries(l.types).filter(([t]) => re.test(t) && byType(l, t, sheet, holes).length); if (!types.length) continue;
    out.push(h("h3", {}, name), h("div", { className: "signs" }, ...types.map(([t, d]) => { const list = byType(l, t, sheet, holes), key = list.some(([k]) => k === d.def) ? d.def : list[0][0]; return h("button", { title: d.n, "data-type": t, onclick: () => place(flat, key) }, picture(key, l.connectors[key]), h("small", {}, d.s)); })));
  }
  return out;
}

/** Auswahl auf der Blende: Stecker, Ausschnitt oder Text */
export function picked(flat: Flat): Child[] {
  const sheet = flat.sheet!, { m, fixed, strip, change } = sheet, out: Child[] = []; if (strip) return [];
  const cuts = m.cutouts.filter((c) => flat.pick.has(c.id)), texts = fixed ? [] : (m.texts ?? []).filter((t) => flat.pick.has(t.id)), count = cuts.length + texts.length, H = m.he * HE; if (!count) return [];
  const set = (f: (c: Cutout) => Cutout, g: (t: Text) => Text = (t) => t) => change({ ...m, cutouts: m.cutouts.map((c) => (cuts.includes(c) ? f(c) : c)), ...(m.texts ? { texts: m.texts.map((t) => (texts.includes(t) ? g(t) : t)) } : {}) });
  const both = (o: Partial<{ x: number; y: number }>) => set((c) => ({ ...c, ...o }), (t) => ({ ...t, ...o })), one = count === 1 ? cuts[0] ?? texts[0] : null, cons = flat.cons, plugs = cuts.filter((c) => c.con), key = plugs[0]?.con, con = key ? cons?.connectors[key] : undefined;
  const kind = (c: Cutout) => c.name ?? (c.type === "d" ? (fixed ? "Freies Loch" : "D-Loch") : c.type === "rund" ? "Rundes Loch" : "Eckiger Ausschnitt");
  out.push(h("h2", {}, count > 1 ? `${count} Elemente ausgewählt` : cuts[0] ? (con ? title(con) : kind(cuts[0])) : "Text"));
  if (cons && con && plugs.length === cuts.length && !texts.length) {
    const types = Object.entries(cons.types).filter(([t]) => t !== "open" && byType(cons, t, sheet, fixed ? cuts : []).length), swap = (k: string) => { const s = socket(k, cons.connectors[k]); set((o) => { const { cut, ...full } = o, { mount, ...front } = full, c = cons.connectors[k].mount ? front : full; return fixed ? { ...c, con: k, name: s.name } : { ...c, ...s }; }); };
    out.push(choice("Steckertyp", "con-type", types.map(([t, d]) => [t, d.n]), con.type, (t) => { const l = byType(cons, t, sheet, fixed ? cuts : []), d = cons.types[t].def; swap(l.some(([k]) => k === d) ? d : l[0][0]); }));
    const same = byType(cons, con.type, sheet, fixed ? cuts : []); if (same.length > 1) out.push(choice("Produkt", "con-art", same.map(([k, c]) => [k, title(c)]), key!, swap));
    if (con.type !== "blank" && !con.mount && !(sheet.ok && cuts.some((c) => c.type !== "d"))) out.push(choice("Einbau", "con-mount", [["vorn", "Flansch vorn auf der Blende"], ["hinten", "Flansch hinter der Blende"]], plugs[0].mount ?? "vorn", (v) => set((c) => { const { mount, ...r } = c; return v === "hinten" ? { ...r, mount: "hinten" } : r; })));
  }
  if (cuts.length && !texts.length) out.push(h("div", { className: "choice" }, h("label", {}, "Beschriftung", h("input", { value: one ? cuts[0].label : "", "data-key": "Beschriftung", placeholder: count > 1 ? "für alle, # zählt hoch, z. B. Mic #" : "z. B. Mic 1", onchange: (e: Event) => {
    const v = (e.target as HTMLInputElement).value.trim(); later(() => { let n = 0; const order = [...cuts].sort((a, b) => a.y - b.y || a.x - b.x), text = new Map(order.map((c) => [c, v.replaceAll("#", () => String(n + 1)) + (n++, "")])); set((c) => ({ ...c, label: text.get(c)! })); });
  } }))));
  if (texts.length === 1 && one) {
    const t = texts[0], put = (o: Partial<Text>) => set((c) => c, (x) => { const n = { ...x, ...o }; for (const k of ["b", "al"] as const) if (!n[k]) delete n[k]; return n; }), area = h("textarea", { rows: 2, value: t.s, "data-key": "Text", maxLength: 400, "aria-label": "Text", onchange: () => { const v = area.value.replace(/\r/g, ""); later(() => put({ s: v })); } });
    out.push(h("div", { className: "choice" }, h("label", {}, "Text, Enter beginnt eine neue Zeile", area)), choice("Schrift", "text-font", Object.entries(FONTS).map(([k, f]) => [k, f.name]), t.font, (font) => put({ font, ...(FONTS[font].weights.length < 2 ? { b: undefined } : {}) })),
      h("div", { className: "row" }, h("label", {}, h("input", { type: "checkbox", checked: !!t.b, disabled: FONTS[t.font]?.weights.length === 1, onchange: (e: Event) => put({ b: (e.target as HTMLInputElement).checked || undefined }) }), "Fett"), t.s.includes("\n") && h("span", { className: "chips" }, ...([["l", "links"], ["", "mittig"], ["r", "rechts"]] as const).map(([v, n]) => h("button", { className: (t.al ?? "") === v ? "on" : "", "aria-pressed": (t.al ?? "") === v, onclick: () => put({ al: v || undefined }) }, n)))));
    out.push(h("div", { className: "grid3" }, field("Buchstaben mm", t.h, 1, 40, (v) => put({ h: r1(v) })), field("von links", t.x, 0, FRONT, (x) => both({ x })), field("von oben", t.y, 0, H, (y) => both({ y }))), h("p", { className: "muted" }, "Höhe der Großbuchstaben. Zum Gravieren mindestens 2,5 mm, für den Laser 1,5 mm."));
  } else if (!fixed && one) { const c = cuts[0]; out.push(h("div", { className: "grid3" }, field("von links", c.x, room(c)[0] / 2, FRONT, (x) => both({ x })), field("von oben", c.y, 0, H, (y) => both({ y })), c.type === "rund" && field("Ø", c.w, 1, 400, (v) => set((o) => ({ ...o, w: v, h: v }))), c.type === "eckig" && field("Breite", c.w, 1, 450, (w) => set((o) => ({ ...o, w }))), c.type === "eckig" && field("Höhe", c.h, 1, 800, (v) => set((o) => ({ ...o, h: v }))))); }
  if (fixed) { if (plugs.length) out.push(h("div", { className: "row" }, h("button", { title: "Entf", onclick: () => flat.remove() }, "Stecker herausnehmen"))); return out; }
  const copy = () => {
    const ids: string[] = [], next: Blende = { ...m, cutouts: [...m.cutouts], ...(m.texts ? { texts: [...m.texts] } : {}) };
    for (const c of cuts) { const [x, y] = freeSpot(next, c), n = { ...c, id: crypto.randomUUID(), x, y: cuts.length > 1 ? c.y : y }; next.cutouts.push(n); ids.push(n.id); }
    for (const t of texts) { const [w] = engraver.size(t), n = { ...t, id: crypto.randomUUID(), x: r1(Math.min(FRONT - w / 2, t.x + w + 5)) }; next.texts!.push(n); ids.push(n.id); }
    change(next); flat.choose(ids);
  };
  out.push(h("div", { className: "row" }, h("button", { onclick: () => both({ x: FRONT / 2 }), disabled: count > 1 }, "Seitlich mittig"), h("button", { onclick: () => both({ y: Math.round(H * 50) / 100 }) }, "Auf halbe Höhe"),
    cuts.length > 0 && h("button", { onclick: () => addTexts(flat, cuts) }, count > 1 ? "Texte darüber" : "Text darüber"), h("button", { onclick: copy }, "Kopieren"), h("button", { title: "Entf", onclick: () => flat.remove() }, "Löschen")));
  return out;
}
/** Text über jeden dieser Stecker, unter den Stecker, wenn oben kein Platz ist, sonst frei in die Mitte */
function addTexts(flat: Flat, over: Cutout[]) {
  const { m, change } = flat.sheet!, H = m.he * HE, size = H < 50 ? 3.5 : 5, base = { font: "barlow-condensed", b: true as const, h: size };
  const made: Text[] = over.length ? over.map((c) => { const [, hh] = room(c), up = c.y - hh / 2 - 1.5 - size / 2, down = c.y + hh / 2 + 1.5 + size / 2; return { ...base, id: crypto.randomUUID(), s: c.label || (c.con && flat.cons?.connectors[c.con]?.s) || "TEXT", x: c.x, y: r1(up >= size / 2 + 1 ? up : down <= H - size / 2 - 1 ? down : H / 2) }; }) : [{ ...base, id: crypto.randomUUID(), s: "TEXT", x: FRONT / 2, y: r1(H / 2) }];
  change({ ...m, texts: [...(m.texts ?? []), ...made] }); flat.choose(made.map((t) => t.id));
}

export const save = (name: string, data: BlobPart, type: string) => { const a = h("a", { href: URL.createObjectURL(new Blob([data], { type })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
async function drill(m: Blende, name: string, what: "pdf" | "dxf" | "gravur", say: (t: string) => void) {
  const texts = (m.texts ?? []).filter((t) => t.s.trim()), ok = !texts.length || (await ready(texts)), cuts: Cut[] = ok ? texts.map((text) => ({ text, shape: engraver.of(text)! })) : [], file = name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Rackblende";
  if (!ok) { say("Die Schrift lässt sich nicht laden, deshalb fehlt der Text in der Datei"); if (what === "gravur") return; }
  if (what === "pdf") save(`${file} Bohrschablone.pdf`, bytes(drillPdf(m, name, cuts)), "application/pdf"); else save(`${file} ${what === "dxf" ? "Ausschnitte" : "Gravur"}.dxf`, dxf(m, cuts, what === "gravur"), "application/dxf");
}
/** Alles zur eigenen Blende, wenn nichts ausgewählt ist: Ausschnitte, Hinweise, Fertigung */
export function sheetForm(flat: Flat, name: string, say: (t: string) => void): Child[] {
  const { m, change, fixed, strip } = flat.sheet!; if (fixed || strip) return [];
  const add = (type: "d" | "rund" | "eckig", w: number, hh: number) => { const c = { id: crypto.randomUUID(), type, w, h: hh, label: "" }, [x, y] = freeSpot(m, c); change({ ...m, cutouts: [...m.cutouts, { ...c, x, y }] }); flat.choose([c.id]); }, texts = (m.texts ?? []).filter((t) => t.s.trim());
  const list = [...m.cutouts].sort((a, b) => a.x - b.x || a.y - b.y), row = (id: string, text: string, note: string) => h("button", { className: `part${flat.pick.has(id) ? " on" : ""}`, "aria-pressed": flat.pick.has(id), onclick: (e: MouseEvent) => flat.choose(e.shiftKey ? [...flat.pick, id] : [id]) }, h("span", {}, text), h("small", {}, note));
  return [h("h2", {}, "Hinzufügen"), h("div", { className: "row" }, h("button", { onclick: () => addTexts(flat, []) }, "Text"), h("button", { onclick: () => add("d", 24, 24) }, "D-Loch"), h("button", { onclick: () => add("rund", 20, 20) }, "Rundes Loch"), h("button", { onclick: () => add("eckig", 40, 20) }, "Eckiger Ausschnitt"), h("button", { disabled: m.cutouts.length < 2, onclick: () => change({ ...m, cutouts: spread(m) }) }, "Gleichmäßig verteilen")),
    ...issues(m, engraver.size).map((x) => h("button", { className: "note wide", "data-problem": "", title: "Betroffene Elemente auswählen", onclick: () => flat.choose(x.ids) }, x.text)),
    h("h2", {}, "Fertigung"), h("div", { className: "row" }, h("button", { id: "drill-pdf", onclick: () => void drill(m, name, "pdf", say) }, "Bohrschablone PDF"), h("button", { id: "drill-dxf", title: "Ebenen PANEL, CUT und ENGRAVE, Maße in mm", onclick: () => void drill(m, name, "dxf", say) }, "DXF"), h("button", { disabled: !texts.length, title: "Nur die Texte und die Außenkontur", onclick: () => void drill(m, name, "gravur", say) }, "DXF nur Gravur")), h("p", { className: "muted" }, "Im Maßstab 1:1. PDF mit „Tatsächliche Größe“ drucken und am Kontrollmaß prüfen."),
    list.length > 0 && h("h2", {}, "Stecker und Ausschnitte ", h("small", {}, list.length)), ...list.map((c) => row(c.id, c.label || c.name || (c.type === "d" ? "D-Loch" : c.type === "rund" ? `Rund Ø ${c.w.toLocaleString("de")}` : `Eckig ${c.w.toLocaleString("de")} × ${c.h.toLocaleString("de")}`), `x ${c.x.toLocaleString("de")}`)),
    !!m.texts?.length && h("h2", {}, "Texte ", h("small", {}, m.texts.length)), ...(m.texts ?? []).map((t) => row(t.id, t.s.replace(/\n/g, " / ") || "leer", `${t.h.toLocaleString("de")} mm`))];
}
/** Leiste unter der Zeichnung */
export function flatBar(flat: Flat): Child[] {
  const o = flat.set, box = (text: string, on: boolean, set: (v: boolean) => void, tip = "") => h("label", { title: tip }, h("input", { type: "checkbox", checked: on, onchange: (e: Event) => set((e.target as HTMLInputElement).checked) }), text), fixed = flat.sheet?.fixed;
  return [fold("sheet-set", [icon("regler"), h("span", {}, "Raster")], "Hilfslinien, Raster und Lochbild", [!fixed && box("Hilfslinien", o.guides, (guides) => flat.save({ guides }), "Beim Ziehen an Nachbarn, Blendenmitte und gleichen Abständen ausrichten. Umschalt hält das kurz ab"),
    !fixed && h("label", {}, "Raster", h("select", { onchange: (e: Event) => flat.save({ grid: +(e.target as HTMLSelectElement).value }) }, ...[0, 1, 2, 2.5, 5, 10].map((v) => h("option", { value: String(v), selected: v === o.grid }, v ? `${v.toLocaleString("de")} mm` : "aus")))),
    !fixed && h("label", {}, "ab", h("select", { "aria-label": "Nullpunkt des Rasters", onchange: (e: Event) => flat.save({ from: (e.target as HTMLSelectElement).value as "mitte" | "ecke" }) }, ...[["mitte", "Mitte"], ["ecke", "Ecke"]].map(([v, t]) => h("option", { value: v, selected: v === o.from }, t)))),
    box("Lochbild", o.holes, (holes) => flat.save({ holes }), "Ausschnitte und Flansche der Stecker zeigen")]), gap(), tool("alles", "Alles zeigen", { title: "Alles zeigen (Taste F)", onclick: () => flat.fit() })];
}
/** Beschriftungsstreifen: Teilung und Texte */
export function stripForm(s: Strip | undefined, set: (s: Strip | undefined) => void, below: (() => string[]) | null, print: () => void): Child[] {
  if (!s) return [h("h2", {}, "Beschriftungsstreifen"), h("div", { className: "row" }, h("button", { className: "main", id: "strip-new", onclick: () => set(newStrip()) }, "Streifen beschriften"))];
  const cell = (i: number, k: number) => h("input", { value: s.cells[i][k], "data-key": `feld${i}.${k}`, "aria-label": `Feld ${i + 1}, Zeile ${k + 1}`, onchange: (e: Event) => { const v = (e.target as HTMLInputElement).value.trim(); later(() => set({ ...s, cells: s.cells.map((c, a) => (a === i ? c.map((x, b) => (b === k ? v : x)) : c)) })); } });
  return [h("h2", {}, "Beschriftungsstreifen"), h("div", { className: "grid3" }, field("Felder", s.div, 1, 48, (v) => set(resize(s, Math.round(v), s.lines)), 1), field("Zeilen", s.lines, 1, 4, (v) => set(resize(s, s.div, Math.round(v))), 1), field("Teilung mm", s.pitch, 1, 500, (pitch) => set({ ...s, pitch }), 0.1), field("Versatz mm", s.offset, -300, 300, (offset) => set({ ...s, offset })), field("Breite mm", s.w, 10, 480, (w) => set({ ...s, w })), field("Höhe mm", s.h, 3, 22, (v) => set({ ...s, h: v }))),
    h("p", { className: "muted" }, `Die Teilung ${pitchOf(s.div).toLocaleString("de")} mm passt zu einem Steckerfeld mit ${s.div} Löchern nebeneinander.`),
    h("div", { className: "row" }, below && h("button", { title: "Teilung und Beschriftungen des nächsten Steckerfelds im Rack", onclick: () => { const l = below(), n = resize(s, l.length, s.lines); set({ ...n, offset: 0, pitch: pitchOf(l.length), cells: n.cells.map((c, i) => c.map((x, k) => (k ? x : l[i] || x))) }); } }, "Vom Steckerfeld übernehmen"), h("button", { id: "strip-pdf", title: "In Originalgröße auf A4", onclick: print }, "Als PDF"), h("button", { onclick: () => set(undefined) }, "Streifen entfernen")),
    ...s.cells.map((_, i) => h("div", { className: "cells" }, h("small", {}, i + 1), ...Array.from({ length: s.lines }, (_, k) => cell(i, k))))];
}
export type { Sheet };

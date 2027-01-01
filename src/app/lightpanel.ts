// Bedienung der Lampen: Auswahlliste, Einstellungen und das Bild der Live-Ansicht.
import { cut, DEFAULT_COLOR, DOOR, lamps, LOOK, OPEN, optics, PRISMS, settings, SIDES, spread, lowest, motifs, swing, wheelOf, type Light, type Look } from "../core/light.ts";
import { activeItems, type Item, type Plan, type Vec3 } from "../core/plan.ts";
import { h, type Child } from "./dom.ts";
import { drawGobo } from "./gobos.ts";
import type { Viewer } from "./viewer.ts";
import { panel, tool } from "./bar.ts";
import { icon } from "./picker.ts";

export interface Ctx {
  plan(): Plan; sel(): string[]; select(ids: string[]): void; viewer: Viewer;
  /** Änderung mit Rückgängig */
  edit(f: () => void): void;
  /** Änderung beim Ziehen: sofort sichtbar, ein Schritt für Rückgängig erst mit `commit` */
  drag(f: () => void): void; commit(): void;
}
const pics = new Map<string, string>();
const pic = (name: string | null) => { const k = name ?? ""; let u = pics.get(k); if (!u) pics.set(k, (u = drawGobo(name, 48).toDataURL())); return u; };

/** Regler mit Zahlenfeld. Doppelklick auf den Regler setzt zurück */
export function slider(c: Ctx, label: string, unit: string, value: number, [min, max, step]: [number, number, number], reset: number, set: (v: number) => void) {
  const put = (v: number) => { range.value = String(v); box.value = String(Math.round(+range.value * 100) / 100); c.drag(() => set(+range.value)); };
  const range = h("input", { type: "range", min: String(min), max: String(max), step: String(step), value: String(value), "aria-label": label, title: "Doppelklick setzt zurück", oninput: () => put(+range.value), onchange: () => c.commit(), ondblclick: () => { put(reset); c.commit(); } });
  const box = h("input", { type: "number", min: String(min), max: String(max), step: String(step), value: String(Math.round(value * 10) / 10), "aria-label": `${label} als Zahl`, onchange: () => { const v = box.valueAsNumber; if (Number.isFinite(v)) put(v); c.commit(); } });
  return h("div", { className: "slide" }, h("span", {}, label, unit && h("small", {}, ` ${unit}`)), range, box);
}
const chosen = (c: Ctx) => lamps(activeItems(c.plan()), c.plan().parts).filter((l) => c.sel().includes(l.item.id));

/** Liste aller Lampen, nach Modell. Ein Klick wählt, Umschalt oder Strg wählt dazu */
export function lampList(c: Ctx): Child[] {
  const all = lamps(activeItems(c.plan()), c.plan().parts), sel = new Set(c.sel()), kinds = [...new Set(all.map((l) => l.part))];
  if (!all.length) return [h("h2", {}, "Lampen"), h("p", { className: "muted" }, "Im Plan hängt noch keine Lampe. Setze sie in der 3D-Ansicht an eine Traverse.")];
  return [h("h2", {}, "Lampen ", h("small", {}, `${sel.size ? `${all.filter((l) => sel.has(l.item.id)).length} von ` : ""}${all.length}`)),
    h("div", { className: "row" }, h("button", { onclick: () => c.select(all.map((l) => l.item.id)) }, "Alle"), h("button", { disabled: !sel.size, onclick: () => c.select([]) }, "Keine")),
    ...kinds.map((p) => { const mine = all.filter((l) => l.part === p), ids = mine.map((l) => l.item.id), full = ids.every((i) => sel.has(i));
      return h("section", {}, h("h2", {}, p.name), h("div", { className: "chips" }, h("button", { className: full ? "on" : "", "aria-pressed": full, onclick: (e: MouseEvent) => c.select(e.shiftKey || e.ctrlKey || e.metaKey ? [...new Set([...sel, ...ids])] : ids) }, "Alle"),
        ...mine.map((l) => { const on = sel.has(l.item.id), s = settings(l.item, p), b = h("button", { className: on ? "on" : "", "aria-pressed": on, title: `${p.name} ${l.no}, ${s.dim} %. Umschalt wählt dazu`, onclick: (e: MouseEvent) => c.select(e.shiftKey || e.ctrlKey || e.metaKey ? (on ? [...sel].filter((x) => x !== l.item.id) : [...sel, l.item.id]) : [l.item.id]) }, h("i"), l.no);
          const dot = b.firstElementChild as HTMLElement; dot.style.background = s.wheel ? wheelOf(optics(p)!)[s.wheel - 1][1] : optics(p)!.mix ? l.item.color ?? DEFAULT_COLOR : "#fff4e0"; dot.style.opacity = String(0.15 + 0.85 * (s.dim / 100)); return b; }))); }),
    h("p", { className: "muted" }, "Lampen der Library sind eigene, vereinfachte Modelle. Genaue Modelle bringen GDTF-Dateien mit: links unter „Komponenten“ einlesen.")];
}

/** Alle Einstellungen der ausgewählten Lampen. Bei mehreren gilt eine Änderung für alle, die sie können */
export function lampPanel(c: Ctx): Child[] {
  const list = chosen(c); if (!list.length) return [];
  const can = (k: (o: NonNullable<ReturnType<typeof optics>>) => unknown) => list.filter((l) => k(optics(l.part)!));
  const first = list[0], s = settings(first.item, first.part), o = optics(first.part)!, ids = new Set(list.map((l) => l.item.id));
  const each = (f: (i: Item) => void) => { for (const i of c.plan().items) if (ids.has(i.id)) f(i); };
  const put = (l: Partial<Light>, who = list) => { const w = new Set(who.map((x) => x.item.id)); each((i) => { if (w.has(i.id)) i.light = { ...i.light, ...l }; }); };
  /** Regler für einen Wert; Grenzen und Anfangswert von der ersten Lampe, die ihn hat */
  const val = (k: keyof Light, label: string, unit: string, lim: [number, number, number], reset: number, who = list) => { if (!who.length) return null; return slider(c, label, unit, settings(who[0].item, who[0].part)[k], lim, reset, (v) => put({ [k]: v }, who)); };
  const aimed = list.some((l) => l.item.aim), head = c.viewer.head(first.item.id) ?? { pan: s.pan, tilt: s.tilt };
  // Wer Pan oder Tilt anfasst, löst die Lampe vom Zielpunkt. Der andere Winkel bleibt, wie er gerade steht
  const turn = (k: "pan" | "tilt", v: number) => { const now = new Map(list.map((l) => [l.item.id, c.viewer.head(l.item.id)])); each((i) => { const q = now.get(i.id) ?? { pan: 0, tilt: 0 }; i.light = { ...i.light, pan: Math.round(q.pan * 10) / 10, tilt: Math.round(q.tilt * 10) / 10, [k]: v }; delete i.aim; }); };
  const wheel = (k: "gobo" | "gobo2", label: string, who: typeof list) => { if (!who.length) return null; const list = motifs(optics(who[0].part)!, k === "gobo" ? 0 : 1), names = list.map((m) => m[0]), file = who[0].part.gdtf?.file, now = settings(who[0].item, who[0].part)[k]; return h("div", {}, h("p", { className: "muted" }, `${label}: ${now ? names[now - 1] : "offen"}`), h("div", { className: "gobos" }, ...[null, ...names].map((n, i) => h("button", { className: i === now ? "on" : "", title: n ?? "offen", "aria-label": n ?? "offen", "aria-pressed": i === now, onclick: () => c.edit(() => put({ [k]: i }, who)) }, h("img", { src: i && list[i - 1].length > 1 ? c.viewer.goboUrl(file ?? "", list[i - 1][1] ?? "") : pic(n), alt: "", width: 34, height: 34 }))))); };
  const mix = can((x) => x.mix), cw = can((x) => x.wheel), cct = can((x) => x.cct), g = can((x) => x.gobos), pr = can((x) => x.prism), zoom = can((x) => x.zoom[0] < x.zoom[1]), aim: Vec3 = first.item.aim ?? (c.viewer.target(first.item)?.toArray().map(Math.round) as Vec3 | undefined) ?? [0, 0, 0];
  const zr = zoom.length ? optics(zoom[0].part)!.zoom : [0, 0], kr = cct.length ? optics(cct[0].part)!.cct! : [0, 0];
  const doors = can((x) => x.doors), angle = h("p", { className: "muted" });
  /** Winkel, der nach Zoom und Torblenden bleibt */
  const measure = () => { const i = doors[0] && c.plan().items.find((x) => x.id === doors[0].item.id), k = i && cut(i, doors[0].part); if (!k) return; const { wide, high } = spread(k), z = settings(i, doors[0].part).zoom, n = (x: number) => `${Math.round(x)}°`; angle.textContent = wide < 1 || high < 1 ? "Die Torblenden sind zu, es kommt kein Licht durch." : Math.min(wide, high) > z - 0.5 ? `Abstrahlwinkel ${n(z)}, die Torblenden begrenzen ihn nicht.` : `Abstrahlwinkel ${n(wide)} breit und ${n(high)} hoch, ohne Torblenden ${n(z)}.`; };
  const angled = (k: keyof Light, label: string, lim: [number, number, number], reset: number, who: typeof list) => who.length ? slider(c, label, "°", settings(who[0].item, who[0].part)[k], lim, reset, (v) => { put({ [k]: v }, who); measure(); }) : null;
  const all = (v?: number) => c.edit(() => { const w = new Set(doors.map((l) => l.item.id)); each((i) => { if (!w.has(i.id)) return; const l = { ...i.light }; for (const k of SIDES) if (v === undefined) delete l[DOOR[k]]; else l[DOOR[k]] = v; if (v === undefined) delete l.doorTurn; i.light = l; }); });
  measure();
  return [
    h("h2", {}, list.length === 1 ? `${first.part.name} ${first.no}` : `${list.length} Lampen`),
    list.length > 1 && h("p", { className: "muted" }, "Änderungen gelten für alle ausgewählten Lampen, die das können."),
    h("h2", {}, "Helligkeit"), val("dim", "Dimmer", "%", [0, 100, 1], 100), val("strobe", "Strobe", "Hz", [0, 10, 0.5], 0, can((x) => x.strobe)),
    h("h2", {}, "Richtung"),
    slider(c, "Pan", "°", head.pan, [...swing(o), 1], o.rest?.[0] ?? 0, (v) => turn("pan", v)), slider(c, "Tilt", "°", head.tilt, [lowest(o), o.tilt, 1], o.rest?.[1] ?? 0, (v) => turn("tilt", v)),
    !!first.part.rig?.more?.length && h("p", { className: "muted" }, `Das Gerät hat ${first.part.rig.more.length + 1} Köpfe. Hier bewegen sie sich gemeinsam, über DMX jeder für sich.`),
    h("p", { className: "muted" }, aimed ? "Zeigt auf diesen Punkt, in mm. In der Live-Ansicht den Ring ziehen oder auf eine Stelle doppelklicken." : "Feste Kopfstellung. Ring ziehen oder doppelklicken setzt wieder einen Zielpunkt, hier in mm."),
    h("div", { className: "grid3" }, ...(["Links/rechts", "Höhe", "Vorn/hinten"] as const).map((t, k) => { const e = h("input", { type: "number", step: "100", value: String(aim[k]), onchange: () => { const v = e.valueAsNumber; if (Number.isFinite(v)) { const to = new Map(list.map((l) => [l.item.id, l.item.aim ?? (c.viewer.target(l.item)?.toArray().map(Math.round) as Vec3)])); c.edit(() => each((i) => { const a = [...to.get(i.id)!] as Vec3; a[k] = v; i.aim = a; })); } } }); return h("label", {}, t, e); })),
    (mix.length || cw.length || cct.length) && h("h2", {}, "Farbe"),
    mix.length && h("div", { className: "row" }, h("input", { type: "color", "aria-label": "Lichtfarbe mischen", title: "Frei mischen", value: mix[0].item.color ?? DEFAULT_COLOR, oninput: (e: Event) => { const v = (e.target as HTMLInputElement).value, w = new Set(mix.map((l) => l.item.id)); c.drag(() => each((i) => { if (w.has(i.id)) i.color = v; })); }, onchange: () => c.commit() }),
      ...["#ffffff", "#ffd9a8", "#ff2a12", "#ff8a00", "#ffe000", "#18ff3c", "#00d8ff", "#1f3cff", "#8a2bff", "#ff2fa8"].map((v) => swatch(v, v, mix.every((l) => l.item.color === v), () => c.edit(() => { const w = new Set(mix.map((l) => l.item.id)); each((i) => { if (w.has(i.id)) i.color = v; }); })))),
    cw.length && h("div", {}, h("p", { className: "muted" }, `Farbrad: ${settings(cw[0].item, cw[0].part).wheel ? wheelOf(optics(cw[0].part)!)[settings(cw[0].item, cw[0].part).wheel - 1][0] : "offen"}`), h("div", { className: "row" }, ...[["offen", "#ffffff"], ...wheelOf(optics(cw[0].part)!)].map(([n, v], i) => swatch(v, n, settings(cw[0].item, cw[0].part).wheel === i, () => c.edit(() => put({ wheel: i }, cw)))))),
    cct.length && slider(c, "Farbtemperatur", "K", settings(cct[0].item, cct[0].part).kelvin || 6500, [kr[0], kr[1], 100], 6500, (v) => put({ kelvin: v }, cct)),
    h("h2", {}, "Strahl"), angled("zoom", "Zoom", [zr[0], zr[1], 0.5], zoom[0]?.part.beam ?? 0, zoom), !zoom.length && h("p", { className: "muted" }, `Fester Winkel ${s.zoom}°`),
    val("focus", "Fokus", "%", [0, 100, 1], 100, g), val("iris", "Iris", "%", [5, 100, 1], 100, can((x) => x.iris)), val("frost", "Frost", "%", [0, 100, 1], 0, can((x) => x.frost)),
    ...(doors.length ? [h("h2", {}, "Torblenden"), angle, ...SIDES.map((k) => angled(DOOR[k], `Flügel ${k}`, [0, 180, 1], OPEN, doors)), angled("doorTurn", "Rahmen drehen", [-180, 180, 1], 0, doors),
      h("p", { className: "muted" }, "0° ist zu, 90° steht parallel zum Strahl. Links und rechts in Lichtrichtung gesehen."),
      h("div", { className: "row" }, h("button", { onclick: () => all() }, "Ganz öffnen"), h("button", { title: "Alle Flügel parallel zum Strahl", onclick: () => all(90) }, "Alle auf 90°"), h("button", { onclick: () => all(0) }, "Schließen"))] : []),
    (g.length > 0 || pr.length > 0) && h("h2", {}, "Gobo und Prisma"), wheel("gobo", "Goborad 1, drehbar", g), g.length && val("goboTurn", "Lage", "°", [0, 360, 1], 0, g), g.length && val("goboSpin", "Drehung", "°/s", [-180, 180, 1], 0, g), wheel("gobo2", "Goborad 2, fest", can((x) => x.statics)),
    pr.length && h("label", { className: "muted" }, "Prisma", h("select", { onchange: (e: Event) => { const v = +(e.target as HTMLSelectElement).value; c.edit(() => put({ prism: v }, pr)); } }, ...PRISMS.map((n, i) => h("option", { value: String(i), selected: settings(pr[0].item, pr[0].part).prism === i }, n)))),
    ...(pr.length && settings(pr[0].item, pr[0].part).prism ? [val("prismTurn", "Lage Prisma", "°", [0, 360, 1], 0, pr), val("prismSpin", "Drehung Prisma", "°/s", [-180, 180, 1], 0, pr)] : []),
    h("div", { className: "row" }, h("button", { title: "Dimmer 100 %, offen, ohne Effekte. Farbe und Richtung bleiben", onclick: () => c.edit(() => each((i) => { const l = i.light; if (!l) return; const keep: Light = {}; if (!i.aim) { if (l.pan !== undefined) keep.pan = l.pan; if (l.tilt !== undefined) keep.tilt = l.tilt; } if (Object.keys(keep).length) i.light = keep; else delete i.light; })) }, "Effekte zurücksetzen")),
  ];
}
function swatch(color: string, name: string, on: boolean, click: () => void) { const b = h("button", { className: `swatch${on ? " on" : ""}`, title: name, "aria-label": `Farbe ${name}`, "aria-pressed": on, onclick: click }); b.style.background = color; return b; }

/** Leiste unter dem Bild */
export function lookBar(c: Ctx, message: (t: string) => void): Child[] {
  const look = (): Look => c.plan().look ?? { ...LOOK }, set = (l: Partial<Look>) => { c.plan().look = { ...look(), ...l }; };
  const range = (label: string, k: "haze" | "ambient" | "exposure", min: number, max: number, step: number) => { const e = h("input", { type: "range", min: String(min), max: String(max), step: String(step), value: String(look()[k]), title: "Doppelklick setzt zurück", oninput: () => c.drag(() => set({ [k]: +e.value })), onchange: () => c.commit(), ondblclick: () => { e.value = String(LOOK[k]); c.drag(() => set({ [k]: LOOK[k] })); c.commit(); } }); return h("label", {}, label, e); };
  const save = tool("kamera", "Bild speichern", { onclick: async () => {
    save.disabled = true; message("Bild wird gerechnet …");
    try { const b = await c.viewer.picture(); if (b) { const a = h("a", { href: URL.createObjectURL(b), download: `${c.plan().name.replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "Vision"}.png` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); } } finally { save.disabled = false; message(""); }
  } });
  return [panel("look", [icon("regler"), h("span", { className: "t" }, "Bild")], "Nebel, Licht und Belichtung", [range("Nebel", "haze", 0, 100, 1), range("Umgebungslicht", "ambient", 0, 100, 1), range("Belichtung", "exposure", -4, 4, 0.1),
    h("label", { title: "Nebelschwaden, drehende Gobos und Strobe" }, "Bewegung", h("input", { type: "checkbox", checked: look().motion, onchange: (e: Event) => c.edit(() => set({ motion: (e.target as HTMLInputElement).checked })) }))]),
    save, tool("publikum", "Vom Publikum", { title: "Blick vom Publikum (Taste F)", onclick: () => c.viewer.fit() })];
}

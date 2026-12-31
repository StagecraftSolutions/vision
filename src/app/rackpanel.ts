// Bedienung der Racks: neues Rack anlegen, Gehäuse und hintere Schiene, Belegung, Meldungen, Platz eines Teils.
import { extent, type Item, type Part, type Plan } from "../core/plan.ts";
import { cargo, closeGaps, cuttable, defaultRail, HE, isCut, plainId, replace, shorten, moveTo, number, onTray, rackProblems, railOf, room, setRail, slots, swapCase, withDolly, type Side, type Slot } from "../core/rack.ts";
import { h, type Child } from "./dom.ts";

export interface RackCtx { plan: Plan; items: Item[]; sel: string[]; cases: Part[]; edit(f: () => void): void; select(ids: string[]): void; say(t: string): void; /** Öffnet die Bauanleitung */ guide(): void; /** Beginnt das Verkabeln */ wire(): void; /** Alle Beschriftungsstreifen als PDF */ strips(): void; /** Teil der Library */ full(id: string): Part | undefined }
const n = (x: number) => x.toLocaleString("de", { maximumFractionDigits: 2 });
/** Bauformen mit ihren Höhen. Die Kennung eines Library-Gehäuses ist `artikel@HE` */
const model = (p: Part) => p.id.split("@")[0], title = (p: Part) => p.name.replace(/, [\d,.]+ HE$/, "");
const models = (list: Part[]) => [...new Map(list.map((p) => [model(p), p])).values()].sort((a, b) => title(a).localeCompare(title(b), "de", { numeric: true }));
const field = (label: string, value: number, step: number, set: (v: number) => void) => h("label", {}, label, h("input", { type: "number", value: String(Math.round(value * 100) / 100), step: String(step), min: "0", onchange: (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber; if (Number.isFinite(v)) set(v); } }));

/** Dialog für ein neues Rack */
export function newRack(list: Part[], go: (name: string, c: Part, rail: number | undefined) => void): Child[] {
  const forms = models(list); if (!forms.length) return [h("p", { className: "note" }, "Die Library ist nicht erreichbar, deshalb fehlen die Gehäuse. Ein eigenes Gehäuse geht unter „Komponenten“.")];
  const name = h("input", { id: "rack-name", value: "Neues Rack" }), form = h("select", { id: "rack-case" }, ...forms.map((p) => h("option", { value: model(p) }, title(p)))), he = h("select", { id: "rack-he" }), rail = h("input", { type: "checkbox", id: "rack-rail" }), info = h("p", { className: "muted" }), wrap = h("div", { className: "row" }, h("label", {}, rail, "Hintere Schiene einbauen (Zubehör)"));
  const all = () => list.filter((p) => model(p) === form.value).sort((a, b) => a.bay!.he - b.bay!.he), now = () => all().find((p) => p.id === he.value)!;
  const tell = () => { const p = now(), b = p.bay!; wrap.hidden = b.rear !== "optional"; info.textContent = `${p.size.map((x) => n(Math.round(x))).join(" × ")} mm außen, ${n(b.use)} mm nutzbare Tiefe. ${b.rear === "keine" ? "Keine hintere Schiene möglich." : b.rear === "serie" ? `Hintere Schiene ab Werk${b.min && b.min !== b.max ? `, verstellbar von ${n(b.min)} bis ${n(b.max!)} mm` : ""}.` : ""}`; };
  const fill = () => { const want = list.find((p) => p.id === he.value)?.bay!.he ?? 6, l = all(), best = l.reduce((a, b) => (Math.abs(b.bay!.he - want) < Math.abs(a.bay!.he - want) ? b : a)); he.replaceChildren(...l.map((p) => h("option", { value: p.id, selected: p === best }, `${n(p.bay!.he)} HE`))); tell(); };
  form.onchange = fill; he.onchange = tell; fill();
  const run = () => { const p = now(); go(name.value.trim() || "Neues Rack", p, p.bay!.rear === "optional" && rail.checked ? defaultRail(p.bay!) : undefined); };
  return [h("div", { className: "choice" }, h("label", {}, "Name", name)), h("div", { className: "choice" }, h("label", {}, "Gehäuse", form)), h("div", { className: "choice" }, h("label", {}, "Höhe", he)), wrap, info, h("div", { className: "row" }, h("button", { className: "main", id: "rack-go", onclick: run }, "Rack anlegen"))];
}

/** Platz eines eingebauten Teils */
export function slotPanel(ctx: RackCtx, s: Slot): Child[] {
  const { items, plan } = ctx, b = plan.parts[s.case.part].bay!, back = railOf(s.case, b) !== null;
  const put = (side: Side, u: number) => ctx.edit(() => { moveTo(s, side, u, items, plan.parts); });
  return [h("p", { className: "muted" }, "Platz im Rack, HE 1 ist oben"), h("div", { className: "grid3" },
    b.free && field("mm ab oben", Math.round((b.he - s.he - s.u) * HE), 1, (v) => put(s.side, b.he - s.he - v / HE)),
    field("HE", number(s, b.he), 0.5, (v) => put(s.side, b.he - s.he + 1 - v)),
    h("label", {}, "Seite", h("select", { id: "rack-side", disabled: b.rear === "keine" && s.side === "vorn", onchange: (e: Event) => { put((e.target as HTMLSelectElement).value as Side, s.u); if (!back) ctx.say("Hintere Schiene dazu eingebaut"); } }, ...(["vorn", "hinten"] as const).map((x) => h("option", { value: x, selected: x === s.side }, x))))),
    ...(cuttable(s.part) ? cutting(ctx, s) : [])];
}

/** Rackwanne kürzen, wenn sie dem hinteren Einbau im Weg ist */
function cutting(ctx: RackCtx, s: Slot): Child[] {
  const full = isCut(s.part) ? ctx.full(plainId(s.part.id)) : s.part, on = isCut(s.part); if (!full) return [h("p", { className: "muted" }, "Zum Ändern der Kürzung fehlt die Library.")];
  const to = (d: number) => ctx.edit(() => replace(s, shorten(full, d), ctx.plan.parts));
  return [h("div", { className: "row" }, h("label", {}, h("input", { type: "checkbox", id: "tray-cut", checked: on, onchange: () => to(on ? full.size[2] : full.size[2] - 100) }), "Wanne kürzen")), on && h("div", { className: "grid3" }, field("Neue Tiefe mm", s.part.size[2], 5, to)), on && h("p", { className: "muted" }, `Ab Werk ${n(full.size[2])} mm.`)];
}

/** Gehäuse, Meldungen und Belegung */
export function rackPanel(ctx: RackCtx, c: Item): Child[] {
  const { plan, items } = ctx, part = plan.parts[c.part], b = part.bay!, rail = railOf(c, b), all = slots(c, items, plan.parts), open = room(c, items, plan.parts), wrong = rackProblems(c, items, plan.parts), out: Child[] = [];
  const same = ctx.cases.filter((p) => model(p) === model(part)), heights = (same.length ? same : [part]).sort((x, y) => x.bay!.he - y.bay!.he), forms = models(ctx.cases.some((p) => model(p) === model(part)) ? ctx.cases : [...ctx.cases, part]);
  const swap = (p: Part) => ctx.edit(() => swapCase(c, b.dolly ? withDolly(p) : p, items, plan.parts)), lid = (side: "vorn" | "hinten", on: boolean) => ctx.edit(() => { const l = { ...c.lids }; if (on) l[side] = true; else delete l[side]; if (Object.keys(l).length) c.lids = l; else delete c.lids; });
  const doors = b.body?.style === "qsd", plain = part.id.replace(/\+rb$/, ""), base = ctx.cases.find((p) => p.id === plain)
  out.push(h("h2", {}, "Rack ", h("small", {}, `${n(b.he)} HE`)));
  if (all.length) out.push(h("div", { className: "row" }, h("button", { id: "wire", className: "main", onclick: () => ctx.wire() }, "Verkabeln"), h("button", { id: "guide", onclick: () => ctx.guide() }, "Bauanleitung"), items.some((i) => i.face?.strip) && h("button", { id: "strips", title: "Alle Beschriftungsstreifen in Originalgröße", onclick: () => ctx.strips() }, "Streifen als PDF")));
  if (!c.locked) out.push(
    h("div", { className: "choice" }, h("label", {}, "Gehäuse", h("select", { id: "case-form", onchange: (e: Event) => { const l = ctx.cases.filter((p) => model(p) === (e.target as HTMLSelectElement).value); if (l.length) swap(l.reduce((x, y) => (Math.abs(y.bay!.he - b.he) < Math.abs(x.bay!.he - b.he) || (Math.abs(y.bay!.he - b.he) === Math.abs(x.bay!.he - b.he) && y.bay!.he > x.bay!.he) ? y : x))); } }, ...forms.map((p) => h("option", { value: model(p), selected: model(p) === model(part) }, title(p)))))),
    h("div", { className: "choice" }, h("label", {}, "Höhe", h("select", { id: "case-he", disabled: heights.length < 2, onchange: (e: Event) => { const p = heights.find((x) => x.id === (e.target as HTMLSelectElement).value); if (p) swap(p); } }, ...heights.map((p) => h("option", { value: p.id, selected: p.id === plain }, `${n(p.bay!.he)} HE`))))),
    b.rear === "keine" ? h("p", { className: "muted" }, "Dieses Gehäuse hat keine hintere Schiene.") : h("div", { className: "row" }, h("label", {}, h("input", { type: "checkbox", id: "case-rail", checked: rail !== null, onchange: (e: Event) => ctx.edit(() => setRail(c, (e.target as HTMLInputElement).checked ? defaultRail(b) : 0, items, plan.parts)) }), b.rear === "optional" ? "Hintere Schiene (Zubehör)" : "Hintere Schiene")),
    rail !== null && h("div", { className: "grid3" }, field("Abstand mm", rail, 5, (v) => { if (v > 0) ctx.edit(() => setRail(c, v, items, plan.parts)); })),
    (b.lids || doors) && h("div", { className: "row" }, ...(["vorn", "hinten"] as const).map((x) => h("label", {}, h("input", { type: "checkbox", id: `lid-${x}`, checked: !!c.lids?.[x], onchange: (e: Event) => lid(x, (e.target as HTMLInputElement).checked) }), doors ? `Tür ${x} geschlossen` : `Deckel ${x}`))),
    b.body?.dolly && (base || b.dolly) && h("div", { className: "row" }, h("label", {}, h("input", { type: "checkbox", id: "case-dolly", checked: !!b.dolly, disabled: !base, onchange: (e: Event) => { const on = (e.target as HTMLInputElement).checked; ctx.edit(() => swapCase(c, on ? withDolly(base!) : base!, items, plan.parts)); } }), "Auf Rollenbrett")),
    (c.lids?.vorn || c.lids?.hinten) && plan.level && h("p", { className: "muted" }, "Beim Bearbeiten bleibt das Rack offen. Im Design sind Deckel und Türen zu sehen."));
  for (const w of wrong) out.push(h("button", { className: "note wide", "data-problem": "", title: "Betroffene Teile auswählen", onclick: () => ctx.select(w.ids) }, w.text));
  out.push(h("p", { className: "muted" }, `Nutzbare Tiefe ${n(b.use)} mm. Frei: vorn ${n(open.vorn)} HE${rail !== null ? `, hinten ${n(open.hinten)} HE` : ""}.${wrong.length || !all.length ? "" : " Keine Kollisionen."}`));
  const gaps = (side: Side, list: Slot[]) => { let low = b.he; for (const s of list) { if (s.side === side && s.u + s.he < low - 0.01) return true; low = Math.min(low, s.u); } return false; };
  for (const side of ["vorn", "hinten"] as const) {
    const list = all.filter((s) => s.side === side); if (!list.length) continue;
    out.push(h("h2", {}, side === "vorn" ? "Vorn eingebaut" : "Hinten eingebaut"), gaps(side, list) && !c.locked && h("div", { className: "row" }, h("button", { "data-gaps": side, title: "Alles auf dieser Seite lückenlos nach oben schieben", onclick: () => ctx.edit(() => closeGaps(c, side, items, plan.parts)) }, "Lücken schließen")), ...list.flatMap((s) => {
      const at = number(s, b.he), row = (i: Item, text: string, note: string) => h("button", { className: `part${ctx.sel.includes(i.id) ? " on" : ""}`, "aria-pressed": ctx.sel.includes(i.id), "data-slot": i.id, onclick: () => ctx.select([i.id]) }, h("span", {}, text), h("small", {}, note));
      return [row(s.item, s.part.name, s.he <= 1 ? `HE ${n(at)}` : `HE ${n(at)} bis ${n(at + s.he - 1)}`), ...cargo([s.item.id], items, plan.parts).filter((i) => onTray(i, s.item, plan.parts)).map((i) => row(i, plan.parts[i.part].name, s.part.rack?.role === "schublade" ? "in der Schublade" : "auf der Wanne"))];
    }));
  }
  return out;
}
/** Boden unter dem Gehäuse */
export const stand = (p: Part) => -extent(p).min[1];

// Bleche einer SYSBOXX einsetzen, ordnen und entfernen. Stecker kommen danach wie bei fertigen Steckerfeldern in die Löcher.
import type { Blech, Face } from "../core/panel.ts";
import type { Part } from "../core/plan.ts";
import { blech, open, rowsOf, shiftPlate, used, WIDE, type Sysboxx } from "../core/sysboxx.ts";
import { h, type Child } from "./dom.ts";

export interface SysCtx { data: Sysboxx | null; /** Ausgewähltes Blech */ on: string; choose(id: string): void; set(rows: Blech[][]): void; idOf(key: string): string; say(t: string): void }
let last = "syfb23_8d";
export function platesPanel(p: Part, face: Face | undefined, c: SysCtx): Child[] {
  const rows = rowsOf(p, face), out: Child[] = [], on = rows.flat().find((b) => b.id === c.on), at = on ? rows.findIndex((r) => r.includes(on)) : -1;
  const move = (dx: number, dy: number) => { const next = shiftPlate(rows, c.on, dx, dy); if (next) c.set(next); else c.say("Dort ist kein Platz"); };
  if (on) {
    const i = rows[at].indexOf(on);
    out.push(h("h2", {}, on.name, " ", h("small", {}, `${on.be} BE`)), h("div", { className: "row" }, h("button", { id: "plate-left", disabled: i === 0, onclick: () => move(-1, 0) }, "Nach links"), h("button", { id: "plate-right", disabled: i === rows[at].length - 1, onclick: () => move(1, 0) }, "Nach rechts"),
      ...(rows.length > 1 ? [h("button", { disabled: at === 0, onclick: () => move(0, -1) }, "Reihe hoch"), h("button", { disabled: at === rows.length - 1, onclick: () => move(0, 1) }, "Reihe runter")] : []),
      h("button", { id: "plate-gone", onclick: () => c.set(rows.map((r) => r.filter((b) => b !== on))) }, "Entfernen")), on.fits && h("p", { className: "muted" }, `Der Stecker gehört nicht dazu. Passend: ${on.fits}.`));
  }
  rows.forEach((row, r) => {
    const free = WIDE - used(row);
    out.push(h("h3", {}, `${rows.length > 1 ? `Reihe ${r + 1}` : "Bleche"}, `, h("small", { className: "muted" }, free ? `${free} BE frei` : "voll")), ...row.map((b) => { const n = open(b).length, k = b.plugs?.filter(Boolean).length ?? 0; return h("button", { className: `part${b.id === c.on ? " on" : ""}`, "aria-pressed": b.id === c.on, "data-plate": b.id, onclick: () => c.choose(b.id === c.on ? "" : b.id) }, h("span", {}, b.name), h("small", {}, n ? `${k} von ${n} belegt` : `${b.be} BE`)); }));
  });
  if (!c.data) { out.push(h("p", { className: "muted" }, "Die Bleche der Library sind gerade nicht erreichbar.")); return out; }
  const groups = new Map<string, [string, Sysboxx["plates"][string]][]>(); for (const e of Object.entries(c.data.plates)) (groups.get(e[1].g) ?? groups.set(e[1].g, []).get(e[1].g)!).push(e);
  if (!c.data.plates[last]) last = Object.keys(c.data.plates)[0];
  const pick = h("select", { id: "plate-kind", onchange: () => { last = pick.value; } }, ...[...groups].map(([g, l]) => h("optgroup", { label: g }, ...l.map(([k, x]) => h("option", { value: k, selected: k === last }, `${x.s}, ${x.be} BE`)))));
  const add = () => {
    const raw = c.data!.plates[last], order = at >= 0 ? [at, ...rows.keys()] : [...rows.keys()], r = order.find((x) => used(rows[x]) + raw.be <= WIDE); if (r === undefined) { c.say(`Für ${raw.be} BE ist in keiner Reihe Platz`); return; }
    const b = blech(c.idOf(last), crypto.randomUUID(), raw); c.set(rows.map((row, k) => (k === r ? [...row, b] : row))); c.choose(b.id);
  };
  out.push(h("div", { className: "choice" }, h("label", {}, "Neues Blech", pick)), h("div", { className: "row" }, h("button", { id: "plate-add", className: rows.flat().length ? "" : "main", onclick: add }, "Blech einsetzen")), h("p", { className: "muted" }, "Freie Plätze füllt Vision mit Leerblechen, auch in der Stückliste."));
  return out;
}

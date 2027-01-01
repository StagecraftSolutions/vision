// Fenster „MVR einlesen“: Lampentypen der Datei den Lampen der Library zuordnen, dann Lage, Nummern und Adressen übernehmen. Regeln: src/core/mvr.ts
import { isLamp, match, mergeRig, readMvr, uuidOf } from "../core/mvr.ts";
import type { Mode } from "../core/patch.ts";
import { activeItems, type Part, type Plan } from "../core/plan.ts";
import { h, type Child } from "./dom.ts";

export interface MvrCtx { plan(): Plan; lamps(): Part[]; modes(): Map<string, Mode[]>; edit(f: () => void): void; select(ids: string[]): void; show(title: string, ...kids: Child[]): void; close(): void; say(t: string): void }
export async function openMvr(file: File, ctx: MvrCtx) {
  const title = `MVR einlesen: ${file.name}`; let rig; try { rig = readMvr(new Uint8Array(await file.arrayBuffer())); } catch (e) { ctx.show(title, h("p", { className: "note" }, (e as Error).message)); return; }
  if (!rig.fixtures.length) { ctx.show(title, h("p", { className: "note" }, "In der Datei stehen keine Lampen.")); return; }
  const p = ctx.plan(), have = new Set(activeItems(p).filter((i) => isLamp(p.parts[i.part])).map((i) => uuidOf(i.id))), lamps = [...new Map([...Object.values(p.parts).filter(isLamp), ...ctx.lamps()].map((x) => [x.id, x])).values()].sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true }));
  const known = rig.fixtures.filter((f) => have.has(f.uuid)), types = new Map<string, number>(); for (const f of rig.fixtures) if (!have.has(f.uuid)) types.set(f.spec, (types.get(f.spec) ?? 0) + 1);
  const choice = new Map([...types.keys()].map((s) => [s, match(s, lamps)?.id ?? ""]));
  const go = h("button", { className: "main", id: "mvr-go", onclick: () => {
    let r = { added: [] as { id: string }[], changed: 0, skipped: 0 }; ctx.edit(() => { r = mergeRig(p.items, p.parts, rig, (s) => lamps.find((l) => l.id === choice.get(s)), ctx.modes()); }); ctx.close(); if (r.added.length) ctx.select(r.added.map((i) => i.id));
    ctx.say([r.added.length && `${r.added.length} Lampen gesetzt`, r.changed && `${r.changed} aktualisiert`, r.skipped && `${r.skipped} nicht übernommen`].filter(Boolean).join(", ") || "Alles war schon auf diesem Stand");
  } }, "Übernehmen"), ready = () => { go.disabled = !known.length && ![...choice.values()].some(Boolean); }; ready();
  ctx.show(title, h("p", {}, [known.length && `${known.length} Lampen stehen schon im Plan und bekommen Lage, Nummer und Adresse aus der Datei.`, types.size && "Für neue Lampen bitte prüfen, welche der Library gemeint ist."].filter(Boolean).join(" ")),
    types.size ? h("ul", { id: "mvr-types" }, ...[...types].map(([s, n]) => h("li", {}, h("span", {}, `${n} × ${s.replace(/@/g, " ")}`), h("select", { "aria-label": `Lampe für ${s}`, onchange: (e: Event) => { choice.set(s, (e.target as HTMLSelectElement).value); ready(); } }, h("option", { value: "" }, "nicht übernehmen"), ...lamps.map((l) => h("option", { value: l.id, selected: choice.get(s) === l.id }, l.name)))))) : null,
    rig.others ? h("p", { className: "muted" }, `${rig.others} weitere Objekte wie Traversen und Bühne bleiben draußen, Vision nimmt dafür die Teile der Library.`) : null, h("div", { className: "row" }, go));
}

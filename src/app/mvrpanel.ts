// Fenster „MVR einlesen“: Lampentypen der Datei zuordnen, Objekte auswählen, dann alles in den Plan setzen. Regeln: src/core/mvr.ts und scene.ts
import { gdtfPart, readGdtf, rootOf } from "../core/gdtf.ts";
import { hashOf, toB64 } from "../core/gdtfs.ts";
import { isLamp, match, mergeRig, readMvr, uuidOf, type Rig } from "../core/mvr.ts";
import type { Mode } from "../core/patch.ts";
import { type Item, type Part, type Plan } from "../core/plan.ts";
import { solids } from "../core/scene.ts";
import { h, type Child } from "./dom.ts";

export interface MvrCtx { plan(): Plan; lamps(): Part[]; /** DMX-Modi, auch für Teile, die noch nicht im Plan sind */ modes(more: Part[]): Map<string, Mode[]>; edit(f: () => void): void; select(ids: string[]): void; show(title: string, ...kids: Child[]): void; close(): void; say(t: string): void; fit(): void }
/** Mehr einzelne 3D-Modelle machen den Plan träge */
const MANY = 300;
interface Type { spec: string; n: number; /** Teile aus der beigelegten Datei, je Modus */ own: Map<string, Part> | null; hash: string; data: string; choice: string }
const pause = () => new Promise<void>((r) => setTimeout(r, 0));

export async function openMvr(file: Blob & { name?: string }, ctx: MvrCtx, name = file.name ?? "MVR") {
  const title = `MVR einlesen: ${name}`; ctx.show(title, h("p", { className: "muted" }, "Wird gelesen …")); await pause();
  let rig: Rig; try { rig = readMvr(new Uint8Array(await file.arrayBuffer())); } catch (e) { ctx.show(title, h("p", { className: "note" }, (e as Error).message)); return; }
  if (!rig.fixtures.length && !rig.things.length) { ctx.show(title, h("p", { className: "note" }, "In der Datei stehen keine Lampen und keine Objekte.")); return; }
  const p = ctx.plan(), have = new Set(p.items.map((i) => uuidOf(i.id))), lamps = [...new Map([...Object.values(p.parts).filter(isLamp), ...ctx.lamps()].map((x) => [x.id, x])).values()].sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true }));
  const known = rig.fixtures.filter((f) => have.has(f.uuid)).length, types = new Map<string, Type>();
  for (const f of [...rig.fixtures, ...rig.things.filter((t) => t.spec)]) {
    if (have.has(f.uuid)) continue; let t = types.get(f.spec); if (!t) types.set(f.spec, (t = { spec: f.spec, n: 0, own: null, hash: "", data: "", choice: "" })); t.n++;
  }
  for (const t of types.values()) {
    const raw = rig.read(`${t.spec}.gdtf`); let own: string | undefined; await pause();
    if (raw) try {
      const g = readGdtf(raw); t.hash = await hashOf(raw); const parts = new Map(g.roots.map((r) => { const x = gdtfPart(g, t.hash, r).part; return [r, { ...x, name: x.name, gdtf: { ...x.gdtf!, spec: t.spec }, make: { kind: "gdtf" as const, name: g.name, file: t.hash } }]; }));
      own = g.type.at.Description?.match(/^StageCraft Vision: (\S+)$/)?.[1]; if ([...parts.values()].some((x) => x.beam || x.model)) { t.own = new Map(); t.data = toB64(raw); for (const f of rig.fixtures) if (f.spec === t.spec) t.own.set(f.mode, parts.get(rootOf(g, f.mode))!); for (const o of rig.things) if (o.spec === t.spec) t.own.set(o.mode, parts.get(rootOf(g, o.mode))!); }
    } catch { /* unlesbar: dann gilt die Auswahl aus der Library */ }
    const mine = own ? lamps.find((l) => l.id === own) : undefined; t.choice = mine ? mine.id : t.own ? "datei" : match(t.spec, lamps)?.id ?? "";
  }
  const list = [...types.values()], loose = rig.things.filter((t) => !have.has(t.uuid) && !(t.spec && types.get(t.spec)?.own)), kinds = new Set(loose.map((t) => JSON.stringify(t.geo))).size;
  let how = !loose.length ? "nein" : kinds > MANY ? "ebene" : "einzeln";
  const go = h("button", { className: "main", id: "mvr-go", onclick: async () => {
    go.disabled = true; go.textContent = "Wird gesetzt …"; await pause();
    try {
      const made = how === "nein" ? { of: new Map(), things: [], files: {}, empty: 0 } : await solids({ ...rig, things: loose }, how === "ebene", pause), files: Record<string, string> = { ...made.files }, fresh: Part[] = [], keep: Record<string, string> = {};
      for (const t of list) if (t.choice === "datei") { files[t.hash] = t.data; fresh.push(...t.own!.values()); }
      for (const n of rig.extra.names) { const b = rig.read(n); if (b && b.length < 20e6) { const k = await hashOf(b); files[k] = toB64(b); keep[n] = k; } }
      if (ctx.plan() !== p) { ctx.close(); return; }
      p.files = { ...p.files, ...files }; const modes = ctx.modes(fresh), lib = new Map(lamps.map((l) => [l.id, l])); let r = { added: [] as Item[], changed: 0, skipped: 0 };
      const geared = rig.things.filter((t) => have.has(t.uuid) || (t.spec && types.get(t.spec)?.choice === "datei"));
      ctx.edit(() => {
        const groups = { ...p.groups }; r = mergeRig(p.items, p.parts, { fixtures: rig.fixtures, things: [...made.things, ...geared], groups: rig.groups }, (f) => { const t = types.get(f.spec); return t?.choice === "datei" ? t.own!.get(f.mode) : lib.get(t?.choice ?? ""); }, modes, (t) => made.of.get(t) ?? types.get(t.spec)?.own?.get(t.mode), groups); if (Object.keys(groups).length) p.groups = groups;
        const x = rig.extra; if (x.aux || x.user || x.layers.length || Object.keys(keep).length) p.mvr = { ...p.mvr, ...(x.aux ? { aux: x.aux } : {}), ...(x.user ? { user: x.user } : {}), ...(x.layers.length ? { layers: [...new Set([...(p.mvr?.layers ?? []), ...x.layers])] } : {}), ...(Object.keys(keep).length ? { files: { ...p.mvr?.files, ...keep } } : {}) };
      });
      ctx.close(); const n = r.added.filter((i) => isLamp(p.parts[i.part])).length, rest = r.added.length - n; if (r.added.length) { ctx.select(r.added.length < 200 ? r.added.map((i) => i.id) : []); ctx.fit(); }
      ctx.say([n && `${n} Lampen gesetzt`, rest && (how === "ebene" ? `${rest} Ebenen als 3D-Modell` : `${rest} Objekte gesetzt`), r.changed && `${r.changed} aktualisiert`, r.skipped && `${r.skipped} Lampen nicht übernommen`, made.empty && `${made.empty} Objekte ohne lesbares 3D-Modell`].filter(Boolean).join(", ") || "Alles war schon auf diesem Stand");
    } catch (e) { ctx.show(title, h("p", { className: "note" }, (e as Error).message)); }
  } }, "Übernehmen"), ready = () => { go.disabled = !known && how === "nein" && !list.some((t) => t.choice); }; ready();
  const pick = (t: Type) => h("select", { "aria-label": `Lampe für ${t.spec}`, onchange: (e: Event) => { t.choice = (e.target as HTMLSelectElement).value; ready(); } }, t.own && h("option", { value: "datei", selected: t.choice === "datei" }, "GDTF aus der Datei"), h("option", { value: "", selected: !t.choice }, "nicht übernehmen"), ...lamps.map((l) => h("option", { value: l.id, selected: t.choice === l.id }, l.name)));
  ctx.show(title, h("p", {}, [known && `${known} Lampen stehen schon im Plan und bekommen Lage, Nummer und Adresse aus der Datei.`, list.length && (list.some((t) => !t.own) ? "Wo die Datei keine brauchbaren Gerätedaten (GDTF) mitbringt, bitte prüfen, welche Lampe gemeint ist." : "Alle Geräte bringen ihre Daten (GDTF) mit.")].filter(Boolean).join(" ")),
    list.length ? h("ul", { id: "mvr-types" }, ...list.map((t) => h("li", {}, h("span", {}, `${t.n} × ${t.spec.replace(/@/g, " ")}`), pick(t)))) : null,
    loose.length ? h("label", { className: "mvr-rest" }, `${loose.length} weitere Objekte wie Traversen und Bühne`, h("select", { id: "mvr-things", onchange: (e: Event) => { how = (e.target as HTMLSelectElement).value; ready(); } }, h("option", { value: "einzeln", selected: how === "einzeln" }, "einzeln übernehmen"), h("option", { value: "ebene", selected: how === "ebene" }, "je Ebene zusammengefasst"), h("option", { value: "nein", selected: how === "nein" }, "nicht übernehmen"))) : null,
    loose.length ? h("p", { className: "muted" }, `Sie kommen als 3D-Modell in den Plan, ohne Gewicht, Traglast und Verbindungspunkte.${kinds > MANY ? ` Es sind ${kinds} verschiedene Modelle, einzeln wird der Plan träge.` : ""}`) : null, h("div", { className: "row" }, go));
}

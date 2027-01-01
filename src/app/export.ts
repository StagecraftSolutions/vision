// Lampen als GDTF-Dateien: einzeln und als Beilage einer MVR-Datei. Regeln: src/core/gdtfwrite.ts und mvr.ts
import type { DmxMode } from "../core/dmx.ts";
import { writeGdtf } from "../core/gdtfwrite.ts";
import { fromB64 } from "../core/gdtfs.ts";
import { GOBOS, motifs, optics, STATICS } from "../core/light.ts";
import { isLamp, plain, specOf, writeMvr } from "../core/mvr.ts";
import type { Item, Part, Plan } from "../core/plan.ts";
import { drawGobo } from "./gobos.ts";
import type { Viewer } from "./viewer.ts";

const pngs = new Map<string, Promise<Uint8Array>>(), known = new Set([...GOBOS, ...STATICS]);
const png = (name: string) => pngs.get(name) ?? pngs.set(name, new Promise((ok, no) => drawGobo(name, 512).toBlob((b) => (b ? void b.arrayBuffer().then((x) => ok(new Uint8Array(x))) : no(new Error("Gobo nicht gezeichnet"))), "image/png"))).get(name)!;
/** Modi, die an Lampen dieses Typs stehen, aber keine bekannte Belegung haben */
const named = (items: Item[], part: string) => [...new Map(items.flatMap((i) => (i.part === part && i.patch?.mode && i.patch.n ? [[i.patch.mode, { name: i.patch.mode, n: i.patch.n }] as const] : []))).values()];

/** Eigene GDTF-Datei des Geräts oder eine erzeugte. `file` liefert eingelesene Dateien */
export async function gdtfOf(p: Part, items: Item[], modes: DmxMode[], viewer: Viewer, file: (key: string) => string | undefined): Promise<Uint8Array | null> {
  if (p.gdtf) { const d = file(p.gdtf.file); return d ? fromB64(d) : null; }
  const o = optics(p), names = o ? [...(o.gobos ? motifs(o, 0) : []), ...(o.statics ? motifs(o, 1) : [])].map((m) => m[0]).filter((n) => known.has(n)) : [], pics = new Map<string, Uint8Array>(); for (const n of names) pics.set(n, await png(n));
  return writeGdtf(p, modes, await viewer.bodies(p), pics, named(items, p.id));
}
export const gdtfFile = (p: Part) => (p.gdtf ? p.gdtf.spec : specOf(p.name)).replace(/\.gdtf$/i, "");

export async function packMvr(plan: Plan, items: Item[], modes: Map<string, DmxMode[]>, viewer: Viewer, file: (key: string) => string | undefined): Promise<Uint8Array> {
  const gdtf = new Map<string, { name: string; data: Uint8Array; mode?: string }>(), taken = new Map<string, string>();
  for (const id of new Set(items.map((i) => i.part))) {
    const p = plan.parts[id]; if (!isLamp(p) && !p.gdtf) continue; const data = await gdtfOf(p, items, modes.get(id) ?? [], viewer, file); if (!data) continue;
    // Zwei verschiedene Dateien mit gleichem Namen dürfen sich im Paket nicht überschreiben
    const key = p.gdtf?.file ?? id, base = gdtfFile(p); let name = base; for (let k = 2; (taken.get(name.toLowerCase()) ?? key) !== key; k++) name = `${base} ${k}`; taken.set(name.toLowerCase(), key);
    gdtf.set(id, { name, data, ...(p.gdtf ? {} : { mode: plain(modes.get(id)?.[0]?.name ?? named(items, id)[0]?.name ?? "Default") }) });
  }
  const { files, of } = await viewer.glbs((p) => isLamp(p) || gdtf.has(p.id));
  return writeMvr(items, plan.parts, { files, of, gdtf, groups: plan.groups, mvr: plan.mvr, kept: (k) => { const d = file(k); return d ? fromB64(d) : null; } });
}

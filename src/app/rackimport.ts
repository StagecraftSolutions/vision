// Fenster „Aus der Rack-Manufaktur“: Dateien oder einen Projektordner lesen, Racks auswählen und übernehmen. Gelesen wird nur, geschrieben nie.
import { caseText, fromRack, keyOf, rackProjects, stateOf, titleOf, type RackProject } from "../core/rackfile.ts";
import type { Connectors } from "../core/panel.ts";
import type { Part, Plan } from "../core/plan.ts";
import type { Wiring } from "../core/wiring.ts";
import type { Sysboxx } from "../core/sysboxx.ts";
import type { Inlays } from "./library.ts";
import type { Key } from "../core/rackfile.ts";
import { h, type Child } from "./dom.ts";

export interface ImportCtx { parts: Map<string, Part>; keys: Map<string, Key>; connectors(): Promise<Connectors>; wiring(): Promise<Wiring>; inlays(): Promise<Inlays>; sysboxx(): Promise<Sysboxx>; docs(): Plan[]; show(...kids: Child[]): void; take(docs: Plan[]): Promise<void> }
const LABEL = { neu: "neu", da: "schon übernommen", neuer: "neuere Fassung", mehr: "jetzt mit Steckern, Texten und Kabeln", beides: "neuere Fassung, in Vision geändert" };

/** Alle JSON-Dateien eines Ordners und seiner Unterordner */
export async function walk(dir: FileSystemDirectoryHandle, deep = 3): Promise<File[]> {
  const out: File[] = [];
  for await (const [name, e] of dir.entries()) {
    if (e.kind === "file") { if (/\.json$/i.test(name)) out.push(await (e as FileSystemFileHandle).getFile()); }
    else if (deep > 0 && !name.startsWith(".")) out.push(...(await walk(e as FileSystemDirectoryHandle, deep - 1)));
  }
  return out;
}
export function rackImport(ctx: ImportCtx, first?: File[]): void {
  const canPick = typeof window.showDirectoryPicker === "function" && window.top === window.self;
  const files = h("input", { type: "file", accept: ".json", multiple: true, hidden: true, id: "rm-files", onchange: () => void read([...(files.files ?? [])]) });
  const tree = h("input", { type: "file", hidden: true, id: "rm-tree", onchange: () => void read([...(tree.files ?? [])].filter((f) => /\.json$/i.test(f.name))) }); tree.setAttribute("webkitdirectory", "");
  const pick = async () => { if (!canPick) { tree.click(); return; } try { await read(await walk(await window.showDirectoryPicker({ id: "rack-manufaktur", mode: "read" }))); } catch (e) { if ((e as Error).name !== "AbortError") start("Der Ordner lässt sich nicht lesen."); } };
  const start = (note = "", ...rest: Child[]) => ctx.show(note && h("p", { className: "note" }, note),
    h("p", { className: "muted" }, "Jedes Projekt wird ein Rack unter „Baugruppen“. Deine Dateien werden nur gelesen und bleiben, wie sie sind."),
    h("div", { className: "row" }, h("button", { className: rest.length ? "" : "main", onclick: () => void pick() }, "Projektordner wählen"), h("button", { onclick: () => files.click() }, "Dateien wählen"), files, tree),
    ...(rest.length ? rest : [h("p", { className: "muted" }, "Ohne Projektordner liegen die Projekte nur im Browser der Rack-Manufaktur. Dort unter „Alle Projekte“ alles in eine Datei sichern und die Datei hier wählen.")]));

  async function read(list: File[]) {
    const found = new Map<string, RackProject>(); let other = 0;
    for (const f of list) {
      const all = rackProjects(await f.text().catch(() => "")); if (!all.length) other++;
      // Dasselbe Projekt in mehreren Dateien: die neueste Fassung zählt
      for (const p of all) { const k = keyOf(p), old = found.get(k); if (!old || String(p.updated ?? "") > String(old.updated ?? "")) found.set(k, p); }
    }
    const cons = await ctx.connectors().catch(() => null), cables = (await ctx.wiring().catch(() => null))?.cables, inlays = (await ctx.inlays().catch(() => null))?.inlays, sys = await ctx.sysboxx().catch(() => null), docs = ctx.docs(), broken: string[] = [], rows = [...found.values()].flatMap((p) => { try { return [{ p, doc: fromRack(p, ctx.parts, ctx.keys, cons, cables, inlays, sys), ...now(p, docs) }]; } catch { broken.push(titleOf(p)); return []; } }).sort((a, b) => a.doc.name.localeCompare(b.doc.name, "de", { numeric: true }));
    if (!rows.length && !broken.length) { start(list.length ? "Darin ist kein Projekt der Rack-Manufaktur." : "Darin liegen keine Projektdateien."); return; }
    const on = new Set(rows.filter((r) => r.state !== "da")), go = h("button", { className: "main", id: "rm-go" }), tell = () => { go.textContent = on.size === 1 ? "1 Rack übernehmen" : `${on.size} Racks übernehmen`; go.disabled = !on.size; };
    go.onclick = async () => { go.disabled = true; try { await ctx.take([...on].map((r) => (r.state === "neuer" || r.state === "mehr" ? { ...r.doc, id: r.old!.id } : r.state === "neu" ? r.doc : { ...r.doc, name: `${r.doc.name} (aus Rack-Manufaktur)` }))); } catch (e) { start(`Übernehmen ist fehlgeschlagen: ${(e as Error).message}`); } };
    tell();
    start(broken.length ? `Nicht lesbar: ${broken.join(", ")}.` : "", h("ul", { id: "rm-list" }, ...rows.map((r) => h("li", {}, h("label", {}, h("input", { type: "checkbox", checked: on.has(r), onchange: (e: Event) => { if ((e.target as HTMLInputElement).checked) on.add(r); else on.delete(r); tell(); } }),
      h("span", {}, r.doc.name, " ", h("small", { className: "muted" }, `${caseText(r.doc)}, ${r.doc.items.length - 1} ${r.doc.items.length === 2 ? "Teil" : "Teile"}${r.p.updated ? `, ${new Date(r.p.updated).toLocaleDateString("de")}` : ""}`))), h("span", { className: `tag${r.state === "da" ? " da" : ""}`, title: r.state === "beides" ? "Deine Fassung in Vision bleibt, die neuere kommt als weiteres Rack dazu" : "" }, LABEL[r.state])))),
      h("div", { className: "row" }, go), other > 0 && h("p", { className: "muted" }, `${other} andere ${other === 1 ? "Datei" : "Dateien"} übersprungen.`));
  }
  const now = (p: RackProject, docs: Plan[]) => { const { state, doc } = stateOf(p, docs); return { state, old: doc }; };
  if (first) void read(first); else start();
}

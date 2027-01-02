// Ablage: Jede Änderung liegt sofort als Entwurf im Browser (IndexedDB). In eine Datei kommt sie erst beim Speichern:
// in den gewählten Ordner, sonst in eine einzelne Datei, sonst über Teilen oder Herunterladen. Regeln: src/core/filing.ts
import { classify, compare, stamp, type Filed } from "../core/filing.ts";
import { readPlan, type Level, type Plan } from "../core/plan.ts";

export interface Rec extends Filed { id: string; name: string; updated: string; plan: Plan }
/** Unterordner im gewählten Ordner. Designs von früher liegen direkt darin und bleiben dort, neue kommen nach „Projekte“, Locations nach „Locations“ (docs/speichern.md) */
const PROJECTS = "Projekte", LOCATIONS = "Locations", ROOMS = "Räume", DEPTH = 4;
/** Hier dürfen Designs liegen. macOS liefert Umlaute teils zerlegt, daher der Vergleich in NFC */
const DESIGNS = [PROJECTS, LOCATIONS, ROOMS];
/** Was hier liegt, ist eine Location. „Räume“ war früher dafür vorgesehen */
const housed = (path: string) => [LOCATIONS, ROOMS].includes(path.split("/")[0].normalize("NFC")) && path.includes("/");
const SUB: Record<Level, string> = { komponente: "Komponenten", baugruppe: "Baugruppen" };
const LEVELS = [undefined, "komponente", "baugruppe"] as const;

let dbp: Promise<IDBDatabase> | null = null;
const open = () => (dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open("stagecraft-vision", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("plans", { keyPath: "id" }); r.result.createObjectStore("meta"); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
async function rq<T>(store: "plans" | "meta", mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => { const r = f(db.transaction(store, mode).objectStore(store)); r.onsuccess = () => res(r.result as T); r.onerror = () => rej(r.error); });
}
export const meta = {
  get: <T>(k: string) => rq<T | undefined>("meta", "readonly", (s) => s.get(k)),
  set: (k: string, v: unknown) => rq<void>("meta", "readwrite", (s) => s.put(v, k)),
  del: (k: string) => rq<void>("meta", "readwrite", (s) => s.delete(k)),
};

const slug = (s: string) => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "plan";
export const fileName = (p: Plan) => `${slug(p.name)}_${p.id.slice(0, 6)}.json`;
const text = (p: Plan) => JSON.stringify(p, null, 1);
const TYPES: FilePickerAcceptType[] = [{ description: "Vision-Plan", accept: { "application/json": [".json"] } }];
export function download(p: Plan) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text(p)], { type: "application/json" })); a.download = fileName(p);
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** In der Datei liegt eine Fassung, die dieser Browser noch nicht kennt */
export class Conflict extends Error {
  theirs: Plan;
  constructor(theirs: Plan) { super("In der Datei liegt eine andere Fassung."); this.theirs = theirs; }
}

export class Store {
  dir: FileSystemDirectoryHandle | null = null;
  ready = false;
  readonly canPick = typeof window.showDirectoryPicker === "function" && window.top === window.self;
  readonly canFile = typeof window.showSaveFilePicker === "function" && window.top === window.self;
  /** Stand der Ablage je Plan. Ein unverändertes Beispiel steht nur hier */
  private info = new Map<string, Filed>();
  filed(id: string): Filed { let f = this.info.get(id); if (!f) this.info.set(id, (f = { file: "", dirty: true })); return f; }

  /** Ohne Angabe Designs und Locations */
  async all(level?: Level) { return (await this.every()).filter((r) => r.plan.level === level); }
  async every() { return (await rq<Rec[]>("plans", "readonly", (s) => s.getAll())).sort((a, b) => b.updated.localeCompare(a.updated)); }
  get(id: string) { return rq<Rec | undefined>("plans", "readonly", (s) => s.get(id)); }
  private put(p: Plan) { return rq<void>("plans", "readwrite", (s) => s.put({ ...this.filed(p.id), id: p.id, name: p.name, updated: p.updated, plan: p } satisfies Rec)); }

  /** Zuletzt gewählten Ordner merken. Der Browser verlangt nach einem Neustart meist einen Klick zum Verbinden. */
  async init() {
    for (const r of await this.every()) { const f = classify(r), { file, sum, base, dirty, example, how, handle } = f; this.info.set(r.id, { file, sum, base, dirty, example, how, handle }); if (f !== r) await this.put(r.plan); }
    this.dir = (await meta.get<FileSystemDirectoryHandle>("dir")) ?? null; if (this.dir) await this.connect(false);
  }
  async connect(ask: boolean) {
    if (!this.dir) return false;
    try { let p = await this.dir.queryPermission({ mode: "readwrite" }); if (p === "prompt" && ask) p = await this.dir.requestPermission({ mode: "readwrite" }); this.ready = p === "granted"; } catch { this.ready = false; }
    return this.ready;
  }
  async pick() {
    this.dir = await window.showDirectoryPicker({ id: "stagecraft-vision", mode: "readwrite" });
    this.ready = true; await meta.set("dir", this.dir);
  }
  async unlink() { this.dir = null; this.ready = false; await meta.del("dir"); }

  private async folder(level: Level | undefined, create = false): Promise<FileSystemDirectoryHandle | null> {
    if (!level) return this.dir;
    try { return await this.dir!.getDirectoryHandle(SUB[level], { create }); } catch (e) { if (create || (e as Error).name !== "NotFoundError") throw e; return null; }
  }
  /** `path` ist relativ zum Ordner der Ebene und darf Unterordner enthalten */
  private async place(at: FileSystemDirectoryHandle, path: string, create = false): Promise<[FileSystemDirectoryHandle, string]> {
    const way = path.split("/"), name = way.pop()!; for (const s of way) at = await at.getDirectoryHandle(s, { create }); return [at, name];
  }
  private async readFile(at: FileSystemDirectoryHandle | null, path: string): Promise<Plan | null> {
    try { if (!at) return null; const [dir, name] = await this.place(at, path); const p = readPlan(await (await (await dir.getFileHandle(name)).getFile()).text()); if (!p.level && housed(path)) p.venue = true; return p; } catch { return null; }
  }
  /** Alle JSON-Dateien samt Unterordnern. Direkt im gewählten Ordner zählen nur Dateien, „Projekte“, „Locations“ und „Räume“ */
  private async walk(at: FileSystemDirectoryHandle, root: boolean, way = "", depth = 0): Promise<string[]> {
    const out: string[] = []; for await (const [name, h] of at.entries()) {
      if (h.kind === "file") { if (/\.json$/i.test(name)) out.push(way + name); }
      else if (depth < DEPTH && !name.startsWith(".") && (!root || depth || DESIGNS.includes(name.normalize("NFC")))) out.push(...await this.walk(h as FileSystemDirectoryHandle, root, `${way}${name}/`, depth + 1));
    }
    return out;
  }
  /** Merkt den Stand im Browser. Ein Beispiel ohne eigene Änderungen braucht keinen Entwurf */
  async draft(plan: Plan) {
    const f = this.filed(plan.id); f.dirty = stamp(plan) !== f.sum;
    if (f.example && !f.dirty) await rq<void>("plans", "readwrite", (s) => s.delete(plan.id)); else await this.put(plan);
  }
  /** Der Plan entspricht jetzt seiner Datei und ist damit ein eigener Plan */
  async settle(plan: Plan, how: Filed["how"], more: Partial<Filed> = {}) {
    const f = this.filed(plan.id); delete f.example; Object.assign(f, { how, sum: stamp(plan), base: plan.updated, dirty: false }, more);
    await this.put(plan).catch(() => {});   // die Datei steht, auch wenn der Browser nichts behalten kann
  }
  /** Geöffnetes Beispiel anmelden: Dieser Stand gilt als unverändert */
  example(plan: Plan, key: string) { this.info.set(plan.id, { file: "", example: key, sum: stamp(plan), dirty: false }); }
  /** Entwurf zu einem Beispiel wird ein eigener Plan, noch ohne Datei */
  async own(plan: Plan) { this.info.set(plan.id, { file: "", dirty: true }); await this.put(plan); }

  /** Baugruppen und Komponenten: im Browser und, wenn verbunden, gleich im Ordner */
  async save(plan: Plan) { if (this.dir && this.ready) await this.write(plan); else await this.draft(plan); }
  private clash(there: Plan | null, plan: Plan) { const f = this.filed(plan.id); if (there && there.id === plan.id && there.updated !== f.base && stamp(there) !== stamp(plan)) throw new Conflict(there); }
  /** Schreibt in den Ordner. `force` überschreibt eine Fassung, die dieser Browser nicht kennt */
  async write(plan: Plan, force = false) {
    const f = this.filed(plan.id), at = (await this.folder(plan.level, true))!, old = f.file, name = (old ? old.slice(0, old.lastIndexOf("/") + 1) : plan.level ? "" : `${plan.venue ? LOCATIONS : PROJECTS}/`) + fileName(plan);
    if (!force) this.clash(await this.readFile(at, old || name), plan);
    const [dir, base] = await this.place(at, name, true), w = await (await dir.getFileHandle(base, { create: true })).createWritable();
    await w.write(text(plan)); await w.close();
    if (old && old !== name && (await this.readFile(at, old))?.id === plan.id) await dir.removeEntry(old.slice(old.lastIndexOf("/") + 1));
    await this.settle(plan, "ordner", { file: name });
  }
  /** Ohne Ordner: einzelne Datei, auf Handys über das Teilen-Menü, sonst als Download. Bricht die Person ab, kommt ein AbortError */
  async export(plan: Plan, force = false) {
    const f = this.filed(plan.id);
    if (this.canFile) {
      const known = f.handle && (await f.handle.requestPermission({ mode: "readwrite" }).catch(() => "denied")) === "granted" ? f.handle : null;
      const handle = known ?? await window.showSaveFilePicker({ suggestedName: fileName(plan), types: TYPES });
      if (known && !force) { let there: Plan | null = null; try { there = readPlan(await (await known.getFile()).text()); } catch { /* fehlt oder ist unlesbar: neu schreiben */ } this.clash(there, plan); }
      const w = await handle.createWritable(); await w.write(text(plan)); await w.close();
      await this.settle(plan, "datei", { handle }); return;
    }
    const file = new File([text(plan)], fileName(plan), { type: "application/json" });
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: plan.name });
    else download(plan);
    await this.settle(plan, "download");
  }
  /** Einzelne Datei wählen, in die sich danach zurückspeichern lässt */
  async open(): Promise<{ file: File; handle: FileSystemFileHandle }> { const [handle] = await window.showOpenFilePicker({ types: TYPES }); return { file: await handle.getFile(), handle }; }

  /** Ordner einlesen: neuere Dateien übernehmen, eigene Entwürfe behalten. `fill` schreibt, was noch keine Datei hat, `all` alles Fehlende. Ergebnis: übernommene Pläne. */
  async sync(fill: "" | "fill" | "all" = ""): Promise<Plan[]> {
    if (!this.dir || !this.ready) return [];
    const taken: Plan[] = [], seen = new Set<string>();
    for (const level of LEVELS) { const at = await this.folder(level); if (!at) continue;
      // Liegt derselbe Plan mehrfach im Ordner, zählt die neueste Fassung
      const found = new Map<string, [string, Plan]>(); for (const name of await this.walk(at, !level)) { const p = await this.readFile(at, name); if (p && p.level === level && !(found.get(p.id)?.[1].updated! >= p.updated)) found.set(p.id, [name, p]); }
      for (const [name, p] of found.values()) {
      const old = await this.get(p.id), f = this.filed(p.id), what = compare(p, old && { ...f, plan: old.plan }); seen.add(p.id);
      if (what === "nehmen") { await this.settle(p, "ordner", { file: name }); taken.push(p); }
      else if (what === "gleich") { if (f.dirty || f.file !== name || f.base !== p.updated) await this.settle(p, "ordner", { file: name }); }
      else { Object.assign(f, { file: name, dirty: true }); if (what === "behalten") f.base = p.updated; await this.put(old!.plan); }
    } }
    if (fill) for (const r of await this.every()) if (!seen.has(r.id) && !r.example && (fill === "all" || !r.file)) await this.write(r.plan);
    return taken;
  }
  async remove(id: string) {
    const r = await this.get(id);
    if (r?.file && this.dir && this.ready) { const at = await this.folder(r.plan.level); if (at && (await this.readFile(at, r.file))?.id === id) { const [dir, name] = await this.place(at, r.file); await dir.removeEntry(name); } }
    await rq<void>("plans", "readwrite", (s) => s.delete(id)); this.info.delete(id);
  }
}

// Ablage: jeder Plan liegt im Browser (IndexedDB) und, wenn gewählt, als Datei in einem lokalen Ordner.
// Gleiches Prinzip wie der Projektordner der Rack-Manufaktur: Dateien im Ordner, neuere Fassung gewinnt.
import { readPlan, type Level, type Plan } from "../core/plan.ts";

export interface Rec { id: string; name: string; updated: string; file: string; plan: Plan }
/** Designs liegen wie bisher direkt im Ordner, Komponenten und Baugruppen in eigenen Unterordnern (docs/bausteine.md) */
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
const content = (p: Plan) => JSON.stringify({ ...p, updated: "" });

/** Im Ordner liegt eine Fassung, die dieser Browser noch nicht kennt */
export class Conflict extends Error {
  theirs: Plan;
  constructor(theirs: Plan) { super("Im Ordner liegt eine neuere Fassung."); this.theirs = theirs; }
}

export class Store {
  dir: FileSystemDirectoryHandle | null = null;
  ready = false;
  readonly canPick = typeof window.showDirectoryPicker === "function" && window.top === window.self;

  /** Ohne Angabe nur Designs */
  async all(level?: Level) { return (await this.every()).filter((r) => r.plan.level === level); }
  private async every() { return (await rq<Rec[]>("plans", "readonly", (s) => s.getAll())).sort((a, b) => b.updated.localeCompare(a.updated)); }
  get(id: string) { return rq<Rec | undefined>("plans", "readonly", (s) => s.get(id)); }
  private put(r: Rec) { return rq<void>("plans", "readwrite", (s) => s.put(r)); }

  /** Zuletzt gewählten Ordner merken. Der Browser verlangt nach einem Neustart meist einen Klick zum Verbinden. */
  async init() { this.dir = (await meta.get<FileSystemDirectoryHandle>("dir")) ?? null; if (this.dir) await this.connect(false); }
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
  private async readFile(at: FileSystemDirectoryHandle | null, name: string): Promise<Plan | null> {
    try { return at && readPlan(await (await (await at.getFileHandle(name)).getFile()).text()); } catch { return null; }
  }
  /** Speichert im Browser und im Ordner. `force` überschreibt eine unbekannte neuere Fassung im Ordner. */
  async save(plan: Plan, force = false) {
    const old = await this.get(plan.id), rec: Rec = { id: plan.id, name: plan.name, updated: plan.updated, file: old?.file ?? "", plan };
    if (this.dir && this.ready) {
      const at = (await this.folder(plan.level, true))!, name = fileName(plan), there = await this.readFile(at, rec.file || name);
      if (there && !force && there.id === plan.id && there.updated > (old?.updated ?? "") && content(there) !== content(plan)) { await this.put({ ...rec, updated: old?.updated ?? "" }); throw new Conflict(there); }
      const w = await (await at.getFileHandle(name, { create: true })).createWritable();
      await w.write(JSON.stringify(plan, null, 1)); await w.close();
      if (rec.file && rec.file !== name && (await this.readFile(at, rec.file))?.id === plan.id) await at.removeEntry(rec.file);
      rec.file = name;
    }
    await this.put(rec);
  }
  /** Ordner und Browser abgleichen: neuere Dateien übernehmen, fehlende schreiben. Ergebnis: übernommene Pläne. */
  async sync(): Promise<Plan[]> {
    if (!this.dir || !this.ready) return [];
    const taken: Plan[] = [], seen = new Set<string>();
    for (const level of LEVELS) { const at = await this.folder(level); if (at) for await (const [name, h] of at.entries()) {
      if (h.kind !== "file" || !/\.json$/i.test(name)) continue;
      const p = await this.readFile(at, name);
      if (!p || p.level !== level) continue;
      const old = await this.get(p.id);
      if (!old || p.updated > old.updated) { await this.put({ id: p.id, name: p.name, updated: p.updated, file: name, plan: p }); taken.push(p); seen.add(p.id); }
      else if (p.updated === old.updated) { if (old.file !== name) await this.put({ ...old, file: name }); seen.add(p.id); }
    } }
    for (const r of await this.every()) if (!seen.has(r.id)) await this.save(r.plan);
    return taken;
  }
  async remove(id: string) {
    const r = await this.get(id);
    if (r?.file && this.dir && this.ready) { const at = await this.folder(r.plan.level); if (at && (await this.readFile(at, r.file))?.id === id) await at.removeEntry(r.file); }
    await rq<void>("plans", "readwrite", (s) => s.delete(id));
  }
}

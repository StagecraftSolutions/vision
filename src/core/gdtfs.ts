// Gelesene GDTF-Dateien eines Plans. Der Plan behält nur die Datei selbst, Modell, DMX-Modi und Gobos entstehen daraus bei Bedarf. docs/gdtf.md
import { gdtfImage, gdtfPart, readGdtf, rootOf, type Built, type Gdtf } from "./gdtf.ts";
import type { DmxMode } from "./dmx.ts";
import type { Part, Plan } from "./plan.ts";

export const fromB64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export function toB64(u: Uint8Array): string { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }
/** Kennung einer Datei: gleicher Inhalt, gleiche Kennung */
export async function hashOf(raw: Uint8Array): Promise<string> { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", raw as Uint8Array<ArrayBuffer>)).slice(0, 16)].map((x) => x.toString(16).padStart(2, "0")).join(""); }

export class Gdtfs {
  private raw: (file: string) => string | undefined; private read = new Map<string, Gdtf | null>(); private made = new Map<string, Built | null>(); private listed = new Map<string, DmxMode[]>();
  constructor(raw: (file: string) => string | undefined) { this.raw = raw; }
  get(file: string): Gdtf | null {
    if (this.read.has(file)) return this.read.get(file)!; const d = this.raw(file); if (!d) return null;
    let g: Gdtf | null = null; try { g = readGdtf(fromB64(d)); } catch { /* bleibt als Kasten stehen */ } this.read.set(file, g); return g;
  }
  built(file: string, root?: string): Built | null {
    const g = this.get(file); if (!g) return null; const r = root && g.roots.includes(root) ? root : g.roots[0] ?? "", key = `${file}#${r}`; if (this.made.has(key)) return this.made.get(key)!;
    let b: Built | null = null; try { b = gdtfPart(g, file, r); b.part.make = { kind: "gdtf", name: g.name, file }; } catch { /* zu groß oder unlesbar */ } this.made.set(key, b); return b;
  }
  /** 3D-Modell zu einem Schlüssel `Datei#Bauform` */
  glb(key: string): Uint8Array<ArrayBuffer> | null { const [file, ...root] = key.split("#"), b = this.built(file, root.join("#")); return b ? new Uint8Array(b.glb()) : null; }
  image(file: string, name: string): Uint8Array | null { const g = this.get(file); return g && gdtfImage(g, name); }
  /** Alle Modi der Datei, die der eigenen Bauform zuerst */
  modes(p: Part): DmxMode[] {
    if (!p.gdtf) return []; const g = this.get(p.gdtf.file); if (!g) return []; const key = `${p.gdtf.file}#${p.gdtf.root}`;
    return this.listed.get(key) ?? this.listed.set(key, [p.gdtf.root, ...g.roots.filter((r) => r !== p.gdtf!.root)].flatMap((r) => this.built(p.gdtf!.file, r)?.modes ?? []).filter((m) => m.n > 0)).get(key)!;
  }
  private last: [Map<string, DmxMode[]>, string, Map<string, DmxMode[]>] | null = null;
  /** Die Modi der Library, ergänzt um die der GDTF-Dateien im Plan */
  all(lib: Map<string, DmxMode[]>, parts: Iterable<Part>): Map<string, DmxMode[]> {
    const own = [...parts].filter((p) => p.gdtf), key = own.map((p) => p.id).join(); if (!own.length) return lib; if (this.last && this.last[0] === lib && this.last[1] === key) return this.last[2];
    const m = new Map([...lib, ...own.map((p) => [p.id, this.modes(p)] as const)]); this.last = [lib, key, m]; return m;
  }
  /** Gehört der gewählte Modus zu einer anderen Bauform, bekommt das Objekt deren Teil */
  settle(plan: Pick<Plan, "items" | "parts">): void {
    for (const i of plan.items) { const p = plan.parts[i.part], n = p.gdtf && i.patch?.mode && this.variant(p, i.patch.mode); if (n) { plan.parts[n.id] ??= n; i.part = n.id; } }
  }
  variant(p: Part, mode: string): Part | null {
    const g = p.gdtf && this.get(p.gdtf.file); if (!g || g.roots.length < 2) return null; const root = rootOf(g, mode); if (root === p.gdtf!.root) return null;
    const b = this.built(p.gdtf!.file, root); return b && structuredClone(b.part);
  }
}

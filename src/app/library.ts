// Verbindung zur Library: Artikel laden, für den Betrieb ohne Netz merken.
import type { Part } from "../core/plan.ts";
import { entries, ownEntry, type Category, type Entry } from "../core/catalog.ts";
import { EXAMPLES, goodsOf, type Article } from "../core/parts.ts";
import { readTables, setTables, type Table } from "../core/truss.ts";
import type { DmxMode } from "../core/dmx.ts";
import type { Goods } from "../core/order.ts";
import type { Sysboxx } from "../core/sysboxx.ts";
import { withDolly } from "../core/rack.ts";
import { rackKeys, type Key } from "../core/rackfile.ts";
import type { Connectors } from "../core/panel.ts";
import type { DeviceView, Io, Kit, Wiring } from "../core/wiring.ts";
import { meta } from "./store.ts";

const DEFAULT = "https://library.stagecraft.solutions/api/v1/";
/** ?library=http://localhost:8752/api/v1/ schaltet auf eine andere Library um (gemerkt), ?library=default zurück */
function base(): string {
  const q = new URLSearchParams(location.search).get("library");
  try {
    if (q === "default") localStorage.removeItem("vision.library");
    else if (q && /^https?:$/.test(new URL(q).protocol)) localStorage.setItem("vision.library", q.replace(/\/*$/, "/"));
    return localStorage.getItem("vision.library") ?? DEFAULT;
  } catch { return DEFAULT; }
}
interface Named { n: string; short?: string; mk?: string; info?: string; url?: string }
export interface Inlays { inlays: Record<string, Named & { inlay: { w: number; d: number; h: number; mic?: string; pack?: string; gear?: { t: string }[] } }>; handhelds: Record<string, Named & { handheld: { family: string; capsule: string } }>; bodypacks: Record<string, Named>; capsules: Record<string, Named & { capsule: { family: string } }> }
interface Data { tables?: Record<string, Table>; commit: string; commitDate: string; articles: Article[]; taxonomy?: Category[] }

export class Library {
  readonly base = base();
  parts = new Map<string, Part>(EXAMPLES.map((p) => [p.id, p]));
  /** Alles für die Teileauswahl, auch Artikel ohne Maße */
  entries: Entry[] = EXAMPLES.map(ownEntry);
  /** Schlüssel der Rack-Manufaktur, um ihre Projekte zu lesen */
  keys = new Map<string, Key>();
  /** Artikelnummern, Bezugsquellen und Richtpreise */
  goods = new Map<string, Goods>(); /** Kleinmaterial für Racks */ small: Goods[] = [];
  /** DMX-Modi der Lampen */
  modes = new Map<string, DmxMode[]>();
  /** Anschlüsse der Geräte */
  private io = new Map<string, Io>(); private views = new Map<string, DeviceView | null>(); private wires: Promise<Wiring> | null = null;
  tree: Category[] = [];
  private from: Entry[] = EXAMPLES.map(ownEntry); private own: Part[] = [];
  commit = ""; date = ""; checked = 0;
  state: "laden" | "aktuell" | "gemerkt" | "fehlt" = "laden";

  private use(d: Data) {
    this.from = [...d.articles.flatMap(entries), ...EXAMPLES.map(ownEntry)]; this.mix();
    if (d.tables) setTables(d.tables); this.tree = d.taxonomy ?? []; this.keys = rackKeys(d.articles); this.io = new Map(d.articles.flatMap((a) => (a.io ? [[a.id, a.io]] : []))); this.views.clear();
    this.modes = new Map(d.articles.flatMap((a) => { const l = (a.dmx?.modes ?? []).filter((m) => m.name && m.footprint > 0).map((m) => ({ name: m.name, n: m.footprint, channels: m.channels ?? [] })); return l.length ? [[a.id, l] as const] : []; }));
    this.goods = new Map(d.articles.flatMap(goodsOf).map((g) => [g.id, g])); this.small = [...this.keys].flatMap(([k, x]) => (k.startsWith("acc:") && this.goods.has(x.id) ? [this.goods.get(x.id)!] : []));
    this.commit = d.commit; this.date = d.commitDate;
  }
  /** Eigene Komponenten stehen in der Teileauswahl neben denen der Library */
  setOwn(parts: Part[]) { this.own = parts; this.mix(); }
  private mix() {
    this.entries = [...this.own.map((p) => ({ id: p.id, name: p.name, folder: "eigene", path: ["Eigene Komponenten"], ...(p.weightKg ? { kg: p.weightKg } : {}), part: p })), ...this.from];
    this.parts = new Map(this.entries.flatMap((e) => (e.part ? [[e.id, e.part]] : [])));
    for (const p of [...this.parts.values()]) if (p.bay?.body?.dolly) { const d = withDolly(p); this.parts.set(d.id, d); }
  }
  async load() {
    this.checked = Date.now();
    const key = `library:${this.base}`;
    try {
      const [r, c, s] = await Promise.all([fetch(`${this.base}articles.json`, { cache: "no-cache" }), fetch(`${this.base}categories.json`, { cache: "no-cache" }).catch(() => null), fetch(`${this.base}mount-systems.json`, { cache: "no-cache" }).catch(() => null)]);
      if (!r.ok) throw new Error(String(r.status));
      const d = (await r.json()) as Data;
      if (!Array.isArray(d.articles)) throw new Error("unlesbar");
      const tree = c?.ok ? ((await c.json().catch(() => null)) as { taxonomy?: Category[] } | null)?.taxonomy : null;
      if (Array.isArray(tree)) d.taxonomy = tree;
      const sys = s?.ok ? ((await s.json().catch(() => null)) as { mountSystems?: Parameters<typeof readTables>[0] } | null)?.mountSystems : null; if (sys) d.tables = readTables(sys);
      this.use(d); this.state = "aktuell";
      await meta.set(key, d).catch(() => {});
    } catch {
      const d = await meta.get<Data>(key).catch(() => undefined);
      if (d) { this.use(d); this.state = "gemerkt"; } else this.state = "fehlt";
    }
  }
  private cons: Promise<Connectors> | null = null;
  /** Steckverbinder mit Lochbild und Einbautiefe, geladen beim ersten Gebrauch und für den Betrieb ohne Netz gemerkt */
  connectors(): Promise<Connectors> {
    const url = `${this.base}rackmanufaktur/connectors.json`, key = `stecker:${this.base}`;
    return (this.cons ??= fetch(url, { cache: "no-cache" }).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); const d = (await r.json()) as Connectors; if (!d?.connectors || !d.types) throw new Error("unlesbar"); await meta.set(key, d).catch(() => {}); return d; })
      .catch(async (e) => { const d = await meta.get<Connectors>(key).catch(() => undefined); if (d) return d; this.cons = null; throw e; }));
  }
  /** Steckgesichter, Kabel und Kabelstecker, wie `connectors` für den Betrieb ohne Netz gemerkt */
  wiring(): Promise<Wiring> {
    const key = `kabel:${this.base}`;
    return (this.wires ??= fetch(`${this.base}rackmanufaktur/wiring.json`, { cache: "no-cache" }).then(async (r) => {
      if (!r.ok) throw new Error(String(r.status)); const { faces, terminations, ioFaces, cables, plugs, models3d } = (await r.json()) as Wiring; if (!faces || !ioFaces || !cables || !plugs) throw new Error("unlesbar");
      const d: Wiring = { faces, terminations: terminations ?? {}, ioFaces, cables, plugs, ...(models3d ? { models3d } : {}) }; await meta.set(key, d).catch(() => {}); return d;
    }).catch(async (e) => { const d = await meta.get<Wiring>(key).catch(() => undefined); if (d) return d; this.wires = null; throw e; }));
  }
  /** 3D-Formen der Stecker, Schalter und Anschlüsse, null bei einer älteren Library */
  forms(): Promise<unknown> { return this.wiring().then((w) => w.models3d ?? null, () => null); }
  /** Alles für die Verkabelung dieser Teile. Ohne maßstäbliche Ansicht verteilen sich die Anschlüsse gleichmäßig */
  async kit(parts: Iterable<Part>): Promise<Kit> {
    const [wiring, cons] = await Promise.all([this.wiring(), this.connectors(), ...[...parts].map(async (p) => {
      if (this.views.has(p.id) || !this.io.has(p.id) || !p.model || !("view" in p.model)) return;
      const v = await fetch(this.viewUrl(p.model.view)).then((r) => (r.ok ? r.json() : null)).then((x) => (x?.view ?? null) as DeviceView | null, () => undefined); if (v !== undefined) this.views.set(p.id, v);
    })]);
    return { wiring, cons, io: (id) => this.io.get(id), view: (id) => this.views.get(id) };
  }
  private box: Promise<Inlays> | null = null;
  /** Inlays für Schubladen mit Handsendern, Taschensendern und Kapseln */
  inlays(): Promise<Inlays> {
    const key = `schubladen:${this.base}`;
    return (this.box ??= fetch(this.drawUrl, { cache: "no-cache" }).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); const { inlays, handhelds, bodypacks, capsules } = (await r.json()) as Inlays, d = { inlays: inlays ?? {}, handhelds: handhelds ?? {}, bodypacks: bodypacks ?? {}, capsules: capsules ?? {} }; await meta.set(key, d).catch(() => {}); return d; })
      .catch(async (e) => { const d = await meta.get<Inlays>(key).catch(() => undefined); if (d) return d; this.box = null; throw e; }));
  }
  private sys: Promise<Sysboxx> | null = null;
  /** Frontbleche der SYSBOXX */
  sysboxx(): Promise<Sysboxx> {
    const key = `sysboxx:${this.base}`;
    return (this.sys ??= fetch(`${this.base}rackmanufaktur/sysboxx.json`, { cache: "no-cache" }).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); const { plates } = (await r.json()) as Sysboxx; if (!plates) throw new Error("unlesbar"); const d = { plates }; await meta.set(key, d).catch(() => {}); return d; })
      .catch(async (e) => { const d = await meta.get<Sysboxx>(key).catch(() => undefined); if (d) return d; this.sys = null; throw e; }));
  }
  /** Maße für die Zeichnung von Schubladen und Wannen */
  get drawUrl() { return `${this.base}rackmanufaktur/parts.json`; }
  modelUrl(file: string) { return `${this.base}media/${encodeURIComponent(file)}`; }
  viewUrl(id: string) { return `${this.base}views/${encodeURIComponent(id)}.json`; }
  get hasDecks() { return [...this.parts.values()].some((p) => p.origin === "top"); }
}

// Abgleich zwischen Plan und Materialliste in StageCraft. Die Liste sagt, was und wie viel, der Plan sagt, wo. Beschreibung: docs/stagecraft.md
import { activeItems, type Item, type Layer, type Part, type Plan, type Vec3 } from "./plan.ts";

/** Antwort von `vision-material`, Maße in cm */
export interface Article { id: string; code: string | null; name: string; kind: "item" | "set" | "case" | "rack" | "consumable"; libraryId: string | null; lengthCm: number | null; widthCm: number | null; heightCm: number | null; weightKg: number | null; stock: number | null; free: number | null }
export interface Line { id: string; parentLineId: string | null; groupId: string | null; name: string; qty: number; pricedQty: number | null; kind: string; articleId: string | null }
export interface Material { start: string; end: string; groups: { id: string; name: string }[]; lines: Line[]; articles: Article[]; /** Positionen mit offenem Preis, auch solche mit Menge 0 */ openPrices?: number }
/** Antwort von `vision-set`: Aufbau und Inhalt eines Sets, Cases oder Racks */
export interface Box { id: string; code: string | null; name: string; kind: "set" | "case" | "rack"; ownPrice: boolean; rev: number; data: unknown; contentRev: string; updatedBy: string | null; components: (Omit<Article, "id" | "stock" | "free"> & { articleId: string; qty: number })[] }
/** Der Inhalt als Materialliste, damit derselbe Abgleich gilt */
export const contentOf = (b: Box): Material => ({ start: "", end: "", groups: [], lines: b.components.map((c) => ({ id: c.articleId, parentLineId: null, groupId: null, name: c.name, qty: c.qty, pricedQty: null, kind: "rental", articleId: c.articleId })), articles: b.components.map(({ articleId, qty: _, ...c }) => ({ ...c, id: articleId, stock: null, free: null })) });
/** Neuer Inhalt nach den Änderungen. Was Vision nicht setzen kann, bleibt darin */
export function refilled(b: Box, changes: Change[]): { articleId: string; qty: number }[] {
  const n = new Map(b.components.map((c) => [c.articleId, c.qty])); for (const c of changes) n.set((c.lineId ?? c.articleId)!, c.qty);
  return [...n].filter(([, qty]) => qty > 0).map(([articleId, qty]) => ({ articleId, qty }));
}
/** Artikel aus dem Equipment, die mit der Library verknüpft sind. Darüber findet ein neues Teil seinen Artikel */
export interface Known { id: string; name: string; libraryId: string }
export interface Change { lineId?: string; articleId?: string; qty: number; group?: string }

/**
 * Stand je Artikel, liegt im Plan neben den Objekten und nicht im Rückgängig.
 * `list`: Menge der Liste beim letzten Abgleich, `placed`: gesetzt beim letzten Abgleich,
 * `aside`: nicht zugeordnet, `over`: gesetzt, aber in der Liste gestrichen.
 */
export interface Count { list: number; placed: number; aside: number; over: number }
export const validStock = (s: unknown): boolean => !!s && typeof s === "object" && !Array.isArray(s) && Object.values(s).every((c) => !!c && ["list", "placed", "aside", "over"].every((k) => Number.isInteger(c[k]) && c[k] >= 0));
/** Was der Plan insgesamt braucht */
export const wanted = (c: Count): number => c.placed - c.over + c.aside;

const OWN = "sc_";
/** Findet zu einem Objekt den Artikel in StageCraft */
export class Index {
  readonly articles: Map<string, Article>; private by = new Map<string, string>(); readonly names = new Map<string, string>();
  private pairs = new Set<string>();
  constructor(m: Material, known: Known[] = []) {
    this.articles = new Map(m.articles.map((a) => [a.id, a]));
    // Was schon in der Liste steht, geht vor
    for (const a of [...m.articles, ...known]) { if (!this.names.has(a.id)) this.names.set(a.id, a.name); if (a.libraryId && !this.by.has(a.libraryId)) this.by.set(a.libraryId, a.id); }
    for (const a of [...m.articles, ...known]) if (a.libraryId) this.pairs.add(`${a.id}|${a.libraryId}`);
  }
  of(i: Item): string | undefined {
    if (i.part.startsWith(OWN)) return i.part.slice(OWN.length);
    return i.article && this.pairs.has(`${i.article}|${i.part}`) ? i.article : this.by.get(i.part);
  }
}
const ours = (plan: Plan) => activeItems(plan).filter((i) => !i.house);
function tally(plan: Plan, x: Index): Map<string, Item[]> { const m = new Map<string, Item[]>(); for (const i of ours(plan)) { const a = x.of(i); if (a) (m.get(a) ?? m.set(a, []).get(a)!).push(i); } return m; }
/** Mengen der Liste. Ein Set selbst ist nichts zum Hinstellen, sein Inhalt schon */
export function listed(m: Material): Map<string, number> {
  const kind = new Map(m.articles.map((a) => [a.id, a.kind])), out = new Map<string, number>();
  for (const l of m.lines) if (l.articleId && kind.get(l.articleId) !== "set") out.set(l.articleId, (out.get(l.articleId) ?? 0) + Math.max(0, Math.floor(l.qty)));
  return out;
}

/** Was im Plan gesetzt oder gelöscht wurde, seit zuletzt gezählt wurde */
export function recount(plan: Plan, x: Index): void {
  const now = tally(plan, x), stock = (plan.stock ??= {});
  for (const id of new Set([...Object.keys(stock), ...now.keys()])) {
    const c = (stock[id] ??= { list: 0, placed: 0, aside: 0, over: 0 }), n = now.get(id)?.length ?? 0, d = n - c.placed;
    if (d > 0) c.aside -= Math.min(c.aside, d); else if (d < 0) c.over -= Math.min(c.over, -d);
    c.placed = n; if (!n && !c.list && !c.aside) delete stock[id];
  }
}
/** Übernimmt den Stand der Liste: Mehr wird „nicht zugeordnet“, weniger nimmt erst davon und markiert dann „zu viel“ */
export function reconcile(plan: Plan, m: Material, x: Index): void {
  recount(plan, x); const list = listed(m), stock = plan.stock!;
  // Beim ersten Abgleich gilt Gesetztes als Teil der Liste, erst was darüber hinausgeht, ist neu
  for (const id of new Set([...Object.keys(stock), ...list.keys()])) {
    const c = (stock[id] ??= { list: 0, placed: 0, aside: 0, over: 0 }), n = list.get(id) ?? 0, first = !c.list && !c.over && !c.aside && c.placed > 0;
    if (n === wanted(c)) c.list = n;   // beide Seiten sind sich einig, auch nach einem abgebrochenen Speichern
    else if (first) c.aside = Math.max(0, n - c.placed);
    else if (n > c.list) { const d = n - c.list, back = Math.min(c.over, d); c.over -= back; c.aside += d - back; }
    else { let d = c.list - n; const a = Math.min(c.aside, d); c.aside -= a; d -= a; c.over = Math.min(c.placed, c.over + d); }
    c.list = n; if (!n && !c.placed && !c.aside) delete stock[id];
  }
}
/** Legt Objekte zurück: Die Liste bleibt, sie stehen wieder unter „nicht zugeordnet“. Ergebnis: wie viele */
export function shelve(plan: Plan, ids: Set<string>, x: Index): number {
  recount(plan, x); let n = 0;
  const live = new Set(ours(plan).map((i) => i.id)), gone = new Set<string>();
  for (const i of plan.items) { const a = ids.has(i.id) && !i.locked && live.has(i.id) ? x.of(i) : undefined, c = a && plan.stock![a]; if (!c) continue; gone.add(i.id); c.placed--; if (c.over) c.over--; else c.aside++; n++; }
  plan.items = plan.items.filter((i) => !gone.has(i.id)); return n;
}

/** Name der Materialgruppe je Ebene. Ohne Eintrag gilt die Standardgruppe des Artikels */
const GROUP: Partial<Record<Layer, string>> = { buehne: "Bühne", geruest: "Gerüst", dach: "Bühne", traversen: "Traversen", licht: "Licht", ton: "Ton", video: "Video" };
export interface Step { article: string; name: string; from: number; to: number; /** lässt sich nicht senken, weil es in einem Set steckt */ stuck: number }
/** Was sich in der Liste ändern muss, damit sie zum Plan passt */
export function steps(plan: Plan, m: Material, x: Index): { rows: Step[]; changes: Change[] } {
  const rows: Step[] = [], changes: Change[] = [], have = listed(m), items = tally(plan, x);
  for (const [id, c] of Object.entries(plan.stock ?? {})) {
    const from = have.get(id) ?? 0, to = Math.max(0, wanted(c)); if (from === to) continue;
    const top = m.lines.filter((l) => l.articleId === id && !l.parentLineId); let d = to - from;
    if (d > 0) {
      const part = items.get(id)?.[0], group = part && GROUP[plan.parts[part.part].layer];
      changes.push(top[0] ? { lineId: top[0].id, qty: top[0].qty + d } : { articleId: id, qty: d, ...(group ? { group } : {}) }); d = 0;
    } else for (const l of [...top].reverse()) { const k = Math.min(Math.floor(l.qty), -d); if (k > 0) { changes.push({ lineId: l.id, qty: l.qty - k }); d += k; } }
    rows.push({ article: id, name: x.names.get(id) ?? "Artikel", from, to, stuck: d ? -d : 0 });
  }
  return { rows: rows.sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true })), changes };
}

export interface Short { article: string; name: string; placed: number; free: number }
/** Gesetzt, aber im Zeitraum nicht so oft frei */
export function shortages(plan: Plan, x: Index): Short[] {
  return Object.entries(plan.stock ?? {}).flatMap(([id, c]) => { const free = x.articles.get(id)?.free; return free != null && c.placed > free ? [{ article: id, name: x.names.get(id)!, placed: c.placed, free }] : []; });
}
/** Objekte, die rot erscheinen: über dem freien Bestand oder in der Liste gestrichen. Es trifft die zuletzt gesetzten */
export function flagged(plan: Plan, x: Index): string[] {
  const items = tally(plan, x);
  return Object.entries(plan.stock ?? {}).flatMap(([id, c]) => { const l = items.get(id) ?? [], free = x.articles.get(id)?.free, n = Math.min(l.length, Math.max(c.over, free != null ? l.length - Math.max(0, free) : 0)); return n > 0 ? l.slice(-n).map((i) => i.id) : []; });
}
/** Steht im Plan, hat in StageCraft aber keinen Artikel und geht deshalb nicht in die Liste */
export function strangers(plan: Plan, x: Index): { name: string; count: number }[] {
  const n = new Map<string, number>(); for (const i of ours(plan)) if (!x.of(i)) n.set(i.part, (n.get(i.part) ?? 0) + 1);
  return [...n].map(([p, count]) => ({ name: plan.parts[p].name, count }));
}
export const unpriced = (m: Material): Line[] => m.lines.filter((l) => l.pricedQty !== null && l.pricedQty !== l.qty);

const LAYER: [RegExp, Layer][] = [[/gerüst/i, "geruest"], [/bühne|podest/i, "buehne"], [/travers|rigging/i, "traversen"], [/dach/i, "dach"], [/licht|beleucht/i, "licht"], [/\bton\b|audio|tontechnik/i, "ton"], [/video|led/i, "video"], [/rack/i, "racks"], [/backline|instrument/i, "backline"], [/zelt|absperr|gelände/i, "gelaende"]];
/** Welche Maße fehlen, damit sich der Artikel als Kasten setzen lässt */
export const gaps = (a: Article): string[] => ([["Länge", a.lengthCm], ["Breite", a.widthCm], ["Höhe", a.heightCm]] as const).filter(([, v]) => !v || v <= 0).map(([n]) => n);
/** Artikel ohne Gerät in der Library: ein Kasten nach den Maßen in StageCraft */
export function boxed(a: Article, m?: Material): Part | null {
  if (gaps(a).length) return null;
  const line = m?.lines.find((l) => l.articleId === a.id), group = m?.groups.find((g) => g.id === line?.groupId)?.name ?? "";
  const layer = a.kind === "rack" ? "racks" : LAYER.find(([r]) => r.test(group))?.[1] ?? "sonstiges", size = [a.lengthCm!, a.heightCm!, a.widthCm!].map((x) => Math.round(x * 100) / 10) as Vec3;
  return { id: `${OWN}${a.id}`, name: a.name, layer, size, ...(a.weightKg ? { weightKg: a.weightKg } : {}), docks: [], rails: [], origin: "bottom", info: "Kasten nach den Maßen in StageCraft", source: "eigen" };
}

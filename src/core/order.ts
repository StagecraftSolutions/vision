// Stückliste mit Artikelnummern, Bezugsquellen und Preisen, dazu Bestelltexte und Anfrage. Beschreibung: docs/stueckliste.md
// Richtpreise kommen zur Laufzeit aus der Library, eigene Angaben stehen im Plan. Im Repo stehen keine Preise.
import { gridOf, type Connectors } from "./panel.ts";
import type { Item, Part } from "./plan.ts";
import { isCut, plainId, railOf, units } from "./rack.ts";
import type { Key } from "./rackfile.ts";
import { goodsIn, isSys, rowsOf } from "./sysboxx.ts";
import { cell, m as metres, type Row } from "./wiring.ts";

/** Eigene Angaben zu einem Artikel, gespeichert im Plan (`Plan.buy`) */
export interface Own { price?: number; no?: string; shop?: string; have?: true }
/** Zusätzliches Material eines Racks. `id` ist ein Artikel der Library, sonst zählt der Name */
export interface Extra { id: string; n: number; name?: string }
/** Was die Library zum Einkauf eines Artikels weiß */
export interface Goods { id: string; name: string; maker?: string; no?: string; url?: string; price?: number; note?: string; kg?: number; pack?: number }
export type Group = "einbau" | "stecker" | "kabel" | "klein";
export const GROUPS: Record<Group, string> = { einbau: "Teile und Geräte", stecker: "Stecker", kabel: "Kabel", klein: "Kleinmaterial" };
export interface Line {
  key: string; group: Group; name: string; n: number; unit: string; note?: string; no: string; shop: string; url?: string; have: boolean;
  price: number | null; /** eigen: im Plan eingetragen, library: Richtpreis, offen: kein Preis */ from: "eigen" | "library" | "offen"; kg?: number;
}
export interface Stock { goods: Map<string, Goods>; /** Schlüssel der Rack-Manufaktur */ keys: Map<string, Key>; cons?: Connectors | null }

const text = (x: unknown, max: number) => x === undefined || (typeof x === "string" && x.length <= max), obj = (x: unknown) => !!x && typeof x === "object" && !Array.isArray(x);
export const validBuy = (b: Record<string, Own>) => obj(b) && Object.values(b).every((o) => obj(o) && (o.price === undefined || (Number.isFinite(o.price) && o.price >= 0 && o.price < 1e7)) && text(o.no, 200) && text(o.shop, 200) && (o.have === undefined || o.have === true));
export const validExtras = (l: Extra[]) => Array.isArray(l) && l.length <= 200 && l.every((e) => obj(e) && typeof e.id === "string" && e.id.length <= 100 && Number.isInteger(e.n) && e.n > 0 && e.n <= 10000 && text(e.name, 200));

export const OPEN = "Offen", HAVE = "Vorhanden";
const SHOPS: [RegExp, string][] = [[/Thomann|Geizhals/, "Thomann"], [/Music Store/, "Music Store"], [/Rockshop/, "Rockshop"], [/aweo/, "aweo"], [/envirel/, "envirel"], [/eBay/, "eBay"], [/Huss/, "Huss"]];
/** Bezugsquelle aus Artikelnummer und Preisquelle, sonst der Hersteller */
export const shopOf = (g?: Goods) => {
  if (!g) return OPEN; const no = g.no ?? "", maker = g.maker && !/^frei/.test(g.maker) ? g.maker : "";
  return /^ProCase/.test(no) || maker === "ProCase" ? "ProCase" : /^Thon|Thomann \d/.test(no) || /^(Thon|Flyht Pro|Millenium)$/.test(maker) ? "Thomann" : SHOPS.find(([re]) => re.test(g.note ?? ""))?.[1] ?? (maker || OPEN);
};
/** Setzt eigene Angaben, leere fallen weg */
export function setOwn(buy: Record<string, Own> | undefined, key: string, change: Partial<Record<keyof Own, unknown>>): Record<string, Own> | undefined {
  const o = Object.fromEntries(Object.entries({ ...buy?.[key], ...change }).filter(([, x]) => x !== undefined && x !== "" && x !== false && x !== null)) as Own, next = { ...buy, [key]: o };
  if (!Object.keys(o).length) delete next[key]; return Object.keys(next).length ? next : undefined;
}
/** „1.234,50 €“ oder „12.5“ als Zahl, leer ergibt undefined, Unlesbares null */
export function readPrice(s: string): number | undefined | null {
  const t = s.replace(/[€\s]/g, ""); if (!t) return undefined;
  const plain = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t; return /^\d+(\.\d+)?$/.test(plain) ? Math.round(+plain * 100) / 100 : null;
}

/** Alle Positionen. `cables` sind die Kabel mit Anschlüssen (wiring.ts), `more` berechnete Teile wie Podestfüße */
export function lines(items: Item[], parts: Record<string, Part>, stock: Stock, cables: Row[] = [], buy: Record<string, Own> = {}, more: { key: string; name: string; n: number }[] = []): Line[] {
  const out = new Map<string, Line>(), notes = new Map<string, Map<string, number>>();
  const add = (group: Group, key: string, n: number, name?: string, g = stock.goods.get(key), unit = "Stk.", note?: string, kg = g?.kg) => {
    if (note) { const l = notes.get(key) ?? notes.set(key, new Map()).get(key)!; l.set(note, (l.get(note) ?? 0) + n); }
    const old = out.get(key); if (old) { old.n += n; return; }
    const o = Object.hasOwn(buy, key) ? buy[key] : {}, price = o.price ?? g?.price ?? null;
    out.set(key, { key, group, name: name ?? g?.name ?? key, n, unit, no: o.no ?? g?.no ?? "", shop: o.shop ?? shopOf(g), ...(g?.url ? { url: g.url } : {}), have: !!o.have, price, from: o.price !== undefined ? "eigen" : price === null ? "offen" : "library", ...(kg ? { kg } : {}) });
  };
  const byKey = (k: string) => stock.keys.get(k)?.id;
  let screws = 0;
  /** `hole`: sitzt im D-Loch einer fertigen Blende. Kleine Einbaustecker brauchen dort eine Blindplatte */
  const plug = (con: string, name: string | undefined, hole: boolean) => {
    if (con === "open") return; const fit = stock.cons?.connectors[con]?.fit, id = byKey(`con:${con}`); add("stecker", id ?? `con:${con}`, 1, id ? undefined : name);
    if (hole && fit === "fp") { const b = byKey("con:blank"); if (b) add("stecker", b, 1); }
    if (hole || (fit !== undefined && fit !== "fp")) screws += 2;
  };
  for (const i of items) {
    const p = parts[i.part], make = p.make;
    if (make?.kind === "blende") {
      const id = byKey(`art:blank${String(make.he).replace(".", "_")}`); if (id) add("einbau", id, 1, undefined, undefined, "Stk.", `für „${p.name}“`); else add("einbau", p.id, 1, `${p.name}, Blende ${make.he.toLocaleString("de")} HE`);
      for (const c of make.cutouts) if (c.con) plug(c.con, c.name, false);
    } else add("einbau", plainId(p.id), 1, p.name.replace(/, (auf Rollenbrett|gekürzt auf \d+ mm)$/, ""), undefined, "Stk.", isCut(p) ? `auf ${p.size[2]} mm kürzen` : undefined, p.weightKg);
    const he = p.bay?.he ?? 0, box = String(he).padStart(2, "0"), dolly = p.bay?.dolly && p.bay.body?.dolly;
    if (dolly) add("einbau", "rollenbrett", 1, "Rollenbrett mit vier Rollen, zwei gebremst", { id: "rollenbrett", name: "Rollenbrett", maker: "ProCase", ...(dolly.partNumber ? { no: dolly.partNumber } : {}) });
    // Die Library nennt die Deckel noch nicht. Belegt sind die Nummern für 2 HE, die übrigen folgen demselben Muster
    if (p.bay?.lids) for (const [side, end] of [["vorn", "D"], ["hinten", "DH"]] as const) if (i.lids?.[side]) add("einbau", `deckel-${side}@${he}`, 1, `Deckel ${side} für Rackmodul ${he} HE`, { id: "deckel", name: "Deckel", maker: "ProCase", no: `ProCase 1355${box}${end}` }, "Stk.", he === 2 ? undefined : "Artikelnummer nach dem Muster für 2 HE abgeleitet, vor dem Bestellen prüfen");
    const d = i.drawer; if (d?.foam && !d.inlay) add("einbau", byKey(`art:foam${units(p)}`) ?? `schaum@${units(p)}`, 1, `Schaumstoffeinlage für Schublade ${units(p)} HE`);
    if (d?.inlay) { add("einbau", d.inlay, 1); for (const [t, l] of [["handheld", d.mics], ["bodypack", d.packs]] as const) if (!d.off?.includes(t)) for (const id of l ?? []) if (id) add("einbau", id, 1); }
    const holes = p.model && "holes" in p.model ? gridOf(p.model.holes).length : 0; i.face?.plugs?.slice(0, holes || undefined).forEach((x) => { if (x) plug(x.con, x.name, true); });
    if (isSys(p)) {
      const rows = rowsOf(p, i.face), g = goodsIn(rows); for (const x of g.plates) add("einbau", x.id, 1, stock.goods.has(x.id) ? undefined : x.name, undefined, "Stk.", x.note);
      for (const [id, n, name] of [["sysboxx_joint", g.joints, "SYSBOXX Verbindungsprofil"], ["sysboxx_strip", g.strips, "SYSBOXX Gewindestreifen"], ["sysboxx_screw", g.screws, "Senkschraube M2,5 × 10 für SYSBOXX-Bleche"]] as const) if (n) add("klein", id, n, stock.goods.has(id) ? undefined : name);
      for (const b of rows.flat()) b.plugs?.forEach((x, k) => { if (x) plug(x.con, x.name, b.spots[k]?.t === "d"); });
    }
    if (p.bay?.rear === "optional" && railOf(i, p.bay) !== null) add("einbau", "rail_rear", 1, "Rackschienenpaar hinten");
    for (const e of i.extra ?? []) add("klein", e.id, e.n, e.name);
  }
  for (const x of more) add("einbau", x.key, x.n, x.name);
  const metre = new Map<string, { n: number; m: number; name: string }>();
  for (const r of cables) {
    if (!r.a || !r.b || r.check?.fit === "bad") continue; const w = r.wire;
    if (w.cable) { const g = stock.goods.get(w.cable); add("kabel", `${w.cable}@${w.len}`, 1, `${w.name ?? g?.name ?? "Kabel"}, ${metres(w.len)}`, g); continue; }
    const id = r.bulk ?? "leitung", x = metre.get(id) ?? { n: 0, m: 0, name: w.name ?? "Leitung, Art offen" }; x.n++; x.m += w.len; metre.set(id, x);
    r.plugs.forEach((name, k) => { const plugId = r.plugIds[k]; add("kabel", plugId ?? `stecker:${name}`, 1, plugId ? undefined : name); });
  }
  for (const [id, x] of metre) { add("kabel", id, Math.ceil(x.m - 1e-9), stock.goods.get(id)?.name ?? x.name, undefined, "m"); notes.set(id, new Map([[`${metres(x.m)} für ${x.n} Kabel, aufgerundet`, 1]])); }
  const m3 = byKey("art:m3"), box = m3 ? stock.goods.get(m3) : undefined; if (screws && m3) { add("klein", m3, Math.ceil(screws / (box?.pack ?? 48)), undefined, undefined, "Pack"); notes.set(m3, new Map([[`${screws} Schrauben für Stecker nötig, ${box?.pack ?? 48} je Pack`, 1]])); }
  for (const l of out.values()) { const said = notes.get(l.key), g = stock.goods.get(l.key) ?? stock.goods.get(l.key.split("@")[0]), t = [...(said ? [...said].map(([s, n]) => (n > 1 && s.startsWith("für") ? `${n} × ${s}` : s)) : []), ...(g?.note ? [g.note] : [])].join(". "); if (t) l.note = t; }
  const order = Object.keys(GROUPS); return [...out.values()].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
}
export interface Sum { sum: number; /** Positionen ohne Preis */ open: number; kg: number; noKg: number }
export function total(list: Line[]): Sum {
  const buy = list.filter((l) => !l.have);
  return { sum: Math.round(buy.reduce((s, l) => s + (l.price ?? 0) * l.n, 0) * 100) / 100, open: buy.filter((l) => l.price === null).length, kg: list.reduce((s, l) => s + (l.kg ?? 0) * l.n, 0), noKg: list.filter((l) => !l.kg).length };
}
/** Nach Bezugsquelle, „Offen“ und „Vorhanden“ am Ende */
export function byShop(list: Line[]): [string, Line[]][] {
  const g = new Map<string, Line[]>(); for (const l of list) { const s = l.have ? HAVE : l.shop || OPEN; (g.get(s) ?? g.set(s, []).get(s)!).push(l); }
  const rank = (s: string) => (s === HAVE ? 2 : s === OPEN ? 1 : 0); return [...g].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0], "de"));
}
export const euro = (x: number) => x.toLocaleString("de", { style: "currency", currency: "EUR" });
const amount = (l: Line) => `${l.n.toLocaleString("de")} ${l.unit === "Stk." ? "×" : l.unit}`, row = (l: Line) => `${amount(l)} ${l.name}${l.no ? `, Art.-Nr. ${l.no}` : ""}`;
export const orderText = (name: string, shop: string, list: Line[]) => `Bestellung ${shop}, ${name}\n\n${list.map(row).join("\n")}\n`;
/** Angefragte Arbeiten */
export const WORK = { blenden: "Rackblenden bohren und mit Steckern bestücken", montieren: "Rack montieren: alle Teile ins Gehäuse einbauen", verkabeln: "Rack verkabeln nach der Kabelliste" };
export type Work = keyof typeof WORK;
/** Text einer Anfrage. Eigene Preise stehen bewusst nicht darin */
export function requestText(name: string, facts: string[], list: Line[], work: Work[]): string {
  const jobs = work.map((w) => WORK[w]);
  return [`Anfrage: ${name}`, facts.join(". "), "Bitte um ein unverbindliches Angebot.", ...(jobs.length ? [`Arbeiten:\n${jobs.map((t) => `- ${t}`).join("\n")}`] : []), ...(list.length ? [`Material:\n${list.map((l) => `- ${row(l)}`).join("\n")}`] : [])].filter(Boolean).join("\n\n") + "\n";
}
/** Stückliste für Excel mit Semikolon */
export function orderCsv(list: Line[]): string {
  const de = (x: number | null) => (x === null ? "" : x.toLocaleString("de", { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  return `\ufeff${[["Menge", "Einheit", "Artikel", "Artikelnummer", "Bezugsquelle", "Einzelpreis EUR", "Summe EUR", "Preisangabe", "Vorhanden", "Hinweis"], ...list.map((l) => [l.n, l.unit, l.name, l.no, l.shop, de(l.price), de(l.price === null ? null : l.price * l.n), l.from === "eigen" ? "eigene Angabe" : l.from === "library" ? "Richtpreis der Library" : "", l.have ? "ja" : "", l.note ?? ""])].map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;
}
/** Übernimmt, was zwischen `before` und `after` geändert oder entfernt wurde */
export function mergeOwn(buy: Record<string, Own> | undefined, before: Record<string, Own> = {}, after: Record<string, Own> = {}): Record<string, Own> | undefined {
  const next = { ...buy };
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) { if (after[k]) next[k] = after[k]; else delete next[k]; }
  return Object.keys(next).length ? next : undefined;
}

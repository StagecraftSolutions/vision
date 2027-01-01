// Patchliste ordnen und filtern: nach Trasse, Lampentyp, Nummer oder DMX-Adresse
import { spans, type Fixture, type Patch } from "./patch.ts";
import type { Runs } from "./runs.ts";

export type GroupBy = "trasse" | "typ" | "nr" | "adresse";
export const BY: [GroupBy, string][] = [["trasse", "Trasse"], ["typ", "Lampentyp"], ["nr", "Nummer"], ["adresse", "DMX-Adresse"]];
export interface Filter { text?: string; run?: string; type?: string; u?: number; /** nur mit Fehler oder fehlender Angabe */ open?: boolean }
export interface PatchGroup { key: string; name: string; list: Fixture[]; /** belegte Kanäle */ used: number }

const first = (f: Fixture) => spans(f.patch)[0], slot = (f: Fixture) => { const s = first(f); return s ? s.u * 1000 + s.a : Infinity; }, num = (f: Fixture) => f.patch.no ?? Infinity;
const along = (f: Fixture) => f.item.pos, order = (a: number, b: number) => (a === b ? 0 : a - b);
/** 1.001 oder 1.001–1.020 */
export const address = (p: Patch, range = false) => spans(p).map((s) => { const a = (x: number) => `${s.u}.${String(x).padStart(3, "0")}`; return range && s.n > 1 ? `${a(s.a)}–${String(s.a + s.n - 1).padStart(3, "0")}` : a(s.a); }).join(", ");

export function sift(list: Fixture[], f: Filter, runs: Runs): Fixture[] {
  const q = f.text?.trim().toLowerCase();
  return list.filter((x) => (!f.run || runs.of.get(x.item.id)?.id === f.run) && (!f.type || x.part.id === f.type) && (!f.u || spans(x.patch).some((s) => s.u === f.u)) && (!f.open || x.state === "bad" || x.state === "open")
    && (!q || `${x.patch.no ?? ""} ${x.part.name} ${x.patch.mode ?? ""} ${address(x.patch)} ${runs.of.get(x.item.id)?.name ?? ""}`.toLowerCase().includes(q)));
}
export function grouped(list: Fixture[], by: GroupBy, runs: Runs): PatchGroup[] {
  const at = new Map<string, PatchGroup>(), put = (key: string, name: string, f: Fixture) => { (at.get(key) ?? at.set(key, { key, name, list: [], used: 0 }).get(key)!).list.push(f); };
  for (const f of list) {
    if (by === "trasse") { const r = runs.of.get(f.item.id); put(r?.id ?? "", r?.name ?? "Ohne Trasse", f); } else if (by === "typ") put(f.part.id, f.part.name, f);
    else if (by === "nr") put("", "Alle Geräte", f); else { const s = first(f); put(String(s?.u ?? ""), s ? `Universum ${s.u}` : "Ohne Adresse", f); }
  }
  const place = new Map(runs.list.map((r, i) => [r.id, i])), out = [...at.values()];
  out.sort((a, b) => (by === "trasse" ? order(place.get(a.key) ?? 1e9, place.get(b.key) ?? 1e9) : by === "adresse" ? order(+a.key || Infinity, +b.key || Infinity) : a.name.localeCompare(b.name, "de", { numeric: true })));
  for (const g of out) {
    // Auf der Trasse in der Reihenfolge, in der die Geräte dort hängen
    const r = by === "trasse" ? runs.list.find((x) => x.id === g.key) : undefined, d = r?.ends ? r.ends[1].map((x, k) => x - r.ends![0][k]) : [1, 0, 0], pos = (f: Fixture) => along(f).reduce((s, x, k) => s + x * d[k], 0);
    g.list.sort(by === "trasse" ? (a, b) => order(pos(a), pos(b)) || order(num(a), num(b)) : by === "adresse" ? (a, b) => order(slot(a), slot(b)) : (a, b) => order(num(a), num(b)) || order(slot(a), slot(b)));
    g.used = g.list.flatMap((f) => spans(f.patch)).reduce((s, x) => s + x.n, 0);
  }
  return out;
}

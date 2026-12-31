// Berechnetes Bühnenzubehör: Füße, Geländerbolzen, Adapter und Verbinder. Regeln: docs/vorlagen.md, „Podeste und Geländer“
import { Quaternion, Vector3 } from "three";
import { feet } from "./feet.ts";
import type { Item, Part } from "./plan.ts";

/** Berechnete Menge. `n` gilt: `calc` aus dem Plan gerechnet, abzüglich von Hand gesetzter Teile, oder eine eigene Zahl (`own`) */
export interface Counted { key: string; name: string; calc: number; n: number; own: boolean; note?: string }
/** Eigene Mengen je Schlüssel, gespeichert im Plan (`Plan.counts`) */
export type Counts = Record<string, number>;
export const validCounts = (c: Counts) => !!c && typeof c === "object" && !Array.isArray(c) && Object.values(c).every((n) => Number.isInteger(n) && n >= 0 && n <= 100000);

const HOLE = "oeffnung-nivtec";
export function deckParts(items: Item[], parts: Record<string, Part>, own: Counts = {}): Counted[] {
  const out: Counted[] = [], legs = feet(items, parts), heights = new Map<number, number>(), here = new Map<string, number>(), at = new Map(items.map((i) => [i.id, i]));
  const add = (key: string, name: string, calc: number, note?: string) => { const mine = Object.hasOwn(own, key), n = mine ? own[key] : calc; if (calc || mine) out.push({ key, name, calc, n, own: mine, ...(note ? { note } : {}) }); };
  for (const f of legs) heights.set(f.height, (heights.get(f.height) ?? 0) + 1);
  for (const [mm, n] of [...heights].sort((a, b) => a[0] - b[0])) add(`fuss@${mm}`, `Fuß für ${(mm / 10).toLocaleString("de")} cm`, n, "Regel 4-2-2-1 bei Nivtec, sonst vier je Podest");
  for (const i of items) here.set(i.part, (here.get(i.part) ?? 0) + 1);
  // Pfosten der Geländer und Öffnungen der Podeste im Raum
  const points = (rail: boolean) => items.flatMap((i) => { const p = parts[i.part]; if (!p || (p.origin === "top") === rail) return []; const r = new Quaternion(...i.rot), x = new Vector3(1, 0, 0).applyQuaternion(r); return p.docks.filter((d) => d.system === HOLE).map((d) => ({ item: i.id, dir: x, p: new Vector3(...d.origin).applyQuaternion(r).add(new Vector3(...i.pos)) })); });
  const posts = points(true); if (!posts.length) return out;
  const holes = points(false), feetAt = legs.map((f) => { const i = at.get(f.item)!; return new Vector3(f.at[0], 0, f.at[1]).applyQuaternion(new Quaternion(...i.rot)).add(new Vector3(...i.pos)); });
  const used: Vector3[] = []; let bare = 0;
  for (const h of holes) if (posts.some((x) => x.p.distanceTo(h.p) < 5) && !used.some((u) => u.distanceTo(h.p) < 5)) { used.push(h.p); if (!feetAt.some((f) => f.distanceTo(h.p) < 60)) bare++; }
  let joints = 0, corners = 0;
  posts.forEach((a, k) => { for (const b of posts.slice(k + 1)) { if (a.item === b.item) continue; const d = b.p.clone().sub(a.p), len = d.length(), along = Math.abs(a.dir.dot(b.dir)); if (along > 0.99 && len > 120 && len < 180 && Math.abs(d.dot(a.dir)) > len * 0.99) joints++; else if (along < 0.1 && len < 80) corners++; } });
  const need = (key: string, name: string, n: number, note: string) => add(key, name, Math.max(0, n - (here.get(key) ?? 0)), note);
  need("nivtec_gelaenderbolzen", "Nivtec Geländerbolzen Ø 26 mm", used.length, "Einer je Geländerpfosten");
  need("nivtec_adapter_48", "Nivtec Adapter Ø 48,3 mm", bare, "Wo unter dem Pfosten kein Fuß steht");
  need("nivtec_gelaenderverbinder_150", "Nivtec Geländerverbinder 150 mm, verstärkt", joints, "Einer je Stoß in der Flucht");
  need("nivtec_eck_gelaenderverbinder", "Nivtec Eckverbinder für Geländer", corners, "Einer je Ecke, die Nivtec-Anleitung verlangt zwei");
  return out;
}

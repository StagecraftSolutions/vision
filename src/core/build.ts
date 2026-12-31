// Zusammenhalt von Teilen im Plan: was gemeinsam ausgewählt, bewegt und kopiert wird.
import { newId, type Item, type Vec3 } from "./plan.ts";

/** Erweitert eine Auswahl auf alles, was zusammengehört */
export function whole(ids: Iterable<string>, items: Item[]): string[] {
  const on = new Set(ids), groups = new Set(items.filter((i) => i.group && on.has(i.id)).map((i) => i.group));
  for (const i of items) if (i.group && groups.has(i.group)) on.add(i.id);
  return [...on];
}
/** Kopien in neuen Gruppen, nicht gesperrt */
export function copies(items: Item[], by: Vec3): Item[] {
  const groups = new Map<string, string>();
  return items.map((i) => {
    const c: Item = { ...structuredClone(i), id: newId(), pos: i.pos.map((x, k) => x + by[k]) as Vec3 };
    delete c.locked;
    if (c.group) { const g = groups.get(c.group) ?? newId(); groups.set(c.group, g); c.group = g; }
    return c;
  });
}

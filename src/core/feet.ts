// Füße nach der Regel 4-2-2-1 von Nivtec: Podeste, die aneinanderstoßen, teilen sich den Fuß an der gemeinsamen Ecke.
import { Quaternion, Vector3 } from "three";
import type { Item, Part, Vec3 } from "./plan.ts";

/** Systeme, bei denen sich Podeste einen Fuß teilen. Alle anderen stehen auf vier eigenen Füßen. */
const SHARED = new Set(["frame-nivtec"]);
export interface Foot { item: string; /** im Podest, Ursprung Oberkante Mitte */ at: [number, number]; height: number }

/**
 * Reihenfolge wie beim Aufbau laut Anleitung: hinten rechts beginnen, nach links, dann Reihe für Reihe nach vorn.
 * Das erste Podest bekommt 4 Füße, die rechte Spalte je 2 vorn, die hintere Reihe je 2 links, alle anderen 1 vorn links.
 * „Hinten“ und „rechts“ gelten für das Podest (Feder hinten und rechts), nicht für den Raum.
 */
export function feet(items: Item[], parts: Record<string, Part>): Foot[] {
  const seen = new Set<string>(), out: Foot[] = [];
  const decks = items.filter((i) => parts[i.part]?.origin === "top" && i.pos[1] - parts[i.part].size[1] >= 20 && new Vector3(0, 1, 0).applyQuaternion(new Quaternion(...i.rot)).y > 0.99);
  const back = new Quaternion(...(decks[0]?.rot ?? [0, 0, 0, 1])).invert(), from = new Map(decks.map((i) => { const c = new Vector3(...i.pos as Vec3).applyQuaternion(back), [w, , d] = parts[i.part].size, turned = Math.abs(new Vector3(1, 0, 0).applyQuaternion(back.clone().multiply(new Quaternion(...i.rot))).x) < 0.7; return [i.id, { z: Math.round((c.z - (turned ? w : d) / 2) / 10), x: Math.round((c.x + (turned ? d : w) / 2) / 10) }]; }));
  decks.sort((a, b) => from.get(a.id)!.z - from.get(b.id)!.z || from.get(b.id)!.x - from.get(a.id)!.x);
  for (const i of decks) {
    const p = parts[i.part], r = new Quaternion(...i.rot), inset = p.legInset ?? 60, x = p.size[0] / 2, z = p.size[2] / 2, system = p.docks[0]?.system ?? "";
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const c = new Vector3(sx * x, 0, sz * z).applyQuaternion(r).add(new Vector3(...i.pos as Vec3)), key = `${system}|${Math.round(c.x / 10)}|${Math.round(c.y)}|${Math.round(c.z / 10)}`;
      if (SHARED.has(system)) { if (seen.has(key)) continue; seen.add(key); }
      out.push({ item: i.id, at: [sx * (x - inset), sz * (z - Math.min(inset, z - 45))], height: i.pos[1] });
    }
  }
  return out;
}

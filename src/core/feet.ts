// Fußzahl nach Prinzip 4-2-2-1: Podeste, die aneinanderstoßen, teilen sich den Fuß an der gemeinsamen Ecke.
import { Quaternion, Vector3 } from "three";
import type { Item, Part, Vec3 } from "./plan.ts";

/** Systeme, bei denen sich Podeste einen Fuß teilen. Alle anderen stehen auf vier eigenen Füßen. */
const SHARED = new Set(["frame-nivtec"]);
export interface Foot { item: string; /** im Podest, Ursprung Oberkante Mitte */ at: [number, number]; height: number }

export function feet(items: Item[], parts: Record<string, Part>): Foot[] {
  const seen = new Set<string>(), out: Foot[] = [];
  for (const i of items) {
    const p = parts[i.part];
    if (p?.origin !== "top" || i.pos[1] - p.size[1] < 20) continue;
    const r = new Quaternion(...i.rot);
    if (new Vector3(0, 1, 0).applyQuaternion(r).y < 0.99) continue;
    const inset = p.legInset ?? 60, x = p.size[0] / 2, z = p.size[2] / 2, system = p.docks[0]?.system ?? "";
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const c = new Vector3(sx * x, 0, sz * z).applyQuaternion(r).add(new Vector3(...i.pos as Vec3)), key = `${system}|${Math.round(c.x / 10)}|${Math.round(c.y)}|${Math.round(c.z / 10)}`;
      if (SHARED.has(system)) { if (seen.has(key)) continue; seen.add(key); }
      out.push({ item: i.id, at: [sx * (x - inset), sz * (z - Math.min(inset, z - 45))], height: i.pos[1] });
    }
  }
  return out;
}

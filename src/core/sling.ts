// Schlingen (Steelflex) an der Traverse: an welchen Gurten sie sitzen können und was beim Umhängen mitgeht. Beschreibung: docs/verbindungen.md
import { Quaternion, Vector3 } from "three";
import { link, linked } from "./axes.ts";
import { clampsOf } from "./joints.ts";
import type { Item, Part, Vec3 } from "./plan.ts";
import { tubes } from "./points.ts";
import { follow, mates, type Pose } from "./snap.ts";

type Parts = Record<string, Part>;
/** Platz an der Traverse, `on`: Dort sitzt die Schlinge gerade */
export interface Seat { name: string; pos: Vec3; on: boolean }
/** Plätze der gewählten Anschlagart an derselben Traverse. Leer, wenn die Schlinge an keinem Rohr sitzt oder die Traverse senkrecht steht */
export function seats(sling: Item, items: Item[], parts: Parts): Seat[] {
  const clamps = clampsOf(parts[sling.part], sling); if (!parts[sling.part].hitches || !clamps.length) return [];
  const q = new Quaternion(...sling.rot), at = new Vector3(...sling.pos).add(new Vector3(...clamps[0].origin).applyQuaternion(q)), dir = new Vector3(...clamps[0].along).applyQuaternion(q); if (Math.abs(dir.y) > 0.5) return [];
  // Rohre längs der Schlinge in ihrer Nähe, als Versatz quer dazu
  const near = items.filter((i) => i.id !== sling.id && parts[i.part].docks.some((d) => /^(truss|allround)-/.test(d.system))).flatMap((i) => tubes(i, parts[i.part])).flatMap((t) => { const ab = t.b.clone().sub(t.a), l = ab.length(), u = ab.divideScalar(l), s = at.clone().sub(t.a).dot(u); return Math.abs(u.dot(dir)) > 0.999 && s > -1 && s < l + 1 ? [{ item: t.item, off: t.a.clone().addScaledVector(u, s).sub(at) }] : []; });
  const home = near.filter((n) => n.off.length() < 420).sort((a, b) => a.off.length() - b.off.length())[0]; if (!home) return [];
  const own = near.filter((n) => n.item === home.item), rest = clamps.slice(1).map((c) => new Vector3(...c.origin).sub(new Vector3(...clamps[0].origin)).applyQuaternion(q)), good = own.filter((n) => rest.every((r) => own.some((m) => m.off.clone().sub(n.off).distanceTo(r) < 5)));
  const mid = own.reduce((s, n) => s.add(n.off), new Vector3()).divideScalar(own.length), wide = Math.abs(dir.x) > 0.7;
  const name = (o: Vector3) => { const h = o.y - mid.y, d = wide ? o.z - mid.z : o.x - mid.x, up = Math.abs(h) < 20 ? "" : h > 0 ? "Obergurt" : "Untergurt"; if (rest.length) return up ? `Beide ${up}e` : "Beide Gurte"; return `${up || "Gurt"}${Math.abs(d) < 20 ? "" : wide ? (d > 0 ? " vorn" : " hinten") : d > 0 ? " rechts" : " links"}`; };
  return good.map((n) => ({ name: name(n.off), pos: n.off.clone().add(new Vector3(...sling.pos)).toArray().map((x) => Math.round(x * 100) / 100 + 0) as Vec3, on: n.off.length() < 5 })).sort((a, b) => b.pos[1] - a.pos[1] || a.name.localeCompare(b.name));
}
/**
 * Hängt die Schlinge um oder wechselt die Anschlagart. Was daran hängt, geht mit, feste Verbindungen zum Rohr bleiben fest.
 * Passt die neue Anschlagart nicht an die bisherige Stelle, nimmt sie den nächsten freien Platz. `null`, wenn etwas gesperrt ist
 */
export function reseat(sling: Item, to: { hitch?: string; pos?: Vec3 }, items: Item[], parts: Parts): Map<string, Pose & { hitch?: string }> | null {
  const before = structuredClone(sling), after = { ...structuredClone(sling), ...to }, list = seats(after, items, parts);
  if (!to.pos && list.length && !list.some((s) => s.on)) after.pos = list.reduce((a, b) => (new Vector3(...a.pos).distanceTo(new Vector3(...sling.pos)) <= new Vector3(...b.pos).distanceTo(new Vector3(...sling.pos)) ? a : b)).pos;
  const out: Map<string, Pose & { hitch?: string }> = follow(before, after, items, parts); out.set(sling.id, { pos: after.pos, rot: after.rot, ...(after.hitch ? { hitch: after.hitch } : {}) });
  return items.some((i) => i.locked && out.has(i.id)) ? null : out;
}
/** Führt den Wechsel aus */
export function hang(sling: Item, to: { hitch?: string; pos?: Vec3 }, all: Item[], items: Item[], parts: Parts): boolean {
  const poses = reseat(sling, to, items, parts); if (!poses) return false;
  const mine = () => mates(items, parts).filter((m) => m.system.startsWith("tube-") && m.a.item === sling.id), old = mine(), firm = old.some((m) => linked(all, m)); for (const m of old) link(all, m, false);
  for (const i of items) Object.assign(i, poses.get(i.id) ?? {}); if (firm) for (const m of mine()) link(all, m, true); return true;
}

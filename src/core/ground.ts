// Lasten nach unten: Bodenlast, Podeste, Fußlast und Kippen. Beschreibung: docs/lasten.md, „Am Boden“
import { Quaternion, Vector3 } from "three";
import { feet } from "./feet.ts";
import { controls } from "./joints.ts";
import type { Stand } from "./load.ts";
import { extent, type Item, type Part } from "./plan.ts";

type P2 = [number, number];
/** Was auf dem Boden oder einem Podest steht. `edge`: Abstand des Schwerpunkts zum Rand der Standfläche in mm, negativ liegt er außerhalb */
export interface Standing { ids: string[]; kg: number; missing: number; guess: boolean; deck: boolean; bears: boolean; edge?: number; tip?: "over" | "open" | "fits" }
export interface Deck { id: string; kg: number; /** Flächenlast mal Fläche in kg */ limit?: number; missing: number; state: "over" | "open" | "fits"; why: string[]; on: string[] }
export interface Ground { standing: Standing[]; decks: Deck[]; /** höchste rechnerische Last an einem Podestfuß, mit Eigengewicht der Podeste */ foot?: number }
const G = 9.81, tidy = (x: number) => Math.round(x * 10) / 10;

/** Konvexe Hülle gegen den Uhrzeigersinn */
function hull(points: P2[]): P2[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (l: P2[]) => { const h: P2[] = []; for (const x of l) { while (h.length > 1 && cross(h.at(-2)!, h.at(-1)!, x) <= 0) h.pop(); h.push(x); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())];
}
/** Abstand zum Rand, innen positiv */
const edgeOf = (h: P2[], x: number, z: number) => Math.min(...h.map((a, k) => { const b = h[(k + 1) % h.length], dx = b[0] - a[0], dz = b[1] - a[1]; return (dx * (z - a[1]) - dz * (x - a[0])) / (Math.hypot(dx, dz) || 1); }));
interface Rect { x0: number; x1: number; z0: number; z1: number }
const rectOf = (p: P2[]): Rect => ({ x0: Math.min(...p.map((a) => a[0])), x1: Math.max(...p.map((a) => a[0])), z0: Math.min(...p.map((a) => a[1])), z1: Math.max(...p.map((a) => a[1])) }), area = (r: Rect) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.z1 - r.z0);
const cut = (a: Rect, b: Rect): Rect => ({ x0: Math.max(a.x0, b.x0), x1: Math.min(a.x1, b.x1), z0: Math.max(a.z0, b.z0), z1: Math.min(a.z1, b.z1) });

export function ground(items: Item[], parts: Record<string, Part>, stands: Stand[]): Ground {
  const byId = new Map(items.map((i) => [i.id, i])), part = (id: string) => parts[byId.get(id)!.part], isDeck = (id: string) => part(id).origin === "top";
  const corners = (i: Item) => { const { min, max } = extent(parts[i.part]), q = new Quaternion(...i.rot), o = new Vector3(...i.pos); return Array.from({ length: 8 }, (_, k) => new Vector3(k & 1 ? max[0] : min[0], k & 2 ? max[1] : min[1], k & 4 ? max[2] : min[2]).applyQuaternion(q).add(o)); };
  /** Ausziehbares: Stativ oder Lift, Zahl und Stellung der Beine sind nicht bekannt */
  const legs = (id: string) => controls(part(id)).some((c) => c.type === "slide" && Math.abs(c.joints[0].axis[1]) > 0.9);
  const decks = items.filter((i) => isDeck(i.id)).map((i) => ({ i, top: i.pos[1], r: rectOf(corners(i).map((c) => [c.x, c.z])), loads: [] as { kg: number; x: number; z: number }[], missing: 0, on: [] as string[], why: new Set<string>() }));
  /** Verteilt ein Gewicht nach überdeckter Fläche auf die Podeste darunter */
  const lay = (kg: number, missing: number, low: number, faces: { r: Rect; legs: boolean }[], ids: string[]) => {
    const hits = decks.filter((d) => Math.abs(d.top - low) < 60).flatMap((d) => faces.flatMap((f) => { const c = cut(f.r, d.r), a = area(c); return a > 0 ? [{ d, c, a, f }] : []; })), all = hits.reduce((s, h) => s + h.a, 0); if (!all) return false;
    for (const { d, c, a, f } of hits) {
      const part = (kg * a) / all; d.loads.push({ kg: part, x: (c.x0 + c.x1) / 2, z: (c.z0 + c.z1) / 2 }); d.missing += missing; if (!d.on.includes(ids[0])) d.on.push(...ids);
      const max = parts[d.i.part].loadKnM2; if (kg && (f.legs || (max && (part * G) / 1000 > (max * a) / 1e6))) d.why.add("eine Last steht auf kleiner Fläche, Punktlast gesondert ermitteln");
    }
    return true;
  };
  const standing: Standing[] = [];
  for (const s of stands) {
    if (s.ids.some(isDeck)) { for (const x of s.ids) if (!isDeck(x)) { const i = byId.get(x)!, c = corners(i), low = Math.min(...c.map((a) => a.y)); lay(part(x).weightKg ?? 0, 0, decks.reduce((n, d) => (Math.abs(d.top - low) < Math.abs(n - low) ? d.top : n), Infinity), [{ r: rectOf(c.map((a) => [a.x, a.z])), legs: false }], [x]); } continue; }
    // Berührt den Untergrund, was bis auf 40 mm so tief reicht wie der tiefste Punkt
    const faces = s.ids.flatMap((x) => { const c = corners(byId.get(x)!), low = Math.min(...c.map((a) => a.y)); return low < s.low + 40 ? [{ x, p: c.filter((a) => a.y < low + 40).map((a): P2 => [a.x, a.z]) }] : []; }), list = faces.map((f) => ({ r: rectOf(f.p), legs: legs(f.x) })), deck = lay(s.kg, s.missing, s.low, list, s.ids); if (!deck && s.low >= 60) continue;   // hängt frei oder wartet auf seinen Platz
    const h = hull(faces.flatMap((f) => f.p)), out: Standing = { ids: s.ids, kg: s.kg, missing: s.missing, guess: s.guess, deck, bears: s.bears };
    if (h.length > 2 && s.kg && (s.bears || s.ids.length > 1 || legs(s.ids[0]))) {
      const edge = edgeOf(h, s.at.x, s.at.z), r = rectOf(h), size = Math.min(r.x1 - r.x0, r.z1 - r.z0), leg = faces.length === 1 && list[0].legs, off = Math.hypot(s.at.x - (r.x0 + r.x1) / 2, s.at.z - (r.z0 + r.z1) / 2);
      // Bei drei Beinen reicht die sichere Fläche in der ungünstigsten Richtung nur ein Drittel der Breite weit
      out.edge = Math.round(leg ? size / 3 - off : edge); out.tip = edge < 0 ? "over" : (leg && out.edge < 0) || s.missing || s.guess ? "open" : "fits";
    }
    standing.push(out);
  }
  const reactions = new Map<string, number>(), spots = feet(items, parts).map((f) => { const i = byId.get(f.item)!, p = new Vector3(f.at[0], 0, f.at[1]).applyQuaternion(new Quaternion(...i.rot)).add(new Vector3(...i.pos)); return { key: `${Math.round(p.x)}|${Math.round(p.y)}|${Math.round(p.z)}`, p }; });
  const out = decks.map((d): Deck => {
    const p = parts[d.i.part], kg = tidy(d.loads.reduce((s, l) => s + l.kg, 0)), limit = p.loadKnM2 ? Math.round((p.loadKnM2 * p.size[0] * p.size[2]) / 1e6 / G * 1000) : undefined, own = p.weightKg ?? 0;
    // Jedes Podest für sich auf seinen vier Ecken; an gemeinsamen Ecken steht nur ein Fuß
    for (const l of [...d.loads, { kg: own, x: (d.r.x0 + d.r.x1) / 2, z: (d.r.z0 + d.r.z1) / 2 }]) { const u = (l.x - d.r.x0) / (d.r.x1 - d.r.x0), w = (l.z - d.r.z0) / (d.r.z1 - d.r.z0);
      for (const [cx, cz, k] of [[d.r.x0, d.r.z0, (1 - u) * (1 - w)], [d.r.x1, d.r.z0, u * (1 - w)], [d.r.x0, d.r.z1, (1 - u) * w], [d.r.x1, d.r.z1, u * w]]) { const f = spots.filter((s) => Math.abs(s.p.y - d.top) < 5).map((s) => ({ s, d: Math.hypot(s.p.x - cx, s.p.z - cz) })).sort((a, b) => a.d - b.d)[0]; if (f && f.d < 250) reactions.set(f.s.key, (reactions.get(f.s.key) ?? 0) + l.kg * k); } }
    const why = [...(kg && !limit ? ["für dieses Podest ist keine Flächenlast hinterlegt"] : []), ...(d.missing ? ["darauf steht etwas ohne Gewichtsangabe"] : []), ...d.why];
    return { id: d.i.id, kg, ...(limit ? { limit } : {}), missing: d.missing, on: d.on, why, state: limit && kg > limit ? "over" : why.length ? "open" : "fits" };
  });
  return { standing: standing.sort((a, b) => b.kg - a.kg), decks: out.filter((d) => d.kg || d.missing), ...(reactions.size ? { foot: Math.round(Math.max(...reactions.values())) } : {}) };
}

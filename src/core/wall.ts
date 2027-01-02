// LED-Wand bauen: Module auf ein Raster setzen, Größe füllen, Flugrahmen und Schellen mitführen, Ausschnitte verteilen. Maße in mm. Ohne Browser nutzbar. Beschreibung: docs/led-wand.md
import { Quaternion, Vector3 } from "three";
import { newId, type Item, type Part, type Plan, type Quat, type Vec3 } from "./plan.ts";
import { walls, type Region, type Wall } from "./screen.ts";
import { mates, type Mate } from "./snap.ts";

type Parts = Record<string, Part>;
/** Ein Modul auf der Wand: Abstand seiner oberen linken Ecke von der oberen linken Ecke der Wand, von vorn gesehen, `y` nach unten */
export interface Cell { part: string; x: number; y: number }
export interface Grid { ids: Map<string, string>; cells: Cell[]; /** obere linke Ecke auf der Leuchtfläche */ at: Vector3; right: Vector3; up: Vector3; rot: Quat }
const v = (a: Vec3) => new Vector3(...a), near = (n: number) => Math.round(n * 100) / 100 + 0, vec = (a: Vector3) => a.toArray().map(near) as Vec3;
const key = (c: Cell) => `${c.part}|${c.x}|${c.y}`, size = (parts: Parts, c: Cell) => parts[c.part].screen!.size;

/** Alle Module der Wand, zu der das Teil gehört. Leer: kein Modul */
export const wallOf = (id: string, items: Item[], parts: Parts): Item[] => walls(items, parts).find((w) => w.items.some((i) => i.id === id))?.items ?? [];
/** Liest Module, die in einer Ebene liegen, als Raster */
export function gridOf(mine: Item[], parts: Parts): Grid {
  const q = new Quaternion(...mine[0].rot), right = new Vector3(1, 0, 0).applyQuaternion(q), up = new Vector3(0, 1, 0).applyQuaternion(q);
  const mid = (i: Item) => v(parts[i.part].screen!.origin).applyQuaternion(q).add(v(i.pos)), from = mid(mine[0]);
  const raw = mine.map((i) => { const s = parts[i.part].screen!, d = mid(i).sub(from); return { id: i.id, part: i.part, x: d.dot(right) - s.size[0] / 2, y: -d.dot(up) - s.size[1] / 2 }; });
  const x0 = Math.min(...raw.map((c) => c.x)), y0 = Math.min(...raw.map((c) => c.y)), cells = raw.map((c) => ({ part: c.part, x: Math.round(c.x - x0), y: Math.round(c.y - y0) }));
  return { ids: new Map(cells.map((c, k) => [key(c), raw[k].id])), cells, at: from.addScaledVector(right, x0).addScaledVector(up, -y0), right, up, rot: mine[0].rot };
}
export const extentOf = (cells: Cell[], parts: Parts) => ({ x0: Math.min(...cells.map((c) => c.x)), y0: Math.min(...cells.map((c) => c.y)), x1: Math.max(...cells.map((c) => c.x + size(parts, c)[0])), y1: Math.max(...cells.map((c) => c.y + size(parts, c)[1])) });

/** Anschluss, mit dem Module aneinander und am Flugrahmen hängen */
const plug = (p: Part) => p.docks.find((d) => p.screen && d.axis[1] > 0.9)?.system ?? p.docks[0]?.system;
/** Module, die zu diesem passen: gleicher Anschluss, gleicher Punktabstand. Größte zuerst */
export function family(like: Part, all: Iterable<Part>): Part[] {
  const pitch = (p: Part) => p.screen!.size[0] / p.screen!.px[0], list = new Map<string, Part>([[like.id, like]]);
  for (const p of all) if (p.screen && !list.has(p.id) && plug(p) === plug(like) && Math.abs(pitch(p) - pitch(like)) < 0.01) list.set(p.id, p);
  return [...list.values()].sort((a, b) => b.screen!.size[0] * b.screen!.size[1] - a.screen!.size[0] * a.screen!.size[1]);
}
const gcd = (a: number, b: number): number => (b < 1 ? a : gcd(b, a % b));
/** Raster, auf dem die Module liegen: Breite und Höhe */
export const stepOf = (mods: Part[]): [number, number] => [0, 1].map((k) => mods.map((p) => Math.round(p.screen!.size[k])).reduce(gcd)) as [number, number];

const hit = (parts: Parts, a: Cell, b: Cell) => { const [aw, ah] = size(parts, a), [bw, bh] = size(parts, b); return a.x < b.x + bw - 1 && b.x < a.x + aw - 1 && a.y < b.y + bh - 1 && b.y < a.y + ah - 1; };
/** Füllt eine Fläche lückenlos, `first` zuerst, den Rest mit dem größten Modul, das noch passt */
export function fill(w: number, h: number, mods: Part[], first?: string, x0 = 0, y0 = 0): Cell[] {
  const parts = Object.fromEntries(mods.map((p) => [p.id, p])), [sx, sy] = stepOf(mods), order = [...mods].sort((a, b) => +(b.id === first) - +(a.id === first)), out: Cell[] = [], full = new Set<string>();
  for (let y = 0; y < h - 1; y += sy) for (let x = 0; x < w - 1; x += sx) {
    if (full.has(`${x}|${y}`)) continue;
    const spots = (p: Part) => { const [a, b] = p.screen!.size, l: string[] = []; for (let i = x; i < x + a - 1; i += sx) for (let j = y; j < y + b - 1; j += sy) l.push(`${i}|${j}`); return l; };
    const p = order.find((m) => x + parts[m.id].screen!.size[0] <= w + 1 && y + parts[m.id].screen!.size[1] <= h + 1 && spots(m).every((s) => !full.has(s))); if (!p) continue;
    for (const s of spots(p)) full.add(s); out.push({ part: p.id, x: x0 + x, y: y0 + y });
  }
  return out;
}
/** Setzt ein Modul. Was darunter liegt, weicht, und von einem nur halb verdeckten Modul bleibt die andere Hälfte als kleineres stehen */
export function put(cells: Cell[], c: Cell, mods: Part[]): Cell[] {
  const parts = Object.fromEntries(mods.map((p) => [p.id, p])), gone = cells.filter((x) => hit(parts, x, c)), out = [...cells.filter((x) => !gone.includes(x)), c];
  for (const g of gone) for (const f of fill(...size(parts, g), [...mods].reverse(), mods.at(-1)!.id, g.x, g.y)) if (!out.some((x) => hit(parts, x, f))) out.push(f);
  return out;
}
export const erase = (cells: Cell[], x: number, y: number, parts: Parts): Cell[] => cells.filter((c) => !(x >= c.x && x < c.x + size(parts, c)[0] && y >= c.y && y < c.y + size(parts, c)[1]));
/** Hängen alle Module über eine Kante zusammen? */
export function whole(cells: Cell[], parts: Parts): boolean {
  const seen = cells.slice(0, 1), rest = new Set(cells.slice(1)), touch = (a: Cell, b: Cell) => { const [aw, ah] = size(parts, a), [bw, bh] = size(parts, b), x = Math.min(a.x + aw, b.x + bw) - Math.max(a.x, b.x), y = Math.min(a.y + ah, b.y + bh) - Math.max(a.y, b.y); return x > -1 && y > -1 && (x > 1 || y > 1); };
  for (const a of seen) for (const b of rest) if (touch(a, b)) { rest.delete(b); seen.push(b); } return !rest.size;
}

/** Flugrahmen über der Wand mit dem, was an ihnen nach oben hängt (Schellen) */
export function barsOf(mine: Item[], items: Item[], parts: Parts, all: Mate[] = mates(items, parts)): { bar: Item; hooks: { item: Item; dock: string }[] }[] {
  const ids = new Set(mine.map((i) => i.id)), sys = plug(parts[mine[0].part]), by = new Map(items.map((i) => [i.id, i])), found = new Map<string, Item>();
  for (const m of all) if (m.system === sys) for (const [a, b] of [[m.a, m.b], [m.b, m.a]]) if (ids.has(a.item) && !ids.has(b.item) && !parts[by.get(b.item)!.part].screen) found.set(b.item, by.get(b.item)!);
  return [...found.values()].map((bar) => ({ bar, hooks: all.filter((m) => m.system !== sys && (m.a.item === bar.id || m.b.item === bar.id)).map((m) => (m.a.item === bar.id ? [m.a, m.b] : [m.b, m.a])).map(([own, other]) => ({ item: by.get(other.item)!, dock: own.id })) }));
}
/** Flugrahmen, die auf dieses Modul passen, breiteste zuerst */
const slots = (p: Part, sys?: string) => p.docks.filter((d) => d.system === sys && d.axis[1] < -0.9);
export const barParts = (like: Part, all: Iterable<Part>): Part[] => [...new Map([...all].filter((p) => !p.screen && slots(p, plug(like)).length).map((p) => [p.id, p])).values()].sort((a, b) => slots(b, plug(like)).length - slots(a, plug(like)).length);

/** Ausschnitt nach einer Größenänderung: Das Bild bleibt, wo es ist, die Wand zeigt mehr oder weniger davon */
export function regrow([x, y, w, h]: Region, old: ReturnType<typeof extentOf>, now: ReturnType<typeof extentOf>): Region {
  const a = w / (old.x1 - old.x0), b = h / (old.y1 - old.y0); return [x + (now.x0 - old.x0) * a, y + (now.y0 - old.y0) * b, (now.x1 - now.x0) * a, (now.y1 - now.y0) * b].map((v) => Math.round(v * 1e5) / 1e5) as Region;
}
/** Trägt ein neues Raster in den Plan ein. Unveränderte Module bleiben dieselben Teile. Sind Flugrahmen da (oder `hang`), folgen sie der obersten Reihe samt ihren Schellen. Ergebnis: Kennungen der Module */
export function build(plan: Plan, active: Item[], mine: Item[], cells: Cell[], mods: Part[], bars: Part[], hang = false): string[] {
  for (const p of mods) if (!plan.parts[p.id] && cells.some((c) => c.part === p.id)) plan.parts[p.id] = structuredClone(p);
  const parts = plan.parts, g = gridOf(mine, parts), like = mine[0], now = barsOf(mine, active, parts), drop = new Set(mine.map((i) => i.id)), out: string[] = [], q = new Quaternion(...g.rot);
  const same: Partial<Item> = { ...(like.option ? { option: like.option } : {}), ...(like.group ? { group: like.group } : {}), ...(like.house ? { house: true as const } : {}) }, spot = (x: number, y: number) => g.at.clone().addScaledVector(g.right, x).addScaledVector(g.up, -y);
  for (const c of cells) {
    const old = g.ids.get(key(c)); if (old) { drop.delete(old); out.push(old); continue; }
    const s = parts[c.part].screen!, id = newId(); out.push(id);
    plan.items.push(structuredClone({ id, part: c.part, pos: vec(spot(c.x + s.size[0] / 2, c.y + s.size[1] / 2).sub(v(s.origin).applyQuaternion(q))), rot: g.rot, ...same, ...(like.play ? { play: like.play } : {}), ...(like.color ? { color: like.color } : {}) }));
  }
  if (like.play?.map) { const map = regrow(like.play.map, extentOf(g.cells, parts), extentOf(cells, parts)), ids = new Set(out); for (const i of plan.items) if (ids.has(i.id)) i.play = { ...i.play, map: [...map] }; }
  if (now.length || hang) {
    const sys = plug(parts[like.part]), top = Math.min(...cells.map((c) => c.y)), cols = cells.filter((c) => c.y === top).sort((a, b) => a.x - b.x), deep = parts[like.part].screen!.origin[2], kept = new Set<string>();
    const proto = now.find((b) => b.hooks.length), list = bars.length ? bars : [...new Map(now.map((b) => [b.bar.part, parts[b.bar.part]])).values()];
    for (let k = 0; k < cols.length;) {
      // So viele Spalten, wie der Rahmen Anschlüsse hat, ohne Lücke dazwischen
      const run = (n: number) => k + n <= cols.length && cols.slice(k, k + n).every((c, i, l) => !i || Math.abs(c.x - l[i - 1].x - size(parts, l[i - 1])[0]) < 1), p = list.find((b) => run(slots(b, sys).length)); if (!p) { k++; continue; }
      const own = slots(p, sys), set = cols.slice(k, k + own.length), mid = set.reduce((t, c) => t + c.x + size(parts, c)[0] / 2, 0) / set.length; k += own.length;
      const hole = own.reduce((t, d) => t.add(v(d.origin)), new Vector3()).divideScalar(own.length), pos = vec(spot(mid, top).sub(new Vector3(0, 0, deep).applyQuaternion(q)).sub(hole.applyQuaternion(q)));
      const there = now.find((b) => b.bar.part === p.id && v(b.bar.pos).distanceTo(v(pos)) < 5); if (there) { kept.add(there.bar.id); continue; }
      parts[p.id] ??= structuredClone(p); plan.items.push(structuredClone({ id: newId(), part: p.id, pos, rot: g.rot, ...same }));
      // Schellen wie am vorhandenen Rahmen. Ob dort eine Traverse ist, zeigen danach die Lasten
      if (proto) { const h = proto.hooks[0], pq = new Quaternion(...proto.bar.rot), d = parts[proto.bar.part].docks.find((x) => x.id === h.dock)!, off = v(h.item.pos).sub(v(d.origin).applyQuaternion(pq).add(v(proto.bar.pos)));
        for (const x of p.docks.filter((y) => y.system === d.system)) { const { links: _, twin: __, asm: ___, ...copy } = structuredClone(h.item); plan.items.push({ ...copy, id: newId(), pos: vec(v(x.origin).applyQuaternion(q).add(v(pos)).add(off)), ...same }); } }
    }
    for (const b of now) if (!kept.has(b.bar.id)) { drop.add(b.bar.id); for (const h of b.hooks) drop.add(h.item.id); }
  }
  plan.items = plan.items.filter((i) => !drop.has(i.id)); for (const i of plan.items) if (i.links) { i.links = i.links.filter((l) => !drop.has(l.to)); if (!i.links.length) delete i.links; }
  return out;
}

/** Ein Bild über mehrere Wände, so verteilt, wie sie im Raum hängen: je Wand ihr Ausschnitt. Lücken dazwischen fehlen im Bild */
export function spread(list: Wall[], pic: [number, number]): Region[] {
  const { right, up } = list[0], boxes = list.map((w) => ({ x: w.at.dot(right) - w.size[0] / 2, y: -w.at.dot(up) - w.size[1] / 2, w: w.size[0], h: w.size[1] }));
  const x0 = Math.min(...boxes.map((b) => b.x)), y0 = Math.min(...boxes.map((b) => b.y)), W = Math.max(...boxes.map((b) => b.x + b.w)) - x0, H = Math.max(...boxes.map((b) => b.y + b.h)) - y0;
  const k = Math.min(pic[0] / W, pic[1] / H), mx = (pic[0] - W * k) / 2, my = (pic[1] - H * k) / 2;
  return boxes.map((b) => [(mx + (b.x - x0) * k) / pic[0], (my + (b.y - y0) * k) / pic[1], (b.w * k) / pic[0], (b.h * k) / pic[1]].map((x) => Math.round(x * 1e5) / 1e5) as Region);
}

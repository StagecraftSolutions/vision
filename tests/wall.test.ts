import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { activeItems, readPlan, type Item } from "../src/core/plan.ts";
import { walls } from "../src/core/screen.ts";
import { mates } from "../src/core/snap.ts";
import { sample } from "../src/core/starts.ts";
import { regrow, barParts, barsOf, build, erase, extentOf, family, fill, gridOf, put, spread, wallOf, whole } from "../src/core/wall.ts";

const load = () => { const p = readPlan(readFileSync(new URL("../public/vorlagen/festival.json", import.meta.url), "utf8")); p.choices!.find((c) => c.id === "led")!.active = 0; return p; };
const BIG = "dmt_premiere_ps39_500x1000", SMALL = "dmt_premiere_ps39_500x500";
const setup = () => { const p = load(), items = activeItems(p), w = walls(items, p.parts).sort((a, b) => b.items.length - a.items.length)[0], mods = family(p.parts[BIG], Object.values(p.parts)), bars = barParts(p.parts[BIG], Object.values(p.parts)); return { p, items, mine: wallOf(w.items[3].id, items, p.parts), mods, bars }; };
const mm = (c: Record<string, number>, w: number, h: number) => [c.x1 - c.x0, c.y1 - c.y0].join() === [w, h].join();

test("LED-Wand bauen: Fläche füllen, Modul teilen, zusammenlegen und löschen", () => {
  const { p, mods } = setup(); assert.deepEqual(mods.map((m) => m.id), [BIG, SMALL]);
  const f = fill(3000, 2500, mods); assert.deepEqual([BIG, SMALL].map((k) => f.filter((c) => c.part === k).length), [12, 6]); assert.ok(f.filter((c) => c.part === SMALL).every((c) => c.y === 2000)); assert.equal(fill(3000, 2500, mods, SMALL).length, 30);
  const split = put(f, { part: SMALL, x: 0, y: 500 }, mods); assert.equal(split.length, f.length + 1); assert.ok(split.some((c) => c.part === SMALL && c.x === 0 && c.y === 0));
  const back = put(split, { part: BIG, x: 0, y: 0 }, mods); assert.equal(back.length, f.length); assert.ok(mm(extentOf(back, p.parts), 3000, 2500)); assert.ok(whole(back, p.parts));
  assert.ok(!whole(back.filter((c) => c.x !== 500), p.parts)); assert.equal(erase(f, 20, 700, p.parts).length, f.length - 1);
});
test("LED-Wand bauen: unveränderte Module bleiben, Flugrahmen und Schellen folgen der Breite", () => {
  const { p, items, mine, mods, bars } = setup(), g = gridOf(mine, p.parts), had = barsOf(mine, items, p.parts), total = p.items.length; assert.equal(mine.length, 36); assert.ok(mm(extentOf(g.cells, p.parts), 6000, 3000)); assert.equal(had.length, 6); assert.ok(had.every((b) => b.hooks.length === 2));
  assert.deepEqual(new Set(build(p, items, mine, g.cells, mods, bars)), new Set(mine.map((i) => i.id))); assert.equal(p.items.length, total);
  // Eine Spalte Platz je Seite weniger und 50 cm höher
  const ids = new Set(build(p, activeItems(p), mine, fill(4000, 3500, mods, undefined, 1000, 0), mods, bars)), now = activeItems(p).filter((i) => ids.has(i.id)), w = walls(activeItems(p), p.parts).find((x) => x.items.some((i) => ids.has(i.id)))!;
  assert.deepEqual(w.size, [4000, 3500]); assert.equal(w.items.length, 32); assert.equal(now.filter((i) => mine.some((m) => m.id === i.id)).length, 24); assert.ok(now.every((i) => i.play?.show === "strahlen" && i.option?.value === 0));
  const all = mates(activeItems(p), p.parts), b = barsOf(now, activeItems(p), p.parts, all); assert.equal(b.length, 4); assert.ok(b.every((x) => x.hooks.length === 2)); assert.equal(p.items.length, total - 36 + 32 - 2 * 3);
  // Breiter: neue Rahmen hängen mit Schellen an derselben Höhe
  const wide = new Set(build(p, activeItems(p), now, fill(6000, 3500, mods, undefined, -1000, 0), mods, bars)), more = barsOf(activeItems(p).filter((i) => wide.has(i.id)), activeItems(p), p.parts); assert.equal(more.length, 6); assert.ok(more.every((x) => x.hooks.length === 2 && x.hooks[0].item.pos[1] === had[0].hooks[0].item.pos[1]));
});
test("LED-Wand: ein Bild über mehrere Wände folgt ihrer Lage", () => {
  const { p, items } = setup(), l = walls(items, p.parts).sort((a, b) => a.at.x - b.at.x), r = spread(l, [1920, 1080]); assert.equal(l.length, 3);
  assert.ok(Math.abs(r[0][0]) < 1e-3 && Math.abs(r[2][0] + r[2][2] - 1) < 1e-3); assert.ok(Math.abs(r[1][0] + r[1][2] / 2 - 0.5) < 1e-3);
  const px = (i: number) => (r[i][2] * 1920) / l[i].size[0]; assert.ok(Math.abs(px(0) - px(1)) < 1e-4); assert.ok(Math.abs((r[1][3] * 1080) / l[1].size[1] - px(1)) < 1e-4);
  const one: Item = { ...l[0].items[0], id: "x" }; assert.deepEqual(wallOf("fehlt", [one], p.parts), []);
});
test("LED-Wand: wächst die Wand, bleibt der Ausschnitt am selben Fleck", () => {
  const { p, mine, mods, bars } = setup(); for (const i of mine) i.play = { show: "eigen", map: [0.2, 0.2, 0.6, 0.6] };
  const ids = build(p, activeItems(p), mine, fill(8000, 3000, mods, undefined, -1000, 0), mods, bars), on = p.items.filter((i) => ids.includes(i.id)); assert.ok(on.every((i) => i.play!.map!.join() === "0.1,0.2,0.8,0.6")); assert.deepEqual(regrow([0, 0, 1, 1], { x0: 0, y0: 0, x1: 10, y1: 10 }, { x0: 0, y0: 0, x1: 5, y1: 20 }), [0, 0, 0.5, 2]);
});
test("Startseite: LED-Wand hängt mit allen Schellen am Tor", () => {
  const raw = readFileSync(new URL("../public/vorlagen/festival.json", import.meta.url), "utf8"); for (const [k, n] of [["led-wand-6x3", 3], ["led-wand-4x25", 1]] as const) { const s = sample(k, readPlan(raw)); assert.equal(walls(s.items, s.parts).length, n); assert.ok(s.items.some((i) => i.part.startsWith("hofkon_"))); }
});

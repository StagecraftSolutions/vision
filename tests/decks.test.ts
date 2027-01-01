import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { clashing, deckOf, hull, putDeck, snapRect, tile, TURN } from "../src/core/decks.ts";
import { mates } from "../src/core/snap.ts";
import { feet } from "../src/core/feet.ts";
import { emptyPlan, readPlan, type Part } from "../src/core/plan.ts";

const base = Object.values(readPlan(readFileSync(new URL("../public/vorlagen/buehne_l.json", import.meta.url), "utf8")).parts).find((p) => p.id === "nivtec_podest_200x100")!;
const size = (w: number, d: number): Part => ({ ...structuredClone(base), id: `p${w}x${d}`, name: `${w}x${d}`, size: [w, 90, d] }), main = size(2000, 1000), all = [main, size(1000, 1000), size(1500, 1000), size(2000, 500), size(1000, 500), size(500, 500), size(1500, 500), size(2000, 390), size(1000, 390)];
const area = (l: { part: Part }[]) => l.reduce((s, x) => s + x.part.size[0] * x.part.size[2], 0);

test("Fläche belegen: genau, mit wenigen Podesten, ohne Lücke", () => {
  const a = tile(8000, 6000, main, all)!; assert.equal(a.decks.length, 24); assert.ok(a.decks.every((x) => x.part === main && !x.turned));
  const b = tile(7000, 4500, main, all)!; assert.deepEqual([b.w, b.d], [7000, 4500]); assert.equal(area(b.decks), 7000 * 4500);
  const rects = b.decks.map((x, k) => ({ id: String(k), part: x.part.id, y: 800, turned: x.turned, x: x.x, z: x.z, w: x.part.size[x.turned ? 2 : 0], d: x.part.size[x.turned ? 0 : 2] })); assert.equal(clashing(rects).size, 0); assert.deepEqual(hull(rects), { x0: 0, z0: 0, x1: 7000, z1: 4500 });
  const c = tile(4000, 2000, main, all, true)!; assert.ok(c.decks.every((x) => x.turned)); assert.equal(c.decks.length, 4);
  const d = tile(6200, 4100, main, all)!; assert.deepEqual([d.w, d.d], [6000, 4000], "nächstes mögliches Maß");
  assert.ok(tile(3000, 3000, size(1000, 1000), all)!.decks.every((x) => x.part.id === "p1000x1000"), "nichts Größeres als gewählt");
});
test("Podeste rasten an Kanten und stecken danach auch in 3D ineinander", () => {
  const p = emptyPlan(), a = putDeck(p, base, 0, 800, 0, false), r = snapRect({ x: 2060, z: 40, w: 2000, d: 1000 }, [deckOf(a, p.parts)!], 120, 100); assert.deepEqual(r, { x: 2000, z: 0, on: true }); putDeck(p, base, r.x, 800, r.z, false);
  assert.ok(mates(p.items, p.parts).length > 0); assert.equal(feet(p.items, p.parts).length, 6);
  assert.deepEqual(snapRect({ x: 9040, z: 40, w: 2000, d: 1000 }, [deckOf(a, p.parts)!], 120, 100), { x: 9000, z: 0, on: false }, "sonst Raster");
});
test("Gedreht erkannt, Schräges nur in 3D", () => { const p = emptyPlan(), a = putDeck(p, base, 0, 800, 0, true); assert.deepEqual([deckOf(a, p.parts)!.w, deckOf(a, p.parts)!.turned], [1000, true]); a.rot = [0, 0.2, 0, 0.98]; assert.equal(deckOf(a, p.parts), null); assert.equal(TURN.length, 2); });

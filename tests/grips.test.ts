import assert from "node:assert/strict";
import test from "node:test";
import { Vector3 } from "three";
import { arc3, joined, lengthOf, outline, ringOf, ringPath, toOval } from "../src/core/arrange.ts";
import { marks, pull } from "../src/core/grips.ts";
import { addPath, validPaths } from "../src/core/groups.ts";
import { emptyPlan, readPlan, type Part, type Plan, type Twin, type Vec3 } from "../src/core/plan.ts";
import { multiply, reshape, settle } from "../src/core/twin.ts";

const plan = (): Plan => ({ name: "", parts: {}, items: [] }) as unknown as Plan;
const near = (a: number, b: number, e = 1) => assert.ok(Math.abs(a - b) <= e, `${a} statt ${b}`);

test("Kreis als Pfad: Durchmesser ziehen, Mitte bleibt", () => {
  const p = plan(), id = addPath(p, ringPath([1000, 0, 2000], new Vector3(0, 1, 0), new Vector3(1500, 0, 0)));
  assert.ok(validPaths(p.paths)); near(ringOf(p.paths![id])!.r, 1500); near(lengthOf(p.paths![id]), 2 * Math.PI * 1500, 10);
  assert.equal(marks(p, { path: id }).reads[0].text, "Ø 3 m");
  assert.equal(pull(p, { path: id }, "radius", new Vector3(1000, 0, 4010), 50), "Ø 4 m");
  const c = ringOf(p.paths![id])!; near(c.c.x, 1000); near(c.c.z, 2000); near(c.r, 2000);
  pull(p, { path: id }, "mitte", new Vector3(0, 0, 0), 50); near(ringOf(p.paths![id])!.c.length(), 0); near(ringOf(p.paths![id])!.r, 2000);
});
test("Bogen setzt ohne Knick an und behält seine Form, wenn ein Ende wandert", () => {
  const m = joined(new Vector3(1000, 0, 0), new Vector3(1, 0, 0), new Vector3(2000, 0, 1000))!, g = arc3(new Vector3(1000, 0, 0), m, new Vector3(2000, 0, 1000))!;
  near(g.r, 1000); near(g.c.z, 1000); near((g.angle * 180) / Math.PI, 90);
  const p = plan(), id = addPath(p, { pts: [[0, 0, 0], [1000, 0, 0], [2000, 0, 1000]], mids: [null, m.toArray() as Vec3] });
  const l = outline(p.paths![id]); near(l[2].clone().sub(l[1]).normalize().x, 1, 0.01); near(lengthOf(p.paths![id]), 1000 + Math.PI * 500, 5);
  pull(p, { path: id }, "p2", new Vector3(3000, 0, 2000), 50); const q = p.paths![id]; near(arc3(new Vector3(...q.pts[1]), new Vector3(...q.mids![1]!), new Vector3(...q.pts[2]))!.r, 2000, 2);
  assert.match(marks(p, { path: id }).reads[1].text, /^R 2 m, Länge 3,14 m$/);
});
test("Kaputte Bögen werden nicht geladen", () => { const ok = { a: { name: "P", pts: [[0, 0, 0], [1, 0, 0]], mids: [null] } }; assert.ok(validPaths(ok)); assert.ok(!validPaths({ a: { ...ok.a, mids: [[1, 2]] } })); });
const box: Part = { id: "a", name: "a", layer: "buehne", size: [500, 500, 500], docks: [], rails: [], origin: "bottom", source: "eigen" };
const one = (pos: Vec3, t: Twin) => { const p = emptyPlan(); p.parts = { a: box }; p.items = [{ id: "i0", part: "a", pos, rot: [0, 0, 0, 1] }]; const r = multiply(p, ["i0"], t); assert.ok("of" in r); return { p, of: r.of }; };
const change = (p: Plan, f: () => void) => { const before = structuredClone(p.items); f(); settle(p, before, []); };
const wide = (p: Plan, c: Vec3) => p.items.map((i) => Math.round(Math.hypot(i.pos[0] - c[0], i.pos[2] - c[2])));

test("Anordnung im Kreis: Radius, Mitte und Winkel ziehen", () => {
  const { p, of } = one([2000, 0, 0], { mirror: false, at: [0, 0, 0], by: [0, 1, 0], arc: 360, turn: true, count: 5 });
  const m = marks(p, { of }); assert.deepEqual(m.grips.map((g) => g.id), ["mitte", "radius"]); assert.equal(m.reads[0].text, "Ø 4 m");
  change(p, () => assert.equal(pull(p, { of }, "radius", new Vector3(0, 0, 3010), 50), "Ø 6 m")); assert.deepEqual(wide(p, [0, 0, 0]), [3000, 3000, 3000, 3000, 3000]);
  change(p, () => { pull(p, { of }, "mitte", new Vector3(1000, 700, 500), 50); }); assert.deepEqual(p.twins![of].at, [1000, 0, 500]); assert.deepEqual(wide(p, [1000, 0, 500]), [3000, 3000, 3000, 3000, 3000]);
  change(p, () => reshape(p, of, { ...structuredClone(p.twins![of]), arc: 120 })); const e = marks(p, { of }).grips.find((g) => g.id === "ende")!; assert.ok(e);
  change(p, () => { pull(p, { of }, "ende", new Vector3(1000 - 3000, 0, 500), 50); }); assert.equal(p.twins![of].arc, 180); assert.deepEqual(wide(p, [1000, 0, 500]), [3000, 3000, 3000, 3000, 3000]); assert.doesNotThrow(() => readPlan(JSON.stringify(p)));
});
test("Oval und Reihe: Breite, Tiefe und Länge ziehen", () => {
  const t: Twin = { mirror: false, at: [0, 0, 0], by: [0, 1, 0], arc: 360, turn: true, count: 6 }, { p, of } = one([0, 0, 2000], toOval(t, new Vector3(0, 0, 2000))), o = () => p.twins![of].track!.oval!, deep = o().deep;
  const g = (id: string) => marks(p, { of }).grips.find((x) => x.id === id)!.at.clone(); change(p, () => { pull(p, { of }, "breite", g("breite").multiplyScalar(2), 50); }); assert.equal(o().deep, deep); const w = o().wide; near(w, 2 * g("breite").length());
  change(p, () => { pull(p, { of }, "tiefe", g("tiefe").multiplyScalar(0.5), 50); }); near(o().deep, deep / 2, 50); assert.equal(o().wide, w);
  const r = one([0, 0, 0], { mirror: false, at: [0, 0, 0], by: [1000, 0, 0], count: 4 }); change(r.p, () => assert.equal(pull(r.p, { of: r.of }, "ende", new Vector3(4500, 0, 20), 50), "4,5 m, je 1,5 m")); assert.deepEqual(r.p.items.map((i) => i.pos[0]).sort((a, b) => a - b), [0, 1500, 3000, 4500]);
});
test("Gurt als Pfad: geht mit der Traverse mit, bleibt ohne sie stehen", () => {
  const p = emptyPlan(); p.parts = { a: box }; p.items = [{ id: "t", part: "a", pos: [0, 3000, 0], rot: [0, 0, 0, 1] }, { id: "i0", part: "a", pos: [0, 0, 0], rot: [0, 0, 0, 1] }];
  const line = { pts: [[0, 3000, 0], [2000, 3000, 0]] as Vec3[], rail: "t" }, path = addPath(p, line), r = multiply(p, ["i0"], { mirror: false, at: [0, 0, 0], by: [1, 0, 0], count: 3, track: { ...line, path } }); assert.ok("of" in r);
  const ys = () => p.items.filter((i) => i.twin).map((i) => Math.round(i.pos[1])), xs = () => p.items.filter((i) => i.twin).map((i) => Math.round(i.pos[0])).sort((a, b) => a - b); assert.deepEqual(xs(), [0, 1000, 2000]); const y = ys()[0];
  change(p, () => { p.items[0].pos = [500, 4000, 0]; }); assert.deepEqual(p.paths![path].pts, [[500, 4000, 0], [2500, 4000, 0]]); assert.deepEqual(xs(), [500, 1500, 2500]); assert.deepEqual(ys(), [y + 1000, y + 1000, y + 1000]);
  assert.equal(marks(p, { path }).grips.length, 0); change(p, () => { p.items = p.items.filter((i) => i.id !== "t"); }); assert.equal(p.paths![path].rail, undefined); assert.deepEqual(xs(), [500, 1500, 2500]); assert.ok(marks(p, { path }).grips.length); assert.doesNotThrow(() => readPlan(JSON.stringify(p)));
});

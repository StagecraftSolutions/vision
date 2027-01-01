import assert from "node:assert/strict";
import test from "node:test";
import { Vector3 } from "three";
import { along, circle, halves, lengthOf, lines, ovalTrack, radius, stepOf, toCircle, toOval } from "../src/core/arrange.ts";
import { addAxis, ensurePlanes } from "../src/core/groups.ts";
import { EXAMPLES } from "../src/core/parts.ts";
import { emptyPlan, readPlan, type Part, type Plan, type Twin, type Vec3 } from "../src/core/plan.ts";
import { movePlane, multiply, pair, reshape, settle } from "../src/core/twin.ts";

const box: Part = { id: "a", name: "a", layer: "buehne", size: [500, 500, 500], docks: [], rails: [], origin: "bottom", source: "eigen" };
const plan = (...at: Vec3[]): Plan => { const p = emptyPlan(); p.parts = { a: box }; p.items = at.map((pos, k) => ({ id: `i${k}`, part: "a", pos, rot: [0, 0, 0, 1] })); return p; };
const change = (p: Plan, f: () => void, sel: string[] = []) => { const before = structuredClone(p.items); f(); settle(p, before, sel); };
const xs = (p: Plan, k = 0) => p.items.filter((i) => i.twin).sort((a, b) => a.twin!.n - b.twin!.n).map((i) => Math.round(i.pos[k]) + 0);

test("Fünf Elemente auf einem Kreis: gleiche Winkel, gleicher Halbmesser, mitgedreht", () => {
  const p = plan([2000, 0, 0]), t: Twin = { mirror: false, at: [0, 0, 0], by: [0, 1, 0], arc: 360, turn: true, count: 5 }; const r = multiply(p, ["i0"], t); assert.ok("of" in r); assert.equal(p.items.length, 5); assert.equal(stepOf(t), 72);
  for (const i of p.items) assert.ok(Math.abs(Math.hypot(i.pos[0], i.pos[2]) - 2000) < 0.1); assert.equal(new Set(p.items.map((i) => i.rot.join())).size, 5);
  change(p, () => { p.items[2].pos[1] = 300; }, [p.items[2].id]); assert.ok(p.items.every((i) => i.pos[1] === 300)); assert.ok(Math.abs(radius(p.twins![r.of], [p.items[0]]) - 2000) < 0.1);
  change(p, () => reshape(p, r.of, { ...p.twins![r.of], arc: 180, count: 3, turn: false })); assert.deepEqual(xs(p), [2000, 0, -2000]); assert.ok(p.items.every((i) => i.rot[3] === p.items[0].rot[3]));
  change(p, () => { for (const i of p.items) i.pos[0] += 500; }); assert.deepEqual(p.twins![r.of].at, [500, 0, 0]); assert.doesNotThrow(() => readPlan(JSON.stringify(p)));
});
test("Entlang eines Pfads: gleichmäßig, mit festem Abstand, um die Ecke gedreht, rund", () => {
  const p = plan([100, 0, 50]), t: Twin = { mirror: false, at: [0, 0, 0], by: [1, 0, 0], count: 5, track: { pts: [[0, 0, 0], [2000, 0, 0], [2000, 0, 2000]] } }, r = multiply(p, ["i0"], t) as { of: string }; assert.deepEqual(xs(p), [0, 1000, 2000, 2000, 2000]); assert.deepEqual(xs(p, 2), [0, 0, 0, 1000, 2000]);
  change(p, () => reshape(p, r.of, { ...p.twins![r.of], turn: true, count: 4, track: { ...p.twins![r.of].track!, gap: 1500, from: 200 } })); assert.deepEqual(xs(p), [200, 1700, 2000, 2000]); const last = p.items.find((i) => i.twin?.n === 3)!; assert.ok(Math.abs(Math.abs(last.rot[1]) - Math.SQRT1_2) < 1e-3);
  const c = { pts: [[0, 0, 0], [1000, 0, 1000], [2000, 0, 0]] as Vec3[], smooth: true as const }; assert.ok(lengthOf(c) > 2850); assert.ok(along(c, lengthOf(c) / 2).at.distanceTo({ x: 1000, y: 0, z: 1000 }) < 2);
  // Die lange Seite folgt dem Pfad, egal wie er an der alten Stelle lief
  const q = plan([0, 0, 0]); multiply(q, ["i0"], { ...t, turn: true, track: { pts: [[0, 0, 0], [0, 0, 3000]] } }); assert.ok(q.items.every((i) => Math.abs(Math.abs(i.rot[1]) - Math.SQRT1_2) < 1e-3));
  assert.throws(() => readPlan(JSON.stringify({ ...p, twins: { [r.of]: { ...t, track: { pts: [[0, 0, 0]] } } } })));
});
test("Lampen am Gurt: fluchtende Traversen zählen zusammen, Gurte haben Namen, die Traverse nimmt alles mit", () => {
  const truss = EXAMPLES.find((x) => x.rails.length === 4 && x.size[0] >= 2000)!, lamp = EXAMPLES.find((x) => x.id === "beispiel_lampe")!, l = truss.size[0], p = emptyPlan(); p.parts = { [truss.id]: truss, [lamp.id]: lamp };
  p.items = [{ id: "t1", part: truss.id, pos: [-l / 2, 4000, 0], rot: [0, 0, 0, 1] }, { id: "t2", part: truss.id, pos: [l / 2, 4000, 0], rot: [0, 0, 0, 1] }, { id: "l", part: lamp.id, pos: [0, 1000, 3000], rot: [0, 0, 0, 1] }];
  const all = lines(p.items, p.parts); assert.equal(all.length, 4); assert.deepEqual(all.map((x) => x.name).sort(), ["Obergurt hinten", "Obergurt vorn", "Untergurt hinten", "Untergurt vorn"]); const g = all.find((x) => x.name === "Untergurt vorn")!; assert.equal(g.pts[1][0] - g.pts[0][0], 2 * l);
  const r = multiply(p, ["l"], { mirror: false, at: [0, 0, 0], by: [1, 0, 0], count: 4, track: { pts: g.pts, rail: g.item, from: 300, to: 300 } }); assert.ok("of" in r);
  assert.deepEqual(xs(p), [0, 1, 2, 3].map((n) => Math.round(-l + 300 + (n * (2 * l - 600)) / 3))); assert.ok(p.items.filter((i) => i.twin).every((i) => i.pos[1] === g.pts[0][1] && i.pos[2] === g.pts[0][2]));
  const was = xs(p); change(p, () => { for (const i of p.items) if (!i.twin) i.pos[1] += 1000; }); assert.ok(p.items.filter((i) => i.twin).every((i) => i.pos[1] === g.pts[0][1] + 1000)); assert.deepEqual(xs(p), was);
  change(p, () => { for (const i of p.items) i.pos[0] += 250; }); assert.deepEqual(xs(p), was.map((x) => x + 250)); assert.equal(p.twins![r.of].track!.pts[0][0], -l + 250);
});
test("Zwei vorhandene Objekte symmetrisch machen, danach bewegen sie sich gespiegelt", () => {
  const p = plan([-2000, 0, 100], [1800, 0, 0]), h = halves(p.items, p.parts, "i0")!; assert.deepEqual(h.by, [1, 0, 0]); assert.equal(h.at[0], -100);
  const r = pair(p, h.a.map((i) => i.id), h.b.map((i) => i.id), { mirror: true, at: [0, 0, 0], by: [1, 0, 0] }); assert.ok("of" in r); ensurePlanes(p); assert.equal(p.items.length, 2); assert.deepEqual(p.items[1].pos, [2000, 0, 100]);
  change(p, () => { p.items[1].pos[0] = 2500; }, ["i1"]); assert.equal(p.items[0].pos[0], -2500); assert.equal(halves(plan([0, 0, 0], [1000, 0, 0], [2000, 0, 0]).items, { a: box }, "i0"), null);
});
test("Ein neuer Kreis beginnt bei der Auswahl, ohne dass sich die Exemplare überschneiden", () => { const p = plan([3000, 0, 0]), t = circle(p.items, 700); assert.equal(t.count, 5); assert.equal(radius(t, p.items), 1000); assert.deepEqual(t.at, [2000, 0, 0]); });
test("Oval: gleiche Abstände, auch als Ausschnitt, erstes Exemplar bleibt stehen", () => {
  const p = plan([0, 0, -2000]), t = toOval({ mirror: false, at: [0, 0, 0], by: [0, 1, 0], arc: 360, turn: true, count: 8 }, new Vector3(0, 0, -2000)), r = multiply(p, ["i0"], t) as { of: string }; assert.equal(p.items.length, 8); assert.deepEqual(p.items[0].pos.map(Math.round).map((x) => x + 0), [0, 0, -2000]); assert.deepEqual(p.items[0].rot, [0, 0, 0, 1]);
  const o = t.track!.oval!; assert.deepEqual([o.wide, o.deep], [6000, 4000]); for (const i of p.items) assert.ok(Math.abs((i.pos[0] / 3000) ** 2 + (i.pos[2] / 2000) ** 2 - 1) < 0.01);
  const far = (k: number) => Math.round(Math.hypot(p.items[k].pos[0], p.items[k].pos[2])); assert.ok(Math.abs(far(4) - 2000) < 5 && Math.abs(far(2) - 3000) < 5);
  change(p, () => { const x = structuredClone(p.twins![r.of]); x.track = ovalTrack(x.by, { ...o, arc: 180 }); x.count = 3; reshape(p, r.of, x); }); assert.deepEqual(p.items.map((i) => [Math.abs(Math.round(i.pos[0])), Math.round(i.pos[2]) + 0]), [[0, -2000], [3000, 0], [0, 2000]].map((x) => x)); assert.doesNotThrow(() => readPlan(JSON.stringify(p)));
  change(p, () => { for (const i of p.items) i.pos[0] += 700; }); assert.equal(p.twins![r.of].track!.oval!.at[0], 700);
  change(p, () => reshape(p, r.of, { ...toCircle(p.twins![r.of]), arc: 360, count: 4 })); assert.equal(p.items.length, 4); for (const i of p.items) assert.ok(Math.abs(Math.hypot(i.pos[0] - 700, i.pos[2]) - 2000) < 1);
});
test("Oval um eine Achse geht mit ihr und nimmt sie mit", () => {
  const p = plan([2000, 300, 0]), a = addAxis(p, [0, 0, 0], [0, 1, 0]), r = multiply(p, ["i0"], { ...toOval({ mirror: false, at: [0, 0, 0], by: [0, 1, 0], arc: 360, turn: true, count: 4, plane: a }, new Vector3(2000, 300, 0)) }) as { of: string }, was = p.items.map((i) => i.pos[0]);
  change(p, () => movePlane(p, a, [500, 0, 0], [0, 1, 0])); p.items.forEach((i, k) => assert.ok(Math.abs(i.pos[0] - was[k] - 500) < 0.1)); assert.deepEqual(p.twins![r.of].track!.oval!.at, [500, 300, 0]);
  change(p, () => { for (const i of p.items) i.pos[2] += 400; }); assert.deepEqual(p.planes![a].at, [500, 0, 400]); assert.deepEqual(p.twins![r.of].track!.oval!.at, [500, 300, 400]); const still = structuredClone(p.items); change(p, () => { p.items[0].locked = true; }); p.items.forEach((i, k) => i.pos.forEach((x, j) => assert.ok(Math.abs(x - still[k].pos[j]) < 1)));
});

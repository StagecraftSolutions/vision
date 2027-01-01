import assert from "node:assert/strict";
import test from "node:test";
import { copies, whole } from "../src/core/build.ts";
import { addPlane, chain, dissolve, dropPlane, ensurePlanes, exactly, makeGroup, membersOf, mirroredAt } from "../src/core/groups.ts";
import { emptyPlan, readPlan, type Part, type Plan } from "../src/core/plan.ts";
import { tree } from "../src/core/tree.ts";
import { movePlane, multiply, settle } from "../src/core/twin.ts";

const box = (id: string, layer: Part["layer"] = "buehne"): Part => ({ id, name: id, layer, size: [500, 500, 500], docks: [], rails: [], origin: "bottom", source: "eigen" });
const plan = (): Plan => { const p = emptyPlan(); p.parts = { a: box("a"), b: box("b", "licht") }; p.items = [1000, 2000, 3000, 4000].map((x, k) => ({ id: `i${k}`, part: k < 3 ? "a" : "b", pos: [x, 0, 0], rot: [0, 0, 0, 1] })); return p; };
const x = (p: Plan) => p.items.map((i) => i.pos[0]), change = (p: Plan, f: () => void, sel: string[] = []) => { const before = structuredClone(p.items); f(); settle(p, before, sel); };

test("Gruppen ineinander: Auswahl als Ganzes, geöffnet einzeln, auflösen eine Stufe", () => {
  const p = plan(), inner = makeGroup(p, ["i0", "i1"]), all = makeGroup(p, ["i0", "i1", "i2"]), s = (focus = "") => ({ groups: p.groups, focus });
  assert.deepEqual(chain(p.groups, p.items[0].group), [inner, all]); assert.equal(whole(["i0"], p.items, s()).length, 3); assert.equal(whole(["i0"], p.items, s(all)).length, 2); assert.equal(whole(["i2"], p.items, s(all)).length, 1); assert.equal(whole(["i0"], p.items, s(inner)).length, 1);
  assert.equal(makeGroup(p, ["i0", "i1"]), inner, "schon eine Gruppe"); assert.equal(exactly(p, p.items.slice(0, 3)), all);
  const c = copies(p.items.slice(0, 3), [0, 0, 1000], p); p.items.push(...c); const g = chain(p.groups, c[0].group); assert.equal(g.length, 2); assert.ok(!g.includes(all)); assert.equal(membersOf(p, g[1]).length, 3);
  dissolve(p, all); assert.deepEqual(chain(p.groups, p.items[0].group), [inner]); assert.equal(p.items[2].group, undefined); assert.doesNotThrow(() => readPlan(JSON.stringify(p)));
});
test("Eine Kopie aus einer geöffneten Gruppe bleibt darin", () => { const p = plan(), g = makeGroup(p, ["i0", "i1"]); assert.equal(copies([p.items[0]], [0, 0, 500], p)[0].group, g); });
test("Zwei Gruppen an einer Spiegelebene: Ebene verschieben und drehen nimmt beide mit", () => {
  const p = plan(), e = addPlane(p, [0, 0, 0], [1, 0, 0]), at = () => ({ mirror: true, at: [...p.planes![e].at], by: [...p.planes![e].by], plane: e }) as Parameters<typeof multiply>[2];
  makeGroup(p, ["i0", "i1"]); multiply(p, ["i0", "i1"], at()); multiply(p, ["i2"], at()); assert.deepEqual(x(p), [1000, 2000, 3000, 4000, -1000, -2000, -3000]); assert.equal(mirroredAt(p, e).length, 2);
  assert.equal(Object.values(p.groups!).map((g) => g.name).join(), "Gruppe 1,Gruppe 1 gespiegelt");
  for (const k of [200, 350, 500]) movePlane(p, e, [k, 0, 0], [1, 0, 0]); assert.deepEqual(x(p), [1000, 2000, 3000, 4000, 0, -1000, -2000]);
  change(p, () => { p.items[0].pos[0] = 1500; }); assert.equal(p.items[4].pos[0], -500); assert.deepEqual(p.planes![e].at, [500, 0, 0]);
  // Nur eine der beiden Gruppen samt Gegenstück verschoben: Die gemeinsame Ebene bleibt
  change(p, () => { for (const i of [p.items[2], p.items[6]]) i.pos[0] += 100; }, ["i2"]); assert.deepEqual(p.planes![e].at, [500, 0, 0]); assert.deepEqual([p.items[2].pos[0], p.items[6].pos[0]], [3100, -2100]);
  // Alles zusammen: Die Ebene wandert mit
  change(p, () => { for (const i of p.items) i.pos[0] += 100; }); assert.deepEqual(p.planes![e].at, [600, 0, 0]); assert.equal(p.items[6].pos[0], -2000);
  movePlane(p, e, [0, 0, 0], [0, 0, 1]); assert.equal(Math.round(p.items[6].pos[0]), 3200);
  const back = readPlan(JSON.stringify(p)); assert.equal(Object.keys(back.planes!).length, 1); dropPlane(p, e); assert.equal(p.twins, undefined); assert.equal(p.items.length, 7); assert.ok(p.items.every((i) => !i.twin));
});
test("Frühere Pläne: Gleiche Spiegelungen teilen sich eine Ebene", () => {
  const p = plan(); multiply(p, ["i0"], { mirror: true, at: [0, 0, 0], by: [1, 0, 0] }); multiply(p, ["i1"], { mirror: true, at: [0, 0, 700], by: [-1, 0, 0] }); multiply(p, ["i2"], { mirror: false, at: [0, 0, 0], by: [0, 0, 900] }); ensurePlanes(p); assert.equal(Object.keys(p.planes!).length, 1);
});
test("Spiegeln innerhalb einer Gruppe bleibt in der Gruppe", () => { const p = plan(), g = makeGroup(p, ["i0", "i1", "i2"]); multiply(p, ["i0", "i1"], { mirror: true, at: [0, 0, 0], by: [1, 0, 0] }); assert.equal(membersOf(p, g).length, 5); assert.equal(new Set(p.items.slice(0, 2).concat(p.items.slice(4)).map((i) => i.group)).size, 2); });
test("Baum: Gruppen zuerst, lose Teile nach Ebene und Art", () => {
  const p = plan(); makeGroup(p, ["i0", "i1"]); addPlane(p, [0, 0, 0], [1, 0, 0]); const t = tree(p, p.items);
  assert.deepEqual(t.map((n) => n.kind), ["planes", "group", "layer", "layer"]); assert.deepEqual(t[1].kids.map((n) => [n.kind, n.ids.length]), [["type", 2]]); assert.equal(t[1].kids[0].kids[0].up, t[1].id); assert.equal(t[2].kids[0].kind, "item");
});

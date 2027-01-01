// Baum nach Räumen, Ebenen, Achsen und Anordnungen
import assert from "node:assert/strict";
import test from "node:test";
import { addAxis, addPath, addPlane, dropPlane, makeGroup, ensurePlanes } from "../src/core/groups.ts";
import { emptyPlan, readPlan, type Part, type Plan, type Vec3 } from "../src/core/plan.ts";
import { addRoom, NONE } from "../src/core/rooms.ts";
import { tree } from "../src/core/tree.ts";
import { movePlane, multiply, setPath, settle } from "../src/core/twin.ts";

const box: Part = { id: "a", name: "Kiste", layer: "buehne", size: [500, 500, 500], docks: [], rails: [], origin: "bottom", source: "eigen" };
const plan = (...at: Vec3[]): Plan => { const p = emptyPlan(); p.parts = { a: box }; p.items = at.map((pos, k) => ({ id: `i${k}`, part: "a", pos, rot: [0, 0, 0, 1] })); return p; };
const change = (p: Plan, f: () => void) => { const was = structuredClone(p.items); f(); settle(p, was); };

test("Räume stehen oben im Baum, darin Gruppen und Teile, der Rest unter „Ohne Raum“", () => {
  const p = plan([0, 0, 0], [800, 0, 0], [0, 0, 900]), a = addRoom(p, "Saal"), b = addRoom(p, "Foyer");
  p.items.push({ id: "f", part: "a", pos: [b.pos[0], 0, b.pos[2]], rot: [0, 0, 0, 1] }, { id: "weg", part: "a", pos: [900000, 0, 0], rot: [0, 0, 0, 1] }); makeGroup(p, ["i0", "i1"]);
  const t = tree(p, p.items, true); assert.deepEqual(t.map((n) => n.kind), ["room", "room", "room"]); assert.equal(t.at(-1)!.id, NONE); assert.deepEqual([t[0].id, t[1].ids], [a.id, ["f"]]);
  assert.equal(t.reduce((n, x) => n + x.ids.length, 0), p.items.length); const keys: string[] = [], walk = (l: typeof t) => l.forEach((n) => { keys.push(n.key); walk(n.kids); }); walk(t); assert.equal(new Set(keys).size, keys.length);
  assert.ok(tree(p, p.items).every((n) => n.kind !== "room"));
});
test("Anordnungen stehen mit ihrer Art im Baum, auch ohne Ebene", () => {
  const p = plan([1000, 0, 0], [3000, 0, 3000]), e = addPlane(p, [0, 0, 0], [1, 0, 0]); multiply(p, ["i0"], { mirror: true, at: [0, 0, 0], by: [1, 0, 0], plane: e }); multiply(p, ["i1"], { mirror: false, at: [0, 0, 0], by: [900, 0, 0], count: 3 });
  const t = tree(p, p.items), w = t.find((n) => n.kind === "twins")!; assert.deepEqual(w.kids.map((n) => [n.shape, n.name, n.ids.length]), [["spiegel", "Gespiegelt: Kiste", 2], ["reihe", "3 in einer Reihe: Kiste", 3]]); assert.equal(t[0].kids[0].kids.length, 1);
});
test("Kreis um eine Achse: folgt der Achse und bleibt beim Entfernen stehen", () => {
  const p = plan([2000, 0, 0]), a = addAxis(p, [0, 0, 0], [0, 1, 0]), { of } = multiply(p, ["i0"], { mirror: false, at: [0, 0, 0], by: [0, 1, 0], arc: 360, turn: true, count: 4, plane: a }) as { of: string };
  assert.equal(p.items.length, 4); const mid = () => p.items.reduce((s, i) => [s[0] + i.pos[0] / 4, s[1] + i.pos[2] / 4], [0, 0]).map(Math.round);
  assert.deepEqual(mid(), [0, 0]); change(p, () => movePlane(p, a, [500, 0, 300], [0, 1, 0])); assert.deepEqual(p.twins![of].at, [500, 0, 300]); assert.deepEqual(mid(), [500, 300]);
  change(p, () => { for (const i of p.items) i.pos[0] += 1000; }); assert.deepEqual(p.planes![a].at, [1500, 0, 300]); assert.deepEqual(mid(), [1500, 300]);
  const back = readPlan(JSON.stringify(p)); assert.equal(back.planes![a].axis, true); assert.equal(back.twins![of].plane, a);
  dropPlane(p, a); assert.equal(p.twins![of].plane, undefined); assert.equal(p.items.length, 4); assert.ok(p.items.every((i) => i.twin));
});
test("Alte Spiegelungen nehmen keine Achse als Ebene", () => { const p = plan([1000, 0, 0]); addAxis(p, [0, 0, 0], [1, 0, 0]); multiply(p, ["i0"], { mirror: true, at: [0, 0, 0], by: [1, 0, 0] }); ensurePlanes(p); assert.equal(Object.keys(p.planes!).length, 2); });
test("Pfad als eigenes Element: Aufgereihtes folgt ihm und nimmt ihn mit", () => {
  const p = plan([0, 0, 0], [0, 0, 5000]), w = addPath(p, { pts: [[0, 0, 0], [6000, 0, 0]] }), on = () => ({ pts: structuredClone(p.paths![w].pts), path: w }), a = multiply(p, ["i0"], { mirror: false, at: [0, 0, 0], by: [1, 0, 0], count: 3, turn: true, track: on() }) as { of: string }, b = multiply(p, ["i1"], { mirror: false, at: [0, 0, 0], by: [1, 0, 0], count: 2, turn: true, track: on() }) as { of: string };
  const xz = (of: string) => p.items.filter((i) => i.twin?.of === of).map((i) => [Math.round(i.pos[0]), Math.round(i.pos[2])]); assert.deepEqual(xz(a.of), [[0, 0], [3000, 0], [6000, 0]]);
  const t = tree(p, p.items); assert.deepEqual(t[0].kids.map((n) => [n.kind, n.name, n.kids.length]), [["path", "Pfad 1", 2]]);
  change(p, () => setPath(p, w, { pts: [[0, 0, 0], [0, 0, 4000]] })); assert.deepEqual(xz(a.of), [[0, 0], [0, 2000], [0, 4000]]); assert.deepEqual(xz(b.of), [[0, 0], [0, 4000]]);
  change(p, () => movePlane(p, w, [1000, 0, 0], [0, 1, 0])); assert.deepEqual(xz(b.of), [[1000, 0], [1000, 4000]]);
  change(p, () => { for (const i of p.items) if (i.twin?.of === a.of) i.pos[0] += 500; }); assert.equal(p.paths![w].pts[0][0], 1500); assert.deepEqual(xz(a.of), [[1500, 0], [1500, 2000], [1500, 4000]]); assert.deepEqual(xz(b.of), [[1500, 0], [1500, 4000]]);
  change(p, () => { for (const i of p.items) i.pos[2] += 100; }); assert.deepEqual(p.paths![w].pts[0], [1500, 0, 100]); assert.deepEqual(xz(b.of), [[1500, 100], [1500, 4100]]);
  const back = readPlan(JSON.stringify(p)); assert.equal(back.paths![w].name, "Pfad 1"); assert.throws(() => readPlan(JSON.stringify({ ...p, paths: { x: { name: "a", pts: [[0, 0, 0]] } } }))); dropPlane(p, w); assert.equal(p.paths, undefined); assert.equal(p.items.length, 5); assert.ok(p.items.every((i) => i.twin));
});

import assert from "node:assert/strict";
import test from "node:test";
import { Vector3 } from "three";
import { copies, whole } from "../src/core/build.ts";
import { EXAMPLES } from "../src/core/parts.ts";
import { onTube, points, tubes } from "../src/core/points.ts";
import { emptyPlan, readPlan, type Item, type Part, type Vec3 } from "../src/core/plan.ts";
import { findSnap } from "../src/core/snap.ts";

const P: Record<string, Part> = Object.fromEntries(EXAMPLES.map((p) => [p.id, p]));
const it = (id: string, part: string, pos: Vec3, more: Partial<Item> = {}): Item => ({ id, part, pos, rot: [0, 0, 0, 1], ...more });
const T3 = "beispiel_traverse_3000", L = "beispiel_lampe";

test("Eine Gruppe wird als Ganzes ausgewählt und kopiert, die Kopie ist eine eigene Gruppe ohne Sperre", () => {
  const items = [it("a", T3, [0, 0, 0], { group: "g", locked: true }), it("b", T3, [3000, 0, 0], { group: "g" }), it("c", L, [0, 0, 0])];
  assert.deepEqual(whole(["b"], items).sort(), ["a", "b"]);
  assert.deepEqual(whole(["c"], items), ["c"]);
  const c = copies(items.slice(0, 2), [500, 0, 0]);
  assert.equal(c[0].group, c[1].group); assert.notEqual(c[0].group, "g"); assert.equal(c[0].locked, undefined); assert.equal(c[1].pos[0], 3500);
  assert.equal(items[0].locked, true);
});
test("Gruppe und Sperre werden gespeichert, Unsinn wird abgelehnt", () => {
  const p = emptyPlan(); p.parts[L] = P[L]; p.items.push(it("a", L, [0, 0, 0], { group: "g", locked: true }));
  assert.deepEqual(readPlan(JSON.stringify(p)), p);
  assert.throws(() => readPlan(JSON.stringify({ ...p, items: [{ ...p.items[0], locked: "ja" }] })));
});
test("Räumliche Ansicht: es rastet ein, was im Bild übereinander liegt", () => {
  const truss = [it("a", T3, [0, 3000, 0])], eye: Vec3 = [0, 3000, 8000];
  // Lampe 2 m vor der Traverse, vom Auge aus genau vor dem unteren Gurt
  const k = 1 - 2000 / 8000, lamp = it("l", L, [600 * k, 3000 - 120 * k, 2000]);
  assert.equal(findSnap([lamp], truss, P, { reach: 100 }), null);
  const s = findSnap([lamp], truss, P, { reach: 100, eye })!.poses.get("l")!.pos;
  assert.ok(Math.abs(s[0] - 600) < 30 && s[1] === 2880, String(s));
});
test("Nur eine Achse: es rastet nur, was auf ihr liegt", () => {
  const truss = [it("a", T3, [0, 3000, 0])], only = { axis: [1, 0, 0] as Vec3 };
  assert.equal(findSnap([it("b", T3, [3060, 3040, 0])], truss, P, { reach: 200, only }), null);
  assert.deepEqual(findSnap([it("b", T3, [3060, 3000, 0])], truss, P, { reach: 200, only })?.poses.get("b")?.pos, [3000, 3000, 0]);
  assert.deepEqual(findSnap([it("b", T3, [3060, 3040, 0])], truss, P, { reach: 200, only: { axis: [0, 0, 1], plane: true } })?.poses.get("b")?.pos, [3000, 3000, 0]);
});
test("Markante Punkte: Verbindungen, Ecken und jede Stelle auf dem Rohr", () => {
  const i = it("a", T3, [0, 3000, 0]), all = points(i, P[T3]);
  assert.equal(all.filter((p) => p.name === "Verbindungspunkt").length, 2);
  assert.ok(all.some((p) => p.name === "Ecke"));
  const t = tubes(i, P[T3])[0], at = onTube(t, new Vector3(433, 3000, 5000), new Vector3(0, 0, -1), 100);
  assert.ok(Math.abs((at.x - t.a.x) % 100) < 1e-6 && Math.abs(at.x - 433) <= 50, String(at.toArray()));
});

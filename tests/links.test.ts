import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { adjust, axesOf, hungBy, link, linked, rigid, setAxis } from "../src/core/axes.ts";
import { copies } from "../src/core/build.ts";
import { controls, setValue, valueOf } from "../src/core/joints.ts";
import { EXAMPLES } from "../src/core/parts.ts";
import { activeItems, emptyPlan, readPlan, type Item, type Part, type Vec3 } from "../src/core/plan.ts";
import { mates } from "../src/core/snap.ts";

const T = "beispiel_traverse_3000";
/** Vereinfachter Lift mit zwei Auszügen, die zusammen fahren, oben ein Zapfen; dazu ein Kasten mit runder Aufnahme unten */
const lift: Part = { id: "lift", name: "Lift", layer: "traversen", size: [600, 1000, 600], origin: "bottom-center", rails: [], model: { shape: "tube" }, docks: [{ id: "oben", system: "stand35", origin: [0, 1000, 0], axis: [0, 1, 0], up: [0, 0, 1], turns: 24, gender: "m", part: "b" }],
  motion: [{ id: "a", type: "slide", name: "Auszug", origin: [0, 0, 0], axis: [0, 1, 0], min: 0, max: 500, drive: "hub" }, { id: "b", type: "slide", name: "Auszug", origin: [0, 0, 0], axis: [0, 1, 0], min: 0, max: 500, parent: "a", drive: "hub" }] } as unknown as Part;
const box: Part = { id: "box", name: "Box", layer: "ton", size: [300, 400, 300], origin: "bottom-center", rails: [], model: { shape: "tube" }, docks: [{ id: "unten", system: "stand35", origin: [0, 0, 0], axis: [0, -1, 0], up: [0, 0, 1], turns: 24, gender: "f" }] } as unknown as Part;
const P: Record<string, Part> = { ...Object.fromEntries(EXAMPLES.map((p) => [p.id, p])), lift, box };
const it = (id: string, part: string, pos: Vec3, more: Partial<Item> = {}): Item => ({ id, part, pos, rot: [0, 0, 0, 1], ...more });
const setup = () => [it("l", "lift", [0, 0, 0]), it("b", "box", [0, 1000, 0])];
const apply = (items: Item[], poses: Map<string, object>) => items.map((i) => ({ ...i, ...poses.get(i.id) }));

test("Auszüge mit gemeinsamem Antrieb sind ein Regler und bleiben in ihren Grenzen", () => {
  const [c, ...rest] = controls(lift); assert.equal(rest.length, 0); assert.equal(c.max, 1000);
  for (const w of [0, 300, 1000]) assert.equal(valueOf(c, { joints: setValue(c, {}, w) }), w);
});
test("Lift ausfahren: Was oben sitzt, fährt mit, der Lift bleibt stehen", () => {
  const items = setup(), axis = axesOf("l", items, P).find((a) => a.kind === "slide")!, after = apply(items, setAxis(axis, 700, items, P));
  assert.deepEqual(after.map((i) => i.pos), [[0, 0, 0], [0, 1700, 0]]);
  assert.equal(mates(after, P).length, 1, "bleibt verbunden");
});
test("Der Auszug lässt sich auch an dem Teil verstellen, das oben sitzt", () => {
  const items = setup(); assert.ok(axesOf("b", items, P).some((a) => a.item === "l" && a.kind === "slide"));
});
test("Runde Verbindung: Die Box dreht auf dem Stativ, auch fest verbunden und von beiden Seiten aus", () => {
  const items = setup(); link(items, mates(items, P)[0], true);
  for (const id of ["b", "l"]) {
    const axis = axesOf(id, items, P).find((a) => a.kind === "turn")!, after = apply(items, setAxis(axis, 90, items, P));
    assert.deepEqual(after[0].rot, [0, 0, 0, 1], "der Lift steht am Boden"); assert.ok(Math.abs(Math.abs(after[1].rot[1]) - Math.SQRT1_2) < 1e-4); assert.equal(mates(after, P).length, 1);
  }
});
test("Fest verbunden: gemeinsam bewegt, gespeichert, kopiert und beim Löschen aufgeräumt", () => {
  const items = [it("a", T, [0, 0, 0]), it("b", T, [3000, 0, 0]), it("c", T, [6000, 0, 0])], [m] = mates(items, P).filter((x) => [x.a.item, x.b.item].includes("a"));
  link(items, m, true); assert.ok(linked(items, m)); assert.deepEqual(rigid(["b"], items).sort(), ["a", "b"]); assert.deepEqual(rigid(["c"], items), ["c"]);
  const p = emptyPlan(); p.parts[T] = P[T]; p.items = items; assert.deepEqual(readPlan(JSON.stringify(p)), p);
  const c = copies(items.slice(0, 2), [0, 1000, 0]); assert.equal(rigid([c[0].id], [...items, ...c]).length, 2); assert.ok(!rigid([c[0].id], [...items, ...c]).includes("a"));
  link(items, m, false); assert.ok(items.every((i) => !i.links));
});
for (const s of ["m", "l"]) test(`Vorlage ${s.toUpperCase()}: Das Array hängt an echten Punkten und pendelt nach dem Schwerpunkt aus`, () => {
  const p = readPlan(readFileSync(new URL(`../public/vorlagen/buehne_${s}.json`, import.meta.url), "utf8")), items = activeItems(p), all = mates(items, p.parts), n = s === "l" ? 6 : 4;
  for (const f of items.filter((i) => i.part === "dbtechnologies_drk_208")) {
    const h = hungBy(f.id, items, p.parts, all)!; assert.equal(h.ids.size, n + 1); assert.ok(h.open <= 1, "nur der Rahmen darf ohne Gewicht sein"); assert.ok(Math.abs(h.tilt) < 2, `Rahmen ${h.tilt}°`); assert.ok(Math.hypot(h.center.x - h.at.x, h.center.z - h.at.z) < 1);
    // Flugpunkt weiter hinten: Der Rahmen kippt nach vorn, alles bleibt zusammen
    const axis = axesOf(f.id, items, p.parts, all).find((a) => a.item === f.id && a.kind === "slide")!, after = apply(items, adjust(axis, axis.value + 44, items, p.parts)) as Item[], g = hungBy(f.id, after, p.parts)!;
    assert.equal(g.ids.size, n + 1); assert.ok(Math.abs(g.tilt - h.tilt) > 1); assert.ok(g.at.distanceTo(h.at) < 1, "der Haken bleibt, wo er ist");
  }
});

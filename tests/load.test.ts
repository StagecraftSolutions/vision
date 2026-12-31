import assert from "node:assert/strict";
import { Quaternion, Vector3 } from "three";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loads } from "../src/core/load.ts";
import { activeItems, readPlan, type Item, type Part, type Vec3 } from "../src/core/plan.ts";

const D = (id: string, system: string, y: number, gender?: "m" | "f", x = 0) => ({ id, system, origin: [x, y, 0], axis: [0, y > 0 ? 1 : -1, 0], up: [0, 0, 1], turns: 24, ...(gender ? { gender } : {}) });
const p = (id: string, more: object) => ({ id, name: id, layer: "traversen", size: [200, 1000, 200], origin: "bottom", rails: [], docks: [], source: "library", ...more }) as unknown as Part;
const hook = (id: string, y: number, down: boolean, x = 0) => ({ id, system: "hang", origin: [x, y, 0], axis: [0, down ? -1 : 1, 0], up: [0, 0, 1], turns: 24 });
const P: Record<string, Part> = Object.fromEntries([
  p("stativ", { weightKg: 4, loadKg: 40, docks: [D("o", "stand35", 1000, "m")] }), p("adapter", { size: [50, 50, 50], weightKg: 1, docks: [{ ...D("u", "stand35", 0, "f") }, D("o", "thread-m10", 50, "m")] }),
  p("box", { weightKg: 30, docks: [D("u", "thread-m10", 0, "f")] }), p("schwer", { weightKg: 50, docks: [D("u", "thread-m10", 0, "f")] }), p("unbekannt", { docks: [D("u", "thread-m10", 0, "f")] }),
  p("motor", { weightKg: 20, loadKg: 250, docks: [hook("unten", 0, true)] }), p("balken", { size: [4000, 100, 100], weightKg: 100, docks: [-1000, 0, 1000].map((x) => hook(`h${x}`, 100, false, x)) }), p("last", { weightKg: 300, docks: [hook("oben", 1000, false)] }),
].map((x) => [x.id, x]));
const it = (id: string, part: string, pos: Vec3): Item => ({ id, part, pos, rot: [0, 0, 0, 1] });
const of = (l: ReturnType<typeof loads>, id: string) => l.find((x) => x.ids.includes(id));

test("Stehende Last: Das Gewicht läuft über den Adapter ins Stativ", () => {
  const l = loads([it("s", "stativ", [0, 0, 0]), it("a", "adapter", [0, 1000, 0]), it("b", "box", [0, 1050, 0])], P);
  assert.deepEqual([of(l, "s")!.kg, of(l, "s")!.state], [31, "fits"]); assert.deepEqual([of(l, "a")!.kg, of(l, "a")!.state], [30, "open"], "Adapter ohne Traglast ist nie in Ordnung"); assert.equal(of(l, "b"), undefined);
});
test("Überlast wird erkannt, auch wenn das Stativ auf einem Podest steht", () => {
  for (const y of [0, 1000]) { const s = of(loads([it("s", "stativ", [0, y, 0]), it("a", "adapter", [0, y + 1000, 0]), it("b", "schwer", [0, y + 1050, 0])], P), "s")!; assert.deepEqual([s.kg, s.state], [51, "over"]); }
});
test("Fehlt ein Gewicht, ist die Last ein Mindestwert und nicht in Ordnung", () => {
  const s = of(loads([it("s", "stativ", [0, 0, 0]), it("a", "adapter", [0, 1000, 0]), it("b", "unbekannt", [0, 1050, 0])], P), "s")!; assert.deepEqual([s.kg, s.missing, s.state], [1, 1, "open"]);
});
test("Hängende Last am Motor", () => {
  const m = of(loads([it("m", "motor", [0, 3000, 0]), it("x", "last", [0, 2000, 0])], P), "m")!; assert.deepEqual([m.kg, m.state], [300, "over"]);
});
test("Zwei Motoren teilen nach dem Schwerpunkt, bei drei bleibt es offen", () => {
  const two = loads([it("a", "motor", [-1000, 3100, 0]), it("b", "motor", [0, 3100, 0]), it("t", "balken", [0, 3000, 0])], P); assert.deepEqual([of(two, "a")!.kg, of(two, "b")!.kg], [0, 100]);
  const even = loads([it("a", "motor", [-1000, 3100, 0]), it("b", "motor", [1000, 3100, 0]), it("t", "balken", [0, 3000, 0])], P); assert.deepEqual(even.map((l) => [l.kg, l.state]), [[50, "fits"], [50, "fits"]]);
  const three = loads([-1000, 0, 1000].map((x) => it(`m${x}`, "motor", [x, 3100, 0])).concat(it("t", "balken", [0, 3000, 0])), P); assert.ok(three.every((l) => l.guess && l.state === "open"));
});
test("Vorlage L: Das Array hängt am Flugrahmen, der Schäkel ohne Angabe bleibt offen", () => {
  const plan = readPlan(readFileSync(new URL("../public/vorlagen/buehne_l.json", import.meta.url), "utf8")), items = activeItems(plan), l = loads(items, plan.parts), by = (part: string) => l.find((x) => items.find((i) => i.id === x.ids[0])!.part === part)!;
  assert.deepEqual([by("dbtechnologies_drk_208").kg, by("dbtechnologies_drk_208").limit, by("dbtechnologies_drk_208").state], [108.6, 260, "fits"]); assert.equal(by("form_schaekel").state, "open"); assert.equal(l.filter((x) => x.truss).length, 1);
});
for (const [name, lifts] of [["distanzstange", 0], ["gabellift", 2]] as const) test(`Beispiel ${name}: alles sitzt aneinander, die Last kommt unten an`, () => {
  const plan = readPlan(readFileSync(new URL(`../public/vorlagen/beispiel_${name}.json`, import.meta.url), "utf8")), items = activeItems(plan), l = loads(items, plan.parts), of = (part: string) => l.filter((x) => items.find((i) => i.id === x.ids[0])!.part === part);
  assert.match(plan.notes![0], /keinen Standsicherheitsnachweis/); assert.ok(l.every((x) => x.state !== "over" && !x.guess && !x.tips));
  if (lifts) { const [a, b] = of("vmb_tl_a300"); assert.equal(a.kg, b.kg); assert.equal(a.limit, 300); }
  else { assert.equal(of("km_21337").length, 2); for (const i of items.filter((x) => x.part === "dbtechnologies_vio_x206")) { const front = new Vector3(0, 0, 1).applyQuaternion(new Quaternion(...i.rot)); assert.ok(front.y < -0.1 && front.x * i.pos[0] < 0, "nach unten und zur Mitte"); } }
});

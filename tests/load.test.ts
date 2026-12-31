import assert from "node:assert/strict";
import { Quaternion, Vector3 } from "three";
import { readFileSync } from "node:fs";
import test from "node:test";
import { adjust, axesOf } from "../src/core/axes.ts";
import { attach, worldDocks } from "../src/core/snap.ts";
import { loads, stretches } from "../src/core/load.ts";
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
test("Vorlage L: Das Array hängt am Flugrahmen, der Bügel ohne Angabe bleibt offen, nichts ist überlastet", () => {
  const plan = readPlan(readFileSync(new URL("../public/vorlagen/buehne_l.json", import.meta.url), "utf8")), items = activeItems(plan), l = loads(items, plan.parts), by = (part: string) => l.find((x) => items.find((i) => i.id === x.ids[0])!.part === part)!;
  assert.deepEqual([by("dbtechnologies_drk_208").kg, by("dbtechnologies_drk_208").limit, by("dbtechnologies_drk_208").state], [108.6, 680, "fits"]); assert.equal(by("greenpin_g4161_2000").state, "fits"); assert.equal(by("dbtechnologies_vb_2x6_buegel").state, "open"); assert.ok(l.every((x) => x.state !== "over")); assert.equal(l.filter((x) => x.truss).length, 1);
});
test("Traglast nach Höhe: zwischen den belegten Höhen bleibt es offen, bei vollem Auszug ist es Überlast", () => {
  const tall = { ...P.stativ, id: "hoch", loadKg: 3, motion: [{ id: "a", type: "slide", name: "Höhe", origin: [0, 0, 0], axis: [0, 1, 0], min: 0, max: 2000 }], docks: [{ ...P.stativ.docks[0], part: "a" }], loads: [{ at: ["o"], use: "top", kg: 40, curve: { by: "height", origin: [0, 0, 0], axis: [0, 1, 0], points: [[3000, 3]] } }] } as unknown as Part, parts = { ...P, hoch: tall };
  const at = (up: number, load: string) => of(loads([{ ...it("s", "hoch", [0, 0, 0]), joints: { a: up } }, it("a", "adapter", [0, 1000 + up, 0]), it("b", load, [0, 1050 + up, 0])], parts), "s")!;
  assert.deepEqual([at(500, "box").state, at(500, "box").open.length], ["open", 1]); assert.equal(at(2000, "box").state, "over"); assert.equal(at(500, "schwer").state, "over");
});
test("Ausladung am Gabellift: weiter draußen trägt er weniger, zu weit ist unzulässig, zu leicht bleibt offen", () => {
  const lift = (points: [number, number][], minKg?: number) => ({ ...P.motor, id: "arm", weightKg: 100, docks: [{ ...hook("unten", 500, true), origin: [0, 500, 600] }], loads: [{ at: ["unten"], use: "any", kg: 400, ...(minKg ? { minKg } : {}), curve: { by: "reach", origin: [0, 0, 0], axis: [0, 0, 1], points } }] }) as unknown as Part;
  const run = (l: Part) => of(loads([it("m", "arm", [0, 1500, 0]), it("x", "last", [0, 1000, 600])], { ...P, arm: l }), "m")!;
  assert.deepEqual([run(lift([[500, 350], [700, 320]])).limit, run(lift([[500, 350], [700, 320]])).state], [350, "fits"]);
  assert.equal(run(lift([[500, 350], [700, 200]])).state, "open"); assert.equal(run(lift([[500, 250], [700, 200]])).state, "over"); assert.equal(run(lift([[400, 350], [500, 350]])).state, "over"); assert.equal(run(lift([[500, 350], [700, 320]], 310)).state, "open");
});
test("Falsche Richtung und Last über Personen bleiben offen", () => {
  const m = (loads: object[]) => ({ ...P.motor, loads }) as unknown as Part, run = (l: object[]) => of(loads([it("m", "motor", [0, 3000, 0]), it("x", "last", [0, 2000, 0])], { ...P, motor: m(l) }), "m")!;
  assert.equal(run([{ at: ["unten"], use: "hang", kg: 500 }]).state, "fits"); assert.equal(run([{ at: ["unten"], use: "top", kg: 500 }]).state, "open"); assert.equal(run([{ at: ["unten"], use: "hang", kg: 500, overPeopleKg: 250 }]).state, "open"); assert.equal(run([{ at: ["anders"], use: "hang", kg: 500 }]).state, "open"); assert.equal(run([{ at: ["unten"], use: "hang", kg: null }]).state, "open");
});
for (const [name, lifts] of [["distanzstange", 0], ["gabellift", 2]] as const) test(`Beispiel ${name}: alles sitzt aneinander, die Last kommt unten an`, () => {
  const plan = readPlan(readFileSync(new URL(`../public/vorlagen/beispiel_${name}.json`, import.meta.url), "utf8")), items = activeItems(plan), l = loads(items, plan.parts), of = (part: string) => l.filter((x) => items.find((i) => i.id === x.ids[0])!.part === part);
  assert.match(plan.notes![0], /keinen Standsicherheitsnachweis/); assert.ok(l.every((x) => x.state !== "over" && !x.guess && !x.tips));
  if (lifts) { const [a, b] = of("vmb_tl_a300"); assert.equal(a.kg, b.kg); assert.equal(a.limit, 300); }
  else { assert.equal(of("km_21337").length, 2); for (const i of items.filter((x) => x.part === "dbtechnologies_vio_x206")) { const front = new Vector3(0, 0, 1).applyQuaternion(new Quaternion(...i.rot)); assert.ok(front.y < -0.1 && front.x * i.pos[0] < 0, "nach unten und zur Mitte"); } }
});
const example = (name: string, change: (p: ReturnType<typeof readPlan>) => void = () => {}) => { const plan = readPlan(readFileSync(new URL(`../public/vorlagen/beispiel_${name}.json`, import.meta.url), "utf8")); change(plan); return { items: activeItems(plan), parts: plan.parts }; };
test("Last auf der Gabel: weiter vorn trägt der Lift weniger, beide Lifte fahren gemeinsam, ab der Grenze ist es Überlast", () => {
  const { items, parts } = example("gabellift", (p) => { p.parts["hofkon_290_4_3000"].weightKg = 240; }), lift = items.find((i) => i.part === "vmb_tl_a300")!, axis = axesOf(lift.id, items, parts).find((a) => a.name.startsWith("Auflage"))!;
  const at = (v: number) => { const p = adjust(axis, v, items, parts), now = items.map((i) => ({ ...i, ...p.get(i.id) })); return { now, l: loads(now, parts).filter((x) => now.find((i) => i.id === x.ids[0])!.part === "vmb_tl_a300") }; };
  assert.ok(at(0).l.every((x) => x.state !== "over" && !x.warn)); const far = at(460); assert.equal(far.l.length, 2); assert.ok(far.l.every((x) => x.state === "over"), "beide überlastet");
  assert.ok(far.l[0].on.some((id) => items.find((i) => i.id === id)!.part === "hofkon_290_4_3000"), "die Traverse gehört zur Last");
  const list = stretches(axis, items, parts)!; assert.deepEqual(list.map((s) => s.alarm), [null, "warn", "over"]); assert.equal(list[0].from, 0); assert.equal(list.at(-1)!.to, 460);
  for (const s of list) assert.equal(at((s.from + s.to) / 2).l[0].state === "over", s.alarm === "over");
});
test("Liegt die Traverse auf zwei Liften, zählt ihr Schwerpunkt und nicht das Rohr auf der Gabel", () => {
  const { items, parts } = example("gabellift", (p) => { p.parts["vmb_tl_a300"].loads![0].curve!.points = [[200, 300], [300, 1]]; }), l = loads(items, parts).filter((x) => items.find((i) => i.id === x.ids[0])!.part === "vmb_tl_a300");
  assert.equal(l.length, 2); assert.ok(l.every((x) => x.state !== "over"), "Rohr 337 mm vor dem Mast, Schwerpunkt davor bei etwa 217 mm");
});
test("Kurbelstativ: Die Warnung hängt am Auszug", () => {
  const tall = { ...P.stativ, id: "hoch", motion: [{ id: "a", type: "slide", name: "Höhe", origin: [0, 0, 0], axis: [0, 1, 0], min: 0, max: 2000 }], docks: [{ ...P.stativ.docks[0], part: "a" }], loads: [{ at: ["o"], use: "top", kg: 40, curve: { by: "height", origin: [0, 0, 0], axis: [0, 1, 0], points: [[2500, 3]] } }] } as unknown as Part;
  const parts = { ...P, hoch: tall }, items = [it("s", "hoch", [0, 0, 0]), it("a", "adapter", [0, 1000, 0]), it("b", "box", [0, 1050, 0])], list = stretches(axesOf("s", items, parts)[0], items, parts)!;
  assert.deepEqual(list.map((s) => s.alarm), ["warn", "over"]); assert.ok(Math.abs(list[0].to - 1500) <= 2);
});
test("Traglast je Loch: Es zählt die Stellung des Flugpunkts", () => {
  const frame = { ...P.motor, id: "rahmen", motion: [{ id: "loch", type: "slide", name: "Loch", origin: [0, 0, 0], axis: [0, 0, 1], min: 0, max: 250, zero: 0 }], loads: [{ at: ["unten"], use: "hang", kg: 680, curve: { by: "joint", joint: "loch", points: [[30, 430], [140, 680], [250, 260]] } }] } as unknown as Part;
  const at = (v: number) => of(loads([{ ...it("m", "rahmen", [0, 3000, 0]), joints: { loch: v } }, it("x", "last", [0, 2000, 0])], { ...P, rahmen: frame }), "m")!; assert.deepEqual([0, 31, 200].map((v) => [at(v).limit, at(v).state]), [[430, "fits"], [680, "fits"], [260, "over"]]);
});
test("Flugrahmen: an einem Haken zählt das Loch, an zwei Motoren die Angabe für zwei Aufhängungen", () => {
  const { parts } = readPlan(readFileSync(new URL("../public/vorlagen/buehne_l.json", import.meta.url), "utf8")), S = "greenpin_g4161_2000", down = parts[S].docks.find((d) => d.id === "bolzen")!.origin[1];
  const at = (hole: number, docks: string[]) => { const f: Item = { id: "f", part: "dbtechnologies_drk_208", pos: [0, 5000, 0], rot: [0, 0, 0, 1], joints: { flugpunkt: -132 + (hole - 1) * 22 } }, box: Item = { id: "b", part: "dbtechnologies_vio_l208", pos: [0, 0, 0], rot: [0, 0, 0, 1] }; Object.assign(box, attach(box, f, [f], parts));
    const set = [f, box, ...worldDocks([f], parts).filter((d) => docks.includes(d.dock.id)).map((d, k): Item => ({ id: `s${k}`, part: S, pos: [d.at.x, d.at.y - down, d.at.z], rot: [0, 0, 0, 1] }))]; return loads(set, parts).find((l) => l.ids[0] === "f")!; };
  assert.deepEqual([1, 4, 5, 14, 15, 21, 22, 26].map((n) => at(n, ["mitte"]).limit), [430, 430, 680, 680, 450, 450, 260, 260]);
  assert.equal(at(9, ["loch_1", "loch_26"]).limit, 260);
});

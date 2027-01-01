import assert from "node:assert/strict";
import test from "node:test";
import { changedParts, emptyPlan, materials, readPlan, type Item, type Part, type Vec3 } from "../src/core/plan.ts";
import { EXAMPLES, fromArticle } from "../src/core/parts.ts";
import { entries, folders, search } from "../src/core/catalog.ts";
import { examplePlan } from "../src/core/example.ts";
import { attach, connected, findSnap, freeDocks } from "../src/core/snap.ts";

const P: Record<string, Part> = Object.fromEntries(EXAMPLES.map((p) => [p.id, p]));
const deck = fromArticle({ id: "deck", name: "Podest", category: "buehne/podeste", kind: "stage_deck", dimensions: { w: 2000, h: 90, d: 1000 }, mount: { provides: [{ system: "frame-x" }] } })!;
P.deck = deck;
const it = (id: string, part: string, pos: Vec3, rot: Item["rot"] = [0, 0, 0, 1]): Item => ({ id, part, pos, rot });
const T3 = "beispiel_traverse_3000", E2 = "beispiel_ecke_2", L = "beispiel_lampe";
const TOP: Vec3 = [0, -1, 0], FRONT: Vec3 = [0, 0, -1];

test("Podest rastet Kante an Kante ein", () => {
  const s = findSnap([it("b", "deck", [2060, 800, 40])], [it("a", "deck", [0, 800, 0])], P, { reach: 150, view: TOP });
  assert.deepEqual(s?.poses.get("b")?.pos, [2000, 800, 0]);
});
test("Podest rastet nie in ein vorhandenes", () => {
  const s = findSnap([it("c", "deck", [1950, 800, 0])], [it("a", "deck", [0, 800, 0]), it("b", "deck", [2000, 800, 0])], P, { reach: 3000, view: TOP });
  const p = s!.poses.get("c")!.pos;
  assert.ok(Math.abs(p[2]) >= 1000 || p[0] >= 4000 || p[0] <= -2000, String(p));
});
test("Orthografische Ansicht übernimmt die Tiefe, 3D nicht", () => {
  const far = it("b", T3, [3040, 1000, 2500]), a = [it("a", T3, [0, 1030, 0])];
  assert.deepEqual(findSnap([far], a, P, { reach: 100, view: FRONT })?.poses.get("b")?.pos, [3000, 1030, 0]);
  assert.equal(findSnap([far], a, P, { reach: 100 }), null);
});
test("Traverse dreht sich passend unter die Ecke", () => {
  const s = findSnap([it("b", T3, [-1480, 2660, 0])], [it("e", E2, [0, 3000, 0])], P, { reach: 100, view: FRONT })!;
  const b = { ...it("b", T3, [0, 0, 0]), ...s.poses.get("b")! };
  assert.deepEqual(b.pos, [0, 3000 - 355 - 1500, 0]);
  assert.equal(freeDocks([it("e", E2, [0, 3000, 0]), b], P).length, 2);
});
test("Außer Reichweite und falsches System rasten nicht ein", () => {
  assert.equal(findSnap([it("b", T3, [3400, 0, 0])], [it("a", T3, [0, 0, 0])], P, { reach: 100, view: FRONT }), null);
  assert.equal(findSnap([it("b", "deck", [2500, 45, 0])], [it("a", T3, [0, 0, 0])], P, { reach: 2000, view: FRONT }), null);
});
test("Belegte Punkte sind nicht mehr frei", () => assert.equal(freeDocks([it("a", T3, [0, 0, 0]), it("b", T3, [3000, 0, 0])], P).length, 2));
test("Lampe hängt an der gewünschten Stelle am Rohr und behält ihre Drehung", () => {
  const s = findSnap([it("l", L, [700, 2900, 900])], [it("a", T3, [0, 3000, 0])], P, { reach: 100, view: FRONT })!.poses.get("l")!;
  assert.deepEqual(s, { pos: [700, 2880, 120], rot: [0, 0, 0, 1] });
});
test("Lampe bleibt auf dem Rohr, auch über das Ende hinaus", () => assert.equal(findSnap([it("l", L, [1550, 2880, 0])], [it("a", T3, [0, 3000, 0])], P, { reach: 100, view: FRONT })!.poses.get("l")!.pos[0], 1500));
test("Lampe folgt am Rohr dem Raster", () => assert.equal(findSnap([it("l", L, [663, 2880, 0])], [it("a", T3, [0, 3000, 0])], P, { reach: 100, view: FRONT, grid: 100 })!.poses.get("l")!.pos[0], 700));
test("Gruppe behält ihre Drehung", () => {
  const s = findSnap([it("b", T3, [3040, 0, 0]), it("c", T3, [6040, 0, 0])], [it("a", T3, [0, 0, 0])], P, { reach: 100, view: FRONT })!;
  assert.deepEqual([...s.poses.values()].map((p) => p.pos[0]), [3000, 6000]);
});
test("Neues Teil setzt sich an das ausgewählte", () => assert.deepEqual(attach(it("n", T3, [0, 0, 0]), it("a", T3, [0, 0, 0]), [it("a", T3, [0, 0, 0])], P)?.pos, [3000, 0, 0]));
test("Beispielplan ist vollständig verbunden", () => {
  const p = examplePlan(), t = p.items.find((i) => i.part === T3)!, d = p.items.find((i) => i.part === "nivtec_podest_200x100")!;
  assert.equal(connected(t.id, p.items, p.parts).size, 12);
  assert.equal(connected(d.id, p.items, p.parts).size, 12);
  assert.equal(freeDocks(p.items, p.parts).filter((x) => x.dock.system === "truss-beispiel").length, 0);
  assert.deepEqual(readPlan(JSON.stringify(p)), p);
  assert.deepEqual(materials(p).map((g) => [g.layer, g.rows.reduce((s, r) => s + r.count, 0)]), [["buehne", 12], ["traversen", 8], ["licht", 4]]);
});
test("Geänderte Library-Teile werden gemeldet, unbenutzte nicht", () => {
  const p = emptyPlan(); p.parts.deck = deck; p.items.push(it("a", "deck", [0, 800, 0]));
  const now = { ...deck, weightKg: 34, size: [2000, 95, 1000] as Vec3 };
  assert.deepEqual(changedParts(p, new Map([["deck", now]]))[0].fields, ["Maße", "Gewicht"]);
  // StageCraft liefert dieselben Angaben mit anderer Reihenfolge der Felder
  const turn = (x: unknown): unknown => (Array.isArray(x) ? x.map(turn) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).reverse().map(([k, v]) => [k, turn(v)])) : x), was = p.parts.deck;
  assert.deepEqual(changedParts(p, new Map([["deck", turn(was) as Part]])), []);
  assert.equal(changedParts(p, new Map([["deck", structuredClone(deck)]])).length, 0);
  p.items = []; assert.equal(changedParts(p, new Map([["deck", now]])).length, 0);
});
test("Fremde und kaputte Dateien werden abgelehnt", () => {
  for (const s of ["x", "{}", "null", JSON.stringify({ ...emptyPlan(), version: 2 }), JSON.stringify({ ...emptyPlan(), items: [{ id: "a", part: "fehlt", pos: [0, 0, 0], rot: [0, 0, 0, 1] }] })]) assert.throws(() => readPlan(s));
});

test("Rackgeräte bekommen ihre Maße aus Höheneinheiten oder Rackanteil", () => {
  const base = { name: "Gerät", category: "audio/endstufen", kind: "device19" };
  const amp = fromArticle({ ...base, id: "amp", rack: { mount: "rack", units: 2, depth: 435 }, view: { front: true } })!;
  assert.deepEqual([amp.size, amp.layer, amp.model], [[482.6, 88.1, 435], "ton", { view: "amp" }]);
  assert.deepEqual(fromArticle({ ...base, id: "mini", kind: "device", rack: { mount: "bmd", fraction: 1 / 3, depth: 230 } })!.size, [144, 41, 230]);
  assert.equal(fromArticle({ ...base, id: "ohne", rack: { mount: "rack", units: 2 } }), null);
});
test("Katalog: Ordner mit Anzahl, Suche über Hersteller und Ordner", () => {
  const tree = [{ id: "rack", name: "Racks", children: [] }, { id: "audio", name: "Audio", icon: "audio", children: [{ id: "endstufen", name: "Endstufen" }, { id: "mikrofone", name: "Mikrofone" }] }];
  const art = (id: string, name: string, category: string, kind = "device19") => ({ id, name, category, kind, manufacturer: "Muster", rack: { mount: "rack", units: 1, depth: 300 } });
  const list = [art("b", "Amp 10", "audio/endstufen"), art("a", "Amp 9", "audio/endstufen"), art("c", "Kabel", "kabel/kabel", "cable"), { ...art("d", "Case 2,50 m", "neu/ordner"), rack: null }].flatMap(entries);
  const f = folders(tree, list);
  assert.deepEqual(f.map((x) => [x.id, x.count, x.kids.map((k) => k.id)]), [["audio", 2, ["audio/endstufen"]], ["neu", 1, ["neu/ordner"]]]);
  assert.deepEqual(search(list, "muster endstufen", null).map((e) => e.id), ["a", "b"]);
  assert.deepEqual(search(list, "2.5m", null).map((e) => [e.id, e.part]), [["d", null]]);
  assert.deepEqual(search(list, "amp", "neu"), []);
  const truss = ["Traverse 2,00 m", "Traverse 2,50 m", "Traverse 10 m"].map((name, i) => ({ ...list[0], id: String(i), name }));
  assert.deepEqual([search(truss, "2 m", null).length, search(truss, "2,5m", null).length, search(truss, "10 m", null).length], [1, 1, 1]);
});

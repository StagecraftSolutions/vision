import assert from "node:assert/strict";
import { test } from "node:test";
import { insert, outdated, update } from "../src/core/build.ts";
import { multiply, settle, twinCount } from "../src/core/twin.ts";
import { guide } from "../src/core/guide.ts";
import { component, partOf } from "../src/core/make.ts";
import type { Connectors } from "../src/core/panel.ts";
import { emptyPlan, newId, readPlan, type Item, type Part, type Plan, type Vec3 } from "../src/core/plan.ts";
import { seat } from "../src/core/rack.ts";
import { addRoom, inside, moveRoom, NONE, placed, pull } from "../src/core/rooms.ts";

const kasten = partOf(component("Kiste", "sonstiges", "sonstiges", { kind: "kasten", size: [600, 400, 400] })), thing = (part: Part, pos: Vec3, more: Partial<Item> = {}): Item => ({ id: newId(), part: part.id, pos, rot: [0, 0, 0, 1], ...more });
const venue = (): Plan => ({ ...emptyPlan("Venue"), parts: { [kasten.id]: kasten } });

test("Räume: der erste nimmt die ganze Fläche, die Gesamtfläche wächst mit", () => {
  const p = venue(), a = addRoom(p, "Saal"), b = addRoom(p, "Foyer");
  assert.deepEqual([a.width, a.pos], [14000, [0, 0, 0]]); assert.equal(b.pos[0], 7000 + 500 + 4000); assert.ok(p.room.width >= 2 * (b.pos[0] + 4000)); assert.equal(readPlan(JSON.stringify(p)).rooms!.length, 2);
  for (const bad of [[{ ...a, width: 0 }], [a, a], [{ ...a, id: NONE }], "x"]) assert.throws(() => readPlan(JSON.stringify({ ...p, rooms: bad })), /Räume/);
});
test("Zuordnung aus der Lage, Zusammengehöriges bleibt zusammen, Umzug nimmt den Inhalt mit", () => {
  const p = venue(), a = addRoom(p, "Saal"), b = addRoom(p, "Foyer"), one = thing(kasten, [0, 0, 0]), out = thing(kasten, [0, 0, 9000]), g = [thing(kasten, [6900, 0, 0], { group: "g" }), thing(kasten, [5000, 0, 0], { group: "g" })], far = thing(kasten, [b.pos[0], 0, 0], { aim: [b.pos[0], 0, 100] });
  p.items = [one, out, ...g, far]; const at = placed(p); assert.deepEqual([one, out, ...g, far].map((i) => at.get(i.id)), [a.id, NONE, a.id, a.id, b.id]);
  moveRoom(p, b, [b.pos[0], 0, 3000]); assert.deepEqual([far.pos[2], far.aim![2], one.pos[2]], [3000, 3100, 0]); assert.deepEqual(inside(p, b.id), [far]);
  b.pos = [b.pos[0], 4000, 0]; const fresh = thing(kasten, [0, 0, 0]), d = pull(p, b, [fresh]); fresh.pos = fresh.pos.map((x, k) => x + d[k]) as Vec3; p.items.push(fresh); assert.equal(fresh.pos[1], 4000); assert.equal(placed(p).get(fresh.id), b.id);
  assert.equal(placed(venue()).size, 0);
});
test("Bauanleitung: bohren, einsetzen, einbauen von unten, prüfen", () => {
  const cons = { types: {}, connectors: { t1: { n: "TRUE1", s: "TRUE1", type: "true1_in", fit: "fp", fp: { w: 35, h: 35, cut: [{ t: "c", d: 29 }] }, sides: { rear: { term: "solder" } } }, rj: { n: "RJ45", s: "RJ45", type: "rj45", fit: "d", sides: { rear: { face: "rj45" } } } } } as unknown as Connectors;
  const box = partOf(component("Case", "rack", "racks", { kind: "gehaeuse", he: 4, w: 550, d: 600, pad: 30, use: 450, rear: "optional", free: false } as never)), own = partOf(component("Feld", "rack", "racks", { kind: "blende", he: 1, thick: 2, cutouts: [{ id: "a", type: "d", x: 100, y: 22, w: 24, h: 24, label: "Netz", con: "t1", name: "TRUE1 In" }] }));
  const lib: Part = { ...own, id: "p12", name: "Steckerfeld", make: undefined, model: { holes: [12, 1] } }; delete lib.make;
  const p: Plan = { ...venue(), level: "baugruppe", kind: "rack", parts: { [box.id]: box, [own.id]: own, p12: lib } }, c = thing(box, [0, 0, 0], { rail: 400 }), put = (part: Part, side: "vorn" | "hinten", u: number, more: Partial<Item> = {}) => { const i = thing(part, [0, 0, 0], more); p.items.push(i); Object.assign(i, seat(part, c, p.parts, side, u)); };
  p.items.push(c); put(own, "vorn", 3); put(lib, "vorn", 0, { face: { plugs: [{ con: "t1", name: "TRUE1 In" }, { con: "rj", name: "RJ45", label: "A", mount: "hinten" }] } }); put(own, "hinten", 1);
  const g = guide(p, p.items, cons)!, phase = (n: string) => g.phases.find((x) => x.name === n)!.steps; assert.deepEqual(g.phases.map((x) => x.name), ["Blenden vorbereiten", "Gehäuse vorbereiten", "Einbauen", "Prüfen"]);
  const panel = phase("Blenden vorbereiten").find((s) => s.title.startsWith("Steckerfeld bestücken"))!; assert.match(panel.text!, /Loch 1 auf Ø 29 mm.*Von hinten einsetzen: Nummer 2\..*Ohne Stecker: Loch 3/); assert.ok(panel.care);
  assert.match(phase("Gehäuse vorbereiten")[0].text!, /einbauen und auf 400 mm/); assert.deepEqual(phase("Einbauen").map((s) => s.list!.map((t) => t.split(":")[0])), [["HE 4", "HE 1"], ["HE 3"]]);
  assert.equal(phase("Prüfen")[0].list!.length, 3); assert.equal(guide(venue(), []), null);
});
test("Vervielfältigtes Rack: Fertiges gilt an allen Exemplaren, jedes behält seine Teile genau einmal", () => {
  const doc: Plan = { ...venue(), level: "baugruppe", kind: "rack", updated: "2026-01-01" }; doc.items = [thing(kasten, [0, 0, 0]), thing(kasten, [0, 400, 0])];
  const p = venue(); insert(p, doc, [0, 0, 0]); const r = multiply(p, p.items.map((i) => i.id), { mirror: false, at: [0, 0, 0], by: [2000, 0, 0] }, 3); assert.ok("of" in r); assert.equal(p.items.length, 6);
  const next: Plan = { ...structuredClone(doc), updated: "2026-01-02" }; next.items.splice(1, 1, thing(kasten, [0, 800, 0]), thing(kasten, [0, 1200, 0]));
  const before = structuredClone(p.items); update(p, next); settle(p, before, []); assert.equal(outdated(p, [next]).length, 0);
  assert.deepEqual(p.items.map((i) => i.pos.join()).sort(), [0, 2000, 4000].flatMap((x) => [0, 800, 1200].map((y) => `${x},${y},0`)).sort()); assert.equal(twinCount(p, r.of), 3); assert.equal(new Set(p.items.map((i) => i.asm!.id)).size, 3);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { slim, template } from "../src/core/build.ts";
import { GEAR } from "../src/core/gear.ts";
import { addPoint, flyPoint, furnish, guessUnit, ours, ratePoint, settleShell, type Shell } from "../src/core/house.ts";
import { ground } from "../src/core/ground.ts";
import { loads, weigh } from "../src/core/load.ts";
import { emptyPlan, materials, newId, readPlan, type Item, type Part, type Plan } from "../src/core/plan.ts";
import { addRoom, inside, moveRoom, type Room } from "../src/core/rooms.ts";
import { attach } from "../src/core/snap.ts";

const schaekel = { ...GEAR.find((p) => p.id === "form_schaekel")!, weightKg: 300 } as Part;
const hang = (p: Plan, at: Item): Item => { p.parts[schaekel.id] = schaekel; const i: Item = { id: newId(), part: schaekel.id, pos: [0, 0, 0], rot: [0, 0, 0, 1] }; Object.assign(i, attach(i, at, p.items, p.parts)); p.items.push(i); return i; };

test("Flugpunkt: sitzt an der Decke, trägt nach Angabe und ist kein Material", () => {
  const p = emptyPlan("Venue"), r = addRoom(p, "Saal"), a = addPoint(p, 250, r), b = addPoint(p, undefined, r);
  assert.ok(a.pos[1] <= r.height && a.pos[1] > r.height - 100); assert.equal(b.pos[0] - a.pos[0], 1000); assert.deepEqual(inside(p, r.id).length, 2);
  const s = hang(p, a); assert.ok(Math.abs(s.pos[1] - (a.pos[1] - 50)) < 1);
  const on = (i: Item) => loads(p.items, p.parts).find((l) => l.ids[0] === i.id)!;
  assert.deepEqual([on(a).kg, on(a).limit, on(a).state], [300, 250, "over"]);
  ratePoint(p, a, 500); assert.equal(on(a).state, "fits"); ratePoint(p, a); assert.equal(on(a).state, "open");   // ohne Angabe nie in Ordnung
  assert.deepEqual(materials(p).flatMap((g) => g.rows.map((x) => [x.part.id, x.count])), [[schaekel.id, 1]]); assert.deepEqual(ours(p.items), [s]);
  assert.equal(ground(p.items, p.parts, weigh(p.items, p.parts).stands).standing.length, 0);   // belastet die Decke, nicht den Boden
  assert.ok(readPlan(JSON.stringify(p)).items[0].house); assert.throws(() => readPlan(JSON.stringify({ ...p, items: [{ ...a, house: 1 }] })), /unlesbares Objekt/);
  assert.ok(template("Stück", "traversen", p, [a, s]).doc.items.every((i) => !i.house));
  assert.equal(flyPoint(1000).loadKg, 1000);
});
test("3D-Modell: der Raum bekommt seine Maße, die Datei bleibt im Plan", () => {
  const p = emptyPlan("Venue"), r = addRoom(p, "Halle"), shell: Shell = { name: "halle.obj", file: "abc", unit: 1, box: { min: [1000, -200, 0], max: [31000, 7800, 20000] } };
  furnish(r, shell); assert.deepEqual([r.width, r.height, r.depth], [30000, 8000, 20000]); assert.deepEqual(settleShell(r as Room & { shell: Shell }), [-16000, 200, -10000]);
  moveRoom(p, r, [5000, 0, 0]); assert.equal(settleShell(r as Room & { shell: Shell })[0], -11000);
  p.files = { abc: "x", alt: "y" }; assert.deepEqual(Object.keys(slim(p).files!), ["abc"]);
  assert.deepEqual(readPlan(JSON.stringify(p)).rooms![0].shell, shell); assert.throws(() => readPlan(JSON.stringify({ ...p, rooms: [{ ...r, shell: { ...shell, unit: 0 } }] })), /Räume/);
  assert.deepEqual([30, 3000, 30000].map((m) => guessUnit({ min: [0, 0, 0], max: [m * 1000, 1, 1] })), [1, 0.01, 0.001]);
});

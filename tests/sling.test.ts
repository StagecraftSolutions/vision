import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { hitchOf } from "../src/core/joints.ts";
import { loads } from "../src/core/load.ts";
import { activeItems, readPlan, type Item } from "../src/core/plan.ts";
import { attach, clashes, mates } from "../src/core/snap.ts";
import { hang, seats } from "../src/core/sling.ts";

test("Steelflex am Array: jede Anschlagart an jedem Gurt, das Array geht mit und bleibt angehängt", () => {
  const p = readPlan(readFileSync(new URL("../public/vorlagen/buehne_l.json", import.meta.url), "utf8")), items = activeItems(p), sling = items.find((i) => i.part === "safetex_sx_steel_020_1m")!, box = items.filter((i) => i.part === "dbtechnologies_vio_l208" && Math.sign(i.pos[0]) === Math.sign(sling.pos[0])), deck = items.find((i) => i.part.includes("podest"))!, still = [...deck.pos];
  assert.deepEqual(seats(sling, items, p.parts).map((s) => [s.name, s.on]), [["Beide Obergurte", true], ["Beide Untergurte", false]]);
  const low = () => Math.round(Math.max(...box.map((b) => b.pos[1])) - (sling.pos[1] + hitchOf(p.parts[sling.part], sling)!.docks.find((d) => d.axis[1] < 0)!.origin[1])), gap = low(), frame = () => loads(items, p.parts).find((l) => l.ids.includes(sling.id))!.kg, kg = frame();
  for (const h of ["umgelegt", "geschnuert", "durch"]) {
    assert.ok(hang(sling, { hitch: h }, p.items, items, p.parts)); const list = seats(sling, items, p.parts); assert.equal(list.length, h === "durch" ? 2 : 4, h); assert.ok(list.some((s) => s.on), `${h} sitzt an einem Gurt`);
    for (const s of list) { assert.ok(hang(sling, { pos: s.pos }, p.items, items, p.parts)); assert.equal(low(), gap); assert.equal(frame(), kg); assert.ok(mates(items, p.parts).some((m) => m.a.item === sling.id && m.system === "tube-50")); assert.equal(seats(sling, items, p.parts).find((x) => x.on)!.name, s.name); }
  }
  assert.deepEqual(deck.pos, still);
});
const L = () => { const p = readPlan(readFileSync(new URL("../public/vorlagen/buehne_l.json", import.meta.url), "utf8")); return { p, items: activeItems(p) }; };
test("Kette am Array: Steelflex, Schäkel, Lastbügel, Flugrahmen, jedes Glied quer zum nächsten", () => {
  const { p, items } = L(), all = mates(items, p.parts).filter((m) => m.system === "hang"), next = (from: string, to: string) => all.filter((m) => [m.a.item, m.b.item].map((id) => items.find((i) => i.id === id)!.part).sort().join() === [from, to].sort().join()).length;
  assert.deepEqual([next("safetex_sx_steel_020_1m", "greenpin_g4161_2000"), next("greenpin_g4161_2000", "dbtechnologies_drk_208_lastbuegel"), next("dbtechnologies_drk_208_lastbuegel", "dbtechnologies_drk_208")], [2, 2, 2]); assert.deepEqual(clashes(items, p.parts), []);
});
test("Gleich liegende Glieder fallen auf, beim Ansetzen dreht sich ein Glied quer", () => {
  const { p, items } = L(), S = "greenpin_g4161_2000", one: Item = { ...structuredClone(items.find((i) => i.part === S)!), id: "a", pos: [0, 3000, 0], rot: [0, 0, 0, 1] }, down = p.parts[S].docks.find((d) => d.id === "bolzen")!.origin[1];
  assert.equal(clashes([one, { ...one, id: "b", pos: [0, 3000 + down, 0] }], p.parts).length, 1);
  const b = { ...one, id: "b", ...attach({ ...one, id: "b" }, one, [one], p.parts)! }; assert.equal(mates([one, b], p.parts).length, 1); assert.deepEqual(clashes([one, b], p.parts), []);
});

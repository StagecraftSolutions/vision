import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { deckParts } from "../src/core/deckparts.ts";
import { activeItems, readPlan } from "../src/core/plan.ts";

const SMALL = /bolzen|adapter_48|verbinder/, load = (s: string) => readPlan(readFileSync(new URL(`../public/vorlagen/buehne_${s}.json`, import.meta.url), "utf8"));
for (const s of ["m", "l"]) test(`Vorlage ${s.toUpperCase()}: gerechnetes Zubehör gleicht dem gesetzten`, () => {
  const p = load(s), items = activeItems(p), all = deckParts(items, p.parts); assert.ok(all.every((x) => x.key.startsWith("fuss@")), "alles ist schon gesetzt");
  const bare = items.filter((i) => !SMALL.test(i.part)), n = Object.fromEntries(deckParts(bare, p.parts).map((x) => [x.key, x.n]));
  for (const id of ["nivtec_gelaenderbolzen", "nivtec_adapter_48", "nivtec_gelaenderverbinder_150", "nivtec_eck_gelaenderverbinder"]) assert.equal(n[id], items.filter((i) => i.part === id).length, id);
  // Zur Hälfte von Hand gesetzt: nur der Rest wird gerechnet
  const one = [...bare, items.find((i) => i.part === "nivtec_gelaenderbolzen")!]; assert.equal(deckParts(one, p.parts).find((x) => x.key === "nivtec_gelaenderbolzen")!.n, n.nivtec_gelaenderbolzen - 1);
});
test("Eigene Menge gilt statt der gerechneten und wird geprüft", () => {
  const p = load("m"), key = deckParts(p.items, p.parts)[0].key, x = deckParts(p.items, p.parts, { [key]: 24 })[0]; assert.equal(x.n, 24); assert.equal(x.calc, 20); assert.ok(x.own);
  assert.doesNotThrow(() => readPlan(JSON.stringify({ ...p, counts: { [key]: 24 } }))); assert.throws(() => readPlan(JSON.stringify({ ...p, counts: { [key]: -1 } })), /Mengen/);
});

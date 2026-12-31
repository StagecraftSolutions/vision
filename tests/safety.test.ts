import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loads } from "../src/core/load.ts";
import { activeItems, readPlan, type Item } from "../src/core/plan.ts";
import { hanging, lengthFor, ropes, sag, validSafety } from "../src/core/safety.ts";

const plan = readPlan(readFileSync(new URL("../public/vorlagen/buehne_l.json", import.meta.url), "utf8")), P = plan.parts, all = activeItems(plan), hung = (l: Item[]) => hanging(l, P, loads(l, P));
test("Vorlage L: Lampen und Flugrahmen hängen, Subs, Boxen am Stativ und Array-Elemente zählen nicht einzeln", () => {
  const h = hung(all), n = (id: string) => h.filter((x) => x.item.part === id).length;
  assert.equal(n("cameo_azor_s2"), all.filter((i) => i.part === "cameo_azor_s2").length); assert.equal(n("dbtechnologies_drk_208"), 2); assert.equal(n("dbtechnologies_vio_l208"), 0); assert.equal(n("dbtechnologies_vio_s118r"), 0); assert.equal(n("dbtechnologies_vio_x205"), 0);
  assert.ok(Math.abs(h.find((x) => x.item.part === "dbtechnologies_drk_208")!.kg - (4.6 + 6 * P.dbtechnologies_vio_l208.weightKg!)) < 0.2, "Rahmen mit allen Elementen"); assert.ok(h.every((x) => x.state === "none" && x.to[1] >= x.from[1] && x.dist < 1500));
});
test("Fangseil: zu kurz, zu schwach, Angabe fehlt, Fallweg, Mengen, Lasten unverändert", () => {
  const lamp = hung(all).find((x) => x.item.part === "cameo_azor_s2")!, at = (safety: Item["safety"]) => { const l = all.map((i) => (i === lamp.item ? { ...i, safety } : i)); return { l, h: hung(l).find((x) => x.item.id === lamp.item.id)! }; }, len = lengthFor(lamp);
  assert.ok(len >= lamp.dist + 100); assert.equal(at({ len: lamp.dist - 5 }).h.state, "bad"); assert.equal(at({ len, kg: 10 }).h.state, "bad"); assert.equal(at({ len }).h.state, "open"); const { l, h } = at({ len, kg: 50 }); assert.equal(h.state, "fits");
  assert.ok(h.drop! > 0 && h.drop! <= len, `${h.drop}`); assert.equal(sag(h).length, 9); assert.deepEqual(ropes(hung(l)).map((x) => [x.key, x.n]), [[`fangseil:${len}`, 1]]); assert.equal(ropes(hung(l), { [`fangseil:${len}`]: 4 })[0].n, 4); assert.deepEqual(loads(l, P), loads(all, P));
  assert.ok(!validSafety({ len: 0 }) && !validSafety({ len: 600, kg: -1 }) && validSafety({ len: 600 }));
});

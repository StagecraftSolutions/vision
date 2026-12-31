import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { age, Bursts, EFFECTS, effects, flowOf, KEYS, shot, travel, triggers, type EffectKind } from "../src/core/effects.ts";
import { GEAR } from "../src/core/gear.ts";
import { readPlan, type Item, type Part, type Plan } from "../src/core/plan.ts";

const part = (id: string) => GEAR.find((p) => p.id === `form_${id}`)!, item = (id: string, p: Part, more: Partial<Item> = {}): Item => ({ id, part: p.id, pos: [0, 0, 0], rot: [0, 0, 0, 1], ...more });
const plan = (): Plan => readPlan(readFileSync("public/vorlagen/beispiel_effekte.json", "utf8"));

test("Weg des Strahls und seine Umkehrung passen zusammen", () => {
  for (const id of ["flamme", "co2", "nebel"]) for (const reach of EFFECTS[id as EffectKind].reach.slice(0, 2)) {
    const f = flowOf(item("a", part(id), { shot: { reach } }), part(id));
    for (let a = 0.02; a < f.life; a += f.life / 23) assert.ok(Math.abs(age(f, travel(f, a)) - a) < 0.02 * f.life, `${id} ${reach} m, ${a} s`);
  }
});
test("Einstellungen bleiben in den Grenzen des Geräts", () => {
  const p = part("flamme"); assert.deepEqual(shot(item("a", p), p), { reach: 4.5, time: 0.4, key: "b" });
  assert.equal(shot(item("a", p, { shot: { reach: 99, time: 0.01 } }), p).reach, 8);
  for (const k of ["f", "l"]) assert.ok(!KEYS.includes(k));
});
test("Tippen gibt die eingestellte Dauer, Halten einen langen Stoß", () => {
  const b = new Bursts(); b.press("t", 1); b.release("t", 1.05, 0.4); assert.ok(b.running(1.3) && !b.running(1.5));
  b.press("t", 2); assert.ok(b.running(9)); b.release("t", 9, 0.4); assert.ok(!b.running(9.01));
  assert.equal(b.at(9.5, 1).flow, 1); assert.equal(b.at(9.5, 0.2).flow, 0);   // unten schon aus, weiter oben noch unterwegs
  assert.ok(b.alive(9.5, 1.25)); assert.ok(!b.alive(10.3, 1.25));
});
test("Taste und Knopf gleichzeitig: Der Stoß endet erst, wenn beide los sind", () => {
  const b = new Bursts(); b.press("taste", 0); b.press("zeiger", 1); b.release("taste", 2, 0.4); assert.ok(b.running(5)); b.release("zeiger", 5, 0.4); assert.ok(!b.running(5.1)); assert.equal(b.list.length, 1);
  b.release("fremd", 6, 0.4); assert.equal(b.list[0].to, 5);
});
test("Geräte mit derselben Taste lösen zusammen aus", () => {
  const p = plan(), t = triggers(effects(p.items, p.parts)); assert.deepEqual(t.map((x) => [x.key, x.label, x.ids.length]), [["b", "Flammen", 4], ["c", "CO₂", 2], ["n", "Nebel", 2]]);
  for (const i of p.items) if (p.parts[i.part].effect) i.shot = { key: "x" }; assert.equal(triggers(effects(p.items, p.parts))[0].label, "Flammen und CO₂ und Nebel");
});
test("Unlesbare Effektangaben werden abgelehnt", () => {
  const bad = (f: (p: Plan) => void) => { const p = plan(); f(p); assert.throws(() => readPlan(JSON.stringify(p)), /Effektgerät/); }, one = (p: Plan) => p.items.find((i) => p.parts[i.part].effect)!;
  bad((p) => { one(p).shot = { key: "f" }; }); bad((p) => { one(p).shot = { reach: -1 }; }); bad((p) => { p.parts[one(p).part].effect!.axis = [0, 0, 0]; }); bad((p) => { p.parts[one(p).part].effect!.kind = "laser" as EffectKind; });
});

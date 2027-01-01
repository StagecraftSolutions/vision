import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { trussOf } from "../src/core/build.ts";
import { activeItems, readPlan } from "../src/core/plan.ts";

test("Doppelklick auf eine Traverse, einen Planenträger, die Plane oder eine Lampe öffnet dasselbe Konstrukt ohne Bühne und Boxen am Boden", () => {
  for (const s of ["m", "l"]) {
    const p = readPlan(readFileSync(new URL(`../public/vorlagen/buehne_${s}.json`, import.meta.url), "utf8")), act = activeItems(p), of = (layer: string) => act.filter((i) => p.parts[i.part].layer === layer);
    const all = trussOf(of("traversen")[0].id, act, p.parts);
    for (const l of ["traversen", "dach"]) for (const i of of(l)) assert.ok(all.has(i.id) || [...trussOf(i.id, act, p.parts)].some((x) => /stativ/i.test(p.parts[act.find((y) => y.id === x)!.part].name)), `${s}: ${p.parts[i.part].name}`);
    for (const i of of("buehne")) assert.ok(!all.has(i.id), p.parts[i.part].name);
    for (const i of of("traversen")) if (/Planentr/.test(p.parts[i.part].name)) assert.deepEqual(trussOf(i.id, act, p.parts), all);
    assert.deepEqual(trussOf(of("dach")[0].id, act, p.parts), all); assert.ok(of("licht").filter((i) => all.has(i.id)).length > 10);
    assert.equal(trussOf(of("buehne")[0].id, act, p.parts).size, 0); assert.ok(of("ton").some((i) => !all.has(i.id)));
  }
});

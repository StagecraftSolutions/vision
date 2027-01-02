import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { arrayOf } from "../src/core/array.ts";
import { TEMPLATES } from "../src/core/filing.ts";
import { issues, partOf } from "../src/core/make.ts";
import { readPlan } from "../src/core/plan.ts";
import { rackProjects, titleOf } from "../src/core/rackfile.ts";
import { BASE, known, RACKS, sample, STARTS } from "../src/core/starts.ts";

const file = (f: string) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8"), base = (k: string) => (BASE[k] ? readPlan(file(`vorlagen/${BASE[k]}.json`)) : undefined);
const all = STARTS.flatMap((s) => s.samples.map((x) => x.key)), made = all.filter((k) => !RACKS[k] && !TEMPLATES.some(([t]) => t === k));

test("Startseite: jede Adresse gibt es einmal, jedes Beispiel hat ein Bild", () => {
  const keys = [...STARTS.map((s) => s.key), ...all]; assert.equal(new Set(keys).size, keys.length);
  for (const k of all) assert.ok(existsSync(new URL(`../public/start/${k}.webp`, import.meta.url)), k);
  assert.ok(known("rack") && known("rack-side") && !known("") && !known("constructor"));
  const racks = (JSON.parse(file("vorlagen/racks.json")) as { rack: unknown }[]).flatMap((r) => rackProjects(JSON.stringify(r.rack))).map(titleOf); for (const t of Object.values(RACKS)) assert.ok(racks.includes(t), t);
});
test("Startseite: Beispiele sind lesbare Pläne ohne Verweise auf fehlende Teile", () => {
  for (const k of made) {
    const p = readPlan(JSON.stringify(sample(k, base(k)))), ids = new Set(p.items.map((i) => i.id)); assert.ok(p.items.length, k);
    assert.ok(p.items.every((i) => !i.option && (i.links ?? []).every((l) => ids.has(l.to))), k);
    assert.deepEqual(new Set(Object.keys(p.parts)), new Set(p.items.map((i) => i.part)), k);
  }
});
test("Startseite: Bühne mit und ohne Geländer, Line-Array, Rackblenden", () => {
  const has = (k: string, re: RegExp) => sample(k, base(k)).items.filter((i) => re.test(i.part)).length;
  assert.equal(has("buehne-ohne-gelaender", /gelaender|treppe/), 0); assert.ok(has("buehne-mit-gelaender", /gelaender_100/) > 0 && has("buehne-mit-gelaender", /treppe/) === 1);
  for (const [k, n] of [["line-array-6", 6], ["line-array-4", 4], ["line-array-ksl", 8]] as const) { const p = sample(k, base(k)), f = p.items.find((i) => /drk_208|z5721/.test(i.part))!; assert.equal(arrayOf(f.id, p.items, p.parts)?.modules.length, n); }
  for (const k of ["rackblende-signal", "rackblende-strom"]) assert.deepEqual(issues(partOf(sample(k)).make!), []);
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { examplePlan } from "../src/core/example.ts";
import { classify, compare, freshen, plain, stamp, TEMPLATES } from "../src/core/filing.ts";
import { emptyPlan, readPlan, type Plan } from "../src/core/plan.ts";

const read = (k: string) => readPlan(readFileSync(new URL(`../public/vorlagen/${k}.json`, import.meta.url), "utf8"));
const at = (p: Plan, updated: string, name = p.name): Plan => ({ ...p, updated, name });
const base = emptyPlan("Plan");

test("Prüfsumme: Zeitstempel und Feldfolge zählen nicht, Inhalt schon", () => {
  assert.equal(stamp(at(base, "2027")), stamp(base));
  assert.equal(stamp({ ...base, look: undefined }), stamp(base));
  assert.equal(stamp(Object.fromEntries(Object.entries(base).reverse()) as unknown as Plan), stamp(base));
  assert.notEqual(stamp(at(base, base.updated, "Anders")), stamp(base));
});
test("Datei gegen Browser: kein Entwurf geht still verloren", () => {
  const file = at(base, "2026-01-02", "Datei"), mine = at(base, "2026-01-03", "Entwurf");
  assert.equal(compare(file), "nehmen");
  assert.equal(compare(at(mine, "2026-01-01"), { file: "a", dirty: true, plan: mine }), "gleich");
  assert.equal(compare(file, { file: "a", dirty: true, base: "2026-01-02", plan: mine }), "behalten");
  assert.equal(compare(at(file, "2026-01-09"), { file: "a", dirty: true, base: "2026-01-02", plan: mine }), "konflikt");
  assert.equal(compare(at(file, "2026-01-09"), { file: "a", dirty: false, base: "2026-01-03", plan: mine }), "nehmen");
  assert.equal(compare(file, { file: "a", dirty: false, base: "2026-01-03", plan: mine }), "behalten");
});
test("Frühere Einträge: Kopien der Beispiele werden Entwürfe, eigene Pläne und Dateien bleiben eigen", () => {
  for (const [k] of TEMPLATES) assert.equal(classify({ file: "", plan: k === "einfach" ? examplePlan() : read(k) }).example, k);
  assert.deepEqual(classify({ file: "", plan: base }), { file: "", dirty: true });
  const f = classify({ file: "x.json", plan: read("buehne_l") }); assert.equal(f.example, undefined); assert.equal(f.dirty, false);
});
test("Unveränderte Kopie eines Beispiels braucht keine Rückfrage", () => {
  const l = read("buehne_l"), copy = { ...structuredClone(l), id: "x" }; assert.ok(plain(copy, l)); assert.ok(plain(examplePlan(), examplePlan()));
  copy.items[0].pos = [1, 2, 3]; assert.ok(!plain(copy, l));
});
test("Beispiel folgt nur einer neueren Library", () => {
  const p = read("buehne_l"), part = Object.values(p.parts)[0], lib = new Map([[part.id, { ...part, weightKg: 999 }]]);
  assert.ok(!freshen(p, lib, "2026-01-01T00:00:00Z")); assert.ok(!freshen(p, lib, "")); assert.notEqual(p.parts[part.id].weightKg, 999);
  assert.ok(freshen(p, lib, "2027-06-01T00:00:00+01:00")); assert.equal(p.parts[part.id].weightKg, 999);
});

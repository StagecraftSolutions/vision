import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { copies, template } from "../src/core/build.ts";
import { autoPatch, fixtures, free, patchCsv, setPatch, universes, type Mode, type Patch } from "../src/core/patch.ts";
import { readPlan, type Plan } from "../src/core/plan.ts";
import { multiply, settle } from "../src/core/twin.ts";

const stage = () => readPlan(readFileSync(new URL("../public/vorlagen/buehne_l.json", import.meta.url), "utf8"));
const list = (p: Plan) => fixtures(p.items, p.parts);
/** Alle Lampen mit einem Modus zu `n` Kanälen */
const modes = (p: Plan, n: number) => new Map<string, Mode[]>(Object.keys(p.parts).map((id) => [id, [{ name: "Basic", n }]]));

test("Automatischer Patch vergibt freie Adressen ohne Überschneidung und lässt Eingetragenes stehen", () => {
  const p = stage(), n = list(p).length; assert.ok(n > 10); const one = list(p)[3].item; one.patch = { no: 7, u: 1, a: 50, n: 30 };
  assert.equal(autoPatch(p.items, p.parts, modes(p, 60)), 0);
  assert.deepEqual(one.patch, { no: 7, u: 1, a: 50, n: 30 }); assert.ok(list(p).every((f) => f.state === "ok"), "alles passt");
  assert.equal(new Set(list(p).map((f) => f.patch.no)).size, n); assert.ok(universes(list(p)).length > 1); assert.ok(universes(list(p)).every((u) => u.used <= 512));
  const before = JSON.stringify(p.items); autoPatch(p.items, p.parts, modes(p, 60)); assert.equal(JSON.stringify(p.items), before, "zweimal ändert nichts"); assert.doesNotThrow(() => readPlan(before && JSON.stringify(p)));
});
test("Ohne Kanalzahl keine Adresse, das Gerät bleibt offen", () => {
  const p = stage(); assert.equal(autoPatch(p.items, p.parts, new Map()), list(p).length); assert.ok(list(p).every((f) => f.state === "open" && !f.patch.a && f.patch.no));
});
test("Überschneidung, zu langes Gerät, gleiche Adresse und doppelte Nummer", () => {
  const p = stage(), [a, b, c] = list(p).filter((f, _, l) => f.part === l[0].part).map((f) => f.item), state = (i: typeof a) => list(p).find((f) => f.item === i)!;
  a.patch = { no: 1, u: 1, a: 1, n: 20 }; b.patch = { no: 2, u: 1, a: 20, n: 20 }; assert.equal(state(a).state, "bad"); assert.match(state(b).text, /Nr\. 1/);
  b.patch.a = 21; assert.equal(state(a).state, "ok"); b.patch.a = 1; assert.equal(state(b).state, "same"); b.patch.u = 2; assert.equal(state(b).state, "ok");
  c.patch = { no: 2, u: 1, a: 500, n: 20 }; assert.match(state(c).text, /519/); assert.match(state(b).text, /doppelt/); assert.deepEqual(free(list(p), 20), { u: 1, a: 21 });
});
test("Kopien und Vorlagen behalten höchstens den Modus, Spiegelbilder haben eigene Adressen", () => {
  const p = stage(), i = list(p)[0].item; i.patch = { no: 4, mode: "Basic", n: 21, u: 1, a: 1 };
  assert.deepEqual(copies([i], [0, 0, 0])[0].patch, { mode: "Basic", n: 21 }); assert.equal(template("x", "sonstiges", p, [i]).doc.items[0].patch, undefined);
  delete i.twin; const r = multiply(p, [i.id], { mirror: true, at: [0, 0, 0], by: [1, 0, 0] }); assert.ok("of" in r); const twin = p.items.find((x) => x.twin?.of === r.of && x.id !== i.id)!; assert.deepEqual(twin.patch, { mode: "Basic", n: 21 });
  let before = structuredClone(p.items); setPatch(twin, { u: 1, a: 22 }); settle(p, before); assert.equal((i.patch as Patch).a, 1); assert.equal((twin.patch as Patch).a, 22);
  before = structuredClone(p.items); setPatch(i, { mode: "Extended", n: 28 }); settle(p, before); assert.deepEqual(p.items.find((x) => x.id === twin.id)!.patch, { mode: "Extended", n: 28, u: 1, a: 22 });
});
test("Patchliste als CSV, unlesbare Angaben fallen auf", () => {
  const p = stage(); autoPatch(p.items, p.parts, modes(p, 20)); const csv = patchCsv(list(p)).split("\r\n"); assert.equal(csv.length, list(p).length + 2); assert.match(csv[1], /^1;.+;Basic;20;1;1;20;$/);
  list(p)[0].item.patch!.a = 600; assert.throws(() => readPlan(JSON.stringify(p)), /DMX/);
});

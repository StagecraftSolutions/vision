import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Vector3 } from "three";
import { mates } from "../src/core/snap.ts";
import { extent, readPlan, type Item, type Plan } from "../src/core/plan.ts";
import { swap } from "../src/core/swap.ts";

const load = (n: string) => readPlan(readFileSync(new URL(`../public/vorlagen/${n}.json`, import.meta.url), "utf8")), of = (p: Plan, re: RegExp) => p.items.filter((i) => re.test(i.part));
const on = (p: Plan, i: Item) => new Set(mates(p.items, p.parts).flatMap((m) => (m.a.item === i.id ? [m.b.item] : m.b.item === i.id ? [m.a.item] : [])));
const plain = () => { const p = load("buehne_l"); for (const i of p.items) delete i.twin; delete p.twins; return p; };

test("Lampe ersetzen: hängt am selben Rohr, zeigt auf denselben Punkt, Adresse ist neu zu vergeben", () => {
  const p = plain(), i = of(p, /azor/)[0], now = p.parts[of(p, /mac_aura/)[0].part], pos = [...i.pos], aim = i.aim && [...i.aim], n = on(p, i).size; assert.ok(n); i.patch = { no: 5, mode: "Basic", n: 21, u: 1, a: 1 };
  const r = swap(p.items, p.items, p.parts, i.id, now); assert.equal(i.part, now.id); assert.ok(new Vector3(...i.pos).distanceTo(new Vector3(...pos as [number, number, number])) < 1); assert.deepEqual(i.aim, aim); assert.deepEqual(i.patch, { no: 5, u: 1 });
  assert.equal(r.had, n); assert.equal(r.has, n); assert.doesNotThrow(() => readPlan(JSON.stringify(p)));
});
test("Traverse durch eine kürzere ersetzen: bleibt an einem Ende angesetzt, der Rest steht still", () => {
  const p = plain(), len = (i: Item) => Math.max(...p.parts[i.part].size), all = of(p, /hofkon.*(traverse|290)/).filter((i) => p.parts[i.part].docks.length === 2 && !p.parts[i.part].clamps), long = all.sort((a, b) => len(b) - len(a))[0], short = all.at(-1)!; assert.ok(len(long) > len(short));
  const before = new Map(p.items.map((i) => [i.id, JSON.stringify(i.pos)])), r = swap(p.items, p.items, p.parts, long.id, p.parts[short.part]); assert.ok(r.has >= 1); assert.ok(r.has < r.had || r.had === 1);
  for (const i of p.items) if (i !== long) assert.equal(JSON.stringify(i.pos), before.get(i.id));
});
test("Stehendes bleibt auf dem Boden", () => {
  const p = plain(), low = (i: Item) => i.pos[1] + extent(p.parts[i.part]).min[1], i = p.items.find((x) => p.parts[x.part].layer === "ton" && Math.abs(low(x)) < 1 && Math.abs(x.rot[3]) > 0.7)!; assert.ok(i);
  const part = structuredClone(p.parts[i.part]); part.id = "hoeher"; part.size = [part.size[0], part.size[1] + 200, part.size[2]]; delete part.box; part.docks = []; part.origin = "center"; p.parts[part.id] = part;
  swap(p.items, p.items, p.parts, i.id, part); assert.ok(Math.abs(low(i)) < 1);
});

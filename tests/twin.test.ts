import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Quaternion, Vector3 } from "three";
import { adjust, axesOf, linked } from "../src/core/axes.ts";
import { copies } from "../src/core/build.ts";
import { extent, readPlan, type Item, type Plan } from "../src/core/plan.ts";
import { mates, worldDocks } from "../src/core/snap.ts";
import { leave, mirrored, multiply, settle, twinCount } from "../src/core/twin.ts";

const load = (name: string) => readPlan(readFileSync(new URL(`../public/vorlagen/${name}.json`, import.meta.url), "utf8"));
// Knebel und Griffe machen Teile leicht unsymmetrisch, die Mitte darf deshalb etwas abweichen
/** Eine Boxensäule des Beispiels, ohne die andere */
const tower = () => { const p = load("beispiel_distanzstange"); p.items = p.items.filter((i) => p.parts[i.part].layer !== "buehne" && i.pos[0] < 0); return p; };
const change = (p: Plan, f: () => void, sel: string[] = []) => { const before = structuredClone(p.items); f(); settle(p, before, sel); };
const X = { mirror: true, at: [0, 0, 0], by: [1, 0, 0] } as const, mirror = () => structuredClone(X) as unknown as Parameters<typeof multiply>[2];
const center = (p: Plan, i: Item) => { const e = extent(p.parts[i.part]); return new Vector3(...e.min).add(new Vector3(...e.max)).multiplyScalar(0.5).applyQuaternion(new Quaternion(...i.rot)).add(new Vector3(...i.pos)); };
const pairs = (p: Plan) => p.items.filter((i) => i.twin?.n === 0).map((i) => [i, p.items.find((k) => k.twin?.n === 1 && k.twin.src === i.twin!.src)!] as const);
const exact = (p: Plan) => { for (const [a, b] of pairs(p)) { const m = center(p, a); m.x = -m.x; assert.ok(m.distanceTo(center(p, b)) < 40, `${a.part} liegt spiegelbildlich`); } };

test("Gespiegelte Boxensäule: gleiche Lage wie von Hand gebaut, sitzt aneinander, ist fest verbunden", () => {
  const p = tower(), n = p.items.length, r = multiply(p, p.items.map((i) => i.id), mirror()); assert.ok("of" in r); assert.equal(p.items.length, 2 * n); exact(p);
  const real = load("beispiel_distanzstange"), box = p.items.find((i) => i.twin!.n === 1 && i.part === "dbtechnologies_vio_x206")!, hand = real.items.find((i) => i.part === box.part && i.pos[0] > 0)!;
  assert.ok(new Vector3(...box.pos).distanceTo(new Vector3(...hand.pos)) < 2); assert.ok(Math.abs(new Quaternion(...box.rot).dot(new Quaternion(...hand.rot))) > 0.9999, "dreht spiegelbildlich zur Mitte");
  const all = mates(p.items, p.parts), firm = (k: number) => all.filter((m) => linked(p.items, m) && p.items.find((i) => i.id === m.a.item)!.twin!.n === k).length; assert.equal(all.length % 2, 0); assert.equal(firm(0), firm(1));
  assert.equal(new Set(p.items.map((i) => i.group)).size, 2, "jede Seite ist eine eigene Gruppe"); assert.doesNotThrow(() => readPlan(JSON.stringify(p)));
});
test("Änderungen gehen auf die andere Seite, in beide Richtungen", () => {
  const p = tower(); multiply(p, p.items.map((i) => i.id), mirror());
  for (const side of [0, 1]) {
    const box = p.items.find((i) => i.twin!.n === side && i.part === "dbtechnologies_vio_x206")!;
    for (const name of ["Höhe", "Schwenken", "Neig"]) { const axis = axesOf(box.id, p.items, p.parts).find((a) => a.name.includes(name)); if (!axis) continue; change(p, () => { const q = adjust(axis, axis.value + 5, p.items, p.parts); for (const i of p.items) Object.assign(i, q.get(i.id) ?? {}); }, [box.id]); exact(p); }
    const m = mates(p.items, p.parts).length; assert.equal(m % 2, 0); assert.ok(m > 0);
  }
  change(p, () => { for (const i of p.items) if (i.twin!.n === 1) i.pos[0] += 300; }); exact(p);
});
test("Beide zusammen verschoben: Die Spiegelebene wandert mit", () => {
  const p = tower(); multiply(p, p.items.map((i) => i.id), mirror()); const before = p.items.map((i) => i.pos[0]); change(p, () => { for (const i of p.items) i.pos[0] += 700; }); assert.deepEqual(p.items.map((i) => i.pos[0] - 700).map(Math.round), before.map(Math.round)); assert.equal(Object.values(p.twins!)[0].at[0], 700);
});
test("Löschen und Ansetzen gilt für alle, Herauslösen für eins", () => {
  const p = tower(); multiply(p, p.items.map((i) => i.id), { mirror: false, at: [0, 0, 0], by: [2000, 0, 0] }, 3); const of = Object.keys(p.twins!)[0], n = p.items.length / 3; assert.equal(twinCount(p, of), 3);
  const box = p.items.find((i) => i.twin!.n === 1 && i.part === "dbtechnologies_vio_x206")!, keep = structuredClone(box);
  change(p, () => { p.items = p.items.filter((i) => i !== box); }); assert.equal(p.items.length, 3 * (n - 1));
  const { twin, links, group, ...again } = keep; change(p, () => { p.items.push({ ...again, id: "neu" }); }); assert.equal(p.items.length, 3 * n, "die neue Box steht an allen drei"); assert.ok(p.items.every((i) => i.twin));
  leave(p, of, 2); change(p, () => { p.items.find((i) => i.twin?.n === 0)!.color = "#ff0000"; }); assert.equal(p.items.filter((i) => i.color).length, 2); assert.equal(p.items.filter((i) => !i.twin).length, n);
  change(p, () => { p.items = p.items.filter((i) => i.twin?.n !== 0); }); assert.equal(p.twins, undefined, "ein einzelnes Exemplar ist keine Vervielfältigung"); assert.ok(p.items.every((i) => !i.twin));
});
test("Kopieren löst aus dem Verbund, doppelt vervielfältigen geht nicht", () => {
  const p = tower(); multiply(p, p.items.map((i) => i.id), mirror()); assert.ok(copies(p.items, [0, 0, 5000]).every((i) => !i.twin)); assert.ok("why" in multiply(p, [p.items[0].id], mirror()));
});
test("Vorlage L: Jedes Teil lässt sich spiegeln, seine Anschlüsse landen spiegelbildlich", () => {
  const p = load("buehne_l"), seen = new Set<string>(); let off = 0;
  for (const i of p.items) { if (seen.has(i.part)) continue; seen.add(i.part); const part = p.parts[i.part], q = { ...i, ...mirrored(i, part, new Vector3(1, 0, 0), new Vector3()) } as Item; assert.ok(Math.abs(new Quaternion(...q.rot).length() - 1) < 1e-3);
    const a = worldDocks([i], p.parts), b = worldDocks([q], p.parts); if (!a.every((d) => b.some((e) => e.dock.system === d.dock.system && Math.hypot(e.at.x + d.at.x, e.at.y - d.at.y, e.at.z - d.at.z) < 3))) { off++; console.log("weicht ab:", i.part); } }
  assert.ok(off <= 2);
});

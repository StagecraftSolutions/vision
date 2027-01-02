import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { weigh } from "../src/core/load.ts";
import { activeItems, emptyPlan, readPlan, type Plan } from "../src/core/plan.ts";
import { addScaffold, armAt, build, deckAt, PRESETS, rebuild, scaffoldOf, tidyScaffold, type Scaffold } from "../src/core/scaffold.ts";
import { mates, worldDocks } from "../src/core/snap.ts";
import { sample } from "../src/core/starts.ts";

const raw = (key: string) => readFileSync(new URL(`../public/vorlagen/${key}.json`, import.meta.url), "utf8"), load = (key: string): Plan => readPlan(raw(key));
// Teile aus den Vorlagen, damit die Tests ohne Library laufen
const parts = { ...load("geruest_foh").parts, ...load("beispiel_delay").parts }, part = (id: string) => parts[id];
const ids = () => { let n = 0; return () => `n${++n}`; }, preset = (key: string): Scaffold => PRESETS.find((p) => p.key === key)!.make();
/** Zapfen, die nicht genau in einem Gegenstück stecken */
const loose = (p: Plan) => {
  const items = p.items.filter((i) => p.parts[i.part].layer === "geruest"), n = new Map<string, number>();
  for (const m of mates(items, p.parts)) if (!m.system.startsWith("tube") && m.system !== "allround-auflage") for (const e of [m.a, m.b]) n.set(`${e.item}/${e.id}`, (n.get(`${e.item}/${e.id}`) ?? 0) + 1);
  return [...worldDocks(items, p.parts).filter((d) => d.dock.gender === "m" && d.dock.id !== "kopf" && n.get(`${d.item}/${d.dock.id}`) !== 1).map((d) => `${d.item}/${d.dock.id}`), ...[...n].filter(([, k]) => k > 1).map(([k]) => k)];
};

test("Gerüst: jeder Anschluss steckt genau einmal, auch mit breitem Fuß, Ballast und Ausleger", () => {
  for (const key of ["beispiel_delay", "geruest_foh"]) { const p = load(key); assert.deepEqual(loose(p), [], key); }
});
test("Gerüst: Belag liegt auf der angegebenen Höhe, unsinnige Angaben werden gerichtet", () => {
  assert.equal(deckAt(4), 2258); assert.equal(tidyScaffold(null), null);
  const s = tidyScaffold({ ...preset("turm"), top: 999 }); assert.ok(s && s.top <= 48); assert.equal(tidyScaffold({ ...preset("turm"), x: [99] }), null);
  const plain = { ...preset("turm"), guard: false }; assert.ok(build(plain).length < build(preset("turm")).length); assert.ok(!build(plain).some((p) => p.part.includes("bordbrett")));
});
test("Gerüst neu aufbauen: Lage, Name, Gruppe und Rest des Plans bleiben", () => {
  const p = emptyPlan("Test"), id = ids(), q = [0, Math.SQRT1_2, 0, Math.SQRT1_2] as [number, number, number, number]; addScaffold(p, preset("delay"), [3000, 0, -1000], q, "Turm A", part, id, "g");
  const now = scaffoldOf(p, "g")!; assert.ok(!now.touched); assert.ok(Math.hypot(now.at[0] - 3000, now.at[1], now.at[2] + 1000) < 1);
  const ids2 = rebuild(p, "g", { ...now.scaffold, ballast: 2 }, part, id)!, then = scaffoldOf(p, "g")!; assert.equal(ids2.length, p.items.length); assert.equal(p.groups!.g.name, "Turm A"); assert.equal(then.scaffold.ballast, 2); assert.ok(!then.touched); assert.ok(Math.hypot(then.at[0] - 3000, then.at[2] + 1000) < 1);
  p.items[5].pos[0] += 50; assert.ok(scaffoldOf(p, "g")!.touched);
});
test("Gerüst neu aufbauen: das Line-Array am Ausleger geht mit", () => {
  const p = load("beispiel_delay"), g = Object.keys(p.groups!).find((k) => p.groups![k].scaffold)!, top = (x: Plan) => x.items.find((i) => i.part === "dbaudio_z5721")!.pos[1], was = top(p), s = scaffoldOf(p, g)!.scaffold, to = tidyScaffold({ ...s, top: s.top - 1 })!;
  const made = rebuild(p, g, to, part, ids()); if (!made) return assert.fail("Teile fehlen"); assert.equal(Math.round(top(p) - was), Math.round(armAt(to)![1] - armAt(s)![1])); assert.ok(top(p) < was);
});
test("Gerüst: Lasten sind nie als in Ordnung gemeldet, Überlast schon", () => {
  const p = load("beispiel_delay"), own = () => weigh(activeItems(p), p.parts).list.filter((l) => l.scaffold); const a = own(); assert.ok(a.length); assert.ok(a.every((l) => l.state === "open"), a.map((l) => l.state).join());
  p.parts.dbaudio_ksl8 = { ...p.parts.dbaudio_ksl8, weightKg: 2000 }; assert.ok(own().some((l) => l.state === "over"));
});
test("Festivalbühne: zwei Delay-Tower, abschaltbar und nicht im Line-Array-Beispiel", () => {
  const p = load("festival"), towers = () => Object.entries(p.groups!).filter(([k, g]) => g.scaffold && activeItems(p).some((i) => i.group === k)).length; assert.equal(towers(), 2);
  const hoists = weigh(activeItems(p), p.parts).list.filter((l) => l.ids.some((id) => p.items.find((i) => i.id === id)!.part.startsWith("chainmaster"))); assert.equal(hoists.length, 4); assert.ok(hoists.every((l) => l.state === "fits"));
  p.choices!.find((c) => c.id === "delay")!.active = 1; assert.equal(towers(), 0); assert.ok(!sample("line-array-ksl", load("festival")).items.some((i) => i.part.startsWith("layher_")));
  assert.equal(sample("geruest-foh", load("geruest_foh")).kind, "geruest");
});

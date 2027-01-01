import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { arrange, arrayOf, guide, hits, holes, pin, place, setupOf, sideOf, tiltOf, type Setup } from "../src/core/array.ts";
import { activeItems, readPlan } from "../src/core/plan.ts";
import { mates } from "../src/core/snap.ts";
import { multiply, settle } from "../src/core/twin.ts";
import { air, band, dB, energy, loudest, position, type Line } from "../src/core/sound.ts";

const plan = readPlan(readFileSync(new URL("../public/vorlagen/buehne_l.json", import.meta.url), "utf8")), items = activeItems(plan), one = items.find((i) => i.part === "dbtechnologies_vio_l208" && i.pos[0] > 0)!;
const array = arrayOf(one.id, items, plan.parts)!, now = setupOf(array, plan.parts);
const set = (to: Setup, a = array) => { const s = arrange(a, to, items, plan.parts); return { items: s, side: sideOf(s, plan.parts, to) }; };

test("Line-Array wird am Rahmen und an jedem Element erkannt", () => {
  assert.equal(array.modules.length, 6); assert.equal(array.free, true); assert.equal(holes(array, plan.parts).count, 26);
  for (const i of [array.frame, ...array.modules]) assert.equal(arrayOf(i.id, items, plan.parts)!.frame.id, array.frame.id);
  assert.equal(arrayOf(items.find((i) => i.part === "nivtec_podest_200x100")!.id, items, plan.parts), null);
  assert.deepEqual(pin(array, plan.parts, 0), { min: 0, max: 4, step: 1 }); assert.deepEqual(pin(array, plan.parts, 1), { min: 0, max: 10, step: 1 });
});

test("Gleiche Einstellung ändert nichts", () => {
  const { items: s } = set(now);
  for (const [k, i] of [array.frame, ...array.modules].entries()) { assert.equal(s[k].id, i.id); i.pos.forEach((x, j) => assert.ok(Math.abs(x - s[k].pos[j]) < 0.5, `${k} ${x} ${s[k].pos[j]}`)); assert.deepEqual(s[k].joints, i.joints); }
});

test("Rechenbeispiel aus dem Handbuch VIO L208, S. 46", () => {
  // Composer: 8 Elemente, 4 0 0 0 3 4 5 10 Grad, ein Haken in Loch 23, Rahmen 14,6 Grad, 149,5 kg, an zwei Punkten vorn 16,4 und hinten 133,1 kg
  const { side } = set({ hole: 23, pins: [4, 0, 0, 0, 3, 4, 5, 10] });
  assert.ok(Math.abs(side.kg - 149.5) < 0.5); assert.ok(Math.abs(-side.frame.angle - 14.6) < 1, String(side.frame.angle));
  assert.ok(Math.abs(side.two.rear - 133.1) < 3, JSON.stringify(side.two)); assert.equal(side.limit, 260);
  const sum = side.frame.angle - 4 - 3 - 4 - 5 - 10; assert.ok(Math.abs(side.elements[7].angle - sum) < 0.15);
});

test("Elemente ergänzen und entfernen, der Haken bleibt am Ort", () => {
  const more = set({ hole: 8, pins: [0, 1, 2, 3, 4, 5, 6, 7] }), all = [...items.filter((i) => ![array.frame, ...array.modules].some((m) => m.id === i.id)), ...more.items], again = arrayOf(array.frame.id, all, plan.parts)!;
  assert.equal(again.modules.length, 8); assert.equal(again.free, true); assert.deepEqual(setupOf(again, plan.parts), { hole: 8, pins: [0, 1, 2, 3, 4, 5, 6, 7] });
  assert.equal(new Set(more.items.map((i) => i.id)).size, 9); assert.deepEqual(more.items.slice(1, 7).map((i) => i.id), array.modules.map((i) => i.id));
  assert.equal(mates(all, plan.parts).filter((m) => m.system.startsWith("rig-") && more.items.some((i) => i.id === m.a.item)).length, 8);
  assert.equal(set({ hole: 8, pins: [0, 1] }).items.length, 3);
});

test("Traglast nach Loch", () => {
  const at = (hole: number) => set({ ...now, hole }).side.limit; assert.deepEqual([4, 5, 14, 15, 21, 22].map(at), [430, 680, 680, 450, 450, 260]);
});

test("Loch 1 und 26 fallen mit den festen Löchern zusammen und pendeln trotzdem aus", () => {
  for (const hole of [1, 26]) { const s = set({ ...now, hole }), all = [...items.filter((i) => ![array.frame, ...array.modules].some((m) => m.id === i.id)), ...s.items]; assert.ok(Math.abs(s.side.center[0] - s.side.frame.holes[hole - 1][0]) < 0.002); const a = arrayOf(array.frame.id, all, plan.parts)!; assert.equal(a.free, true); assert.equal(setupOf(a, plan.parts).hole, hole); }
});

test("Ohne Haken lässt sich der Rahmen neigen", () => {
  const free = arrayOf(array.frame.id, [array.frame, ...array.modules], plan.parts)!; assert.equal(free.free, false);
  const s = arrange(free, now, [array.frame, ...array.modules], plan.parts, 7); assert.equal(tiltOf(s[0]), 7);
});

test("Luftdämpfung nach ISO 9613-1, 20 °C und 50 %", () => {
  for (const [f, km] of [[1000, 4.7], [2000, 9.9], [4000, 29.7], [8000, 105]]) assert.ok(Math.abs(air(f) * 1000 - km) < km * 0.03, `${f}: ${air(f) * 1000}`);
});

test("Ein Element öffnet bei 10 kHz auf die 10 Grad aus dem Datenblatt", () => {
  const l: Line[] = [{ u: 0, y: 0, dir: 0, h: 0.24 }], r = 30, at = (deg: number) => dB(energy(l, 10000, r * Math.cos(deg * Math.PI / 180), r * Math.sin(deg * Math.PI / 180)));
  assert.ok(Math.abs(at(0) - at(5) - 6) < 0.6, String(at(0) - at(5)));
  // 6 dB je Verdopplung im Fernfeld eines Elements, dazu die Luft
  const drop = dB(energy(l, 1000, 10, 0)) - dB(energy(l, 1000, 20, 0)); assert.ok(Math.abs(drop - 6.02 - 10 * air(1000)) < 0.05, String(drop));
});

test("Mehr Elemente bündeln, tiefe Töne fallen im Nahfeld langsamer ab", () => {
  const line = (n: number): Line[] => Array.from({ length: n }, (_, i) => ({ u: 0, y: 5 - i * 0.26, dir: 0, h: 0.24 })), y = 5 - 3.5 * 0.26;
  assert.ok(Math.abs(dB(energy(line(8), 100, 60, y)) - dB(energy(line(1), 100, 60, 5)) - 18) < 0.5);   // 8 gleiche Quellen: 18 dB
  const near = dB(band(line(8), 8000, 5, y)) - dB(band(line(8), 8000, 10, y)); assert.ok(near < 4.5, String(near));   // Zylinderwelle, nicht 6 dB
  assert.ok(loudest(line(8), 1000, { from: 4, to: 30, ear: 1.7 }) > 0);
});

test("Aufbauanleitung nennt Loch, Winkel, Höhen und Schalter", () => {
  const { side } = set(now), g = guide(side, plan.parts[array.frame.part], now, { from: 5, to: 30, ear: 1.7 }, 1);
  assert.equal(g.rows.length, 6); assert.equal(g.coupling, "A"); assert.ok(g.steps.some((s) => s.includes(`Loch ${now.hole}`))); assert.deepEqual(g.rows.map((r) => r.pin), now.pins); assert.equal(g.parts[1].count, 6);
  assert.ok(g.steps.some((s) => s.includes("Element 5 bis 6"))); assert.equal(hits(side, { from: 4, to: 30, ear: 1.7 }).length, 6); assert.equal(position([[10, "2"], [null, "8"]], 11), "8");
});

test("Gespiegeltes Array bekommt Winkel und Elemente mit, Rückbau entfernt sie auch dort", () => {
  const p = structuredClone(plan), left = arrayOf(items.find((i) => i.part === "dbtechnologies_vio_l208" && i.pos[0] < 0)!.id, items, plan.parts)!, off = new Set([left.frame, ...left.modules].map((i) => i.id)); p.items = p.items.filter((i) => !off.has(i.id));
  const right = arrayOf(one.id, p.items, p.parts)!, r = multiply(p, [right.frame, ...right.modules].map((i) => i.id), { mirror: true, at: [0, 0, 0], by: [1, 0, 0] }); assert.ok("of" in r);
  const other = () => arrayOf(p.items.find((i) => i.part === "dbtechnologies_vio_l208" && i.pos[0] < 0)!.id, p.items, p.parts)!;
  assert.equal(other().modules.length, 6);
  for (const to of [{ hole: 16, pins: [2, 1, 2, 3, 5, 7, 9] }, { hole: 7, pins: [0, 1, 4] }]) {
    const before = structuredClone(p.items), a = arrayOf(one.id, p.items, p.parts)!; place(p.items, a, arrange(a, to, activeItems(p), p.parts)); settle(p, before, [one.id]);
    const mine = arrayOf(one.id, p.items, p.parts)!, twin = other(); assert.equal(mine.modules.length, to.pins.length); assert.equal(twin.modules.length, to.pins.length); assert.deepEqual(setupOf(twin, p.parts), to);
    assert.ok(Math.abs(tiltOf(mine.modules.at(-1)!) - tiltOf(twin.modules.at(-1)!)) < 0.11); assert.ok(Math.abs(mine.modules.at(-1)!.pos[0] + twin.modules.at(-1)!.pos[0]) < 1);
    assert.equal(p.items.filter((i) => i.part === "dbtechnologies_vio_l208").length, 2 * to.pins.length);
  }
});

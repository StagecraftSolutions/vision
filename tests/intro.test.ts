import assert from "node:assert/strict";
import { test } from "node:test";
import { AGAIN, Intro, PATIENCE, START, type Arrival } from "../src/core/intro.ts";

const list: Arrival[] = Array.from({ length: 40 }, (_, k) => ({ id: `t${k}`, layer: k % 2 ? "traversen" : "buehne", at: [k * 200 - 4000, (k % 5) * 900, (k % 7) * 500] }));
const run = (i: Intro, s: number, waits: (id: string) => boolean = () => false) => { let t = 0; for (; t < s && !i.done; t += 0.02) i.tick(0.02, waits); return t; };

test("Alles geladen: kurz, und am Ende steht jedes Teil genau an seinem Platz", () => {
  const i = new Intro(list); assert.equal(i.offset("t0"), null); assert.equal(i.fog, 1);
  assert.ok(run(i, 10) <= START.spread + START.flight + 0.4); assert.ok(i.done); assert.equal(i.fog, 0);
  for (const a of list) assert.deepEqual(i.offset(a.id), { shift: [0, 0, 0], turn: [0, 0, 0], scale: 1 });
});
test("Ein Teil fliegt erst los, wenn sein Modell da ist", () => {
  const i = new Intro(list); run(i, 3, (id) => id === "t3"); assert.equal(i.offset("t3"), null); assert.equal(i.share("t4"), 1); assert.ok(!i.done); assert.ok(i.fog < 0.1);
  run(i, 2); assert.equal(i.share("t3"), 1); assert.ok(i.done);
});
test("Fehlt ein Modell zu lange, kommt der Kasten nach Maß", () => {
  const i = new Intro(list); run(i, PATIENCE + START.flight + 1, () => true); assert.ok(list.every((a) => i.share(a.id) === 1)); assert.ok(i.done);
});
test("Eine Eingabe beendet das Intro sofort, auch wenn Modelle fehlen", () => {
  const i = new Intro(list); run(i, 0.3, () => true); i.hurry(); assert.ok(run(i, 2, () => true) < 0.4); assert.ok(i.done);
});
test("Langsame Grafik: nach dem letzten Modell ist bald Schluss", () => {
  const i = new Intro(list); let t = 0; while (!i.done && t < 20) { i.tick(0.8, () => false); t += 0.8; } assert.ok(t <= START.limit + 1);
});
test("Unbekannte Teile (nachträglich gesetzt) stehen einfach da, nichts kommt von der Kamera her oder durch den Boden", () => {
  const i = new Intro(list, [0, 0, 1]); assert.equal(i.offset("neu")!.scale, 1);
  i.tick(0.02, () => false); for (let k = 0; k < 60; k++) { i.tick(0.02, () => false); for (const a of list) { const o = i.offset(a.id); if (o) { assert.ok(o.shift[1] >= 0); assert.ok(o.shift[2] <= 1e-6); } } }
});
test("Leerer Plan: nur der Nebel lichtet sich", () => { const i = new Intro([]); assert.ok(run(i, 5) < 1); });
test("Jeder weitere Plan kommt deutlich schneller: unter 0,8 Sekunden, halb so lang wie beim Start", () => {
  const i = new Intro(list, [0, 0, 1], AGAIN), t = run(i, 5); assert.ok(i.done); assert.ok(t < 0.8); assert.ok(t <= run(new Intro(list), 5) * 0.55); assert.ok(list.every((a) => i.share(a.id) === 1));
});

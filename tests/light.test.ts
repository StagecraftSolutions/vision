import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Vector3 } from "three";
import { colour, direction, kelvin, lamps, optics, panTilt, settings } from "../src/core/light.ts";
import { readPlan, type Item, type Quat } from "../src/core/plan.ts";

const text = readFileSync("public/vorlagen/buehne_l.json", "utf8"), plan = readPlan(text), azor = plan.parts.form_azor_s2, blinder = plan.parts.form_blinder;
const item = (more: Partial<Item> = {}, part = azor.id): Item => ({ id: "x", part, pos: [0, 4000, 0], rot: [0, 0, 0, 1], ...more });

test("Kopfstellung trifft den Zielpunkt, auch bei gedrehter Lampe", () => {
  const head = new Vector3(0, 4000, 0);
  for (const rot of [[0, 0, 0, 1], [0, Math.SQRT1_2, 0, Math.SQRT1_2], [0, 0, 1, 0]] as Quat[]) for (const aim of [[1500, 1000, 900], [-2000, 2500, -3000], [0, 5000, 4000]] as const) {
    const i = item({ rot, aim: [...aim] }), { pan, tilt } = panTilt(i, azor, head), want = new Vector3(...aim).sub(head).normalize();
    if (tilt < 135) assert.ok(direction(pan, tilt, rot).distanceTo(want) < 1e-3, `${rot} ${aim}`);
  }
  assert.ok(direction(0, 45, [0, 0, 0, 1]).z > 0.7);   // Pan 0, Tilt positiv: nach vorn
});
test("Ohne Zielpunkt gilt Pan und Tilt, begrenzt auf das Modell", () => {
  assert.deepEqual(panTilt(item({ light: { pan: 30, tilt: 300 } }), azor, new Vector3()), { pan: 30, tilt: 135 });
});
test("Eine Lampe kann nur, was ihr Modell hat", () => {
  const all = { dim: 250, zoom: 2, gobo: 3, iris: 20, prism: 1, wheel: 2, kelvin: 3200, strobe: 99 };
  const a = settings(item({ light: all }), azor), b = settings(item({ light: all }, blinder.id), blinder);
  assert.deepEqual([a.dim, a.zoom, a.gobo, a.iris, a.prism, a.wheel, a.kelvin, a.strobe], [100, 5, 3, 100, 1, 2, 0, 10]);
  assert.deepEqual([b.zoom, b.gobo, b.prism, b.wheel, b.strobe], [60, 0, 0, 0, 0]);
  assert.equal(optics(plan.parts.nivtec_podest_200x100), null);
});
test("Farbe: Mischung mal Farbrad, Glühlicht wird gedimmt wärmer", () => {
  assert.deepEqual(colour(item({ color: "#ffffff" }), azor), [1, 1, 1]);
  assert.ok(colour(item({ color: "#ffffff", light: { wheel: 1 } }), azor)[2] < 0.01);
  const w = (dim: number) => { const c = colour(item({ color: "#ffffff", light: { dim } }, blinder.id), blinder); return c[2] / c[0]; };
  assert.ok(w(10) < w(100)); assert.ok(kelvin(3000)[2] < 0.6 && kelvin(9000)[0] < 1);
});
test("Lampen sind je Modell durchnummeriert", () => {
  const l = lamps(plan.items, plan.parts); assert.equal(l.length, 29);
  assert.deepEqual(l.filter((x) => x.part.id === azor.id).map((x) => x.no), [1, 2, 3, 4]);
});
test("Unlesbare Lichteinstellungen werden abgelehnt, ältere Pläne ohne sie gelesen", () => {
  for (const light of [{ dim: "voll" }, { gobo: 99 }, { gobo: 1.5 }, { unbekannt: 1 }, [], null]) { const p = JSON.parse(text); p.items.at(-1).light = light; assert.throws(() => readPlan(JSON.stringify(p)), /Lichteinstellungen/); }
  const p = JSON.parse(text); p.look = { haze: 200, ambient: 0, exposure: 0, motion: true }; assert.throws(() => readPlan(JSON.stringify(p)), /Lichteinstellungen/);
  delete p.look; for (const i of p.items) delete i.light; readPlan(JSON.stringify(p));
});

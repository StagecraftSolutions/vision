import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Vector3 } from "three";
import { colour, cut, direction, kelvin, lamps, optics, outline, panTilt, passed, settings, spread } from "../src/core/light.ts";
import { jointMatrix } from "../src/core/joints.ts";
import { readPlan, type Item, type Quat } from "../src/core/plan.ts";

const text = readFileSync("public/vorlagen/buehne_l.json", "utf8"), plan = readPlan(text), azor = plan.parts.cameo_azor_s2, blinder = plan.parts.fos_blinder_uno_pro, spot = plan.parts.cameo_auro_spot_z300, wash = plan.parts.cameo_zenit_w300;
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
  assert.deepEqual([a.dim, a.zoom, a.gobo, a.iris, a.prism, a.wheel, a.kelvin, a.strobe], [100, 4.8, 3, 20, 1, 2, 0, 10]);
  assert.deepEqual([b.zoom, b.gobo, b.prism, b.wheel, b.strobe], [60, 0, 0, 0, 10]);
  assert.equal(settings(item({ light: { gobo: 8, gobo2: 11 } }, spot.id), spot).gobo, 6); assert.equal(optics(spot)!.colors!.length, 8);
  assert.equal(optics(plan.parts.nivtec_podest_200x100), null);
});
test("Lampen aus der Library: Wege aus den Gelenken, Weiß ohne Farbmischung", () => {
  assert.deepEqual([optics(azor)!.pan, optics(azor)!.tilt, optics(azor)!.low], [270, 135, undefined]);
  // ZENIT W300: 100° nach vorn, 55° zurück. ARRI höchstens 80° aus der Waagerechten
  assert.deepEqual([-90, 0, 120].map((tilt) => settings(item({ light: { tilt } }, wash.id), wash).tilt), [-55, 0, 100]);
  assert.equal(panTilt(item({ aim: [0, 0, 0] }, "arri_650_plus"), plan.parts.arri_650_plus, new Vector3(0, 4000, 0)).tilt, 10);
  const c = colour(item({ color: "#ff0000" }, spot.id), spot); assert.ok(c[2] > 0.99 && c[0] > 0.3 && c[0] < 0.9);   // Farbwunsch zählt nicht, das Weiß ist kühl
});
test("Farbe: Mischung mal Farbrad, Glühlicht wird gedimmt wärmer", () => {
  assert.deepEqual(colour(item({ color: "#ffffff" }), azor), [1, 1, 1]);
  assert.ok(colour(item({ color: "#ffffff", light: { wheel: 1 } }), azor)[2] < 0.01);
  const w = (dim: number) => { const c = colour(item({ color: "#ffffff", light: { dim } }, blinder.id), blinder); return c[2] / c[0]; };
  assert.ok(w(10) < w(100)); assert.ok(kelvin(3000)[2] < 0.6 && kelvin(9000)[0] < 1);
});
const arri = plan.parts.arri_650_plus, blades = (light: Item["light"]) => cut(item({ light }, arri.id), arri)!;
test("ARRI 650 Plus: Zoom, Halogenlicht ohne Farbmischung, Torblenden", () => {
  const o = optics(arri)!, s = settings(item({ light: { zoom: 90, doorUp: 400, kelvin: 9000 } }, arri.id), arri);
  assert.ok(o.doors && o.tungsten && !o.mix && !o.cct); assert.deepEqual([s.zoom, s.doorUp, s.doorLeft, s.kelvin], [o.zoom[1], 180, 135, 0]);
  const w = (dim: number) => { const c = colour(item({ light: { dim } }, arri.id), arri); return c[2] / c[0]; }; assert.ok(w(10) < w(50) && w(50) < w(100) && w(100) < 0.7);
  assert.equal(cut(item(), azor), null); assert.equal(settings(item({ light: { doorUp: 10 } }), azor).doorUp, 135);
});
test("Torblenden begrenzen den Abstrahlwinkel je Seite", () => {
  const open = spread(blades({ zoom: 52 })), up = blades({ zoom: 52, doorUp: 60 }), a = spread(up), b = spread(blades({ zoom: 52, doorUp: 30 }));
  assert.ok(Math.abs(open.wide - 52) < 0.1 && Math.abs(open.high - 52) < 0.1);
  assert.ok(Math.abs(a.wide - 52) < 0.1 && a.high < 45 && b.high < a.high, `${a.high} ${b.high}`);
  // oben zu: Das Licht rutscht nach unten, der Umriss reicht oben nur bis zur Kante
  assert.ok(passed(up).y < 0 && Math.abs(passed(up).x) < 1e-9); assert.ok(Math.max(...outline(up).map((p) => p[1])) <= up.at[0] + 1e-9);
  // Rahmen um 90° im Uhrzeigersinn: Der obere Flügel steht rechts
  const turned = blades({ zoom: 52, doorUp: 60, doorTurn: 90 }); assert.ok(passed(turned).x < 0 && Math.abs(passed(turned).y) < 1e-6);
  const shut = blades({ doorUp: 0, doorDown: 0, doorLeft: 0, doorRight: 0 }); assert.equal(outline(shut).length, 0); assert.ok(passed(shut).share < 0.001);
});
test("Die Gelenke des Modells passen zu den Angaben im Licht", () => {
  // Flügel in der eingestellten Lage: Die Spitze liegt auf der Kante, mit der das Licht gerechnet wird
  const { rig, optics: o } = arri, back = o!.doors!.r / Math.tan((40 / 2) * Math.PI / 180);
  for (const [k, side, sign] of [["doorUp", "oben", 1], ["doorDown", "unten", -1], ["doorLeft", "links", 1], ["doorRight", "rechts", -1]] as const) {
    const j = rig!.doors![side], axis = side === "oben" || side === "unten" ? 1 : 0, c0 = rig!.lens.origin, L = o!.doors!.leaves[side].length, closed = new Vector3(...j.origin); closed.setComponent(axis, closed.getComponent(axis) - sign * L);
    const tip = closed.applyMatrix4(jointMatrix({ ...j }, 70)), c = blades({ zoom: 40, [k]: 70 }), i = ["oben", "unten", "links", "rechts"].indexOf(side);
    assert.ok(Math.abs((sign * (tip.getComponent(axis) - c0[axis])) / (tip.z - c0[2] + back) - c.at[i]) < 1e-6, side);
  }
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

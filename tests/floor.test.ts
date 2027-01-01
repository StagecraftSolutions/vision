import assert from "node:assert/strict";
import test from "node:test";
import { earAt, floorAt, profile, slicer, slopes, strike, type Listen } from "../src/core/floor.ts";

const l: Listen = { from: 2, to: 30, ear: 1.5, floor: [[0, 0], [10, 0], [30, 2]] };
test("Schräger Boden: Höhe, Ohr und Neigung", () => { assert.equal(floorAt(l, 5), 0); assert.equal(floorAt(l, 20), 1); assert.equal(earAt(l, 20), 2.5); assert.equal(floorAt({ from: 0, to: 9, ear: 1 }, 5), 0); assert.ok(Math.abs(slopes(l).at(-1)!.deg - 5.71) < 0.01); });
test("Eine Achse trifft steigenden Boden früher als ebenen", () => { const flat = strike({ ...l, floor: undefined }, 0, 5, -8 * Math.PI / 180)!, steep = strike(l, 0, 5, -8 * Math.PI / 180)!; assert.ok(Math.abs(flat - 3.5 / Math.tan(8 * Math.PI / 180)) < 0.05); assert.ok(steep < flat); assert.ok(Math.abs(5 - steep * Math.tan(8 * Math.PI / 180) - earAt(l, steep)) < 0.05); });
test("Aus einem Raummodell kommt der Boden, nicht die Decke", () => {
  // Steigung ab 6 m vor dem Array, Decke in 8 m, Punkte in mm
  const us = Array.from({ length: 81 }, (_, i) => i * 0.25), s = slicer({ x: 0, z: 0 }, { x: 0, z: 1 }, us), h = (z: number) => (z < 6000 ? 0 : (z - 6000) * 0.1), quad = (a: number, b: number, y: (z: number) => number) => [-5000, y(a), a, 5000, y(a), a, 5000, y(b), b, -5000, y(a), a, 5000, y(b), b, -5000, y(b), b];
  s.add(new Float32Array([...quad(-1000, 6000, h), ...quad(6000, 21000, h), ...quad(-1000, 21000, () => 8000)])); const p = profile(s.cols)!; assert.ok(p && p.length <= 5); for (const u of [3, 10, 19]) assert.ok(Math.abs(floorAt({ from: 0, to: 20, ear: 1, floor: p }, u) - h(u * 1000) / 1000) < 0.08, `${u} m`);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { read } from "../src/core/measure.ts";
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
test("Messen: frei, lotrecht, waagerecht", () => {
  const p = [v(0, 1000, 0), v(3000, 5000, 0)];
  assert.equal(read("frei", p)!.value, 5000); assert.match(read("frei", p)!.more, /Neigung 53,1°/);
  const lot = read("lot", p)!; assert.equal(lot.value, 4000); assert.equal(lot.lines[0][1].x, 0); assert.equal(lot.help.length, 1);
  const w = read("waage", p)!; assert.equal(w.value, 3000); assert.equal(w.lines[0][1].y, 1000);
});
test("Messen: Winkel über drei Punkte, gleiche Punkte ergeben nichts", () => {
  assert.equal(Math.round(read("winkel", [v(1000, 0, 0), v(0, 0, 0), v(0, 500, 0)])!.value), 90);
  assert.equal(read("winkel", [v(0, 0, 0), v(0, 0, 0), v(1, 0, 0)]), null); assert.equal(read("winkel", [v(0, 0, 0), v(1, 0, 0)]), null); assert.equal(read("frei", [v(0, 0, 0), v(0, 0, 0)]), null);
});

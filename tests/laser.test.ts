import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { START } from "../src/core/filing.ts";
import { direction, FIRST, laser, LASERS, outlet, rays, RAYS, tone, TINTS, validLaser, type LaserShow, type LaserTint } from "../src/core/laser.ts";
import { activeItems, readPlan, type Part, type Plan } from "../src/core/plan.ts";
import { isLamp } from "../src/core/mvr.ts";
import { Quaternion, Vector3 } from "three";

const load = (): Plan => readPlan(readFileSync(new URL("../public/vorlagen/festival.json", import.meta.url), "utf8"));
const part = { laser: { pivot: [0, 150, 0], out: 172, angle: 60 } } as unknown as Part, near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

test("Laser: jedes Muster bleibt in seinen Grenzen und teilt die Leistung auf", () => {
  for (const show of Object.keys(LASERS) as LaserShow[]) for (const t of [0, 0.7, 13]) {
    const s = { ...FIRST, show, wide: 40, high: 20, rays: 40 }, list = rays(s, t); assert.ok(list.length > 0 && list.length <= RAYS, show);
    assert.ok(list.every((r) => Math.abs(r.x) <= 20.001 && Math.abs(r.y) <= 10.001 && r.u >= 0 && r.u <= 1), show); assert.ok(list.reduce((a, r) => a + r.k, 0) <= 1.0001, show);
  }
  const ring = rays({ ...FIRST, show: "tunnel" }, 1), a = ring[0], b = ring.at(-1)!; assert.ok(near(a.x, b.x) && near(a.y, b.y), "Tunnel schließt sich");
  const up = rays({ ...FIRST, show: "flaeche", turn: 90, high: 0, wide: 30 }, 0); assert.ok(up.every((r) => near(r.x, 0))); assert.ok(near(up[0].y, -15));
});
test("Laser: Neigung hebt Strahl und Austritt, Farben, Grenzen des Geräts", () => {
  const d = direction({ x: 0, y: 0 }, 30); assert.ok(near(d[1], 0.5) && near(Math.hypot(...d), 1)); assert.ok(near(outlet(part.laser!, 90)[1], 322)); assert.ok(near(outlet(part.laser!, 0)[2], 172));
  assert.equal(laser({ laser: { wide: 90, rays: 7.6 } }, part).wide, 60); assert.equal(laser({ laser: { rays: 7.6 } }, part).rays, 8); assert.deepEqual(laser({}, part), FIRST);
  for (const tint of Object.keys(TINTS) as LaserTint[]) for (const u of [0, 0.4, 1]) assert.ok(tone({ ...FIRST, tint }, [0, 1, 0.2], u, 3).every((v) => v >= 0 && v <= 1));
  assert.ok(validLaser({ show: "welle", dim: 4 })); for (const bad of [{ show: "rund" }, { dim: NaN }, { foo: 1 }, { tint: "toString" }]) assert.ok(!validLaser(bad as never));
});
test("Vision startet mit der Bühne L und ihrem VIO-Line-Array. Festivalbühne: Laser steigen ins Publikum, Unlesbares wird abgelehnt", () => {
  assert.equal(START, "buehne_l"); const l = readPlan(readFileSync(new URL("../public/vorlagen/buehne_l.json", import.meta.url), "utf8")); assert.equal(activeItems(l).filter((i) => i.part === "dbtechnologies_vio_l208").length, 12);
  const p = load(), list = activeItems(p).filter((i) => p.parts[i.part].laser); assert.equal(list.length, 4); assert.ok(list.every((i) => isLamp(p.parts[i.part])));
  // Am vorderen Bühnenrand (z = 4 m) mindestens 2 m über dem Publikumsboden, zu jeder Zeit des Musters
  for (const i of list) { const s = laser(i, p.parts[i.part]), l = p.parts[i.part].laser!, q = new Quaternion(...i.rot), from = new Vector3(...outlet(l, s.tilt)).applyQuaternion(q).add(new Vector3(...i.pos));
    for (let t = 0; t < 40; t += 0.5) for (const r of rays(s, t)) { const d = new Vector3(...direction(r, s.tilt)).applyQuaternion(q); assert.ok(d.y > 0 && from.y + (d.y * (4000 - from.z)) / d.z > 2000, `${s.show} ${t}`); } }
  const bad = load(); bad.items.find((i) => i.laser)!.laser = { show: "rund" } as never; assert.throws(() => readPlan(JSON.stringify(bad)), /Laser/);
});

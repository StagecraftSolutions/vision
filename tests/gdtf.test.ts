import test from "node:test";
import assert from "node:assert/strict";
import { drive } from "../src/core/dmx.ts";
import { gdtfImage, gdtfPart, readGdtf } from "../src/core/gdtf.ts";
import { headsOf, optics, settings } from "../src/core/light.ts";
import { bounds, readGLB } from "../src/core/mesh.ts";
import { bar, head } from "./gdtf-sample.ts";

test("Moving Head aus GDTF: Gelenke, Licht, Räder und Modell", () => {
  const g = readGdtf(head()), { part: p, modes, glb } = gdtfPart(g, "abc"), o = optics(p)!;
  assert.equal(p.name, "Muster & Co Spot Lang"); assert.equal(p.weightKg, 12.5); assert.equal(p.layer, "licht");
  assert.deepEqual([o.lm, o.edge, o.pan, o.tilt, o.low], [12000, "hart", 270, 130, -130]); assert.deepEqual(o.zoom, [8, 40]);
  assert.deepEqual(o.images![0], [["Halb", "halb"]]); assert.equal(o.colors![0][0], "Rot"); assert.ok(/^#ff/.test(o.colors![0][1]));
  // Drehpunkt 350 mm unter der Grundplatte, diese 80 mm unter der Rohrmitte. Gezeichnet leuchtet der Kopf nach vorn
  assert.deepEqual(p.rig!.tilt.origin, [0, -430, 0]); assert.deepEqual(p.rig!.lens.origin, [0, -430, 180]); assert.equal(p.rig!.lens.r, 60);
  assert.equal(modes[0].n, 10); assert.ok(gdtfImage(g, "halb")); assert.equal(gdtfImage(g, "../description"), null);
  const b = glb(), all = readGLB(b); assert.ok(all.length > 3); const [lo, hi] = bounds(all.filter((t) => t.pos.length)); assert.ok(hi[2] > 0.17 && lo[1] < -0.5, `${lo} ${hi}`);
});
test("DMX nach GDTF: Winkel, Räder, Blende und umgeschaltete Kanäle", () => {
  const m = gdtfPart(readGdtf(head()), "abc").modes[0], d = new Uint8Array(512), set = (o: Record<number, number>) => { for (const [k, v] of Object.entries(o)) d[+k - 1] = v; return drive(m, d, 1).light; };
  const l = set({ 1: 255, 2: 255, 3: 255, 4: 255, 5: 255, 6: 200, 7: 120, 8: 40, 9: 0 });
  assert.equal(Math.round(l.pan!), 270); assert.equal(Math.round(l.tilt!), -130);   // GDTF neigt vom Publikum weg, Vision zählt zum Publikum hin
  assert.deepEqual([l.dim, l.wheel, l.gobo, l.zoom], [100, 1, 1, 40]); assert.equal(set({ 8: 0 }).dim, 0);
  const i = set({ 8: 40, 9: 255, 10: 200 }); assert.equal(i.zoom, undefined); assert.equal(Math.round(i.iris!), 100);
});
test("Gerät mit zwei Köpfen und Pixeln auf einem zweiten Adressbereich", () => {
  const { part: p, modes } = gdtfPart(readGdtf(bar()), "abc"), m = modes[0], heads = headsOf(p); assert.equal(heads.length, 2); assert.equal(m.n, 3); assert.deepEqual(m.more, [{ b: 2, n: 18 }]);
  assert.equal(optics(p)!.lm, 3000); assert.equal(optics(heads[1])!.lm, 1500); assert.deepEqual(heads.map((h) => h.rig!.lens.origin[0]), [-250, 250]);
  const a = new Uint8Array(512), b = new Uint8Array(512); a.set([255, 128, 255]); b.set([255, 0, 0, 255, 0, 0, 255, 0, 0], 100); b.set([0, 0, 255], 109);
  const r = drive(m, a, 1, new Map([[2, { data: b, a: 101 }]])), [x, y] = r.heads!;
  assert.equal(Math.round(x.light.tilt!), -90); assert.ok(Math.abs(y.light.tilt!) < 1); assert.equal(x.color, "#ff0000"); assert.equal(y.color, "#0000ff"); assert.equal(x.light.dim, 100); assert.equal(Math.round(y.light.dim!), 33);
  assert.equal(settings({ light: { tilt: 500 } }, heads[1]).tilt, 90);
});
test("Unlesbare Dateien werden verständlich abgelehnt", () => { assert.throws(() => readGdtf(new Uint8Array([1, 2, 3])), /keine lesbare GDTF/); });

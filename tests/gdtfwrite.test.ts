import test from "node:test";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "three/addons/libs/fflate.module.js";
import { drive, type DmxMode } from "../src/core/dmx.ts";
import { GEAR } from "../src/core/gear.ts";
import { gdtfPart, readGdtf } from "../src/core/gdtf.ts";
import { writeGdtf } from "../src/core/gdtfwrite.ts";
import { optics } from "../src/core/light.ts";
import { bounds, move, primitive, readGLB } from "../src/core/mesh.ts";
import { dropOf } from "../src/core/mvr.ts";
import type { Part, Vec3 } from "../src/core/plan.ts";

const joint = (id: string, origin: Vec3, axis: Vec3, min: number, max: number, parent?: string) => ({ id, name: id, type: "hinge" as const, origin, axis, min, max, ...(parent ? { parent } : {}) });
/** Spot wie aus der Library: Kopf waagerecht nach vorn gezeichnet, Drehpunkt 400 mm unter der Rohrmitte */
const spot: Part = { ...GEAR.find((p) => p.id.endsWith("wash"))!, id: "muster_spot", name: "Muster Spot 300", beam: 20, weightKg: 12, docks: [], optics: { ...optics(GEAR.find((p) => p.id.endsWith("wash"))!)!, lm: 9000, edge: "hart", zoom: [10, 40], mix: true, wheel: true, gobos: true, colors: [["Rot", "#ff0000"], ["Blau", "#0000ff"]], motifs: [3, 0] }, rig: { pan: joint("drehung", [0, -150, 0], [0, 1, 0], -270, 270), tilt: joint("neigung", [0, -400, 0], [1, 0, 0], -45, 225, "drehung"), lens: { origin: [0, -400, 150], r: 60 } } } as Part;
const mode: DmxMode = { name: "Basic, 16.1", n: 8, channels: [
  { at: [1, 2], attr: "Pan", part: "drehung", default: 128, functions: [{ attr: "Pan", from: 0, to: 255, phys: [-270, 270] }] }, { at: [3], attr: "Tilt", part: "neigung", default: 128, functions: [{ attr: "Tilt", from: 0, to: 255, phys: [-135, 135] }] },
  { at: [4], attr: "Dimmer", functions: [{ attr: "Dimmer", from: 0, to: 255 }] }, { at: [5], attr: "Shutter1", functions: [{ attr: "Shutter1", name: "Zu", from: 0, to: 9 }, { attr: "Shutter1Strobe", name: "Strobe", from: 10, to: 199, phys: [1, 20] }, { attr: "Shutter1", name: "Offen", from: 200, to: 255 }] },
  { at: [6], attr: "Color1", functions: [{ attr: "Color1", from: 0, to: 99, sets: [{ name: "Offen", from: 0, to: 9, slot: 1 }, { name: "Rot", from: 10, to: 19, slot: 2 }, { name: "Blau", from: 20, to: 99, slot: 3 }] }] },
  { at: [7], attr: "Zoom", functions: [{ attr: "Zoom", from: 0, to: 255, phys: [10, 40] }] }, { at: [8], attr: "Control1" }] };
const box = (s: Vec3, at: Vec3) => primitive("Cube", s).map((t) => ({ ...t, pos: move([1, 0, 0, at[0], 0, 1, 0, at[1], 0, 0, 1, at[2]], t.pos) }));

test("Lampe der Library als GDTF: geschrieben und wieder gelesen bleibt sie gleich", () => {
  const raw = writeGdtf(spot, [mode], { base: box([200, 60, 200], [0, -120, 0]), yoke: box([300, 250, 60], [0, -280, 0]), head: box([200, 200, 300], [0, -400, 0]), down: false }, new Map(), [{ name: "Extended", n: 20 }]);
  const g = readGdtf(raw), { part: p, modes, glb } = gdtfPart(g, "abc"), o = optics(p)!, xml = strFromU8(unzipSync(raw)["description.xml"]);
  assert.match(xml, /Description="StageCraft Vision: muster_spot"/); assert.equal(p.weightKg, 12); assert.deepEqual([o.lm, o.edge, o.pan], [9000, "hart", 270]); assert.deepEqual(o.zoom, [10, 40]); assert.deepEqual(o.colors, [["Rot", "#ff0000"], ["Blau", "#0000ff"]]);
  const d = dropOf(spot); assert.equal(dropOf(p), 80); assert.equal(p.rig!.tilt.origin[1], -400 + d - 80); assert.deepEqual(p.rig!.lens.origin.map(Math.round), [0, -400 + d - 80, 150]);
  const [lo, hi] = bounds(readGLB(glb()).filter((t) => t.pos.length)); assert.ok(Math.abs(hi[2] - 0.15) < 0.002, `${lo} ${hi}`);
  assert.deepEqual(modes.map((m) => [m.name, m.n]), [["Basic 16 1", 8], ["Extended", 20]]);
  const data = new Uint8Array(512).fill(0); data.set([255, 255, 0, 255, 255, 15, 255, 0]); for (const m of [mode, modes[0]]) { const l = drive(m, data, 1).light; assert.deepEqual([Math.round(l.pan!), Math.round(l.tilt!), l.dim, l.zoom], [270, -135, 100, 40], m.name); }
  assert.equal(drive(modes[0], data, 1).light.wheel, 1);
});

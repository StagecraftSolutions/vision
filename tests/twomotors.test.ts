import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Quaternion, Vector3 } from "three";
import { arrayOf, tiltOf, tiltTwo } from "../src/core/array.ts";
import { hitchOf } from "../src/core/joints.ts";
import { loads } from "../src/core/load.ts";
import { readPlan, type Item, type Part } from "../src/core/plan.ts";
import { attach, mates, worldDocks } from "../src/core/snap.ts";

const { parts: P } = readPlan(readFileSync(new URL("../public/vorlagen/buehne_l.json", import.meta.url), "utf8"));
/** Kettenzug wie in der Library: oben fest am Haken, der Körper fährt an der Kette */
const motor = { id: "zug", name: "Kettenzug", layer: "traversen", size: [443, 880, 220], weightKg: 21.3, loadKg: 250, origin: "center", rails: [], source: "library", strands: [{ d: 4, from: { origin: [0, -186, 0] }, to: { part: "koerper", origin: [0, -216.5, 0] } }],
  motion: [{ id: "koerper", name: "Abstand", type: "slide", origin: [0, 0, 0], axis: [0, -1, 0], min: 0, max: 17620, step: 10, zero: 380 }], docks: [{ id: "haken", system: "hang", origin: [0, 0, 0], axis: [0, 1, 0], up: [0, 0, 1], turns: 24 }, { id: "oese", system: "hang", part: "koerper", origin: [0, -380, 0], axis: [0, -1, 0], up: [0, 0, 1], turns: 24 }] } as unknown as Part;
const parts: Record<string, Part> = { ...P, zug: motor }, TRUSS = "hofkon_290_4_2500", SLING = "safetex_sx_steel_020_1m", PIN = "greenpin_g4161_2000", FRAME = "dbtechnologies_drk_208", BOX = "dbtechnologies_vio_l208";
const eye = (i: Item, id: string) => worldDocks([i], parts).find((d) => d.dock.id === id)!.at;
/** Array an einer Traverse in seiner Richtung, je ein Strang aus Schlinge, Schäkel, Zug und Schäkel vorn und hinten */
function rig(along = true) {
  const q = along ? new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2) : new Quaternion(), items: Item[] = [{ id: "t", part: TRUSS, pos: [0, 6000, 0], rot: q.toArray() as Item["rot"] }], frame: Item = { id: "f", part: FRAME, pos: [0, 2000, 0], rot: [0, 0, 0, 1] };
  const load = hitchOf(parts[SLING], {})!.docks[0].origin, bolt = parts[PIN].docks.find((d) => d.id === "bolzen")!.origin[1];
  for (const id of ["loch_1", "loch_26"]) { const z = eye(frame, id).z, y = 6120 + load[1], pin: Item = { id: `s-${id}`, part: PIN, pos: [0, y, z], rot: [0, 0, 0, 1] }; items.push({ id: `g-${id}`, part: SLING, hitch: "durch", pos: [0, 6120, z - load[2]], rot: [0, 0, 0, 1] }, pin);
    const low: Item = { id: `u-${id}`, part: PIN, pos: [0, eye(frame, id).y - bolt, z], rot: [0, 0, 0, 1] }, top = y + bolt, end = low.pos[1]; items.push({ id: `m-${id}`, part: "zug", pos: [0, top, z], rot: [0, 0, 0, 1], joints: { koerper: top - 380 - end } }, low); }
  items.push(frame); let last = frame; for (let k = 0; k < 3; k++) { const b: Item = { id: `b${k}`, part: BOX, pos: [0, 0, 0], rot: [0, 0, 0, 1] }; Object.assign(b, attach(b, last, items, parts)); items.push(b); last = b; }
  return items;
}
test("Array an zwei Zügen neigen: Der vordere Punkt bleibt, der hintere Zug fährt nach, alles bleibt verbunden", () => {
  const items = rig(), a = arrayOf("f", items, parts)!; assert.equal(a.hooks.length, 2); const n = mates(items, parts).length, front = eye(items.find((i) => i.id === "f")!, "loch_1");
  for (const tilt of [8, -5]) {
    const r = tiltTwo(a, tilt, items, parts); assert.ok("poses" in r, JSON.stringify(r)); const now = items.map((i) => ({ ...i, ...r.poses.get(i.id) })), f = now.find((i) => i.id === "f")!;
    assert.ok(Math.abs(tiltOf(f) - tilt) < 0.11); assert.ok(eye(f, "loch_1").distanceTo(front) < 0.1); assert.equal(mates(now, parts).length, n, "nichts reißt ab");
    const m = now.find((i) => i.id === "m-loch_26")!, old = items.find((i) => i.id === "m-loch_26")!; assert.ok(Math.sign(m.joints!.koerper - old.joints!.koerper) === Math.sign(-tilt), "nach unten geneigt heißt: hinten kürzer"); assert.deepEqual(now.find((i) => i.id === "m-loch_1"), items.find((i) => i.id === "m-loch_1"));
    const [x, y] = ["m-loch_1", "m-loch_26"].map((id) => loads(now, parts).find((l) => l.ids[0] === id)!.kg), all = loads(now, parts).find((l) => l.ids[0] === "g-loch_1")!; assert.ok(Math.abs(x + y - (3 * parts[BOX].weightKg! + parts[FRAME].weightKg! + 2 * (parts[PIN].weightKg ?? 0))) < 0.3, `${x} + ${y}`); assert.ok(all.kg > x);
  }
});
test("Geht es nicht, steht da warum", () => {
  const items = rig(), a = arrayOf("f", items, parts)!, why = (l: Item[], t = 5) => { const r = tiltTwo(arrayOf("f", l, parts)!, t, l, parts); return "why" in r ? r.why : ""; };
  assert.match(why(items.map((i) => (i.id === "m-loch_26" ? { ...i, locked: true } : i))), /gesperrt/); assert.match(why(items.filter((i) => i.id !== "m-loch_26")), /Kettenzug/); assert.ok(a);
});

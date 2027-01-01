import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Quaternion, Vector3 } from "three";
import { adjust, axesOf, type Axis } from "../src/core/axes.ts";
import { couple, couplerOf, couplers } from "../src/core/coupler.ts";
import { direction, panTilt } from "../src/core/light.ts";
import { EXAMPLES, fromArticle } from "../src/core/parts.ts";
import type { Item, Part, Plan, Vec3 } from "../src/core/plan.ts";
import { findSnap, mates, seated } from "../src/core/snap.ts";
import { hanging } from "../src/core/safety.ts";
import { loads } from "../src/core/load.ts";

const stage = JSON.parse(readFileSync("public/vorlagen/buehne_m.json", "utf8")) as Plan;
const lib = (id: string, dock: object[], more = {}) => fromArticle({ id, name: id, category: "rigging/halterungen", kind: "adapter", dimensions: { w: 50, h: 50, d: 50 }, dock, ...more } as never)!;
const turn = { up: [0, 0, 1], turns: 24 }, tube = { clamps: [{ id: "rohr", system: "tube-50", origin: [0, 0, 0], along: [1, 0, 0] }] };
const superclamp = lib("superclamp", [{ id: "zapfen", system: "tv16", gender: "f", origin: [0, -72, 0], axis: [0, -1, 0], ...turn }], tube);
const half = lib("halbschelle", [{ id: "schraube", system: "thread-m10", gender: "m", origin: [0, -40.5, 0], axis: [0, -1, 0], ...turn }], tube);
const spigot = lib("zapfen_m10", [{ id: "unten", system: "tv16", gender: "m", origin: [0, 0, 0], axis: [0, -1, 0], ...turn }, { id: "oben", system: "thread-m10", gender: "m", origin: [0, 8, 0], axis: [0, 1, 0], ...turn }]);
const truss = EXAMPLES.find((p) => p.id === "beispiel_traverse_2000")!;
const wash = Object.values(stage.parts).find((p) => p.id === "cameo_zenit_w300")!, aura = Object.values(stage.parts).find((p) => p.id === "martin_mac_aura")!;
const parts: Record<string, Part> = Object.fromEntries([superclamp, half, spigot, truss, wash, aura].map((p) => [p.id, p]));
const ID: Item["rot"] = [0, 0, 0, 1], up = (deg: number): Item["rot"] => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (deg * Math.PI) / 180).toArray() as Item["rot"];
const rail = truss.rails.find((r) => r.from[1] < 0 && r.from[2] > 0)!, H = 4000;
/** Lampe an der eingebauten Klemme, unten vorn an der Traverse */
const rig = (part: Part, x = 300): Item[] => [{ id: "t", part: truss.id, pos: [0, H, 0], rot: ID }, { id: "l", part: part.id, pos: [x, H + rail.from[1], rail.from[2]], rot: ID }];
let n = 0; const fresh = () => `n${++n}`;
const on = (items: Item[], to: string | null) => { const c = to ? couplers(parts[items.find((i) => i.id === "l")!.part], Object.values(parts)).find((x) => x.clamp.id === to)! : null; assert.ok(couple(items, items, parts, "l", c, fresh)); return items; };
const at = (items: Item[], id: string) => items.find((i) => i.id === id)!;
const set = (items: Item[], a: Axis, v: number) => items.map((i) => ({ ...i, ...adjust(a, v, items, parts).get(i.id) }));
const names = (items: Item[], id = "l") => axesOf(id, items, parts).map((a) => a.name);
const beam = (i: Item) => { const p = parts[i.part], h = panTilt(i, p, new Vector3(...p.rig!.tilt.origin).applyQuaternion(new Quaternion(...i.rot)).add(new Vector3(...i.pos))); return direction(h.pan, h.tilt, i.rot); };
const close = (a: Vector3 | Vec3, b: Vector3 | Vec3, d = 0.5) => { const x = Array.isArray(a) ? new Vector3(...a) : a, y = Array.isArray(b) ? new Vector3(...b) : b; assert.ok(x.distanceTo(y) < d, `${x.toArray()} statt ${y.toArray()}`); };

test("Klemme richtet sich am Rohr aus, die Lampe leuchtet weiter in dieselbe Richtung", () => {
  const [t, l] = rig(wash), quer = { ...t, rot: up(90) }, free: Item = { ...l, pos: [rail.from[2] + 30, H + rail.from[1] - 40, 200], light: { pan: 20, tilt: 40 } };
  const s = findSnap([free], [quer], parts, { reach: 200 })!, now = { ...free, ...s.poses.get("l") };
  assert.ok(Math.abs(new Vector3(1, 0, 0).applyQuaternion(new Quaternion(...now.rot)).z) > 0.999); close(beam(now), beam(free), 0.01);
  assert.equal(mates([quer, now], parts).filter((m) => m.system === "tube-50").length, 1);
  // Liegt die Klemme schon richtig, bleibt die Drehung unverändert
  assert.deepEqual(findSnap([{ ...l, pos: [300, l.pos[1] - 50, l.pos[2]] }], [t], parts, { reach: 200 })!.poses.get("l")!.rot, ID);
});

test("An einem senkrechten Rohr zeigt die Lampe nach außen", () => {
  const post: Item = { id: "t", part: truss.id, pos: [0, 2000, 0], rot: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2).toArray() as Item["rot"] }, c: Item = { id: "c", part: "halbschelle", pos: [200, 2000, 120], rot: ID };
  const s = findSnap([c], [post], parts, { reach: 200 })!, p = s.poses.get("c")!; assert.ok(new Vector3(0, -1, 0).applyQuaternion(new Quaternion(...p.rot)).x > 0.9);
});

test("Super Clamp: Drehung um das Rohr nimmt alles mit, um die Schraube nur die Lampe", () => {
  const items = on(rig(wash), "superclamp"), clamp = items.find((i) => i.part === "superclamp")!, ax = axesOf("l", items, parts);
  assert.deepEqual(ax.map((a) => a.name).sort(), ["Im Bügel neigen", "Um das Rohr drehen", "Um die Schraube drehen"]);
  assert.ok(seated(items, parts).has("l")); assert.equal(items.length, 4);
  const tubeAxis = ax.find((a) => a.key.endsWith("/rohr"))!; assert.equal(tubeAxis.value, 0);
  const round = set(items, tubeAxis, 90); close(at(round, clamp.id).pos, clamp.pos); close(at(round, "t").pos, at(items, "t").pos); assert.ok(Math.abs(at(round, "l").pos[1] - clamp.pos[1]) < 5);
  assert.equal(axesOf("l", round, parts).find((a) => a.key.endsWith("/rohr"))!.value, 90); assert.equal(mates(round, parts).length, mates(items, parts).length);
  const spun = set(items, ax.find((a) => a.name === "Um die Schraube drehen")!, 70); assert.deepEqual(at(spun, clamp.id), at(items, clamp.id)); assert.ok(beam({ ...at(spun, "l"), light: { ...at(spun, "l").light, tilt: 90 } }).distanceTo(beam({ ...at(items, "l"), light: { tilt: 90 } })) > 0.5);
  const tilted = set(items, ax.find((a) => a.name === "Im Bügel neigen")!, 30); assert.equal(at(tilted, "l").light!.tilt, 30); assert.deepEqual(at(tilted, "l").pos, at(items, "l").pos);
});

test("Die Achsen gelten auch mit der eingebauten Klemme und bei ausgewählter Klemme", () => {
  assert.deepEqual(names(rig(wash)).sort(), ["Im Bügel neigen", "Um das Rohr drehen", "Um die Schraube drehen"]);
  const items = on(rig(wash), "halbschelle"), clamp = items.find((i) => i.part === "halbschelle")!; assert.ok(!axesOf("l", items, parts).some((a) => a.key.startsWith("l/rohr")));
  const ax = axesOf(clamp.id, items, parts), screw = ax.filter((a) => a.name === "Um die Schraube drehen"); assert.equal(screw.length, 1);
  assert.deepEqual(at(set(items, screw[0], screw[0].value + 45), clamp.id), clamp);
});

test("Zielpunkt: Ein Washer löst sich davon, ein Moving Head bleibt darauf", () => {
  const aim: Vec3 = [500, 0, 3000], w = rig(wash); at(w, "l").aim = aim; const wa = axesOf("l", w, parts).find((a) => a.key.endsWith("/rohr"))!, wn = at(set(w, wa, 20), "l"); assert.equal(wn.aim, undefined); assert.ok(wn.light!.tilt! > 5);
  const h = rig(aura); at(h, "l").aim = aim; const ha = axesOf("l", h, parts); assert.deepEqual(ha.map((a) => a.name).sort(), ["Kopf drehen (Pan)", "Kopf neigen (Tilt)", "Um das Rohr drehen"]);
  assert.deepEqual(at(set(h, ha.find((a) => a.key.endsWith("/rohr"))!, 20), "l").aim, aim); assert.equal(at(set(h, ha.find((a) => a.head === "tilt")!, 45), "l").aim, undefined);
});

test("Moving Head mit zwei Klemmen dreht sich nicht um eine Schraube", () => {
  const items = on(rig(aura), "halbschelle"); assert.equal(items.filter((i) => i.part === "halbschelle").length, 2); assert.equal(mates(items, parts).filter((m) => m.system === "thread-m10").length, 2);
  assert.deepEqual(names(items).sort(), ["Kopf drehen (Pan)", "Kopf neigen (Tilt)", "Um das Rohr drehen"]);
  const a = axesOf("l", items, parts).find((x) => x.key.endsWith("/rohr"))!; assert.equal(a.ring!.size, 3);
});

test("Klemme wechseln und zurück: Platz, Licht und feste Verbindung bleiben", () => {
  const start = rig(wash); at(start, "l").links = [{ own: wash.clamps?.[0].id ?? "a", to: "t", at: rail.id }]; at(start, "l").light = { pan: 30, tilt: 50 }; const was = structuredClone(at(start, "l"));
  on(start, "superclamp"); const clamp = start.find((i) => i.part === "superclamp")!; close(clamp.pos, was.pos); assert.equal(couplerOf(at(start, "l"), start, parts)!.clamp, "superclamp"); close(beam(at(start, "l")), beam(was), 0.01); assert.ok(at(start, "l").pos[1] < was.pos[1] - 20);
  assert.ok(start.some((i) => i.links?.some((l) => (i.id === clamp.id && l.to === "t") || (i.id === "t" && l.to === clamp.id))));
  on(start, "halbschelle"); assert.equal(start.length, 3);
  on(start, null); assert.equal(start.length, 2); close(at(start, "l").pos, was.pos); assert.deepEqual(at(start, "l").rot, was.rot); assert.equal(couplerOf(at(start, "l"), start, parts)!.clamp, null); assert.ok(start.some((i) => i.links?.length));
  // Ohne Anschluss im Artikel, etwa in einem älteren Plan, gibt es nichts zu wechseln
  assert.deepEqual(couplers({ ...wash, docks: [] }, Object.values(parts)), []);
});

test("Gesperrtes bleibt an seiner Klemme, das Fangseil zählt auch hinter einer eigenen Klemme", () => {
  const items = rig(wash), c = couplers(wash, Object.values(parts)).find((x) => x.clamp.id === "superclamp")!; at(items, "l").locked = true; assert.equal(couple(items, items, parts, "l", c, fresh), false); assert.equal(items.length, 2);
  delete at(items, "l").locked; on(items, "superclamp"); const h = hanging(items, parts, loads(items, parts)); assert.deepEqual(h.map((x) => x.item.id), ["l"]);
});

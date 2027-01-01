import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { strToU8, zipSync } from "three/addons/libs/fflate.module.js";
import { Quaternion, Vector3 } from "three";
import { dropOf, fromCie, match, mergeRig, readMvr, toCie, uuidOf, writeMvr } from "../src/core/mvr.ts";
import { readGLB, writeGLB } from "../src/core/mesh.ts";
import { solids } from "../src/core/scene.ts";
import { fromB64 } from "../src/core/gdtfs.ts";
import { autoPatch } from "../src/core/patch.ts";
import { activeItems, readPlan, type Item, type Part } from "../src/core/plan.ts";

const load = () => readPlan(readFileSync(new URL("../public/vorlagen/buehne_l.json", import.meta.url), "utf8")), near = (a: number[], b: number[], e = 0.11) => a.every((x, k) => Math.abs(x - b[k]) <= e);
const file = (body: string) => zipSync({ "GeneralSceneDescription.xml": strToU8(`<?xml version="1.0"?><GeneralSceneDescription verMajor="1" verMinor="5"><Scene><Layers>${body}</Layers></Scene></GeneralSceneDescription>`) });
test("Hin und zurück: Lage, Ziel, Farbe, Nummer und Adresse bleiben, ein zweites Einlesen ändert nichts", () => {
  const p = load(), items = activeItems(p), lamps = items.filter((i) => p.parts[i.part].beam); autoPatch(items, p.parts, new Map([["cameo_azor_s2", [{ name: "Standard", n: 30 }]]])); lamps[0].rot = [0, Math.SQRT1_2, 0, Math.SQRT1_2];
  const rig = readMvr(writeMvr(items, p.parts)), drop = (i: Item) => dropOf(p.parts[i.part]), by = new Map(rig.fixtures.map((f) => [f.uuid, f])); assert.equal(rig.fixtures.length, lamps.length); assert.equal(rig.things.length, items.length - lamps.length);
  for (const i of lamps) { const f = by.get(uuidOf(i.id))!; const base = new Vector3(0, -drop(i), 0).applyQuaternion(new Quaternion(...i.rot)).add(new Vector3(...i.pos)).toArray(); assert.ok(near(f.pos, base)); assert.ok(near(f.rot, i.rot, 1e-4)); if (i.aim) assert.ok(near(f.aim!, i.aim)); assert.deepEqual([f.no, f.u, f.a], [i.patch?.no, i.patch?.u, i.patch?.a]); }
  const count = p.items.length, r = mergeRig(p.items, p.parts, rig, () => undefined, new Map()); assert.equal(r.added.length + r.skipped, 0); assert.equal(p.items.length, count); assert.equal(mergeRig(p.items, p.parts, rig, () => undefined, new Map()).changed, 0);
});
test("Fremde Datei: Z oben, Y nach hinten, Gruppen verschachtelt, Adresse in beiden Schreibweisen, unbekannte Typen bleiben draußen", () => {
  const fx = (id: string, spec: string, adr: string, at = "{1,0,0}{0,1,0}{0,0,1}{1000,2000,5000}") => `<Fixture name="L" uuid="${id}"><Matrix>${at}</Matrix><GDTFSpec>${spec}</GDTFSpec><GDTFMode>Mode &amp; 1</GDTFMode><Addresses><Address break="0">${adr}</Address></Addresses><FixtureID>7</FixtureID></Fixture>`, A = "6d1b7f10-0000-4000-8000-000000000001", B = "6d1b7f10-0000-4000-8000-000000000002";
  const rig = readMvr(file(`<!-- x --><Layer name="A" uuid="1"><ChildList><GroupObject name="g" uuid="2"><Matrix>{1,0,0}{0,1,0}{0,0,1}{0,0,500}</Matrix><ChildList>${fx(A, "Cameo@Azor S2@Rev 3.gdtf", "514")}</ChildList></GroupObject>${fx(B, "Wer@Kennt Das", "3.10")}<Truss name="t" uuid="3"/></ChildList></Layer>`));
  assert.deepEqual(rig.fixtures.map((f) => [f.u, f.a, f.no, f.mode]), [[2, 2, 7, "Mode & 1"], [3, 10, 7, "Mode & 1"]]); assert.deepEqual(rig.fixtures[0].pos, [1000, 5500, -2000]); assert.equal(rig.things.length, 1);
  const lamps = Object.values(load().parts).filter((x) => x.beam), items: Item[] = [], parts = {}, r = mergeRig(items, parts, rig, (f) => match(f.spec, lamps), new Map([["cameo_azor_s2", [{ name: "mode & 1", n: 30 }]]])); assert.equal(r.skipped, 1); assert.deepEqual([items[0].id, items[0].part, items[0].patch], [A, "cameo_azor_s2", { no: 7, u: 2, a: 2, mode: "mode & 1", n: 30 }]); assert.ok("cameo_azor_s2" in parts); assert.deepEqual(items[0].pos, [1000, 5500 + dropOf(load().parts.cameo_azor_s2), -2000]);   // MVR nennt die Grundplatte, Vision die Rohrmitte
});
test("Farbe, Kennung und kaputte Dateien", () => {
  for (const c of ["#ff0000", "#ffffff", "#2060ff"]) { const d = fromCie(toCie(c))!; assert.ok([1, 3, 5].every((k) => Math.abs(parseInt(d.slice(k, k + 2), 16) - parseInt(c.slice(k, k + 2), 16)) < 6), `${c} ${d}`); }
  assert.match(uuidOf("l168"), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/); assert.equal(new Set(load().items.map((i) => uuidOf(i.id))).size, load().items.length);
  assert.throws(() => readMvr(strToU8("nix")), /MVR/); assert.throws(() => readMvr(file("<Layer><ChildList></Layer>")), /beschädigt/);
});

/** Kleinste 3DS-Datei: ein Dreieck, Maße in mm */
function tri3ds(): Uint8Array {
  const chunk = (id: number, ...body: Uint8Array[]) => { const n = body.reduce((s, b) => s + b.length, 6), o = new Uint8Array(n), d = new DataView(o.buffer); d.setUint16(0, id, true); d.setUint32(2, n, true); let p = 6; for (const b of body) { o.set(b, p); p += b.length; } return o; };
  const v = new Uint8Array(2 + 36), d = new DataView(v.buffer); d.setUint16(0, 3, true); [0, 0, 0, 1000, 0, 0, 0, 0, 2000].forEach((x, k) => d.setFloat32(2 + k * 4, x, true)); const f = new Uint8Array(2 + 8), e = new DataView(f.buffer); e.setUint16(0, 1, true); [0, 1, 2, 7].forEach((x, k) => e.setUint16(2 + k * 2, x, true));
  return chunk(0x4d4d, chunk(0x3d3d, chunk(0x4000, strToU8("a\0"), chunk(0x4100, chunk(0x4110, v), chunk(0x4120, f)))));
}
const fileOf = (p: Part) => (p.make?.kind === "datei" ? p.make.file : "");
test("Bühne und Traversen: Modelle aus 3DS, GLB und Symbolen, Spiegelung im Netz, Gruppen und fremde Angaben gehen hin und zurück", async () => {
  const id = (n: number) => `6d1b7f10-0000-4000-8000-0000000000${n}`, E = "{1,0,0}{0,1,0}{0,0,1}", glb = writeGLB([{ name: "x", tris: [{ color: [1, 0, 0], pos: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 2, 0]) }] }]);
  const body = `<?xml version="1.0"?><GeneralSceneDescription verMajor="1" verMinor="6"><UserData><Data provider="Anderes" ver="1">a &lt; b</Data></UserData><Scene><AUXData><Class uuid="${id(90)}" name="Rig"/><Symdef uuid="${id(80)}" name="T"><ChildList><Geometry3D fileName="t.3ds"><Matrix>${E}{0,0,100}</Matrix></Geometry3D></ChildList></Symdef></AUXData><Layers><Layer name="Haus" uuid="${id(70)}"><ChildList>
    <GroupObject name="Außen" uuid="${id(60)}"><Matrix>${E}{0,0,1000}</Matrix><ChildList><Truss name="T1" uuid="${id(10)}"><Classing>${id(90)}</Classing><Matrix>${E}{10,20,30}</Matrix><Geometries><Symbol uuid="${id(81)}" symdef="${id(80)}"/></Geometries><ChildList><Fixture name="Kind" uuid="${id(11)}" multipatch="${id(12)}"><Matrix>${E}{0,0,-500}</Matrix><GDTFSpec>Cameo@Azor S2</GDTFSpec><Addresses><Address break="0">1</Address><Address break="1">600</Address><Network geometry="a" ipv4="10.0.0.1"/></Addresses><FixtureID>A 7</FixtureID><FixtureIDNumeric>7</FixtureIDNumeric><DMXInvertPan>true</DMXInvertPan><Function>Front</Function></Fixture></ChildList></Truss></ChildList></GroupObject>
    <SceneObject name="S1" uuid="${id(20)}"><Matrix>{-1,0,0}{0,1,0}{0,0,1}{0,0,0}</Matrix><Geometries><Geometry3D fileName="m.glb"/></Geometries></SceneObject><SceneObject name="S2" uuid="${id(21)}"><Geometries><Geometry3D fileName="m.glb"/></Geometries></SceneObject><SceneObject name="leer" uuid="${id(22)}"/></ChildList></Layer></Layers></Scene></GeneralSceneDescription>`;
  const rig = readMvr(zipSync({ "GeneralSceneDescription.xml": strToU8(body), "t.3ds": tri3ds(), "m.glb": glb })), made = await solids(rig, false); assert.equal(made.empty, 1); assert.equal(made.things.length, 3);
  const [t, s1, s2] = made.things.map((x) => made.of.get(x)!); assert.deepEqual(t.box, { min: [0, 100, 0], max: [1000, 2100, 0] }); assert.equal(t.layer, "traversen"); assert.deepEqual(s2.box!.max, [1000, 2000, 0]); assert.deepEqual(s1.box!.min, [-1000, 0, 0]);
  assert.deepEqual(fromB64(made.files[fileOf(s2)]), glb); assert.ok(readGLB(fromB64(made.files[fileOf(t)])).length);
  const lamp = Object.values(load().parts).find((x) => x.id === "cameo_azor_s2")!, items: Item[] = [], parts = {}, groups = {}, r = mergeRig(items, parts, { ...rig, things: made.things }, () => lamp, new Map(), (x) => made.of.get(x), groups);
  assert.equal(r.added.length, 4); const f = items.find((i) => i.id === id(11))!, tr = items.find((i) => i.id === id(10))!; assert.deepEqual(tr.pos, [10, 1030, -20]); assert.deepEqual(f.patch, { no: 7, id: "A 7", u: 1, a: 1, flip: { pan: true }, more: [{ u: 2, a: 88, n: 1 }] }); assert.equal(tr.group, id(60)); assert.deepEqual(groups, { [id(60)]: { name: "Außen" } });
  const back = readMvr(writeMvr(items, parts, { files: new Map([["a.glb", glb]]), of: new Map([[id(10), "a.glb"]]), groups, mvr: rig.extra })), g = back.fixtures[0];
  assert.match(g.meta.keep!, /<Function>Front<\/Function>/); assert.match(g.meta.keep!, /10\.0\.0\.1/); assert.equal(g.meta.at!.multipatch, id(12)); assert.equal(g.meta.up, id(10)); assert.deepEqual([g.no, g.id, g.u, g.a, g.more], [7, "A 7", 1, 1, [{ u: 2, a: 88 }]]); assert.equal(g.meta.layer, "Haus"); assert.match(back.extra.aux!, /name="Rig"/); assert.match(back.extra.user!, /a &lt; b/); assert.match(back.things.find((x) => x.uuid === id(10))!.meta.keep!, /Classing/);
  const again = mergeRig(items, parts, back, () => undefined, new Map()); assert.equal(again.changed, 0); assert.equal(again.added.length, 0);
  const one = await solids(rig, true); assert.equal(one.things.length, 1); assert.deepEqual(one.of.get(one.things[0])!.box, { min: [-1000, 0, -20], max: [1010, 3130, 0] });
});

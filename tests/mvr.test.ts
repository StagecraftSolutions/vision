import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { strToU8, zipSync } from "three/addons/libs/fflate.module.js";
import { fromCie, match, mergeRig, readMvr, toCie, uuidOf, writeMvr } from "../src/core/mvr.ts";
import { autoPatch } from "../src/core/patch.ts";
import { activeItems, readPlan, type Item } from "../src/core/plan.ts";

const load = () => readPlan(readFileSync(new URL("../public/vorlagen/buehne_l.json", import.meta.url), "utf8")), near = (a: number[], b: number[], e = 0.11) => a.every((x, k) => Math.abs(x - b[k]) <= e);
const file = (body: string) => zipSync({ "GeneralSceneDescription.xml": strToU8(`<?xml version="1.0"?><GeneralSceneDescription verMajor="1" verMinor="5"><Scene><Layers>${body}</Layers></Scene></GeneralSceneDescription>`) });
test("Hin und zurück: Lage, Ziel, Farbe, Nummer und Adresse bleiben, ein zweites Einlesen ändert nichts", () => {
  const p = load(), items = activeItems(p), lamps = items.filter((i) => p.parts[i.part].beam); autoPatch(items, p.parts, new Map([["cameo_azor_s2", [{ name: "Standard", n: 30 }]]])); lamps[0].rot = [0, Math.SQRT1_2, 0, Math.SQRT1_2];
  const rig = readMvr(writeMvr(items, p.parts)), by = new Map(rig.fixtures.map((f) => [f.uuid, f])); assert.equal(rig.fixtures.length, lamps.length); assert.equal(rig.others, items.length - lamps.length);
  for (const i of lamps) { const f = by.get(uuidOf(i.id))!; assert.ok(near(f.pos, i.pos)); assert.ok(near(f.rot, i.rot, 1e-4)); if (i.aim) assert.ok(near(f.aim!, i.aim)); assert.deepEqual([f.no, f.u, f.a], [i.patch?.no, i.patch?.u, i.patch?.a]); }
  const count = p.items.length, r = mergeRig(p.items, p.parts, rig, () => undefined, new Map()); assert.equal(r.added.length + r.skipped, 0); assert.equal(p.items.length, count); assert.equal(mergeRig(p.items, p.parts, rig, () => undefined, new Map()).changed, 0);
});
test("Fremde Datei: Z oben, Y nach hinten, Gruppen verschachtelt, Adresse in beiden Schreibweisen, unbekannte Typen bleiben draußen", () => {
  const fx = (id: string, spec: string, adr: string, at = "{1,0,0}{0,1,0}{0,0,1}{1000,2000,5000}") => `<Fixture name="L" uuid="${id}"><Matrix>${at}</Matrix><GDTFSpec>${spec}</GDTFSpec><GDTFMode>Mode &amp; 1</GDTFMode><Addresses><Address break="0">${adr}</Address></Addresses><FixtureID>7</FixtureID></Fixture>`, A = "6d1b7f10-0000-4000-8000-000000000001", B = "6d1b7f10-0000-4000-8000-000000000002";
  const rig = readMvr(file(`<!-- x --><Layer name="A" uuid="1"><ChildList><GroupObject name="g" uuid="2"><Matrix>{1,0,0}{0,1,0}{0,0,1}{0,0,500}</Matrix><ChildList>${fx(A, "Cameo@Azor S2@Rev 3.gdtf", "514")}</ChildList></GroupObject>${fx(B, "Wer@Kennt Das", "3.10")}<Truss name="t" uuid="3"/></ChildList></Layer>`));
  assert.deepEqual(rig.fixtures.map((f) => [f.u, f.a, f.no, f.mode]), [[2, 2, 7, "Mode & 1"], [3, 10, 7, "Mode & 1"]]); assert.deepEqual(rig.fixtures[0].pos, [1000, 5500, -2000]); assert.equal(rig.others, 1);
  const lamps = Object.values(load().parts).filter((x) => x.beam), items: Item[] = [], parts = {}, r = mergeRig(items, parts, rig, (s) => match(s, lamps), new Map([["cameo_azor_s2", [{ name: "mode & 1", n: 30 }]]])); assert.equal(r.skipped, 1); assert.deepEqual([items[0].id, items[0].part, items[0].patch], [A, "cameo_azor_s2", { no: 7, u: 2, a: 2, mode: "mode & 1", n: 30 }]); assert.ok("cameo_azor_s2" in parts);
});
test("Farbe, Kennung und kaputte Dateien", () => {
  for (const c of ["#ff0000", "#ffffff", "#2060ff"]) { const d = fromCie(toCie(c))!; assert.ok([1, 3, 5].every((k) => Math.abs(parseInt(d.slice(k, k + 2), 16) - parseInt(c.slice(k, k + 2), 16)) < 6), `${c} ${d}`); }
  assert.match(uuidOf("l168"), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/); assert.equal(new Set(load().items.map((i) => uuidOf(i.id))).size, load().items.length);
  assert.throws(() => readMvr(strToU8("nix")), /MVR/); assert.throws(() => readMvr(file("<Layer><ChildList></Layer>")), /beschädigt/);
});

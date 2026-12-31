import assert from "node:assert/strict";
import test from "node:test";
import { adopt, copies, insert, only, outdated, prune, renew, restore, slim, template, update, whole } from "../src/core/build.ts";
import { build, checkGlb, component, freeSpot, partOf, problems, spread, type Cutout, type Make } from "../src/core/make.ts";
import { examplePlan } from "../src/core/example.ts";
import { changedParts, emptyPlan, materials, readPlan, type Plan, type Vec3 } from "../src/core/plan.ts";
import { findSnap } from "../src/core/snap.ts";

const T3 = "beispiel_traverse_3000", again = (p: Plan) => readPlan(JSON.stringify(slim(p)));
/** Design mit zwei Traversen und Lampen, die Traversen sind schon eine Baugruppe */
function start() {
  const plan = examplePlan(), items = plan.items.filter((i) => i.part === T3), { doc } = template("Truss", "traversen", plan, items); doc.updated = "2026-01-01";
  adopt(plan, items, doc); return { plan, doc, items };
}
const newer = (doc: Plan, f: (d: Plan) => void) => { const d = structuredClone(doc); f(d); d.updated = "2026-02-01"; return d; };

test("Baugruppe aus einer Auswahl: Material bleibt gleich, Klick wählt alles", () => {
  const before = materials(examplePlan()), { plan, doc, items } = start();
  assert.deepEqual(materials(plan), before);
  assert.deepEqual(whole([items[0].id], plan.items).sort(), items.map((i) => i.id).sort());
  assert.equal(only(items)?.of, doc.id); assert.equal(only(plan.items), null);
  assert.deepEqual(Object.keys(doc.parts), [T3]);
  assert.equal(Math.min(...doc.items.map((i) => i.pos[1])) >= 0, true);
  assert.equal(again(plan).assemblies![doc.id].items.length, 4); assert.equal(again(doc).level, "baugruppe");
});
test("Geänderte Vorlage ändert nichts von selbst, erst update() in allen Exemplaren und an ihrer Lage", () => {
  const { plan, doc } = start(), second = insert(plan, doc, [20000, 0, 0]);
  // zweites Exemplar um 90° drehen
  const turn = (i: (typeof second)[0]) => { const [x, y, z] = i.pos; i.pos = [z + 20000, y, -(x - 20000)] as Vec3; const [a, b, c, w] = i.rot, s = Math.SQRT1_2; i.rot = [s * a + s * c, s * b + s * w, s * c - s * a, s * w - s * b]; };
  second.forEach(turn);
  const d = newer(doc, (x) => { x.items[0].pos[1] += 1000; x.items.push({ ...structuredClone(x.items[1]), id: "neu", pos: [1000, 0, 0], rot: [0, 0, 0, 1] }); x.items.splice(1, 1); }), text = JSON.stringify(plan);
  assert.deepEqual(outdated(plan, [d]).map((o) => o.count), [2]); assert.equal(JSON.stringify(plan), text);
  const old = structuredClone(second); update(plan, d);
  const set = plan.items.filter((i) => i.asm?.id === second[0].asm!.id);
  assert.equal(set.length, 4);
  const moved = set.find((i) => i.asm!.src === d.items[0].id)!; assert.equal(moved.id, old[0].id); assert.ok(Math.abs(moved.pos[1] - old[0].pos[1] - 1000) < 1);
  const added = set.find((i) => i.asm!.src === "neu")!; assert.ok(Math.abs(added.pos[0] - 20000) < 2 && Math.abs(added.pos[2] + 1000) < 2, String(added.pos));
  assert.deepEqual(outdated(plan, [d]), []); again(plan);
});
test("Im Design Eingestelltes bleibt beim Aktualisieren, sonst gilt die Vorlage", () => {
  const { plan, doc, items } = start(); items[0].finish = "schwarz";
  const d = newer(doc, (x) => { x.items[1].finish = "schwarz"; }); update(plan, d);
  assert.deepEqual(d.items.map((i) => plan.items.find((x) => x.asm?.src === i.id)?.finish), ["schwarz", "schwarz", undefined, undefined]);
});
test("Neues Exemplar nimmt den Stand der vorhandenen", () => {
  const { plan, doc } = start(), d = newer(doc, (x) => { x.items.pop(); });
  assert.equal(insert(plan, d, [9000, 0, 0]).length, 4); assert.equal(outdated(plan, [d])[0].count, 2);
});
test("Lampen in einer Baugruppe zeigen mit", () => {
  const plan = examplePlan(), l = plan.items.filter((i) => i.part === "beispiel_lampe"); l[0].aim = [0, 800, 0];
  const { doc, origin } = template("Licht", "traversen", plan, l), made = insert(emptyPlan(), doc, [5000, 0, 0]);
  assert.deepEqual(made[0].aim, [5000 - origin.x, 800 - origin.y, -origin.z]);
});
test("Kopien, Auflösen und Aufräumen", () => {
  const { plan, items } = start(), c = copies(items, [500, 0, 0]);
  assert.equal(new Set(c.map((i) => i.asm!.id)).size, 1); assert.notEqual(c[0].asm!.id, items[0].asm!.id);
  for (const i of plan.items) delete i.asm; prune(plan); assert.equal(plan.assemblies, undefined);
});
test("Gruppe mit einer Baugruppe darin hält ganz zusammen, Gruppe und Sperre bleiben beim Aktualisieren", () => {
  const { plan, doc, items } = start(), lamp = plan.items.find((i) => i.part === "beispiel_lampe")!;
  lamp.group = items[0].group = "g"; for (const i of items) i.locked = true;
  assert.equal(whole([lamp.id], plan.items).length, 5); assert.equal(whole([items[3].id], plan.items).length, 5);
  update(plan, newer(doc, (d) => { d.items[1].pos[0] += 50; })); const set = plan.items.filter((i) => i.asm);
  assert.ok(set.every((i) => i.locked)); assert.equal(set.filter((i) => i.group).length, 1);
  assert.ok(template("x", "rack", plan, set).doc.items.every((i) => !i.locked && !i.group && !i.asm));
});
test("Fehlt die Datei der Baugruppe, entsteht sie aus dem Design", () => {
  const { plan, doc } = start(), r = again(restore(plan, doc.id));
  assert.equal(r.id, doc.id); assert.deepEqual(r.items.map((i) => i.pos), doc.items.map((i) => i.pos));
});
test("Baugruppe darf sich beim Einrasten drehen, eine lose Auswahl nicht", () => {
  const plan = examplePlan(), T = (id: string, pos: Vec3, rot = [0, 0, 0, 1]) => ({ id, part: T3, pos, rot: rot as [number, number, number, number] });
  const two = [T("b", [3000, 0, 1500], [0, Math.SQRT1_2, 0, Math.SQRT1_2]), T("c", [3000, 0, 4500], [0, Math.SQRT1_2, 0, Math.SQRT1_2])], a = [T("a", [1500, 0, 0])], o = { reach: 100 };
  assert.equal(findSnap(two, a, plan.parts, o), null); assert.ok(findSnap(two, a, plan.parts, { ...o, whole: true }));
});

const hole = (id: string, x: number, y = 22.2): Cutout => ({ id, type: "d", x, y, w: 24, h: 24, label: id });
test("Rackblende: Maße, Platz für Ausschnitte und Prüfung", () => {
  const m: Extract<Make, { kind: "blende" }> = { kind: "blende", he: 1, thick: 2, cutouts: [] };
  assert.deepEqual(partOf(component("B", "rack", "racks", m)).size, [482.6, 44.45, 2]);
  for (let i = 0; i < 12; i++) { const c = hole(`Mic ${i + 1}`, 0), [x, y] = freeSpot(m, c); m.cutouts.push({ ...c, x, y }); }
  assert.deepEqual(problems(m), []);
  m.cutouts = spread(m); assert.deepEqual(problems(m), []); assert.ok(Math.abs(m.cutouts[0].x + m.cutouts[11].x - 482.6) < 0.2);
  assert.equal(problems({ ...m, cutouts: [hole("a", 20), hole("b", 40)] }).length, 2);
});
test("Eigene Komponente: speichern, umbenannt öffnen, Änderung im Design melden", () => {
  const c = again(component("Kasten", "sonstiges", "sonstiges", { kind: "kasten", size: [600, 400, 300] })), p = partOf(c), r = renew(c);
  assert.notEqual(partOf(r).id, p.id); again(r);
  const plan = emptyPlan(); plan.parts[p.id] = structuredClone(p); plan.items.push({ id: "x", part: p.id, pos: [0, 0, 0], rot: [0, 0, 0, 1] });
  const now = build(p, { kind: "kasten", size: [700, 400, 300] });
  assert.deepEqual(changedParts(plan, new Map([[p.id, now]]))[0].fields, ["Maße", "Aufbau"]);
});
test("Unlesbares wird abgelehnt", () => {
  const { plan } = start(); plan.assemblies = {}; assert.throws(() => readPlan(JSON.stringify(plan)), /Baugruppe/);
  const c = component("K", "rack", "racks", { kind: "blende", he: 1, thick: 2, cutouts: [hole("a", 50)] }); (partOf(c).make as { he: unknown }).he = "1"; assert.throws(() => again(c), /Komponente/);
});
test("GLB mit Verweisen nach außen wird abgelehnt", () => {
  const glb = (g: unknown) => { let j = JSON.stringify(g); while (j.length % 4) j += " "; const b = new ArrayBuffer(20 + j.length), v = new DataView(b); [0x46546c67, 2, b.byteLength, j.length, 0x4e4f534a].forEach((x, i) => v.setUint32(i * 4, x, true)); new Uint8Array(b, 20).set(new TextEncoder().encode(j)); return b; };
  checkGlb(glb({ buffers: [{ byteLength: 0 }] })); assert.throws(() => checkGlb(glb({ images: [{ uri: "https://example.org/x.png" }] })), /verweist/); assert.throws(() => checkGlb(new ArrayBuffer(4)), /GLB/);
});

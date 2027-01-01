import assert from "node:assert/strict";
import { test } from "node:test";
import { addPoint, ratePoint, type Shell } from "../src/core/house.ts";
import { bringRoom, extract, fixtures, remote, stale, type Place } from "../src/core/location.ts";
import { emptyPlan, newId, readPlan, type Part, type Plan } from "../src/core/plan.ts";
import { addRoom } from "../src/core/rooms.ts";

const box = { id: "kiste", name: "Kiste", layer: "sonstiges", size: [500, 500, 500], docks: [], rails: [], origin: "bottom" } as unknown as Part;
const place = (rev: number, model: string | null = null): Place => ({ id: "s1", name: "Saal", modelFileId: model, rev, updatedAt: null });
const hall = (): Plan => { const p = emptyPlan("Saal"), r = addRoom(p, "Saal"); Object.assign(r, { width: 20000, depth: 12000, height: 7000 }); addPoint(p, 500, r); addPoint(p, undefined, r); return p; };

test("Raum der Location: erster Raum gibt die Fläche vor, der zweite kommt daneben", () => {
  const p = emptyPlan("Design"), a = bringRoom(p, place(1), hall());
  assert.deepEqual([p.room, a.pos, a.source, fixtures(p, a.id).length], [{ width: 20000, depth: 12000, height: 7000 }, [0, 0, 0], { kind: "venue", ref: "s1", rev: 1 }, 2]);
  const b = bringRoom(p, { ...place(0), id: "s2", name: "Foyer" }, null); assert.equal(b.pos[0], 10000 + 500 + b.width / 2); assert.ok(p.room.width >= 2 * (b.pos[0] + b.width / 2));
  assert.equal(readPlan(JSON.stringify(p)).rooms![1].source!.ref, "s2"); assert.throws(() => readPlan(JSON.stringify({ ...p, rooms: [{ ...a, source: { kind: "venue", ref: 1 } }] })), /unlesbare Räume/);
});
test("Zurückspeichern: nur was zur Venue gehört, mit dem Boden im Ursprung", () => {
  const p = emptyPlan("Design"); bringRoom(p, { ...place(0), id: "s0" }, null); const r = bringRoom(p, place(1), hall()); p.parts.kiste = box;
  p.items.push({ id: newId(), part: "kiste", pos: [...r.pos], rot: [0, 0, 0, 1] }); const doc = extract(p, r);
  assert.deepEqual([doc.items.length, Object.keys(doc.parts).includes("kiste"), doc.rooms![0].pos, doc.rooms![0].source], [2, false, [0, 0, 0], undefined]);
  assert.ok(Math.abs(doc.items[0].pos[0]) < 1500); assert.ok(readPlan(JSON.stringify(doc)));
  const again = bringRoom(emptyPlan("Zweites"), place(2), doc); assert.equal(again.width, 20000);
});
test("Neuer Stand: Flugpunkte ändern sich am Platz, was daran hängt, bleibt verbunden, Gestrichenes verschwindet", () => {
  const p = emptyPlan("Design"), doc = hall(), r = bringRoom(p, place(1), doc), [a, b] = fixtures(p, r.id); p.parts.kiste = box;
  const load = { id: newId(), part: "kiste", pos: [0, 3000, 0] as [number, number, number], rot: [0, 0, 0, 1] as [number, number, number, number], links: [{ own: "x", to: a.id, at: "haken" }] }; p.items.push(load);
  const next = structuredClone(doc); ratePoint(next, next.items[0], 1000); next.items.pop(); next.rooms![0].height = 8000;
  assert.ok(stale(r, place(2))); bringRoom(p, place(2), next); assert.ok(!stale(r, place(2)));
  assert.deepEqual([p.items.map((i) => i.id), p.parts[p.items[0].part].loadKg, p.rooms!.length, r.height], [[a.id, load.id], 1000, 1, 8000]); assert.ok(p.items[1].links); assert.ok(b);
});
test("3D-Modell aus StageCraft steckt nicht im Plan", () => {
  const p = emptyPlan("Design"), doc = hall(), shell: Shell = { name: "Saal", file: remote("m1"), unit: 1, box: { min: [0, 0, 0], max: [20000, 7000, 12000] } }; doc.rooms![0].shell = shell;
  const r = bringRoom(p, place(1, "m1"), doc), out = extract(p, r); assert.deepEqual([out.rooms![0].shell, out.files], [shell, undefined]); assert.ok(stale(r, place(1, "m2")));
});

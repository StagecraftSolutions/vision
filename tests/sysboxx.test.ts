// SYSBOXX: Reihen, Plätze, Stecker, Übernahme und Material.
import assert from "node:assert/strict";
import test from "node:test";
import { build } from "../src/core/make.ts";
import { lines } from "../src/core/order.ts";
import type { Connector, Connectors } from "../src/core/panel.ts";
import { readPlan, type Part } from "../src/core/plan.ts";
import { fromRack, type RackProject } from "../src/core/rackfile.ts";
import { BE, blech, filler, frontOf, goodsIn, open, ROW, rowsOf, shiftPlate, SIDE, takeOver, takes, used, type Raw } from "../src/core/sysboxx.ts";

const raw: Record<string, Raw> = {
  zwei: { n: "Zwei D", s: "2× D", g: "D", be: 1, kind: "d", screws: 4, holes: [[17.8, 25.5, 90], [17.8, 63.4]] }, schuko: { n: "Schuko", s: "Schuko", g: "A", be: 2, kind: "cut", screws: 4, cut: [{ t: "c", x: 35.6, y: 44.45, d: 40 }], acc: ["schuko"], fits: "Schuko-Dose" },
  durch: { n: "Durchführung", s: "Kabel", g: "A", be: 1, kind: "cut", screws: 4, cut: [{ t: "c", x: 17.8, y: 44.45, d: 12 }] }, modul: { n: "NL4", s: "NL4", g: "M", be: 6, kind: "mod", screws: 4, els: [{ t: "nl4", x: 17.8, y: 25, l: "NL4 1" }] },
};
const part = { id: "sys4", name: "SYSBOXX", layer: "racks", size: [482.6, 177, 80], docks: [], rails: [], origin: "bottom", source: "library", rack: { role: "sysboxx" } } as unknown as Part, B = (k: string, id = k) => blech(k, id, raw[k]);
const con = (type: string): Connector => ({ n: type, s: type, type, fit: "d" });

test("Bleche liegen nebeneinander, Leerbleche füllen den Rest", () => {
  const rows = [[B("zwei"), B("schuko")], [B("modul")]], f = frontOf(part, { rows });
  assert.deepEqual(rowsOf(part).length, 2); assert.equal(f.m.he, 4); assert.deepEqual(filler(rows[0]).map((x) => x.be), [6, 3]); assert.equal(used(rows[0]), 3);
  assert.deepEqual(f.m.cutouts.map((c) => [c.id, c.type, !!c.turn]), [["zwei:0", "d", true], ["zwei:1", "d", false], ["schuko:0", "rund", false]]);
  const s = f.m.cutouts[2]; assert.ok(Math.abs(s.x - (SIDE + BE + 35.6)) < 0.01); assert.equal(f.fixed[0].con, "nl4"); assert.ok(Math.abs(f.fixed[0].y - (ROW + 25)) < 0.01);
  assert.ok(Math.abs(f.plates.filter((q) => !q.r).reduce((n, q) => n + q.w, 0) - 12 * BE) < 1e-6);
});
test("Stecker nur in passende Löcher, zurück in die Bleche, Bleche verschieben", () => {
  assert.deepEqual([open(B("zwei")), open(B("schuko")), open(B("durch")), open(B("modul"))], [[0, 1], [0], [], []]);
  assert.ok(takes(B("schuko"), 0, con("schuko"))); assert.ok(!takes(B("schuko"), 0, con("xlr3f"))); assert.ok(takes(B("zwei"), 0, con("xlr3f")));
  const rows = [[B("zwei"), B("schuko")], [B("modul"), { ...B("modul", "m2") }]], m = frontOf(part, { rows }).m, next = takeOver(rows, m.cutouts.map((c) => (c.id === "zwei:1" ? { ...c, con: "xlr", name: "XLR", label: "Mic" } : c)));
  assert.deepEqual(next[0][0].plugs, [null, { con: "xlr", name: "XLR", label: "Mic" }]); assert.equal(next[0][1].plugs, undefined);
  assert.deepEqual(shiftPlate(next, "zwei", 1, 0)![0].map((b) => b.id), ["schuko", "zwei"]); assert.equal(shiftPlate(next, "zwei", -1, 0), null); assert.equal(shiftPlate(next, "zwei", 0, 1), null, "Reihe ist voll"); assert.equal(shiftPlate(next, "m2", 0, 1), null);
});
test("Übernahme aus der Rack-Manufaktur mit Kabel, dann Stückliste", () => {
  const amp = { ...build({ id: "x", name: "x", layer: "racks" }, { kind: "kasten", size: [482.6, 44, 200] }), id: "amp", source: "library" } as Part, parts = new Map([["sys4", part], ["amp", amp]]), key = (id: string) => ({ id, name: id });
  const keys = new Map([["sbx-housing:80:4", key("sys4")], ["dev:amp", key("amp")], ["sbx-extra:joint", key("sysboxx_joint")]]), cons = { types: {}, connectors: { xlr: con("xlr3f"), nl: con("nl4") } } as unknown as Connectors;
  const p: RackProject = { id: "s", v: 6, project: { name: "S" }, case: { type: "custom", he: 8, depth: 500 }, items: [{ kind: "sysboxx", id: "a", he: 4, depth: 80, pos: 0, rows: [[{ id: "p1", k: "zwei", slots: ["xlr", "blank"], labels: ["Mic"], mounts: ["r"] }, { id: "p2", k: "schuko", slots: ["nl"] }], []] }, { kind: "device", id: "d", dev: "amp", pos: 5 }], wires: [{ a: "x:a:p1:0", b: "d:d:r:0:0", len: 1 }] } as unknown as RackProject;
  const d = readPlan(JSON.stringify(fromRack(p, parts, keys, cons, undefined, undefined, { plates: raw }))), box = d.items.find((i) => i.part === "sys4")!, rows = box.face!.rows!;
  assert.deepEqual(rows.map((r) => r.map((b) => b.art)), [["zwei", "schuko"], []]); assert.deepEqual(rows[0][0].plugs, [{ con: "xlr", name: "xlr3f", label: "Mic", mount: "hinten" }, null]); assert.equal(rows[0][1].plugs, undefined);
  assert.equal(box.wires?.[0]?.own, `x:${rows[0][0].id}:0`); assert.match(d.notes!.join(" "), /dargestellt: 1 Stecker/);
  assert.deepEqual(goodsIn(rows), { plates: [{ id: "zwei", name: "2× D" }, { id: "schuko", name: "Schuko", note: "Stecker nicht enthalten, passend: Schuko-Dose" }, { id: "syfb26_l", name: "Leerblech 6 BE", note: "füllt freie Plätze" }, { id: "syfb23_l", name: "Leerblech 3 BE", note: "füllt freie Plätze" }, { id: "syfb2x_l", name: "Leerblech 12 BE", note: "füllt freie Plätze" }], joints: 1, strips: 2, screws: 36 });
  const l = lines(d.items, d.parts, { goods: new Map(), keys, cons }), n = (k: string) => l.find((x) => x.key === k)?.n; assert.deepEqual([n("sys4"), n("zwei"), n("con:xlr"), n("sysboxx_joint"), n("sysboxx_strip"), n("sysboxx_screw")], [1, 1, 1, 1, 2, 36]);
  assert.throws(() => readPlan(JSON.stringify({ ...d, items: d.items.map((i) => (i === box ? { ...i, face: { rows: [[{ ...rows[0][0], be: 13 }]] } } : i)) })));
});

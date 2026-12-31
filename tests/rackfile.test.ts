import assert from "node:assert/strict";
import test from "node:test";
import { entries } from "../src/core/catalog.ts";
import type { Article } from "../src/core/parts.ts";
import type { Connectors } from "../src/core/panel.ts";
import { readPlan, type Part, type Plan } from "../src/core/plan.ts";
import { cargo, number, onTray, rackProblems, slots, swapCase } from "../src/core/rack.ts";
import { fromRack, keyOf, rackKeys, rackProjects, stateOf, type RackProject } from "../src/core/rackfile.ts";

const art = (id: string, key: string, kind: string, rack: Article["rack"], more: Partial<Article> = {}): Article => ({ id, name: id, category: "rack/x", kind, rack, rackmanufaktur: { key }, ...more });
const A: Article[] = [
  art("case_a", "case:a", "case", { mount: "rack" }, { rackmanufaktur: { key: "case:a", extra: { rear: "std", rail: "rss", use: 500, railMin: 300, railMax: 450 } }, variants: [6, 8].map((units) => ({ units, dimensions: `600 × ${units * 45 + 30} × 700 mm`, usableDepth: 500 })) }),
  art("amp", "dev:amp", "device19", { mount: "rack", units: 2, depth: 300 }), art("mini", "dev:mini", "device", { mount: "half", width: 200, height: 40, depth: 100 }), art("tm", "dev:tm", "device", { mount: "x", fraction: 1 / 3, depth: 200 }),
  art("panel_d12tb", "panel:d12tb", "panel", { mount: "rack", units: 1 }, { category: "rack/anschlussfelder" }), art("vent1", "art:vent1", "panel", { mount: "rack", units: 1 }, { category: "rack/blenden" }),
  art("tray1", "art:tray1", "carrier", { mount: "rack", units: 1, depth: 375 }, { specs: { innerWidth: 440 } }), art("shelf_bmd_urs", "shelf:bmd_urs", "carrier", { mount: "rack", units: 1, depth: 260 }),
  art("drawer2", "art:drawer2", "drawer", { mount: "rack", units: 2, depth: 392 }), { ...art("cee", "con:cee", "connector", null), cutout: { cut: [{ t: "c", d: 54 }, { t: "h", d: 4 }] } },
];
const parts = new Map(A.flatMap(entries).flatMap((e) => (e.part ? [[e.id, e.part] as [string, Part]] : []))), keys = rackKeys(A);
const project = (items: RackProject["items"], more: Partial<RackProject> = {}): RackProject => ({ id: "p1", v: 6, updated: "2026-12-01T10:00:00Z", project: { name: "Funk" }, case: { type: "a", he: 8, depth: 500, rear: true, railRear: 420 }, items, ...more });
const read = (p: RackProject) => { const was = JSON.stringify(p), d = readPlan(JSON.stringify(fromRack(p, parts, keys))); assert.equal(JSON.stringify(p), was, "Vorlage unverändert"); return d; };
const list = (d: Plan) => slots(d.items[0], d.items, d.parts).map((s) => [s.part.id, s.side, number(s, d.parts[d.items[0].part].bay!.he)]);

test("Rack-Projekt: Gehäuse, Schiene, HE von oben, vorn und hinten", () => {
  const d = read(project([{ kind: "device", dev: "amp", pos: 1 }, { kind: "dpanel", variant: "d12tb", pos: 7, side: "rear", slots: ["xlr3f", "blank"], labels: ["Mic"] }, { kind: "drawer", he: 2, pos: 5, dw: "ah", foam: true }]));
  assert.deepEqual([d.level, d.kind, d.name, d.items[0].part, d.items[0].rail], ["baugruppe", "rack", "Funk", "case_a@8", 420]);
  assert.deepEqual(list(d), [["amp", "vorn", 2], ["drawer2", "vorn", 6], ["panel_d12tb", "hinten", 8]]);
  assert.deepEqual(rackProblems(d.items[0], d.items, d.parts).map((x) => x.text), []);
  assert.match(d.notes![0], /1 Stecker, 1 Beschriftung/);
});
test("Geräte auf Wannen: Abstand von links und vorn, gedreht, gestapelt, im Raster, auch hinten", () => {
  const d = read(project([{ kind: "shelf", shelf: "ah_1u", pos: 2, devs: [{ id: "u", dev: "mini", x: 10, z: 20 }, { id: "o", dev: "mini", x: 10, z: 20, on: "u" }, { dev: "mini", x: 300, z: 0, r: 90 }] }, { kind: "shelf", shelf: "bmd_urs", pos: 5, side: "rear", devs: [{ dev: "tm", x: 0 }, { dev: "tm", x: 4 }] }]));
  const [box, t1, a, b, c, t2, e, f] = d.items, near = (x: number, y: number) => assert.ok(Math.abs(x - y) < 0.06, `${x} statt ${y}`), front = 0;
  near(a.pos[0], -220 + 10 + 100); near(a.pos[2], front - 20 - 50); near(b.pos[1] - a.pos[1], 40); near(b.pos[0], a.pos[0]);
  near(c.pos[0], -220 + 300 + 50); near(c.pos[2], front - 100); near(c.rot[1], Math.SQRT1_2);
  assert.ok(onTray(a, t1, d.parts) && onTray(c, t1, d.parts) && onTray(e, t2, d.parts) && onTray(f, t2, d.parts));
  near(e.pos[0], 148.2); near(f.pos[0], -148.2); near(e.pos[2], -420 + 100);   // von hinten gesehen links
  assert.equal(cargo([box.id], d.items, d.parts).length, 7);   // auch das gestapelte Gerät
});
test("Frei im Gehäuse gestellt: fährt mit und bleibt beim Gehäusetausch auf dem Boden", () => {
  const d = read(project([{ kind: "loose", devs: [{ dev: "mini", x: 0, z: 50 }] }])), [box, dev] = d.items, y = dev.pos[1] - box.pos[1];
  assert.equal(y, 0); assert.deepEqual(cargo([box.id], d.items, d.parts).map((i) => i.id), [dev.id]);
  swapCase(box, parts.get("case_a@6")!, d.items, d.parts); assert.equal(Math.round((dev.pos[1] - box.pos[1]) * 100), 0);
});
test("Eigenes: Gehäuse, Steckerfeld, unbekanntes Gerät, freies Element", () => {
  const d = read(project([{ kind: "cpanel", he: 2, pos: 0, name: "Feld", cons: [{ k: "cee", x: 100, y: 44, label: "Strom" }, { k: "xlr", x: 200, y: 44 }] }, { kind: "device", devKey: "weg", name: "Altes Gerät", he: 1, pos: 2, depth: 200 }, { kind: "custom", name: "Fach", he: 1.5, pos: 3, depth: 120 }],
    { case: { type: "custom", he: 7, depth: 480, rear: false, name: "Tourcase" } }));
  const own = Object.values(d.parts), panel = own.find((p) => p.name === "Feld")!;
  assert.deepEqual([own[0].name, own[0].bay!.he, own[0].bay!.use, d.items[0].rail], ["Tourcase", 7, 480, 0]);
  assert.ok(panel.make?.kind === "blende"); assert.deepEqual(panel.make.cutouts.map((c) => [c.type, c.x, c.y, c.w, c.label]), [["rund", 100, 44, 54, "Strom"], ["d", 200, 44, 24, ""]]);
  assert.deepEqual(list(d).map((x) => x.slice(1)), [["vorn", 1], ["vorn", 3], ["vorn", 4]]);
  assert.ok(d.notes!.some((t) => /Altes Gerät/.test(t)));
  assert.ok(read(project([], { case: { type: "a", he: 7, depth: 500 } })).notes!.some((t) => /nicht mit 7 HE/.test(t)));
});
test("Alte Fassung: Liste ohne Positionen, Lücken und Wanne hinter der Blende", () => {
  const d = read(project([{ kind: "device", dev: "amp", he: 2 }, { kind: "gap", he: 1 }, { kind: "vent", he: 1, tray: { he: 1 } }], { v: 3 }));
  assert.deepEqual(list(d).sort(), [["amp", "vorn", 1], ["tray1", "vorn", 4], ["vent1", "vorn", 4]]);
});
test("Stecker, Texte und Beschriftungsstreifen kommen mit, wenn die Library die Stecker kennt", () => {
  const con = (n: string, more: object = {}) => ({ n, s: n, type: "xlr3f", fit: "d", ...more }), cons = { connectors: { xlr3f: con("XLR"), blank: con("Blindplatte", { type: "blank" }), usb: con("USB", { mount: "f" }), cee: con("CEE", { fit: "fp", fp: { w: 70, h: 70, cut: [{ t: "c", d: 54 }] } }) } } as unknown as Connectors;
  const holes = new Map(parts).set("panel_d12tb", { ...parts.get("panel_d12tb")!, model: { holes: [12, 1] } as Part["model"] }), p = project([
    { kind: "dpanel", variant: "d12tb", pos: 0, slots: ["xlr3f", "open", "weg", "usb", "blank"], labels: ["Mic", "", "Alt"], mounts: ["r", "r", "r", "r", "f"] }, { kind: "label", he: 1, pos: 1, cells: [["A", "1"], ["B"]], pitch: 40 },
    { kind: "cpanel", he: 2, pos: 2, name: "Feld", cons: [{ k: "cee", x: 100, y: 44, label: "Strom" }, { k: "weg", x: 200, y: 44 }], texts: [{ s: "FOH", x: 50, y: 10, h: 6, font: "gibtsnicht", b: true, al: "l" }, { s: " " }] }]), k = rackKeys([...A, art("strip", "art:label", "panel", { mount: "rack", units: 1 }, { category: "rack/blenden" })]);
  holes.set("strip", { ...parts.get("vent1")!, id: "strip", name: "Beschriftungsblende" });
  const d = readPlan(JSON.stringify(fromRack(p, holes, k, cons))), [, field, strip, own] = d.items, make = d.parts[own.part].make!;
  assert.deepEqual(field.face!.plugs!.slice(0, 5), [{ con: "xlr3f", name: "XLR", label: "Mic", mount: "hinten" }, null, null, { con: "usb", name: "USB" }, { con: "blank", name: "Blindplatte" }]);
  assert.deepEqual([strip.face!.strip!.cells, strip.face!.strip!.pitch], [[["A", "1"], ["B", ""]], 40]);
  assert.ok(make.kind === "blende"); assert.deepEqual(make.cutouts.map((c) => [c.type, c.con, c.label]), [["flansch", "cee", "Strom"], ["d", undefined, ""]]); assert.deepEqual(make.texts!.map((t) => [t.s, t.font, t.b, t.al]), [["FOH", "barlow", true, "l"]]);
  assert.match(d.notes![0], /2 Stecker, 1 Beschriftung/); assert.equal(stateOf(p, [d]).state, "da");
});
test("Dateien erkennen, Paket lesen, neuere Fassung finden", () => {
  const p = project([]), pack = JSON.stringify({ kind: "rack-manufaktur-projekte", projects: [p, null, { foo: 1 }] });
  assert.deepEqual([rackProjects(pack).length, rackProjects(JSON.stringify(p)).length, rackProjects("{"), rackProjects("null"), rackProjects(JSON.stringify(fromRack(p, parts, keys)))], [1, 1, [], [], []]);
  const doc = fromRack(p, parts, keys), later = { ...p, updated: "2026-12-05T10:00:00Z" };
  assert.deepEqual([stateOf(p, []).state, stateOf(p, [doc]).state, stateOf(later, [doc]).state, stateOf(later, [{ ...doc, updated: "2027-01-01T00:00:00Z" }]).state], ["neu", "mehr", "neuer", "beides"]);
  const { id, ...bare } = p; assert.equal(keyOf(bare), keyOf(structuredClone(bare))); assert.notEqual(keyOf(bare), keyOf({ ...bare, items: [{ kind: "brush" }] }));
  assert.throws(() => readPlan(JSON.stringify({ ...doc, imported: {} })), /Herkunft/);
});
test("Schublade: Schaumstoff, Einlage mit Mikrofonen, Geräte. Dazu Deckel", () => {
  const inlays = { funk: { inlay: { mic: "hh", pack: "bp", gear: [{ t: "handheld" }, { t: "handheld" }, { t: "bodypack" }, { t: "battery" }] } } };
  const p = project([{ kind: "drawer", id: "a", he: 2, pos: 0, dw: "ah", foam: true }, { kind: "drawer", id: "b", he: 2, pos: 2, dw: "ah", inlay: "funk", mics: ["hh2", ""], packs: [null], micBuy: [0], gearOff: ["battery"] }, { kind: "drawer", id: "c", he: 2, pos: 4, dw: "ah", devs: [{ id: "x", dev: "mini", x: 10, z: 20 }] }], { case: { type: "a", he: 8, depth: 500, rear: true, railRear: 420, lidF: true } });
  const d = readPlan(JSON.stringify(fromRack(p, parts, keys, null, undefined, inlays))), box = d.items.filter((i) => i.part === "drawer2");
  assert.deepEqual(d.items[0].lids, { vorn: true }); assert.equal(d.notes, undefined);
  assert.deepEqual(box.map((i) => i.drawer), [{ foam: true }, { inlay: "funk", mics: ["hh2", ""], packs: ["bp"], off: ["battery"] }, undefined]);
  const mini = d.items.find((i) => i.part === "mini")!; assert.ok(onTray(mini, box[2], d.parts)); assert.deepEqual(rackProblems(d.items[0], d.items, d.parts), []);
  assert.deepEqual(cargo([box[2].id], d.items, d.parts).map((i) => i.id), [mini.id]);
  assert.throws(() => readPlan(JSON.stringify({ ...d, items: d.items.map((i) => (i === box[0] ? { ...i, drawer: { foam: 1 } } : i)) })));
});

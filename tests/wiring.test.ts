import assert from "node:assert/strict";
import test from "node:test";
import { copies, insert, prune, template, update } from "../src/core/build.ts";
import { guide } from "../src/core/guide.ts";
import { build } from "../src/core/make.ts";
import type { Connector, Connectors } from "../src/core/panel.ts";
import { emptyPlan, readPlan, type Item, type Part, type Plan } from "../src/core/plan.ts";
import { seat } from "../src/core/rack.ts";
import { fromRack, stateOf, type Key, type RackProject } from "../src/core/rackfile.ts";
import { multiply } from "../src/core/twin.ts";
import { cableList, check, connect, csv, cut, lengthOf, ports, renumber, route, rows, validWires, wiresOf, type Kit, type Port, type Wiring } from "../src/core/wiring.ts";

const W: Wiring = {
  faces: { xlr3: { n: "XLR 3-pol", fam: "xlr" }, xlr5: { n: "XLR 5-pol", fam: "xlr" }, combo: { n: "Combo", mates: ["xlr", "jack63"] }, rj45: { n: "RJ45", fam: "rj45" }, ethercon: { n: "etherCON", fam: "rj45" }, iec_c14: { n: "C14", fam: "iec" }, iec: { n: "Kaltgeräte", fam: "iec", any: true }, powercon_true1: { n: "TRUE1", fam: "powercon" } },
  terminations: { solder: { n: "Lötanschluss" } },
  ioFaces: { xlr: { face: "xlr3", gender: "m" }, xlrf: { face: "xlr3", gender: "f" }, ethercon: { face: "ethercon", gender: "f" }, rj45: { face: "rj45", gender: "f" }, iec: { face: "iec" }, btn: { none: true } },
  cables: { kabel_xlr3: { n: "Mikrofonkabel", kind: "patch", a: { face: "xlr3", gender: "f" }, b: { face: "xlr3", gender: "m" }, lengths: [0.5, 1, 2] }, kabel_rj45: { n: "Patchkabel", kind: "patch", a: { face: "rj45", gender: "m" }, b: { face: "rj45", gender: "m" }, lengths: [0.5, 1, 2] }, meter_mic: { n: "Mikrofonleitung", kind: "bulk" }, meter_h07rnf: { n: "Gummileitung", kind: "bulk" } },
  plugs: { nc3m: { n: "XLR-Stecker", front: { face: "xlr3", gender: "m" } }, nc3f: { n: "XLR-Buchse", art: "NC3FXX", front: { face: "xlr3", gender: "f" } }, c13: { n: "C13", front: { face: "iec_c14", gender: "f" } } },
};
const con = (type: string, face: string, gender: "m" | "f", rear: object): Connector => ({ n: type, s: type, type, fit: "d", sides: { front: { face, gender }, rear } });
const C: Connectors = { types: {}, connectors: { xlr3f: con("xlr3f", "xlr3", "f", { term: "solder" }), true1: con("true1", "powercon_true1", "m", { term: "solder" }), rj45: con("rj45", "ethercon", "f", { face: "rj45", gender: "f" }), blank: { n: "", s: "", type: "blank", fit: "d" } } };
const K: Kit = { wiring: W, cons: C, io: (id) => (id === "amp" ? { rear: [{ type: "xlrf", count: 2, label: "In", dir: "in" }, { type: "xlr", count: 1, label: "Out", dir: "out" }, { type: "btn", count: 3 }, { type: "iec", count: 1, ports: [{ label: "Netz", face: "iec_c14", gender: "m" }] }, { type: "rj45", count: 1 }] } : undefined),
  view: (id) => (id === "amp" ? { hw: 440, r: [{ t: "xlrf", x: 20, y: 22 }, { t: "xlrf", x: 60, y: 22 }] } : undefined) };
const base = { layer: "racks" as const, docks: [], rails: [], origin: "bottom" as const, source: "library" as const };
const parts: Record<string, Part> = {
  box: build({ id: "box", name: "Gehäuse", layer: "racks" }, { kind: "gehaeuse", he: 6, w: 550, d: 600, pad: 30, use: 500, rear: "optional", free: true }),
  amp: { ...base, id: "amp", name: "Endstufe", size: [482.6, 88.1, 303] }, feld: { ...base, id: "feld", name: "Feld", size: [482.6, 43.65, 2], model: { holes: [12, 1] } },
};
const rack = (): Plan => {
  const p: Plan = { ...emptyPlan("Rack"), level: "baugruppe", kind: "rack", parts: structuredClone(parts) }, box: Item = { id: "c", part: "box", pos: [0, 30, 0], rot: [0, 0, 0, 1], rail: 450 }; p.items.push(box);
  p.items.push({ id: "a", part: "amp", ...seat(parts.amp, box, parts, "vorn", 3)! }, { id: "b", part: "amp", ...seat(parts.amp, box, parts, "vorn", 0)! }, { id: "f", part: "feld", ...seat(parts.feld, box, parts, "hinten", 3)!, face: { plugs: [{ con: "xlr3f", name: "NC3FD", label: "Mic" }, { con: "true1", name: "TRUE1" }, { con: "rj45", name: "NE8" }, { con: "blank", name: "Blind" }] } });
  return p;
};
const all = (p: Plan) => ports(p.items, p.parts, K), at = (l: Port[], k: string) => { const p = l.find((x) => x.key === k); assert.ok(p, k); return p; };

test("Anschlüsse: Lage aus der Ansicht, Seite, Platz und Bezeichnung", () => {
  const l = all(rack()), a = at(l, "a|r:0:0");
  assert.deepEqual(l.filter((p) => p.item === "a").map((p) => p.label), ["In · 1/2", "In · 2/2", "Out", "Netz", "RJ45"]);
  assert.deepEqual([a.n, a.where, a.owner, a.hidden], [[0, 0, -1], "HE 2, vorn", "Endstufe", true], "Steckerfeld hinten sitzt davor");
  assert.ok(Math.abs(a.at[0] - (241.3 - 21.3 - 20)) < 0.2 && Math.abs(a.at[2] + 300) < 0.2 && a.at[1] > 163 && a.at[1] < 252, "von hinten gesehen links ist im Raum rechts");
  assert.equal(at(l, "b|r:0:0").hidden, false);
  const m = l.filter((p) => p.item === "f"); assert.deepEqual(m.map((p) => p.port), ["p:0", "p:1", "p:2"]); assert.deepEqual(m[0].n, [0, 0, 1]); assert.match(m[0].label, /Loch 1 „Mic“/); assert.ok(m[0].at[0] > 200, "gedreht eingebaut");
});
test("Prüfung: Kabel, Lötstellen, Strom und Signal, zwei Eingänge", () => {
  const l = all(rack()), c = (x: string, y: string) => { const r = check(at(l, x), at(l, y), W); return [r.fit, r.cables[0]]; };
  assert.deepEqual(c("a|r:1:0", "b|r:0:0"), ["ok", "kabel_xlr3"]); assert.deepEqual(c("a|r:0:0", "b|r:0:0"), ["warn", undefined], "Buchse auf Buchse: kein Kabel, zwei Eingänge");
  assert.deepEqual(c("a|r:4:0", "f|p:2"), ["ok", "kabel_rj45"]); assert.deepEqual(c("a|r:0:0", "f|p:0"), ["make", undefined]); assert.deepEqual(c("a|r:0:0", "f|p:1"), ["bad", undefined]);
  assert.deepEqual(c("a|r:3:0", "f|p:1"), ["make", undefined]); assert.deepEqual(c("a|r:3:0", "a|r:4:0"), ["bad", undefined]); assert.deepEqual(c("f|p:0", "f|p:1"), ["bad", undefined]);
  assert.match(check(at(l, "a|r:0:0"), at(l, "f|p:0"), W).text, /Lötanschluss und XLR-Stecker/);
});
test("Verbinden: Nummer, Vorschlag, belegt nur einmal, Liste und Kabelliste", () => {
  const p = rack(), l = all(p), go = (x: string, y: string) => connect(at(l, x), at(l, y), p.items, W, `${x}${y}`);
  const w = go("a|r:1:0", "b|r:0:0")!; assert.deepEqual([w.nr, w.cable, w.name, w.to], [1, "kabel_xlr3", "Mikrofonkabel", "b"]); assert.equal(w.len, lengthOf("kabel_xlr3", at(l, "a|r:1:0"), at(l, "b|r:0:0"), W));
  assert.equal(go("a|r:1:0", "b|r:0:1"), null, "belegt"); assert.equal(go("a|r:3:0", "a|r:4:0"), null, "passt nicht");
  const own = go("f|p:0", "a|r:0:0")!; assert.deepEqual([own.nr, own.cable, own.name], [2, undefined, "Mikrofonleitung"]); assert.equal(own.len % 0.5, 0);
  own.label = "=1;2"; const r = rows(p.items, p.parts, K); assert.deepEqual(r.map((x) => [x.wire.nr, x.check?.fit, x.plugs]), [[1, "ok", []], [2, "make", ["XLR-Stecker"]]]);
  assert.deepEqual(cableList(p.items, r).map((x) => x.name), [`Mikrofonkabel, ${w.len.toLocaleString("de")} m`, "Mikrofonleitung", "XLR-Stecker"]);
  assert.match(csv(r), /^\ufeffNummer;Von.*\r\n1;Endstufe \(HE 2, vorn\);Out;/); assert.match(csv(r), /"'=1;2"/);
  const g = guide(p, p.items, C, r)!.phases.find((x) => x.name === "Verkabeln")!; assert.deepEqual(g.steps.map((s) => s.title), ["Kabel konfektionieren", "Kabel verlegen und beschriften"]); assert.match(g.steps[0].list![0], /Pin 1 Schirm/);
  assert.deepEqual(readPlan(JSON.stringify(p)).items, p.items); assert.equal(validWires([{ ...w, len: 0 }]), false); assert.throws(() => readPlan(JSON.stringify({ ...p, items: p.items.map((i) => ({ ...i, wires: [{}] })) })), /Verkabelung/);
  p.items.find((i) => i.id === "f")!.face!.plugs![0] = null; assert.equal(rows(p.items, p.parts, K)[1].a, undefined); assert.match(guide(p, p.items, C, rows(p.items, p.parts, K))!.problems.join(), /Kabel 2/);
  cut(p.items, new Set([own.id])); assert.equal(wiresOf(p.items).length, 1);
});
test("Weg: beginnt und endet am Anschluss, läuft an der Seitenwand, dreht sich mit dem Rack", () => {
  const p = rack(), l = all(p), way = route(at(l, "a|r:1:0"), at(l, "b|r:0:0"), p.items, p.parts, 1);
  assert.deepEqual([way[0], way.at(-1)], [at(l, "a|r:1:0").at, at(l, "b|r:0:0").at]); assert.ok(way.slice(2, 4).every((q) => Math.abs(q[0]) > 217 && Math.abs(q[0]) < 241));
  const t = Math.SQRT1_2; for (const i of p.items) { const [x, y, z] = i.pos, [a, b, c, d] = i.rot; i.pos = [z + 1000, y, -x]; i.rot = [t * a + t * c, t * b + t * d, t * c - t * a, t * d - t * b]; }
  const m = all(p), turned = route(at(m, "a|r:1:0"), at(m, "b|r:0:0"), p.items, p.parts, 1); way.forEach(([x, y, z], k) => [z + 1000, y, -x].forEach((v, j) => assert.ok(Math.abs(v - turned[k][j]) < 0.5, `${k}`)));
});
test("Kabel gehen mit: Baugruppe, Exemplare, Kopien, Vervielfältigung, Löschen", () => {
  const p = rack(), l = all(p); connect(at(l, "a|r:1:0"), at(l, "b|r:0:0"), p.items, W, "w1");
  const { doc } = template("T", "rack", p, p.items), ids = new Set(doc.items.map((i) => i.id)); assert.ok(ids.has(wiresOf(doc.items)[0].wire.to));
  const plan = emptyPlan(), one = insert(plan, doc, [0, 0, 0]), two = insert(plan, doc, [2000, 0, 0]); for (const s of [one, two]) assert.ok(s.some((i) => i.id === wiresOf(s)[0].wire.to));
  const next = structuredClone(doc); next.updated = "2999-01-01"; wiresOf(next.items)[0].wire.label = "neu"; update(plan, next); assert.deepEqual(wiresOf(plan.items).map((x) => x.wire.label), ["neu", "neu"]); assert.equal(rows(plan.items, plan.parts, K).filter((r) => r.a && r.b).length, 2);
  const made = multiply(plan, plan.items.filter((i) => one.some((o) => o.id === i.id)).map((i) => i.id), { mirror: false, at: [0, 0, 0], by: [0, 0, 1500] }); assert.ok("of" in made); assert.equal(rows(plan.items, plan.parts, K).filter((r) => r.a && r.b).length, 3);
  const c = copies(p.items.filter((i) => i.id === "a" || i.id === "b"), [0, 0, 0]); p.items.push(...c); let n = 0; renumber(p.items, () => `n${n++}`); assert.deepEqual(wiresOf(p.items).map((x) => [x.wire.nr, x.wire.id]), [[1, "w1"], [2, "n0"]]); assert.ok(c.some((i) => i.id === wiresOf(p.items)[1].wire.to));
  p.items = p.items.filter((i) => i.id !== "b"); prune(p); assert.equal(wiresOf(p.items).length, 1);
});
test("Rack-Projekt: Kabel zwischen Geräten und Steckerfeldern kommen mit", () => {
  const lib = new Map(Object.values(parts).map((x) => [x.id, x])), keys = new Map<string, Key>([["dev:amp", { id: "amp", name: "Endstufe" }], ["panel:d12tb", { id: "feld", name: "Feld" }]]);
  const p: RackProject = { id: "p", v: 6, updated: "2026-01-01", case: { type: "custom", he: 6, depth: 500, rear: true, railRear: 450 }, items: [{ id: "i1", kind: "device", dev: "amp", pos: 0 }, { id: "i2", kind: "dpanel", pos: 0, side: "rear", slots: ["xlr3f"] }, { id: "i3", kind: "cpanel", pos: 2, he: 1, cons: [{ id: "k1", k: "xlr3f", x: 100, y: 22 }] }],
    wires: [{ id: "x", a: "d:i1:r:1:0", b: "p:i2:0", cable: "kabel_xlr3", len: 1, label: "Out" }, { id: "y", a: "d:i1:r:0:0", b: "c:i3:k1", cable: "", len: 1.5 }, { id: "z", a: "d:i1:r:0:1", b: "x:i9:1:0" }] };
  const d = readPlan(JSON.stringify(fromRack(p, lib, keys, C, W.cables))), r = rows(d.items, d.parts, K);
  assert.deepEqual(r.map((x) => [x.wire.nr, !!x.a && !!x.b, x.wire.len, x.wire.name, x.wire.label]), [[1, true, 1, "Mikrofonkabel", "Out"], [2, true, 1.5, "Mikrofonleitung", undefined]]); assert.match(d.notes!.join(), /1 Kabel/);
  d.imported!.rev = 2; assert.equal(stateOf(p, [d]).state, "mehr"); assert.equal(stateOf({ ...p, wires: [] }, [d]).state, "da");
});

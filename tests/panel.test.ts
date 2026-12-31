import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import opentype from "opentype.js";
import { drillPdf, dxf, ears } from "../src/core/drill.ts";
import { Engraver } from "../src/core/engrave.ts";
import { boxes, component, freeSpot, FRONT, HE, holesOf, issues, partOf, socket, type Cutout, type Make } from "../src/core/make.ts";
import { align, fitsD, footprint, gridOf, newStrip, pitchOf, plugList, resize, stripTexts, validFace, type Connector, type Text } from "../src/core/panel.ts";
import { newId, readPlan, type Plan } from "../src/core/plan.ts";
import { deep } from "../src/core/rack.ts";

const xlr: Connector = { n: "XLR", s: "XLR", art: "Buchse A", type: "xlr3f", fit: "d" }, cee: Connector = { n: "CEE", s: "CEE", type: "cee32f", fit: "fp", fp: { w: 70, h: 70, cut: [{ t: "c", d: 58 }, { t: "h", x: -28, y: -28, d: 5.5 }] } }, jack: Connector = { n: "Klinke", s: "K", type: "jack", fit: "fp", fp: { w: 16, h: 16, cut: [{ t: "c", d: 9.5 }] } };
const plug = (id: string, k: string, c: Connector, x: number, y: number): Cutout => ({ id, label: "", ...socket(k, c), x, y }), text = (o: Partial<Text> = {}): Text => ({ id: "t", s: "OUT 1", x: 240, y: 10, h: 5, font: "barlow", ...o });
type Blende = Extract<Make, { kind: "blende" }>;
const panel = (cutouts: Cutout[], he = 2, texts?: Text[]): Blende => ({ kind: "blende", he, thick: 2, cutouts, ...(texts ? { texts } : {}) });

test("Stecker: Lochbild, Platz auf der Blende, fertige D-Löcher", () => {
  assert.equal(holesOf(plug("a", "xlr", xlr, 100, 22)).length, 3); assert.deepEqual(holesOf(plug("a", "cee", cee, 100, 44)), cee.fp!.cut); assert.deepEqual([footprint(xlr).h, footprint(cee).w], [31, 70]);
  assert.deepEqual([xlr, cee, jack].map(fitsD), [true, false, true]);
  assert.deepEqual(issues(panel([plug("a", "cee", cee, 100, 44.45), plug("b", "xlr", xlr, 160, 44.45)])), []);
  assert.match(issues(panel([plug("a", "cee", cee, 100, 22)], 1))[0].text, /mindestens 2 HE/); assert.deepEqual(issues(panel([plug("a", "cee", cee, 100, 44), plug("b", "xlr", xlr, 130, 44)]))[0].ids, ["a", "b"]);
  const m = panel([plug("a", "cee", cee, 70, 44.45)]), [x] = freeSpot(m, { id: "n", label: "", ...socket("cee", cee) }); assert.ok(x > 140 && x < 160);
  assert.match(issues(panel([plug("a", "xlr", xlr, 240, 22)], 1, [text({ y: 22 })]))[0].text, /liegt unter „Buchse A/);
});

test("Fertige Steckerfelder: Raster, Bestückung, Tiefe im Rack", () => {
  const g = gridOf([12, 2]); assert.equal(g.length, 24); assert.ok(Math.abs(g[1].x - g[0].x - pitchOf(12)) < 0.02); assert.equal(g[12].y, HE * 1.5); assert.ok(Math.abs(g[0].x + g[11].x - FRONT) < 0.02);
  const c = component("Feld", "rack", "racks", panel([plug("a", "xlr", xlr, 100, 22)], 1)); assert.equal(deep(partOf(c)), 80); assert.equal(deep(partOf(component("Leer", "rack", "racks", panel([], 1)))), 0);
  assert.deepEqual(plugList([...c.items, { id: newId(), part: "x", pos: [0, 0, 0], rot: [0, 0, 0, 1], face: { plugs: [{ con: "xlr", name: "Buchse A" }, null] } }], c.parts), [{ name: "Buchse A", count: 2 }]);
  assert.ok(validFace({ plugs: [null, { con: "a", name: "b", mount: "hinten" }], strip: newStrip() })); assert.ok(!validFace({ plugs: [{ con: 1 } as never] })); assert.ok(!validFace({ strip: { ...newStrip(), cells: [] } }));
  const bad: Plan = structuredClone(c); bad.items[0].face = { plugs: "x" as never }; assert.throws(() => readPlan(JSON.stringify(bad)), /Steckerfeld/); assert.doesNotThrow(() => readPlan(JSON.stringify(c)));
  const holes = structuredClone(c); (partOf(holes).make as Blende).cutouts.push({ id: "f", type: "flansch", x: 1, y: 1, w: 20, h: 20, label: "" }); assert.throws(() => readPlan(JSON.stringify(holes)), /eigene Komponente/);
});

test("Hilfslinien: Nachbar, Mitte, Spiegelung, gleiche Abstände, Raster", () => {
  const o = { guides: true, grid: 0, from: "mitte" as const, reach: 3 }, box = (x: number, y = 22) => ({ x, y, w: 26, h: 31 }), H = HE;
  assert.equal(align(box(101, 24), [box(100, 23)], H, o).y, 23); assert.equal(align(box(240.5), [], H, o).x, FRONT / 2);
  const s = align(box(381), [box(100)], H, o); assert.equal(s.x, 382.6); assert.ok(s.guides.some((g) => g.kind === "spiegel"));
  const e = align(box(191), [box(100), box(146)], H, o); assert.equal(e.x, 192); assert.deepEqual(e.guides.filter((g) => g.kind === "abstand").map((g) => g.text), ["20", "20"]);
  assert.equal(align(box(128), [box(100), box(160)], H, o).x, 130);
  assert.deepEqual([align(box(61.3, 13.2), [], H, { ...o, guides: false }).x, align(box(61.3, 13.2), [], H, { ...o, guides: false, grid: 5, from: "ecke" }).x], [61.5, 60]);
});

test("Texte als Umriss: Höhe der Großbuchstaben, Ausrichtung, Streifen", () => {
  const e = new Engraver(), file = readFileSync(new URL("../public/assets/gravur/barlow-400.woff", import.meta.url)); assert.deepEqual(e.missing([text(), text({ b: true })]), ["barlow-400", "barlow-700"]); assert.equal(e.of(text()), null);
  e.add("barlow-400", opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.length)));
  const h = e.of(text({ s: "H" }))!, ys = h.lines.flat().map((p) => p[1]); assert.ok(Math.abs(Math.max(...ys) - Math.min(...ys) - 5) < 0.01); assert.ok(Math.abs(Math.max(...h.lines.flat().map((p) => p[0])) - h.w / 2) < 0.01); assert.equal(e.of(text({ s: "O" }))!.lines.length, 2);
  assert.ok(e.size(text({ s: "A\nB" }))[1] > 12); const m = panel([], 1, [text()]), b = boxes(m, e.size).get("t")!; assert.ok(b.w > 10 && b.w < 25);
  const s = newStrip(2, 1); s.cells = [["Kurz"], ["Ein sehr langer Text für ein einziges Feld".repeat(8)]]; const [a, l] = stripTexts(s, HE / 2); assert.ok(l.h < a.h); assert.deepEqual(resize(s, 3, 2).cells[0], ["Kurz", ""]);

  const cut = [{ text: text(), shape: e.of(text())! }], full = panel([plug("a", "cee", cee, 100, 44.45), { id: "r", type: "eckig", x: 200, y: 30, w: 40, h: 20, label: "" }]), d = dxf(full, cut).split("\r\n"), pairs = Array.from({ length: d.length >> 1 }, (_, i) => [d[2 * i], d[2 * i + 1]]);
  assert.deepEqual(pairs.at(-1), ["0", "EOF"]); assert.ok(pairs.every(([c]) => /^\d+$/.test(c))); const n = (type: string, layer: string) => pairs.filter((p, i) => p[0] === "0" && p[1] === type && pairs[i + 1][1] === layer).length;
  assert.deepEqual([n("CIRCLE", "CUT"), n("POLYLINE", "CUT"), n("POLYLINE", "PANEL"), n("POLYLINE", "ENGRAVE")], [2, 1, 1 + ears(2).length, cut[0].shape.lines.length]);
  const k = pairs.findIndex((p) => p[1] === "CIRCLE"); assert.deepEqual(pairs.slice(k + 2, k + 4), [["10", "100"], ["20", "44.45"]]); assert.ok(!dxf(full, cut, true).includes("CUT"));

  const pdf = drillPdf(full, "Feld (1) „ä“", cut), box = /MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf)!; assert.ok(Math.abs(+box[1] / (72 / 25.4) - FRONT - 24) < 0.01); assert.ok([...pdf].every((c) => c.charCodeAt(0) < 256)); assert.ok(pdf.includes("Feld \\(1\\)"));
  const at = +/startxref\n(\d+)/.exec(pdf)![1]; assert.ok(pdf.startsWith("xref", at)); [...pdf.slice(at).matchAll(/(\d{10}) 00000 n/g)].forEach((m, i) => assert.ok(pdf.startsWith(`${i + 1} 0 obj`, +m[1]))); const len = +/Length (\d+)/.exec(pdf)![1], s0 = pdf.indexOf("stream\n") + 7; assert.ok(pdf.startsWith("\nendstream", s0 + len));
});

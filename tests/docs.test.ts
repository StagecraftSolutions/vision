import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compose, fill, source } from "../src/core/docs.ts";
import { drop, resize, rowsOf, validDocs, widthOf, type Block } from "../src/core/docmodel.ts";
import { fromTemplate, TEMPLATES } from "../src/core/doctemplates.ts";
import { bytes } from "../src/core/drill.ts";
import { pdf, textWidth, wrap } from "../src/core/paper.ts";
import { autoPatch, fixtures, patchRow } from "../src/core/patch.ts";
import { grouped, sift } from "../src/core/patchgroups.ts";
import { readPlan, type Plan } from "../src/core/plan.ts";
import { runs } from "../src/core/runs.ts";

const stage = () => readPlan(readFileSync(new URL("../public/vorlagen/buehne_l.json", import.meta.url), "utf8"));
const patched = () => { const p = stage(); autoPatch(p.items, p.parts, new Map(Object.keys(p.parts).map((id) => [id, [{ name: "Basic", n: 20 }]]))); return p; };
const words = (p: Plan, id: string) => { const s = source(p); return compose(fromTemplate(TEMPLATES.find((t) => t.id === id)!, s), s).sheets.flatMap((x) => x.ops.flatMap((o) => (o.t === "text" ? [o.s] : []))).join(" "); };

test("Trassen entstehen aus verbundenen Traversen, jede Lampe gehört zu einer", () => {
  const p = patched(), r = runs(p.items, p.parts), names = r.list.map((x) => x.name), list = fixtures(p.items, p.parts);
  for (const n of ["Front-Traverse", "Mittel-Traverse", "Back-Traverse", "Seite links", "Seite rechts"]) assert.ok(names.includes(n), n);
  const g = grouped(list, "trasse", r); assert.equal(g.reduce((s, x) => s + x.list.length, 0), list.length); assert.ok(g.length >= 3);
  const front = r.list.find((x) => x.name === "Front-Traverse")!; assert.ok(sift(list, { run: front.id }, r).length > 0); assert.equal(runs(p.items, p.parts, { [front.id]: "Vorne" }).list.find((x) => x.id === front.id)!.name, "Vorne");
});
test("Mehrere Geräte bekommen fortlaufende Nummern und Adressen, auch ins nächste Universum", () => {
  const p = patched(), l = fixtures(p.items, p.parts).slice(0, 3); patchRow(l, { no: 101, u: 4, a: 480 });
  assert.deepEqual(l.map((f) => [f.item.patch!.no, f.item.patch!.u, f.item.patch!.a]), [[101, 4, 480], [102, 5, 1], [103, 5, 21]]);
});
test("Bausteine lassen sich nebeneinander setzen und in der Breite ändern", () => {
  const b: Block[] = [{ type: "title" }, { type: "text" }, { type: "logo" }], side = drop(b, 2, 0, "right"); assert.deepEqual(rowsOf(side).map((r) => r.length), [2, 1]); assert.equal(side.length, 3);
  const at = side.findIndex((x) => x.type === "logo"), wide = resize(side, at, 30); assert.equal(widthOf(wide, at), 30); assert.ok(rowsOf(wide)[0].reduce((s, c) => s + c.width, 0) <= 100.5); assert.deepEqual(rowsOf(drop(side, at, side.findIndex((x) => x.type === "text"), "bottom")).map((r) => r.length), [1, 1, 1]);
});
test("Jede Vorlage ergibt Seiten ohne offene Variablen und ein lesbares PDF", () => {
  const p = patched(); p.about = { client: "Muster (Test) GmbH", text: "Aufbau am **Vortag**" }; const s = source(p); p.docs = TEMPLATES.map((t, i) => ({ ...fromTemplate(t, s), id: `d${i}` })); assert.ok(validDocs(p.docs)); assert.doesNotThrow(() => readPlan(JSON.stringify(p)));
  for (const d of p.docs) { const c = compose(d, s), text = c.sheets.flatMap((x) => x.ops.flatMap((o) => (o.t === "text" ? [o.s] : []))).join(" "); assert.ok(c.sheets.length, d.name); assert.doesNotMatch(text, /\{[A-Za-zÄÖÜäöü ]+\}/, d.name); const b = bytes(pdf(c.sheets, new Map(), d.name)), t = Buffer.from(b).toString("latin1"); assert.ok(t.startsWith("%PDF-1.") && t.trimEnd().endsWith("%%EOF"), d.name); const x = +t.match(/startxref\s+(\d+)/)![1]; assert.equal(t.slice(x, x + 4), "xref", "Verweistabelle stimmt"); }
});
test("Patchplan nennt Trassen und Adressen, Line-Array-Blatt Winkel und Boden", () => {
  assert.match(words(patched(), "patch"), /Front-Traverse/); const p = patched(); p.listen = { from: 5, to: 40, ear: 1.7, floor: [[0, 0], [12, 0], [40, 5]] }; const t = words(p, "line-array"); assert.match(t, /Loch \d+/); assert.match(t, /10,1°/);
});
test("Variablen, auch verschachtelt, unbekannte bleiben stehen", () => {
  const v = new Map([["ort", "Halle"], ["text", "In {Ort}"]]); assert.equal(fill("{Text}, { ort }, {x}", v), "In Halle, Halle, {x}");
});
test("Umbruch hält die Breite ein, auch bei langen Wörtern", () => { for (const r of wrap("Ein **fetter** Satz mit Donaudampfschifffahrtsgesellschaftskapitänsmütze", 30, 10)) assert.ok(r.w <= 30.01); assert.ok(textWidth("A", 10, true) >= textWidth("A", 10)); });

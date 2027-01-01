import assert from "node:assert/strict";
import test from "node:test";
import { build, validMake } from "../src/core/make.ts";
import { casesOf, fromArticle, type Article } from "../src/core/parts.ts";
import { emptyPlan, readPlan, type Item, type Part, type Vec3 } from "../src/core/plan.ts";
import { berthAt, cargo, closeGaps, HE, nextSlot, number, onTray, placeAt, places, plainId, rackProblems, railOf, replace, room, seat, setRail, shorten, slotOf, slots, swapCase, trayPlace, units, withDolly } from "../src/core/rack.ts";
import { connected, findSnap } from "../src/core/snap.ts";

const caseArticle = (rear: string, rail = "steel"): Article => ({ id: `case_${rear}`, name: "Case", category: "rack/cases", kind: "case", rack: { mount: "rack" }, rackmanufaktur: { extra: { rear, rail, use: 500, railMin: 300, railMax: 450 } }, variants: [{ units: 4, partNumber: "C 4", dimensions: "600 × ca. 300 × 700 mm (mit Rollen)" }, { units: 8, partNumber: "C 8", dimensions: "600 × 478 × 700 mm" }] });
const art = (id: string, kind: string, u: number, depth: number | null, more: Partial<Article> = {}) => fromArticle({ id, name: id, category: "rack/geraete", kind, rack: { mount: "rack", units: u, depth }, ...more })!;
const C = casesOf(caseArticle("std"))[0].part, OPT = casesOf(caseArticle("opt", "alu"))[0].part;
const P: Record<string, Part> = Object.fromEntries([C, OPT, art("amp", "device19", 2, 303), art("lang", "device19", 1, 480), art("kurz", "device19", 1, 203), art("blende", "panel", 1, null, { category: "rack/blenden" }), art("wanne", "carrier", 1, 375, { specs: { innerWidth: 440 } }),
  fromArticle({ id: "mini", name: "Mini", category: "video", kind: "device", rack: { mount: "half", width: 200, height: 40, depth: 200 } })!].map((p) => [p.id, p]));
const at = (id: string, part: string, pos: Vec3 = [0, 0, 0]): Item => ({ id, part, pos, rot: [0, 0, 0, 1] });
/** Gehäuse gedreht und versetzt, damit nichts nur im Ursprung stimmt */
const box = (part = C.id): Item => ({ id: "c", part, pos: [1000, 200, -500], rot: [0, 0.7071068, 0, 0.7071068] });
const put = (id: string, part: string, c: Item, side: "vorn" | "hinten", u: number): Item => ({ ...at(id, part), ...seat(P[part], c, P, side, u)! });
const has = (c: Item, items: Item[], re: RegExp) => rackProblems(c, [c, ...items], P).filter((x) => re.test(x.text)).length;

test("Gehäuse: jede Bauhöhe ist ein Teil mit Artikelnummer", () => {
  const list = casesOf(caseArticle("std"));
  assert.deepEqual(list.map((x) => [x.part.id, x.no, x.part.bay!.he, x.part.size]), [["case_std@4", "C 4", 4, [600, 300, 700]], ["case_std@8", "C 8", 8, [600, 478, 700]]]);
  assert.deepEqual([C.bay!.rear, C.bay!.free, OPT.bay!.rear, OPT.bay!.free], ["serie", undefined, "optional", true]);
  assert.deepEqual([units(P.amp), units(P.blende), units(P.mini), units(C)], [2, 1, null, null]);
  assert.deepEqual([railOf(at("c", C.id), C.bay!), railOf(at("c", OPT.id), OPT.bay!), railOf({ ...at("c", C.id), rail: 0 }, C.bay!), railOf({ ...at("c", OPT.id), rail: 400 }, OPT.bay!)], [450, null, null, 400]);
});
test("Platz im Raster: von oben gefüllt, vorn und hinten getrennt, Lage gilt als Platz", () => {
  const c = box(), items: Item[] = [c];
  for (const p of ["amp", "kurz", "kurz"]) items.push({ ...at(p + items.length, p), ...nextSlot(P[p], c, items, P)! });
  assert.deepEqual(slots(c, items, P).map((s) => [s.item.id, s.side, s.u, number(s, 4)]), [["amp1", "vorn", 2, 1], ["kurz2", "vorn", 1, 3], ["kurz3", "vorn", 0, 4]]);
  assert.equal(nextSlot(P.kurz, c, items, P), null);
  const rear = { ...at("r", "blende"), ...nextSlot(P.blende, c, items, P, "hinten")! }; items.push(rear);
  assert.deepEqual([slotOf(rear, items, P)!.side, slotOf(rear, items, P)!.u], ["hinten", 3]);
  assert.deepEqual(room(c, items, P), { vorn: 0, hinten: 3 });
  assert.deepEqual(rackProblems(c, items, P), []);
  assert.equal(connected("c", items, P).size, 5);
  assert.equal(slotOf({ ...rear, pos: [rear.pos[0], rear.pos[1], rear.pos[2] + 10] }, items, P), null);
});
test("Von selbst kommt ein Teil dorthin, wo auch zur Gegenseite Platz ist", () => {
  const c = box(), amp = put("a", "amp", c, "vorn", 2), items = [c, amp];
  assert.equal(slotOf({ ...at("k", "kurz"), ...nextSlot(P.kurz, c, items, P, "hinten")! }, items, P)!.u, 1);
  assert.equal(slotOf({ ...at("b", "blende"), ...nextSlot(P.blende, c, [c, put("w", "wanne", c, "vorn", 3)], P)! }, items, P)!.u, 2);
});
test("Einbaufehler werden gemeldet", () => {
  const c = box();
  assert.equal(has(c, [put("a", "amp", c, "vorn", 1), put("b", "kurz", c, "vorn", 2)], /dieselben HE/), 1);
  assert.equal(has(c, [put("a", "amp", c, "vorn", 1), put("b", "kurz", c, "hinten", 2)], /es fehlen 50 mm/), 1);
  assert.equal(has(c, [put("a", "kurz", c, "vorn", 1), put("b", "kurz", c, "hinten", 1)], /./), 0);
  assert.equal(has(c, [put("a", "amp", c, "vorn", 3)], /über die 4 HE/), 1);
  assert.equal(has(c, [put("a", "kurz", c, "vorn", 1.3)], /Lochraster/), 1);
  const free = box(OPT.id); assert.equal(has(free, [put("a", "kurz", free, "vorn", 1.3)], /Lochraster/), 0);
  assert.equal(has(c, [put("a", "lang", c, "hinten", 0)], /vordere Schiene/), 1);
  assert.equal(has({ ...c, rail: 200 }, [], /300 bis 450/), 1);
  const rear = put("a", "kurz", c, "hinten", 1); assert.equal(has({ ...c, rail: 0 }, [rear], /keine hintere Schiene/), 1);
});
test("Hintere Schiene verstellen nimmt mit, was hinten sitzt", () => {
  const c = box(), r = put("r", "wanne", c, "hinten", 1), f = put("f", "kurz", c, "vorn", 1), before = f.pos, items = [c, r, f];
  const m = { ...at("m", "mini"), ...trayPlace({ ...at("m", "mini"), rot: r.rot }, r, items, P, 0)! }; items.push(m);
  const gap = m.pos.map((x, k) => x - r.pos[k]);
  setRail(c, 350, items, P);
  assert.deepEqual([slotOf(r, items, P)!.side, slotOf(r, items, P)!.u, f.pos], ["hinten", 1, before]);
  assert.ok(m.pos.every((x, k) => Math.abs(x - r.pos[k] - gap[k]) < 0.05));
});
test("Wanne: Geräte nebeneinander, Blende davor, alles geht mit dem Gehäuse", () => {
  const c = box(), t = put("t", "wanne", c, "vorn", 1), items = [c, t];
  for (const id of ["m1", "m2"]) items.push({ ...at(id, "mini"), ...trayPlace({ ...at(id, "mini"), rot: c.rot }, t, items, P, -200)! });
  assert.ok(items.slice(2).every((i) => onTray(i, t, P)));
  assert.equal(trayPlace({ ...at("m3", "mini"), rot: c.rot }, t, items, P, 0), null);
  assert.deepEqual(rackProblems(c, [...items, put("b", "blende", c, "vorn", 1)], P), []);
  assert.deepEqual(cargo(["c"], items, P).map((i) => i.id).sort(), ["m1", "m2", "t"]);
  assert.deepEqual(cargo(["t"], items, P).map((i) => i.id), ["m1", "m2"]);
  const over = { ...items[2], id: "x", pos: items[3].pos }; assert.equal(has(c, [...items.slice(1), over], /überlappen/), 1);
});
test("Ziehen rastet auf freie halbe HE ein, von hinten gesehen hinten", () => {
  const c = at("c", C.id), taken = put("a", "amp", c, "vorn", 2), fixed = [c, taken], z = 3 - 203 / 2;
  const drag = (y: number, x = 30) => at("m", "kurz", [x, y, z + 20]);
  const s = findSnap([drag(HE + 8)], fixed, P, { reach: 200 })!;
  assert.deepEqual([s.to, slotOf({ ...drag(0), ...s.poses.get("m")! }, [...fixed], P)!.u], ["c", 1]);
  assert.equal(slotOf({ ...drag(0), ...findSnap([drag(3 * HE)], fixed, P, { reach: 200 })!.poses.get("m")! }, fixed, P)!.u, 1);
  const back = findSnap([drag(3 * HE)], fixed, P, { reach: 900, view: [0, 0, 1] })!;
  const slot = slotOf({ ...drag(0), ...back.poses.get("m")! }, fixed, P)!; assert.deepEqual([slot.side, slot.u], ["hinten", 3]);
  assert.equal(findSnap([drag(0, 900)], fixed, P, { reach: 200 }), null);
  assert.equal(places(drag(0), c, fixed, P, "vorn").length, 3);
});
test("Eigenes Gehäuse und Schutz vor kaputten Angaben", () => {
  const make = { kind: "gehaeuse" as const, he: 6, w: 600, d: 700, pad: 40, use: 550, rear: "optional" as const, free: true };
  const p = build({ id: "e", name: "Eigenes", layer: "racks" }, make);
  assert.deepEqual([p.bay, p.size, p.box], [{ he: 6, use: 550, rear: "optional", free: true }, [600, 346.7, 700], { min: [-300, -40, -625], max: [300, 306.7, 75] }]);
  assert.ok(validMake(make) && !validMake({ ...make, he: 0 }) && !validMake({ ...make, rear: "x" as "serie" }));
  const plan = { ...emptyPlan(), parts: { [C.id]: C }, items: [at("c", C.id)] };
  assert.equal(readPlan(JSON.stringify(plan)).items.length, 1);
  assert.throws(() => readPlan(JSON.stringify({ ...plan, parts: { [C.id]: { ...C, bay: { he: "4" } } } })), /Rackgehäuse/);
  assert.throws(() => readPlan(JSON.stringify({ ...plan, items: [{ ...at("c", C.id), rail: "x" }] })));
});
test("Rollenbrett: höher auf dem Boden, Schiene und Einbauten bleiben", () => {
  const body = { w: 552, d: 500, front: 40, pad: 8, dolly: { w: 528, d: 495, h: 150, wheel: 100 } } as unknown as NonNullable<Part["bay"]>["body"];
  const c = { id: "m@6", name: "Modul, 6 HE", layer: "racks", size: [552, 300, 500], docks: [], rails: [], origin: "bottom", source: "library", box: { min: [-276, -12, -460], max: [276, 280, 40] }, bay: { he: 6, use: 400, rear: "optional", lids: true, body } } as unknown as Part, d = withDolly(c);
  assert.equal(d.id, "m@6+rb"); assert.equal(d.box!.min[1], -162); assert.equal(withDolly(d), d);
  const box = { id: "c", part: c.id, pos: [0, 12, 0], rot: [0, 0, 0, 1], rail: 333, lids: { vorn: true } } as Item, parts = { [c.id]: c };
  swapCase(box, d, [box], parts); assert.deepEqual([box.pos[1], box.rail, box.lids], [162, 333, { vorn: true }]);
  swapCase(box, c, [box], parts); assert.deepEqual([box.pos[1], box.rail], [12, 333]);
});
test("Wanne kürzen und Lücken schließen", () => {
  const full = art("tray1", "carrier", 1, 375), cut = shorten(full, 300), parts: Record<string, Part> = { ...P, tray1: full, [cut.id]: cut }; assert.deepEqual([cut.id, cut.size[2]], ["tray1+t300", 300]); assert.equal(shorten(full, 400), full); assert.equal(shorten(P.amp, 100), P.amp); assert.equal(plainId(cut.id), "tray1");
  const c = box(), add = (id: string, part: string, u: number): Item => ({ id, part, ...seat(parts[part], c, parts, "vorn", u)! }), t = add("t", "tray1", 2), items = [c, add("a", "amp", 4), t, add("b", "blende", 2), add("k", "kurz", 0)];
  replace(slotOf(t, items, parts)!, cut, parts); assert.equal(t.part, "tray1+t300"); assert.equal(slotOf(t, items, parts)?.u, 2, "vorn weiter bündig");
  const he = parts[c.part].bay!.he; closeGaps(c, "vorn", items, parts); assert.deepEqual(slots(c, items, parts).map((s) => [s.item.id, he - s.u - s.he]).sort(), [["a", 0], ["b", 2], ["k", 3], ["t", 2]]);
});
test("HE unter dem Zeiger: freie HE, halber Rest, ganzes Teil, und einbauen genau dort", () => {
  const c = box(), strip = { ...P.blende, id: "halb", size: [482.6, 21.4, 1.5] } as Part, parts: Record<string, Part> = { ...P, halb: strip }, add = (id: string, part: string, u: number): Item => ({ id, part, ...seat(parts[part], c, parts, "vorn", u)! }), at = (items: Item[], he: number, side: "vorn" | "hinten" = "vorn") => { const b = berthAt(c, items, parts, side, he * HE); return b && [b.u, b.he, b.taken?.item.id ?? ""]; };
  const items = [c, add("h", "halb", 3.5), add("a", "amp", 0)];
  assert.deepEqual([at(items, 3.7), at(items, 3.2), at(items, 2.5), at(items, 1.9), at(items, 1.9, "hinten"), at(items, 4.1), at(items, -0.1)], [[3.5, 0.5, "h"], [3, 0.5, ""], [2, 1, ""], [0, 2, "a"], [1, 1, ""], null, null]);
  const into = (part: string, list: Item[], he: number) => { const p = placeAt(parts[part], c, list, parts, berthAt(c, list, parts, "vorn", he * HE)!); return p && slotOf({ id: "n", part, ...p }, [c], parts)!.u; };
  assert.equal(into("amp", [c], 3.5), 2, "Oberkante an der gewählten HE"); assert.equal(into("amp", [c], 0.5), 0, "ganz unten rückt es hoch"); assert.equal(into("kurz", items, 2.5), 2); assert.equal(into("halb", items, 2.5), 2.5, "oben in der HE"); assert.equal(into("halb", items, 3.2), 3); assert.equal(into("amp", items, 2.5), null, "nur 1,5 HE frei");
});

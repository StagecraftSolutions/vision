// Stückliste, eigene Angaben, Bestelltexte und Streifen als PDF.
import assert from "node:assert/strict";
import { test } from "node:test";
import { splitStrip, stripPdf } from "../src/core/drill.ts";
import { byShop, lines, mergeOwn, orderCsv, orderText, readPrice, requestText, setOwn, shopOf, total, validBuy, validExtras, type Goods } from "../src/core/order.ts";
import { newStrip, type Connectors } from "../src/core/panel.ts";
import { build } from "../src/core/make.ts";
import { goodsOf, type Article } from "../src/core/parts.ts";
import { emptyPlan, newId, readPlan, type Item, type Part } from "../src/core/plan.ts";
import { fromRack } from "../src/core/rackfile.ts";
import type { Row } from "../src/core/wiring.ts";

const at = (part: string, more: Partial<Item> = {}): Item => ({ id: newId(), part, pos: [0, 0, 0], rot: [0, 0, 0, 1], ...more });
const part = (id: string, more: Partial<Part> = {}): Part => ({ id, name: `Teil ${id}`, layer: "racks", size: [482, 44, 100], docks: [], rails: [], origin: "bottom", source: "library", ...more });
const G = (id: string, more: Partial<Goods> = {}): [string, Goods] => [id, { id, name: `Artikel ${id}`, ...more }];
const cons = { types: {}, connectors: { xlr: { n: "XLR", fit: "d" }, klinke: { n: "Klinke", fit: "fp" }, blank: { n: "Blind", fit: "d" } } } as unknown as Connectors;
const key = (id: string) => ({ id, name: id });
const stock = {
  goods: new Map([G("feld", { no: "Adam Hall 1", maker: "Adam Hall", price: 10 }), G("blende1", { price: 5, note: "Thomann" }), G("xlr", { price: 2 }), G("klinke"), G("blindplatte", { price: 1 }), G("m3", { pack: 48, price: 9, maker: "Thon" }), G("kabel"), G("meter"), G("schraube", { price: 3 })]),
  keys: new Map([["art:blank1", key("blende1")], ["art:m3", key("m3")], ["con:xlr", key("xlr")], ["con:klinke", key("klinke")], ["con:blank", key("blindplatte")], ["panel:d2", key("feld")], ["acc:s", key("schraube")]]), cons,
};
const blende = build({ id: "eigen_1", name: "Meine Blende", layer: "racks" }, { kind: "blende", he: 1, thick: 2, cutouts: [{ id: "a", type: "d", x: 100, y: 20, w: 24, h: 24, label: "", con: "xlr" }, { id: "b", type: "rund", x: 200, y: 20, w: 9, h: 9, label: "", con: "klinke" }] });
const parts = { feld: part("feld", { model: { holes: [2, 1] } }), eigen_1: blende };

test("Stückliste zählt Teile, Stecker, Blindplatten, Schrauben, Kabel und Kleinmaterial", () => {
  const cable = (cable: string | undefined, len: number, more: Partial<Row> = {}): Row => ({ wire: { id: newId(), nr: 1, own: "x", to: "y", at: "z", len, name: "Leitung", ...(cable ? { cable } : {}) }, a: {} as Row["a"], b: {} as Row["b"], plugs: [], plugIds: [], short: false, ...more }) as Row;
  const items = [at("feld", { face: { plugs: [{ con: "xlr", name: "XLR" }, { con: "klinke", name: "Klinke" }] }, extra: [{ id: "schraube", n: 4 }, { id: "frei_1", n: 1, name: "Filz" }] }), at("eigen_1")];
  const l = lines(items, parts, stock, [cable("kabel", 1), cable("kabel", 1), cable("kabel", 2), cable(undefined, 1.2, { bulk: "meter", plugs: ["Stecker A"], plugIds: ["xlr"] }), cable(undefined, 1.1, { bulk: "meter" }), cable("kabel", 9, { b: undefined })]), n = (k: string) => l.find((x) => x.key === k)?.n;
  assert.deepEqual([n("feld"), n("blende1"), n("klinke"), n("blindplatte"), n("schraube"), n("frei_1")], [1, 1, 2, 1, 4, 1]);
  assert.deepEqual([n("kabel@1"), n("kabel@2"), n("kabel@9"), n("meter")], [2, 1, undefined, 3]); assert.equal(l.find((x) => x.key === "meter")!.unit, "m");
  // XLR und Klinke im D-Loch, XLR in der eigenen Blende: je zwei Schrauben, zusammen ein Pack
  assert.equal(n("m3"), 1); assert.match(l.find((x) => x.key === "m3")!.note!, /^6 Schrauben/); assert.match(l.find((x) => x.key === "blende1")!.note!, /Meine Blende/);
});

test("Eigene Angaben gehen vor, Vorhandenes zählt nicht zur Summe", () => {
  let buy = setOwn(undefined, "feld", { price: 8.5, shop: "Laden" }); buy = setOwn(buy, "xlr", { have: true }); assert.ok(validBuy(buy!));
  const l = lines([at("feld", { face: { plugs: [{ con: "xlr", name: "XLR" }] } })], parts, stock, [], buy), s = total(l);
  assert.equal(l[0].from, "eigen"); assert.equal(s.sum, 17.5); assert.equal(s.open, 0);
  assert.deepEqual(byShop(l).map(([x]) => x), ["Laden", "Thomann", "Vorhanden"]);
  assert.equal(setOwn(setOwn(undefined, "a", { price: 1 }), "a", { price: undefined }), undefined); assert.deepEqual(setOwn(undefined, "a", { price: 0 }), { a: { price: 0 } });
  assert.deepEqual(mergeOwn({ a: { price: 5 }, b: { price: 1 } }, { a: { price: 4 }, b: { price: 1 } }, { a: { price: 4 }, c: { price: 2 } }), { a: { price: 5 }, c: { price: 2 } });
  assert.ok(!validBuy({ a: { price: -1 } })); assert.ok(!validExtras([{ id: "a", n: 0 }]));
  const p = { ...emptyPlan("x"), buy: { a: { price: 3 } } }; assert.deepEqual(readPlan(JSON.stringify(p)).buy, p.buy); assert.throws(() => readPlan(JSON.stringify({ ...p, buy: { a: { price: "3" } } })), /Einkauf/);
});

test("Preise lesen, Bezugsquelle ableiten, Texte ohne eigene Preise", () => {
  assert.deepEqual(["12,50", "1.234,5 €", "1.234", "12.5", "", "abc", "-1"].map(readPrice), [12.5, 1234.5, 1234, 12.5, undefined, null, null]);
  assert.deepEqual([shopOf({ id: "", name: "", no: "ProCase 1" }), shopOf({ id: "", name: "", maker: "frei wählbar" }), shopOf({ id: "", name: "", maker: "Adam Hall", note: "Rockshop" }), shopOf({ id: "", name: "", maker: "Midas" })], ["ProCase", "Offen", "Rockshop", "Midas"]);
  const l = lines([at("feld")], parts, stock, [], { feld: { price: 777 } }), text = requestText("Rack", ["6 HE"], l, ["montieren"]);
  assert.match(text, /1 × Teil feld, Art\.-Nr\. Adam Hall 1/); assert.match(text, /Rack montieren/); assert.doesNotMatch(text + orderText("Rack", "X", l), /777/); assert.match(orderCsv(l), /777,00;777,00;eigene Angabe/);
  const a = { id: "c", name: "Case", category: "rack/cases", kind: "case", manufacturer: "Thon", variants: [{ units: 2, partNumber: "Thon 2", price: { eur: 1 } }] } as Article; assert.deepEqual(goodsOf(a)[0], { id: "c@2", name: "Case, 2 HE", maker: "Thon", no: "Thon 2", price: 1 });
});

test("Eigene Preise und Kleinmaterial aus der Rack-Manufaktur kommen mit", () => {
  const p = { v: 6, id: "p", project: { name: "Alt" }, case: { type: "custom", he: 4, depth: 400 }, items: [{ id: "i1", kind: "device", he: 1, pos: 0, name: "Gerät", owned: true }], acc: [{ id: "s", n: "Schraube", qty: 2 }, { id: "x9", n: "Klett", art: "K1", qty: 1 }, { id: "leer", n: "nichts", qty: 0 }],
    ov: { case: { price: 100 }, p_d2: { shop: "Laden" }, c_xlr: { price: "1.5" }, w_kabel_1: { price: 4 }, unbekannt: { price: 9 } } };
  const d = fromRack(p, new Map(), stock.keys, cons), box = d.items[0]; assert.equal(box.extra?.length, 2); assert.equal(box.extra![0].id, "schraube"); assert.equal(box.extra![1].name, "Klett");
  assert.deepEqual([d.buy![box.part], d.buy!.feld, d.buy!.xlr, d.buy!["kabel@1"], d.buy![box.extra![1].id], d.buy![d.items[1].part]], [{ price: 100 }, { shop: "Laden" }, { price: 1.5 }, { price: 4 }, { no: "K1" }, { have: true }]);
  assert.match(d.notes!.join(), /1 eigener Preis/); readPlan(JSON.stringify(d));
});

test("Beschriftungsstreifen passen in Originalgröße auf A4", () => {
  const s = newStrip(12), c = splitStrip(s, 277); assert.equal(c.length, 3); assert.equal(c[1], 215); assert.ok(splitStrip({ ...s, div: 3, pitch: 140 }, 277).every((x, i, l) => !i || x - l[i - 1] <= 277.001)); assert.deepEqual(splitStrip({ ...s, w: 200 }, 277), [0, 200]);
  const pdf = stripPdf("Test", Array.from({ length: 6 }, (_, i) => ({ name: `S${i}`, strip: s, texts: [] }))); assert.match(pdf, /\/Count 3/); assert.match(pdf, /MediaBox \[0 0 841\.89 595\.276\]/);
  const from = +/startxref\n(\d+)/.exec(pdf)![1]; assert.equal(pdf.slice(from, from + 4), "xref");
});
test("Stückliste: Deckel, Rollenbrett und Inhalt der Schubladen", () => {
  const bay = { he: 4, use: 400, rear: "optional", lids: true, dolly: true, body: { dolly: { w: 1, d: 1, h: 1, wheel: 1, partNumber: "ProCase 1355RB2" } } } as unknown as Part["bay"], p = { "m@4+rb": part("m@4+rb", { bay }), s: part("s", { size: [482.6, 88.1, 392], rack: { role: "schublade" } }) };
  const l = lines([at("m@4+rb", { lids: { vorn: true, hinten: true } }), at("s", { drawer: { inlay: "einlage", mics: ["hh", "", "hh"], packs: ["bp"], off: ["bodypack"] } }), at("s", { drawer: { foam: true } })], p, { ...stock, goods: new Map([...stock.goods, G("m@4"), G("einlage"), G("hh"), G("schaum")]), keys: new Map([["art:foam2", key("schaum")]]) });
  assert.deepEqual(l.map((x) => [x.key, x.n]), [["m@4", 1], ["rollenbrett", 1], ["deckel-vorn@4", 1], ["deckel-hinten@4", 1], ["s", 2], ["einlage", 1], ["hh", 2], ["schaum", 1]]);
  assert.deepEqual(l.slice(1, 4).map((x) => x.no), ["ProCase 1355RB2", "ProCase 135504D", "ProCase 135504DH"]); assert.match(l[2].note ?? "", /abgeleitet/);
});

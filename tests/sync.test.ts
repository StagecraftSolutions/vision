import assert from "node:assert/strict";
import { test } from "node:test";
import { component, partOf } from "../src/core/make.ts";
import { emptyPlan, newId, readPlan, type Item, type Part, type Plan } from "../src/core/plan.ts";
import { boxed, flagged, gaps, Index, reconcile, recount, shelve, shortages, steps, strangers, unpriced, wanted, type Article, type Material, contentOf, refilled, type Box } from "../src/core/sync.ts";

const part = (id: string, layer: Part["layer"] = "traversen"): Part => ({ ...partOf(component(id, "sonstiges", layer, { kind: "kasten", size: [100, 100, 100] })), id, name: id, make: undefined, source: "library" });
const art = (id: string, libraryId: string | null, more: Partial<Article> = {}): Article => ({ id, code: id, name: `Artikel ${id}`, kind: "item", libraryId, lengthCm: 200, widthCm: 29, heightCm: 29, weightKg: 9.5, stock: 20, free: 12, ...more });
const mat = (qty: number, more: Partial<Material> = {}): Material => ({ start: "", end: "", groups: [{ id: "g", name: "Traversen" }], lines: qty ? [{ id: "l1", parentLineId: null, groupId: "g", name: "T", qty, pricedQty: qty, kind: "rental", articleId: "a" }] : [], articles: qty ? [art("a", "t2")] : [], ...more });
const KNOWN = [{ id: "a", name: "Artikel a", libraryId: "t2" }, { id: "b", name: "Artikel b", libraryId: "lampe" }];
const plan = (): Plan => ({ ...emptyPlan("P"), items: [], parts: { t2: part("t2"), lampe: part("lampe", "licht"), eigen: part("eigen") } });
const put = (p: Plan, id: string, n = 1): Item[] => { const l = Array.from({ length: n }, (): Item => ({ id: newId(), part: id, pos: [0, 0, 0], rot: [0, 0, 0, 1] })); p.items.push(...l); return l; };
const see = (p: Plan, m: Material) => { const x = new Index(m, KNOWN); reconcile(p, m, x); return { x, c: p.stock!.a, s: steps(p, m, x) }; };

test("Menge in der Liste: mehr wird nicht zugeordnet, weniger nimmt erst davon und markiert dann zu viel", () => {
  const p = plan(); assert.equal(see(p, mat(3)).c.aside, 3); put(p, "t2", 2); let r = see(p, mat(3)); assert.deepEqual(r.c, { list: 3, placed: 2, aside: 1, over: 0 }); assert.equal(r.s.changes.length, 0);
  r = see(p, mat(5)); assert.equal(r.c.aside, 3); r = see(p, mat(1)); assert.deepEqual(r.c, { list: 1, placed: 2, aside: 0, over: 1 });
  assert.equal(r.s.changes.length, 0, "was die Liste gestrichen hat, holt der Plan nicht zurück"); assert.deepEqual(flagged(p, r.x), [p.items[1].id]); assert.equal(p.items.length, 2, "nichts verschwindet still");
  p.items.pop(); r = see(p, mat(1)); assert.deepEqual(r.c, { list: 1, placed: 1, aside: 0, over: 0 }); assert.equal(r.s.rows.length, 0);
  put(p, "t2"); recount(p, r.x); see(p, mat(1)); r = see(p, mat(0)); assert.equal(wanted(r.c), 1); r = see(p, mat(4)); assert.equal(r.c.aside + r.c.placed - r.c.over, wanted(r.c));
});
test("Im Plan: hinzufügen und löschen ändert die Menge, zurücklegen nicht", () => {
  const p = plan(); put(p, "t2", 2); let r = see(p, mat(2)); assert.equal(r.s.rows.length, 0);
  put(p, "t2", 2); r = see(p, mat(2)); assert.deepEqual(r.s.changes, [{ lineId: "l1", qty: 4 }]);
  r = see(p, mat(4)); assert.deepEqual([r.c.list, r.c.aside, r.s.changes.length], [4, 0, 0]);
  const kept = structuredClone(p.items); assert.equal(shelve(p, new Set([p.items[0].id]), r.x), 1); r = see(p, mat(4)); assert.deepEqual([r.c.placed, r.c.aside, r.s.changes.length], [3, 1, 0]);
  p.items = kept; r = see(p, mat(4)); assert.deepEqual([r.c.placed, r.c.aside], [4, 0], "Rückgängig nimmt das Zurücklegen zurück");
  p.items.pop(); r = see(p, mat(4)); assert.deepEqual(r.s.rows, [{ article: "a", name: "Artikel a", from: 4, to: 3, stuck: 0 }]); assert.deepEqual(r.s.changes, [{ lineId: "l1", qty: 3 }]);
});
test("Erster Abgleich mit einem fertigen Plan: Gesetztes zählt als Teil der Liste", () => {
  const p = plan(); put(p, "t2", 3); const r = see(p, mat(5)); assert.deepEqual([r.c.aside, r.s.changes.length], [2, 0]);
  const q = plan(); put(q, "t2", 3); const s = see(q, mat(1)); assert.equal(s.c.over, 0); assert.deepEqual(s.s.changes, [{ lineId: "l1", qty: 3 }]);
});
test("Beide ändern gleichzeitig: nichts überschreibt sich", () => {
  const p = plan(); put(p, "t2", 2); see(p, mat(2)); put(p, "t2"); const r = see(p, mat(4));
  assert.deepEqual([r.c.aside, r.s.changes], [2, [{ lineId: "l1", qty: 5 }]]);
});
test("Neues Material landet in der Gruppe seiner Ebene, Fremdes bleibt außen vor", () => {
  const p = plan(); put(p, "lampe", 2); put(p, "eigen"); put(p, "t2")[0].house = true; const r = see(p, mat(0));
  assert.deepEqual(r.s.changes, [{ articleId: "b", qty: 2, group: "Licht" }]); assert.deepEqual(strangers(p, r.x), [{ name: "eigen", count: 1 }]);
});
test("Sets: ihr Inhalt lässt sich setzen, aber nicht einzeln senken", () => {
  const m = mat(0, { lines: [{ id: "s", parentLineId: null, groupId: "g", name: "Set", qty: 1, pricedQty: 1, kind: "rental", articleId: "set" }, { id: "k", parentLineId: "s", groupId: "g", name: "T", qty: 2, pricedQty: 2, kind: "rental", articleId: "a" }], articles: [art("set", null, { kind: "set" }), art("a", "t2")] });
  const p = plan(); let r = see(p, m); assert.deepEqual([r.c.aside, p.stock!.set], [2, undefined]); put(p, "t2", 2); see(p, m); p.items.pop(); r = see(p, m);
  assert.deepEqual([r.s.changes.length, r.s.rows[0].stuck], [0, 1]); put(p, "t2", 2); assert.deepEqual(see(p, m).s.changes, [{ articleId: "a", qty: 1, group: "Traversen" }]);
});
test("Freier Bestand und offene Preise", () => {
  const m = mat(3, { articles: [art("a", "t2", { free: 1 })] }), p = plan(); put(p, "t2", 3); const r = see(p, m);
  assert.deepEqual(shortages(p, r.x), [{ article: "a", name: "Artikel a", placed: 3, free: 1 }]); assert.deepEqual(flagged(p, r.x), p.items.slice(1).map((i) => i.id));
  m.lines[0].pricedQty = null; assert.equal(unpriced(m).length, 0);
  m.lines[0].pricedQty = 0; assert.equal(unpriced(m).length, 1);
});
test("Artikel ohne Library wird ein Kasten, zwei Artikel zum selben Gerät bleiben getrennt", () => {
  const box = art("x", null), m = mat(1, { articles: [art("a", "t2"), art("a2", "t2"), box] }), b = boxed(box, { ...m, lines: [{ ...m.lines[0], articleId: "x" }] })!;
  assert.deepEqual([b.size, b.layer, b.weightKg], [[2000, 290, 290], "traversen", 9.5]); assert.deepEqual(gaps({ ...box, widthCm: null }), ["Breite"]); assert.equal(boxed({ ...box, heightCm: 0 }), null);
  const p = plan(), x = new Index(m, KNOWN), [i, j, k] = put(p, "t2", 3); p.parts[b.id] = b; i.article = "a2"; k.article = "b"; assert.deepEqual([i, j, k, put(p, b.id)[0]].map((y) => x.of(y)), ["a2", "a", "a", "x"]);
  reconcile(p, m, x); assert.deepEqual(readPlan(JSON.stringify(p)).stock, p.stock); assert.throws(() => readPlan(JSON.stringify({ ...p, stock: { a: { list: -1 } } })), /Abgleich/);
});
test("Set: der Inhalt wird wie eine Liste abgeglichen, Unbekanntes bleibt darin", () => {
  const c = (articleId: string, qty: number, kind = "item") => ({ articleId, qty, code: null, name: articleId, kind, libraryId: articleId === "a" ? "t2" : null, lengthCm: null, widthCm: null, heightCm: null, weightKg: null });
  const b = { id: "s", components: [c("a", 2), c("kabel", 5, "consumable"), c("innen", 1, "set")] } as unknown as Box, m = contentOf(b), p = plan(); put(p, "t2", 3); const r = see(p, m);
  assert.deepEqual(r.s.rows.map((x) => [x.from, x.to]), [[2, 3]]); assert.deepEqual(refilled(b, r.s.changes), [{ articleId: "a", qty: 3 }, { articleId: "kabel", qty: 5 }, { articleId: "innen", qty: 1 }]);
  p.items = []; recount(p, r.x); assert.deepEqual(refilled(b, steps(p, m, r.x).changes).map((x) => x.articleId), ["kabel", "innen"]);
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Quaternion, Vector3 } from "three";
import { ground } from "../src/core/ground.ts";
import { loads, weigh } from "../src/core/load.ts";
import { activeItems, readPlan, type Item, type Part, type Vec3 } from "../src/core/plan.ts";
import { check, setTables, type Table } from "../src/core/truss.ts";

/** Erfundene Tabelle: 4 m und 8 m */
const T: Table = { keys: ["span", "udl", "p1", "p2"], rows: [[4, 200, 500, 350], [8, 60, 240, 160]] };
const load = (n: string) => { const p = readPlan(readFileSync(new URL(`../public/vorlagen/${n}.json`, import.meta.url), "utf8")); return { items: activeItems(p), parts: p.parts }; };
const part = (id: string, more: object) => ({ id, name: id, layer: "traversen", size: [1000, 1000, 1000], origin: "bottom", rails: [], docks: [], source: "library", ...more }) as unknown as Part;
const hang = (id: string, origin: Vec3, up: boolean) => ({ id, system: "hang", origin, axis: [0, up ? 1 : -1, 0], up: [0, 0, 1], turns: 24 });
const it = (id: string, p: string, pos: Vec3, more: Partial<Item> = {}): Item => ({ id, part: p, pos, rot: [0, 0, 0, 1], ...more });

test("Traversenfeld: unter der Einzellast, dazwischen offen, darüber überlastet, außerhalb der Tabelle offen", () => {
  const at = (span: number, ...l: [number, number][]) => check(T, span, l.map(([x, kg]) => ({ x, kg }))).state;
  assert.equal(at(8, [4, 240]), "fits"); assert.equal(at(8, [4, 260]), "over"); assert.equal(at(8, [1, 250]), "open", "am Rand gibt die Tabelle nichts her"); assert.equal(at(8.5, [4, 10]), "open");
  assert.equal(at(8, [8 / 3, 160], [16 / 3, 160]), "open", "zulässig laut Tabelle, aber nicht als dieser Fall erkannt"); assert.equal(at(6, [3, 240]), "fits", "zwischen den Zeilen gilt die größere Spannweite"); assert.equal(at(6, [3, 300]), "open"); assert.equal(at(6, [3, 700]), "over"); assert.equal(at(4, [0.1, 900]), "over", "Querkraft");
});
test("Vorlage L: Felder auf Stehern werden verglichen, Ausleger, Steher und Querverbindungen bleiben offen, ohne Tabelle alles", () => {
  const { items, parts } = load("buehne_l"), all = () => loads(items, parts).find((l) => l.fields)!; setTables({}); assert.ok(all().fields!.every((f) => f.state === "open"));
  setTables({ "truss-hofkon-290-4": { keys: T.keys, rows: [[9, 80, 460, 270]] } }); const f = all().fields!; assert.equal(f.filter((x) => x.state === "fits").length, 2); assert.ok(f.some((x) => /Auflager/.test(x.why)) && f.some((x) => /Schellen/.test(x.why)) && f.some((x) => /Steher/.test(x.why))); assert.equal(all().state, "open");
  setTables({ "truss-hofkon-290-4": { keys: T.keys, rows: [[9, 5, 20, 12]] } }); assert.equal(all().state, "over"); setTables({});
});
test("Bridle: Die Kraft im Strang wächst mit dem Winkel, ungleiche Längen teilen ungleich", () => {
  const s = (id: string, len: number) => part(id, { size: [20, len, 20], loadKg: 200, weightKg: 0.001, docks: [hang("oben", [0, len, 0], true), hang("unten", [0, 0, 0], false)] }), P = { ring: part("ring", { size: [50, 50, 50], weightKg: 100, docks: [hang("a", [0, 0, 0], true)] }), strang: s("strang", 1000), lang: s("lang", Math.hypot(1000, Math.sqrt(3) * 1000)), decke: part("decke", { size: [6000, 100, 100], docks: [hang("l", [-1000, 0, 0], false), hang("r", [1000, 0, 0], false), hang("w", [Math.sqrt(3) * 1000, 0, 0], false)] }) };
  const lean = (id: string, p: string, deg: number): Item => it(id, p, [0, 2000, 0], { rot: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), (deg * Math.PI) / 180).toArray() as Item["rot"] }), of = (l: ReturnType<typeof loads>, id: string) => l.find((x) => x.ids[0] === id)!;
  const c = 1000 * Math.SQRT1_2, even = { ...P, decke: part("decke", { size: [6000, 100, 100], docks: [hang("l", [-c, 0, 0], false), hang("r", [c, 0, 0], false)] }) }, l = loads([it("d", "decke", [0, 2000 + c, 0]), lean("a", "strang", 45), lean("b", "strang", -45), it("x", "ring", [0, 2000, 0])], even);
  assert.equal(of(l, "a").lean, 45); assert.ok(Math.abs(of(l, "a").kg - 70.7) < 0.1); assert.equal(of(l, "b").kg, of(l, "a").kg);
  const h = 1000, w = Math.sqrt(3) * 1000, odd = { ...P, kurz: s("kurz", Math.hypot(h, h)), decke: part("decke", { size: [6000, 100, 100], docks: [hang("l", [-h, 0, 0], false), hang("w", [w, 0, 0], false)] }) }, k = loads([it("d", "decke", [0, 3000, 0]), lean("a", "kurz", 45), lean("b", "lang", -60), it("x", "ring", [0, 2000, 0])], odd);
  // waagerecht im Gleichgewicht: V1·tan45 = V2·tan60, V1 + V2 = 100
  assert.ok(Math.abs(of(k, "a").kg - 63.4 / Math.SQRT1_2) < 0.3, `${of(k, "a").kg}`); assert.ok(Math.abs(of(k, "b").kg - 36.6 / 0.5) < 0.3, `${of(k, "b").kg}`);
});
test("Zuschlag gilt nur für das, was am Kettenzug hängt", () => {
  const P = { zug: part("zug", { size: [100, 500, 100], origin: "center", weightKg: 20, loadKg: 120, strands: [{}], docks: [hang("unten", [0, -250, 0], false)] }), last: part("last", { weightKg: 100, docks: [hang("oben", [0, 1000, 0], true)] }), haken: part("haken", { size: [100, 500, 100], loadKg: 500, docks: [hang("unten", [0, 0, 0], false)] }) };
  const items = [it("m", "zug", [0, 3250, 0]), it("x", "last", [0, 2000, 0]), it("h", "haken", [3000, 3000, 0]), it("y", "last", [3000, 2000, 0])], at = (f: number) => Object.fromEntries(loads(items, P, f).map((l) => [l.ids[0], [l.kg, l.state]]));
  assert.deepEqual(at(1), { m: [100, "fits"], h: [100, "fits"] }); assert.deepEqual(at(1.25), { m: [125, "over"], h: [100, "fits"] });
});
test("Podest: Flächenlast, Punktlast und fehlende Angabe", () => {
  const deck = (kn?: number) => part("deck", { layer: "buehne", origin: "top", size: [2000, 90, 1000], weightKg: 30, ...(kn ? { loadKnM2: kn } : {}) }), run = (kg: number | undefined, size: Vec3, kn?: number) => { const P = { deck: deck(kn), kiste: part("kiste", { size, ...(kg ? { weightKg: kg } : {}) }) }, items = [it("d", "deck", [0, 600, 0]), it("k", "kiste", [0, 600, 0])]; return ground(items, P, weigh(items, P).stands); };
  assert.deepEqual([run(500, [1500, 500, 900], 5).decks[0].state, run(500, [1500, 500, 900], 5).decks[0].limit], ["fits", 1019]); assert.equal(run(1100, [1900, 500, 990], 5).decks[0].state, "over"); assert.match(run(500, [200, 500, 200], 5).decks[0].why[0], /Punktlast/);
  assert.equal(run(500, [1500, 500, 900]).decks[0].state, "open"); assert.equal(run(undefined, [1500, 500, 900], 5).decks[0].state, "open"); assert.ok(Math.abs(run(500, [1500, 500, 900], 5).foot! - 133) <= 1, "ein Viertel von 530 kg");
});
test("Kippen: Schwerpunkt außerhalb der Standfläche, bei Stativen zählt die ungünstigste Beinstellung", () => {
  const { items, parts } = load("beispiel_gabellift"), g = ground(items, parts, weigh(items, parts).stands), lifts = g.standing.filter((s) => items.find((i) => i.id === s.ids[0])!.part === "vmb_tl_a300"); assert.equal(lifts.length, 2); assert.ok(lifts.every((s) => s.edge! > 0));
  const P = { fuss: part("fuss", { size: [600, 1000, 600], weightKg: 5, docks: [{ ...hang("o", [0, 1000, 0], true), system: "thread-m10", gender: "m" }] }), arm: part("arm", { size: [100, 100, 100], weightKg: 50, box: { min: [900, 0, -50], max: [1000, 100, 50] }, docks: [{ ...hang("u", [0, 0, 0], false), system: "thread-m10", gender: "f" }] }) };
  const set = [it("f", "fuss", [0, 0, 0]), it("a", "arm", [0, 1000, 0])], s = ground(set, P, weigh(set, P).stands).standing[0]; assert.equal(s.tip, "over"); assert.ok(s.edge! < -500); assert.equal(s.kg, 55);
});

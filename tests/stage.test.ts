import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { activeItems, extent, materials, readPlan, type Item, type Plan, type Vec3 } from "../src/core/plan.ts";
import { fromArticle } from "../src/core/parts.ts";
import { feet } from "../src/core/feet.ts";
import { clampsOf } from "../src/core/joints.ts";
import { connected, findSnap, follow, freeDocks, worldDocks } from "../src/core/snap.ts";
import { Quaternion, Vector3 } from "three";

const load = (s: string): Plan => readPlan(readFileSync(new URL(`../public/vorlagen/buehne_${s}.json`, import.meta.url), "utf8"));
const count = (p: Plan) => Object.fromEntries(materials(p).flatMap((g) => g.rows.map((r) => [r.part.id, r.count])));
/** Hülle in Raumrichtung, für Teile ohne schräge Lage genau */
function box(p: Plan, i: Item) {
  const e = extent(p.parts[i.part]), q = new Quaternion(...i.rot), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < 8; k++) new Vector3(...([0, 1, 2].map((j) => (k >> j & 1 ? e.max : e.min)[j]) as Vec3)).applyQuaternion(q).add(new Vector3(...i.pos)).toArray().forEach((x, j) => { min[j] = Math.min(min[j], x); max[j] = Math.max(max[j], x); });
  return { min, max };
}

for (const [s, decks, legs, w, d, line, tops, subs] of [["m", 12, 20, 6000, 4000, 8, 2, 4], ["l", 24, 35, 8000, 6000, 12, 4, 6]] as const) {
  test(`Vorlage ${s.toUpperCase()}: Stückzahlen und Umschalten der Beschallung`, () => {
    const p = load(s), beside = count(p); assert.deepEqual([beside.km_21436, beside.dbtechnologies_vio_x206, beside.dbtechnologies_vio_x205], [1, 1, 1]);
    p.choices!.find((c) => c.id === "stativ")!.active = 1; const n = count(p);
    assert.equal(n.km_21436, undefined); assert.equal(n.nivtec_podest_200x100, decks); assert.equal(feet(activeItems(p), p.parts).length, legs);
    assert.equal(n.cameo_azor_s2, 4); assert.equal(n.martin_mac_aura, 5); assert.equal(n.dbtechnologies_vio_s118r, subs);
    assert.equal(n.dbtechnologies_vio_l208, line); assert.equal(n.dbtechnologies_vio_x206, undefined);
    p.choices![0].active = 1; const m = count(p);
    assert.equal(m.dbtechnologies_vio_x206, tops); assert.equal(m.dbtechnologies_vb_2x6_haengend, tops); assert.equal(m.dbtechnologies_vio_l208, undefined); assert.equal(m.dbtechnologies_drk_208, undefined);
    assert.match(p.notes![0], /keinen Standsicherheitsnachweis/);
  });
  test(`Vorlage ${s.toUpperCase()}: Podestfläche stimmt, Traversen sind verbunden, Lampen hängen am Rohr`, () => {
    const p = load(s), on = activeItems(p), b = on.filter((i) => i.part.startsWith("nivtec_podest")).map((i) => box(p, i));
    assert.deepEqual([0, 2].map((k) => Math.round(Math.max(...b.map((x) => x.max[k])) - Math.min(...b.map((x) => x.min[k])))), [w, d]);
    // Offen bleiben nur Würfelecken, die Enden der Ausleger und der Mitteltraverse
    const open = freeDocks(on, p.parts).filter((x) => x.dock.system === "truss-hofkon-290-4" && !p.items.find((i) => i.id === x.item)!.part.includes("boxcorner"));
    assert.equal(open.length, 4);
    const roof = connected(on.find((i) => i.part.includes("boxcorner"))!.id, on, p.parts);
    for (const i of on.filter((i) => p.parts[i.part].beam || i.part.startsWith("safetex_"))) {
      assert.ok(connected(i.id, on, p.parts).size > 1, `${i.part} hängt frei`);
      const joint = worldDocks(on.filter((x) => p.parts[x.part].docks[0]?.system.startsWith("truss")), p.parts).filter((x) => Math.abs(x.at.y - i.pos[1]) < 200 && Math.abs(x.at.z - i.pos[2]) < 200 && Math.abs(x.axis.x) > 0.9);
      assert.ok(joint.every((x) => Math.abs(x.at.x - i.pos[0]) >= 50), `${i.part} sitzt auf einem Stoß`);
    }
    assert.ok(roof.size > 20);
  });
  test(`Vorlage ${s.toUpperCase()}: Ton, Licht, Treppe und Steher stoßen nicht aneinander`, () => {
    for (const active of [0, 1]) {
      const p = load(s); p.choices![0].active = active;
      const on = activeItems(p), solid = on.filter((i) => /^(cameo|martin|fos|arri)_|dbtechnologies|gelaender_|treppe|nivtec_podest|hofkon_290_4_(\d|xhd)/.test(i.part)), b = solid.map((i) => ({ i, ...box(p, i) }));
      for (const x of b) for (const y of b) {
        if (x.i.id >= y.i.id || [x, y].every((k) => /dbtechnologies_(vio_l|drk_)208/.test(k.i.part)) || ["hofkon", "nivtec_gelaender_"].some((k) => x.i.part.startsWith(k) && y.i.part.startsWith(k))) continue;
        if ([x, y].some((k) => /vb_2x6|sa_viox205/.test(k.i.part)) && Math.hypot(x.i.pos[0] - y.i.pos[0], x.i.pos[2] - y.i.pos[2]) < 90) continue;   // Topteil sitzt im eigenen Bügel
        const lamp = (i: Item) => p.parts[i.part].clamp, hang = (lamp(x.i) && y.i.part.startsWith("hofkon")) || (lamp(y.i) && x.i.part.startsWith("hofkon"));
        // Hängendes ragt mit der Klemme um das Untergurtrohr in die Traverse, die Haken der Treppe greifen unter die Bühnenkante
        assert.ok([0, 1, 2].some((k) => Math.min(x.max[k], y.max[k]) - Math.max(x.min[k], y.min[k]) < (k === 1 && hang ? 82 : x.i.part.includes("treppe") || y.i.part.includes("treppe") ? 10 : 1)), `${x.i.part} ${x.i.pos} in ${y.i.part} ${y.i.pos}`);
      }
      assert.ok(b.every((x) => x.min[1] > -1));
    }
  });
}
for (const [s, bolts, adapters, links, long, short] of [["m", 12, 4, 3, 6, 1], ["l", 20, 8, 7, 8, 3]] as const) test(`Vorlage ${s.toUpperCase()}: Geländer mit Bolzen, Adaptern und Verbindern`, () => {
  const p = load(s), n = count(p);
  assert.deepEqual([n.nivtec_gelaenderbolzen, n.nivtec_adapter_48, n.nivtec_gelaenderverbinder_150, n.nivtec_gelaender_100_185, n.nivtec_gelaender_100_85, n.nivtec_eck_gelaenderverbinder], [bolts, adapters, links, long, short, 2]);
  p.choices!.find((c) => c.id === "ecke")!.active = 1; assert.equal(count(p).nivtec_eck_gelaenderverbinder, 4);
  assert.ok(p.items.filter((i) => /gelaender_|eckaussteifung/.test(i.part)).every((i) => i.finish === "schwarz"));
  // Jedes Geländer steckt mindestens auf einer Öffnung im Podest
  for (const i of p.items.filter((k) => k.part.startsWith("nivtec_gelaender_"))) assert.ok(connected(i.id, p.items, p.parts).size > 1, `${i.part} ${i.pos}`);
});
test("Füße nach 4-2-2-1: hinten rechts vier, rechte Spalte vorn zwei, hintere Reihe links zwei, sonst einer vorn links", () => {
  const p = load("m"), decks = p.items.filter((i) => i.part.startsWith("nivtec_podest")), at = (x: number, z: number) => decks.find((i) => i.pos[0] === x && i.pos[2] === z)!.id;
  const f = (items: Item[], id: string) => feet(items, p.parts).filter((k) => k.item === id).map((k) => k.at.map(Math.sign).join()).sort();
  for (const items of [decks, [...decks].reverse()]) {
    assert.equal(f(items, at(2000, -1500)).length, 4); assert.deepEqual(f(items, at(2000, 500)), ["-1,1", "1,1"]);
    assert.deepEqual(f(items, at(0, -1500)), ["-1,-1", "-1,1"]); assert.deepEqual(f(items, at(-2000, 1500)), ["-1,1"]);
  }
  // Ganze Bühne um 180° gedreht: gleiche Verteilung im Podest
  const turned = decks.map((i) => ({ ...i, pos: [-i.pos[0], i.pos[1], -i.pos[2]] as Vec3, rot: [0, 1, 0, 0] as Item["rot"] }));
  assert.equal(f(turned, at(2000, -1500)).length, 4); assert.deepEqual(f(turned, at(0, 500)), ["-1,1"]);
});
test("Geländer rastet auf den Öffnungen ein, auch in der Draufsicht; Topteil rastet im Bügel ein", () => {
  const p = load("m"), at = (id: string, part: string, pos: Vec3): Item => ({ id, part, pos, rot: [0, 0, 0, 1] });
  for (const view of [undefined, [0, -1, 0] as Vec3]) {
    const s = findSnap([at("g", "nivtec_gelaender_100_185", [60, view ? 0 : 1040, -380])], [at("d", "nivtec_podest_200x100", [0, 1000, 0])], p.parts, { reach: 300, view });
    assert.deepEqual(s?.poses.get("g")?.pos, [0, 1000, -425]);
  }
  const s = findSnap([at("x", "dbtechnologies_vio_x206", [50, 3300, 0])], [at("b", "dbtechnologies_vb_2x6_haengend", [0, 4000, 0])], p.parts, { reach: 300 });
  assert.deepEqual(s?.poses.get("x")?.pos, [0, 3255, 2]);
});
test("Zwei Stecker rasten nicht ineinander, Buchse und Stecker schon", () => {
  const p = load("m"), corner = p.parts.hofkon_290_4_xhd_boxcorner, at = (id: string, part: string, x: number): Item => ({ id, part, pos: [x, 0, 0], rot: [0, 0, 0, 1] });
  assert.equal(freeDocks([at("a", corner.id, 0), at("b", corner.id, 290)], p.parts).length, 12);
  assert.equal(freeDocks([at("a", corner.id, 0), at("b", "hofkon_290_4_2000", 1145)], p.parts).length, 6);
});
test("Fehlende Maße kommen aus dem Modell", () => {
  const t = fromArticle({ id: "globaltruss_treppe_60_100", name: "Treppe", category: "buehne/gelaender-treppen", kind: "stage_extra", dimensions: { w: null, h: null, d: null } })!;
  assert.deepEqual(t.size, [1000, 971, 1197]); assert.equal(fromArticle({ id: "x", name: "x", category: "buehne", kind: "stage_extra" }), null);
});
test("Kaputte Zusätze werden abgelehnt", () => {
  for (const f of [(p: Plan) => { p.items[0].aim = [1, 2] as never; }, (p: Plan) => { p.items[0].color = "url(x)"; }, (p: Plan) => { p.choices = [{} as never]; }, (p: Plan) => { p.notes = "x" as never; }]) { const p = load("m"); f(p); assert.throws(() => readPlan(JSON.stringify(p))); }
});
for (const s of ["m", "l"]) test(`Vorlage ${s.toUpperCase()}: Aussteifungen greifen an beiden Enden ein Rohr, das Line-Array hängt über Steelflex am Ausleger`, () => {
  const p = load(s), on = activeItems(p), braces = on.filter((i) => i.part.startsWith("hof_eckaussteifung"));
  assert.equal(braces.length, 6);
  const grips = (i: Item) => clampsOf(p.parts[i.part], i).map((c) => { const at = new Vector3(...c.origin).applyQuaternion(new Quaternion(...i.rot)).add(new Vector3(...i.pos)); return on.some((t) => p.parts[t.part].rails.some((r) => { const q = new Quaternion(...t.rot), o = new Vector3(...t.pos), a = new Vector3(...r.from).applyQuaternion(q).add(o), b = new Vector3(...r.to).applyQuaternion(q).add(o), d = b.clone().sub(a), k = at.clone().sub(a).dot(d) / d.lengthSq(); return k >= 0 && k <= 1 && a.addScaledVector(d, k).distanceTo(at) < 1; })); });
  for (const i of braces) assert.deepEqual(grips(i), [true, true], `${i.pos}`);
  const slings = on.filter((i) => i.part.startsWith("safetex_")); assert.equal(slings.length, 2);
  for (const i of slings) { assert.deepEqual(grips(i), [true, true]); const all = connected(i.id, on, p.parts); assert.ok(on.filter((x) => x.part === "dbtechnologies_drk_208" && all.has(x.id)).length, "Flugrahmen hängt nicht an der Schlinge"); }
});
test("Aussteifung spannt sich zwischen Steher und Traverse, die Schellen drehen sich passend", () => {
  const p = load("m"), T = "hofkon_290_4_2000", B = "hof_eckaussteifung_1000", post: Item = { id: "s", part: T, pos: [0, 1000, 0], rot: [0, 0, Math.SQRT1_2, Math.SQRT1_2] }, beam: Item = { id: "t", part: T, pos: [1145, 2145, 0], rot: [0, 0, 0, 1] };
  const s = findSnap([{ id: "b", part: B, pos: [-60, 1750, 120], rot: [0, 0, 0, 1] }], [post, beam], p.parts, { reach: 300, view: [0, 0, -1], grid: 100 });
  assert.ok(s); const i: Item = { id: "b", part: B, ...s.poses.get("b")! } as Item, all = [post, beam, i];
  assert.deepEqual([...connected("b", all, p.parts)].sort(), ["b", "s", "t"]);
  // Zwei parallele Traversen übereinander: die Winkel sind andere als 45°
  const upper: Item = { ...beam, id: "o", pos: [0, 3000, 0] }, lower: Item = { ...beam, id: "u", pos: [0, 2000, 0] };
  const t = findSnap([{ id: "b", part: B, pos: [-300, 2100, 120], rot: [0, 0, Math.sin(Math.PI / 5), Math.cos(Math.PI / 5)] }], [upper, lower], p.parts, { reach: 400, view: [0, 0, -1], grid: 100 });
  assert.ok(t); const k = { id: "b", part: B, ...t.poses.get("b")! } as Item;
  assert.equal(connected("b", [upper, lower, k], p.parts).size, 3); assert.notEqual(k.joints!.schelle_a, 0);
});
test("Steelflex sitzt auf zwei Gurten, dreht sich zur Traverse, und Angehängtes geht beim Wechsel der Anschlagart mit", () => {
  const p = load("m"), T = "hofkon_290_4_2000", S = "safetex_sx_steel_020_1m", quer: Item = { id: "t", part: T, pos: [0, 3000, 0], rot: [0, Math.SQRT1_2, 0, Math.SQRT1_2] };
  const s = findSnap([{ id: "s", part: S, pos: [30, 3100, 40], rot: [0, 0, 0, 1] }], [quer], p.parts, { reach: 200, grid: 100 });
  assert.ok(s); const sling = { id: "s", part: S, ...s.poses.get("s")! } as Item;
  assert.equal(sling.pos[1], 3120); assert.ok(connected("s", [quer, sling], p.parts).has("t"));
  const drop = worldDocks([sling], p.parts)[0].at, low: Item = { id: "k", part: "greenpin_g4161_2000", pos: drop.toArray() as Vec3, rot: [0, 0, 0, 1] };
  const go = follow(sling, { ...sling, hitch: "geschnuert" }, [quer, sling, low], p.parts);
  assert.deepEqual([...go.keys()], ["k"]); assert.equal(Math.round(go.get("k")!.pos[1] - low.pos[1]), 280 - 803);
});
test("Kaputte Stellungen werden abgelehnt", () => { const p = load("m"); p.items[0].joints = { a: "x" as never }; assert.throws(() => readPlan(JSON.stringify(p))); });

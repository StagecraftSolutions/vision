import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { activeItems, extent, materials, readPlan, type Item, type Plan, type Vec3 } from "../src/core/plan.ts";
import { fromArticle } from "../src/core/parts.ts";
import { feet } from "../src/core/feet.ts";
import { connected, freeDocks, worldDocks } from "../src/core/snap.ts";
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
    const p = load(s), n = count(p);
    assert.equal(n.nivtec_podest_200x100, decks); assert.equal(feet(activeItems(p), p.parts).length, legs);
    assert.equal(n.form_azor_s2, 4); assert.equal(n.form_mac_aura, 5); assert.equal(n.form_vio_s118, subs);
    assert.equal(n.form_vio_l208, line); assert.equal(n.form_vio_x206, undefined);
    p.choices![0].active = 1; const m = count(p);
    assert.equal(m.form_vio_x206, tops); assert.equal(m.form_vio_l208, undefined); assert.equal(m.form_vio_flug, undefined);
    assert.match(p.notes![0], /keinen Standsicherheitsnachweis/);
  });
  test(`Vorlage ${s.toUpperCase()}: Podestfläche stimmt, Traversen sind verbunden, Lampen hängen am Rohr`, () => {
    const p = load(s), on = activeItems(p), b = on.filter((i) => i.part.startsWith("nivtec_podest")).map((i) => box(p, i));
    assert.deepEqual([0, 2].map((k) => Math.round(Math.max(...b.map((x) => x.max[k])) - Math.min(...b.map((x) => x.min[k])))), [w, d]);
    // Offen bleiben nur Würfelecken, die Enden der Ausleger und der Mitteltraverse
    const open = freeDocks(on, p.parts).filter((x) => x.dock.system === "truss-hofkon-290-4" && !p.items.find((i) => i.id === x.item)!.part.includes("boxcorner"));
    assert.equal(open.length, 4);
    const roof = connected(on.find((i) => i.part.includes("boxcorner"))!.id, on, p.parts);
    for (const i of on.filter((i) => p.parts[i.part].beam || i.part === "form_vio_flug")) {
      assert.ok(connected(i.id, on, p.parts).size > 1, `${i.part} hängt frei`);
      const joint = worldDocks(on.filter((x) => p.parts[x.part].docks[0]?.system.startsWith("truss")), p.parts).filter((x) => Math.abs(x.at.y - i.pos[1]) < 200 && Math.abs(x.at.z - i.pos[2]) < 200 && Math.abs(x.axis.x) > 0.9);
      assert.ok(joint.every((x) => Math.abs(x.at.x - i.pos[0]) >= 50), `${i.part} sitzt auf einem Stoß`);
    }
    assert.ok(roof.size > 20);
  });
  test(`Vorlage ${s.toUpperCase()}: Ton, Licht, Treppe und Steher stoßen nicht aneinander`, () => {
    for (const active of [0, 1]) {
      const p = load(s); p.choices![0].active = active;
      const on = activeItems(p), solid = on.filter((i) => /^form_(vio_[lxs]|azor|mac|wash|spot|blinder|arri)|treppe|nivtec_podest|hofkon_290_4_(\d|xhd)/.test(i.part)), b = solid.map((i) => ({ i, ...box(p, i) }));
      for (const x of b) for (const y of b) {
        if (x.i.id >= y.i.id || (x.i.part === y.i.part && x.i.part.startsWith("form_vio_l208")) || (x.i.part.startsWith("hofkon") && y.i.part.startsWith("hofkon"))) continue;
        const lamp = (i: Item) => p.parts[i.part].clamp, hang = (lamp(x.i) && y.i.part.startsWith("hofkon")) || (lamp(y.i) && x.i.part.startsWith("hofkon"));
        // Hängendes ragt oben bis zum Rohr in die Traverse, die Haken der Treppe greifen unter die Bühnenkante
        assert.ok([0, 1, 2].some((k) => Math.min(x.max[k], y.max[k]) - Math.max(x.min[k], y.min[k]) < (k === 1 && hang ? 62 : x.i.part.includes("treppe") || y.i.part.includes("treppe") ? 10 : 1)), `${x.i.part} ${x.i.pos} in ${y.i.part} ${y.i.pos}`);
      }
      assert.ok(b.every((x) => x.min[1] > -1));
    }
  });
}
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

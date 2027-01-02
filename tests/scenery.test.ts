import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Quaternion, Vector3 } from "three";
import { fromArticle, type Article } from "../src/core/parts.ts";
import { activeItems, extent, materials, readPlan, scenic, type Item, type Plan } from "../src/core/plan.ts";
import { connected } from "../src/core/snap.ts";
import { weigh } from "../src/core/load.ts";

const load = (s: string): Plan => readPlan(readFileSync(new URL(`../public/vorlagen/${s}.json`, import.meta.url), "utf8"));
/** Richtung, in die ein Mikrofon zeigt */
const aim = (i: Item) => { const a = ((i.joints?.neigung ?? 0) * Math.PI) / 180; return new Vector3(Math.cos(a), Math.sin(a), 0).applyQuaternion(new Quaternion(...i.rot)); };

for (const s of ["buehne_l", "festival"]) {
  test(`${s}: Band und Publikum lassen sich einzeln abschalten`, () => {
    const p = load(s), layers = () => new Set(activeItems(p).map((i) => p.parts[i.part].layer));
    assert.ok(["backline", "gelaende", "menschen"].every((l) => layers().has(l as never)));
    p.choices!.find((c) => c.id === "band")!.active = 1; assert.ok(!layers().has("backline")); assert.ok(layers().has("menschen"));
    p.choices!.find((c) => c.id === "publikum")!.active = 1; for (const l of ["menschen", "gelaende", "baeume"] as const) assert.ok(!layers().has(l));
  });
  test(`${s}: Mikrofone sitzen auf Stativen, Topteile auf Boxen, Gitarre im Ständer`, () => {
    const p = load(s), on = activeItems(p), plug = on.filter((i) => /^mikrofon_|_topteil$|^akustikgitarre$/.test(i.part)); assert.equal(plug.length, 9);
    for (const i of plug) assert.equal(connected(i.id, on, p.parts).size, 2, i.part);
    for (const i of on.filter((x) => x.part === "mikrofon_kleinmembran")) assert.ok(aim(i).y < -0.99, "Overhead zeigt nach unten");
    for (const i of on.filter((x) => x.part === "mikrofon_gesang")) assert.ok(aim(i).z < -0.9, "Gesangsmikrofon zeigt zur Bühne");
  });
  test(`${s}: Menschen und Bäume zählen weder als Material noch als Last`, () => {
    const p = load(s), on = activeItems(p), rows = materials(p).flatMap((g) => g.rows); assert.ok(on.some((i) => scenic(p.parts[i.part])));
    assert.ok(rows.every((r) => !scenic(r.part))); assert.ok(rows.some((r) => r.part.id === "schlagzeug_5teilig"));
    const ids = new Set(on.filter((i) => scenic(p.parts[i.part])).map((i) => i.id)), { list, stands } = weigh(on, p.parts);
    assert.ok([...list, ...stands].every((l) => l.ids.every((id) => !ids.has(id))));
  });
  test(`${s}: Band steht auf den Podesten, Publikum vor der Absperrung`, () => {
    const p = load(s), on = activeItems(p), decks = on.filter((i) => i.part.startsWith("nivtec_podest")), X = Math.max(...decks.map((i) => i.pos[0])) + 1000, Z = Math.max(...decks.map((i) => i.pos[2])) + 500, front = on.find((i) => i.part.startsWith("buehnenabsperrung"))!.pos[2];
    for (const i of on.filter((x) => p.parts[x.part].layer === "backline" || /^mensch_(ges|git|bass|schlag)/.test(x.part))) { assert.ok(i.pos[1] >= 1000 && Math.abs(i.pos[0]) < X - 300 && Math.abs(i.pos[2]) < Z - 300, i.part); }
    assert.ok(front - 550 > Z); for (const i of on.filter((x) => x.part.startsWith("publikum_"))) assert.ok(i.pos[2] - extent(p.parts[i.part]).max[2] > front, i.part);
  });
}
for (const [s, heads] of [["buehne_l", 1500], ["festival", 5000]] as const) test(`${s}: ${heads} Personen im Publikum, ohne dass etwas im Weg steht`, () => {
  const p = load(s), on = activeItems(p), box = (i: Item) => { const e = extent(p.parts[i.part]), v = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => new Vector3(k & 1 ? e.max[0] : e.min[0], k & 2 ? e.max[1] : e.min[1], k & 4 ? e.max[2] : e.min[2]).applyQuaternion(new Quaternion(...i.rot)).add(new Vector3(...i.pos))); return [Math.min(...v.map((q) => q.x)), Math.max(...v.map((q) => q.x)), Math.min(...v.map((q) => q.z)), Math.max(...v.map((q) => q.z)), Math.min(...v.map((q) => q.y))]; };
  const crowd = on.filter((i) => /^publikum_/.test(i.part)); assert.equal(crowd.reduce((n, i) => n + Number(i.part.split("_")[1]), 0), heads);
  for (const i of on.filter((x) => /^(publikum|seecontainer|toolport|kabelbruecke)/.test(x.part))) assert.ok(box(i)[4] > -5, `${i.part} steht im Boden`);
  const blocks = crowd.map(box), rest = on.filter((i) => !/^publikum_|^buehnenabsperrung/.test(i.part)).map((i) => ({ i, b: box(i) }));
  for (const b of blocks) { assert.ok(Math.max(-b[0], b[1]) <= p.room.width / 2 && b[3] <= p.room.depth / 2, "im Raum"); for (const r of rest) assert.ok(r.b[4] > 2300 || r.b[0] > b[1] - 200 || r.b[1] < b[0] + 200 || r.b[2] > b[3] - 200 || r.b[3] < b[2] + 200, `${r.i.part} steht im Publikum`); }
});
test("Library: Bereiche landen in der passenden Ebene, Mikrofonstative beim Ton", () => {
  const of = (category: string, more: Partial<Article> = {}) => fromArticle({ id: "x", name: "x", category, kind: "other", dimensions: { w: 1, h: 1, d: 1 }, ...more } as Article)!.layer;
  assert.deepEqual(["backline/gitarren", "gelaende/zelte", "umgebung/menschen", "umgebung/gruppen", "umgebung/baeume", "rigging/stative"].map((c) => of(c)), ["backline", "gelaende", "menschen", "menschen", "baeume", "traversen"]);
  assert.equal(of("rigging/stative", { mount: { fits: [], provides: [{ system: "thread-38" }] } as never }), "ton");
});

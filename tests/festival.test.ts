import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { weigh } from "../src/core/load.ts";
import { activeItems, materials, readPlan, type Plan } from "../src/core/plan.ts";
import { play, validPlay, walls } from "../src/core/screen.ts";

const load = (): Plan => readPlan(readFileSync(new URL("../public/vorlagen/festival.json", import.meta.url), "utf8"));
const count = (p: Plan) => Object.fromEntries(materials(p).flatMap((g) => g.rows.map((r) => [r.part.id, r.count])));
const led = (p: Plan, n: number) => { p.choices!.find((c) => c.id === "led")!.active = n; return p; };

test("Festivalbühne: alle eigenen Lampen, Flammen, CO₂, Nebel und Hinweis", () => {
  const p = load(), n = count(p);
  for (const id of ["cameo_zenit_w600_smd", "cameo_zenit_w300", "cameo_auro_spot_z300", "cameo_azor_s2", "martin_mac_aura", "eurolite_led_ip_pix_strobe_mk2", "fos_blinder_uno_pro", "arri_650_plus"]) assert.ok(n[id] >= 4, id);
  assert.deepEqual([n.form_flamme, n.form_co2, n.form_nebel, n.form_laser], [4, 4, 2, 4]); assert.match(p.notes![0], /keinen Standsicherheitsnachweis/);
});

test("Festivalbühne: LED-Wand in drei Größen, Module ergeben je eine Fläche", () => {
  const size = (n: number) => { const p = led(load(), n); return walls(activeItems(p), p.parts).map((w) => [...w.size, ...w.px, w.items.length]); };
  assert.deepEqual(size(0).sort((a, b) => b[0] - a[0]), [[6000, 3000, 1536, 768, 36], [1000, 3500, 256, 896, 8], [1000, 3500, 256, 896, 8]]);
  assert.deepEqual(size(1), [[4000, 2500, 1024, 640, 24]]); assert.deepEqual(size(2), []);
});

test("Festivalbühne: Wand hängt samt Flybars am Tor, nichts überlastet, fehlende Gewichte bleiben offen", () => {
  const p = load(), items = activeItems(p), { list, stands } = weigh(items, p.parts);
  assert.ok(list.every((l) => l.state !== "over")); const gate = list.find((l) => l.truss && !l.on.some((id) => p.parts[items.find((i) => i.id === id)!.part].id.includes("azor")) && l.kg > 500)!;
  assert.ok(Math.abs(gate.kg - (36 * 13.3 + 6 * 8.3)) < 0.5); assert.equal(gate.missing, 12);
  assert.ok(!stands.some((s) => s.ids.some((id) => items.find((i) => i.id === id)!.part.startsWith("dmt_"))), "ein Modul hängt frei");
});

test("LED-Wand: andere Einstellung trennt, Lücke und Ecke verbinden nicht, Einstellung bleibt gespeichert", () => {
  const p = led(load(), 1), items = activeItems(p).filter((i) => p.parts[i.part].screen), one = items[0]; one.play = { show: "test", dim: 20 };
  assert.equal(walls(items, p.parts).length, 2); assert.deepEqual(readPlan(JSON.stringify(p)).items.find((i) => i.id === one.id)!.play, { show: "test", dim: 20 });
  const at = (x: number, y: number) => ({ ...structuredClone(one), id: `${x}-${y}`, pos: [x, y, 0] as [number, number, number] });
  const [, h] = p.parts[one.part].screen!.size; assert.equal(walls([at(0, 0), at(500, h)], p.parts).length, 2); assert.equal(walls([at(0, 0), at(520, 0)], p.parts).length, 2); assert.equal(walls([at(0, 0), at(500, 0)], p.parts).length, 1);
  assert.deepEqual(play({}), { show: "verlauf", dim: 60 }); assert.ok(!validPlay({ dim: 101 })); assert.ok(!validPlay({ show: "film" } as never));
});

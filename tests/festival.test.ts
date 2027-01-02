import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { arrange, arrayOf, guide, itemsOf, place, plannerOf, pressFor, setupOf, sideOf } from "../src/core/array.ts";
import { weigh } from "../src/core/load.ts";
import { fromArticle } from "../src/core/parts.ts";
import { activeItems, materials, readPlan, type Plan } from "../src/core/plan.ts";
import { play, region, validPlay, walls } from "../src/core/screen.ts";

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
  assert.ok(list.every((l) => l.state !== "over")); const gate = list.find((l) => l.truss && l.on.some((id) => items.find((i) => i.id === id)!.part.startsWith("dmt_")) && !l.on.some((id) => p.parts[items.find((i) => i.id === id)!.part].id.includes("azor")) && l.kg > 500)!;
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

test("Festivalbühne: je Seite 8 KSL8 am Kettenzug im eigenen Turm, Lasten belegt, Hinweis auf ArrayCalc", () => {
  const p = load(); p.choices!.find((c) => c.id === "delay")!.active = 1; // die Delay-Tower prüft scaffold.test.ts
  const items = activeItems(p), frames = items.filter((i) => i.part === "dbaudio_z5721"); assert.equal(frames.length, 2);
  for (const f of frames) {
    const a = arrayOf(f.id, items, p.parts)!, to = setupOf(a, p.parts), side = sideOf([a.frame, ...a.modules], p.parts, to); assert.ok(a.free); assert.equal(a.modules.length, 8);
    assert.deepEqual(to.pins, [0, 1, 2, 3, 4, 5, 6, 7]); assert.equal(side.kg, 8 * 58 + 60); assert.equal(side.limit, 1440); assert.equal(side.open, 0); assert.ok(side.low > 4 && side.high < 8.3, `${side.low} bis ${side.high}`);
    // 26 Löcher im Abstand 40 mm, Loch 1 vorn
    assert.equal(side.frame.holes.length, 26); assert.ok(Math.abs(Math.hypot(side.frame.holes[0][0] - side.frame.holes[25][0], side.frame.holes[0][1] - side.frame.holes[25][1]) - 1) < 1e-3);
    const g = guide(side, p.parts[f.part], to, { from: 2, to: 30, ear: 1.6 }, 1); assert.equal(plannerOf(p.parts[f.part]), "d&b ArrayCalc"); assert.match(g.steps[0], /ArrayCalc/); assert.ok(g.checks.some((c) => /685 kg/.test(c))); assert.ok(!g.steps.some((s) => /RDNet|Composer/.test(s)));
  }
  const { list } = weigh(items, p.parts), hoist = list.filter((l) => l.ids.some((id) => items.find((i) => i.id === id)!.part.startsWith("chainmaster"))); assert.equal(hoist.length, 2); assert.ok(hoist.every((l) => l.state === "fits" && l.kg === 524));
});

test("Festivalbühne: SL-SUB oder V-GSUB, dazwischen mindestens 60 cm", () => {
  for (const [value, id, n] of [[0, "dbaudio_sl_sub", 6], [1, "dbaudio_v_gsub", 8]] as const) {
    const p = load(); p.choices!.find((c) => c.id === "bass")!.active = value; const w = p.parts[id].size[0], x = activeItems(p).filter((i) => p.parts[i.part].id.includes("sub")).map((i) => { assert.equal(i.part, id); return i.pos[0]; }).sort((a, b) => a - b);
    assert.equal(x.length, n); for (let i = 1; i < n; i++) assert.ok(x[i] - x[i - 1] - w >= 600);
  }
});

test("LED-Wand: eigener Inhalt steht nur mit Art und Name im Plan und wird richtig beschnitten", () => {
  const media = { id: "12-film.mp4", kind: "video", name: "film.mp4" } as const;
  assert.deepEqual(play({ play: { show: "eigen", media } }), { show: "eigen", dim: 60, fit: "voll", media });
  assert.deepEqual(play({ play: { show: "test", media, fit: "ganz" } }), { show: "test", dim: 60 });   // ein Muster trennt die Wand nicht
  assert.ok(validPlay({ show: "eigen", media, fit: "ganz" })); assert.ok(!validPlay({ media: { ...media, kind: "radio" } } as never)); assert.ok(!validPlay({ media: null } as never)); assert.ok(!validPlay({ fit: "schief" } as never));
  const cut = (fit: "voll" | "ganz" | "strecken") => region({ fit }, [6000, 3000], [1600, 1600]); assert.deepEqual(cut("voll"), [0, 0.25, 1, 0.5]); assert.deepEqual(cut("ganz"), [-0.5, 0, 2, 1]); assert.deepEqual(cut("strecken"), [0, 0, 1, 1]); assert.deepEqual(region({ map: [0.1, 0.2, 0.3, 0.4] }, [1, 1], [1, 1]), [0.1, 0.2, 0.3, 0.4]); assert.ok(!validPlay({ map: [0, 0, 0, 1] }));
  const p = led(load(), 0), items = activeItems(p).filter((i) => p.parts[i.part].screen), n = walls(items, p.parts).length; for (const i of items) i.play = { show: "eigen", media: { ...media } };
  assert.equal(walls(items, p.parts).length, n);
});

test("KSL auf Kompression: Rahmen unter Element 8, Winkel bleiben, Gewicht und Anleitung passen, zurück auf Zug räumt auf", () => {
  const p = load(), set = fromArticle(JSON.parse(readFileSync(new URL("./kompression.json", import.meta.url), "utf8")))!, f = activeItems(p).find((i) => i.part === "dbaudio_z5721")!;
  const a = arrayOf(f.id, activeItems(p), p.parts)!, to = setupOf(a, p.parts), before = p.items.length; assert.equal(pressFor(a, p.parts, [])?.id, undefined); assert.equal(pressFor(a, p.parts, [set])!.id, set.id);
  p.parts[set.id] = set; place(p.items, a, arrange(a, { ...to, press: set.id }, activeItems(p), p.parts)); assert.equal(p.items.length, before + 1);
  const b = arrayOf(f.id, activeItems(p), p.parts)!, now = setupOf(b, p.parts), side = sideOf(itemsOf(b), p.parts, now); assert.equal(b.modules.length, 8); assert.ok(b.free); assert.deepEqual(now, { ...to, press: set.id }); assert.equal(arrayOf(b.press!.id, activeItems(p), p.parts)!.frame.id, f.id);
  assert.equal(side.kg, 8 * 58 + 60 + 41); assert.equal(side.press!.max, 1000); const [top, end] = side.press!.chain; assert.ok(top[0] < 0 && end[0] < 0 && top[1] - end[1] > 2, `${top} ${end}`);
  assert.ok(Math.abs(side.elements[7].angle - side.elements[0].angle + 28) < 0.2); assert.ok(readPlan(JSON.stringify(p)).items.some((i) => i.part === set.id));
  const g = guide(side, p.parts[f.part], now, { from: 2, to: 30, ear: 1.6 }, 1); assert.ok(g.steps.some((s) => /höchstens 1.000 kg/.test(s))); assert.ok(g.parts.some((x) => x.name === set.name)); assert.equal(g.rows.length, 8);
  const more = arrange(b, { ...now, pins: [...now.pins, 7] }, activeItems(p), p.parts); assert.equal(more.length, 11); assert.equal(more.at(-1)!.id, b.press!.id);
  const { press: _, ...pull } = now; place(p.items, b, arrange(b, pull, activeItems(p), p.parts)); assert.equal(p.items.length, before); assert.equal(arrayOf(f.id, activeItems(p), p.parts)!.press, undefined);
});

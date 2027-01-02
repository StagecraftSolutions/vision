import assert from "node:assert/strict";
import { test } from "node:test";
import { BoxGeometry, Matrix4, Quaternion, SphereGeometry, Vector3, type BufferGeometry } from "three";
import { Drone, IDLE, Lesson, PAD, RADIO, read, SIZE, switched, TUNE, tuned, validLayout, type Sticks, type Tune } from "../src/core/flight.ts";
import { Hull, pushOut, type Body } from "../src/core/hull.ts";

const t = (o: Partial<Tune> = {}): Tune => ({ ...TUNE, ...o }), floor = (p: Vector3, r: number) => (p.y < r ? ((p.y = r), new Vector3(0, 1, 0)) : null);
const ready = (y = 5) => { const d = new Drone(); d.place(new Vector3(0, y, 0), 0); d.armed = true; return d; };
const run = (d: Drone, s: Partial<Sticks>, o: Partial<Tune>, sec: number, fps = 60, sprung = false) => { for (let i = 0; i < sec * fps; i++) d.fly({ ...IDLE, ...s }, t(o), 1 / fps, sprung, floor); return d; };
const body = (g: BufferGeometry, m = new Matrix4()): Body => { g.computeBoundingBox(); const hull = new Hull({ at: g.getAttribute("position").array, index: g.index?.array ?? null }); return { hull: () => hull, matrix: m, inverse: m.clone().invert(), box: g.boundingBox!.clone().applyMatrix4(m) }; };

test("Knüppel: Mitte ist tot, Anschlag ist eins, Gas ohne Feder läuft von unten bis oben", () => {
  assert.deepEqual(read(PAD, [0, 0.01, 0, -1]), { gas: 0, gier: 0, nick: 1, roll: 0 });
  const r = read(RADIO, [1, -1, -1, 0]); assert.deepEqual(r, { gas: -1, gier: 0, nick: -1, roll: 1 }); assert.equal(read(RADIO, [0, 0, 0, 0]).gas, 0); assert.equal(read(RADIO, []).gas, 0);
});
test("Einrichten lernt Achsen in beliebiger Reihenfolge, umgedreht und mit Versatz", () => {
  const rest = [0.1, 0, 1, 0, -1], l = new Lesson(rest), hold = (axis: number, v: number) => { const a = [...rest]; a[axis] = v; for (let i = 0; i < 30; i++) l.feed(a, 0.02); for (let i = 0; i < 3; i++) l.feed(rest, 0.02); };
  hold(2, -1); assert.equal(l.step, 1); hold(3, -0.9); hold(0, 0.9); hold(1, 1); const m = l.layout()!; assert.ok(validLayout(m)); assert.equal(m.sprung, false);
  assert.deepEqual(read(m, [0.9, 1, -1, -0.9]), { gas: 1, gier: 1, nick: 1, roll: 1 }); const back = read(m, rest); assert.ok(Math.abs(back.gas + 1) < 1e-9); assert.equal(Math.abs(back.gier) + Math.abs(back.nick) + Math.abs(back.roll), 0);
});
test("Ein Knüppel zählt erst nach kurzem Halten und nicht doppelt, solange er oben bleibt", () => {
  const l = new Lesson([0, 0, 0, 0]); l.feed([1, 0, 0, 0], 0.1); l.feed([0, 0, 0, 0], 0.1); assert.equal(l.step, 0); for (let i = 0; i < 100; i++) l.feed([1, 0, 0, 0], 0.02); assert.equal(l.step, 1); assert.ok(l.waits);
});
test("Neustart: Knopf oder Schalter, aber kein Knüppel", () => {
  const was = { axes: [0, 0, -1], buttons: [false, false] }; assert.equal(switched(was, { axes: [0, 0, -1], buttons: [false, true] }), "1"); assert.equal(switched(was, { axes: [1, 0, 1], buttons: [false, false] }, [0]), "a2"); assert.equal(switched(was, was), undefined);
});
test("Gespeicherte Einstellungen bleiben in den Grenzen", () => { assert.deepEqual(tuned(null), TUNE); const x = tuned({ tilt: 900, mode: "acro", fov: "x" }); assert.equal(x.tilt, 50); assert.equal(x.mode, "acro"); assert.equal(x.fov, TUNE.fov); assert.ok(!validLayout({ lanes: {} })); });

test("Erst mit Gas unten geht es los", () => {
  const d = new Drone(); d.place(new Vector3(0, 1, 0), 0); run(d, { gas: 1 }, { mode: "acro" }, 0.5); assert.ok(!d.armed); assert.equal(d.pos.y, 1); run(d, { gas: -1 }, { mode: "acro" }, 0.1); assert.ok(d.armed);
});
test("Ruhig: hält die Höhe, fliegt nach vorn bis zum Höchsttempo und bleibt stehen", () => {
  const d = run(ready(), {}, {}, 2); assert.ok(Math.abs(d.pos.y - 5) < 1e-6); run(d, { nick: 1 }, { speed: 6 }, 4); assert.ok(Math.abs(d.vel.z + 6) < 0.1); assert.ok(Math.abs(d.vel.x) < 1e-6); run(d, {}, { speed: 6 }, 3); assert.ok(d.vel.length() < 0.05);
});
test("Richtungen stimmen: rechts drehen, rechts fliegen, steigen", () => {
  const d = run(ready(), { roll: 1 }, {}, 1); assert.ok(d.pos.x > 1); const e = run(ready(), { gier: 1 }, {}, 0.5), f = new Vector3(0, 0, -1).applyQuaternion(e.att); assert.ok(f.x > 0.3); assert.ok(run(ready(), { gas: 1 }, {}, 1).pos.y > 6);
  for (const mode of ["stabil", "acro"] as const) { const s = { mode, hover: 50 }; assert.ok(run(ready(50), { roll: 0.5 }, s, 0.3).vel.x > 0.1, mode); assert.ok(run(ready(50), { nick: 0.5 }, s, 0.3).vel.z < -0.1, mode); const y = new Vector3(0, 0, -1).applyQuaternion(run(ready(50), { gier: 0.5 }, s, 0.3).att); assert.ok(y.x > 0.1, mode); }
});
test("Stabil: schwebt bei der eingestellten Gasstellung und richtet sich wieder auf", () => {
  const d = run(ready(20), { gas: 0.4 * 2 - 1 }, { mode: "stabil", hover: 40 }, 3); assert.ok(Math.abs(d.pos.y - 20) < 0.01); run(d, { roll: 1, gas: -0.2 }, { mode: "stabil" }, 0.5); run(d, { gas: -0.2 }, { mode: "stabil" }, 1); assert.ok(new Vector3(0, 1, 0).applyQuaternion(d.att).y > 0.999);
});
test("Acro: eine Rolle am Anschlag dreht so schnell wie eingestellt, losgelassen bleibt die Lage", () => {
  const d = run(ready(50), { roll: 1, gas: 0 }, { mode: "acro", rate: 360 }, 0.25, 240), up = () => new Vector3(0, 1, 0).applyQuaternion(d.att); const a = (Math.atan2(up().x, up().y) * 180) / Math.PI; assert.ok(a > 70 && a < 92, String(a)); run(d, {}, { mode: "acro" }, 0.3); const q = d.att.clone(); run(d, {}, { mode: "acro" }, 0.5); assert.ok(q.angleTo(d.att) < 0.02);
});
test("Gleicher Flug bei 30 und 144 Bildern je Sekunde", () => {
  const s = { nick: 0.4, roll: 0.2, gas: 0.1 }, a = run(ready(20), s, { mode: "stabil" }, 1, 30), b = run(ready(20), s, { mode: "stabil" }, 1, 144); assert.ok(a.pos.distanceTo(b.pos) < 0.15, String(a.pos.distanceTo(b.pos)));
});
test("Am Boden bleibt sie liegen und richtet sich auf", () => {
  const d = ready(1); d.att.copy(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 3)); run(d, { gas: -1 }, { mode: "acro" }, 6); assert.ok(Math.abs(d.pos.y - SIZE) < 0.01); assert.ok(d.vel.length() < 0.1); assert.ok(new Vector3(0, 1, 0).applyQuaternion(d.att).y > 0.99); assert.ok(Number.isFinite(d.pos.x));
});

test("Anstoßen: aus einer Wand heraus, auch verschoben und vergrößert", () => {
  const wall = body(new BoxGeometry(1, 1, 1), new Matrix4().makeScale(200, 3000, 5000).setPosition(1000, 1500, 0)), p = new Vector3(800, 1500, 300), n = pushOut([wall], p, 150)!; assert.ok(n.x < -0.99); assert.ok(Math.abs(p.x - 750) < 1); assert.equal(pushOut([wall], new Vector3(700, 1500, 0), 150), null);
  const corner = pushOut([wall, body(new BoxGeometry(5000, 200, 5000), new Matrix4().setPosition(0, -100, 0))], p.set(800, 100, 0), 150)!; assert.ok(corner.x < 0 && corner.y > 0); assert.ok(p.x <= 751 && p.y >= 149);
});
test("Baum findet dieselben Dreiecke wie alle durchzusehen", () => {
  const g = new SphereGeometry(1000, 40, 30), b = body(g), at = new Vector3(600, 700, 390), p = at.clone(); assert.ok(pushOut([b], p, 150)); assert.ok(p.length() > at.length()); assert.equal(pushOut([b], new Vector3(0, 0, 0), 150), null); assert.equal(pushOut([body(g.toNonIndexed())], new Vector3(0, 1100, 0), 150)!.y > 0.99, true);
});
test("Mit 15 m/s gegen eine dünne Wand: kein Durchschlagen", () => {
  const wall = body(new BoxGeometry(10000, 10000, 20), new Matrix4().setPosition(0, 5000, -5000)), d = ready(3); d.vel.set(0, 0, -15); for (let i = 0; i < 90; i++) d.fly({ ...IDLE, nick: 1 }, t({ speed: 15 }), 1 / 30, false, (p, r) => { const q = p.clone().multiplyScalar(1000), n = pushOut([wall], q, r * 1000); if (n) p.copy(q).multiplyScalar(0.001); return n; }); assert.ok(d.pos.z > -5, String(d.pos.z)); assert.ok(d.pos.z < -4);
});

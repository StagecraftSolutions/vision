import assert from "node:assert/strict";
import { createSocket } from "node:dgram";
import test from "node:test";
import { artDmx, Desk, sacn, start } from "../bridge/bridge.mjs";
import { drive, driven, modeOf, type DmxMode } from "../src/core/dmx.ts";
import type { Item } from "../src/core/plan.ts";

const fn = (attr: string, more = {}) => ({ attr, from: 0, to: 255, ...more }), ch = (at: number[], attr: string, functions = [fn(attr)], more = {}) => ({ at, attr, functions, ...more });
const SPOT: DmxMode = { name: "Spot", n: 12, channels: [ch([1, 2], "Pan", [fn("Pan", { phys: [-270, 270] })], { part: "drehung" }), ch([3], "Tilt", [fn("Tilt", { phys: [-135, 135] })], { part: "neigung" }), ch([4, 5], "Dimmer"),
  ch([6], "Shutter1", [fn("Shutter1", { name: "Offen", to: 5 }), fn("Shutter1", { name: "Zu", from: 6, to: 10 }), fn("Shutter1Strobe", { from: 11, phys: [1, 20] })]), ch([7], "ColorSub_C"), ch([8], "ColorSub_M"), ch([9], "ColorSub_Y"),
  ch([10], "Gobo1", [fn("Gobo1", { sets: [{ name: "Offen", from: 0, to: 9, slot: 1 }, { name: "G3", from: 10, to: 255, slot: 4 }] })]), ch([11], "Zoom", [fn("Zoom", { phys: [5, 50] })]), ch([12], "Dimmer", undefined, { part: "aura" })] };
const at = (v: number[], a = 1) => { const d = new Uint8Array(512); d.set(v, a - 1); return d; };
test("Spot: Kopf, Dimmer mit 16 Bit, Shutter, CMY, Gobo und Zoom, Nebenlicht zählt nicht", () => {
  const r = drive(SPOT, at([128, 0, 255, 255, 255, 0, 255, 0, 0, 20, 0, 0], 101), 101); assert.ok(Math.abs(r.light.pan!) < 1.1); assert.equal(r.light.tilt, 135); assert.equal(r.light.dim, 100); assert.equal(r.light.strobe, 0); assert.equal(r.color, "#00ffff"); assert.equal(r.light.gobo, 3); assert.equal(r.light.zoom, 5);
  assert.equal(drive(SPOT, at([0, 0, 0, 255, 255, 8]), 1).light.dim, 0, "Shutter zu"); assert.ok(drive(SPOT, at([0, 0, 0, 255, 255, 255]), 1).light.strobe! > 5); assert.ok(Math.abs(drive(SPOT, at([0, 0, 0, 127, 255]), 1).light.dim! - 50) < 0.3);
});
test("Pixel: Ohne eigenen Dimmer zählt das Mittel der Zellen, Farbe normiert", () => {
  const m: DmxMode = { name: "Pixel", n: 6, channels: [1, 2].flatMap((p) => ["R", "G", "B"].map((c, k) => ch([(p - 1) * 3 + k + 1], `ColorAdd_${c}`, undefined, { part: `pixel_${p}` }))) };
  assert.deepEqual(drive(m, at([255, 0, 0, 0, 0, 0]), 1), { light: { dim: 50, strobe: 0 }, color: "#ff0000" }); assert.equal(drive(m, at([]), 1).light.dim, 0);
});
test("Nur Lampen mit Adresse, Belegung und empfangenem Universum folgen", () => {
  const l = (id: string, patch?: Item["patch"]) => ({ id, part: "spot", pos: [0, 0, 0], rot: [0, 0, 0, 1], patch }) as Item, modes = new Map([["spot", [SPOT, { name: "Ohne", n: 4, channels: [] }]]]);
  const r = driven([l("a", { u: 1, a: 1, n: 12, mode: "Spot" }), l("b", { u: 2, a: 1, n: 12, mode: "Spot" }), l("c"), l("d", { u: 1, a: 20, n: 4, mode: "Ohne" }), l("e", { u: 1, a: 510, n: 12 })], modes, new Map([[1, at([1])]]));
  assert.deepEqual([...r.on.keys()], ["a"]); assert.deepEqual(r.blind.map((i) => i.id), ["d", "e"]); assert.equal(modeOf(l("x", { n: 12 }), modes.get("spot")), SPOT);
});
const artPacket = (u: number, v: number[]) => { const b = Buffer.alloc(18 + v.length); b.write("Art-Net\0", 0, "latin1"); b.writeUInt16LE(0x5000, 8); b[11] = 14; b.writeUInt16LE(u, 14); b.writeUInt16BE(v.length, 16); b.set(v, 18); return b; };
const acnPacket = (u: number, v: number[], prio = 100, opt = 0) => { const b = Buffer.alloc(126 + v.length); b.write("ASC-E1.17", 4, "latin1"); b.writeUInt32BE(4, 18); b.writeUInt32BE(2, 40); b[108] = prio; b[112] = opt; b.writeUInt16BE(u, 113); b[117] = 2; b.writeUInt16BE(v.length + 1, 123); b.set(v, 126); return b; };
test("Art-Net und sACN lesen, Vorrang nach Priorität", () => {
  assert.equal(artDmx(artPacket(3, [1, 2]))!.u, 3); assert.equal(artDmx(Buffer.from("quatsch")), null); assert.equal(artDmx(artPacket(0, [1, 2]).subarray(0, 19)), null); const s = sacn(acnPacket(7, [9, 8], 150))!; assert.deepEqual([s.u, [...s.data], s.prio, s.end], [7, [9, 8], 150, false]); assert.equal(sacn(acnPacket(1, [1], 100, 0x80)), null);
  const d = new Desk(), put = (v: number, source: string, prio: number, now: number) => d.put(1, [v], { source, prio, now }); assert.ok(put(1, "a", 100, 0)); assert.ok(!put(1, "a", 100, 1)); assert.ok(!put(5, "b", 50, 100), "niedriger"); assert.ok(put(5, "b", 50, 5000), "erste Quelle schweigt");
});
test("Vermittler: Paket aus dem Netz kommt im WebSocket an, fremde Seiten werden abgewiesen", async () => {
  const logs: string[] = [], s = start({ port: 0, artnetPort: 0, sacnPort: 0, origins: ["https://erlaubt.example"], log: (t: string) => logs.push(t) }); await new Promise((r) => s.web.once("listening", r)); const url = `ws://127.0.0.1:${(s.web.address() as { port: number }).port}`, udp = createSocket("udp4");
  const WS = WebSocket as unknown as new (u: string, o: object) => WebSocket; const open = (origin: string) => new Promise<WebSocket | null>((r) => { const w = new WS(url, { headers: { origin } }); w.binaryType = "arraybuffer"; w.onopen = () => r(w); w.onerror = () => r(null); });
  try {
    assert.equal(await open("https://fremd.example"), null); const w = (await open("https://erlaubt.example"))!; assert.ok(w); w.send(JSON.stringify({ universes: [1] })); const got = new Promise<ArrayBuffer>((r) => { w.onmessage = (e) => r(e.data as ArrayBuffer); });
    udp.send(artPacket(0, [11, 22, 33, 44]), s.art.address().port, "127.0.0.1"); const b = Buffer.from(await got); assert.equal(b.length, 514); assert.deepEqual([...b.subarray(0, 6)], [0, 1, 11, 22, 33, 44]); w.close();
  } finally { udp.close(); s.stop(); }
});

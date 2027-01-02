import assert from "node:assert/strict";
import test from "node:test";
import { bgra, HEAD, i420, Ndi, places } from "../bridge/ndi.mjs";
import { start } from "../bridge/bridge.mjs";
import { validPlay } from "../src/core/screen.ts";

test("NDI: UYVY mit Zeilenrand wird zu I420, auch bei ungerader Höhe", () => {
  const w = 4, h = 3, stride = 12, src = new Uint8Array(stride * h).fill(99); for (let y = 0; y < h; y++) for (let x = 0; x < w; x += 2) src.set([10 + y, 100 + y * 10 + x, 20 + y, 101 + y * 10 + x], y * stride + x * 2);
  const b = i420(src, w, h, stride); assert.equal(b.length, HEAD + 12 + 4 + 4); assert.deepEqual([b.readUInt32LE(0), b.readUInt32LE(4), b.readUInt32LE(8)], [4, 3, 0]);
  assert.deepEqual([...b.subarray(HEAD)], [100, 101, 102, 103, 110, 111, 112, 113, 120, 121, 122, 123, 10, 10, 12, 12, 20, 20, 22, 22]);
  const a = bgra(Buffer.from([1, 2, 3, 4, 0, 0, 5, 6, 7, 8, 0, 0]), 1, 2, 6); assert.deepEqual([...a.subarray(HEAD)], [1, 2, 3, 4, 5, 6, 7, 8]); assert.equal(a.readUInt32LE(8), 1);
});
test("NDI: Laufzeit wird nur an festen Orten gesucht, ohne sie kommt eine klare Auskunft", async () => {
  assert.ok(places("win32", { NDI_RUNTIME_DIR_V6: "C:\\N" }, "x64")[0].endsWith("Processing.NDI.Lib.x64.dll")); assert.ok(places("darwin", {}).includes("/usr/local/lib/libndi.dylib")); assert.equal(places("linux", { NDI_RUNTIME_DIR_V6: "/n" })[0], "/n/libndi.so.6");
  const n = new Ndi(() => {}, { files: [] }), said: string[] = [], w = n.open({ text: (t) => { said.push(t); }, data: () => assert.fail() }); await w.said('{"open":"X (Y)"}'); await w.said('{"next":true}'); await w.said("kein JSON"); w.close(); n.stop();
  const m = JSON.parse(said[0]); assert.deepEqual(m.sources, []); assert.ok(["laufzeit", "alt"].includes(m.why)); assert.deepEqual(n.receiving, []); assert.ok(validPlay({ show: "eigen", media: { id: "ndi-A (B)", kind: "ndi", name: "A (B)" } }));
});
test("NDI: der Vermittler antwortet nur erlaubten Seiten", async () => {
  const b = start({ port: 0, artnetPort: 0, sacnPort: 0, log: () => {} }); await new Promise((r) => b.web.once("listening", r)); const WS = WebSocket as unknown as new (u: string, o: object) => WebSocket, at = `ws://127.0.0.1:${(b.web.address() as { port: number }).port}/ndi`;
  const ask = (origin: string) => new Promise<string>((r) => { const w = new WS(at, { headers: { origin } }); w.onmessage = (e) => { r(String(e.data)); w.close(); }; w.onerror = () => r(""); });
  try { assert.equal(await ask("https://boese.example"), ""); assert.ok(Array.isArray(JSON.parse(await ask("http://localhost:5173")).sources)); assert.equal(b.info().clients, 0); } finally { b.stop(); }
});

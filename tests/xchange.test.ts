import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { frame, start, unframe } from "../bridge/bridge.mjs";
import { dns, Exchange, pack, reader, undns } from "../bridge/xchange.mjs";

const until = async (f: () => unknown, ms = 8000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error("dauert zu lange"); await new Promise((r) => setTimeout(r, 20)); } };
const zip = (t: string) => Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.from(t)]), A = "aaaaaaaa-0000-4000-8000-000000000001", B = "bbbbbbbb-0000-4000-8000-000000000002";

test("MVR-xchange: Pakete kommen auch zerstückelt an, Fremdes wird abgelehnt", () => {
  const got: unknown[] = [], read = reader((t, d) => got.push(t ? d.toString() : d)), all = Buffer.concat([pack({ Type: "MVR_JOIN" }), pack(Buffer.from("Datei"), 1)]); assert.equal(all.readUInt32BE(0), 778682); assert.equal(all.readUInt32BE(8), 0); assert.equal(all.readUInt32BE(12), 1);
  for (let i = 0; i < all.length; i += 7) assert.ok(read(all.subarray(i, i + 7))); assert.deepEqual(got, [{ Type: "MVR_JOIN" }, "Datei"]); assert.equal(reader(() => {})(Buffer.alloc(40, 1)), false);
  // Zwei Pakete, eine Nachricht
  const two = [pack(Buffer.from("halb "), 1), pack(Buffer.from("ganz"), 1)]; two.forEach((b, k) => { b.writeUInt32BE(k, 8); b.writeUInt32BE(2, 12); }); got.length = 0; read(Buffer.concat(two)); assert.deepEqual(got, ["halb ganz"]);
});
test("mDNS: Namen mit Verweisen, kaputte Pakete ohne Absturz", () => {
  const m = undns(dns([["_mvrxchange", "_tcp", "local"]], [{ name: ["Halle 1", "_mvrxchange", "_tcp", "local"], type: 16, ttl: 120, data: Buffer.concat([Buffer.from([14]), Buffer.from("StationName=Zä".slice(0, 13))]) }]))!; assert.deepEqual(m.q[0].name, ["_mvrxchange", "_tcp", "local"]); assert.equal(m.a[0].name[0], "Halle 1");
  assert.equal(undns(Buffer.from([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0xc0, 12])), null); assert.equal(undns(Buffer.from([1, 2])), null);
});
test("Zwei Stationen im Netz finden sich, tauschen Stände und melden sich ab", async () => {
  const mdns = { port: 45353, nets: ["127.0.0.1"] }, a = new Exchange(() => {}, { mdns }), b = new Exchange(() => {}, { mdns });
  try {
    a.browse(); await b.join({ group: "Halle", id: B, name: "Pult" }); const first = b.share(zip("eins"), "eins.mvr", ""); await until(() => a.state.groups.includes("Halle")); assert.equal(a.state.stations.length, 0);
    await a.join({ group: "Halle", id: A, name: "Vision" }); await until(() => a.state.stations[0]?.ok && a.state.commits.length && b.state.stations[0]?.ok); assert.equal(a.state.stations[0].name, "Pult"); assert.equal(a.state.commits[0].id, first); assert.equal((await a.fetch(first)).toString("latin1", 4), "eins");
    await until(() => (b as unknown as { peers: Map<string, { port?: number }> }).peers.get(A)?.port); const big = zip("x".repeat(3e6)), id = a.share(big, "groß.mvr", "Neue Traverse"); await until(() => b.state.commits.some((c) => c.id === id)); const c = b.state.commits.find((x) => x.id === id)!; assert.deepEqual([c.name, c.comment, c.size, c.station], ["groß.mvr", "Neue Traverse", big.length, "Vision"]); assert.ok((await b.fetch(id)).equals(big));
    await b.leave(); await until(() => !a.state.stations.length); assert.equal(a.state.commits.length, 1);
  } finally { await a.stop(); await b.stop(); }
});
test("Austausch über einen WebSocket-Dienst und durch den Vermittler bis zum Browser", async () => {
  // Kleiner Dienst mit einer fremden Station, die einen Stand anbietet
  const seen: { Type: string; FileName?: string }[] = [], file = zip("vom Dienst"), F = "cccccccc-0000-4000-8000-000000000003", web = createServer();
  web.on("upgrade", (q, s) => { s.write(`HTTP/1.1 101 x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash("sha1").update(`${q.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64")}\r\n\r\n`); let rest: Buffer = Buffer.alloc(0); s.on("error", () => {});
    s.on("data", (b: Buffer) => { const r = unframe(Buffer.concat([rest, b])); if (!r) return s.destroy(); rest = r.rest; for (const m of r.out) if (m.op === 1) { const j = JSON.parse(m.data.toString()); seen.push(j); if (j.Type === "MVR_JOIN") s.write(frame(Buffer.from(JSON.stringify({ Type: "MVR_JOIN_RET", OK: true, StationName: "Dienst", StationUUID: A, Commits: [{ Type: "MVR_COMMIT", FileUUID: F, StationUUID: B, FileName: "d.mvr", FileSize: file.length }] })), 1)); if (j.Type === "MVR_REQUEST") s.write(frame(file, 2)); } else if (m.op === 8) s.destroy(); }); });
  await new Promise<void>((r) => web.listen(0, "127.0.0.1", r)); const port = (x: { address(): unknown }) => (x.address() as { port: number }).port;
  const br = start({ port: 0, artnetPort: 0, sacnPort: 0, log: () => {}, mdns: { port: 45354, nets: ["127.0.0.1"] } }); await new Promise((r) => br.web.once("listening", r)); const at = `127.0.0.1:${port(br.web)}`, origin = "http://localhost:5173", WS = WebSocket as unknown as new (u: string, o: object) => WebSocket, w = new WS(`ws://${at}/mvr`, { headers: { origin } });
  let state = { url: "", commits: [] as { id: string; name: string }[] }; w.onmessage = (e) => { state = JSON.parse(e.data as string); }; await new Promise<void>((r) => { w.onopen = () => r(); });
  try {
    w.send(JSON.stringify({ join: { url: `ws://127.0.0.1:${port(web)}`, name: "Vision", id: "dddddddd-0000-4000-8000-000000000004" } })); await until(() => state.commits.length); assert.equal(state.commits[0].name, "d.mvr");
    const r = await fetch(`http://${at}/mvr/${F}`, { headers: { origin } }); assert.equal(r.headers.get("access-control-allow-origin"), origin); assert.ok(Buffer.from(await r.arrayBuffer()).equals(file)); assert.equal((await fetch(`http://${at}/mvr/${F}`, { headers: { origin: "https://fremd.example" } })).status, 403);
    assert.equal((await fetch(`http://${at}/mvr?name=Plan.mvr&comment=x`, { method: "POST", headers: { origin }, body: new Uint8Array(zip("von Vision")) })).status, 200); await until(() => seen.some((m) => m.Type === "MVR_COMMIT")); assert.equal(seen.find((m) => m.Type === "MVR_COMMIT")!.FileName, "Plan.mvr"); await until(() => state.commits.length === 2);
  } finally { w.close(); br.stop(); web.closeAllConnections(); web.close(); }
});

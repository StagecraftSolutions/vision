#!/usr/bin/env node
// Prüft ein gebautes Programm auf dem System, auf dem es laufen soll: node bridge/probe.mjs <Programm> <Version>
// Startet es, schickt Art-Net, lädt eine nachgebaute NDI-Laufzeit (probe-ndi.c), schaltet den Start mit der Anmeldung ein und aus und beendet es.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createSocket } from "node:dgram";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const exe = process.argv[2], version = (process.argv[3] ?? "").replace(/^v/, ""), own = "http://127.0.0.1:9417", sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async () => (await fetch(`${own}/status`)).json(), set = async (path, m = {}) => { const r = await fetch(own + path, { method: "POST", headers: { origin: own }, body: JSON.stringify(m) }); assert.equal(r.status, 200, await r.clone().text()); return r.json(); };
const lib = mkdtempSync(join(tmpdir(), "ndi-")), file = { win32: "Processing.NDI.Lib.x64.dll", darwin: "libndi.dylib" }[process.platform] ?? "libndi.so.6"; execFileSync("gcc", ["-shared", "-fPIC", "-o", join(lib, file), fileURLToPath(new URL("probe-ndi.c", import.meta.url))], { stdio: "inherit" });
const go = () => spawn(exe, ["--still", "--port", "9417"], { stdio: "inherit", env: { ...process.env, NDI_RUNTIME_DIR_V6: lib } }), p = go(), end = new Promise((r) => p.once("exit", r)); p.once("error", (e) => { throw e; });
try {
  let s; for (let i = 0; i < 60 && !s; i++) { await sleep(500); s = await get().catch(() => null); } assert.ok(s, "antwortet nicht"); assert.equal(s.version, version); assert.ok(s.mvr, "MVR fehlt"); assert.equal(s.artnet.error, ""); assert.equal(s.sacn.error, ""); assert.match(await (await fetch(own)).text(), /--sc-accent/);
  const b = Buffer.alloc(20); b.write("Art-Net\0", 0, "latin1"); b.writeUInt16LE(0x5000, 8); b.writeUInt16BE(2, 16); const u = createSocket("udp4"); for (let i = 0; i < 5; i++) { u.send(b, 6454, "127.0.0.1"); await sleep(100); } u.close(); assert.deepEqual((await get()).artnet.universes, [1]);
  const pic = await new Promise((ok, no) => { const w = new WebSocket("ws://127.0.0.1:9417/ndi", { headers: { origin: own } }), late = setTimeout(() => no(new Error("NDI: kein Bild")), 8000); w.binaryType = "arraybuffer"; w.onerror = () => no(new Error("NDI: keine Verbindung")); w.onmessage = (e) => { if (typeof e.data !== "string") { clearTimeout(late); w.close(); ok(Buffer.from(e.data)); return; } const m = JSON.parse(e.data); if (m.why) no(new Error(`NDI: ${m.why}`)); if (m.sources[0] === "PROBE (Rot)") { w.send(JSON.stringify({ open: m.sources[0] })); w.send('{"next":true}'); } }; });
  assert.deepEqual([pic.length, pic.readUInt32LE(0), pic.readUInt32LE(4), pic[12], pic[12 + 64 * 36], pic.at(-1)], [12 + 64 * 36 * 1.5, 64, 36, 63, 102, 240]);
  assert.equal((await set("/set", { autostart: true })).autostart, true); assert.equal((await set("/set", { autostart: false })).autostart, false);
  const again = go(); assert.equal(await Promise.race([new Promise((r) => again.once("exit", r)), sleep(10000).then(() => "läuft noch")]), 0, "zweiter Start muss sich selbst beenden");
  await set("/quit"); assert.equal(await Promise.race([end, sleep(10000).then(() => "läuft noch")]), 0); console.log("Programm geprüft");
} finally { p.kill(); try { rmSync(lib, { recursive: true, force: true }); } catch { /* Windows gibt die Datei erst später frei */ } }

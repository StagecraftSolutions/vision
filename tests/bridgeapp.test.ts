import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { autostart, folder, load, loose, serve, site } from "../bridge/app.mjs";

const tmp = () => mkdtempSync(join(tmpdir(), "vermittler-"));
test("Seite des Vermittlers: Zustand lesen, Einstellungen nur von ihr selbst, Beenden", async () => {
  const dir = tmp(); let on = false, ended = 0; const b = serve({ port: 0, artnetPort: 0, sacnPort: 0, dir, packed: true, exe: "/opt/v", log: () => {}, quit: () => { ended++; }, auto: { get: async () => ({ on, mine: on }), set: async (x: boolean) => { on = x; } } });
  await new Promise((r) => b.web.once("listening", r)); const port = (b.web.address() as { port: number }).port, own = `http://127.0.0.1:${port}`;
  const ask = (path: string, body?: unknown, headers: Record<string, string> = {}) => new Promise<{ code: number; text: string }>((ok, no) => { const q = request({ host: "127.0.0.1", port, path, method: body === undefined ? "GET" : "POST", headers }, (r) => { let t = ""; r.on("data", (d) => { t += d; }); r.on("end", () => ok({ code: r.statusCode!, text: t })); }); q.on("error", no); q.end(body === undefined ? undefined : JSON.stringify(body)); });
  const WS = WebSocket as unknown as new (u: string, o: object) => WebSocket, dial = (origin: string) => new Promise<boolean>((r) => { const w = new WS(`ws://127.0.0.1:${port}`, { headers: { origin } }); w.onopen = () => { w.close(); r(true); }; w.onerror = () => r(false); });
  try {
    assert.match((await ask("/")).text, /<h1>Vision-Vermittler/); assert.doesNotMatch((await ask("/", undefined, { host: "boese.example" })).text, /<h1>/, "fremder Name für diesen Rechner");
    for (const origin of ["", "https://boese.example", "http://localhost:1"]) { const h: Record<string, string> = origin ? { origin } : {}; assert.equal((await ask("/set", { allow: "https://boese.example" }, h)).code, 403); assert.equal((await ask("/quit", {}, h)).code, 403); }
    assert.equal(ended, 0); const mein = "https://plan.example"; assert.equal(await dial(mein), false); assert.deepEqual(JSON.parse((await ask("/status")).text).refused, [mein]);
    assert.equal((await ask("/set", { allow: mein, artnetStart: 0, autostart: true }, { origin: own })).code, 200); assert.ok(await dial(mein)); assert.ok(on); assert.deepEqual(load(dir), { origins: [mein], artnetStart: 0 });
    const s = JSON.parse((await ask("/status")).text); assert.deepEqual([s.refused, s.artnetStart, s.autostart], [[], 0, true]); assert.equal((await ask("/set", { allow: "https://plan.example/pfad" }, { origin: own })).code, 400);
    await ask("/set", { forget: mein }, { origin: own }); await ask("/set", { dismiss: mein }, { origin: own }); assert.equal(await dial(mein), false); assert.deepEqual(JSON.parse((await ask("/status")).text).refused, []); assert.ok(await dial("https://vision.stagecraft.solutions")); assert.equal((await ask("/quit", {}, { origin: own })).code, 200); await new Promise((r) => setTimeout(r, 200)); assert.equal(ended, 1);
  } finally { b.stop(); rmSync(dir, { recursive: true }); }
});
test("Start mit der Anmeldung auf macOS, Linux und Windows, Umzug des Programms wird erkannt", async () => {
  const home = tmp(); try {
    for (const platform of ["darwin", "linux"]) { const at = (exe: string) => autostart({ platform, home, env: {}, exe }), a = at('/opt/A & "B"/v'); assert.deepEqual(await a.get(), { on: false, mine: false }); await a.set(true); assert.deepEqual(await a.get(), { on: true, mine: true }); assert.deepEqual(await at("/opt/neu").get(), { on: true, mine: false }); await a.set(false); await a.set(false); assert.equal((await a.get()).on, false); }
    let held = ""; const registry = async (a: string[]) => { if (a[0] === "add") held = a[a.indexOf("/d") + 1]; if (a[0] === "query" && !held) throw new Error("fehlt"); if (a[0] === "delete") held = ""; return held; }, w = autostart({ platform: "win32", exe: "C:\\Mein Ordner\\v.exe", registry }); await w.set(true); assert.equal(held, '"C:\\Mein Ordner\\v.exe" --still'); assert.ok((await w.get()).mine); await w.set(false); assert.equal((await w.get()).on, false);
  } finally { rmSync(home, { recursive: true }); }
  assert.ok(loose("/private/var/folders/x/AppTranslocation/1/d/V.app/Contents/MacOS/v")); assert.ok(!loose("/Applications/V.app/Contents/MacOS/v")); assert.ok(folder("win32", { APPDATA: "C:\\R" }, "x").startsWith("C:\\R")); assert.equal(site("https://a.example/"), "https://a.example"); assert.equal(site("javascript:alert(1)"), "");
});

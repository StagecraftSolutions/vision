import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { PROJECT, probe, session as session2, SUB } from "./probe.mjs";
import { manifest, service } from "./server.mjs";

const SECRET = "ab".repeat(24);
const TOKEN = "sc_test_0123456789abcdef";
const listen = (s) => new Promise((r) => s.listen(0, "127.0.0.1", () => r(`http://127.0.0.1:${s.address().port}`)));
const session = (claims, secret = SECRET) => {
  const body = Buffer.from(JSON.stringify({ plugin: "vision", org: "o1", user: "u1", exp: Date.now() / 1000 + 300, ...claims })).toString("base64url");
  return `${body}.${createHmac("sha256", secret).update(body).digest("hex")}`;
};

test("einrichten, verbinden, anzeigen", async (t) => {
  let key = "vision";
  const stagecraft = createServer((req, res) => {
    const ok = req.url === "/api/v1/plugin-api" && req.headers.authorization === `Bearer ${TOKEN}`;
    res.writeHead(ok ? 200 : 401, { "content-type": "application/json" });
    res.end(JSON.stringify(ok ? { id: "p1", key, publicUrl: "https://sc.example.com", organization: { id: "o1", name: "Testfirma" } } : { error: "unauthorized" }));
  });
  const url = await listen(stagecraft);
  const dataDir = mkdtempSync(join(tmpdir(), "vision-"));
  const s = service({ url, dataDir });
  const base = await listen(s.server);
  t.after(() => [s.server, stagecraft].forEach((x) => (x.closeAllConnections(), x.close())));
  const post = async (path, body) => {
    const res = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return [res.status, await res.json()];
  };

  assert.deepEqual(await (await fetch(`${base}/stagecraft-plugin.json`)).json(), manifest);
  assert.equal((await (await fetch(`${base}/health`)).json()).configured, false);
  for (const path of ["/", "/einrichten", "/setup.js", "/ui/", "/ui/app.js", "/assets/fonts/fonts.css"]) assert.equal((await fetch(base + path)).status, 200, path);
  assert.match(await (await fetch(`${base}/style.css`)).text(), /--sc-bg:/);
  assert.equal((await fetch(`${base}/assets/fonts/..%2Fserver.mjs`)).status, 404);

  assert.equal((await post("/ui/api/status", { session: session() }))[0], 401); // noch nicht eingerichtet
  assert.equal((await post("/einrichten", { secret: SECRET, token: "sc_falsch_0123456789abc" }))[0], 400);
  key = "anderes";
  assert.equal((await post("/einrichten", { secret: SECRET, token: TOKEN }))[0], 400);
  key = "vision";
  assert.equal((await post("/einrichten", { secret: SECRET, token: TOKEN }))[0], 200);
  assert.equal(statSync(join(dataDir, "zugang.json")).mode & 0o777, 0o600);
  assert.equal(JSON.parse(readFileSync(join(dataDir, "zugang.json"), "utf8")).token, TOKEN);

  const [status, view] = await post("/ui/api/status", { session: session() });
  assert.equal(status, 200);
  assert.equal(view.connected, true);
  assert.equal(view.organization, "Testfirma");
  assert.equal((await post("/ui/api/status", { session: session({}, "cd".repeat(24)) }))[0], 401);
  assert.equal((await post("/ui/api/status", { session: session({ exp: 1 }) }))[0], 401);
  assert.equal((await post("/ui/api/status", { session: session({ org: "o2" }) }))[0], 403);
  const page = await fetch(`${base}/ui/`);
  assert.match(page.headers.get("content-security-policy"), /frame-ancestors https:\/\/sc\.example\.com/);

  // nach einem Neustart sind die Zugangsdaten noch da
  const again = service({ url, dataDir });
  assert.equal((await again.check()).connected, true);
});

test("Planer im Projekt: Rechte aus der Sitzung, Plan, Konflikt, Material und Preise", async (t) => {
  const p = await probe();
  t.after(p.close);
  const call = async (action, body = {}, claims = {}) => {
    const res = await fetch(`${p.vision}/ui/api/${action}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ session: session2(claims), project: PROJECT, subproject: SUB, ...body }) });
    return [res.status, await res.json()];
  };
  const [, project] = await call("project");
  assert.deepEqual([project.name, project.write, project.subprojects.length, "customerName" in project], ["Sommerfest", true, 2, false]);
  assert.equal((await call("project", {}, { permissions: [] }))[0], 403);
  assert.equal((await call("save", { baseRev: 0, data: {} }, { permissions: ["project.read"] }))[0], 403);
  // Die Verwaltung hat in StageCraft nur „*“, einzeln Verbotenes geht vor
  for (const permissions of [["*"], ["project.*"]]) assert.equal((await call("project", {}, { permissions }))[1].write, true);
  assert.equal((await call("save", { baseRev: 0, data: {} }, { permissions: ["*"], denied: ["project.write"] }))[0], 403);
  assert.equal((await call("plan", {}, { org: "o2" }))[0], 403);
  assert.equal((await call("plan", {}, { exp: 1 }))[0], 401);
  assert.equal((await call("plan", { subproject: "../plugins" }))[0], 400);
  assert.equal((await call("toString"))[0], 404);

  assert.deepEqual(await call("save", { baseRev: 0, data: { a: 1 }, syncMode: "auto" }), [200, { rev: 1 }]);
  const [status, conflict] = await call("save", { baseRev: 0, data: {} });
  assert.deepEqual([status, conflict.code, conflict.details], [409, "plan_conflict", { rev: 1 }]);
  const [, plan] = await call("plan");
  assert.deepEqual([plan.data, plan.syncMode], [{ a: 1 }, "auto"]);
  assert.equal((await call("save", { baseRev: 1, data: "x".repeat(2_200_000) }))[0], 413);

  // Läuft die Sitzung unterwegs ab, holt sich die Seite eine neue
  p.db.expired = true;
  const [gone, reason] = await call("plan");
  assert.deepEqual([gone, reason.code], [401, "session"]);
  p.db.expired = false;
  assert.deepEqual((await call("material", {}, { permissions: ["project.read"] }))[1].known, []); // ohne Einblick in den Katalog
  const [, { material, known }] = await call("material");
  assert.equal(material.lines.length, 4);
  assert.deepEqual(Object.keys(known[0]), ["id", "name", "libraryId"]); // keine Preise an den Browser
  const [short, lack] = await call("apply", { changes: [{ lineId: material.lines[0].id, qty: 9 }] });
  assert.deepEqual([short, lack.code, lack.details.shortages[0].shortage], [409, "shortage", 1]);
  // Ohne das Recht dazu bietet Vision „Trotzdem“ nicht an und erzwingt auch nichts
  const over = { changes: [{ lineId: material.lines[0].id, qty: 9 }], force: true };
  const [no, why] = await call("apply", over);
  assert.deepEqual([no, why.details.canForce], [409, false]);
  assert.equal((await call("apply", over, { permissions: ["*"] }))[0], 200);
  await call("apply", { changes: [{ lineId: material.lines[0].id, qty: 4 }] });
  const [, after] = await call("apply", { changes: [{ lineId: material.lines[0].id, qty: 6 }] });
  assert.deepEqual([after.lines[0].qty, after.lines[0].pricedQty], [6, 4]);
  await call("prices");
  assert.equal((await call("material"))[1].material.lines[0].pricedQty, null);
  assert.equal((await fetch(`${p.vision}/assets/..%2f..%2fplugin/server.mjs`)).status, 404);
});

import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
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

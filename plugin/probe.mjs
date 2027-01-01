// Nachgebautes StageCraft zum Ausprobieren: eine Seite mit dem Reiter „Vision“ und genau die Aufrufe, die das Plugin braucht.
// `npm run build && node plugin/probe.mjs`, dann http://localhost:8762. Alle Daten sind erfunden und liegen nur im Speicher.
import { createHmac, randomUUID } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { service, verifySession } from "./server.mjs";

export const SECRET = "ab".repeat(24);
export const TOKEN = "sc_probe_0123456789abcdef";
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const PROJECT = id(1);
export const SUB = id(11);

const article = (n, name, libraryId, [l, w, h], stock, free, kind = "item", kg = 10) => ({ id: id(100 + n), code: `T-${n}`, name, kind, libraryId, lengthCm: l, widthCm: w, heightCm: h, weightKg: kg, stock, free, group: null });

/** Ein StageCraft im Speicher mit denselben Regeln wie docs/26-vision.md dort: Fassungen, offene Preise, Engpass */
export function fake() {
  const db = {
    articles: [article(1, "HOFKON 290-4 Traverse 2,50 m", "hofkon_290_4_2500", [250, 29, 29], 12, 8), article(2, "Nivtec Podest 200 × 100 cm", "nivtec_podest_200x100", [200, 100, 9], 24, 24), article(3, "Rednerpult", null, [60, 45, 115], 2, 2), article(4, "Martin MAC Aura", "martin_mac_aura", [30, 30, 36], 8, 6), article(5, "Kiste Kleinteile", null, [null, null, null], 5, 5)],
    groups: [{ id: id(21), name: "Bühne" }, { id: id(22), name: "Traversen" }],
    lines: [],
    plan: { rev: 0, data: null, syncMode: "warn", alwaysAsk: false, updatedAt: null, updatedBy: null },
    calls: [],
  };
  const line = (n, a, g, qty) => db.lines.push({ id: id(200 + n), parentLineId: null, groupId: id(g), name: db.articles[a - 1].name, qty, pricedQty: null, kind: "rental", articleId: id(100 + a) });
  line(1, 1, 22, 4);
  line(2, 2, 21, 6);
  line(3, 3, 21, 1);
  line(4, 5, 21, 2);
  const material = () => {
    const lines = db.lines.filter((l) => l.qty > 0);
    const used = new Set(lines.map((l) => l.articleId));
    return { start: "2030-05-01T08:00:00Z", end: "2030-05-03T08:00:00Z", groups: db.groups, lines, articles: db.articles.filter((a) => used.has(a.id)).map(({ group, ...a }) => a) };
  };
  const routes = {
    [`GET /plugin-api`]: () => [200, { id: "p1", key: "vision", publicUrl: db.publicUrl, organization: { id: "o1", name: "Testfirma" } }],
    [`GET /projects/${PROJECT}`]: () => [200, { name: "Sommerfest", customerName: "geht Vision nichts an", subprojects: [{ id: SUB, name: "Hauptbühne" }, { id: id(12), name: "Foyer" }] }],
    [`GET /articles`]: () => [200, { items: db.articles.map((a) => ({ id: a.id, name: a.name, libraryId: a.libraryId, rentalPrice: 1 })), total: db.articles.length }],
    [`GET /subprojects/${SUB}/vision-plan`]: () => [200, db.plan],
    [`PUT /subprojects/${SUB}/vision-plan`]: (b) => {
      if (b.baseRev !== db.plan.rev) return [409, { error: "plan_conflict", details: { rev: db.plan.rev } }];
      db.plan = { ...db.plan, rev: db.plan.rev + 1, data: b.data, syncMode: b.syncMode ?? db.plan.syncMode, updatedAt: new Date().toISOString(), updatedBy: "Plugin: Vision" };
      return [200, { rev: db.plan.rev }];
    },
    [`GET /subprojects/${id(12)}/vision-plan`]: () => [200, { rev: 0, data: null, syncMode: "warn", alwaysAsk: false, updatedAt: null, updatedBy: null }],
    [`GET /subprojects/${id(12)}/vision-material`]: () => [200, { ...material(), groups: [], lines: [], articles: [] }],
    [`GET /subprojects/${SUB}/vision-material`]: () => [200, material()],
    [`POST /subprojects/${SUB}/vision-material`]: (b) => {
      const next = structuredClone(db.lines);
      for (const c of b.changes) {
        if (c.lineId) {
          const l = next.find((x) => x.id === c.lineId), was = l.pricedQty ?? l.qty;
          [l.qty, l.pricedQty] = [c.qty, was === c.qty ? null : was];
        } else {
          let g = db.groups.find((x) => x.name === c.group);
          if (!g) db.groups.push((g = { id: randomUUID(), name: c.group ?? "Material" }));
          next.push({ id: randomUUID(), parentLineId: null, groupId: g.id, name: db.articles.find((a) => a.id === c.articleId).name, qty: c.qty, pricedQty: 0, kind: "rental", articleId: c.articleId });
        }
      }
      const short = db.articles.map((a) => ({ articleId: a.id, available: a.free, qty: next.filter((l) => l.articleId === a.id).reduce((n, l) => n + l.qty, 0) })).filter((s) => s.qty > s.available).map((s) => ({ ...s, shortage: s.qty - s.available }));
      if (short.length && !b.force) return [409, { error: "shortage", details: { shortages: short, canForce: true } }];
      db.lines = next;
      return [200, material()];
    },
    [`POST /subprojects/${SUB}/accept-prices`]: () => {
      db.lines = db.lines.filter((l) => l.qty > 0).map((l) => ({ ...l, pricedQty: null }));
      return [200, {}];
    },
  };
  const server = createServer(async (req, res) => {
    const parts = [];
    for await (const c of req) parts.push(c);
    const key = `${req.method} ${req.url.replace(/^\/api\/v1/, "").replace(/\?.*$/, "")}`;
    db.calls.push(key);
    const ok = req.headers.authorization === `Bearer ${TOKEN}`;
    const person = key === "GET /plugin-api" || (!db.expired && verifySession(SECRET, req.headers["x-stagecraft-session"]));
    const [status, body] = !ok ? [401, { error: "unauthorized" }] : !person ? [401, { error: "plugin_session_invalid" }] : Object.hasOwn(routes, key) ? routes[key](parts.length ? JSON.parse(Buffer.concat(parts).toString("utf8")) : {}) : [404, { error: "not_found" }];
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  });
  return { db, server };
}
export function session(claims = {}, secret = SECRET) {
  const body = Buffer.from(JSON.stringify({ plugin: "vision", org: "o1", user: "u1", permissions: ["project.read", "project.write", "catalog.read"], exp: Date.now() / 1000 + 300, ...claims })).toString("base64url");
  return `${body}.${createHmac("sha256", secret).update(body).digest("hex")}`;
}

/** Startet StageCraft, Plugin und die Seite, die es einbettet */
export async function probe({ port = 0, plugin = 0 } = {}) {
  const listen = (s, p) => new Promise((r) => s.listen(p, "127.0.0.1", () => r(`http://127.0.0.1:${s.address().port}`)));
  const { db, server } = fake();
  const url = await listen(server, 0);
  const dataDir = mkdtempSync(join(tmpdir(), "vision-probe-"));
  writeFileSync(join(dataDir, "zugang.json"), JSON.stringify({ secret: SECRET, token: TOKEN }));
  const s = service({ url, dataDir });
  const vision = await listen(s.server, plugin);
  const page = createServer((req, res) => {
    if (req.url === "/session") return res.end(JSON.stringify({ session: session(), expiresAt: new Date(Date.now() + 300_000).toISOString() }));
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(`<!doctype html><title>Sommerfest</title><body style="margin:0"><iframe id="f" style="border:0;width:100%;height:100vh;display:block" sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-downloads" src="${vision}/ui/project?id=${PROJECT}"></iframe>
<script>const f=document.getElementById("f");addEventListener("message",async(e)=>{if(e.source!==f.contentWindow)return;if(!["stagecraft:ready","stagecraft:session"].includes(e.data.type))return;const s=await(await fetch("/session")).json();f.contentWindow.postMessage({type:"stagecraft:init",...s,context:{id:"${PROJECT}",entity:"project"},theme:"light"},"${vision}")})</script>`);
  });
  const home = await listen(page, port);
  db.publicUrl = home;
  await s.check();
  return { db, vision, home, close: () => [server, s.server, page].forEach((x) => (x.closeAllConnections(), x.close())) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Probe: ${(await probe({ port: 8762, plugin: 8763 })).home.replace("127.0.0.1", "localhost")}`);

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

export const SET = id(106);
/** Saal mit zwei Flugpunkten, so wie Vision ihn an der Location speichert */
function hall() {
  const part = { id: "venue_flugpunkt_500", name: "Flugpunkt 500 kg", layer: "traversen", size: [90, 76, 20], box: { min: [-45, -62, -10], max: [45, 14, 10] }, docks: [{ id: "haken", system: "hang", origin: [0, -50, 0], axis: [0, -1, 0], up: [0, 0, 1], turns: 24 }], rails: [], model: { shape: "shackle" }, origin: "center", source: "eigen", loadKg: 500 };
  const room = { width: 20000, depth: 12000, height: 7000 };
  return { format: "stagecraft-vision", version: 1, id: "raum", name: "Saal", updated: "2030-04-01T08:00:00Z", room, rooms: [{ id: "r1", name: "Saal", pos: [0, 0, 0], ...room }], parts: { [part.id]: part }, items: [-3000, 3000].map((x, k) => ({ id: `fp${k}`, part: part.id, pos: [x, 6980, -2000], rot: [0, 0, 0, 1], house: true })) };
}

/** Ein StageCraft im Speicher mit denselben Regeln wie docs/26-vision.md dort: Fassungen, offene Preise, Engpass */
export function fake() {
  const db = {
    articles: [article(1, "HOFKON 290-4 Traverse 2,50 m", "hofkon_290_4_2500", [250, 29, 29], 12, 8), article(2, "Nivtec Podest 200 × 100 cm", "nivtec_podest_200x100", [200, 100, 9], 24, 24), article(3, "Rednerpult", null, [60, 45, 115], 2, 2), article(4, "Martin MAC Aura", "martin_mac_aura", [30, 30, 36], 8, 6), article(5, "Kiste Kleinteile", null, [null, null, null], 5, 5)],
    groups: [{ id: id(21), name: "Bühne" }, { id: id(22), name: "Traversen" }],
    lines: [],
    plan: { rev: 0, data: null, syncMode: "warn", alwaysAsk: false, updatedAt: null, updatedBy: null },
    calls: [],
    files: [],
    rooms: [{ id: id(31), name: "Saal", modelFileId: null, rev: 1, updatedAt: "2030-04-01T08:00:00Z", updatedBy: "Kim Muster", data: hall() }, { id: id(32), name: "Foyer", modelFileId: null, rev: 0, updatedAt: null, updatedBy: null, data: null }],
    set: { id: SET, code: "S-1", name: "Lichtset", kind: "set", ownPrice: false, rev: 0, data: null, contentRev: "c1", updatedAt: null, updatedBy: null, content: new Map([[id(104), 2]]) },
    connected: true,
  };
  const line = (n, a, g, qty) => db.lines.push({ id: id(200 + n), parentLineId: null, groupId: id(g), name: db.articles[a - 1].name, qty, pricedQty: null, kind: "rental", articleId: id(100 + a) });
  line(1, 1, 22, 4);
  line(2, 2, 21, 6);
  line(3, 3, 21, 1);
  line(4, 5, 21, 2);
  const set = () => ({ ...db.set, content: undefined, components: [...db.set.content].map(([articleId, qty]) => { const { id: _, stock, free, group, ...a } = db.articles.find((x) => x.id === articleId); return { articleId, qty, ...a }; }) });
  const material = () => {
    const lines = db.lines.filter((l) => l.qty > 0);
    const used = new Set(lines.map((l) => l.articleId));
    return { start: "2030-05-01T08:00:00Z", end: "2030-05-03T08:00:00Z", groups: db.groups, lines, articles: db.articles.filter((a) => used.has(a.id)).map(({ group, ...a }) => a) };
  };
  const routes = {
    [`GET /plugin-api`]: () => [200, { id: "p1", key: "vision", publicUrl: db.publicUrl, organization: { id: "o1", name: "Testfirma" } }],
    [`GET /projects/${PROJECT}`]: () => [200, { name: "Sommerfest", customerName: "geht Vision nichts an", subprojects: [{ id: SUB, name: "Hauptbühne" }, { id: id(12), name: "Foyer" }] }],
    // Dateien des Projekts: derselbe Platz ersetzt den alten Stand
    [`POST /projects/${PROJECT}/files`]: (pdf, q) => {
      const slot = q.get("slot"), old = db.files.find((f) => f.slot === slot), f = Object.assign(old ?? { id: randomUUID(), slot }, { name: q.get("name"), crewVisible: q.get("crew") === "true", size: pdf.length });
      if (!old) db.files.push(f);
      const { crewVisible, ...bare } = f;
      return [old ? 200 : 201, db.oldFiles ? bare : f];
    },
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
    [`GET /subprojects/${SUB}/vision-rooms`]: () => [200, db.rooms.map(({ data, updatedBy, ...r }) => r)],
    ...Object.fromEntries(db.rooms.flatMap((r) => [
      [`GET /subprojects/${SUB}/vision-rooms/${r.id}`, () => [200, r]],
      [`PUT /rooms/${r.id}/vision-plan`, (b) => (b.baseRev === r.rev ? [200, { rev: Object.assign(r, { data: b.data, rev: r.rev + 1, updatedBy: "Kim Muster" }).rev }] : [409, { error: "plan_conflict", details: { rev: r.rev } }])],
    ])),
    [`GET /articles/${SET}/vision-set`]: () => [200, set()],
    [`PUT /articles/${SET}/vision-set`]: (b) => {
      if (b.baseRev !== db.set.rev) return [409, { error: "plan_conflict", details: { rev: db.set.rev } }];
      if (b.components && b.contentRev !== db.set.contentRev) return [409, { error: "content_conflict", details: { contentRev: db.set.contentRev } }];
      Object.assign(db.set, { data: b.data, rev: db.set.rev + 1, updatedAt: new Date().toISOString(), updatedBy: "Kim Muster", price: b.price });
      if (b.components) Object.assign(db.set, { content: new Map(b.components.map((c) => [c.articleId, c.qty])), contentRev: `c${db.set.rev + 1}` });
      return [200, set()];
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
    // Räume speichert das Plugin im Namen der Person, alles andere mit ihrer Sitzung
    const behalf = req.headers["x-stagecraft-user"], locations = / \/rooms\//.test(key);
    const person = key === "GET /plugin-api" || (locations && behalf) || (!db.expired && verifySession(SECRET, req.headers["x-stagecraft-session"]));
    const [status, body] = !ok ? [401, { error: "unauthorized" }] : !person ? [401, { error: "plugin_session_invalid" }] : locations && !(behalf && db.connected) ? [403, { error: "user_not_connected" }] : Object.hasOwn(routes, key) ? routes[key](!parts.length ? {} : req.headers["content-type"] === "application/pdf" ? Buffer.concat(parts) : JSON.parse(Buffer.concat(parts).toString("utf8")), new URL(req.url, "http://probe").searchParams) : [404, { error: "not_found" }];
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

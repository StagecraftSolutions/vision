// Vision als StageCraft-Plugin (StageCraft: docs/13-plugins.md). Ohne Abhängigkeiten, läuft mit Node ab 22.
// Geheimnis und API-Token trägt die Verwaltung unter /einrichten ein; sie liegen in DATEN_DIR, nicht im Repo.
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = (p) => new URL(p, import.meta.url);
const { version } = JSON.parse(readFileSync(here("./package.json"), "utf8"));

export const manifest = {
  schema: "stagecraft-plugin/1",
  key: "vision",
  name: "Vision",
  version,
  description: "Bühnenplaner und Visualisierung. Plan am Unterprojekt, abgeglichen mit dem Material.",
  author: "StageCraft",
  homepage: "https://github.com/StagecraftSolutions/vision",
  api: "write",
  permissions: ["project.read", "project.write", "project.confirm_with_shortage", "catalog.read", "catalog.write"],
  // Räume gehören zu den Kontakten. Darauf soll das Plugin selbst keinen Zugriff haben, nur im Namen der Person, die speichert
  userAccess: { api: "write", permissions: ["contact.write"] },
  nav: [{ label: "Vision", url: "ui/", icon: "map", permission: "project.read" }],
  // Nur ansehen, zum Beispiel auf der Venue-Seite: StageCraft schickt den Plan per postMessage, ohne Sitzung (src/app/watch.ts)
  viewer: { url: "ui/view" },
  slots: [
    { slot: "project.tab", label: "Vision", url: "ui/project?id={id}", permission: "project.read" },
    { slot: "article.panel", label: "Vision", url: "ui/set?id={id}", permission: "catalog.read" },
  ],
};

// Aussehen: der aus StageCraft erzeugte Block LOOK aus der App, dazu deren Schriften
const look = () => /\/\* LOOK:START[\s\S]*?LOOK:END \*\//.exec(readFileSync(here("../src/style.css"), "utf8"))?.[0] ?? "";
const css = look() + readFileSync(here("./ui/style.css"), "utf8");
const FONTS = fileURLToPath(here("../public/assets/fonts/"));

const PAGES = { "/": "start.html", "/einrichten": "setup.html", "/ui/": "index.html", "/ui/set": "set.html" };
const SCRIPTS = { "/ui/app.js": "app.js", "/ui/set.js": "set.js", "/setup.js": "setup.js" };

// Der Planer selbst: derselbe Bau wie auf der allgemeinen Seite
const DIST = fileURLToPath(here("../dist/"));
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".html": "text/html", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff", ".woff2": "font/woff2", ".glb": "model/gltf-binary", ".wasm": "application/wasm" };
const LIBRARY = "https://library.stagecraft.solutions";

const RIGHTS = { "project.read": "Projekte zu sehen", "project.write": "Projekte zu ändern", "contact.write": "Locations zu ändern", "catalog.read": "Equipment zu sehen", "catalog.write": "Equipment zu ändern" };
const ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
/** Fehler, den die Seite anzeigen oder auswerten darf */
class Refused extends Error {
  constructor(status, body) {
    super(body.error);
    this.status = status;
    this.body = body;
  }
}

const same = (a, b) => {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Rechte aus der Sitzung wie in StageCraft: `*` ist alles, `project.*` ein ganzer Bereich, Verbotenes geht vor */
export function can(claims, right) {
  const covers = (list) => Array.isArray(list) && list.some((p) => p === "*" || p === right || p === `${right.split(".")[0]}.*`);
  return !covers(claims.denied) && covers(claims.permissions);
}

export function verifySession(secret, token, now = Date.now()) {
  const [body, sig, rest] = String(token ?? "").split(".");
  if (!secret || !body || !sig || rest !== undefined) return null;
  if (!same(sig, createHmac("sha256", secret).update(body).digest("hex"))) return null;
  try {
    const c = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return c.plugin === manifest.key && typeof c.exp === "number" && c.exp * 1000 > now ? c : null;
  } catch {
    return null;
  }
}

export function service({ url, dataDir, log = console, timeout = 15_000 }) {
  url = String(url ?? "").trim().replace(/\/+$/, "");
  const file = join(dataDir, "zugang.json");
  let access = null; // { secret, token }
  try {
    access = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") log.error("Zugangsdaten nicht lesbar:", e.code ?? e.name);
  }
  let state = { connected: false, reason: "Noch nicht eingerichtet", context: null, checkedAt: null };

  /** Fragt StageCraft, wem der Token gehört. Wirft mit einer Meldung, die man anzeigen kann. */
  async function ask(token) {
    let res;
    try {
      res = await fetch(`${url}/api/v1/plugin-api`, { headers: { authorization: `Bearer ${token}` }, redirect: "error", signal: AbortSignal.timeout(timeout) });
    } catch {
      throw new Error("StageCraft ist nicht erreichbar.");
    }
    if (res.status === 401 || res.status === 403) throw new Error("StageCraft lehnt den API-Token ab (falsch, erneuert oder Plugin abgeschaltet).");
    if (res.status === 404) throw new Error("Dieses StageCraft hat die Plugin-Schnittstelle noch nicht. Bitte zuerst StageCraft aktualisieren.");
    const data = res.ok ? await res.json().catch(() => null) : null;
    if (!data) throw new Error(`StageCraft antwortet mit Fehler ${res.status}.`);
    if (data.key !== manifest.key) throw new Error("Der API-Token gehört zu einem anderen Plugin.");
    return data;
  }

  /**
   * Aufruf der StageCraft-API mit dem Token des Plugins und der Sitzung der Person. Mit dem zweiten Kopf lässt
   * StageCraft nur zu, was beide dürfen, und merkt sich die Person statt des Plugins.
   */
  async function request(who, method, path, body, type = "model/gltf-binary") {
    let res;
    const raw = Buffer.isBuffer(body);
    try {
      res = await fetch(`${url}/api/v1${path}`, { method, headers: { authorization: `Bearer ${access.token}`, ...who, ...(body ? { "content-type": raw ? type : "application/json" } : {}) }, ...(body ? { body: raw ? body : JSON.stringify(body) } : {}), redirect: "error", signal: AbortSignal.timeout(timeout) });
    } catch {
      throw new Refused(502, { error: "StageCraft ist nicht erreichbar." });
    }
    if (res.ok && res.headers.get("content-type")?.startsWith("model/")) return Buffer.from(await res.arrayBuffer());
    const data = await res.json().catch(() => null);
    if (res.ok) return data;
    const code = typeof data?.error === "string" ? data.error : "";
    if (res.status === 401 && code === "plugin_session_invalid") throw new Refused(401, { error: "Die Anmeldung aus StageCraft ist abgelaufen.", code: "session" });
    const text = {
      401: "StageCraft lehnt den API-Token ab. Die Verwaltung muss ihn unter /einrichten neu eintragen.",
      403: code === "module_disabled" ? "Das Modul „Vision“ ist in StageCraft abgeschaltet." : code === "user_not_connected" ? "Räume speichert Vision in deinem Namen. Bitte verbinde es einmal in StageCraft unter Einstellungen, Mein Konto, Verbundene Dienste." : "Dir oder dem Plugin fehlt in StageCraft ein Recht dafür. Die Verwaltung prüft Rollen und Plugins in den Einstellungen.",
      404: "Das gibt es in StageCraft nicht, oder StageCraft ist noch zu alt für Vision.",
      409: "In StageCraft hat sich inzwischen etwas geändert.",
      413: "Der Plan ist zu groß für StageCraft, möglich sind 2 MB. Meist liegt es an eigenen 3D-Dateien.",
    }[res.status] ?? `StageCraft antwortet mit Fehler ${res.status}.`;
    throw new Refused(res.status === 401 ? 502 : res.status, { error: text, code, details: res.status === 409 ? (data?.details ?? null) : null });
  }

  /** Artikel mit Verknüpfung zur Library, damit ein neues Teil im Plan seinen Artikel findet */
  let known = { at: 0, list: null };
  async function articles(api) {
    if (known.list && Date.now() - known.at < 5 * 60_000) return known.list;
    const list = [];
    for (let offset = 0, total = 1, n = 0; offset < total && n < 200; n++) {
      const page = await api("GET", `/articles?limit=200&offset=${offset}`);
      total = page?.total ?? 0;
      const items = page?.items ?? [];
      if (!items.length) break;
      offset += items.length;
      for (const a of items) if (a.libraryId) list.push({ id: a.id, name: a.name, libraryId: a.libraryId });
    }
    known = { at: Date.now(), list };
    return list;
  }

  const uuid = (x) => {
    if (!ID.test(x ?? "")) throw new Refused(400, { error: "Anfrage ungültig" });
    return x;
  };
  const onBehalf = (claims) => ({ "x-stagecraft-user": uuid(claims.user) });
  /** Was die Seite darf. Es gelten die Rechte aus der Sitzung, der Token des Plugins allein reicht nicht */
  const actions = {
    project: { right: "project.read", id: "project", run: async (id, _, claims, api) => {
      const p = await api("GET", `/projects/${id}`);
      return { name: p.name ?? "", write: can(claims, "project.write"), rooms: can(claims, "contact.write"), subprojects: (p.subprojects ?? []).map((s) => ({ id: s.id, name: s.name })) };
    } },
    plan: { right: "project.read", id: "subproject", run: (id, _, claims, api) => api("GET", `/subprojects/${id}/vision-plan`) },
    save: { right: "project.write", id: "subproject", run: (id, b, claims, api) => api("PUT", `/subprojects/${id}/vision-plan`, { baseRev: b.baseRev, data: b.data, ...(["warn", "auto"].includes(b.syncMode) ? { syncMode: b.syncMode } : {}) }) },
    material: { right: "project.read", id: "subproject", run: async (id, _, claims, api) => {
      const [material, list] = await Promise.all([api("GET", `/subprojects/${id}/vision-material`), can(claims, "catalog.read") ? articles(api).catch(() => []) : []]);
      return { material, known: list };
    } },
    apply: { right: "project.write", id: "subproject", run: async (id, b, claims, api) => {
      // Der Token des Plugins darf Engpässe in Kauf nehmen, die Person davor vielleicht nicht
      const may = can(claims, "project.confirm_with_shortage");
      try {
        return await api("POST", `/subprojects/${id}/vision-material`, { changes: b.changes, force: may && b.force === true });
      } catch (e) {
        if (!may && e.body?.details?.canForce) e.body.details.canForce = false;
        throw e;
      }
    } },
    // Fertiges PDF in die Dateien des Projekts. `slot` ersetzt den vorigen Stand desselben Dokuments, der Link der Crew bleibt
    file: { right: "project.write", id: "project", max: 23_000_000, tooBig: "Das PDF ist zu groß, möglich sind etwa 17 MB.", run: async (id, b, claims, api) => {
      const pdf = Buffer.from(String(b.pdf ?? ""), "base64"), name = String(b.name ?? "").trim();
      if (!name || name.length > 200 || pdf.subarray(0, 5).toString() !== "%PDF-") throw new Refused(400, { error: "Anfrage ungültig" });
      const q = new URLSearchParams({ name: `${name}.pdf`, crew: String(b.crew === true), slot: `vision:${uuid(b.subproject)}:${String(b.doc ?? name).slice(0, 100)}` });
      const f = await api("POST", `/projects/${id}/files?${q}`, pdf, "application/pdf");
      // Ein älteres StageCraft legt die Datei ab, kennt aber keine Freigabe für die Crew
      return { name: f.name, crew: f.crewVisible ?? null };
    } },
    rooms: { right: "project.read", id: "subproject", run: (id, _, claims, api) => api("GET", `/subprojects/${id}/vision-rooms`) },
    room: { right: "project.read", id: "subproject", run: (id, b, claims, api) => api("GET", `/subprojects/${id}/vision-rooms/${uuid(b.room)}`) },
    model: { right: "project.read", id: "subproject", run: (id, b, claims, api) => api("GET", `/subprojects/${id}/vision-rooms/${uuid(b.room)}/model`) },
    // Beide Aufrufe laufen im Namen der Person, StageCraft prüft ihre Zustimmung und ihre Rechte
    "room-save": { right: "contact.write", id: "room", run: (id, b, claims) => request(onBehalf(claims), "PUT", `/rooms/${id}/vision-plan`, { baseRev: b.baseRev, data: b.data }) },
    "room-model": { right: "contact.write", id: "room", max: 12_000_000, run: (id, b, claims) => request(onBehalf(claims), "POST", `/rooms/${id}/model`, Buffer.from(String(b.model ?? ""), "base64")) },
    set: { right: "catalog.read", id: "article", run: async (id, _, claims, api) => {
      const [set, list] = await Promise.all([api("GET", `/articles/${id}/vision-set`), articles(api).catch(() => [])]);
      return { set, known: list, write: can(claims, "catalog.write") };
    } },
    "set-save": { right: "catalog.write", id: "article", run: (id, b, claims, api) => api("PUT", `/articles/${id}/vision-set`, { baseRev: b.baseRev, data: b.data, ...(b.components ? { components: b.components, contentRev: b.contentRev, price: b.price === "recalc" ? "recalc" : "keep" } : {}) }) },
    "set-new": { right: "catalog.write", id: "article", run: async (_, b, claims, api) => {
      const a = await api("POST", "/articles", { code: String(b.code ?? "").trim(), name: String(b.name ?? "").trim(), kind: "set" }).catch((e) => {
        throw e.status === 409 ? new Refused(409, { error: "Diese Artikelnummer gibt es in StageCraft schon.", code: "code" }) : e.status === 400 ? new Refused(400, { error: "Nummer und Name fehlen oder sind zu lang.", code: "code" }) : e;
      });
      const now = await api("GET", `/articles/${uuid(a.id)}/vision-set`);
      await api("PUT", `/articles/${a.id}/vision-set`, { baseRev: now.rev, contentRev: now.contentRev, components: b.components, data: b.data });
      return { id: a.id };
    } },
    prices: { right: "project.write", id: "subproject", run: (id, _, claims, api) => api("POST", `/subprojects/${id}/accept-prices`, {}) },
  };

  async function check() {
    if (!access || !url) {
      state = { connected: false, reason: url ? "Noch nicht eingerichtet" : "Die Adresse von StageCraft fehlt (STAGECRAFT_URL)", context: null, checkedAt: null };
    } else {
      try {
        state = { connected: true, reason: null, context: await ask(access.token), checkedAt: new Date().toISOString() };
      } catch (e) {
        state = { connected: false, reason: e.message, context: state.context, checkedAt: new Date().toISOString() };
      }
    }
    return state;
  }

  /** Nur ein gültiger Token dieses Plugins aus dem eingetragenen StageCraft darf die Zugangsdaten setzen. */
  async function setup({ secret, token }) {
    const [s, t] = [String(secret ?? "").trim(), String(token ?? "").trim()];
    if (!url) throw new Error("Die Adresse von StageCraft fehlt auf dem Server (STAGECRAFT_URL).");
    if (!/^[0-9a-f]{32,128}$/i.test(s)) throw new Error("Das Geheimnis sieht nicht richtig aus.");
    if (!/^sc_[\w-]{16,200}$/.test(t)) throw new Error("Der API-Token sieht nicht richtig aus (er beginnt mit sc_).");
    const context = await ask(t);
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(`${file}.neu`, JSON.stringify({ secret: s, token: t }), { mode: 0o600 });
    renameSync(`${file}.neu`, file);
    access = { secret: s, token: t };
    state = { connected: true, reason: null, context, checkedAt: new Date().toISOString() };
  }

  const server = createServer(async (req, res) => {
    const send = (status, body, type = "application/json; charset=utf-8", embeddable = false, app = false) => {
      let parent = "'none'";
      try {
        if (embeddable) parent = new URL(state.context?.publicUrl || url).origin;
      } catch {}
      res.writeHead(status, {
        "content-type": type,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
        "x-robots-tag": "noindex",
        // Der Planer lädt die Library und zeichnet Bilder und Modelle aus dem Speicher
        "content-security-policy": app
          ? `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data: ${LIBRARY}; img-src 'self' blob: data: ${LIBRARY}; font-src 'self' data:; worker-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors ${parent}`
          : `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors ${parent}`,
      });
      res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    };
    const json = async (max = 16_384, tooBig = "Der Plan ist zu groß für StageCraft, möglich sind 2 MB. Meist liegt es an eigenen 3D-Dateien.") => {
      const parts = [];
      let size = 0;
      for await (const c of req) {
        // zu Ende lesen, sonst bricht der Browser ab und die Meldung kommt nie an
        if ((size += c.length) > 24_000_000) req.destroy();
        else if (size <= max) parts.push(c);
      }
      if (size > max) throw new Refused(413, { error: tooBig });
      return JSON.parse(Buffer.concat(parts).toString("utf8") || "{}") ?? {};
    };
    try {
      const path = new URL(req.url, "http://vision").pathname;
      if (req.method === "GET") {
        if (path === "/stagecraft-plugin.json") return send(200, manifest);
        if (path === "/health") return send(200, { ok: true, configured: !!access, connected: state.connected });
        if (path === "/style.css") return send(200, css, "text/css; charset=utf-8");
        if (PAGES[path]) return send(200, readFileSync(here(`./ui/${PAGES[path]}`)), "text/html; charset=utf-8", path.startsWith("/ui/"));
        if (SCRIPTS[path]) return send(200, readFileSync(here(`./ui/${SCRIPTS[path]}`)), "text/javascript; charset=utf-8");
        const font = /^\/assets\/fonts\/([\w.-]+\.(css|woff2))$/.exec(path);
        if (path === "/ui/project" || path === "/ui/view") {
          try {
            return send(200, readFileSync(join(DIST, "index.html")), "text/html; charset=utf-8", true, true);
          } catch {
            return send(503, "Der Planer fehlt in diesem Dienst (npm run build).", "text/plain; charset=utf-8", true);
          }
        }
        if (font) return send(200, readFileSync(join(FONTS, font[1])), font[2] === "css" ? "text/css" : "font/woff2");
        const file = normalize(join(DIST, path)), type = TYPES[extname(file)];
        if (type && /^\/(assets|start|vorlagen)\//.test(path) && file.startsWith(DIST.endsWith(sep) ? DIST : DIST + sep)) return send(200, readFileSync(file), type);
      }
      if (req.method === "POST" && req.headers["content-type"]?.startsWith("application/json")) {
        if (path === "/einrichten") {
          try {
            await setup(await json());
          } catch (e) {
            return send(400, { error: e instanceof SyntaxError ? "Anfrage ungültig" : e.message });
          }
          return send(200, { ok: true });
        }
        const action = Object.hasOwn(actions, path.slice(8)) && path.startsWith("/ui/api/") ? actions[path.slice(8)] : null;
        if (action) {
          const body = await json(action.max ?? 2_100_000, action.tooBig);
          const claims = verifySession(access?.secret, body.session);
          if (!claims) return send(401, { error: "Die Anmeldung aus StageCraft ist abgelaufen.", code: "session" });
          if (!state.context) await check();
          if (claims.org !== state.context?.organization?.id) return send(403, { error: "Dieses Vision ist mit einer anderen Organisation verbunden." });
          if (!can(claims, action.right)) return send(403, { error: `Dir fehlt in StageCraft das Recht, ${RIGHTS[action.right]}.` });
          if (!ID.test(body[action.id] ?? "")) return send(400, { error: "Anfrage ungültig" });
          const out = await action.run(body[action.id], body, claims, (...a) => request({ "x-stagecraft-session": body.session }, ...a));
          return send(200, out, Buffer.isBuffer(out) ? "model/gltf-binary" : undefined);
        }
        if (path === "/ui/api/status") {
          const claims = verifySession(access?.secret, (await json()).session);
          if (!claims) return send(401, { error: "Die Anmeldung aus StageCraft passt nicht. Falls das so bleibt: in StageCraft beim Plugin „Erneuern“ und beide Werte neu unter /einrichten eintragen." });
          const s = await check();
          if (s.context && claims.org !== s.context.organization?.id) return send(403, { error: "Dieses Vision ist mit einer anderen Organisation verbunden." });
          return send(200, { connected: s.connected, reason: s.reason, organization: s.context?.organization?.name ?? null, version, checkedAt: s.checkedAt });
        }
      }
      send(404, { error: "nicht gefunden" });
    } catch (e) {
      if (e instanceof Refused) return send(e.status, e.body);
      if (e instanceof SyntaxError) return send(400, { error: "Anfrage ungültig" });
      if (e.code === "ENOENT") return send(404, { error: "nicht gefunden" });
      log.error("Fehler:", e.name, e.code ?? "");
      if (!res.headersSent) send(500, { error: "Interner Fehler" });
    }
  });
  return { server, check };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8761);
  const { server, check } = service({ url: process.env.STAGECRAFT_URL, dataDir: process.env.DATEN_DIR ?? fileURLToPath(here("./daten")) });
  server.listen(port, "0.0.0.0", () => console.log(`Vision-Plugin ${version}: Port ${port}`));
  // regelmäßig nachfragen: hält „zuletzt benutzt“ in StageCraft aktuell
  check();
  setInterval(check, 5 * 60_000).unref();
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => (server.closeAllConnections(), server.close(() => process.exit(0))));
}

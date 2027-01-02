#!/usr/bin/env node
// Vision-Vermittler als Programm für macOS, Windows und Linux: startet bridge.mjs und zeigt dazu eine Seite im Browser
// mit Zustand, Einstellungen und Beenden. Gebaut mit build.mjs, im Quelltext: node bridge/main.mjs. Keine Abhängigkeiten.
import { execFile, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { start } from "./bridge.mjs";
import { page, trouble } from "./page.mjs";

const NAME = "vision-vermittler", LIVE = "https://vision.stagecraft.solutions";
/** Setzt build.mjs beim Bauen davor. Aus dem Quelltext gestartet kommen die Farben direkt aus Vision */
const BUILT = globalThis.__VERMITTLER__ ?? { version: "", look: readFileSync(new URL("../src/style.css", import.meta.url), "utf8").match(/\/\* LOOK:START[\s\S]*?LOOK:END \*\//)?.[0] ?? "" };

// ---------- Einstellungen ----------
export function folder(platform = process.platform, env = process.env, home = homedir()) {
  if (platform === "darwin") return join(home, "Library", "Application Support", "Vision-Vermittler");
  if (platform === "win32") return join(env.APPDATA || join(home, "AppData", "Roaming"), "Vision-Vermittler");
  return join(env.XDG_CONFIG_HOME || join(home, ".config"), NAME);
}
/** Nur Adressen ohne Pfad, so wie der Browser sie meldet */
export function site(x) { try { const u = new URL(String(x)); return /^https?:$/.test(u.protocol) && u.origin === String(x).replace(/\/$/, "") ? u.origin : ""; } catch { return ""; } }
export function load(dir) {
  let c = {}; try { c = JSON.parse(readFileSync(join(dir, "einstellungen.json"), "utf8")) ?? {}; } catch { /* erster Start */ }
  return { origins: Array.isArray(c.origins) ? c.origins.map(site).filter(Boolean).slice(0, 50) : [], artnetStart: c.artnetStart === 0 ? 0 : 1 };
}
const save = (dir, c) => { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, "einstellungen.json"), `${JSON.stringify(c, null, 2)}\n`); };

// ---------- Mit der Anmeldung starten ----------
const xml = (s) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`), RUN = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const reg = (args) => new Promise((ok, no) => { execFile("reg", args, { windowsHide: true }, (e, out) => (e ? no(e) : ok(out))); });
/** Eintrag je System: get() sagt, ob und für welches Programm er gilt. Ohne Administratorrechte, nur für dieses Benutzerkonto */
export function autostart({ platform = process.platform, env = process.env, home = homedir(), exe = process.execPath, registry = reg } = {}) {
  if (platform === "win32") return {
    async get() { try { const t = await registry(["query", RUN, "/v", "VisionVermittler"]); return { on: true, mine: t.includes(`"${exe}"`) }; } catch { return { on: false, mine: false }; } },
    async set(on) { if (on) await registry(["add", RUN, "/v", "VisionVermittler", "/t", "REG_SZ", "/d", `"${exe}" --still`, "/f"]); else if ((await this.get()).on) await registry(["delete", RUN, "/v", "VisionVermittler", "/f"]); },
  };
  const mac = platform === "darwin", file = mac ? join(home, "Library", "LaunchAgents", "solutions.stagecraft.vision-vermittler.plist") : join(env.XDG_CONFIG_HOME || join(home, ".config"), "autostart", `${NAME}.desktop`);
  // Im Desktop-Eintrag gelten zwei Ebenen: Zeichen im Argument und danach der Rückstrich im Wert
  const text = mac ? `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>Label</key><string>solutions.stagecraft.vision-vermittler</string><key>ProgramArguments</key><array><string>${xml(exe)}</string><string>--still</string></array><key>RunAtLoad</key><true/></dict></plist>\n`
    : `[Desktop Entry]\nType=Application\nName=Vision-Vermittler\nExec="${exe.replace(/["`$\\]/g, "\\$&").replace(/\\/g, "\\\\").replace(/%/g, "%%")}" --still\nTerminal=false\n`;
  return {
    async get() { try { return { on: true, mine: readFileSync(file, "utf8") === text }; } catch { return { on: false, mine: false }; } },
    async set(on) { if (!on) return rmSync(file, { force: true }); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); },
  };
}
/** macOS startet frisch geladene Programme aus einem wechselnden Ordner. Ein Eintrag dorthin liefe nach dem Neustart ins Leere */
export const loose = (exe) => /\/AppTranslocation\//.test(exe) || exe.startsWith("/Volumes/");

// ---------- Programm ----------
function show(url) {
  const [cmd, args] = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url]] : ["xdg-open", [url]];
  const c = spawn(cmd, args, { stdio: "ignore", detached: true, windowsHide: true }); c.on("error", () => console.log(`Im Browser öffnen: ${url}`)); c.unref();
}
const HEAD = { "cache-control": "no-store", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };
const inside = (ip = "") => /^(::ffff:)?127\.|^::1$/.test(ip);

/** Vermittler mit Seite. quit() ruft das Programm, wenn jemand „Beenden“ drückt */
export function serve({ port = 9410, host = "127.0.0.1", artnetStart, origins = [], dir = folder(), exe = process.execPath, packed = !!BUILT.version, auto = autostart({ exe }), version = BUILT.version, quit = () => {}, log: echo = console.log, ...more } = {}) {
  const lines = [], log = (t) => { lines.push({ at: Date.now(), text: String(t).slice(0, 300) }); if (lines.length > 100) lines.shift(); echo(t); }, set = load(dir), allowed = [LIVE, ...origins, ...set.origins], first = artnetStart ?? set.artnetStart, denied = new Set(); let counted = first;
  const change = { async autostart(on) { if (on && !packed) throw new Error("Das geht nur mit dem fertigen Programm, nicht aus dem Quelltext"); if (on && loose(exe)) throw new Error("Bitte den Vermittler erst in den Ordner „Programme“ ziehen und von dort neu starten"); await auto.set(!!on); },
    artnetStart(n) { counted = set.artnetStart = n === 0 ? 0 : 1; save(dir, set); b.count(counted); },
    allow(x) { const o = site(x); if (!o) throw new Error("Bitte nur die Adresse ohne Pfad angeben, zum Beispiel https://vision.example"); if (!allowed.includes(o)) { allowed.push(o); set.origins.push(o); save(dir, set); } b.refused.delete(o); },
    forget(x) { const i = set.origins.indexOf(x); if (i < 0) return; set.origins.splice(i, 1); allowed.splice(allowed.lastIndexOf(x), 1); save(dir, set); }, /** Vision versucht es immer wieder, deshalb bis zum Neustart nicht mehr fragen */ dismiss(x) { denied.add(x); } };
  const state = async () => ({ name: NAME, version, ...b.info(), now: Date.now(), artnetStart: counted, origins: set.origins, refused: [...b.refused].filter((o) => site(o) && !denied.has(o)), autostart: (await auto.get()).on, packed, lines: lines.slice(-30) });
  const reply = (r, code, body, type = "application/json") => { r.writeHead(code, { ...HEAD, "content-type": `${type}; charset=utf-8` }); r.end(type === "application/json" ? JSON.stringify(body) : body); };
  // Die Seite gibt es nur auf diesem Rechner und nur unter eigener Adresse. Ändern darf nur sie selbst, keine andere Webseite
  const answer = (q, r) => {
    const at = (q.url ?? "").split("?")[0], own = q.headers.host ?? ""; if (!["/", "/status", "/set", "/quit"].includes(at) || !inside(q.socket.remoteAddress) || !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(own)) return false;
    if (q.method === "GET" && at === "/") { reply(r, 200, page(BUILT.look), "text/html"); return true; } if (q.method === "GET" && at === "/status") { state().then((s) => reply(r, 200, s), (e) => reply(r, 500, { error: e.message })); return true; }
    if (q.method !== "POST" || q.headers.origin !== `http://${own}`) { reply(r, 403, { error: "Nicht erlaubt" }); return true; }
    if (at === "/quit") { reply(r, 200, {}); log("Beendet"); setTimeout(quit, 100); return true; }
    let t = ""; q.on("data", (d) => { t += d; if (t.length > 5000) q.destroy(); }); q.on("end", async () => { try { const m = JSON.parse(t); for (const k of Object.keys(change)) if (k in m) await change[k](m[k]); reply(r, 200, await state()); } catch (e) { reply(r, 400, { error: e.message }); } }); return true;
  };
  const b = start({ port, host, artnetStart: first, origins: allowed, log, page: answer, ...more }); return b;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function running(port) { try { const r = await fetch(`http://127.0.0.1:${port}/status`, { signal: AbortSignal.timeout(1500) }), s = await r.json(); return s.name === NAME ? s : null; } catch { return null; } }
export async function run(a) {
  const all = (n) => a.flatMap((x, i) => (x === `--${n}` && a[i + 1] ? [a[i + 1]] : [])), one = (n, d) => all(n).at(-1) ?? d, port = +one("port", 9410), url = `http://127.0.0.1:${port}/`, still = a.includes("--still");
  if (a.includes("--version")) return console.log(BUILT.version || "Quelltext");
  if (a.includes("--help")) return console.log("vision-vermittler [--still] [--port 9410] [--host 127.0.0.1] [--artnet-start 1] [--origin https://vision.example] [--version]\n--still öffnet die Seite im Browser nicht. Beschreibung: https://github.com/StagecraftSolutions/vision/tree/main/bridge");
  // Zweiter Start zeigt nur die Seite. Läuft noch eine andere Version, löst diese sie ab
  const old = await running(port); if (old && (old.version === BUILT.version || !BUILT.version)) { if (!still) show(url); return; }
  if (old) { await fetch(`${url}quit`, { method: "POST", headers: { origin: `http://127.0.0.1:${port}` } }).catch(() => {}); for (let i = 0; i < 20 && (await running(port)); i++) await sleep(250); await sleep(500); }
  const auto = autostart(); if (BUILT.version && !loose(process.execPath)) { const s = await auto.get(); if (s.on && !s.mine) await auto.set(true).catch(() => {}); }   // Programm wurde verschoben oder ersetzt
  let b, done = false; const quit = () => { if (done) return; done = true; b.stop(); setTimeout(() => process.exit(process.exitCode ?? 0), 400); };
  const n = one("artnet-start"); b = serve({ port, host: one("host", "127.0.0.1"), artnetStart: n === undefined ? undefined : +n, origins: all("origin"), auto, quit,
    failed: (e) => { process.exitCode = 1; if (still) return quit(); const s = createServer((_, r) => { r.writeHead(200, { ...HEAD, "content-type": "text/html; charset=utf-8" }); r.end(trouble(BUILT.look, port, e)); setTimeout(quit, 3000); }); s.listen(0, "127.0.0.1", () => show(`http://127.0.0.1:${s.address().port}/`)); setTimeout(quit, 60000); } });
  b.web.once("listening", () => { if (!still) show(url); }); for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, quit);
}

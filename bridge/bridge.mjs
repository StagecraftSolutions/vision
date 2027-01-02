#!/usr/bin/env node
// Art-Net- und sACN-Vermittler für Vision: nimmt DMX aus dem Netz an und reicht es über WebSocket an den Browser weiter. Nur Empfang, gesendet wird nichts ins Lichtnetz.
// Ohne Abhängigkeiten, läuft mit Node ab 20: node bridge.mjs [--port 9410] [--host 127.0.0.1] [--artnet-start 1] [--origin https://…]. docs/dmx.md
import { createHash } from "node:crypto";
import { createSocket } from "node:dgram";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { pathToFileURL } from "node:url";

const SIZE = 512, HOLD = 2500;
/** ArtDmx: { u, data } mit u wie im Paket, also ab 0 */
export function artDmx(b) {
  if (b.length < 20 || b.toString("latin1", 0, 8) !== "Art-Net\0" || b.readUInt16LE(8) !== 0x5000) return null;
  const n = b.readUInt16BE(16); if (n < 1 || n > SIZE || b.length < 18 + n) return null; return { u: b.readUInt16LE(14) & 0x7fff, data: b.subarray(18, 18 + n) };
}
/** sACN (E1.31): { u, data, prio, end, source } mit u ab 1 */
export function sacn(b) {
  if (b.length < 126 || b.toString("latin1", 4, 13) !== "ASC-E1.17" || b.readUInt32BE(18) !== 4 || b.readUInt32BE(40) !== 2) return null;
  const n = b.readUInt16BE(123) - 1, opt = b[112]; if (b[117] !== 2 || b[125] !== 0 || n < 0 || n > SIZE || b.length < 126 + n || opt & 0x80) return null;   // 0x80: Vorschau, nicht für die Bühne
  return { u: b.readUInt16BE(113), data: b.subarray(126, 126 + n), prio: b[108], end: !!(opt & 0x40), source: b.toString("hex", 22, 38) };
}
/** Letzter Stand je Universum. Bei sACN gewinnt die höhere Priorität, solange ihre Quelle sendet */
export class Desk {
  list = new Map();
  put(u, data, { prio = 100, source = "art", now = Date.now(), end = false } = {}) {
    const old = this.list.get(u); if (end) { if (old?.source === source) old.at = 0; return false; }
    if (old && old.source !== source && old.prio > prio && now - old.at < HOLD) return false;
    const next = new Uint8Array(SIZE); next.set(data); const same = old && Buffer.compare(old.data, next) === 0; this.list.set(u, { data: next, prio, source, at: now }); return !same;
  }
}
/** Nachricht an den Browser: Universum (16 Bit, oberes Byte zuerst) und 512 Werte */
export const message = (u, data) => { const b = Buffer.alloc(2 + SIZE); b.writeUInt16BE(u, 0); b.set(data, 2); return b; };
export function frame(data, op = 2) { const n = data.length, head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.from([0x80 | op, 127, 0, 0, 0, 0, n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]); return Buffer.concat([head, data]); }
/** Liest maskierte Nachrichten des Browsers. Gibt Nachrichten und den Rest zurück, null bei Unfug */
export function unframe(b) {
  const out = []; for (;;) {
    if (b.length < 6) return { out, rest: b }; const op = b[0] & 15, n = b[1] & 127, at = n === 126 ? 4 : 2, len = n === 126 ? b.readUInt16BE(2) : n; if (!(b[1] & 128) || n === 127) return null;
    if (b.length < at + 4 + len) return { out, rest: b }; const key = b.subarray(at, at + 4), d = Buffer.from(b.subarray(at + 4, at + 4 + len)); for (let i = 0; i < len; i++) d[i] ^= key[i & 3]; out.push({ op, data: d }); b = b.subarray(at + 4 + len);
  }
}
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
export function start({ port = 9410, host = "127.0.0.1", artnetStart = 1, origins = [], artnetPort = 6454, sacnPort = 5568, log = console.log, mdns, page, failed } = {}) {
  // MVR-Austausch steht in einer eigenen Datei. Fehlt sie, läuft der DMX-Eingang trotzdem
  let mvr = null; const extra = import("./xchange.mjs").then((m) => { mvr = m.attach(log, { mdns }); }, () => log("xchange.mjs fehlt im selben Ordner, MVR im Netzwerk geht dann nicht"));
  // Ebenso NDI. Die Laufzeit davon lädt erst, wenn Vision danach fragt
  let ndi = null; const video = import("./ndi.mjs").then((m) => { ndi = new m.Ndi(log); }, () => log("ndi.mjs fehlt im selben Ordner, NDI geht dann nicht"));
  const desk = new Desk(), clients = new Set(), dirty = new Set(), joined = new Set(), ok = (o) => LOCAL.test(o) || origins.includes(o);
  /** Was zuletzt ankam, für die Seite des Programms (app.mjs) */
  const heard = { artnet: { error: "", at: 0, from: "", universes: new Set() }, sacn: { error: "", at: 0, from: "", universes: new Set() } }, refused = new Set(), note = (k, u, from) => { const h = heard[k]; h.at = Date.now(); h.from = from.address; h.universes.add(u); };
  const send = (s, b) => { if (s.writableLength < 1e6) s.write(frame(b)); };
  const timer = setInterval(() => { for (const u of dirty) { const m = message(u, desk.list.get(u).data); for (const c of clients) send(c, m); } dirty.clear(); }, 25);
  const art = createSocket({ type: "udp4", reuseAddr: true }), acn = createSocket({ type: "udp4", reuseAddr: true }), put = (u, d, o) => { if (desk.put(u, d, o)) dirty.add(u); };
  art.on("message", (b, from) => { const m = artDmx(b); if (m) { note("artnet", m.u + artnetStart, from); put(m.u + artnetStart, m.data); } }); acn.on("message", (b, from) => { const m = sacn(b); if (m) { note("sacn", m.u, from); put(m.u, m.data, m); } });
  for (const [s, name, k] of [[art, "Art-Net", "artnet"], [acn, "sACN", "sacn"]]) s.on("error", (e) => { heard[k].error = e.code === "EADDRINUSE" ? "Der Anschluss ist schon belegt, läuft ein anderes Programm?" : e.message; log(`${name}: ${heard[k].error}`); });
  art.bind(artnetPort); acn.bind(sacnPort);
  // Erst alle Universen am Standardanschluss, dann an den übrigen Netzen: Linux erlaubt je Empfänger nur 20 Abos
  const join = (list) => {
    const want = list.filter((u) => Number.isInteger(u) && u > 0 && u < 64000).slice(0, 512), nets = Object.values(networkInterfaces()).flat().filter((x) => x.family === "IPv4" && !x.internal).map((x) => x.address);
    for (const ip of [undefined, ...nets]) for (const u of want) { const k = `${u}@${ip ?? ""}`; if (!joined.has(k) && joined.size < 4096) try { acn.addMembership(`239.255.${u >> 8}.${u & 255}`, ip); joined.add(k); } catch { /* schon dabei oder kein Multicast auf diesem Anschluss, Unicast geht trotzdem */ } }
  };
  const web = createServer(async (q, r) => {
    const from = q.headers.origin ?? ""; if (page?.(q, r)) return; await extra; if (mvr && q.url?.startsWith("/mvr")) {
      if (!ok(from)) { r.writeHead(403); r.end(); return; } const head = { "access-control-allow-origin": from, vary: "origin", "access-control-allow-private-network": "true", "access-control-allow-methods": "GET, POST", "access-control-allow-headers": "content-type" };
      if (q.method === "OPTIONS") { r.writeHead(204, head); r.end(); return; } if (mvr.web(q, r, (code, type, body) => { if (r.headersSent) return; r.writeHead(code, { ...head, "content-type": type }); r.end(body); })) return;
    }
    r.writeHead(200, { "content-type": "text/plain; charset=utf-8" }); r.end("Vermittler für Vision läuft. In Vision unter Patch, DMX-Eingang verbinden.\n"); });
  web.on("upgrade", async (q, s) => {
    const key = q.headers["sec-websocket-key"]; if (!key || !ok(q.headers.origin ?? "")) { const o = q.headers.origin ?? "ohne Herkunft"; if (!refused.has(o)) log(`Abgelehnt: ${o}. Erlauben auf der Seite des Vermittlers oder mit --origin`); if (key && refused.size < 5) refused.add(o); s.end("HTTP/1.1 403 Forbidden\r\n\r\n"); return; }
    s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash("sha1").update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64")}\r\n\r\n`); s.setNoDelay(true); s.on("error", () => {}); await extra; if (q.url?.startsWith("/mvr")) {
      if (!mvr) { s.end(frame(Buffer.alloc(0), 8)); return; } const bye = mvr.open((t) => { if (s.writableLength < 1e7) s.write(frame(Buffer.from(t), 1)); }); let rest = Buffer.alloc(0), gone = false; const drop = () => { if (gone) return; gone = true; bye(); s.destroy(); }; s.on("close", drop); s.on("error", drop);
      s.on("data", (b) => { const r = rest.length + b.length > 70000 ? null : unframe(Buffer.concat([rest, b])); if (!r) return drop(); rest = r.rest; for (const m of r.out) { if (m.op === 8) return drop(); if (m.op === 9) s.write(frame(m.data, 10)); else if (m.op === 1) void mvr.said(m.data.toString()); } }); return;
    }
    if (q.url?.startsWith("/ndi")) {
      await video; if (!ndi || s.destroyed) { s.end(frame(Buffer.alloc(0), 8)); return; } const w = ndi.open({ text: (t) => s.write(frame(Buffer.from(t), 1)), data: (b) => s.write(frame(b)), busy: () => s.writableLength > 0 }); let rest = Buffer.alloc(0); const drop = () => { w.close(); s.destroy(); }; s.on("close", drop); s.on("error", drop);
      s.on("data", (b) => { const r = rest.length + b.length > 70000 ? null : unframe(Buffer.concat([rest, b])); if (!r) return drop(); rest = r.rest; for (const m of r.out) { if (m.op === 8) return drop(); if (m.op === 9) s.write(frame(m.data, 10)); else if (m.op === 1) void w.said(m.data.toString()); } }); return;
    }
    clients.add(s); for (const [u, x] of desk.list) send(s, message(u, x.data));
    let rest = Buffer.alloc(0); const drop = () => { clients.delete(s); s.destroy(); }; s.on("close", drop); s.on("error", drop);
    s.on("data", (b) => { const r = rest.length + b.length > 70000 ? null : unframe(Buffer.concat([rest, b])); if (!r) return drop(); rest = r.rest; for (const m of r.out) { if (m.op === 8) return drop(); if (m.op === 9) s.write(frame(m.data, 10)); else if (m.op === 1) try { const l = JSON.parse(m.data.toString()).universes; if (Array.isArray(l)) join(l); } catch { /* unlesbar */ } } });
  });
  web.on("error", (e) => { log(e.code === "EADDRINUSE" ? `Anschluss ${port} ist schon belegt, läuft der Vermittler schon?` : e.message); if (failed) failed(e); else process.exitCode = 1; });
  web.listen(port, host, () => log(`Vision-Vermittler: ws://${host}:${web.address().port}, Art-Net ${artnetPort}, sACN ${sacnPort}`));
  return { web, art, acn, refused, get mvr() { return mvr; },
    info: () => ({ clients: clients.size, ...Object.fromEntries(Object.entries(heard).map(([k, h]) => [k, { ...h, universes: [...h.universes].sort((a, b) => a - b) }])), mvr: mvr ? { group: mvr.exchange.group, url: mvr.exchange.url, stations: mvr.exchange.peers.size } : null, ndi: ndi ? { why: ndi.why, sources: ndi.sources.length, receiving: ndi.receiving } : null }),
    /** Andere Zählung für Art-Net, ohne Neustart */
    count(n) { artnetStart = n; desk.list.clear(); heard.artnet.universes.clear(); }, stop() { clearInterval(timer); void mvr?.stop(); ndi?.stop(); for (const c of clients) c.destroy(); web.close(); art.close(); acn.close(); } };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), all = (n) => a.flatMap((x, i) => (x === `--${n}` && a[i + 1] ? [a[i + 1]] : [])), one = (n, d) => all(n).at(-1) ?? d;
  if (a.includes("--help")) console.log("node bridge.mjs [--port 9410] [--host 127.0.0.1] [--artnet-start 1] [--origin https://vision.example]");
  else start({ port: +one("port", 9410), host: one("host", "127.0.0.1"), artnetStart: +one("artnet-start", 1), origins: ["https://vision.stagecraft.solutions", ...all("origin")] });
}

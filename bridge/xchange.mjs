// MVR-xchange (DIN SPEC 15801): tauscht MVR-Dateien mit Lichtpulten und Planungsprogrammen im selben Netz. Gehört zu bridge.mjs, beide Dateien liegen im selben Ordner.
// Gruppe im lokalen Netz über mDNS und TCP oder ein gemeinsamer Dienst über WebSocket. Ohne Abhängigkeiten. docs/mvr.md
import { randomUUID } from "node:crypto";
import { createSocket } from "node:dgram";
import { connect, createServer } from "node:net";
import { hostname, networkInterfaces } from "node:os";

const TYPE = ["_mvrxchange", "_tcp", "local"], MDNS = "224.0.0.251", MAGIC = 778682, HEAD = 28, KEEP = 5, TTL = 120;
/** Größte angenommene Datei */
export const LIMIT = 300e6;
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i, str = (x, n = 300) => (typeof x === "string" ? x.replace(/[\u0000-\u001f]+/g, " ").slice(0, n) : ""), same = (a, b) => a.toLowerCase() === b.toLowerCase();

// ---------- Pakete ----------
/** Paket im TCP-Modus. type 0: JSON, 1: MVR-Datei */
export function pack(body, type = 0) { const d = type ? body : Buffer.from(JSON.stringify(body)), h = Buffer.alloc(HEAD); [MAGIC, 1, 0, 1, type].forEach((x, k) => h.writeUInt32BE(x, k * 4)); h.writeBigUInt64BE(BigInt(d.length), 20); return Buffer.concat([h, d]); }
/** Sammelt Pakete und gibt jede vollständige Nachricht an `got(type, data)`. false bei Unfug */
export function reader(got) {
  let held = [], size = 0, want = HEAD, head = null, parts = [], sum = 0;
  return (b) => {
    held.push(b); size += b.length;
    while (size >= want) {
      const all = held.length > 1 ? Buffer.concat(held) : held[0], x = all.subarray(0, want); held = [all.subarray(want)]; size -= want;
      if (!head) {
        const [magic, , no, count, type] = [0, 4, 8, 12, 16].map((k) => x.readUInt32BE(k)), len = Number(x.readBigUInt64BE(20)); if (magic !== MAGIC || type > 1 || count > 65536 || no >= Math.max(1, count)) return false;
        if (no === 0) { parts = []; sum = 0; } sum += len; if (sum > (type ? LIMIT : 5e6)) return false; head = { no, count, type }; want = len; continue;
      }
      parts.push(x); if (head.no + 1 >= head.count) { const d = Buffer.concat(parts); parts = []; sum = 0; if (head.type) got(1, d); else { let j; try { j = JSON.parse(d.toString()); } catch { return false; } if (!j || typeof j !== "object") return false; got(0, j); } }
      head = null; want = HEAD;
    }
    return true;
  };
}

// ---------- mDNS ----------
const label = (l) => { const b = Buffer.from(l).subarray(0, 63); return Buffer.concat([Buffer.from([b.length]), b]); }, nameOf = (n) => Buffer.concat([...n.map(label), Buffer.from([0])]), A = 1, PTR = 12, TXT = 16, SRV = 33;
const record = ({ name, type, ttl, data, flush }) => { const h = Buffer.alloc(10); h.writeUInt16BE(type, 0); h.writeUInt16BE(flush ? 0x8001 : 1, 2); h.writeUInt32BE(ttl, 4); h.writeUInt16BE(data.length, 8); return Buffer.concat([nameOf(name), h, data]); };
export function dns(questions, answers) { const h = Buffer.alloc(12); if (answers.length) h.writeUInt16BE(0x8400, 2); h.writeUInt16BE(questions.length, 4); h.writeUInt16BE(answers.length, 6); return Buffer.concat([h, ...questions.map((n) => Buffer.concat([nameOf(n), Buffer.from([0, PTR, 0, 1])])), ...answers.map(record)]); }
export function undns(b) {
  const word = (at) => { const out = []; let end = 0, hops = 0; for (let p = at; ;) { const n = b[p]; if (n === undefined || hops > 40) throw new Error("dns"); if ((n & 0xc0) === 0xc0) { end ||= p + 2; p = ((n & 63) << 8) | b[p + 1]; hops++; continue; } if (!n) return [out, end || p + 1]; if (p + 1 + n > b.length || out.length > 20) throw new Error("dns"); out.push(b.toString("utf8", p + 1, p + 1 + n)); p += 1 + n; } };
  try {
    let p = 12; const q = [], a = []; for (let k = b.readUInt16BE(4); k--;) { const [n, e] = word(p); q.push({ name: n, type: b.readUInt16BE(e) }); p = e + 4; }
    for (let k = b.readUInt16BE(6) + b.readUInt16BE(8) + b.readUInt16BE(10); k--;) {
      const [name, e] = word(p), type = b.readUInt16BE(e), ttl = b.readUInt32BE(e + 4), len = b.readUInt16BE(e + 8), at = e + 10, d = b.subarray(at, at + len); p = at + len;
      if (type === PTR) a.push({ name, type, ttl, to: word(at)[0] }); else if (type === SRV) a.push({ name, type, ttl, port: d.readUInt16BE(4), to: word(at + 6)[0] }); else if (type === A && len === 4) a.push({ name, type, ttl, ip: [...d].join(".") });
      else if (type === TXT) { const t = {}; for (let i = 0; i < d.length; i += 1 + d[i]) { const s = d.toString("utf8", i + 1, i + 1 + d[i]), k2 = s.indexOf("="); if (k2 > 0) t[s.slice(0, k2)] = s.slice(k2 + 1); } a.push({ name, type, ttl, txt: t }); }
    }
    return { q, a };
  } catch { return null; }
}
const key = (n) => n.join(".").toLowerCase(), ours = (n) => key(n.slice(-3)) === key(TYPE);
/** Gruppe steht direkt vor dem Diensttyp, davor bei manchen Programmen noch der Name der Station */
const groupOf = (n) => n.at(-4) ?? "";

/** Sucht und meldet Stationen im lokalen Netz */
class Finder {
  seen = new Map(); me = null; socks = []; timers = [];
  constructor(changed, log, { port = 5353, nets } = {}) { this.changed = changed; this.log = log; this.port = port; this.fixed = nets; this.nets = nets ?? []; }
  start() {
    if (this.socks.length) return; this.nets = this.fixed ?? [...new Set(Object.values(networkInterfaces()).flat().filter((x) => x.family === "IPv4").map((x) => x.address))]; for (const ip of this.nets) { const s = createSocket({ type: "udp4", reuseAddr: true }); s.on("error", (e) => { this.log(`mDNS ${ip}: ${e.message}`); this.socks = this.socks.filter((x) => x !== s); }); s.on("message", (b, from) => this.read(b, from.address)); s.bind(this.port, () => { try { s.addMembership(MDNS, ip); s.setMulticastInterface(ip); s.setMulticastTTL(255); s.setMulticastLoopback(true); } catch (e) { this.log(`mDNS ${ip}: ${e.message}`); } }); this.socks.push(s); }
    for (const t of [200, 1200, 4000]) this.timers.push(setTimeout(() => this.ask(), t)); this.timers.push(setInterval(() => this.ask(), 20000), setInterval(() => { const now = Date.now(); for (const [k, s] of this.seen) if (s.until < now) this.seen.delete(k); this.changed(); }, 5000));
  }
  stop() { this.leave(); for (const t of this.timers) clearTimeout(t); this.timers = []; const s = this.socks; this.socks = []; setTimeout(() => s.forEach((x) => { try { x.close(); } catch { /* schon zu */ } }), 50); this.seen.clear(); }
  send(b) { for (const s of this.socks) try { s.send(b, this.port, MDNS, () => {}); } catch { /* noch nicht bereit */ } }
  ask() { this.send(dns([TYPE], [])); if (this.me) this.tell(); }
  /** Meldet die eigene Station an */
  join(group, station, port) { this.me = { group, station, port }; this.start(); for (const t of [250, 1300]) this.timers.push(setTimeout(() => this.tell(), t)); }
  leave() { if (this.me) { this.tell(0); this.me = null; } }
  tell(ttl = TTL) {
    if (!this.me) return; const { group, station, port } = this.me, short = station.id.slice(0, 8), host = [`vision-${short}`, "local"], name = [`Vision-${short}`, group, ...TYPE], sub = [group, ...TYPE], srv = Buffer.alloc(6); srv.writeUInt16BE(port, 4);
    const txt = Buffer.concat([`StationName=${station.name}`, `StationUUID=${station.id}`].map((t) => { const b = Buffer.from(t).subarray(0, 255); return Buffer.concat([Buffer.from([b.length]), b]); })), ips = this.nets.filter((x) => this.nets.length === 1 || !x.startsWith("127."));
    this.send(dns([], [{ name: TYPE, type: PTR, ttl, data: nameOf(name) }, { name: sub, type: PTR, ttl, data: nameOf(name) }, { name, type: SRV, ttl, data: Buffer.concat([srv, nameOf(host)]), flush: true }, { name, type: TXT, ttl, data: txt, flush: true }, ...ips.map((ip) => ({ name: host, type: A, ttl, data: Buffer.from(ip.split(".").map(Number)), flush: true }))]));
  }
  read(b, from) {
    const m = undns(b); if (!m) return; if (this.me && m.q.some((q) => ours(q.name) || (q.name.length === 3 && key(q.name) === key(TYPE)))) this.tell(); if (!m.a.length) return;
    let hit = false; const ips = new Map(); for (const r of m.a) if (r.type === A) ips.set(key(r.name), [...(ips.get(key(r.name)) ?? []), r.ip]);
    for (const r of m.a) {
      const n = r.type === PTR && ours(r.name) ? r.to : r.type !== PTR && r.type !== A && ours(r.name) ? r.name : null; if (!n || n.length < 4 || !ours(n) || this.seen.size > 500) continue; const k = key(n), old = this.seen.get(k); if (!r.ttl) { hit = this.seen.delete(k) || hit; continue; }
      const s = old ?? { group: groupOf(n), id: "", name: "", host: "", port: 0 }; s.until = Date.now() + Math.max(60, r.ttl) * 1000; if (!old) { this.seen.set(k, s); hit = true; }
      if (r.type === SRV) { const ip = ips.get(key(r.to)) ?? [], host = ip.includes(from) || !ip.length ? from : ip[0]; if (s.port !== r.port || s.host !== host) { s.port = r.port; s.host = host; hit = true; } }
      if (r.type === TXT) { const id = ID.test(r.txt.StationUUID ?? "") ? r.txt.StationUUID.toLowerCase() : "", name = str(r.txt.StationName); if (s.id !== id || s.name !== name) { s.id = id; s.name = name; hit = true; } }
    }
    if (hit) this.changed();
  }
}

// ---------- Station ----------
/** Eine Station: eigene Stände, die anderen Stationen und ihre Stände */
export class Exchange {
  me = { id: randomUUID(), name: hostname() }; files = new Map(); peers = new Map(); group = ""; url = ""; note = ""; move = ""; server = null; ws = null; waiting = []; /** Haben sich abgemeldet, ihr Dienst darf weiter sichtbar sein */ left = new Set();
  constructor(changed, { log = () => {}, mdns = {} } = {}) { this.tell = changed; this.log = log; this.finder = new Finder(() => { this.meet(); this.tell(); }, log, mdns); }
  get state() {
    const groups = [...new Set([...this.finder.seen.values()].map((s) => s.group).filter(Boolean))].sort(), own = [...this.files.values()].map((f) => ({ ...f.commit, own: true })), list = [...this.peers.values()];
    return { group: this.group, url: this.url, note: this.note, move: this.move, groups, stations: list.map(({ id, name, provider, ok }) => ({ id, name, provider, ok })), commits: [...own, ...list.flatMap((p) => p.commits.map((c) => ({ ...c, station: p.name, own: false })))] };
  }
  /** Sucht nach Gruppen, ohne sich anzumelden */
  browse() { this.finder.start(); }
  hello(type = "MVR_JOIN", more = {}) { return { Type: type, ...more, Provider: "StageCraft Vision", StationName: this.me.name, verMajor: 1, verMinor: 6, StationUUID: this.me.id, Commits: [...this.files.values()].map((f) => this.commit(f.commit)) }; }
  commit(c) { return { Type: "MVR_COMMIT", verMajor: 1, verMinor: 6, FileSize: c.size, FileUUID: c.id, StationUUID: this.me.id, ForStationsUUID: [], Comment: c.comment, FileName: c.name }; }
  async join({ group = "", url = "", id, name }) {
    await this.leave(); if (ID.test(id ?? "")) this.me.id = id.toLowerCase(); this.me.name = str(name, 100) || this.me.name; this.note = ""; this.move = "";
    if (url) return this.dial(url); this.group = str(group, 60).trim() || "Default";
    await new Promise((ok, no) => { const s = createServer((c) => this.serve(c)); s.once("error", no); s.listen(0, () => { this.server = s; ok(); }); }); this.finder.join(this.group, this.me, this.server.address().port); this.meet(); this.tell();
  }
  async leave() {
    const bye = { Type: "MVR_LEAVE", FromStationUUID: this.me.id, StationUUID: this.me.id }; if (this.ws) { const w = this.ws; this.ws = null; try { w.send(JSON.stringify(bye)); } catch { /* schon weg */ } w.close(); }
    if (this.group) { await Promise.allSettled([...this.peers.values()].filter((p) => p.port).map((p) => this.ask(p, bye, 1500))); this.finder.leave(); } this.server?.close(); this.server = null; this.group = this.url = ""; this.peers.clear(); this.left.clear(); for (const w of this.waiting.splice(0)) w.no(new Error("Verbindung beendet")); this.tell();
  }
  stop() { const done = this.leave(); this.finder.stop(); return done; }
  /** Neue Stationen der Gruppe begrüßen */
  meet() {
    if (!this.group) return; const here = new Set(); for (const s of this.finder.seen.values()) {
      if (!s.port || !same(s.group, this.group) || s.id === this.me.id || (!s.id && s.port === this.server?.address().port)) continue; const id = s.id || `${s.host}:${s.port}`; if (this.left.has(id)) continue; here.add(id); const p = this.peer(id); p.host = s.host; p.port = s.port; p.name ||= s.name; p.mdns = true;
      const at = `${s.host}:${s.port}`; if (p.at === at && (p.ok || Date.now() - p.tried < 15000)) continue; p.at = at; p.tried = Date.now(); this.ask(p, this.hello()).then((r) => this.welcome(id, r)).catch((e) => { p.ok = false; this.log(`MVR-xchange ${p.name}: ${e.message}`); this.tell(); });
    }
    for (const [id, p] of this.peers) if (p.mdns && !here.has(id)) this.peers.delete(id);
  }
  peer(id) { let p = this.peers.get(id); if (!p) { if (this.peers.size > 200) throw new Error("zu viele Stationen"); this.peers.set(id, (p = { id, name: "", provider: "", ok: false, commits: [], tried: 0 })); } return p; }
  /** Antwort auf MVR_JOIN oder ein MVR_JOIN einer anderen Station */
  welcome(id, m) {
    if (m.OK === false) { this.note = str(m.Message) || "Die Gruppe hat abgelehnt"; this.tell(); return; } const p = this.peer(id); p.ok = true; p.name = str(m.StationName, 100) || p.name || "Station"; p.provider = str(m.Provider, 100); const list = Array.isArray(m.Commits) ? m.Commits : []; if (!this.url) p.commits = []; for (const c of list.slice(-50)) this.note1(c, id); this.tell();
  }
  /** Merkt einen angebotenen Stand. Über einen WebSocket-Dienst kommen auch Stände weiterer Stationen an */
  note1(c, from) {
    if (!c || !ID.test(c.FileUUID ?? "") || (Array.isArray(c.ForStationsUUID) && c.ForStationsUUID.length && !c.ForStationsUUID.some((x) => same(String(x), this.me.id)))) return false; const owner = this.url && ID.test(c.StationUUID ?? "") ? c.StationUUID.toLowerCase() : from; if (owner === this.me.id) return false; const p = this.peer(owner), id = c.FileUUID.toLowerCase();
    p.name ||= str(c.StationName, 100) || "Station"; p.ok = true; p.commits = [...p.commits.filter((x) => x.id !== id), { id, name: str(c.FileName, 200), comment: str(c.Comment, 500), size: Number.isFinite(+c.FileSize) ? +c.FileSize : 0, at: Date.now() }].slice(-50); return true;
  }
  /** Beantwortet eine Nachricht. Ergebnis: Objekt oder Datei, null ohne Antwort */
  answer(m, host) {
    const from = ID.test(m.StationUUID ?? m.FromStationUUID ?? "") ? String(m.StationUUID ?? m.FromStationUUID).toLowerCase() : "", bad = (t, Message) => ({ Type: `${t}_RET`, OK: false, Message });
    switch (m.Type) {
      case "MVR_JOIN": if (!from) return bad("MVR_JOIN", "StationUUID missing"); this.left.delete(from); this.welcome(from, m); return this.hello("MVR_JOIN_RET", { OK: true, Message: "" });
      case "MVR_LEAVE": if (from) { this.peers.delete(from); this.left.add(from); this.tell(); } return { Type: "MVR_LEAVE_RET", OK: true, Message: "" };
      case "MVR_COMMIT": { const p = from || [...this.peers.values()].find((x) => x.host === host)?.id; if (!p || !ID.test(m.FileUUID ?? "")) return bad("MVR_COMMIT", "StationUUID or FileUUID missing"); this.note1(m, p); this.tell(); return { Type: "MVR_COMMIT_RET", OK: true, Message: "" }; }
      case "MVR_REQUEST": { const f = m.FileUUID ? this.files.get(String(m.FileUUID).toLowerCase()) : [...this.files.values()].at(-1); return f ? f.data : bad("MVR_REQUEST", "The MVR is not available on this client"); }
      case "MVR_NEW_SESSION_HOST": {
        const url = str(m.ServiceURL), name = str(m.ServiceName); if (!url === !name) return bad("MVR_NEW_SESSION_HOST", "Set either ServiceName or ServiceURL");
        // Auf eine fremde Adresse wechselt Vision nur, wenn jemand zustimmt
        this.move = url || name.replace(/\._mvrxchange\._tcp\.local\.?$/i, ""); this.tell(); return bad("MVR_NEW_SESSION_HOST", "Waiting for confirmation by the user");
      }
      default: return /_RET$/.test(m.Type ?? "") ? null : bad(str(m.Type, 40) || "MVR", "Unknown message");
    }
  }
  serve(c) {
    const host = c.remoteAddress?.replace(/^::ffff:/, ""); c.on("error", () => c.destroy()); c.setTimeout(60000, () => c.destroy());
    const read = reader((type, m) => { if (type) return; let r; try { r = this.answer(m, host); } catch { c.destroy(); return; } if (r) c.write(pack(r, Buffer.isBuffer(r) ? 1 : 0)); }); c.on("data", (b) => { if (!read(b)) c.destroy(); });
  }
  /** Eine Nachricht an eine Station, mit ihrer Antwort */
  ask(p, m, ms = 15000) {
    return new Promise((ok, no) => { const c = connect(p.port, p.host), end = (f, x) => { c.destroy(); f(x); }; c.setTimeout(ms, () => end(no, new Error("keine Antwort"))); c.on("error", (e) => end(no, e)); c.on("close", () => no(new Error("Verbindung geschlossen"))); const read = reader((_, d) => end(ok, d)); c.on("data", (b) => { if (!read(b)) end(no, new Error("unlesbare Antwort")); }); c.write(pack(m)); });
  }
  /** Bietet der Gruppe einen Stand an. Die letzten fünf bleiben abrufbar */
  share(data, name, comment) {
    const commit = { id: randomUUID(), name: str(name, 200), comment: str(comment, 500), size: data.length, at: Date.now() }; this.files.set(commit.id, { commit, data }); while (this.files.size > KEEP) this.files.delete(this.files.keys().next().value);
    const m = this.commit(commit); if (this.ws) this.ws.send(JSON.stringify(m)); else if (this.group) for (const p of this.peers.values()) if (p.port) this.ask(p, m).catch((e) => this.log(`MVR-xchange ${p.name}: ${e.message}`)); this.tell(); return commit.id;
  }
  async fetch(id) {
    const own = this.files.get(id); if (own) return own.data; const p = [...this.peers.values()].find((x) => x.commits.some((c) => c.id === id)); if (!p) throw new Error("Den Stand bietet niemand mehr an"); const m = { Type: "MVR_REQUEST", FileUUID: id, FromStationUUID: p.id }; let r;
    if (this.ws) r = await new Promise((ok, no) => { const late = setTimeout(() => { const k = this.waiting.indexOf(w); if (k >= 0) { this.waiting.splice(k, 1); no(new Error("keine Antwort")); } }, 60000), w = { ok: (x) => { clearTimeout(late); ok(x); }, no: (e) => { clearTimeout(late); no(e); } }; this.waiting.push(w); this.ws.send(JSON.stringify(m)); });
    else if (p.port) r = await this.ask(p, m, 60000); else throw new Error("Die Station ist nicht erreichbar"); if (!Buffer.isBuffer(r)) throw new Error(str(r.Message) || "Die Station gibt den Stand nicht heraus"); return r;
  }
  /** WebSocket-Modus: ein gemeinsamer Dienst statt der Suche im Netz */
  dial(url) {
    if (!/^wss?:\/\//i.test(url)) throw new Error("Die Adresse beginnt mit ws:// oder wss://"); if (typeof WebSocket === "undefined") throw new Error("Ein MVR-Dienst über WebSocket braucht Node ab Version 22"); const w = new WebSocket(url); w.binaryType = "arraybuffer"; this.ws = w; this.url = url; this.note = "Verbindet …"; this.tell();
    w.onopen = () => { this.note = ""; w.send(JSON.stringify(this.hello())); this.tell(); }; w.onclose = w.onerror = () => { if (this.ws !== w) return; this.ws = null; this.url = ""; this.peers.clear(); this.note = "Der Dienst ist nicht erreichbar oder hat die Verbindung beendet"; for (const x of this.waiting.splice(0)) x.no(new Error(this.note)); this.tell(); };
    w.onmessage = (e) => {
      if (this.ws !== w) return; if (typeof e.data !== "string") { this.waiting.shift()?.ok(Buffer.from(e.data)); return; } let m; try { m = JSON.parse(e.data); } catch { return; } if (!m || typeof m !== "object") return;
      try { if (m.Type === "MVR_JOIN_RET") this.welcome(ID.test(m.StationUUID ?? "") ? m.StationUUID.toLowerCase() : "dienst", m); else if (m.Type === "MVR_REQUEST_RET") this.waiting.shift()?.ok(m); else { const r = this.answer(m); if (r) w.send(Buffer.isBuffer(r) ? r : JSON.stringify(r)); } } catch (x) { this.log(`MVR-xchange: ${x.message}`); }
    };
  }
}

// ---------- Verbindung zu Vision ----------
/** Hängt den Austausch an den Webserver des Vermittlers. Zustand und Befehle laufen über WebSocket unter /mvr, Dateien über HTTP. Erst wenn Vision ihn braucht, sucht er im Netz */
export function attach(log, options = {}) {
  const views = new Set(); let queued = false, idle = 0, last = ""; const x = new Exchange(() => { if (queued) return; queued = true; setTimeout(() => { queued = false; const s = JSON.stringify(x.state); if (s === last) return; last = s; for (const v of views) v(s); }, 30); }, { log, ...options });
  return {
    exchange: x,
    open(send) { clearTimeout(idle); views.add(send); x.browse(); send(JSON.stringify(x.state)); return () => { views.delete(send); if (!views.size) (idle = setTimeout(() => void x.stop(), 15000)).unref(); }; },
    async said(text) { let m; try { m = JSON.parse(text); } catch { return; } try { if (m?.join) await x.join(m.join); else if (m?.leave) { await x.leave(); x.note = ""; x.tell(); } } catch (e) { x.note = e.message; x.url = ""; x.tell(); } },
    /** GET /mvr/<Kennung> holt einen Stand, POST /mvr?name=…&comment=… bietet einen an */
    web(q, r, done) {
      const u = new URL(q.url, "http://x"); if (!u.pathname.startsWith("/mvr")) return false; const fail = (e) => done(502, "text/plain; charset=utf-8", e.message);
      if (q.method === "POST") { const l = []; let n = 0; q.on("data", (b) => { n += b.length; if (n > LIMIT) q.destroy(); else l.push(b); }); q.on("end", () => { const d = Buffer.concat(l); if (d.length < 4 || d.readUInt32BE(0) !== 0x504b0304) return done(400, "text/plain; charset=utf-8", "Keine MVR-Datei"); done(200, "text/plain", x.share(d, u.searchParams.get("name") ?? "", u.searchParams.get("comment") ?? "")); }); }
      else x.fetch(u.pathname.slice(5).toLowerCase()).then((d) => done(200, "application/zip", d), fail); return true;
    },
    stop: () => { clearTimeout(idle); return x.stop(); },
  };
}

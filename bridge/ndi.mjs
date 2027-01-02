// NDI für Vision: findet Quellen im Netz und reicht ihre Bilder über WebSocket an den Browser weiter. Nur Empfang, ohne Ton.
// Die NDI-Laufzeit liefert Vision nicht mit, sie ist von ndi.video zu installieren. Geladen wird sie erst, wenn Vision danach fragt.
// Aufgerufen wird sie über node:ffi (Node ab 26.1, steckt im fertigen Programm). Beschreibung: docs/ndi.md
import { existsSync } from "node:fs";
import { join } from "node:path";

const P = "pointer", B = "buffer", I = "int32", V = "void";
const CALLS = {
  NDIlib_initialize: [[], "bool"], NDIlib_destroy: [[], V],
  NDIlib_find_create_v2: [[B], P], NDIlib_find_destroy: [[P], V], NDIlib_find_get_current_sources: [[P, B], P],
  NDIlib_recv_create_v3: [[B], P], NDIlib_recv_destroy: [[P], V], NDIlib_recv_capture_v3: [[P, B, P, P, "uint32"], I], NDIlib_recv_free_video_v2: [[P, B], V],
};
/** Wo die Laufzeit liegen kann. Der Installateur von NDI setzt NDI_RUNTIME_DIR_V6 */
export function places(platform = process.platform, env = process.env, arch = process.arch) {
  const names = platform === "win32" ? [`Processing.NDI.Lib.${arch === "arm64" ? "arm64" : "x64"}.dll`] : platform === "darwin" ? ["libndi.dylib"] : ["libndi.so.6", "libndi.so.5"], set = [env.NDI_RUNTIME_DIR_V6, env.NDI_RUNTIME_DIR_V5].filter(Boolean);
  const std = platform === "win32" ? [`${env.ProgramFiles ?? "C:\\Program Files"}\\NDI\\NDI 6 Runtime\\v6`, `${env.ProgramFiles ?? "C:\\Program Files"}\\NDI\\NDI 5 Runtime\\v5`] : platform === "darwin" ? ["/usr/local/lib", "/Library/NDI SDK for Apple/lib/macOS"] : ["/usr/lib", "/usr/local/lib", arch === "arm64" ? "/usr/lib/aarch64-linux-gnu" : "/usr/lib/x86_64-linux-gnu"];
  return [...set, ...std].flatMap((d) => names.map((n) => join(d, n)));
}
const text = (s) => { const b = Buffer.from(`${s}\0`, "utf8"); return b; };

/** Kopf einer Bildnachricht: Breite, Höhe (je 32 Bit, kleines Ende) und Art (0 I420, 1 BGRA), danach die Bildpunkte ohne Lücken */
export const HEAD = 12;
/** UYVY (4:2:2) nach I420, das der Browser kennt. `src` hat `stride` Bytes je Zeile */
export function i420(src, w, h, stride) {
  const cw = w >> 1, ch = (h + 1) >> 1, out = Buffer.allocUnsafe(HEAD + w * h + 2 * cw * ch); out.writeUInt32LE(w, 0); out.writeUInt32LE(h, 4); out.writeUInt32LE(0, 8); let u = HEAD + w * h, v = u + cw * ch, o = HEAD;
  for (let y = 0; y < h; y++) { const from = y * stride, end = from + w * 2; for (let i = from + 1; i < end; i += 2) out[o++] = src[i]; if (!(y & 1)) for (let i = from; i < end; i += 4) { out[u++] = src[i]; out[v++] = src[i + 2]; } }
  return out;
}
export function bgra(src, w, h, stride) { const out = Buffer.allocUnsafe(HEAD + w * h * 4); out.writeUInt32LE(w, 0); out.writeUInt32LE(h, 4); out.writeUInt32LE(1, 8); for (let y = 0; y < h; y++) src.copy(out, HEAD + y * w * 4, y * stride, y * stride + w * 4); return out; }
const fourcc = (s) => Buffer.from(s, "latin1").readUInt32LE(0), UYVY = fourcc("UYVY"), BGRA = fourcc("BGRA"), BGRX = fourcc("BGRX");

const MISSING = "laufzeit", OLD = "alt";
/** Sucht Quellen und empfängt jede nur einmal, auch wenn mehrere Fenster sie zeigen */
export class Ndi {
  why = ""; names = []; #log; #env; #f = null; #ffi = null; #finder = null; #clients = new Set(); #in = new Map(); #tick = 0; #look = 0;
  constructor(log = () => {}, { files = places() } = {}) { this.#log = log; this.#env = files; }
  get sources() { return this.names; }
  get receiving() { return [...this.#in.keys()]; }
  /** Laufzeit laden. why bleibt leer, wenn es klappt */
  async #load() {
    if (this.#f) return; this.why = ""; const ffi = await import("node:ffi").catch(() => null); if (!ffi) { this.why = OLD; return; }
    const file = this.#env.find((f) => existsSync(f)); if (!file) { this.why = MISSING; return; }
    try {
      const { functions: f } = ffi.dlopen(file, Object.fromEntries(Object.entries(CALLS).map(([k, [a, r]]) => [k, { arguments: a, return: r }]))); if (!f.NDIlib_initialize()) throw new Error("Dieser Prozessor kann NDI nicht");
      this.#f = f; this.#ffi = ffi; this.#log(`NDI: Laufzeit geladen, ${file}`);
    } catch (e) { this.why = `NDI lässt sich nicht starten: ${e.message}`; this.#log(this.why); }
  }
  #state() { return JSON.stringify({ sources: this.names, why: this.why }); }
  #search() {
    const f = this.#f, ffi = this.#ffi; if (!f || !this.#clients.size) return;
    if (!this.#finder) { const c = Buffer.alloc(24); c[0] = 1; this.#finder = f.NDIlib_find_create_v2(c); if (!this.#finder) { this.#finder = null; return; } }
    const n = Buffer.alloc(4), at = f.NDIlib_find_get_current_sources(this.#finder, n), count = at ? Math.min(500, n.readUInt32LE(0)) : 0, list = Array.from({ length: count }, (_, i) => ffi.toString(ffi.getUint64(at, i * 16)) ?? "").filter(Boolean).sort();
    if (JSON.stringify(list) === JSON.stringify(this.names)) return; this.names = list; const t = this.#state(); for (const c of this.#clients) c.text(t);
  }
  /** Ein Fenster von Vision. `to.text` schickt Text, `to.data` ein Bild */
  open(to) {
    const c = { ...to, name: "", want: false, seen: 0 }; this.#clients.add(c);
    const ready = this.#load().then(() => { if (!this.#clients.has(c)) return; this.#search(); c.text(this.#state()); this.#look ||= setInterval(() => this.#search(), 1000); });
    return {
      /** { open: Name } empfängt eine Quelle, { next: true } holt deren nächstes Bild */
      said: async (t) => { await ready; if (!this.#clients.has(c)) return; let m; try { m = JSON.parse(t); } catch { return; } if (typeof m?.open === "string" && m.open.length < 400) this.#take(c, m.open); if (m?.next) { c.want = true; this.#give(c); } if (m?.again && this.why) { await this.#load(); this.#search(); c.text(this.#state()); } },
      close: () => { this.#leave(c); this.#clients.delete(c); if (!this.#clients.size) this.#rest(); },
    };
  }
  #take(c, name) {
    if (c.name === name || !this.#f) return; this.#leave(c); let r = this.#in.get(name);
    if (!r) {
      const a = text(name), me = text("Vision"), s = Buffer.alloc(40); s.writeBigUInt64LE(this.#ffi.getRawPointer(a), 0); s.writeInt32LE(1, 16); s.writeInt32LE(100, 20); s.writeBigUInt64LE(this.#ffi.getRawPointer(me), 32);   // UYVY oder BGRA, volle Größe, ohne Halbbilder
      const p = this.#f.NDIlib_recv_create_v3(s); if (!p) { c.text(JSON.stringify({ sources: this.names, why: "Diese Quelle lässt sich nicht öffnen" })); return; }
      r = { p, users: new Set(), held: null, seq: 0, packed: 0, data: null, names: [a, me] }; this.#in.set(name, r); this.#tick ||= setInterval(() => this.#pull(), 8); this.#log(`NDI: empfängt ${name}`);
    }
    r.users.add(c); c.name = name; c.seen = 0;
  }
  #leave(c) { const r = this.#in.get(c.name); c.name = ""; c.want = false; if (!r) return; r.users.delete(c); if (!r.users.size) this.#close(r); }
  #close(r) { for (const [k, x] of this.#in) if (x === r) this.#in.delete(k); if (r.held) this.#f.NDIlib_recv_free_video_v2(r.p, r.held); this.#f.NDIlib_recv_destroy(r.p); if (!this.#in.size) { clearInterval(this.#tick); this.#tick = 0; } }
  /** Holt alles, was angekommen ist, und behält nur das neueste Bild. Wartet nie, damit DMX weiterläuft */
  #pull() {
    for (const r of this.#in.values()) {
      for (let i = 0; i < 10; i++) { const v = Buffer.alloc(72), kind = this.#f.NDIlib_recv_capture_v3(r.p, v, 0n, 0n, 0); if (kind === 0 || kind === 4) break; if (kind !== 1) continue; if (r.held) this.#f.NDIlib_recv_free_video_v2(r.p, r.held); r.held = v; r.seq++; }
      for (const c of r.users) this.#give(c);
    }
  }
  #give(c) {
    const r = this.#in.get(c.name); if (!c.want || !r?.held || c.seen === r.seq || c.busy?.()) return;
    if (r.packed !== r.seq) { const v = r.held, w = v.readInt32LE(0), h = v.readInt32LE(4), kind = v.readUInt32LE(8), stride = v.readInt32LE(48) || w * (kind === UYVY ? 2 : 4), at = v.readBigUInt64LE(40); r.packed = r.seq; r.data = null; if (at && w > 0 && h > 0 && w <= 8192 && h <= 8192 && (kind === UYVY || kind === BGRA || kind === BGRX)) { const src = this.#ffi.toBuffer(at, stride * h, false); r.data = kind === UYVY ? i420(src, w & ~1, h, stride) : bgra(src, w, h, stride); } }
    c.seen = r.seq; if (r.data) { c.want = false; c.data(r.data); }
  }
  #rest() { clearInterval(this.#look); this.#look = 0; if (this.#finder) { this.#f.NDIlib_find_destroy(this.#finder); this.#finder = null; } this.names = []; }
  stop() { for (const c of [...this.#clients]) this.#leave(c); this.#clients.clear(); this.#rest(); if (this.#f) { this.#f.NDIlib_destroy(); this.#f = null; } }
}

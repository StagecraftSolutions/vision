// NDI über den Vermittler (bridge/ndi.mjs): Liste der Quellen und deren Bilder. Beschreibung: docs/ndi.md
const HEAD = 12, WAIT = 6000;
/** Adresse des Vermittlers, dieselbe wie beim DMX-Eingang */
export const bridgeUrl = (path = "") => { let u = "ws://127.0.0.1:9410"; try { u = localStorage.getItem("vision.dmx") ?? u; } catch { /* Vorgabe */ } return u.replace(/\/+$/, "") + path; };
export const canNdi = typeof VideoFrame === "function" && typeof WebSocket === "function";
/** `why`: leer, „laufzeit“, „alt“ oder ein Satz vom Vermittler. `state` „weg“: kein Vermittler erreichbar */
export interface Found { state: "aus" | "sucht" | "an" | "weg"; sources: string[]; why: string }

const dial = (on: { open(ws: WebSocket): void; text(m: { sources: string[]; why: string }): void; data?(b: ArrayBuffer): void; gone(): void }) => {
  let ws: WebSocket; try { ws = new WebSocket(bridgeUrl("/ndi")); } catch { queueMicrotask(on.gone); return null; } ws.binaryType = "arraybuffer";
  ws.onopen = () => on.open(ws); ws.onclose = () => on.gone(); ws.onmessage = (e) => { if (e.data instanceof ArrayBuffer) { if (e.data.byteLength > HEAD) on.data?.(e.data); return; } try { const m = JSON.parse(e.data as string) as { sources?: unknown; why?: unknown }; if (Array.isArray(m.sources)) on.text({ sources: m.sources.map(String), why: String(m.why ?? "") }); } catch { /* unlesbar */ } }; return ws;
};
/** Hält die Liste der Quellen aktuell, solange die Auswahl offen ist */
export class Finder {
  now: Found = { state: "aus", sources: [], why: "" }; private ws: WebSocket | null = null; private timer = 0; private tell: () => void;
  constructor(tell: () => void) { this.tell = tell; }
  private set(n: Partial<Found>) { const next = { ...this.now, ...n }; if (JSON.stringify(next) === JSON.stringify(this.now)) return; this.now = next; this.tell(); }
  start() {
    clearTimeout(this.timer); if (this.now.state === "aus") this.set({ state: "sucht" });
    const ws = dial({ open: () => {}, text: (m) => this.set({ state: "an", ...m }), gone: () => { if (this.now.state === "aus" || this.ws !== ws) return; this.set({ state: "weg", sources: [], why: "" }); this.timer = window.setTimeout(() => this.start(), 3000); } }); this.ws = ws;
  }
  /** Noch einmal nach der Laufzeit sehen, nachdem sie installiert wurde */
  again() { if (this.ws?.readyState === 1) this.ws.send('{"again":true}'); }
  stop() { clearTimeout(this.timer); const w = this.ws; this.ws = null; this.set({ state: "aus", sources: [], why: "" }); w?.close(); }
}

/** Laufendes Bild einer Quelle. Das nächste kommt erst, wenn `ask` es holt. Bricht die Verbindung ab, bleibt das letzte Bild stehen und es versucht es weiter */
export class NetPicture {
  readonly canvas = document.createElement("canvas"); fresh = false; private g = this.canvas.getContext("2d")!; private ws: WebSocket | null = null; private over = false; private waits = false; private timer = 0; private first: (() => void) | null = null; private name: string;
  private constructor(name: string) { this.name = name; }
  get width() { return this.canvas.width; } get height() { return this.canvas.height; }
  static open(name: string): Promise<NetPicture> {
    const p = new NetPicture(name); return new Promise((ok, no) => { const late = setTimeout(() => { p.close(); no(new Error("kein Bild")); }, WAIT); p.first = () => { clearTimeout(late); p.first = null; ok(p); }; p.connect(); });
  }
  private connect() {
    this.ws = dial({ open: (ws) => { ws.send(JSON.stringify({ open: this.name })); this.waits = false; this.ask(); }, text: () => {}, data: (b) => this.take(b), gone: () => { this.ws = null; if (!this.over) this.timer = window.setTimeout(() => this.connect(), 3000); } });
  }
  ask() { if (this.waits || this.ws?.readyState !== 1) return; this.waits = true; this.ws.send('{"next":true}'); }
  private take(b: ArrayBuffer) {
    this.waits = false; const v = new DataView(b), w = v.getUint32(0, true), h = v.getUint32(4, true), yuv = v.getUint32(8, true) === 0, hd = h >= 720, space = hd ? "bt709" : "smpte170m"; let f: VideoFrame;
    try { f = new VideoFrame(new Uint8Array(b, HEAD), { format: yuv ? "I420" : "BGRA", codedWidth: w, codedHeight: h, timestamp: 0, ...(yuv ? { colorSpace: { matrix: space, primaries: space, transfer: space, fullRange: false } } : {}) } as VideoFrameBufferInit); } catch { return; }
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; } this.g.clearRect(0, 0, w, h); this.g.drawImage(f, 0, 0); f.close(); this.fresh = true; this.first?.();
  }
  close() { this.over = true; clearTimeout(this.timer); this.ws?.close(); }
}

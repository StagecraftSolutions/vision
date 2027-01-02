// Eigener Inhalt für die LED-Wände: Bild, Video, Kamera oder Capture-Karte und ein freigegebenes Fenster. Beschreibung: docs/led-wand.md
// Im Plan stehen nur Art und Name. Dateien liegen im Browser (IndexedDB), Kamera und Fenster gelten, bis die Seite neu lädt. Nichts geht über das Netz.
import { Finder, NetPicture } from "./ndi.ts";
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter } from "three";
import type { Media } from "../core/screen.ts";
import { meta } from "./store.ts";

/** Längste Seite des Bilds in Bildpunkten, Raster für das Licht in den Raum */
const MAX = 2560, GRID = 16;
const LIST = "medien", key = (id: string) => `medium:${id}`;
const WRONG = "Dieses Format kann der Browser nicht zeigen. Videos gehen als MP4 (H.264) oder WebM, Bilder als JPG, PNG oder WebP.";

/** Eine laufende Quelle mit ihrem Bild */
type Picture = HTMLVideoElement | ImageBitmap | NetPicture;
export class Feed {
  readonly texture: CanvasTexture; readonly stream: MediaStream | null; held = false;
  private pic: Picture; private url: string; private canvas = document.createElement("canvas"); private g = this.canvas.getContext("2d")!; private small = document.createElement("canvas");
  private sg: CanvasRenderingContext2D; private light = new Float32Array(GRID * GRID * 3); private goal = new Float32Array(GRID * GRID * 3); private stale = true; private used = 0; private seen = -1e9;
  constructor(pic: Picture, stream: MediaStream | null = null, url = "") {
    this.pic = pic; this.stream = stream; this.url = url; this.small.width = this.small.height = GRID; this.sg = this.small.getContext("2d", { willReadFrequently: false })!;
    this.texture = new CanvasTexture(this.canvas); this.texture.generateMipmaps = true; this.texture.minFilter = LinearMipmapLinearFilter; this.texture.magFilter = LinearFilter;
  }
  get video() { return this.pic instanceof HTMLVideoElement ? this.pic : null; }
  get net() { return this.pic instanceof NetPicture ? this.pic : null; }
  get size(): [number, number] { const p = this.pic; return p instanceof HTMLVideoElement ? [p.videoWidth, p.videoHeight] : [p.width, p.height]; }
  get moving() { return (!!this.video || !!this.net) && !this.held; }
  touch() { this.stale = true; }
  /** Nächstes Bild holen. `still`: Bewegung ist aus, das gezeigte Bild bleibt */
  step(still: boolean) {
    const v = this.video, now = performance.now(); if (!still) this.used = now;
    if (v && !still && !this.held && v.paused) void v.play().catch(() => {});
    const n = this.net; if (n && !still && !this.held) { n.ask(); if (!n.fresh && !this.stale) return; n.fresh = false; }
    const [w, h] = this.size; if (!w || !h || (v && v.readyState < 2) || (!this.stale && (still || !this.moving))) return;
    const k = Math.min(1, MAX / Math.max(w, h)), a = Math.max(1, Math.round(w * k)), b = Math.max(1, Math.round(h * k));
    if (a !== this.canvas.width || b !== this.canvas.height) { this.canvas.width = a; this.canvas.height = b; this.texture.dispose(); }   // ein Fenster ändert seine Größe
    this.g.clearRect(0, 0, a, b); this.g.drawImage(n ? n.canvas : (this.pic as HTMLVideoElement | ImageBitmap), 0, 0, a, b); this.texture.needsUpdate = true;
    if (this.stale || now - this.seen > 100) {
      this.seen = now; this.sg.clearRect(0, 0, GRID, GRID); this.sg.imageSmoothingQuality = "high"; this.sg.drawImage(this.canvas, 0, 0, GRID, GRID); const d = this.sg.getImageData(0, 0, GRID, GRID).data;
      for (let i = 0; i < GRID * GRID; i++) for (let c = 0; c < 3; c++) this.goal[i * 3 + c] = (d[i * 4 + c] / 255) ** 2.2 * (d[i * 4 + 3] / 255);
    }
    const mix = this.stale ? 1 : 0.35; this.light.forEach((x, i) => { this.light[i] = x + (this.goal[i] - x) * mix; }); this.stale = false;
  }
  /** Mittlere Farbe eines Ausschnitts, von 0 bis 1 ab unten links. Was neben dem Bild liegt, ist schwarz */
  mean(u0: number, v0: number, u1: number, v1: number): [number, number, number] {
    const out: [number, number, number] = [0, 0, 0], N = 6;
    for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) { const u = u0 + ((u1 - u0) * (x + 0.5)) / N, v = v0 + ((v1 - v0) * (y + 0.5)) / N; if (u < 0 || v < 0 || u >= 1 || v >= 1) continue; const i = (Math.floor((1 - v) * GRID - 1e-6) * GRID + Math.floor(u * GRID)) * 3; for (let c = 0; c < 3; c++) out[c] += this.light[i + c] / (N * N); }
    return out;
  }
  /** Niemand sieht hin: Dateien anhalten, das spart Strom */
  rest(now: number) { const v = this.video; if (v && !this.stream && !v.paused && now - this.used > 1500) v.pause(); }
  close() { const p = this.pic; if (p instanceof HTMLVideoElement) { p.pause(); p.srcObject = null; p.removeAttribute("src"); p.load(); } else p.close(); if (this.url) URL.revokeObjectURL(this.url); this.texture.dispose(); }
}

const player = (src: { stream: MediaStream } | { url: string }) => new Promise<HTMLVideoElement>((res, rej) => {
  const v = document.createElement("video"); v.muted = v.playsInline = v.loop = true; v.preload = "auto";
  v.onloadeddata = () => (v.videoWidth ? res(v) : rej(new Error(WRONG))); v.onerror = () => rej(new Error(WRONG));
  if ("stream" in src) { v.srcObject = src.stream; void v.play().catch(() => {}); } else v.src = src.url;
});
/** Verständlicher Satz zu einer Absage des Browsers, leer bei einem einfachen Abbrechen */
function reason(e: unknown, what: "kamera" | "fenster"): string {
  const n = e instanceof DOMException ? e.name : "", inside = window.parent !== window;
  if (inside && (n === "NotAllowedError" || n === "SecurityError")) return "In StageCraft eingebettet ist das nicht freigegeben. Öffne Vision dafür in einem eigenen Tab.";
  if (what === "fenster") return n === "NotAllowedError" ? "" : "Das Fenster lässt sich nicht übernehmen.";
  return n === "NotAllowedError" ? "Der Browser hat die Kamera nicht freigegeben. Das lässt sich links neben der Adresse ändern." : n === "NotFoundError" || n === "OverconstrainedError" ? "Keine Kamera oder Capture-Karte gefunden." : "Die Kamera antwortet nicht. Vielleicht benutzt sie gerade ein anderes Programm.";
}

export class Feeds {
  /** Gespeicherte Dateien, neueste zuerst */
  pool: Media[] = []; cameras: { id: string; name: string }[] = []; trouble = "";
  /** Im Live-Bild: die Quellen des Editors. Kamera und Fenster gehören ihm */
  lender: () => Feeds | undefined = () => undefined;
  private live = new Map<string, Feed>(); private blobs = new Map<string, Blob>(); private missing = new Set<string>(); private loading = new Set<string>(); private heard: (() => void)[] = []; private clock = 0;
  readonly canCamera = !!navigator.mediaDevices?.getUserMedia; readonly canWindow = !!navigator.mediaDevices?.getDisplayMedia;
  /** Eine Quelle kommt, geht oder hält an */
  on(f: () => void) { this.heard.push(f); }
  private tell() { for (const f of this.heard) f(); }
  async init() { this.pool = (await meta.get<Media[]>(LIST).catch(() => undefined)) ?? []; if (this.pool.length) this.tell(); }

  state(m: Media): "an" | "lädt" | "fehlt" { return this.get(m) ? "an" : this.loading.has(m.id) ? "lädt" : "fehlt"; }
  get(m: Media): Feed | undefined {
    const from = this.borrowed(), lent = from?.live.get(m.id), f = this.live.get(m.id);
    if (from && lent?.stream !== f?.stream && (lent?.stream || f?.stream)) { if (f) { f.close(); this.live.delete(m.id); } if (lent?.stream) void this.load(m, () => player({ stream: lent.stream! }).then((v) => new Feed(v, lent.stream))); return; }
    if (f) { if (lent && f.held !== lent.held) this.hold(f, lent.held); return f; }
    if ((m.kind === "bild" || m.kind === "video") && !this.missing.has(m.id)) void this.load(m, async () => {
      const b = this.blobs.get(m.id) ?? from?.blobs.get(m.id) ?? (await meta.get<Blob>(key(m.id)).catch(() => undefined)); return b ? this.build(m.kind, b) : null;
    });
    if (m.kind === "ndi" && !this.missing.has(m.id)) void this.load(m, async () => new Feed(await NetPicture.open(m.name)));
    return undefined;
  }
  private borrowed() { try { return this.lender(); } catch { return undefined; } }
  private async build(kind: Media["kind"], b: Blob): Promise<Feed> {
    if (kind === "bild") return new Feed(await createImageBitmap(b).catch(() => { throw new Error(WRONG); }));
    const url = URL.createObjectURL(b); try { return new Feed(await player({ url }), null, url); } catch (e) { URL.revokeObjectURL(url); throw e; }
  }
  private async load(m: Media, make: () => Promise<Feed | null>) {
    if (this.loading.has(m.id)) return; this.loading.add(m.id);
    const f = await make().catch(() => null); this.loading.delete(m.id); if (f) this.put(m.id, f); else this.missing.add(m.id); this.tell();
  }
  private put(id: string, f: Feed) {
    this.live.get(id)?.close(); this.live.set(id, f); this.missing.delete(id); f.video?.addEventListener("seeked", () => { f.touch(); if (f.held) this.tell(); });   // auch jede Schleife springt, dann zeichnet die Ansicht von selbst weiter
    this.clock ||= window.setInterval(() => { for (const x of this.live.values()) x.rest(performance.now()); }, 1000);
  }

  /** Bild- oder Videodatei aufnehmen. Dieselbe Datei bekommt überall dieselbe Kennung, so findet ein Plan sie auf einem anderen Gerät wieder */
  async file(b: File): Promise<Media | null> {
    const m: Media = { id: `${b.size}-${b.name}`.slice(0, 200), kind: /^image\//.test(b.type) ? "bild" : "video", name: b.name.slice(0, 120) };
    this.trouble = ""; let f: Feed; try { f = await this.build(m.kind, b); } catch (e) { this.trouble = (e as Error).message; this.tell(); return null; }
    this.blobs.set(m.id, b); this.put(m.id, f);
    try { await meta.set(key(m.id), b); this.pool = [m, ...this.pool.filter((x) => x.id !== m.id)]; await meta.set(LIST, this.pool); } catch { this.trouble = "Die Datei läuft, passt aber nicht in den Speicher des Browsers. Nach dem Neuladen musst du sie erneut wählen."; }
    this.tell(); return m;
  }
  /** Datei aus dem Browser löschen */
  async drop(id: string) { this.live.get(id)?.close(); this.live.delete(id); this.blobs.delete(id); this.missing.add(id); this.pool = this.pool.filter((x) => x.id !== id); await meta.set(LIST, this.pool); await meta.del(key(id)); this.tell(); }

  /** Kamera oder Capture-Karte. `device` wählt ein Gerät, `again` nimmt eins nach seinem Namen wieder auf */
  camera(device = "", again?: Media) {
    return this.attach("kamera", async () => {
      const ask = (d: string) => navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1920 }, height: { ideal: 1080 }, ...(d ? { deviceId: { exact: d } } : {}) } });
      let s = await ask(device); this.cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput").map((d, i) => ({ id: d.deviceId, name: d.label || `Kamera ${i + 1}` }));
      const want = again && this.cameras.find((c) => c.name === again.name); if (want && s.getVideoTracks()[0].label !== want.name) { for (const t of s.getTracks()) t.stop(); s = await ask(want.id); }
      return s;
    }, again);
  }
  /** Ein Fenster, Tab oder ganzer Bildschirm, zum Beispiel die Ausgabe eines Medienservers */
  window(again?: Media) { return this.attach("fenster", () => navigator.mediaDevices.getDisplayMedia({ audio: false, video: { frameRate: { ideal: 30, max: 60 } } }), again); }
  private async attach(kind: "kamera" | "fenster", open: () => Promise<MediaStream>, again?: Media): Promise<Media | null> {
    this.trouble = ""; let s: MediaStream; try { s = await open(); } catch (e) { this.trouble = reason(e, kind); this.tell(); return null; }
    const name = kind === "kamera" ? s.getVideoTracks()[0].label || "Kamera" : "Fenster", m: Media = again && (kind === "fenster" || again.name === name) ? again : { id: `${kind}-${kind === "kamera" ? name : crypto.randomUUID()}`.slice(0, 200), kind, name: name.slice(0, 120) };
    const v = await player({ stream: s }).catch(() => null); if (!v) { for (const t of s.getTracks()) t.stop(); this.trouble = reason(null, kind); this.tell(); return null; }
    this.stop(m.id, false); this.put(m.id, new Feed(v, s)); s.getVideoTracks()[0].addEventListener("ended", () => { if (this.live.get(m.id)?.stream === s) this.stop(m.id); }); this.tell(); return m;
  }
  /** Quellen aus dem Netz, solange die Auswahl offen ist */
  readonly net = new Finder(() => this.tell());
  /** NDI-Quelle nach ihrem Namen, „Wieder verbinden“ versucht es noch einmal */
  ndi(name: string): Media { const m: Media = { id: `ndi-${name}`.slice(0, 200), kind: "ndi", name: name.slice(0, 200) }; this.missing.delete(m.id); this.net.stop(); return m; }
  /** Kamera, Fenster oder NDI-Quelle loslassen */
  stop(id: string, tell = true) { const f = this.live.get(id); if (!f?.stream && !f?.net) return; for (const t of f.stream?.getTracks() ?? []) t.stop(); f.close(); this.live.delete(id); if (f.net) this.missing.add(id); if (tell) this.tell(); }
  /** Kameras, Fenster und NDI-Quellen loslassen, die kein Teil des Plans mehr zeigt */
  keep(ids: Set<string>) { for (const [id, f] of [...this.live]) if ((f.stream || f.net) && !ids.has(id)) { this.stop(id); this.missing.delete(id); } }
  private hold(f: Feed, on: boolean) { f.held = on; if (on) f.video?.pause(); f.touch(); }
  pause(id: string, on: boolean) { const f = this.live.get(id); if (f) { this.hold(f, on); this.tell(); } }
  rewind(id: string) { const v = this.live.get(id)?.video; if (v) v.currentTime = 0; }
}
export const feeds = new Feeds();
declare global { interface Window { visionFeeds?: Feeds } }

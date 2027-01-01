// DMX-Eingang: verbindet sich mit dem Vermittler (bridge/) und stellt die Lampen nach den empfangenen Werten. Der Plan ändert sich dabei nicht.
import { driven, type Driven, type DmxMode } from "../core/dmx.ts";
import { SIZE, spans } from "../core/patch.ts";
import { activeItems, type Plan } from "../core/plan.ts";
import { h, type Child } from "./dom.ts";

const URL0 = "ws://127.0.0.1:9410", KEY = "vision.dmx";
export interface DmxCtx { plan(): Plan; modes(): Map<string, DmxMode[]>; apply(on: Map<string, Driven> | null): void; changed(): void; dialog(title: string, ...kids: Child[]): void }
export class DmxIn {
  state: "aus" | "verbindet" | "an" | "weg" = "aus";
  private c: DmxCtx; private ws: WebSocket | null = null; private data = new Map<number, Uint8Array>(); private at = 0; private queued = false; private retry = 0; private asked = ""; private info: HTMLElement | null = null; private tick = 0; private blind = 0; private lit = 0;
  constructor(c: DmxCtx) { this.c = c; }
  get on() { return this.state !== "aus"; }
  private url() { try { return localStorage.getItem(KEY) ?? URL0; } catch { return URL0; } }
  private connect(url: string) {
    clearTimeout(this.retry); this.ws?.close(); this.state = "verbindet"; let ws: WebSocket; try { ws = new WebSocket(url); } catch { this.state = "weg"; this.note(); this.c.changed(); return; } this.ws = ws; ws.binaryType = "arraybuffer"; this.asked = "";
    ws.onopen = () => { this.state = "an"; this.update(); this.note(); this.c.changed(); };
    ws.onmessage = (e) => { const b = e.data as ArrayBuffer; if (!(b instanceof ArrayBuffer) || b.byteLength !== SIZE + 2) return; this.data.set(new DataView(b).getUint16(0), new Uint8Array(b, 2)); this.at = Date.now(); this.update(); };
    ws.onclose = () => { if (this.ws !== ws || this.state === "aus") return; this.state = "weg"; this.note(); this.c.changed(); this.retry = window.setTimeout(() => this.connect(url), 3000); };
  }
  private stop() { clearTimeout(this.retry); this.state = "aus"; const w = this.ws; this.ws = null; w?.close(); this.data.clear(); this.c.apply(null); this.note(); this.c.changed(); }
  /** Nach neuen Werten und nach jeder Änderung am Plan, höchstens einmal je Bild */
  update() {
    if (this.state !== "an" || this.queued) return; this.queued = true;
    requestAnimationFrame(() => {
      this.queued = false; if (this.state !== "an") return; const items = activeItems(this.c.plan()), want = JSON.stringify({ universes: [...new Set(items.flatMap((i) => (i.patch ? spans(i.patch).map((s) => s.u) : [])))].sort((a, b) => a - b) });
      if (want !== this.asked && this.ws?.readyState === 1) { this.asked = want; this.ws.send(want); }   // sACN wird je Universum abonniert
      const r = driven(items, this.c.modes(), this.data); this.blind = r.blind.length; this.lit = r.on.size; this.c.apply(r.on);
    });
  }
  private text() {
    if (this.state === "aus") return "Nicht verbunden."; if (this.state === "verbindet") return "Verbindet …"; if (this.state === "weg") return "Der Vermittler antwortet nicht. Läuft er auf diesem Rechner? Vision versucht es weiter.";
    if (!this.data.size) return "Verbunden, es kommt noch kein DMX an."; const u = [...this.data.keys()].sort((a, b) => a - b);
    return `Empfangen: Universum ${u.slice(0, 8).join(", ")}${u.length > 8 ? " …" : ""}, letzte Änderung vor ${Math.round((Date.now() - this.at) / 1000)} s. ${this.lit} Lampen folgen dem Pult.${this.blind ? ` Bei ${this.blind} sind die Kanäle dieses Modus nicht bekannt, sie bleiben wie im Plan.` : ""}`;
  }
  private note() { if (this.info?.isConnected) this.info.textContent = this.text(); else clearInterval(this.tick); }
  open() {
    const url = h("input", { id: "dmx-url", value: this.url(), "aria-label": "Adresse des Vermittlers", spellcheck: false }), go = h("button", { className: "main", id: "dmx-go", onclick: () => { if (this.on) this.stop(); else { const v = url.value.trim() || URL0; try { localStorage.setItem(KEY, v); } catch { /* gilt bis zum Neuladen */ } this.connect(v); } draw(); } });
    const draw = () => { go.textContent = this.on ? "Trennen" : "Verbinden"; url.disabled = this.on; }; draw(); this.info = h("p", { className: "muted", id: "dmx-state", role: "status" }, this.text());
    this.c.dialog("DMX-Eingang", h("p", {}, "Lampen folgen dem Lichtpult über Art-Net oder sACN. Der Plan bleibt dabei unverändert. Der Browser darf selbst kein Art-Net empfangen, deshalb läuft auf diesem Rechner ein kleines Vermittlungsprogramm."), h("div", { className: "row" }, url, go), this.info,
      h("details", {}, h("summary", {}, "Vermittler starten"), h("p", { className: "muted" }, "Nötig ist Node ab Version 20. Beide Dateien in einen Ordner laden und im Terminal starten: node bridge.mjs. Art-Net-Universum 0 ist in Vision Universum 1, ändern lässt sich das mit --artnet-start 0."), h("p", {}, h("a", { href: "https://github.com/StagecraftSolutions/vision/tree/main/bridge", target: "_blank", rel: "noreferrer" }, "bridge.mjs und xchange.mjs auf GitHub"))));
    clearInterval(this.tick); this.tick = window.setInterval(() => this.note(), 500);
  }
}

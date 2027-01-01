// Verbindung zwischen Editor und Live-Bild, das daneben oder in einem eigenen Fenster läuft. Beide im selben Browser, nichts geht über das Netz.
import type { Layer, Plan, Vec3 } from "../core/plan.ts";
import type { Driven } from "../core/dmx.ts";
import { h } from "./dom.ts";

export type ToMirror = { to: "bild"; plan: Plan; sel: string[]; hidden: Layer[]; veiled?: string[]; inside: { room: string; ids: Set<string> } | null; files?: Record<string, string> } | { to: "bild"; bye: true } | { to: "bild"; dmx: Map<string, Driven> | null };
export type ToEditor = { to: "editor"; hello: true } | { to: "editor"; sel: string[] } | { to: "editor"; aim: Map<string, Vec3>; done: boolean };
type State = Omit<Extract<ToMirror, { plan: Plan }>, "to" | "files">;
export interface MirrorHost { state(): State; files(): Record<string, string>; select(ids: string[]): void; aim(points: Map<string, Vec3>, done: boolean): void; changed(): void }

/** Seite des Editors. Kostet nichts, solange kein Live-Bild offen ist */
export class Mirror {
  private id = crypto.randomUUID(); private ch: BroadcastChannel | null = null; private timer = 0; private sent = new Map<string, number>(); private box: HTMLElement; private host: MirrorHost; private far = false;
  constructor(box: HTMLElement, host: MirrorHost) { this.box = box; this.host = host; addEventListener("pagehide", () => this.ch?.postMessage({ to: "bild", bye: true } satisfies ToMirror)); }
  get beside() { return !this.box.hidden; }
  private get url() { const u = new URL(location.href); u.search = ""; u.hash = ""; u.searchParams.set("livebild", this.id); return u.href; }
  private listen() {
    if (this.ch) return; this.ch = new BroadcastChannel(`vision-live-${this.id}`);
    this.ch.onmessage = (e: MessageEvent<ToEditor | ToMirror>) => { const m = e.data; if (m.to !== "editor") return; if ("hello" in m) { this.sent.clear(); this.send(); if (this.dmx) this.drive(this.dmx); } else if ("sel" in m) this.host.select(m.sel); else this.host.aim(m.aim, m.done); };
  }
  /** Nach jeder Änderung, gebündelt */
  update() { if (this.ch && !this.timer) this.timer = window.setTimeout(() => this.send(), 60); }
  drive(dmx: Map<string, Driven> | null) { this.dmx = dmx; this.ch?.postMessage({ to: "bild", dmx } satisfies ToMirror); }
  private dmx: Map<string, Driven> | null = null;
  private send() {
    clearTimeout(this.timer); this.timer = 0; if (!this.ch) return;
    const all = this.host.files(), fresh = Object.fromEntries(Object.entries(all).filter(([k, v]) => this.sent.get(k) !== v.length)); for (const [k, v] of Object.entries(fresh)) this.sent.set(k, v.length);
    this.ch.postMessage({ to: "bild", ...this.host.state(), ...(Object.keys(fresh).length ? { files: fresh } : {}) } satisfies ToMirror);
  }
  open() {
    this.listen(); this.box.replaceChildren(h("iframe", { src: this.url, title: "Live-Bild" }), h("div", { className: "row" }, h("button", { id: "mirror-window", title: "Zum Beispiel für einen zweiten Bildschirm", onclick: () => this.window() }, "Eigenes Fenster"), h("button", { id: "mirror-close", "aria-label": "Live-Bild schließen", onclick: () => this.close() }, "Schließen")));
    this.box.hidden = false; document.body.classList.add("split"); this.host.changed();
  }
  close() { this.box.hidden = true; this.box.replaceChildren(); document.body.classList.remove("split"); if (!this.far) { this.ch?.close(); this.ch = null; } this.host.changed(); }
  private window() { const w = window.open(this.url, `vision-live-${this.id}`, "popup,width=1280,height=760"); if (w) { this.far = true; this.close(); } }
}

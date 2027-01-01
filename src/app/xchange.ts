// Fenster „MVR im Netzwerk“: tauscht den Plan als MVR mit Lichtpulten und anderen Programmen (MVR-xchange). Die Arbeit im Netz macht der Vermittler (bridge/xchange.mjs)
import type { Commit, State } from "../../bridge/xchange.mjs";
import { h, type Child } from "./dom.ts";

const URL0 = "ws://127.0.0.1:9410", KEY = "vision.dmx", ME = "vision.mvr";
export interface XchangeCtx { dialog(title: string, ...kids: Child[]): void; say(t: string): void; /** Einen Stand einlesen */ open(data: Blob, name: string): void; /** Der offene Plan als MVR */ pack(): Promise<{ name: string; data: Uint8Array }> }
interface Me { id: string; name: string; group: string; url: string }

export class Xchange {
  private c: XchangeCtx; private ws: WebSocket | null = null; private state: State | null = null; private known = new Set<string>(); private wait = ""; private box: HTMLElement | null = null; private late = 0; private gone = false;
  constructor(c: XchangeCtx) { this.c = c; }
  private url() { try { return localStorage.getItem(KEY) ?? URL0; } catch { return URL0; } }
  private me(): Me { let m: Partial<Me> = {}; try { m = JSON.parse(localStorage.getItem(ME) ?? "{}") as Partial<Me>; } catch { /* neu anlegen */ } const r = { id: m.id ?? crypto.randomUUID(), name: m.name ?? "Vision", group: m.group ?? "Default", url: m.url ?? "" }; if (!m.id) this.keep(r); return r; }
  private keep(m: Me) { try { localStorage.setItem(ME, JSON.stringify(m)); } catch { /* gilt bis zum Neuladen */ } }
  private http(path: string, query: Record<string, string> = {}) { const u = new URL(this.url()); u.protocol = u.protocol === "wss:" ? "https:" : "http:"; u.pathname = `${u.pathname.replace(/\/$/, "")}/mvr${path}`; u.search = String(new URLSearchParams(query)); return u; }
  private connect() {
    if (this.ws && this.ws.readyState < 2) return; this.state = null; this.wait = "Verbindet mit dem Vermittler …"; this.draw(); let ws: WebSocket; try { ws = new WebSocket(`${this.url().replace(/\/$/, "")}/mvr`); } catch { this.wait = "Die Adresse des Vermittlers stimmt nicht."; this.draw(); return; } this.ws = ws;
    ws.onopen = () => { clearTimeout(this.late); this.late = window.setTimeout(() => { if (!this.state) { this.wait = "Dieser Vermittler kann noch kein MVR. Bitte bridge.mjs und xchange.mjs neu laden."; this.draw(); } }, 2500); if (this.gone) { this.gone = false; this.join(); } };
    ws.onmessage = (e) => { if (typeof e.data !== "string") return; let s: State; try { s = JSON.parse(e.data) as State; } catch { return; } const first = !this.state; this.state = s; const fresh = s.commits.filter((c) => !c.own && !this.known.has(c.id)); for (const c of fresh) this.known.add(c.id); if (!first && fresh.length && !this.box?.isConnected) this.c.say(`Neuer MVR-Stand von ${fresh[0].station}. Zu finden unter „Pläne“, „MVR im Netzwerk“`); this.draw(); };
    ws.onclose = () => { if (this.ws !== ws) return; this.ws = null; this.gone = !!(this.state?.group || this.state?.url); this.state = null; this.wait = "Der Vermittler antwortet nicht. Läuft er auf diesem Rechner?"; this.draw(); if (this.gone) window.setTimeout(() => this.connect(), 3000); };
  }
  private send(m: object) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  private join() { const m = this.me(); this.send({ join: m.url ? { url: m.url, id: m.id, name: m.name } : { group: m.group, id: m.id, name: m.name } }); }
  private async take(c: Commit, b: HTMLButtonElement) {
    b.disabled = true; b.textContent = "Wird geholt …"; try { const r = await fetch(this.http(`/${c.id}`)); if (!r.ok) throw new Error(await r.text()); this.c.open(await r.blob(), c.name || "MVR aus dem Netz"); } catch (e) { b.disabled = false; b.textContent = "Einlesen"; this.c.say(`Das hat nicht geklappt: ${(e as Error).message}`); }
  }
  private draw() {
    const box = this.box; if (!box?.isConnected) return; const s = this.state, m = this.me(), held = box.contains(document.activeElement) ? (document.activeElement as HTMLInputElement) : null, was = held?.id && held.tagName === "INPUT" ? { id: held.id, v: held.value } : null;
    const size = (n: number) => (n > 0 ? `${(n / 1e6).toLocaleString("de", { maximumFractionDigits: 1 })} MB` : ""), on = !!(s?.group || s?.url);
    if (!s) {
      const url = h("input", { id: "mvr-bridge", value: this.url(), "aria-label": "Adresse des Vermittlers", spellcheck: false });
      box.replaceChildren(h("p", { className: "muted", role: "status" }, this.wait), h("div", { className: "row" }, url, h("button", { className: "main", onclick: () => { try { localStorage.setItem(KEY, url.value.trim() || URL0); } catch { /* gilt bis zum Neuladen */ } this.ws?.close(); this.ws = null; this.connect(); } }, "Verbinden")),
        h("details", { open: true }, h("summary", {}, "Vermittler starten"), h("p", { className: "muted" }, "Ein Browser darf selbst nicht im Netz suchen. Deshalb läuft auf diesem Rechner ein kleines Programm, dasselbe wie für den DMX-Eingang. Nötig ist Node ab Version 20. Beide Dateien in einen Ordner laden und im Terminal starten: node bridge.mjs"), h("p", {}, h("a", { href: "https://github.com/StagecraftSolutions/vision/tree/main/bridge", target: "_blank", rel: "noreferrer" }, "bridge.mjs und xchange.mjs auf GitHub")))); return;
    }
    const name = h("input", { id: "mvr-station", value: m.name, maxLength: 100 }), group = h("input", { id: "mvr-group", value: m.url || m.group, spellcheck: false }), comment = h("input", { id: "mvr-comment", placeholder: "Was ist neu?", "aria-label": "Was ist neu?", maxLength: 300 });
    group.setAttribute("list", "mvr-groups");
    const go = (to?: string) => { const v = (to ?? group.value).trim() || "Default", web = /^wss?:\/\//i.test(v); this.keep({ ...m, name: name.value.trim() || "Vision", group: web ? m.group : v, url: web ? v : "" }); this.join(); };
    box.replaceChildren(...[
      !on && h("p", {}, "Alle Programme in derselben Gruppe sehen die Stände der anderen und holen sie auf Knopfdruck. Nichts ändert sich von allein."),
      !on && h("div", { className: "mvr-net" }, h("label", {}, "Gruppe oder Adresse eines Dienstes", group, h("datalist", { id: "mvr-groups" }, ...s.groups.map((g) => h("option", { value: g })))), h("label", {}, "Eigener Name", name), h("button", { className: "main", id: "mvr-join", onclick: () => go() }, "Beitreten")),
      !on && s.groups.length > 0 && h("p", { className: "muted" }, `Im Netz gefunden: ${s.groups.join(", ")}`),
      on && h("div", { className: "row" }, h("span", {}, s.url ? `Verbunden mit ${s.url}` : `Gruppe „${s.group}“`), h("button", { id: "mvr-leave", onclick: () => this.send({ leave: true }) }, "Verlassen")),
      s.note && h("p", { className: "note" }, s.note),
      on && s.move && h("div", { className: "row" }, h("span", {}, `Eine Station schlägt einen Wechsel vor: ${s.move}`), h("button", { onclick: () => go(s.move) }, "Wechseln")),
      on && h("p", { className: "muted", id: "mvr-stations" }, s.stations.length ? `Dabei: ${s.stations.map((x) => `${x.name || "Station"}${x.provider && x.provider !== x.name ? ` (${x.provider})` : ""}${x.ok ? "" : ", antwortet nicht"}`).join(", ")}` : "Noch keine andere Station in der Gruppe."),
      on && h("div", { className: "row" }, comment, h("button", { className: "main", id: "mvr-share", onclick: async (e: Event) => { const b = e.target as HTMLButtonElement; b.disabled = true; b.textContent = "Wird gepackt …"; try { const p = await this.c.pack(), r = await fetch(this.http("", { name: `${p.name}.mvr`, comment: comment.value }), { method: "POST", body: p.data as Uint8Array<ArrayBuffer> }); if (!r.ok) throw new Error(await r.text()); comment.value = ""; } catch (x) { this.c.say(`Das hat nicht geklappt: ${(x as Error).message}`); } this.draw(); } }, "Plan anbieten")),
      on && s.commits.length > 0 && h("ul", { id: "mvr-commits" }, ...[...s.commits].sort((a, b) => b.at - a.at).map((c) => h("li", {}, h("span", {}, c.own ? "Eigener Stand" : c.station || "Station", " ", h("small", { className: "muted" }, [c.name, c.comment, size(c.size), new Date(c.at).toLocaleTimeString("de", { hour: "2-digit", minute: "2-digit" })].filter(Boolean).join(", "))), !c.own && h("button", { onclick: (e: Event) => void this.take(c, e.target as HTMLButtonElement) }, "Einlesen")))),
    ].filter(Boolean) as HTMLElement[]);
    if (was) { const e = box.querySelector<HTMLInputElement>(`#${was.id}`); if (e) { e.value = was.v; e.focus(); } }
  }
  open() { this.box = h("div", { id: "mvr-net" }); this.c.dialog("MVR im Netzwerk", this.box); this.connect(); this.draw(); }
}

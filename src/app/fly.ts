// Mit der FPV-Fernbedienung durch den Plan fliegen: Gerät lesen, einrichten, Flugbild und Leiste. Das Flugverhalten steht in core/flight.ts.
// Die Fernbedienung meldet sich über USB als Joystick, der Browser liest sie mit der Gamepad-Schnittstelle. Der Plan bleibt dabei, wie er ist.
import { Drone, IDLE, Lesson, LIMITS, MODES, PAD, RADIO, read, STICKS, switched, TUNE, tuned, validLayout, type Layout, type Sticks, type Tune } from "../core/flight.ts";
import { choice, gap, panel, tool } from "./bar.ts";
import { h, type Child } from "./dom.ts";
import { icon } from "./picker.ts";
import type { Viewer } from "./viewer.ts";

export interface FlyHost {
  viewer: Viewer; bar(): void; say(t: string): void; dialog(title: string, ...kids: Child[]): void; close(): void;
  /** Auswahl, damit beim Fliegen nichts markiert ist */
  sel(): string[]; select(ids: string[]): void;
  /** Wechselt zwischen 3D und Live-Ansicht */
  light(on: boolean): void;
}
const KEYS: Record<string, [keyof Sticks, number]> = { w: ["nick", 1], s: ["nick", -1], a: ["roll", -1], d: ["roll", 1], arrowup: ["gas", 1], arrowdown: ["gas", -1], arrowleft: ["gier", -1], arrowright: ["gier", 1] };
const stored = <T>(k: string, f: (x: unknown) => T): T => { try { return f(JSON.parse(localStorage.getItem(k) ?? "null")); } catch { return f(null); } };
const keep = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* gilt bis zum Neuladen */ } };
const pads = (): Gamepad[] => { try { return [...navigator.getGamepads()].filter((p): p is Gamepad => !!p?.connected && p.axes.length >= 4); } catch { return []; } };
const title = (p: Gamepad) => p.id.replace(/\s*\(.*(Vendor|STANDARD).*$/i, "").replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, "").trim() || "Fernbedienung";
const now = (p: Gamepad) => ({ axes: [...p.axes], buttons: p.buttons.map((b) => b.pressed) });

export class Flight {
  on = false; private drone = new Drone(); private tune: Tune = stored("vision.fly", tuned); private maps: Record<string, Layout> = stored("vision.fly.pads", (x) => Object.fromEntries(Object.entries((x ?? {}) as object).filter(([, m]) => validLayout(m))) as Record<string, Layout>);
  private held = new Set<string>(); private last = 0; private was = 0; private chosen = ""; private asked = new Set<string>(); private known = ""; private again = false; private sel: string[] = []; private teach = 0; private from = false;
  private info = h("div", { id: "fly-info", role: "status" }); private hud = h("div", { id: "fly", hidden: true }, h("i", {}), this.info); private host: FlyHost;

  constructor(stage: HTMLElement, host: FlyHost) {
    this.host = host; stage.insertBefore(this.hud, stage.querySelector(".bar"));
    addEventListener("keydown", (e) => this.key(e, true), true); addEventListener("keyup", (e) => this.key(e, false), true); addEventListener("blur", () => this.held.clear());
    for (const n of ["gamepadconnected", "gamepaddisconnected"]) addEventListener(n, () => { if (this.on) this.host.bar(); });
  }
  private get pad(): Gamepad | null { const l = pads(); return l.find((p) => p.id === this.chosen) ?? l.find((p) => this.maps[p.id]) ?? l[0] ?? null; }
  private layout(p: Gamepad): Layout { return this.maps[p.id] ?? (p.mapping === "standard" ? PAD : RADIO); }

  start() {
    if (this.on) return; this.on = true; this.from = this.host.viewer.view === "live"; this.sel = this.host.sel(); this.host.select([]); document.body.classList.add("flying"); this.hud.hidden = false; (document.activeElement as HTMLElement | null)?.blur?.();
    this.drone.place(this.host.viewer.pad().add({ x: 0, y: 0.3, z: 0 }), 0); this.last = 0; this.host.viewer.fly((t) => this.frame(t)); this.host.bar();
  }
  stop() {
    if (!this.on) return; this.on = false; cancelAnimationFrame(this.teach); this.held.clear(); document.body.classList.remove("flying"); this.hud.hidden = true; if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    this.host.viewer.fly(null); if (this.from !== (this.host.viewer.view === "live")) this.host.light(this.from); this.host.select(this.sel); this.host.bar();
  }
  /** 3D und Live-Ansicht haben eigene Kameras, deshalb beim Wechsel kurz abgeben */
  private light(on: boolean) { const v = this.host.viewer; v.fly(null); this.host.light(on); v.fly((t) => this.frame(t)); this.host.bar(); }

  private key(e: KeyboardEvent, down: boolean) {
    if (!this.on || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return; const k = e.key.toLowerCase(), field = (e.target as HTMLElement).matches?.("input,select"), button = (e.target as HTMLElement).matches?.("button");
    if (!down) { this.held.delete(k); return; }
    if (k === "tab" || (field && k !== "escape") || (button && (k === "enter" || k === " "))) { e.stopImmediatePropagation(); return; }
    if (k === "escape" && document.querySelector(".pop > div:not([hidden])")) return;   // schließt erst das Feld
    e.stopImmediatePropagation(); e.preventDefault(); if (KEYS[k]) { this.held.add(k); return; } if (e.repeat) return;
    if (k === "escape") this.stop(); else if (k === "r") this.drone.reset(); else if (k === "l") this.light(this.host.viewer.view !== "live"); else { const m = MODES[+k - 1]; if (m) { this.put({ mode: m[0] }); this.host.bar(); } }
  }
  private put(t: Partial<Tune>) { if (t.mode && t.mode !== this.tune.mode && this.drone.pos.y < 0.5) this.drone.armed = false; this.tune = tuned({ ...this.tune, ...t }); keep("vision.fly", this.tune); }

  private frame(t: number) {
    const dt = this.last ? Math.min((t - this.last) / 1000, 0.1) : 0; this.last = t; const p = this.pad, wait = !!document.querySelector("dialog[open]"), m = p && this.layout(p);
    if ((p?.id ?? "") !== this.known) { this.known = p?.id ?? ""; this.drone.armed = false; this.host.bar(); }
    if (p && p.mapping !== "standard" && !this.maps[p.id] && !this.asked.has(p.id) && !wait) { this.asked.add(p.id); this.setup(); return; }   // unbekannte Fernbedienung: einmal einrichten
    let s: Sticks = { ...IDLE }, sprung = true; if (p && m) { s = read(m, p.axes); sprung = m.sprung; if (m.reset) { const on = m.reset[0] === "a" ? Math.abs((p.axes[+m.reset.slice(1)] ?? 0) - this.was) > 0.6 : !!p.buttons[+m.reset]?.pressed; if (on && !this.again) this.drone.reset(); this.again = on; if (m.reset[0] === "a") { this.was = p.axes[+m.reset.slice(1)] ?? 0; this.again = false; } } }
    if (this.held.size) { if (!p) sprung = true; for (const k of this.held) s[KEYS[k][0]] = KEYS[k][1] * (KEYS[k][0] === "gas" || this.tune.mode === "ruhig" ? 0.8 : 0.6); }
    const { viewer } = this.host, d = this.drone; if (!wait) d.fly(s, this.tune, dt, sprung, (at, r) => viewer.bump(at, r, this.tune.solid));
    viewer.look(d.pos, d.view(this.tune), this.tune.fov);
    const text = !d.armed ? (sprung ? "Gas loslassen, dann geht es los" : this.tune.mode === "ruhig" ? "Gas in die Mitte oder ganz nach unten, dann geht es los" : "Gas ganz nach unten, dann geht es los") : `${d.pos.y.toLocaleString("de", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m hoch · ${Math.round(d.vel.length() * 3.6)} km/h${p ? "" : " · Tastatur: W A S D fliegen, Pfeile steigen und drehen"}`;
    if (this.info.textContent !== text) this.info.textContent = text;
  }

  // ---------- Leiste ----------
  bar(): Child[] {
    const live = this.host.viewer.view === "live", p = this.pad, t = this.tune;
    const range = (k: keyof typeof LIMITS, name: string, unit: string, hint = "") => { const [min, max, step] = LIMITS[k], out = h("output", {}, `${t[k]} ${unit}`), set = () => { this.put({ [k]: +e.value }); out.textContent = `${e.value} ${unit}`; }, e: HTMLInputElement = h("input", { type: "range", id: `fly-${k}`, min: String(min), max: String(max), step: String(step), value: String(t[k]), oninput: set, ondblclick: () => { e.value = String(TUNE[k]); set(); } }); return h("label", { title: hint }, name, e, out); };
    return [choice("Flugart", MODES.map(([value, text, title], i) => ({ value, text, title: `${title} (Taste ${i + 1})` })), t.mode, (mode) => { this.put({ mode }); this.host.bar(); }), gap(),
      tool("fern", p ? "Fernbedienung" : "Fernbedienung anschließen", { id: "fly-pad", title: p ? `${title(p)} einrichten` : "Keine Fernbedienung erkannt", onclick: () => this.setup() }),
      panel("fly-set", [icon("regler"), h("span", { className: "t" }, "Flug")], "Kamera und Flugverhalten", [t.mode !== "ruhig" && range("tilt", "Kamera nach oben", "°", "Je schneller du fliegst, desto mehr"), range("fov", "Bildwinkel", "°", "Senkrecht gemessen"), range("speed", "Höchsttempo", "m/s"),
        t.mode !== "ruhig" && p && !this.layout(p).sprung && range("hover", "Gas zum Schweben", "%", "Bei dieser Knüppelstellung hält die Drohne ihre Höhe"), t.mode === "acro" && range("rate", "Drehtempo", "°/s", "Rollen und Nicken am Anschlag"),
        h("label", { title: "Aus: durch Wände und Traversen hindurch fliegen" }, "Anstoßen", h("input", { type: "checkbox", id: "fly-solid", checked: t.solid, onchange: (e: Event) => this.put({ solid: (e.target as HTMLInputElement).checked }) }))]),
      tool("licht", "Live-Licht", { id: "fly-live", title: "Beleuchtete Bühne mit Nebel (Taste L). Braucht eine schnelle Grafikkarte", on: live, onclick: () => this.light(!live) }),
      document.fullscreenEnabled && tool("alles", "Vollbild", { id: "fly-full", on: !!document.fullscreenElement, onclick: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => this.host.say("Vollbild geht in diesem Browser nicht")).then(() => this.host.bar()) }),
      gap(), tool("zurueck", "Neustart", { id: "fly-reset", title: "Zurück zum Startplatz (Taste R)", onclick: () => this.drone.reset() }), h("button", { className: "main", id: "fly-end", title: "Escape", onclick: () => this.stop() }, "Beenden")];
  }

  // ---------- Einrichten ----------
  private setup() {
    cancelAnimationFrame(this.teach); const box = h("div", { id: "fly-setup" }); this.host.dialog("Fernbedienung", box); let lesson: Lesson | null = null, made: Layout | null = null, before: ReturnType<typeof now> | null = null, state = "", last = 0, id = "";
    const done = (p: Gamepad, m: Layout) => { this.maps[p.id] = m; keep("vision.fly.pads", this.maps); this.drone.armed = false; this.again = false; if (m.reset?.[0] === "a") this.was = p.axes[+m.reset.slice(1)] ?? 0; lesson = null; made = null; before = null; state = ""; this.host.bar(); };
    const fill = (...kids: Child[]) => box.replaceChildren(...kids.filter((k): k is Node => k instanceof Node)), text = (t: string, c = "") => h("p", { className: c }, t);
    const bars = () => h("div", { className: "fly-bars" }, ...STICKS.map(([k, n]) => h("label", {}, n, h("meter", { min: -1, max: 1, value: 0, "data-stick": k }))));
    const loop = (t: number) => {
      if (!box.isConnected || !this.on || !document.querySelector("dialog[open]")) return; this.teach = requestAnimationFrame(loop); const dt = last ? Math.min((t - last) / 1000, 0.1) : 0; last = t; const p = this.pad;
      if ((p?.id ?? "") !== id) { id = p?.id ?? ""; lesson = null; made = null; before = null; }
      if (p && lesson && !made) { lesson.feed(p.axes, dt); made = lesson.layout(); }
      if (p && made && !lesson?.waits) { if (!before) before = now(p); else { const r = switched(before, now(p), Object.values(made.lanes).map((l) => l.axis)); if (r) { done(p, { ...made, reset: r }); } } } else if (p && made && lesson) lesson.feed(p.axes, dt);
      const next = !p ? "leer" : made ? "knopf" : lesson ? `${lesson.step}${lesson.waits}` : `da${pads().length}`;
      if (next !== state) { state = next;
        if (!p) fill(text("Fernbedienung per USB anschließen und einschalten. Fragt sie nach der Art der Verbindung, „Joystick“ oder „HID“ wählen. Danach einen Knüppel ganz bewegen oder einen Knopf drücken, erst dann zeigt der Browser sie an."), text("Am besten geht es mit Chrome oder Edge. Programme wie ein Flugsimulator vorher schließen.", "muted"), text("Ohne Fernbedienung fliegst du mit der Tastatur: W A S D vor, zurück und seitlich, Pfeile steigen, sinken und drehen.", "muted"));
        else if (made) fill(h("b", {}, "Neustart"), text("Jetzt den Knopf oder Schalter betätigen, der dich zurück zum Startplatz bringt."), h("div", { className: "row" }, h("button", { id: "fly-skip", onclick: () => done(p, made!) }, "Ohne Knopf fertig")));
        else if (lesson) fill(text(`Schritt ${lesson.step + 1} von ${STICKS.length}`, "muted"), h("b", {}, lesson.waits ? "Gut. Knüppel wieder zurück in die Ausgangslage" : lesson.stick![2]), h("div", { className: "row" }, h("button", { onclick: () => { lesson = null; } }, "Abbrechen")));
        else { const all = pads(), ready = !!this.maps[p.id] || p.mapping === "standard";
          fill(all.length > 1 ? h("label", {}, "Gerät ", h("select", { id: "fly-which", onchange: (e: Event) => { this.chosen = (e.target as HTMLSelectElement).value; state = ""; } }, ...all.map((x) => h("option", { value: x.id, selected: x.id === p.id }, title(x))))) : h("b", {}, title(p)),
            text(ready ? "Beweg die Knüppel: Jeder Balken soll nach rechts gehen bei Gas hoch, Drehen rechts, vorwärts und seitwärts rechts." : "Diese Fernbedienung ist neu. Leg sie ab: Gas ganz nach unten, alles andere in die Mitte. Dann einrichten."), bars(), ready && text("Zum neuen Einrichten zuerst: Gas ganz nach unten, alles andere in die Mitte. Federt das Gas zurück, bleibt es in der Mitte.", "muted"),
            h("div", { className: "row" }, h("button", { className: ready ? "" : "main", id: "fly-learn", onclick: () => { const q = this.pad; if (q) lesson = new Lesson(q.axes); } }, ready ? "Neu einrichten" : "Einrichten"), ready ? h("button", { className: "main", id: "fly-go", onclick: () => this.host.close() }, "Fliegen") : h("button", { id: "fly-usual", title: "Reihenfolge Seitlich, Vor, Gas, Drehen (AETR)", onclick: () => done(p, RADIO) }, "Übliche Belegung nehmen"))); }
      }
      if (p) { const s = read(this.layout(p), p.axes); for (const e of box.querySelectorAll<HTMLMeterElement>("meter")) e.value = s[e.dataset.stick as keyof Sticks]; }
    };
    this.teach = requestAnimationFrame(loop);
  }
}

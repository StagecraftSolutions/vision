// Startseite: stellt Vision vor, öffnet die einzelnen Konfiguratoren und ihre Beispiele, erklärt die Ablage. Inhalt: src/core/starts.ts
import { STARTS, type Sample, type Start } from "../core/starts.ts";
import { KINDS, type Plan } from "../core/plan.ts";
import { $, h, type Child } from "./dom.ts";
import { icon } from "./picker.ts";

export interface Folder { can: boolean; name: string; ready: boolean }
export interface HomeCtx {
  /** Beginnt neu (`rack`) oder öffnet ein Beispiel (`rack-side`) */
  begin(key: string): Promise<void>; /** Fragt, was neu entstehen soll */ create(): void; racks(): void;
  recent(): Promise<Plan[]>; open(p: Plan): void; file(): void;
  folder(): Folder; connect(other: boolean, old: boolean): Promise<void>; old(): void;
  /** Name des Plans, zu dem es zurückgeht. Leer beim ersten Besuch */
  back(): string; closed(): void;
}
const PLAIN = (e: MouseEvent) => !(e.ctrlKey || e.metaKey || e.shiftKey || e.button);
const WHAT = (p: Plan) => (p.level === "komponente" ? "Komponente" : p.level ? KINDS[p.kind ?? "sonstiges"] : p.venue ? "Location" : "Design");

export class Home {
  open = false;
  private host = $("home"); private c: HomeCtx; private note = h("p", { className: "home-note", role: "status" }); private busy = false; private old = false; private all = false; private timer = 0;
  constructor(c: HomeCtx) { this.c = c; }

  async show() {
    this.open = true; document.body.classList.add("home"); document.body.classList.remove("boot"); this.host.hidden = false; this.note.textContent = ""; await this.update(); this.host.scrollTop = 0; this.host.focus({ preventScroll: true });
  }
  close() { if (!this.open) return; this.open = false; this.host.hidden = true; document.body.classList.remove("home"); this.c.closed(); }
  say(t: string) { this.note.textContent = t; clearTimeout(this.timer); this.timer = window.setTimeout(() => { if (!this.busy && this.note.textContent === t) this.note.textContent = ""; }, 8000); }

  /** Ein Klick nach dem anderen: Bis das Beispiel geladen ist, zählt kein zweiter */
  private async run(f: () => Promise<void>, wait = "Wird geöffnet …") {
    if (this.busy) return; this.busy = true; this.say(wait); this.host.setAttribute("aria-busy", "true");
    try { await f(); if (this.note.textContent === wait) this.say(""); } catch (e) { this.say((e as Error).name === "AbortError" ? "" : (e as Error).message); } finally { this.busy = false; this.host.removeAttribute("aria-busy"); }
  }
  /** Als Link, damit sich jeder Konfigurator auch in einem neuen Tab öffnen und weitergeben lässt */
  private link(key: string, props: Record<string, unknown>, ...kids: Child[]) { return h("a", { href: `?start=${key}`, "data-start": key, onclick: (e: MouseEvent) => { if (!PLAIN(e)) return; e.preventDefault(); void this.run(() => this.c.begin(key)); }, ...props }, ...kids); }
  private sample(s: Sample) { return this.link(s.key, { className: "home-sample" }, h("img", { src: `/start/${s.key}.webp`, alt: "", width: 480, height: 300, loading: "lazy" }), h("span", {}, s.title)); }
  private row(s: Start) {
    return h("section", { className: "home-row", id: `start-${s.key}` }, h("div", {}, h("h3", {}, s.title), h("p", {}, s.text), s.next && h("p", { className: "home-next" }, h("span", { className: "tag jetzt" }, s.next.tag), ` ${s.next.text}`), this.link(s.key, { className: "button" }, s.fresh), s.key === "rack" && h("button", { className: "link", onclick: () => this.c.racks() }, "Alle Beispielracks")),
      h("div", { className: "home-samples" }, ...s.samples.map((x) => this.sample(x))));
  }

  async update() {
    const recent = await this.c.recent().catch(() => []), back = this.c.back(), top = this.host.scrollTop;
    this.host.replaceChildren(
      h("div", { className: "home-top" },
        h("div", { className: "home-brand" }, h("b", {}, "Vision"), h("a", { href: "https://stagecraft.solutions" }, "von Stagecraft Solutions"), back && h("button", { id: "home-back", onclick: () => this.close() }, `Zurück zu „${back}“`)),
        h("div", { className: "home-intro" }, h("h1", {}, "Bühnen, Racks und Venues in 3D planen"),
          h("p", {}, "Plane eine ganze Veranstaltung oder nur ein einzelnes Rack. Vision läuft im Browser, ohne Anmeldung, und deine Pläne bleiben auf deinem Gerät."),
          h("h2", {}, "Was möchtest du machen?"),
          h("div", { className: "home-go" }, h("button", { className: "main", id: "home-new", onclick: () => this.c.create() }, "Neues Design anlegen"), this.link("venue", { className: "button" }, "Location anlegen"), this.link("rack", { className: "button" }, "Rack bauen")),
          h("p", { className: "home-more" }, "Oder nur ein Teil: ", ...["line-array", "led-wand", "buehne", "traversen", "geruest", "rackblende"].flatMap((k, i) => [i ? ", " : "", h("a", { href: `#start-${k}`, onclick: (e: MouseEvent) => { e.preventDefault(); $(`start-${k}`).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); } }, STARTS.find((s) => s.key === k)!.title)])), this.note)),
      h("div", { className: "home-body" }, ...this.last(recent),
        h("h2", {}, "Einzeln konfigurieren oder ein Beispiel öffnen"), h("p", { className: "home-lead" }, "Jeder Konfigurator geht für sich allein auf. Racks, Bühnen, Traversenkonstrukte, Gerüste und Rackblenden kannst du später in jedes Design einsetzen."),
        ...STARTS.map((s) => this.row(s)), this.files()));
    this.host.scrollTop = top;
  }
  private last(list: Plan[]): Child[] {
    const some = this.all ? list : list.slice(0, 6);
    return list.length ? [h("h2", {}, "Weiterarbeiten"), h("ul", { className: "home-last" }, ...some.map((p) => h("li", {}, h("button", { "data-plan": p.id, onclick: () => this.c.open(p) }, h("b", {}, p.name), h("small", {}, `${WHAT(p)}, ${new Date(p.updated).toLocaleString("de", { dateStyle: "short", timeStyle: "short" })}`))))),
      h("div", { className: "row" }, list.length > some.length && h("button", { onclick: () => { this.all = true; void this.update(); } }, `Alle ${list.length} zeigen`), h("button", { onclick: () => this.c.file() }, "Ordner, Dateien und Pläne verwalten"))] : [];
  }
  private files(): HTMLElement {
    const f = this.c.folder(), line = (depth: number, name: string, text: string) => h("li", { className: depth ? "in" : "" }, icon("ordner"), h("b", {}, name), h("span", {}, text));
    const tick = h("input", { type: "checkbox", id: "home-old", checked: this.old, onchange: () => { this.old = tick.checked; } });
    const go = (other: boolean) => () => void this.run(async () => { await this.c.connect(other, this.old); if (this.open) { await this.update(); if (!this.note.textContent?.startsWith("Ordner")) this.say(""); } }, "Ordner wird gelesen …");
    const old = h("button", { id: "home-racks", onclick: () => this.c.old() }, f.can ? "Alte Rack-Projekte übernehmen" : "Rack-Projekte als Dateien einlesen");
    const act: Child[] = !f.can ? [h("p", {}, "Dieser Browser kann keinen Ordner verbinden, das geht in Chrome und Edge am Rechner. Hier bleiben Änderungen im Browser, und „Speichern“ legt eine Datei ab, auf dem Handy über das Teilen-Menü."), h("div", { className: "row" }, old, h("button", { onclick: () => this.c.file() }, "Datei öffnen"))]
      : f.ready ? [h("p", { className: "home-ok" }, `Der Ordner „${f.name}“ ist verbunden.`), h("div", { className: "row" }, old, h("button", { onclick: go(true) }, "Anderen Ordner wählen"))]
      : [h("label", { className: "home-check" }, tick, h("span", {}, h("b", {}, "Projekte der Rack-Manufaktur übernehmen"), "Vision sucht in dem Ordner nach alten Rack-Projekten und legt sie im neuen Format unter „Baugruppen“ ab. Die alten Dateien bleiben unverändert.")),
        h("div", { className: "row" }, h("button", { className: "main", id: "home-folder", onclick: go(false) }, f.name ? `Ordner „${f.name}“ wieder verbinden` : "Ordner verbinden"), f.name && h("button", { onclick: go(true) }, "Anderen Ordner wählen"))];
    return h("section", { className: "home-files", id: "start-dateien" }, h("div", {}, h("h2", {}, "Wo deine Dateien liegen"),
      h("p", {}, "Vision lädt nichts in eine Cloud. Jede Änderung merkt sich zuerst dieser Browser. „Speichern“ schreibt den Plan als Datei in einen Ordner auf deinem Rechner, den du selbst auswählst."),
      h("ol", {}, h("li", {}, "Leg einen Ordner an oder nimm einen vorhandenen, zum Beispiel „Vision“ unter Dokumente."), h("li", {}, "Wähle ihn hier aus und erlaube dem Browser, darin zu lesen und zu speichern."), h("li", {}, "Nach einem Neustart fragt der Browser eventuell noch einmal nach der Erlaubnis.")), ...act),
      h("div", {}, h("h3", {}, "So ist der Ordner aufgebaut"), h("ul", { className: "home-tree" }, line(0, f.name || "Dein Ordner", "frei wählbar"), line(1, "Projekte", "ganze Designs, gern in Unterordnern je Kunde"), line(1, "Locations", "Räume mit Flugpunkten, für alle Projekte und Kunden"), line(1, "Baugruppen", "Racks, Bühnen, Traversenkonstrukte"), line(1, "Komponenten", "Rackblenden und andere eigene Teile")),
        h("p", {}, "Dieselbe Ordnung ist für StageCraft vorgesehen: Designs gehören dort zu Projekten, Räume liegen bei der Location, Baugruppen sind Sets und Komponenten sind Artikel.")));
  }
}

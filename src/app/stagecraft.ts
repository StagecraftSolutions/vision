// Vision in StageCraft: Anmeldung, Laden und Speichern am Unterprojekt oder am Set, Abgleich mit dem Material, Räume der Location. Beschreibung: docs/stagecraft.md
// Läuft nur auf der Seite `/ui/project` des Plugins (plugin/server.mjs), eingebettet in StageCraft.
import { slim } from "../core/build.ts";
import { extract, isRemote, remote, stale, type Place } from "../core/location.ts";
import { emptyPlan, readPlan, type Item, type Part, type Plan } from "../core/plan.ts";
import type { Room } from "../core/rooms.ts";
import { boxed, contentOf, flagged, gaps, Index, reconcile, recount, refilled, shelve, shortages, steps, strangers, unpriced, type Article, type Box, type Known, type Material } from "../core/sync.ts";
import { h, type Child } from "./dom.ts";
import { farShell } from "./own.ts";
import { meta } from "./store.ts";

export const hosted = window.parent !== window && /\/ui\/project$/.test(location.pathname);

interface Saved { rev: number; data: unknown; syncMode: "warn" | "auto"; alwaysAsk: boolean; updatedAt: string | null; updatedBy: string | null }
interface Lack { shortages: { articleId: string; qty: number; available: number; shortage: number }[]; canForce: boolean }
export class Refused extends Error { code: string; details: unknown; constructor(b: { error?: string; code?: string; details?: unknown }) { super(b.error ?? "Unbekannter Fehler"); this.code = b.code ?? ""; this.details = b.details; } }

export interface Host {
  plan(): Plan; /** Ob gerade der Plan des Unterprojekts offen ist, nicht ein Bauteil daraus */ on(): boolean; part(libraryId: string): Part | undefined; hidden(libraryId: string): boolean;
  /** Setzt ein Teil aus „nicht zugeordnet“ */ put(part: Part, article: string): void;
  /** Speichert den Plan, danach gleicht `saved` ab */ save(): void; open(sub: string): void;
  /** Setzt den Aufbau eines Sets als Baugruppe */ build(doc: Plan): void;
  /** Setzt einen Raum der Location oder bringt ihn auf den neuen Stand */ bring(place: Place, doc: Plan | null): void;
  /** Der Raum liegt jetzt in StageCraft, sein 3D-Modell auch */ housed(room: string, place: Place, file?: string): void;
  /** Anfang aus einer Datei oder Vorlage */ fill(from: File | string): void;
  /** Ob gerade zwei Fassungen zur Wahl stehen */ torn(): boolean; redraw(): void; say(t: string): void;
}

export class StageCraft {
  /** Artikel, wenn Vision am Set offen ist, sonst leer */
  readonly set = new URLSearchParams(location.search).get("set") ?? "";
  name = ""; write = false; /** darf Räume an der Location speichern */ keeper = false; places: Place[] = []; private box: Box | null = null; private models = new Map<string, Promise<ArrayBuffer | null>>(); private mine = new Map<string, number>();
  subs: { id: string; name: string }[] = []; sub = "";
  rev = 0; mode: "warn" | "auto" = "warn"; alwaysAsk = false; by = "";
  private material: Material | null = null; private known: Known[] = []; private x: Index | null = null; private lack: Lack | null = null; private error = ""; private busy = false; private sure = false; private read = 0;
  private project = new URLSearchParams(location.search).get("id") ?? ""; private session = ""; private until = 0; private waiting: (() => void)[] = []; private host: Host;
  constructor(host: Host) {
    this.host = host;
    addEventListener("message", (e) => {
      if (e.source !== window.parent || e.data?.type !== "stagecraft:init") return;
      this.session = String(e.data.session); this.until = Date.parse(e.data.expiresAt) || Date.now() + 240_000; if (e.data.theme) document.documentElement.dataset.theme = e.data.theme; for (const f of this.waiting.splice(0)) f();
    });
    this.post({ type: "stagecraft:ready" }); this.post({ type: "stagecraft:resize", height: Math.min(1400, Math.max(680, screen.availHeight - 200)) });
    addEventListener("focus", () => { if (this.sub && Date.now() - this.read > 30_000) void this.refresh(); });
  }
  private post(m: unknown) { window.parent.postMessage(m, "*"); }   // enthält nie Inhalte, nur die Bitte um eine Sitzung
  private login(fresh: boolean): Promise<void> {
    if (!fresh && this.session && this.until - Date.now() > 20_000) return Promise.resolve();
    return new Promise((ok, no) => { const t = setTimeout(() => no(new Refused({ error: "StageCraft antwortet nicht. Bitte die Seite neu laden." })), 15_000); this.waiting.push(() => { clearTimeout(t); ok(); }); if (this.session) this.post({ type: "stagecraft:session" }); });
  }
  private async call<T>(action: string, body: Record<string, unknown> = {}, again = false): Promise<T> {
    if (this.set) body = { article: this.set, ...body };
    await this.login(again); let r: Response;
    try { r = await fetch(`api/${action}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ session: this.session, project: this.project, subproject: this.sub, ...body }) }); } catch { throw new Refused({ error: "Der Vision-Dienst ist nicht erreichbar." }); }
    if (r.ok && r.headers.get("content-type")?.startsWith("model/")) return await r.arrayBuffer() as T;
    const d = await r.json().catch(() => ({}));
    if (r.status === 401 && !again) return this.call(action, body, true);
    if (!r.ok) throw new Refused(d); return d as T;
  }

  /** Projekt mit seinen Unterprojekten. Zuletzt geöffnetes zuerst */
  async begin(): Promise<void> {
    if (this.set) { const { set, write } = await this.call<{ set: Box; write: boolean }>("set"); this.name = set.name; this.write = write; this.subs = [{ id: this.set, name: set.name }]; this.sub = this.set; return; }
    const p = await this.call<{ name: string; write: boolean; rooms: boolean; subprojects: { id: string; name: string }[] }>("project"); this.name = p.name; this.write = p.write; this.keeper = p.rooms; this.subs = p.subprojects;
    if (!this.subs.length) throw new Refused({ error: "Dieses Projekt hat noch kein Unterprojekt." });
    const last = await meta.get<string>(`sc-last:${this.project}`).catch(() => undefined); this.sub = this.subs.some((s) => s.id === last) ? last! : this.subs[0].id;
  }
  /** Kennung des Plans. Sie hängt am Unterprojekt, damit ein Entwurf im Browser ihn wiederfindet */
  get id() { return `${this.set ? "sc-set" : "sc"}-${this.sub}`; }
  private async fetched(): Promise<Plan | null> {
    if (this.set) { const { set } = await this.call<{ set: Box }>("set"); this.box = set; this.rev = set.rev; this.by = set.updatedBy ?? ""; return set.rev && set.data ? { ...readPlan(JSON.stringify(set.data)), id: this.id, name: set.name, level: "baugruppe" } : null; }
    const s = await this.call<Saved>("plan"); this.rev = s.rev; this.mode = s.syncMode ?? "warn"; this.alwaysAsk = !!s.alwaysAsk; this.by = s.updatedBy?.startsWith("Plugin:") ? "" : s.updatedBy ?? "";
    return s.rev && s.data ? { ...readPlan(JSON.stringify(s.data)), id: this.id } : null;
  }
  /** Lädt den Plan eines Unterprojekts. Ohne Plan beginnt ein leerer */
  async load(sub: string): Promise<{ plan: Plan; base: number | undefined }> {
    this.sub = sub; this.lack = null; this.error = ""; this.material = null; this.x = null; const plan = await this.fetched(); await meta.set(`sc-last:${this.project}`, sub).catch(() => {});
    const title = this.subs.length > 1 ? `${this.name}, ${this.subs.find((s) => s.id === sub)?.name}` : this.name;
    if (!this.set) { this.places = []; void this.look(); }
    return { plan: plan ?? { ...emptyPlan(title), id: this.id, ...(this.set ? { level: "baugruppe" as const, kind: this.box?.kind === "set" ? "sonstiges" as const : "rack" as const } : {}) }, base: await meta.get<number>(`sc-rev:${sub}`).catch(() => undefined) };
  }
  private async put(plan: Plan) { const r = this.set ? await this.call<{ rev: number }>("set-save", { baseRev: this.rev, data: plan }) : await this.call<{ rev: number }>("save", { baseRev: this.rev, data: plan, syncMode: this.mode }); this.rev = r.rev; await meta.set(`sc-rev:${this.sub}`, r.rev).catch(() => {}); }
  /** Merkt, auf welcher Fassung der Entwurf beruht */
  based() { void meta.set(`sc-rev:${this.sub}`, this.rev).catch(() => {}); }
  /** Speichert. Hat inzwischen jemand anderes gespeichert, kommt dessen Fassung zurück und nichts wird überschrieben */
  async save(plan: Plan): Promise<Plan | "weg" | null> {
    try { await this.put(plan); return null; } catch (e) { if (!(e instanceof Refused) || e.code !== "plan_conflict") throw e; return (await this.fetched()) ?? "weg"; }
  }

  // ---------- Material ----------
  private take(m: Material) { this.material = m; this.x = new Index(m, this.known); this.read = Date.now(); reconcile(this.host.plan(), m, this.x); }
  /** Liest die Materialliste neu und gleicht ab */
  async refresh(): Promise<boolean> {
    if (!this.host.on()) return false; const sub = this.sub; try { const r = this.set ? await this.content() : await this.call<{ material: Material; known: Known[] }>("material"); if (sub !== this.sub || !this.host.on()) return false; this.known = r.known; this.take(r.material); this.error = ""; } catch (e) { this.error = (e as Error).message; }
    this.host.redraw(); return !this.error;
  }
  private async content(): Promise<{ material: Material; known: Known[] }> { const { set, known } = await this.call<{ set: Box; known: Known[] }>("set"); this.box = set; return { material: contentOf(set), known }; }
  /** Nach jeder Änderung im Plan */
  count() { if (this.x && this.host.on()) recount(this.host.plan(), this.x); }
  /** Nach dem Speichern: automatisch anpassen oder die Abweichungen stehen lassen */
  async saved(): Promise<void> {
    if (!await this.refresh() || !this.write) return; const s = steps(this.host.plan(), this.material!, this.x!); if (!s.changes.length) return;
    if (!this.set && this.mode === "auto" && !this.alwaysAsk) await this.apply(); else this.host.say(`Gespeichert. ${this.set ? "Der Inhalt des Sets" : "Die Materialliste"} weicht ab, siehe rechts`);
  }
  /** Überträgt die Mengen. Vorher wird die Liste frisch gelesen, damit keine fremde Änderung untergeht */
  async apply(force = false): Promise<void> {
    if (this.busy) return; this.busy = true; this.host.redraw();
    try {
      if (!await this.refresh()) return; const { changes } = steps(this.host.plan(), this.material!, this.x!); if (!changes.length) return;
      for (let k = 0; k < changes.length; k += 500) this.take(await this.call<Material>("apply", { changes: changes.slice(k, k + 500), force }));
      this.lack = null; this.host.save(); this.host.say("Materialliste angepasst, die Preise bleiben");
    } catch (e) {
      if (e instanceof Refused && e.code === "shortage") this.lack = e.details as Lack; else this.error = (e as Error).message;
    } finally { this.busy = false; this.host.redraw(); }
  }
  /** Schreibt den neuen Inhalt ins Set. Gab es dort inzwischen Änderungen, wird nichts gespeichert */
  private async refill(price: "keep" | "recalc"): Promise<void> {
    if (this.host.torn()) { this.host.say("Erst entscheiden, welche Fassung gilt"); return; }
    if (this.busy) return; this.busy = true; this.host.redraw();
    try {
      if (!await this.refresh()) return; const { changes } = steps(this.host.plan(), this.material!, this.x!); if (!changes.length) return;
      const now = await this.call<Box>("set-save", { baseRev: this.rev, data: slim(this.host.plan()), components: refilled(this.box!, changes), contentRev: this.box!.contentRev, price });
      this.box = now; this.rev = now.rev; this.based(); this.take(contentOf(now)); this.host.save(); this.host.say(price === "keep" ? "Inhalt des Sets angepasst, der Preis bleibt" : "Inhalt des Sets angepasst, Preis neu berechnet");
    } catch (e) {
      const code = e instanceof Refused ? e.code : "";
      if (code === "content_conflict") { await this.refresh(); this.error = "Der Inhalt des Sets wurde gerade in StageCraft geändert. Bitte noch einmal prüfen."; } else if (code === "plan_conflict") this.host.save(); else this.error = (e as Error).message;
    } finally { this.busy = false; this.host.redraw(); }
  }
  /** Legt den Aufbau mit allem Gesetzten als neues Set an und öffnet es */
  private async renew(code: string, name: string): Promise<void> {
    if (this.busy) return; this.busy = true; this.error = ""; this.host.redraw();
    try {
      const plan = this.host.plan(), { changes } = steps(plan, this.material!, this.x!), { id } = await this.call<{ id: string }>("set-new", { code, name, data: slim({ ...plan, name }), components: refilled(this.box!, changes) });
      location.assign(`/ui/project?set=${encodeURIComponent(id)}`);
    } catch (e) { this.error = (e as Error).message; } finally { this.busy = false; this.host.redraw(); }
  }
  /** Sets der Liste, von denen noch nicht jedes Stück als Ganzes im Plan steht */
  private sets(): { a: Article; n: number }[] {
    if (this.set || !this.material || !this.write) return []; const plan = this.host.plan();
    return this.material.articles.filter((a) => a.kind === "set").flatMap((a) => { const n = this.material!.lines.reduce((s, l) => s + (l.articleId === a.id ? l.qty : 0), 0) - new Set(plan.items.flatMap((i) => (i.asm?.of === `set_${a.id}` ? [i.asm.id] : []))).size; return n > 0 ? [{ a, n }] : []; });
  }
  private async build(a: Article): Promise<void> {
    try { const { set } = await this.call<{ set: Box }>("set", { article: a.id }); if (!set.rev || !set.data) { this.host.say(`„${a.name}“ hat in Vision noch keinen Aufbau. Anlegen lässt er sich am Artikel in StageCraft`); return; } this.host.build({ ...readPlan(JSON.stringify(set.data)), id: `set_${a.id}`, name: a.name, level: "baugruppe", stock: undefined }); } catch (e) { this.host.say((e as Error).message); }
  }

  // ---------- Räume der Location ----------
  private async look(): Promise<void> { const sub = this.sub; try { const l = await this.call<Place[]>("rooms"); if (sub === this.sub) { this.places = l; if (this.host.on()) this.host.redraw(); } } catch { /* ohne Räume geht alles andere */ } }
  /** Was im Plan fehlt oder in StageCraft neuer ist */
  offered(): { p: Place; old: boolean }[] { const rooms = this.host.plan().rooms ?? []; return this.places.flatMap((p) => { const r = rooms.find((x) => x.source?.ref === p.id); return !r || stale(this.atop(r), p) ? [{ p, old: !!r }] : []; }); }
  /** Räume der Location, die in StageCraft noch keinen Stand haben und im Plan nicht vorkommen */
  vacant(): Place[] { const rooms = this.host.plan().rooms ?? []; return this.places.filter((p) => !p.rev && !p.modelFileId && !rooms.some((r) => r.source?.ref === p.id)); }
  private atop(r: Room): Room { const rev = this.mine.get(r.source!.ref); return rev === undefined ? r : { ...r, source: { ...r.source!, rev } }; }
  /** 3D-Modell eines Raums, das nicht im Plan steckt */
  model(file: string): Promise<ArrayBuffer | null> | null {
    const room = this.host.plan().rooms?.find((r) => r.shell?.file === file)?.source?.ref; if (!isRemote(file) || (!room && !this.models.has(file))) return null;
    if (!this.models.has(file)) this.models.set(file, this.call<ArrayBuffer>("model", { room }).catch(() => { this.models.delete(file); return null; })); return this.models.get(file)!;
  }
  async takePlace(id: string): Promise<void> {
    if (this.busy) return; this.busy = true;
    try {
      const sub = this.sub, p = await this.call<Place>("room", { room: id }); let doc = p.rev && p.data ? readPlan(JSON.stringify(p.data)) : null; const key = p.modelFileId && remote(p.modelFileId);
      if (doc && !doc.rooms?.length) doc.rooms = [{ id: "raum", name: p.name, pos: [0, 0, 0], ...doc.room }];
      // Ein Modell, das erst in StageCraft dazukam, gibt dem Raum seine Maße
      if (key && doc?.rooms![0].shell?.file !== key) {
        const raw = await this.call<ArrayBuffer>("model", { room: id }); this.models.set(key, Promise.resolve(raw)); const shell = await farShell(raw, p.name, key), [width, height, depth] = shell.box.max.map((x, k) => Math.max(1, Math.round((x - shell.box.min[k]) * shell.unit)));
        doc ??= { ...emptyPlan(p.name), rooms: [] }; doc.rooms = [{ id: "raum", name: p.name, pos: [0, 0, 0], width, depth, height, shell }];
      } else if (!key && doc?.rooms![0].shell) delete doc.rooms![0].shell;
      if (sub !== this.sub || !this.host.on()) return; this.mine.delete(id); this.places = this.places.map((x) => (x.id === id ? { ...x, rev: p.rev, modelFileId: p.modelFileId } : x)); this.host.bring(p, doc);
    } catch (e) { this.host.say((e as Error).message); } finally { this.busy = false; this.host.redraw(); }
  }
  /** Speichert Maße, 3D-Modell, Flugpunkte und Traversen der Venue an der Location, im Namen der angemeldeten Person */
  async keep(r: Room): Promise<string> {
    if (this.busy) return ""; this.busy = true; const ref = r.source!.ref;
    try {
      const doc = extract(this.host.plan(), r), base = this.atop(r).source!, shell = doc.rooms![0].shell; let model = base.model ?? null, file: string | undefined;
      // Erst prüfen, dann hochladen: Ein veralteter Raum soll auch das 3D-Modell nicht ersetzen
      const now = await this.call<Place>("room", { room: ref }); if (now.rev !== (base.rev ?? 0) || now.modelFileId !== model) { this.places = this.places.map((x) => (x.id === ref ? { ...x, ...now, data: undefined } : x)); return `${now.updatedBy || "Jemand"} hat den Raum inzwischen geändert. Unter „Räume der Location“ steht der neue Stand bereit, gespeichert wurde nichts.`; }
      if (shell && doc.files?.[shell.file]) { const old = shell.file; model = (await this.call<{ modelFileId: string }>("room-model", { room: ref, model: doc.files[old] })).modelFileId; file = shell.file = remote(model); delete doc.files; }
      const { rev } = await this.call<{ rev: number }>("room-save", { room: ref, baseRev: base.rev ?? 0, data: doc }); this.mine.set(ref, rev);
      const place: Place = { ...now, rev, modelFileId: model, data: undefined }; this.places = this.places.map((x) => (x.id === ref ? place : x)); this.host.housed(r.id, place, file); return "";
    } catch (e) { return (e as Error).message; } finally { this.busy = false; this.host.redraw(); }
  }

  /** Ob sich Dokumente ins Projekt legen lassen */
  get files() { return this.write && !this.set && this.host.on(); }
  /** Legt ein PDF in die Dateien des Projekts, auf Wunsch für die Crew freigegeben. Derselbe Name ersetzt den vorigen Stand */
  async file(name: string, doc: string, pdf: Uint8Array, crew: boolean): Promise<{ crew: boolean | null }> {
    let s = ""; for (let k = 0; k < pdf.length; k += 0x8000) s += String.fromCharCode(...pdf.subarray(k, k + 0x8000)); return this.call("file", { name, doc, crew, pdf: btoa(s) });
  }

  private async prices() {
    if (this.busy) return; if (!this.sure) { this.sure = true; this.host.redraw(); return; } this.sure = false; this.busy = true;
    try { await this.call("prices"); await this.refresh(); this.host.say("Preise übernommen"); } catch (e) { this.error = (e as Error).message; } finally { this.busy = false; this.host.redraw(); }
  }

  // ---------- Anzeige ----------
  /** Objekte, die rot erscheinen */
  flagged(): string[] { return this.x && this.host.on() ? flagged(this.host.plan(), this.x) : []; }
  canShelve(items: Item[]): boolean { return this.write && !!this.x && this.host.on() && items.length > 0 && items.every((i) => !i.locked && !i.house && !!this.x!.of(i)); }
  shelve(ids: string[]): number { return this.x ? shelve(this.host.plan(), new Set(ids), this.x) : 0; }
  partOf(a: Article): Part | null { return (a.libraryId && this.host.part(a.libraryId)) || boxed(a, this.material ?? undefined); }

  /** Links: Material aus der Liste, das im Plan noch keinen Platz hat */
  shelf(): HTMLElement[] {
    if (!this.x || !this.host.on()) return []; const all = Object.entries(this.host.plan().stock ?? {}).filter(([, c]) => c.aside > 0).flatMap(([id, c]) => { const a = this.x!.articles.get(id); return a && !(a.libraryId && this.host.hidden(a.libraryId)) ? [{ a, n: c.aside, part: this.partOf(a) }] : []; }).sort((p, q) => p.a.name.localeCompare(q.a.name, "de", { numeric: true }));
    const sets = this.sets().map(({ a, n }) => h("button", { className: "part", "data-set": a.id, title: "Setzt den Aufbau, der am Set gespeichert ist", onclick: () => void this.build(a) }, h("span", {}, a.name, h("small", { className: "muted" }, " als Ganzes")), h("small", {}, n)));
    if (!all.length && !sets.length) return []; const ready = all.filter((r) => r.part), bare = all.filter((r) => !r.part);
    return [h("details", { id: "aside", open: this.open, ontoggle: (e: Event) => { this.open = (e.target as HTMLDetailsElement).open; } }, h("summary", {}, "Nicht zugeordnet ", h("small", { className: "muted" }, all.reduce((s, r) => s + r.n, 0))), ...sets,
      ...ready.map((r) => h("button", { className: "part", "data-article": r.a.id, title: "Anklicken setzt ein Stück in den Plan", onclick: () => this.host.put(r.part!, r.a.id) }, h("span", {}, r.a.name), h("small", {}, r.n))),
      ...(bare.length ? [h("p", { className: "muted" }, "Ohne Maße in StageCraft, lässt sich noch nicht setzen:"), h("ul", {}, ...bare.map((r) => h("li", {}, h("span", {}, r.a.name, h("small", { className: "muted" }, ` ${gaps(r.a).join(", ")} fehlt`)), h("b", {}, r.n))))] : []))];
  }
  private open = true;
  /** Rechts: Unterprojekt, Abweichungen, freier Bestand und offene Preise */
  panel(): Child[] {
    const out: Child[] = [h("h2", {}, this.set ? `Set ${this.box?.code ?? ""}` : "StageCraft")], plan = this.host.plan();
    if (this.subs.length > 1) out.push(h("div", { className: "choice" }, h("label", {}, "Unterprojekt", h("select", { id: "sc-sub", onchange: (e: Event) => this.host.open((e.target as HTMLSelectElement).value) }, ...this.subs.map((s) => h("option", { value: s.id, selected: s.id === this.sub }, s.name))))));
    if (this.error) out.push(h("div", { className: "note" }, this.error, h("br"), h("button", { onclick: () => void this.refresh() }, "Noch einmal")));
    if (!plan.items.length && this.write) {
      const file = h("input", { type: "file", accept: ".json,application/json", hidden: true, id: "sc-file", onchange: () => { const f = file.files?.[0]; if (f) this.host.fill(f); } });
      out.push(h("p", { className: "muted" }, this.set ? "Noch leer. Der Inhalt des Sets steht links bereit." : "Noch leer. Fang links an, oder nimm eine Vorlage:"), h("div", { className: "row" }, ...(this.set ? [] : [["buehne_l", "Bühne L"], ["festival", "Festivalbühne"]] as const).map(([k, n]) => h("button", { "data-template": k, onclick: () => this.host.fill(k) }, n)), h("button", { onclick: () => file.click() }, "Plan aus Datei"), file));
    }
    if (!this.material || !this.x) { if (!this.error) out.push(h("p", { className: "muted" }, "Material wird geladen …")); return out; }
    const { rows, changes } = steps(plan, this.material, this.x), over = Object.entries(plan.stock ?? {}).filter(([, c]) => c.over > 0), lacks = shortages(plan, this.x), odd = strangers(plan, this.x), open = this.material.openPrices ?? unpriced(this.material).length, name = (id: string) => this.x!.names.get(id) ?? "Artikel";
    const list = (id: string, l: [string, string][]) => h("ul", { id }, ...l.map(([a, b]) => h("li", {}, h("span", {}, a), h("b", {}, b))));
    if (this.set) { if (!this.write) out.push(h("p", { className: "muted" }, "Nur ansehen: Dir fehlt das Recht, Equipment zu ändern.")); }
    else if (this.write) out.push(h("div", { className: "choice" }, h("label", { title: "Gilt nach dem Speichern. Preise ändern sich dabei nie" }, "Materialliste anpassen", h("select", { id: "sc-mode", onchange: (e: Event) => { this.mode = (e.target as HTMLSelectElement).value as "warn" | "auto"; this.host.save(); } }, h("option", { value: "warn", selected: this.mode === "warn" }, "erst fragen"), h("option", { value: "auto", selected: this.mode === "auto" }, "automatisch")))), this.alwaysAsk && h("p", { className: "muted" }, "Angebot verschickt oder Rechnung festgeschrieben: Vision fragt hier immer."));
    else out.push(h("p", { className: "muted" }, "Nur ansehen: Dir fehlt das Recht, Projekte zu ändern."));
    if (rows.length) {
      out.push(h("div", { className: "note", id: "sc-diff" }, `${rows.length === 1 ? "Ein Artikel weicht" : `${rows.length} Artikel weichen`} ${this.set ? "vom Inhalt des Sets" : "von der Materialliste"} ab.`, list("sc-rows", rows.map((r) => [r.name, `${r.from} → ${r.to}`])),
        ...rows.filter((r) => r.stuck).map((r) => h("p", {}, `${r.name}: ${r.stuck} davon ${r.stuck === 1 ? "steckt" : "stecken"} in einem Set, das lässt sich nur in StageCraft ändern.`)),
        this.set && this.write && changes.length > 0 && h("div", { className: "row" }, h("button", { className: "main", id: "sc-keep", disabled: this.busy, title: "Der Mietpreis des Sets bleibt, wie er ist", onclick: () => void this.refill("keep") }, "Übernehmen, Preis halten"), h("button", { id: "sc-recalc", disabled: this.busy, title: "Der Mietpreis ergibt sich neu aus dem Inhalt", onclick: () => void this.refill("recalc") }, "Übernehmen, Preis neu berechnen")),
        !this.set && this.write && changes.length > 0 && h("button", { className: "main", id: "sc-apply", disabled: this.busy, onclick: () => void this.apply() }, "In die Liste übernehmen")));
    } else if (!over.length) out.push(h("p", { className: "muted", id: "sc-same" }, this.set ? "Aufbau und Inhalt des Sets stimmen überein." : "Plan und Materialliste stimmen überein."));
    if (this.lack) out.push(h("div", { className: "note over", id: "sc-lack" }, "Nicht übernommen, es gäbe einen Engpass:", list("sc-lacks", this.lack.shortages.map((s) => [name(s.articleId), `${s.shortage} fehlen`])), this.lack.canForce && h("button", { onclick: () => void this.apply(true) }, "Trotzdem übernehmen")));
    if (over.length) out.push(h("div", { className: "note over", id: "sc-over" }, this.set ? "Zu viel im Aufbau, der Inhalt des Sets wurde gekürzt:" : "Zu viel im Plan, die Liste wurde gekürzt:", list("sc-overs", over.map(([id, c]) => [name(id), String(c.over)]))));
    if (lacks.length) out.push(h("div", { className: "note over", id: "sc-free" }, "Mehr gesetzt, als im Zeitraum frei ist:", list("sc-frees", lacks.map((s) => [s.name, `${s.placed} von ${s.free}`]))));
    if (open) out.push(h("div", { className: "note info", id: "sc-prices" }, `Preis offen bei ${open === 1 ? "einer Position" : `${open} Positionen`}. Der Projektpreis rechnet noch mit den alten Mengen.`, this.write && h("br"), this.write && h("button", { disabled: this.busy, onclick: () => void this.prices() }, this.sure ? "Wirklich übernehmen?" : "Preise übernehmen")));
    if (odd.length) out.push(h("details", { id: "sc-odd" }, h("summary", {}, `${odd.reduce((n, o) => n + o.count, 0)} Teile ohne Artikel in StageCraft`), h("p", { className: "muted" }, `Sie gehen nicht in ${this.set ? "das Set" : "die Materialliste"}. In StageCraft hilft es, den Artikel mit der Library zu verknüpfen.`), list("sc-odds", odd.map((o) => [o.name, String(o.count)]))));
    if (this.set) {
      out.push(h("p", { className: "muted" }, "Positionen in bestehenden Projekten ändern sich nicht."));
      if (this.write && plan.items.length) { const field = (id: string, l: string) => h("label", {}, l, h("input", { id, maxLength: id === "sc-code" ? 60 : 200 })), code = field("sc-code", "Artikelnummer"), title = field("sc-name", "Name"), val = (l: HTMLElement) => l.querySelector("input")!.value.trim(); out.push(h("details", { id: "sc-new" }, h("summary", {}, "Als neues Set anlegen"), h("div", { className: "choice" }, code, title), h("button", { disabled: this.busy, onclick: () => { if (val(code) && val(title)) void this.renew(val(code), val(title)); else this.host.say("Bitte Artikelnummer und Name eintragen"); } }, "Anlegen und öffnen"))); }
    }
    return out;
  }
}

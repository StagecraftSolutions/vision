// Vision im Projekt von StageCraft: Anmeldung, Laden und Speichern am Unterprojekt, Abgleich mit dem Material. Beschreibung: docs/stagecraft.md
// Läuft nur auf der Seite `/ui/project` des Plugins (plugin/server.mjs), eingebettet in StageCraft.
import { emptyPlan, readPlan, type Item, type Part, type Plan } from "../core/plan.ts";
import { boxed, flagged, gaps, Index, reconcile, recount, shelve, shortages, steps, strangers, unpriced, type Article, type Known, type Material } from "../core/sync.ts";
import { h, type Child } from "./dom.ts";
import { meta } from "./store.ts";

export const hosted = window.parent !== window && /\/ui\/project$/.test(location.pathname);

interface Saved { rev: number; data: unknown; syncMode: "warn" | "auto"; alwaysAsk: boolean; updatedAt: string | null; updatedBy: string | null }
interface Lack { shortages: { articleId: string; qty: number; available: number; shortage: number }[]; canForce: boolean }
export class Refused extends Error { code: string; details: unknown; constructor(b: { error?: string; code?: string; details?: unknown }) { super(b.error ?? "Unbekannter Fehler"); this.code = b.code ?? ""; this.details = b.details; } }

export interface Host {
  plan(): Plan; /** Ob gerade der Plan des Unterprojekts offen ist, nicht ein Bauteil daraus */ on(): boolean; part(libraryId: string): Part | undefined; hidden(libraryId: string): boolean;
  /** Setzt ein Teil aus „nicht zugeordnet“ */ put(part: Part, article: string): void;
  /** Speichert den Plan, danach gleicht `saved` ab */ save(): void; open(sub: string): void;
  /** Anfang aus einer Datei oder Vorlage */ fill(from: File | string): void;
  redraw(): void; say(t: string): void;
}

export class StageCraft {
  name = ""; write = false; subs: { id: string; name: string }[] = []; sub = "";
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
    await this.login(again); let r: Response;
    try { r = await fetch(`api/${action}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ session: this.session, project: this.project, subproject: this.sub, ...body }) }); } catch { throw new Refused({ error: "Der Vision-Dienst ist nicht erreichbar." }); }
    const d = await r.json().catch(() => ({}));
    if (r.status === 401 && !again) return this.call(action, body, true);
    if (!r.ok) throw new Refused(d); return d as T;
  }

  /** Projekt mit seinen Unterprojekten. Zuletzt geöffnetes zuerst */
  async begin(): Promise<void> {
    const p = await this.call<{ name: string; write: boolean; subprojects: { id: string; name: string }[] }>("project"); this.name = p.name; this.write = p.write; this.subs = p.subprojects;
    if (!this.subs.length) throw new Refused({ error: "Dieses Projekt hat noch kein Unterprojekt." });
    const last = await meta.get<string>(`sc-last:${this.project}`).catch(() => undefined); this.sub = this.subs.some((s) => s.id === last) ? last! : this.subs[0].id;
  }
  /** Kennung des Plans. Sie hängt am Unterprojekt, damit ein Entwurf im Browser ihn wiederfindet */
  get id() { return `sc-${this.sub}`; }
  private async fetched(): Promise<Plan | null> {
    const s = await this.call<Saved>("plan"); this.rev = s.rev; this.mode = s.syncMode ?? "warn"; this.alwaysAsk = !!s.alwaysAsk; this.by = s.updatedBy?.startsWith("Plugin:") ? "" : s.updatedBy ?? "";
    return s.rev && s.data ? { ...readPlan(JSON.stringify(s.data)), id: this.id } : null;
  }
  /** Lädt den Plan eines Unterprojekts. Ohne Plan beginnt ein leerer */
  async load(sub: string): Promise<{ plan: Plan; base: number | undefined }> {
    this.sub = sub; this.lack = null; this.error = ""; this.material = null; this.x = null; const plan = await this.fetched(); await meta.set(`sc-last:${this.project}`, sub).catch(() => {});
    const title = this.subs.length > 1 ? `${this.name}, ${this.subs.find((s) => s.id === sub)?.name}` : this.name;
    return { plan: plan ?? { ...emptyPlan(title), id: this.id }, base: await meta.get<number>(`sc-rev:${sub}`).catch(() => undefined) };
  }
  private async put(plan: Plan) { const r = await this.call<{ rev: number }>("save", { baseRev: this.rev, data: plan, syncMode: this.mode }); this.rev = r.rev; await meta.set(`sc-rev:${this.sub}`, r.rev).catch(() => {}); }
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
    if (!this.host.on()) return false; const sub = this.sub; try { const r = await this.call<{ material: Material; known: Known[] }>("material"); if (sub !== this.sub || !this.host.on()) return false; this.known = r.known; this.take(r.material); this.error = ""; } catch (e) { this.error = (e as Error).message; }
    this.host.redraw(); return !this.error;
  }
  /** Nach jeder Änderung im Plan */
  count() { if (this.x && this.host.on()) recount(this.host.plan(), this.x); }
  /** Nach dem Speichern: automatisch anpassen oder die Abweichungen stehen lassen */
  async saved(): Promise<void> {
    if (!await this.refresh() || !this.write) return; const s = steps(this.host.plan(), this.material!, this.x!); if (!s.changes.length) return;
    if (this.mode === "auto" && !this.alwaysAsk) await this.apply(); else this.host.say("Gespeichert. Die Materialliste weicht ab, siehe rechts");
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
    if (!all.length) return []; const ready = all.filter((r) => r.part), bare = all.filter((r) => !r.part);
    return [h("details", { id: "aside", open: this.open, ontoggle: (e: Event) => { this.open = (e.target as HTMLDetailsElement).open; } }, h("summary", {}, "Nicht zugeordnet ", h("small", { className: "muted" }, all.reduce((s, r) => s + r.n, 0))),
      ...ready.map((r) => h("button", { className: "part", "data-article": r.a.id, title: "Anklicken setzt ein Stück in den Plan", onclick: () => this.host.put(r.part!, r.a.id) }, h("span", {}, r.a.name), h("small", {}, r.n))),
      ...(bare.length ? [h("p", { className: "muted" }, "Ohne Maße in StageCraft, lässt sich noch nicht setzen:"), h("ul", {}, ...bare.map((r) => h("li", {}, h("span", {}, r.a.name, h("small", { className: "muted" }, ` ${gaps(r.a).join(", ")} fehlt`)), h("b", {}, r.n))))] : []))];
  }
  private open = true;
  /** Rechts: Unterprojekt, Abweichungen, freier Bestand und offene Preise */
  panel(): Child[] {
    const out: Child[] = [h("h2", {}, "StageCraft")], plan = this.host.plan();
    if (this.subs.length > 1) out.push(h("div", { className: "choice" }, h("label", {}, "Unterprojekt", h("select", { id: "sc-sub", onchange: (e: Event) => this.host.open((e.target as HTMLSelectElement).value) }, ...this.subs.map((s) => h("option", { value: s.id, selected: s.id === this.sub }, s.name))))));
    if (this.error) out.push(h("div", { className: "note" }, this.error, h("br"), h("button", { onclick: () => void this.refresh() }, "Noch einmal")));
    if (!plan.items.length && this.write) {
      const file = h("input", { type: "file", accept: ".json,application/json", hidden: true, id: "sc-file", onchange: () => { const f = file.files?.[0]; if (f) this.host.fill(f); } });
      out.push(h("p", { className: "muted" }, "Noch leer. Fang links an, oder nimm eine Vorlage:"), h("div", { className: "row" }, ...([["buehne_m", "Bühne M"], ["buehne_l", "Bühne L"]] as const).map(([k, n]) => h("button", { "data-template": k, onclick: () => this.host.fill(k) }, n)), h("button", { onclick: () => file.click() }, "Plan aus Datei"), file));
    }
    if (!this.material || !this.x) { if (!this.error) out.push(h("p", { className: "muted" }, "Material wird geladen …")); return out; }
    const { rows, changes } = steps(plan, this.material, this.x), over = Object.entries(plan.stock ?? {}).filter(([, c]) => c.over > 0), lacks = shortages(plan, this.x), odd = strangers(plan, this.x), open = unpriced(this.material), name = (id: string) => this.x!.names.get(id) ?? "Artikel";
    const list = (id: string, l: [string, string][]) => h("ul", { id }, ...l.map(([a, b]) => h("li", {}, h("span", {}, a), h("b", {}, b))));
    if (this.write) out.push(h("div", { className: "choice" }, h("label", { title: "Gilt nach dem Speichern. Preise ändern sich dabei nie" }, "Materialliste anpassen", h("select", { id: "sc-mode", onchange: (e: Event) => { this.mode = (e.target as HTMLSelectElement).value as "warn" | "auto"; this.host.save(); } }, h("option", { value: "warn", selected: this.mode === "warn" }, "erst fragen"), h("option", { value: "auto", selected: this.mode === "auto" }, "automatisch")))), this.alwaysAsk && h("p", { className: "muted" }, "Angebot verschickt oder Rechnung festgeschrieben: Vision fragt hier immer."));
    else out.push(h("p", { className: "muted" }, "Nur ansehen: Dir fehlt das Recht, Projekte zu ändern."));
    if (rows.length) {
      out.push(h("div", { className: "note", id: "sc-diff" }, `${rows.length === 1 ? "Ein Artikel weicht" : `${rows.length} Artikel weichen`} von der Materialliste ab.`, list("sc-rows", rows.map((r) => [r.name, `${r.from} → ${r.to}`])),
        ...rows.filter((r) => r.stuck).map((r) => h("p", {}, `${r.name}: ${r.stuck} davon ${r.stuck === 1 ? "steckt" : "stecken"} in einem Set, das lässt sich nur in StageCraft ändern.`)),
        this.write && changes.length > 0 && h("button", { className: "main", id: "sc-apply", disabled: this.busy, onclick: () => void this.apply() }, "In die Liste übernehmen")));
    } else if (!over.length) out.push(h("p", { className: "muted", id: "sc-same" }, "Plan und Materialliste stimmen überein."));
    if (this.lack) out.push(h("div", { className: "note over", id: "sc-lack" }, "Nicht übernommen, es gäbe einen Engpass:", list("sc-lacks", this.lack.shortages.map((s) => [name(s.articleId), `${s.shortage} fehlen`])), this.lack.canForce && h("button", { onclick: () => void this.apply(true) }, "Trotzdem übernehmen")));
    if (over.length) out.push(h("div", { className: "note over", id: "sc-over" }, "Zu viel im Plan, die Liste wurde gekürzt:", list("sc-overs", over.map(([id, c]) => [name(id), String(c.over)]))));
    if (lacks.length) out.push(h("div", { className: "note over", id: "sc-free" }, "Mehr gesetzt, als im Zeitraum frei ist:", list("sc-frees", lacks.map((s) => [s.name, `${s.placed} von ${s.free}`]))));
    if (open.length) out.push(h("div", { className: "note info", id: "sc-prices" }, `Preis offen bei ${open.length === 1 ? "einer Position" : `${open.length} Positionen`}. Der Projektpreis rechnet noch mit den alten Mengen.`, this.write && h("br"), this.write && h("button", { disabled: this.busy, onclick: () => void this.prices() }, this.sure ? "Wirklich übernehmen?" : "Preise übernehmen")));
    if (odd.length) out.push(h("details", { id: "sc-odd" }, h("summary", {}, `${odd.reduce((n, o) => n + o.count, 0)} Teile ohne Artikel in StageCraft`), h("p", { className: "muted" }, "Sie gehen nicht in die Materialliste. In StageCraft hilft es, den Artikel mit der Library zu verknüpfen."), list("sc-odds", odd.map((o) => [o.name, String(o.count)]))));
    return out;
  }
}

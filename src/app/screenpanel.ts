// Bedienung der LED-Wände: auswählen, Bild, Helligkeit und Farbe. Was zusammen eine Wand ist, rechnet core/screen.ts.
import { activeItems } from "../core/plan.ts";
import { FITS, play, SHOWS, SOURCES, walls, type Fit, type Media, type Play, type Show, type Wall } from "../core/screen.ts";
import { h, type Child } from "./dom.ts";
import { feeds } from "./feeds.ts";
import { bridgeHelp } from "./bridgehelp.ts";
import { canNdi } from "./ndi.ts";
import { slider, type Ctx } from "./lightpanel.ts";

const all = (c: Ctx) => walls(activeItems(c.plan()), c.plan().parts);
const size = (w: Wall) => `${w.size.map((x) => (x / 1000).toLocaleString("de")).join(" × ")} m`;
export function screenList(c: Ctx): Child[] {
  const list = all(c), sel = new Set(c.sel()); if (!list.length) return [];
  return [h("h2", {}, "LED-Wände ", h("small", {}, String(list.length))), h("div", { className: "chips" }, ...list.map((w) => { const ids = w.items.map((i) => i.id), on = ids.every((i) => sel.has(i)); return h("button", { className: on ? "on" : "", "aria-pressed": on, title: `${w.items.length} Module, ${w.px.join(" × ")} Bildpunkte`, onclick: (e: MouseEvent) => c.select(e.shiftKey || e.ctrlKey || e.metaKey ? [...new Set([...sel, ...ids])] : ids) }, size(w)); })),
    // Was nach dem Neuladen oder auf einem anderen Gerät fehlt, lässt sich gleich hier holen
    ...[...new Map(list.flatMap((w) => (w.play.media ? [[w.play.media.id, w.play.media] as const] : []))).values()].filter((m) => feeds.state(m) === "fehlt").map((m) => h("div", { className: "note" }, `${SOURCES[m.kind]}${m.kind === "fenster" ? "" : ` „${m.name}“`} fehlt, die Wand bleibt dunkel.`, h("br"), h("button", { onclick: () => resume(m, (n) => { if (n.id !== m.id) c.edit(() => { for (const i of c.plan().items) if (i.play?.media?.id === m.id) i.play = { ...i.play, media: n }; }); }) }, m.kind === "bild" || m.kind === "video" ? "Datei wählen" : "Wieder verbinden")))];
}
/** Datei wählen. Danach läuft `then` mit der neuen Quelle */
function choose(then: (m: Media) => void) {
  const i = h("input", { type: "file", id: "wall-file", accept: "image/*,video/*", hidden: true, onchange: async () => { const f = i.files?.[0]; i.remove(); const m = f && (await feeds.file(f)); if (m) then(m); }, oncancel: () => i.remove() }); document.body.append(i); i.click();
}
const then = (p: Promise<Media | null>, f: (m: Media) => void) => void p.then((m) => { if (m) f(m); });
/** Quelle wieder aufnehmen, die auf diesem Gerät oder nach dem Neuladen fehlt */
const resume = (m: Media, use: (m: Media) => void) => (m.kind === "kamera" ? then(feeds.camera("", m), use) : m.kind === "fenster" ? then(feeds.window(m), use) : m.kind === "ndi" ? use(feeds.ndi(m.name)) : choose(use));
/** Auswahl der NDI-Quellen im Netz, mit Hilfe, wenn der Vermittler oder die Laufzeit fehlt */
function network(use: (m: Media) => void): Child {
  const n = feeds.net.now; if (n.state === "aus") return null; const away = n.state === "weg", tools = h("a", { href: "https://ndi.video/tools/", target: "_blank", rel: "noreferrer" }, "ndi.video");
  return h("div", { id: "wall-ndi" }, h("h2", {}, "NDI® im Netz"), n.state === "sucht" ? h("p", { className: "muted" }, "Sucht den Vermittler …") : away ? h("p", { className: "muted" }, "Der Vermittler antwortet nicht. NDI braucht ihn in der Fassung ab v0.29.0.") : n.why === "laufzeit" ? h("p", { className: "muted" }, "Auf dem Rechner mit dem Vermittler fehlt NDI. Installiere dort die kostenlosen NDI Tools von ", tools, ".") : n.why ? h("p", { className: "note" }, n.why === "alt" ? "Der Vermittler läuft aus dem Quelltext mit einem zu alten Node. Nötig ist Version 26.1." : n.why) : n.sources.length ? h("ul", {}, ...n.sources.map((x) => h("li", {}, h("button", { className: "link", onclick: () => use(feeds.ndi(x)) }, x)))) : h("p", { className: "muted" }, "Noch keine Quelle gefunden. Sendet das Programm über NDI im selben Netz?"),
    n.why === "laufzeit" ? h("button", { onclick: () => feeds.net.again() }, "Noch einmal prüfen") : null, away ? bridgeHelp() : null, h("p", { className: "muted" }, "NDI® is a registered trademark of Vizrt NDI AB. ", h("a", { href: "https://ndi.video/", target: "_blank", rel: "noreferrer" }, "ndi.video")));
}
/** Eigener Inhalt: Datei, Kamera oder Capture-Karte, Fenster */
function source(c: Ctx, now: Media | undefined, fit: Fit | "", put: (p: Play) => void): Child[] {
  const use = (m: Media) => c.edit(() => put({ show: "eigen", media: m })), state = now && feeds.state(now), feed = now && feeds.get(now), stream = now?.kind === "kamera" || now?.kind === "fenster" || now?.kind === "ndi";
  return [h("h2", {}, "Eigener Inhalt"),
    h("div", { className: "row" }, h("button", { id: "wall-pick", title: "Bild oder Video von diesem Gerät", onclick: () => choose(use) }, "Datei"), feeds.canCamera ? h("button", { id: "wall-camera", title: "Kamera oder Capture-Karte", onclick: () => then(feeds.camera(), use) }, "Kamera") : null, feeds.canWindow ? h("button", { id: "wall-window", title: "Fenster, Tab oder Bildschirm, zum Beispiel die Ausgabe von Resolume", onclick: () => then(feeds.window(), use) }, "Fenster") : null, canNdi ? h("button", { id: "wall-net", "aria-pressed": feeds.net.now.state !== "aus", className: feeds.net.now.state !== "aus" ? "on" : "", title: "Video aus dem Netz über den Vermittler", onclick: () => (feeds.net.now.state === "aus" ? feeds.net.start() : feeds.net.stop()) }, "NDI") : null), network(use),
    feeds.trouble ? h("div", { className: "note", role: "alert" }, feeds.trouble) : null,
    now ? h("p", { className: "muted", id: "wall-source" }, `${SOURCES[now.kind]}${now.kind === "fenster" ? "" : ` „${now.name}“`}: ${state === "an" ? `${feed!.size.join(" × ")} Bildpunkte${feed!.held ? ", angehalten" : ""}` : state === "lädt" ? "wird geladen …" : stream ? "nicht verbunden" : "nicht auf diesem Gerät"}`) : null,
    now && state === "fehlt" ? h("button", { className: "main wide", id: "wall-resume", onclick: () => resume(now, use) }, stream ? "Wieder verbinden" : "Datei wählen") : null,
    now && (feed?.video || feed?.net) ? h("div", { className: "row" }, h("button", { id: "wall-hold", onclick: () => feeds.pause(now.id, !feed.held) }, feed.held ? "Weiter" : "Anhalten"), stream ? h("button", { onclick: () => feeds.stop(now.id) }, "Trennen") : h("button", { onclick: () => feeds.rewind(now.id) }, "Von vorn")) : null,
    now?.kind === "kamera" && state === "an" && feeds.cameras.length > 1 ? h("div", { className: "choice" }, h("label", {}, "Gerät", h("select", { id: "wall-device", onchange: (e: Event) => then(feeds.camera((e.target as HTMLSelectElement).value), use) }, ...feeds.cameras.map((d) => h("option", { value: d.id, selected: d.name === now.name }, d.name))))) : null,
    now ? h("div", { className: "choice" }, h("label", {}, "Einpassung", h("select", { id: "wall-fit", onchange: (e: Event) => c.edit(() => { const v = (e.target as HTMLSelectElement).value as Fit | ""; if (v) put({ fit: v, map: undefined }); }) }, !fit && h("option", { value: "", selected: true }, "Eigener Ausschnitt"), ...Object.entries(FITS).map(([k, n]) => h("option", { value: k, selected: k === fit }, n))))) : null,
    feeds.pool.length ? h("ul", { id: "wall-pool" }, ...feeds.pool.map((m) => h("li", {}, h("button", { className: "link", disabled: m.id === now?.id, onclick: () => use(m) }, m.name), h("button", { "aria-label": `${m.name} aus diesem Browser löschen`, title: "Aus diesem Browser löschen", onclick: () => void feeds.drop(m.id) }, "×")))) : null,
    h("p", { className: "muted" }, "Der Inhalt bleibt auf diesem Gerät, im Plan steht nur der Name. Videos laufen in Schleife und ohne Ton.")];
}
/** Einstellungen gelten immer für die ganze Wand, auch wenn nur ein Modul gewählt ist. `open` öffnet die eigene Ansicht, null: wir sind schon dort */
export function screenPanel(c: Ctx, open: ((id: string) => void) | null): Child[] {
  const sel = new Set(c.sel()), list = all(c).filter((w) => w.items.some((i) => sel.has(i.id))); if (!list.length) return [];
  const ids = new Set(list.flatMap((w) => w.items.map((i) => i.id))), parts = c.plan().parts, first = list[0].play, same = list.every((w) => w.play.show === first.show), tint = list[0].color, mine = list.flatMap((w) => w.items);
  const each = (f: (i: (typeof mine)[number]) => void) => { for (const i of c.plan().items) if (ids.has(i.id)) f(i); }, put = (p: Play) => each((i) => { i.play = { ...i.play, ...p }; });
  const kg = mine.reduce((s, i) => s + (parts[i.part].weightKg ?? 0), 0);
  return [...(open ? [h("h2", {}, list.length === 1 ? `LED-Wand ${size(list[0])}` : `${list.length} LED-Wände`),
    h("p", { className: "muted" }, `${mine.length} Module, ${list.map((w) => w.px.join(" × ")).join(" und ")} Bildpunkte, ${kg.toLocaleString("de", { maximumFractionDigits: 1 })} kg ohne Flugrahmen.`),
    list.length === 1 ? h("div", { className: "row" }, h("button", { className: "main", id: "wall-open", title: "Auch per Doppelklick", onclick: () => open(list[0].items[0].id) }, "LED-Wand bearbeiten")) : null] : [h("h2", {}, "Inhalt")]),
    h("div", { className: "choice" }, h("label", {}, "Bild", h("select", { id: "wall-show", onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value as Show; if (v) c.edit(() => put({ show: v })); } }, !same && h("option", { value: "", selected: true }, "verschieden"), ...Object.entries(SHOWS).filter(([k]) => k !== "eigen" || first.media || (same && first.show === "eigen")).map(([k, n]) => h("option", { value: k, selected: same && k === first.show }, n))))),
    slider(c, "Helligkeit", "%", first.dim, [0, 100, 1], play({}).dim, (v) => put({ dim: v })),
    same && first.show === "eigen" ? null : h("div", { className: "row" }, h("label", {}, h("input", { type: "color", "aria-label": "Farbe der Wand", value: tint ?? "#ff2f8f", oninput: (e: Event) => { const v = (e.target as HTMLInputElement).value; c.drag(() => each((i) => { i.color = v; })); }, onchange: () => c.commit() }), " Farbe"), tint ? h("button", { onclick: () => c.edit(() => each((i) => { delete i.color; })) }, "Bunt") : null),
    ...source(c, same && list.every((w) => w.play.media?.id === first.media?.id) ? first.media : undefined, first.map ? "" : first.fit ?? "voll", put),
    h("p", { className: "muted" }, "Zu sehen in der Live-Ansicht. Die Helligkeit ist für das Bild geschätzt.")];
}

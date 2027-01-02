// Seite des Vermittlers im Browser. Aussehen wie Vision: Farben kommen aus dem Block LOOK in src/style.css
const text = (s) => String(s).replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
const shell = (look, title, body) => `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><link rel="icon" href="data:,"><style>${look}
:root { color-scheme: light dark } * { box-sizing: border-box; margin: 0; padding: 0 } [hidden] { display: none !important }
body { background: var(--sc-bg); color: var(--sc-fg); font: 14px/1.45 var(--sc-family-sans); padding: 24px 16px }
main { max-width: 620px; margin: 0 auto; background: var(--sc-panel); border: 1px solid var(--sc-line); border-radius: var(--sc-radius-layer); padding: 20px 22px }
h1 { font-size: 22px; font-weight: 600 } h2 { font-size: 13px; font-weight: 600; margin: 20px 0 6px } .muted { color: var(--sc-muted); font-size: 13px }
button, input, select { font: inherit; color: inherit; background: var(--sc-panel); border: 1px solid var(--sc-line); border-radius: var(--sc-radius-control); padding: 5px 10px } input[type=checkbox] { width: 16px; height: 16px; flex: none }
button { cursor: pointer } button:hover { background: var(--sc-hover) } .main { display: inline-block; text-decoration: none; padding: 6px 12px; border-radius: var(--sc-radius-control); background: var(--sc-accent-solid); color: var(--sc-accent-solid-fg) } :focus-visible { outline: 2px solid var(--sc-accent); outline-offset: 1px }
.row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 8px } .row > input:not([type=checkbox]) { flex: 1; min-width: 180px } .row > span { flex: 1; overflow-wrap: anywhere }
dl { display: grid; grid-template-columns: auto 1fr; gap: 8px 16px; margin-top: 16px; padding: 12px 0; border: solid var(--sc-line); border-width: 1px 0 } dt { font-weight: 600 } dt::before { content: ""; display: inline-block; width: 9px; height: 9px; margin-right: 8px; border-radius: 50%; background: var(--sc-line-strong) } dt.on::before { background: var(--sc-ok) } dt.bad::before { background: var(--sc-bad) }
.ask { margin-top: 14px; padding: 10px 12px; border-radius: var(--sc-radius-control); background: var(--sc-warn-soft) } .wrong { color: var(--sc-bad) } details { margin-top: 20px } summary { cursor: pointer } pre { margin-top: 6px; font: 12px/1.5 var(--sc-family-mono); white-space: pre-wrap; overflow-wrap: anywhere }
label.row { cursor: pointer }
</style><main>${body}</main></html>`;

export const trouble = (look, port, e) => shell(look, "Vision-Vermittler", `<h1>Der Vermittler kann nicht starten</h1><p style="margin-top:12px">${e.code === "EADDRINUSE" ? `Der Anschluss ${text(port)} ist schon belegt. Meist läuft noch ein älterer Vermittler in einem Terminalfenster. Bitte dort beenden und dieses Programm noch einmal starten.` : text(e.message)}</p>`);

export const page = (look) => shell(look, "Vision-Vermittler", `
<h1>Vision-Vermittler</h1><p class="muted" id="head">Verbindet Vision im Browser mit dem Netzwerk.</p>
<dl><dt id="v">Vision</dt><dd id="vt"></dd><dt id="a">Art-Net</dt><dd id="at"></dd><dt id="s">sACN</dt><dd id="st"></dd><dt id="m">MVR</dt><dd id="mt"></dd><dt id="n">NDI®</dt><dd id="nt"></dd></dl>
<p class="muted" id="get" hidden style="margin-top:8px">Für Bilder über NDI die kostenlosen „NDI Tools“ von <a href="https://ndi.video/tools/" target="_blank" rel="noreferrer">ndi.video</a> auf diesem Rechner installieren.</p>
<div id="asks"></div>
<div class="row" style="margin-top:16px"><a class="main" href="https://vision.stagecraft.solutions" target="_blank" rel="noreferrer">Vision öffnen</a><button id="quit">Vermittler beenden</button></div>
<h2>Einstellungen</h2>
<label class="row"><input type="checkbox" id="auto"><span>Mit der Anmeldung am Rechner starten</span></label>
<label class="row"><span>Art-Net-Universum 0 heißt in Vision</span><select id="first"><option value="1">Universum 1</option><option value="0">Universum 0</option></select></label>
<h2>Weitere Adressen von Vision</h2><p class="muted">vision.stagecraft.solutions ist immer erlaubt. Läuft Vision im eigenen StageCraft, hier dessen Adresse eintragen.</p>
<div id="sites"></div><form class="row" id="add"><input id="site" placeholder="https://stagecraft.example" aria-label="Adresse" spellcheck="false"><button>Erlauben</button></form>
<p class="wrong" id="wrong" role="alert"></p>
<p class="muted" style="margin-top:16px">NDI® is a registered trademark of Vizrt NDI AB. <a href="https://ndi.video/" target="_blank" rel="noreferrer">ndi.video</a></p>
<details><summary>Protokoll</summary><pre id="log"></pre></details>
<script>
const $ = (id) => document.getElementById(id), el = (tag, text, more) => Object.assign(document.createElement(tag), { textContent: text }, more); let over = false, drawn = "";
const say = (id, on, text) => { $(id).className = on; $(id + "t").textContent = text; };
const list = (u) => u.slice(0, 12).join(", ") + (u.length > 12 ? " …" : "");
const line = (id, h, now) => say(id, h.error ? "bad" : now - h.at < 5000 ? "on" : "", h.error || (h.at ? (now - h.at < 5000 ? "Empfängt von " : "Zuletzt von ") + h.from + ", Universum " + list(h.universes) + (now - h.at < 5000 ? "" : ", vor " + Math.round((now - h.at) / 1000) + " s") : "Bereit, es kommt noch nichts an"));
function draw(s) {
  $("head").textContent = "Verbindet Vision im Browser mit dem Netzwerk." + (s.version ? " Version " + s.version : "");
  say("v", s.clients ? "on" : "", s.clients ? "Verbunden" + (s.clients > 1 ? " (" + s.clients + " Fenster)" : "") : "Nicht verbunden. In Vision unter „DMX-Eingang“ auf „Verbinden“ klicken");
  line("a", s.artnet, s.now); line("s", s.sacn, s.now); const m = s.mvr, on = m && (m.group || m.url); say("m", on ? "on" : m ? "" : "bad", !m ? "Nicht verfügbar" : on ? (m.url ? "Dienst " + m.url : "Gruppe " + m.group) + ", andere Stationen: " + m.stations : "Bereit. In Vision unter „Dateien“, „MVR im Netzwerk“ beitreten");
  const n = s.ndi, gets = n && n.receiving.length, lacks = n && n.why === "laufzeit"; $("get").hidden = !lacks; say("n", gets ? "on" : n && (!n.why || lacks) ? "" : "bad", !n ? "Nicht verfügbar" : gets ? "Empfängt " + n.receiving.join(", ") : lacks ? "NDI ist auf diesem Rechner nicht installiert" : n.why === "alt" ? "Dafür ist Node ab Version 26.1 nötig" : n.why || (n.sources ? "Quellen im Netz: " + n.sources : "Bereit. In Vision an der LED-Wand unter „NDI“ wählen"));
  if (document.activeElement !== $("first")) $("first").value = s.artnetStart; $("auto").checked = s.autostart; $("log").textContent = s.lines.map((l) => new Date(l.at).toLocaleTimeString("de") + "  " + l.text).join("\\n");
  const k = JSON.stringify([s.refused, s.origins]); if (k === drawn) return; drawn = k;   // sonst verliert ein Knopf beim Neuzeichnen den Fokus
  $("asks").replaceChildren(...s.refused.map((o) => { const d = el("div", "", { className: "ask" }), r = el("div", "", { className: "row" }); d.append(el("div", o + " möchte sich verbinden. Nur erlauben, wenn dort dein Vision läuft."), r); r.append(el("button", "Erlauben", { onclick: () => set({ allow: o }) }), el("button", "Ablehnen", { onclick: () => set({ dismiss: o }) })); return d; }));
  $("sites").replaceChildren(...s.origins.map((o) => { const r = el("div", "", { className: "row" }); r.append(el("span", o), el("button", "Entfernen", { onclick: () => set({ forget: o }) })); return r; }));
}
async function set(m) { const r = await fetch("/set", { method: "POST", body: JSON.stringify(m) }).catch(() => null), s = r && await r.json(); $("wrong").textContent = !r ? "Der Vermittler antwortet nicht." : r.ok ? "" : s.error; if (r && r.ok) draw(s); else tick(); return r && r.ok; }
async function tick() { if (over) return; try { draw(await (await fetch("/status")).json()); $("quit").disabled = false; } catch { for (const k of ["v", "a", "s", "m", "n"]) say(k, "", "–"); $("head").textContent = "Der Vermittler läuft nicht mehr. Zum Weiterarbeiten das Programm neu starten."; } }
$("auto").onchange = (e) => set({ autostart: e.target.checked }); $("first").onchange = (e) => { set({ artnetStart: +e.target.value }); e.target.blur(); };
$("add").onsubmit = async (e) => { e.preventDefault(); if (await set({ allow: $("site").value.trim().replace(/\\/$/, "") })) $("site").value = ""; };
$("quit").onclick = async () => { await fetch("/quit", { method: "POST" }).catch(() => {}); over = true; for (const k of ["v", "a", "s", "m", "n"]) say(k, "", "–"); $("head").textContent = "Beendet. Dieses Fenster kann geschlossen werden."; $("quit").disabled = true; };
tick(); setInterval(tick, 1000);
</script>`);

// Nur das Live-Bild: zeigt den Plan des Editors, neben ihm oder in einem eigenen Fenster. Auswahl und Zielpunkte gehen zurück an den Editor.
import { fromBase64 } from "./own.ts";
import { feeds } from "./feeds.ts";
import { Gdtfs } from "../core/gdtfs.ts";
import { Library } from "./library.ts";
import type { ToEditor, ToMirror } from "./link.ts";
import { Viewer } from "./viewer.ts";

const host = document.getElementById("stage")!, hint = document.getElementById("hint")!, ch = new BroadcastChannel(`vision-live-${new URLSearchParams(location.search).get("livebild")}`), files = new Map<string, string>(), lib = new Library(), gdtfs = new Gdtfs((k) => files.get(k));
document.body.className = "only-live"; document.title = "Vision Live-Bild"; document.getElementById("bar")!.remove(); hint.textContent = "Wartet auf den Editor …";
feeds.lender = () => ((window.opener ?? window.parent) as Window).visionFeeds;   // Kamera und Fenster gehören dem Editor
const post = (m: ToEditor) => ch.postMessage(m), none = () => {};
const viewer = new Viewer(host, { modelUrl: (f) => lib.modelUrl(f), viewUrl: (id) => lib.viewUrl(id), drawUrl: () => lib.drawUrl, connectors: () => lib.connectors(), forms: () => lib.forms(), ownData: (k) => { if (k.includes("#")) return gdtfs.glb(k)?.buffer ?? null; const d = files.get(k); return d ? fromBase64(d) : null; }, image: (f, n) => gdtfs.image(f, n) },
  { select: (ids) => post({ to: "editor", sel: ids }), move: none, hint: (t) => { hint.textContent = t; }, aim: (aim, done) => post({ to: "editor", aim, done }), open: () => true, room: none, menu: none });
let id = "";
ch.onmessage = (e: MessageEvent<ToMirror | ToEditor>) => {
  const m = e.data; if (m.to !== "bild") return; if ("bye" in m) { hint.textContent = "Der Editor ist geschlossen. Das Bild zeigt den letzten Stand."; return; }
  if ("dmx" in m) { if (id) viewer.drive(m.dmx); return; }
  for (const [k, v] of Object.entries(m.files ?? {})) files.set(k, v);
  viewer.hidden = new Set(m.hidden); viewer.veiled = new Set(m.veiled); viewer.inside = m.inside; hint.textContent = ""; viewer.show(m.plan, m.sel);
  if (id !== m.plan.id) { const first = !id; id = m.plan.id; if (first) { if (!Viewer.live(viewer)) { hint.textContent = "Diese Grafikkarte oder dieser Browser kann die Live-Ansicht nicht zeichnen."; return; } viewer.setView("live"); } else viewer.start(); }
};
await lib.load(); post({ to: "editor", hello: true });

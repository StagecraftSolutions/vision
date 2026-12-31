import { Quaternion, Vector3 } from "three";
import { activeItems, changedParts, emptyPlan, extent, LAYERS, materials, newId, readPlan, type Item, type Part, type Plan, type Vec3 } from "../core/plan.ts";
import { examplePlan } from "../core/example.ts";
import { feet } from "../core/feet.ts";
import { LOOK } from "../core/light.ts";
import { hitchOf } from "../core/joints.ts";
import { attach, follow, moved, type Pose } from "../core/snap.ts";
import { $, h, type Child } from "./dom.ts";
import { lampList, lampPanel, lookBar, type Ctx } from "./lightpanel.ts";
import { Library } from "./library.ts";
import { icon, Picker } from "./picker.ts";
import { ROADMAP } from "./roadmap.ts";
import { Conflict, fileName, meta, Store } from "./store.ts";
import { Viewer, type View } from "./viewer.ts";

const store = new Store(), lib = new Library();
let plan: Plan = emptyPlan(), sel: string[] = [], deckHeight = 800, conflict: Plan | null = null, storageError = "";
let undo: string[] = [], redo: string[] = [];

const viewer = new Viewer($("stage"), lib, {
  select(ids) { sel = ids; show(); },
  move(poses) { edit(() => { for (const i of plan.items) Object.assign(i, poses.get(i.id) ?? {}); }); },
  hint(t) { $("hint").textContent = t; },
  aim(points, done) { drag(() => { for (const i of plan.items) { const a = points.get(i.id); if (a) i.aim = a; } }); if (done) commit(); },
});

// ---------- Ändern, Rückgängig, Speichern ----------
const state = () => JSON.stringify({ name: plan.name, room: plan.room, items: plan.items, parts: plan.parts, choices: plan.choices, notes: plan.notes, look: plan.look });
let timer = 0, last = "";
function edit(f: () => void) {
  const before = dragged || state(); dragged = ""; f();
  const used = new Set(plan.items.map((i) => i.part));
  plan.parts = Object.fromEntries(Object.entries(plan.parts).filter(([k]) => used.has(k)));
  if (state() === before) { show(); return; }
  undo.push(before); if (undo.length > 100) undo.shift(); redo = []; touch(); show();
}
function touch() { plan.updated = new Date().toISOString(); $("saved").textContent = "Speichert …"; clearTimeout(timer); timer = window.setTimeout(() => void save(), 500); }
async function save(force = false) {
  clearTimeout(timer);
  const now = state();
  if (now === last && !force) return;
  const p = structuredClone(plan);
  try { await store.save(p, force); last = now; conflict = null; storageError = ""; }
  catch (e) { if (e instanceof Conflict) conflict = e.theirs; else { storageError = store.dir && store.ready ? "Der Ordner ist nicht erreichbar. Bitte unter „Pläne“ neu verbinden." : "Speichern im Browser ist nicht möglich. Bitte den Plan unter „Pläne“ herunterladen."; if (store.ready) { store.ready = false; await store.save(p).then(() => { last = now; }, () => {}); } } }
  void meta.set("current", p.id).catch(() => {}); savedText(); right();
}
function savedText() { $("saved").textContent = conflict || storageError ? "Nicht gespeichert" : store.ready ? `Gespeichert in ${store.dir!.name}` : "Im Browser gespeichert"; }
/** Ziehen an einem Regler: jede Bewegung ist sofort im Bild, Rückgängig nimmt sie als einen Schritt zurück */
let dragged = "";
function drag(f: () => void) { dragged ||= state(); f(); viewer.relight(); }
function commit() { if (dragged && dragged !== state()) { undo.push(dragged); if (undo.length > 100) undo.shift(); redo = []; touch(); } dragged = ""; show(); }
function step(from: string[], to: string[]) { if (dragged) commit(); const s = from.pop(); if (!s) return; to.push(state()); delete plan.look; Object.assign(plan, JSON.parse(s)); touch(); show(); bar(); }
function openPlan(p: Plan) { plan = structuredClone(p); sel = []; undo = []; redo = []; last = state(); conflict = null; dragged = ""; void meta.set("current", p.id).catch(() => {}); show(); viewer.start(); bar(); savedText(); }

// ---------- Handgriffe ----------
/** Setzt Teile in den Plan: an das ausgewählte Teil oder das zuletzt gesetzte, sonst frei daneben */
function add(list: { part: Part; count: number }[]) {
  const at = sel.length === 1 ? sel[0] : "", made: string[] = [];
  edit(() => {
    for (const { part, count } of list) {
      plan.parts[part.id] ??= structuredClone(part);
      for (let n = 0; n < count; n++) { const item = place(part, [made.at(-1), at]); plan.items.push(item); made.push(item.id); }
    }
    sel = made;
  });
  if (made.length > 1) say(`${made.length} Teile hinzugefügt`);
}
function place(part: Part, near: (string | undefined)[]): Item {
  const item: Item = { id: newId(), part: part.id, pos: [0, 0, 0], rot: [0, 0, 0, 1] };
  for (const id of near) { const at = plan.items.find((i) => i.id === id), pose = at && attach(item, at, activeItems(plan), plan.parts); if (pose) return Object.assign(item, pose); }
  // frei stehend neben dem, was schon da ist
  const reach = (i: Item, k: 0 | 2) => { const p = plan.parts[i.part].size, side = Math.abs(i.rot[1]) > 0.38 && Math.abs(i.rot[1]) < 0.93 ? 2 - k : k; return (p[side] + part.size[k]) / 2 - 1; };
  const c = viewer.center(), busy = (x: number) => activeItems(plan).some((i) => Math.abs(i.pos[0] - x) < reach(i, 0) && Math.abs(i.pos[2] - z) < reach(i, 2)), z = Math.round(c[2] / 500) * 500;
  let x = Math.round(c[0] / 500) * 500; while (busy(x)) x += 500;
  // Lampen starten über der Bühne, damit man sie an eine Traverse ziehen kann
  item.pos = [x, part.origin === "top" ? deckHeight : part.clamp ? 2500 : -extent(part).min[1], z];
  return item;
}
let said = 0;
/** Kurze Meldung über der Zeichenfläche */
function say(t: string) { $("hint").textContent = t; clearTimeout(said); said = window.setTimeout(() => { if ($("hint").textContent === t) $("hint").textContent = ""; }, 3000); }
const chosen = () => activeItems(plan).filter((i) => sel.includes(i.id));
function apply(poses: Map<string, Pose>) { edit(() => { for (const i of plan.items) Object.assign(i, poses.get(i.id) ?? {}); }); }
function rotate(axis: Vector3, deg: number) {
  const items = chosen(); if (!items.length) return;
  const c = items.reduce((s, i) => s.add(new Vector3(...i.pos)), new Vector3()).divideScalar(items.length);
  apply(moved(items, Viewer.turn(axis, deg), c, c));
}
function shift(d: Vec3) { const c = new Vector3(), items = chosen(); if (items.length) apply(moved(items, new Quaternion(), c, new Vector3(...d))); }
/** Ändert Stellung oder Anschlagart eines Teils. Was daran hängt, geht mit */
function restance(item: Item, change: Pick<Item, "joints" | "hitch">) {
  const before = structuredClone(item), after = { ...item, ...change }, poses = follow(before, after, activeItems(plan), plan.parts);
  Object.assign(item, change); for (const i of plan.items) Object.assign(i, poses.get(i.id) ?? {});
}
function stance(one: Item, part: Part): Child[] {
  const out: Child[] = [], hitch = hitchOf(part, one);
  if (hitch) {
    const load = hitch.docks.find((d) => d.axis[1] < 0);
    out.push(h("div", { className: "choice" }, h("label", {}, "Anschlagart", h("select", { id: "hitch", onchange: (e: Event) => { const id = (e.target as HTMLSelectElement).value; edit(() => restance(one, { hitch: id })); } }, ...part.hitches!.map((x) => h("option", { value: x.id, selected: x === hitch }, x.name))))),
      h("p", { className: "muted" }, `${load ? `Last ${(-load.origin[1]).toLocaleString("de")} mm unter ${hitch.clamps.length ? "der Rohrmitte" : "dem Haken"}` : ""}${hitch.loadKg ? `, Traglast laut Hersteller ${hitch.loadKg.toLocaleString("de")} kg` : ""}. Angehängtes geht beim Wechsel mit.`));
  }
  for (const j of part.motion ?? []) {
    const zero = j.zero ?? 0, unit = j.type === "slide" ? " mm" : "°", now = (one.joints?.[j.id] ?? 0) + zero, text = h("output", {}, `${mm(now)}${unit}`);
    const input = h("input", { type: "range", min: String(j.min + zero), max: String(j.max + zero), step: String(j.step ?? 1), value: String(now), "data-joint": j.id, "aria-label": j.name });
    input.oninput = () => { text.textContent = `${mm(+input.value)}${unit}`; drag(() => restance(one, { joints: { ...one.joints, [j.id]: +input.value - zero } })); viewer.repose(); };
    input.onchange = () => commit();
    out.push(h("label", {}, j.name, input, text));
  }
  return out;
}
function remove() { edit(() => { plan.items = plan.items.filter((i) => !sel.includes(i.id)); sel = []; }); }
function duplicate() { const copy = chosen().map((i) => ({ ...structuredClone(i), id: newId(), pos: [i.pos[0] + 500, i.pos[1], i.pos[2] + 500] as Vec3 })); if (copy.length) edit(() => { plan.items.push(...copy); sel = copy.map((i) => i.id); }); }

// ---------- Oberfläche ----------
const VIEWS: [View, string][] = [["3d", "3D"], ["oben", "Oben"], ["vorn", "Vorn"], ["seite", "Seite"]];
function tabs() {
  $("views").replaceChildren(...VIEWS.map(([v, n], i) => h("button", { className: viewer.view === v ? "on" : "", title: `${n} (Taste ${i + 1})`, "aria-pressed": viewer.view === v, onclick: () => setView(v) }, n)),
    h("button", { disabled: true, title: "Kommt mit Etappe 3: Lampen und Patch" }, "Patch"));
  const on = viewer.view === "live"; $("live").className = on ? "main" : ""; $("live").setAttribute("aria-pressed", String(on)); $("live").textContent = on ? "Live-Ansicht beenden" : "Live-Ansicht";
}
let before: View = "3d";
function setView(v: View) {
  if (v === "live" && viewer.view !== "live") {
    if (!Viewer.live(viewer)) { frame("Live-Ansicht", h("p", { className: "note" }, "Diese Grafikkarte oder dieser Browser kann die Live-Ansicht nicht zeichnen. Nötig ist WebGL 2 mit Gleitkomma-Bildern.")); return; }
    before = viewer.view;
  }
  if (dragged) commit(); viewer.setView(v); tabs(); bar(); show();
}
const ctx: Ctx = { plan: () => plan, sel: () => sel, select: (ids) => { sel = ids; show(); }, viewer, edit, drag, commit };

const picker = new Picker($<HTMLDialogElement>("picker"), lib, viewer, { add, hint() {
  const one = sel.length === 1 && plan.items.find((i) => i.id === sel[0]);
  return one ? `Passende Teile rasten an „${plan.parts[one.part].name}“ ein.` : "Mehrere Teile auf einmal wählen, die Menge steht rechts in der Zeile.";
} });
/** Kurzwege in die Ordner, mit denen eine Bühne meistens anfängt */
const AREAS = [["buehne", "buehne", "Bühne"], ["rigging/traversen", "rigging", "Traversen"], ["licht", "licht", "Licht"], ["audio", "audio", "Ton"]] as const;
function left() {
  if (viewer.view === "live") { $("left").replaceChildren(...lampList(ctx).filter((c): c is Node => c instanceof Node)); return; }
  const text = { laden: "Library wird geladen …", aktuell: `Library-Stand ${lib.commit}${lib.date ? ` vom ${new Date(lib.date).toLocaleDateString("de")}` : ""}`, gemerkt: `Library nicht erreichbar, gemerkter Stand ${lib.commit}`, fehlt: "Library nicht erreichbar. Beispielteile gehen trotzdem." }[lib.state];
  const used = materials(plan).flatMap((g) => g.rows).reduce((m, r) => m.set(r.part.id, { part: r.part, count: (m.get(r.part.id)?.count ?? 0) + r.count }), new Map<string, { part: Part; count: number }>());
  $("left").replaceChildren(h("button", { className: "main wide", title: "Taste A", onclick: () => picker.show() }, icon("plus", 16, 2), "Teil hinzufügen"),
    h("div", { className: "areas" }, ...AREAS.map(([id, sign, name]) => h("button", { onclick: () => picker.show(id) }, icon(sign), name))),
    ...(updates() ?? []),
    h("h2", {}, "Schon im Plan"), used.size ? h("p", { className: "muted" }, "Klick setzt noch eins dazu, an das ausgewählte Teil, wenn es passt.") : h("p", { className: "muted" }, "Noch nichts. Fang mit Podesten oder Traversen an."),
    ...[...used.values()].map(({ part, count }) => h("button", { className: "part", title: "Noch eins in den Plan setzen", onclick: () => add([{ part, count: 1 }]) }, h("span", {}, part.name), h("small", {}, count))),
    h("p", { className: "muted" }, text), h("div", { className: "row" }, h("button", { onclick: () => void refresh() }, "Library prüfen")));
}
/** Hinweis, wenn verwendete Teile in der Library geändert wurden */
function updates(): HTMLElement[] | null {
  const c = changedParts(plan, lib.parts);
  if (!c.length) return null;
  const take = (ps: Part[]) => edit(() => { for (const p of ps) plan.parts[p.id] = structuredClone(p); });
  return [h("div", { className: "note", id: "updates" }, `${c.length === 1 ? "Ein Teil wurde" : `${c.length} Teile wurden`} in der Library aktualisiert.`,
    ...c.map((x) => h("div", {}, h("b", {}, x.now.name), `: ${x.fields.join(", ")}${x.fields.includes("Maße") ? ` (${x.old.size.join(" × ")} → ${x.now.size.join(" × ")} mm)` : ""}`, c.length > 1 && h("div", {}, h("button", { onclick: () => take([x.now]) }, "Nur dieses")))),
    h("button", { className: "main", onclick: () => take(c.map((x) => x.now)) }, c.length > 1 ? "Alle übernehmen" : "Übernehmen"))];
}
async function refresh() { lib.state = "laden"; left(); await lib.load(); left(); picker.refresh(); }

const mm = (v: number) => Math.round(v * 10) / 10;
function num(label: string, value: number, set: (v: number) => void, step = 10) {
  return h("label", {}, label, h("input", { type: "number", value: String(mm(value)), step: String(step), onchange: (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber; if (Number.isFinite(v)) set(v); else show(); } }));
}
function right() {
  const items = chosen(), out: Child[] = [];
  if (conflict) out.push(h("div", { className: "note" }, "Im Ordner liegt eine andere, neuere Fassung dieses Plans.", h("br"), h("button", { onclick: async () => { const t = conflict!; await store.sync(); openPlan(t); } }, "Fassung aus dem Ordner laden"), h("button", { onclick: () => void save(true) }, "Mit meiner überschreiben")));
  if (storageError) out.push(h("div", { className: "note" }, storageError));
  for (const c of plan.choices ?? []) out.push(h("div", { className: "choice" }, h("label", {}, c.name, h("select", { "data-choice": c.id, onchange: (e: Event) => { const v = +(e.target as HTMLSelectElement).value; edit(() => { plan.choices!.find((x) => x.id === c.id)!.active = v; }); } }, ...c.options.map((o, i) => h("option", { value: String(i), selected: i === c.active }, o))))));
  if (viewer.view === "live") {
    const l = lampPanel(ctx); out.push(...(l.length ? l : [h("h2", {}, "Lampe auswählen"), h("p", { className: "muted" }, "Links in der Liste oder direkt im Bild anklicken, Umschalt wählt dazu. Danach lassen sich Helligkeit, Richtung, Farbe, Gobo und mehr einstellen.")]));
    $("right").replaceChildren(...out.filter((c): c is Node => c instanceof Node)); return;
  }
  if (items.length) {
    const one = items.length === 1 ? items[0] : null, p = one && plan.parts[one.part], decks = items.every((i) => plan.parts[i.part].origin === "top");
    out.push(h("h2", {}, one ? p!.name : `${items.length} Teile ausgewählt`));
    if (p) out.push(h("p", { className: "muted" }, `${p.size.join(" × ")} mm${p.weightKg ? `, ${p.weightKg.toLocaleString("de")} kg` : ""}${p.info ? `. ${p.info}` : p.source === "beispiel" ? ", Beispielmaße" : ""}`));
    if (one) out.push(h("p", { className: "muted" }, "Lage in mm"), h("div", { className: "grid3" }, ...(["Links/rechts", decks ? "Bühnenhöhe" : "Höhe", "Vorn/hinten"] as const).map((l, k) => num(l, one.pos[k], (v) => { if (k === 1 && decks) deckHeight = v; const d: Vec3 = [0, 0, 0]; d[k] = v - one.pos[k]; shift(d); }))));
    else if (decks) out.push(h("div", { className: "grid3" }, num("Bühnenhöhe mm", items[0].pos[1], (v) => { deckHeight = v; apply(new Map(items.map((i) => [i.id, { pos: [i.pos[0], v, i.pos[2]], rot: i.rot }]))); }))); 
    if (one) out.push(...stance(one, p!));
    out.push(...lampPanel(ctx));
    const truss = items.filter((i) => { const p = plan.parts[i.part]; return p.docks.some((k) => k.system.startsWith("truss-")) || /gelaender|eckaussteifung/.test(p.id); });
    if (truss.length) out.push(h("div", { className: "row" }, h("label", {}, h("input", { type: "checkbox", checked: truss.every((i) => i.finish === "schwarz"), onchange: (e: Event) => { const on = (e.target as HTMLInputElement).checked; edit(() => { for (const i of plan.items) if (truss.includes(i)) { if (on) i.finish = "schwarz"; else delete i.finish; } }); } }), "In Schwarz")));
    out.push(h("div", { className: "row" }, h("button", { title: "Taste R dreht passend zur Ansicht, mit Umschalt um 15°", onclick: () => rotate(new Vector3(0, 1, 0), 90) }, "Drehen"), !decks && h("button", { onclick: () => rotate(new Vector3(0, 0, 1), 90) }, "Aufstellen"), !decks && h("button", { onclick: () => rotate(new Vector3(1, 0, 0), 90) }, "Kippen"), h("button", { title: "Taste D", onclick: duplicate }, "Kopieren"), h("button", { title: "Entf", onclick: remove }, "Löschen")));
  } else out.push(h("h2", {}, "Raum"), h("div", { className: "grid3" }, ...([["Breite m", "width"], ["Tiefe m", "depth"], ["Höhe m", "height"]] as const).map(([l, k]) => num(l, plan.room[k] / 1000, (v) => { if (v >= 1 && v <= 500) edit(() => { plan.room[k] = v * 1000; }); else show(); }, 0.5))),
    h("p", { className: "muted" }, "Teil anklicken zum Bearbeiten, Doppelklick wählt alles Verbundene, Umschalt wählt dazu."));
  const mats = materials(plan);
  const stand = feet(activeItems(plan), plan.parts), heights = new Map<number, number>();
  for (const f of stand) heights.set(f.height, (heights.get(f.height) ?? 0) + 1);
  // Wie viele Podeste 4, 2 oder 1 Fuß bekommen
  const per = new Map<string, number>(), split = new Map<number, number>();
  for (const f of stand) per.set(f.item, (per.get(f.item) ?? 0) + 1);
  for (const n of per.values()) split.set(n, (split.get(n) ?? 0) + 1);
  const rule = [...split].sort((a, b) => b[0] - a[0]).map(([n, c]) => `${c} × ${n}`).join(", ");
  let kg = 0, open = 0; for (const g of mats) for (const r of g.rows) if (r.part.weightKg) kg += r.part.weightKg * r.count; else open += r.count;
  out.push(h("h2", {}, "Material ", h("small", {}, `${activeItems(plan).length} Teile`)));
  for (const g of mats) out.push(h("h2", {}, h("label", {}, h("input", { type: "checkbox", checked: !viewer.hidden.has(g.layer), title: "Ebene zeigen", onchange: (e: Event) => { if ((e.target as HTMLInputElement).checked) viewer.hidden.delete(g.layer); else viewer.hidden.add(g.layer); show(); } }), LAYERS[g.layer])), h("ul", {}, ...g.rows.map((r) => h("li", {}, h("span", {}, r.part.name, r.finish ? `, ${r.finish}` : ""), h("b", {}, r.count))),
    ...(g.layer === "buehne" ? [...heights].sort((a, b) => a[0] - b[0]).map(([mm, n]) => h("li", {}, h("span", {}, `Füße für ${(mm / 10).toLocaleString("de")} cm, berechnet`), h("b", {}, n))) : []), ...(g.layer === "buehne" && per.size > 1 ? [h("li", { title: "Podeste mal Füße je Podest, Regel 4-2-2-1: hinten rechts beginnen" }, h("span", { className: "muted" }, `Füße je Podest: ${rule}`))] : [])));
  if (kg) out.push(h("p", { className: "muted" }, `Gewicht ${kg.toLocaleString("de", { maximumFractionDigits: 1 })} kg${open ? `, ohne ${open} Teile ohne Gewichtsangabe` : ""}${stand.length ? ", ohne Füße" : ""}`));
  for (const n of plan.notes ?? []) out.push(h("p", { className: "note info" }, n));
  $("right").replaceChildren(...out.filter((c): c is Node => c instanceof Node));
}
function show() {
  const have = new Set(plan.items.map((i) => i.id)); sel = sel.filter((s) => have.has(s));
  viewer.show(plan, sel); left(); right();
  if (document.activeElement !== $("name")) $<HTMLInputElement>("name").value = plan.name;
  $<HTMLButtonElement>("undo").disabled = !undo.length; $<HTMLButtonElement>("redo").disabled = !redo.length;
}
function bar() {
  if (viewer.view === "live") { $("bar").replaceChildren(...lookBar(ctx, (t) => { $("hint").textContent = t; }).filter((c): c is Node => c instanceof Node)); return; }
  const saved = Number(localStorage.getItem("vision.light") ?? 80), light = h("input", { type: "range", min: "0", max: "100", value: String(saved), title: "Umgebungslicht, Doppelklick setzt zurück" });
  const set = (v: number) => { light.value = String(v); viewer.light(v); try { localStorage.setItem("vision.light", String(v)); } catch { /* gilt bis zum Neuladen */ } };
  light.oninput = () => set(+light.value); light.ondblclick = () => set(80); viewer.light(saved);
  $("bar").replaceChildren(h("label", {}, h("input", { type: "checkbox", checked: viewer.snap, onchange: (e: Event) => { viewer.snap = (e.target as HTMLInputElement).checked; } }), "Einrasten"),
    h("label", {}, "Raster", h("select", { onchange: (e: Event) => { viewer.grid = +(e.target as HTMLSelectElement).value; } }, ...[[0, "aus"], [10, "1 cm"], [100, "10 cm"], [500, "50 cm"]].map(([v, t]) => h("option", { value: String(v), selected: v === viewer.grid }, t)))),
    h("label", {}, h("input", { type: "checkbox", checked: viewer.beams, onchange: (e: Event) => { viewer.beams = (e.target as HTMLInputElement).checked; show(); } }), "Lichtkegel"), h("label", {}, "Licht", light), h("button", { className: "main", title: "Taste F", onclick: () => viewer.fit() }, "Alles zeigen"));
}

// ---------- Fenster ----------
const dialog = $<HTMLDialogElement>("dialog");
const frame = (title: string, ...kids: Child[]) => { dialog.replaceChildren(h("header", {}, h("h1", {}, title), h("button", { onclick: () => dialog.close() }, "Schließen")), ...kids.filter((c): c is Node => c instanceof Node)); if (!dialog.open) dialog.showModal(); };
function roadmap() {
  frame("Fahrplan", h("p", { className: "muted" }, "Alle vier Bereiche wachsen nebeneinander. Jeder Stand ist benutzbar."), h("div", { className: "road" }, ...ROADMAP.map((r, i) => h("section", {}, h("h2", {}, `${i + 1}. ${r.title}`), h("ul", {}, ...r.items.map(([s, t]) => h("li", {}, h("span", {}, t), h("span", { className: `tag ${s}` }, s === "jetzt" ? "als Nächstes" : s))))))));
}
const TEMPLATES = [["buehne_m", "Bühne M, 7 × 5 m"], ["buehne_l", "Bühne L, 9 × 7 m"]] as const;
/** Vorlage, mit der Vision beim ersten Öffnen beginnt */
const START = "buehne_l";
const untouched = (p: Plan) => { const e = examplePlan(), bare = (x: Plan) => JSON.stringify([x.name, x.room, Object.keys(x.parts).sort(), x.items.map((i) => [i.part, i.pos, i.rot])]); return bare(p) === bare(e); };
/** Öffnet eine Vorlage als eigenen Plan, die Vorlage selbst bleibt unverändert */
async function template(file: string) {
  const r = await fetch(`/vorlagen/${file}.json`).catch(() => null);
  if (!r?.ok) throw new Error("Die Vorlage ist nicht erreichbar.");
  const p = readPlan(await r.text()); p.id = newId();
  openPlan(p); last = ""; touch();
}
async function plans(message = "") {
  await save().catch(() => {});
  const all = await store.all().catch(() => []);
  const run = (f: () => Promise<unknown>) => async () => { try { await f(); await plans(); } catch (e) { if ((e as Error).name !== "AbortError") await plans(e instanceof Conflict ? "Im Ordner liegt eine neuere Fassung, siehe rechts." : (e as Error).message); } savedText(); };
  const fromTemplate = (f: string) => async () => { try { await template(f); dialog.close(); } catch (e) { await plans((e as Error).message); } };
  const sync = async () => { const t = (await store.sync()).find((p) => p.id === plan.id); if (t) openPlan(t); storageError = ""; };
  const folder = !store.canPick ? h("p", { className: "note info" }, "Ein lokaler Ordner geht in Chrome und Edge über https oder localhost. Hier bleiben die Pläne im Browser, als Datei geht es über Herunterladen und Öffnen.")
    : h("div", {}, h("p", {}, store.dir ? store.ready ? `Alle Pläne liegen als Dateien im Ordner „${store.dir.name}“.` : `Der Ordner „${store.dir.name}“ muss nach dem Neustart wieder verbunden werden.` : "Wähle einen Ordner, dann liegt jeder Plan dort als eigene Datei."),
      h("div", { className: "row" }, store.dir && !store.ready && h("button", { className: "main", onclick: run(async () => { if (await store.connect(true)) await sync(); }) }, "Verbinden"), h("button", { className: store.dir ? "" : "main", onclick: run(async () => { await store.pick(); await sync(); }) }, store.dir ? "Anderen Ordner wählen" : "Ordner wählen"), store.ready && h("button", { onclick: run(sync) }, "Neu einlesen"), store.dir && h("button", { onclick: run(() => store.unlink()) }, "Trennen")));
  const file = h("input", { type: "file", accept: ".json", hidden: true, onchange: run(async () => { const f = file.files?.[0]; if (f) { const p = readPlan(await f.text()); if (await store.get(p.id)) { p.id = newId(); p.name += " (geöffnet)"; } openPlan(p); touch(); last = ""; await save(); } }) });
  frame("Pläne", message ? h("p", { className: "note" }, message) : null, h("h2", {}, "Ablage"), folder, h("h2", {}, "Pläne"),
    h("ul", {}, ...all.map((r) => h("li", {}, h("span", {}, r.name, " ", h("small", { className: "muted" }, new Date(r.updated).toLocaleString("de", { dateStyle: "short", timeStyle: "short" }))), r.id === plan.id ? h("span", { className: "tag jetzt" }, "offen") : h("button", { onclick: () => { openPlan(r.plan); dialog.close(); } }, "Öffnen"),
      h("button", { onclick: async (e: Event) => { const b = e.target as HTMLButtonElement; if (b.dataset.sure) { await store.remove(r.id); if (r.id === plan.id) openPlan((await store.all())[0]?.plan ?? emptyPlan()); await plans(); } else { b.dataset.sure = "1"; b.textContent = r.file && store.ready ? "Wirklich löschen, auch die Datei?" : "Wirklich löschen?"; } } }, "Löschen")))),
    h("h2", {}, "Vorlagen"), h("div", { className: "row" }, ...TEMPLATES.map(([f, t]) => h("button", { onclick: fromTemplate(f) }, t)), h("button", { onclick: () => { openPlan(examplePlan()); last = ""; touch(); dialog.close(); } }, "Einfaches Beispiel")),
    h("h2", {}, "Neu und Dateien"), h("div", { className: "row" }, h("button", { className: "main", onclick: () => { openPlan(emptyPlan()); last = ""; touch(); dialog.close(); } }, "Neuer Plan"),  h("button", { onclick: () => file.click() }, "Datei öffnen"),
      h("button", { onclick: () => { const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(plan, null, 1)], { type: "application/json" })), download: fileName(plan) }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); } }, "Herunterladen"), file));
}

// ---------- Tasten ----------
addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]") || (e.target as HTMLElement).matches?.("input:not([type=checkbox],[type=range]),select,textarea")) return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey, s = e.shiftKey ? 100 : 10;
  if (mod && k === "z") { e.preventDefault(); if (e.shiftKey) step(redo, undo); else step(undo, redo); return; }
  if (mod && k === "y") { e.preventDefault(); step(redo, undo); return; }
  if (mod || e.altKey) return;
  if (k === "l") { e.preventDefault(); setView(viewer.view === "live" ? before : "live"); return; }
  if (viewer.view === "live") { if (k === "f") viewer.fit(); else if (k === "escape") { if (sel.length) { sel = []; show(); } else setView(before); } else if (VIEWS[+k - 1]) setView(VIEWS[+k - 1][0]); else return; e.preventDefault(); return; }
  const v = VIEWS[+k - 1], top = viewer.view === "oben" || viewer.view === "3d", side = viewer.view === "seite";
  const go: Record<string, Vec3> = { arrowleft: side ? [0, 0, s] : [-s, 0, 0], arrowright: side ? [0, 0, -s] : [s, 0, 0], arrowup: top ? [0, 0, -s] : [0, s, 0], arrowdown: top ? [0, 0, s] : [0, -s, 0] };
  if (v) setView(v[0]); else if (k === "a") picker.show(); else if (k === "r") rotate(viewer.axis(), e.shiftKey ? -15 : -90); else if (k === "d") duplicate(); else if (k === "f") viewer.fit(); else if (k === "delete" || k === "backspace") remove(); else if (k === "escape") { sel = []; show(); } else if (go[k] && sel.length) shift(go[k]); else return;
  e.preventDefault();
});
$("undo").onclick = () => step(undo, redo); $("redo").onclick = () => step(redo, undo); $("plans").onclick = () => void plans(); $("road").onclick = roadmap; $("live").onclick = () => setView(viewer.view === "live" ? before : "live");
$("name").onchange = () => { const v = $<HTMLInputElement>("name").value.trim(); edit(() => { plan.name = v || "Neuer Plan"; }); $<HTMLInputElement>("name").value = plan.name; };
addEventListener("focus", () => { if (Date.now() - lib.checked > 600_000) void refresh(); });
addEventListener("pagehide", () => void save());

// ---------- Start ----------
if (matchMedia("(prefers-reduced-motion: reduce)").matches) LOOK.motion = false;
tabs(); bar();
try {
  await store.init(); if (store.ready) await store.sync();
  const cur = await meta.get<string>("current"), rec = (cur && (await store.get(cur))) || (await store.all())[0];
  // Ohne eigenen Plan beginnt Vision mit der großen Bühne. Das frühere Startbeispiel zählt nicht als eigener Plan, solange es unverändert ist; es bleibt in der Liste
  if (rec && !untouched(rec.plan)) openPlan(rec.plan);
  else { try { await template(START); } catch { openPlan(rec?.plan ?? examplePlan()); last = ""; } await save(); }
} catch { openPlan(examplePlan()); storageError = "Speichern im Browser ist nicht möglich. Bitte den Plan unter „Pläne“ herunterladen."; savedText(); right(); }
await refresh();

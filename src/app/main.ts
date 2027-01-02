import { Quaternion, Vector3 } from "three";
import { activeItems, changedParts, emptyPlan, extent, KINDS, LAYERS, materials, SCENERY, scenic, newId, readPlan, type Item, type Kind, type Layer, type Part, type Plan, type Vec3 } from "../core/plan.ts";
import { adopt, bounds, copies, insert, only, outdated, prune, renew, restore, slim, template as assembly, trussOf, update, whole } from "../core/build.ts";
import { build, component, partOf, type Make } from "../core/make.ts";
import { examplePlan } from "../core/example.ts";
import { deckParts } from "../core/deckparts.ts";
import { feet } from "../core/feet.ts";
import { LOOK } from "../core/light.ts";
import { addRoom, grow, inside, moveRoom, NONE, placed, pull, type Room } from "../core/rooms.ts";
import { guide } from "../core/guide.ts";
import { frontOf, isSys, rowsOf, takeOver, takes, type Sysboxx } from "../core/sysboxx.ts";
import { drawerPanel } from "./drawer.ts";
import { platesPanel } from "./sysboxx.ts";
import { hitchOf, slides } from "../core/joints.ts";
import { ground, type Ground, type Standing } from "../core/ground.ts";
import type { Field } from "../core/truss.ts";
import { hanging, lengthFor, ropes, sag, type Hung } from "../core/safety.ts";
import { DmxIn } from "./dmxin.ts";
import { Mirror } from "./link.ts";
import { isLamp } from "../core/mvr.ts";
import { openMvr, type MvrCtx } from "./mvrpanel.ts";
import { LIFT, loads, stretches, weigh as weighAll, type Load } from "../core/load.ts";
import { hang, seats } from "../core/sling.ts";
import { settle } from "../core/twin.ts";
import { addAxis, addPath, addPlane, named, chain, common, dissolve, dropPlane, ensurePlanes, exactly, groupName, makeGroup, membersOf, outer } from "../core/groups.ts";
import { movePlane, setPath } from "../core/twin.ts";
import { lines as railsOf, ringPath } from "../core/arrange.ts";
import { marks as marksOf, pull as pullMark, type Target } from "../core/grips.ts";
import { tree as outline } from "../core/tree.ts";
import { planePanel } from "./planes.ts";
import { Arrange, type Way } from "./arrange.ts";
import { Trace, type Piece } from "./trace.ts";
import { Tree } from "./tree.ts";
import { DeckPlan, type Face as StageFace } from "./deckplan.ts";
import { isDeck } from "../core/decks.ts";
import { couple, couplerOf, couplers, type Coupler } from "../core/coupler.ts";
import { walls } from "../core/screen.ts";
import { adjust, type Axis, axesOf, hungBy, link, linked, rigid } from "../core/axes.ts";
import { swap } from "../core/swap.ts";
import { attach, clashes, connected, mates, moved, type Mate, type Pose } from "../core/snap.ts";
import { arrayOf, holes, itemsOf, plannerOf, setupOf, sideOf } from "../core/array.ts";
import { ArrayView } from "./arrayview.ts";
import { gridOf, plugList, stripTexts, type Face, type Plug } from "../core/panel.ts";
import { engraver, ready } from "./engraving.ts";
import { cargo, cases, defaultRail, moveTo, placeAt, setRail, type Berth, HE, nextSlot, number, onTray, railOf, slotOf, stepTo, trayPlace, FRONT, units, type Slot } from "../core/rack.ts";
import { rackImport, walk } from "./rackimport.ts";
import { fromRack, rackProjects, titleOf, type RackProject } from "../core/rackfile.ts";
import { newRack, rackPanel, slotPanel, stand, type RackCtx } from "./rackpanel.ts";
import { AREAS as LEVELS, kinds, maker, shelf, type Area } from "./bausteine.ts";
import { flatBar, palette, picked, save as saveAs, sheetForm, stripForm } from "./blende.ts";
import { Cabling } from "./cabling.ts";
import { Berths, rowName } from "./berth.ts";
import { byShop, HAVE, lines, mergeOwn } from "../core/order.ts";
import { orderPanel } from "./order.ts";
import { bytes, stripPdf } from "../core/drill.ts";
import { cableList, renumber, rows as cableRows, wiresOf } from "../core/wiring.ts";
import { $, h, type Child } from "./dom.ts";
import { Flight } from "./fly.ts";
import { Flat, type Sheet } from "./flat.ts";
import { isStrip } from "./plugs.ts";
import { fromBase64, readModel, readShell, readLamp } from "./own.ts";
import { Gdtfs } from "../core/gdtfs.ts";
import { gdtfFile, gdtfOf, packMvr } from "./export.ts";
import { Xchange } from "./xchange.ts";
import { hosted, StageCraft } from "./stagecraft.ts";
import { Watch, watching } from "./watch.ts";
import { bringAll, bringRoom, isLocal, keepIn, linkOf, roomsOf, stale, toLocation } from "../core/location.ts";
import { addPoint, furnish, isPoint, ours, ratePoint, UNITS } from "../core/house.ts";
import { lampList, lampPanel, lookBar, slider, type Ctx } from "./lightpanel.ts";
import { effectList, effectPanel, fireBar, key as fireKey, listen } from "./effectpanel.ts";
import { laserBar, laserKey, laserList, laserPanel } from "./laserpanel.ts";
import { feeds } from "./feeds.ts";
import { WallView } from "./wallview.ts";
import { screenList, screenPanel } from "./screenpanel.ts";
import { Library, type Inlays } from "./library.ts";
import { icon, Picker } from "./picker.ts";
import { choice, closePanel, fillBar, gap, panel, press, row, tool, watchBar } from "./bar.ts";
import { address } from "../core/patchgroups.ts";
import { PlansView } from "./plans.ts";
import { ROADMAP } from "./roadmap.ts";
import { Home } from "./landing.ts";
import { addScaffold, PRESETS, rebuild, scaffoldOf } from "../core/scaffold.ts";
import { scaffoldPanel } from "./scaffoldpanel.ts";
import { BASE, known, RACKS, sample, STARTS } from "../core/starts.ts";
import { compare, freshen, plain, stamp, START, TEMPLATES } from "../core/filing.ts";
import { describe, Notice, type News } from "./notice.ts";
import { Conflict, download, meta, Store, type Rec } from "./store.ts";
import { WAYS } from "../core/measure.ts";
import { Viewer, type Spot, type View } from "./viewer.ts";

const store = new Store(), lib = new Library();
let plan: Plan = emptyPlan(), sel: string[] = [], deckHeight = 800, conflict: Plan | null = null, storageError = "";
let undo: string[] = [], redo: string[] = [];
/** Eigene Komponenten und Baugruppen; was gerade im eigenen Editor offen ist, liegt über dem Design in `trail` */
let docs: Plan[] = [], area: Area = "design", filter: Kind | "" = "", trail: { plan: Plan; undo: string[]; redo: string[]; spot: Spot; sel: string[]; room: string; of?: string; buy?: Plan["buy"] }[] = [];
/** Offener Raum der Venue, leer: die ganze Venue */
let inRoom = "";
/** Ein Rack, eine Bühne oder eine Blende allein geöffnet, ohne Design darunter. „Fertig“ führt zur Startseite */
let solo = false;
/** Der nächste Plan kommt nur als Bild hinter die Startseite */
let behind = false;
/** Geöffnete Gruppe, darin sind die Teile einzeln greifbar. Und die ausgewählte Spiegelebene */
let inGroup = "", plane = "", lastPlane = "";
const scope = () => ({ groups: plan.groups, focus: inGroup });
/** Traversenkonstrukt, das für sich offen ist: was nicht dazugehört und wohin der Blick zurückgeht */
let truss: { others: Set<string>; spot: Spot } | null = null;
/** Was ein Klick auf diese Teile auswählt */
const grab = (ids: string[]) => { const l = whole(ids, activeItems(plan), scope()); return plan.level ? l : racked(l); };

/** Eigene Datei aus dem Plan oder aus einer eigenen Komponente */
const fileOf = (key: string) => plan.files?.[key] ?? docs.find((x) => x.files?.[key])?.files![key], gdtfs = new Gdtfs(fileOf);
const mvrCtx = (): MvrCtx => ({ plan: () => plan, lamps: () => [...lib.parts.values()].filter(isLamp), modes: (more) => gdtfs.all(lib.modes, [...Object.values(plan.parts), ...more]), edit, say, select: (ids) => { sel = ids; show(); }, show: frame, close: () => dialog.close(), fit: () => viewer.fit() });
const packed = async () => ({ name: plan.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Plan", data: await packMvr(plan, activeItems(plan), modes(), viewer, fileOf) });
/** MVR mit anderen Programmen im Netz tauschen */
const net = new Xchange({ dialog: (t, ...k) => frame(t, ...k), say, pack: packed, open: (b, name) => void openMvr(b, mvrCtx(), name) });
/** Einzelne Lampe als GDTF-Datei sichern, für Lichtpulte und andere Planungsprogramme */
function gdtfButton(): Child {
  const ids = new Set(plan.items.filter((i) => sel.includes(i.id)).map((i) => i.part)), p = ids.size === 1 ? plan.parts[[...ids][0]] : null; if (!p || !(isLamp(p) || p.gdtf)) return null;
  return h("button", { id: "gdtf-out", title: "Gerätedaten mit Modell, Licht und DMX-Modi für Lichtpulte und andere Programme", onclick: async (e: Event) => { const b = e.target as HTMLButtonElement; b.disabled = true; b.textContent = "Wird gepackt …"; try { const d = await gdtfOf(p, plan.items, modes().get(p.id) ?? [], viewer, fileOf); if (!d) throw new Error("Die GDTF-Datei fehlt im Plan."); saveAs(`${gdtfFile(p).replace(/[\\/:*?"<>|]+/g, " ")}.gdtf`, d as Uint8Array<ArrayBuffer>, "application/zip"); } catch (x) { say((x as Error).message); } b.disabled = false; b.textContent = "Als GDTF sichern"; } }, "Als GDTF sichern");
}
/** DMX-Modi der Library und der GDTF-Dateien im Plan */
const modes = () => gdtfs.all(lib.modes, Object.values(plan.parts));
const source = { modelUrl: (f: string) => lib.modelUrl(f), viewUrl: (id: string) => lib.viewUrl(id), drawUrl: () => lib.drawUrl, connectors: () => lib.connectors(), forms: () => lib.forms(), ownData(key: string) { if (key.includes("#")) return gdtfs.glb(key)?.buffer ?? null; const d = fileOf(key); return d ? fromBase64(d) : cloud?.model(key) ?? watch?.model(key) ?? null; }, image: (file: string, name: string) => gdtfs.image(file, name) };
const viewer = new Viewer($("stage"), source, {
  open(id) { return watching || cabling.on || openItem(plan.items.find((i) => i.id === id)); },
  select(ids) { if (cabling.on) { cabling.clear(); show(); return; } plane = ""; sel = plan.level === "komponente" ? [] : grab(ids); show(); },
  move(poses, snapped) { apply(poses); if (snapped) offer(poses.keys()); },
  hint(t) { $("hint").textContent = t; },
  room(id) { if (!watching) openRoom(id); },
  menu(x, y) { if (!cabling.on && !watching) menu(x, y); },
  measured() { bar(); },
  pickPlane(id) { pickPlane(id); },
  grip: pullGrip,
  plane(id, at, by, done) { dragPlane(id, at, by, done); },
  exit() { if (inGroup) leaveGroup(); else leaveTruss(); },
  aim(points, done) { drag(() => { for (const i of plan.items) { const a = points.get(i.id); if (a) i.aim = a; } }); if (done) commit(); },
});

// ---------- Verkabeln ----------
const cabling = new Cabling($("stage"), { plan: () => plan, items: () => activeItems(plan), edit, show: () => show(), say, viewer, hint(t) { $("hint").textContent = t; }, load: (parts) => lib.kit(parts), save: (name, text) => saveAs(name, text, "text/csv") });
/** HE, in die das nächste Teil aus der Auswahl kommt, gewählt über das Plus im Rack */
let berth: { c: string; at: Berth; name: string } | null = null;
new Berths($("stage"), { plan: () => plan, items: () => activeItems(plan), viewer, on: () => plan.level === "baugruppe" && plan.kind === "rack" && !cabling.on && !flatNow() && !patchOn && !viewer.measuring && !trace && !guarded,
  add(c, at) { berth = { c: c.id, at, name: `${rowName(at, plan.parts[c.part].bay!.he)} ${at.side}` }; picker.show(); } });
/** Setzt das erste Teil an die gewählte HE, weitere darunter. null: kein Teil mit Rackmaß oder dort kein Platz */
function berthed(part: Part): Item | null {
  const b = berth, c = b && activeItems(plan).find((i) => i.id === b.c), he = units(part); if (!b || !c || !he) return null;
  if (b.at.side === "hinten" && railOf(c, plan.parts[c.part].bay!) === null) setRail(c, defaultRail(plan.parts[c.part].bay!), activeItems(plan), plan.parts);
  const pose = placeAt(part, c, activeItems(plan), plan.parts, b.at); if (!pose) { say(`An ${b.name} ist kein Platz für „${part.name}“, es sitzt an der nächsten freien Stelle`); return null; }
  const item: Item = { id: newId(), part: part.id, ...pose }, s = slotOf(item, [...activeItems(plan), item], plan.parts); if (s) b.at = { side: b.at.side, u: s.u - 1, he: 1 }; return item;
}
function startWiring() { endTrace(); planner.hide(); viewer.measure(null); sel = []; flatItem = ""; cabling.on = true; if (viewer.view === "hinten") show(); else setView("hinten"); }

// ---------- Rackblenden in 2D ----------
/** Eigene Blenden öffnen in 2D. `flatItem` ist das Steckerfeld oder der Beschriftungsstreifen, der im Rack gerade in 2D offen ist */
let flatOn = true, flatItem = "";
const flat = new Flat($("stage"), () => lib.connectors(), { select() { left(); right(); }, hint(t) { $("hint").textContent = t; } });
const faced = (p?: Part) => !!p && ((!!p.model && "holes" in p.model) || isStrip(p) || isSys(p));
function sheetNow(): Sheet | null {
  if (plan.level === "komponente") { const m = partOf(plan).make!; return m.kind === "blende" ? { key: plan.id, m, fixed: false, change: (make) => remake(() => ({ make })) } : null; }
  const i = activeItems(plan).find((x) => x.id === flatItem), p = i && plan.parts[i.part]; if (!i || !faced(p) || sel[0] !== i.id || sel.length > 1) { flatItem = ""; return null; }
  if (p!.model && "holes" in p!.model) {
    const grid = p!.model.holes, plugs = i.face?.plugs ?? [];
    return { key: i.id, fixed: true, m: { kind: "blende", he: grid[1], thick: 2, cutouts: gridOf(grid).map((at, k) => { const q = plugs[k]; return { id: String(k), type: "d", ...at, w: 24, h: 24, label: q?.label ?? "", ...(q ? { con: q.con, name: q.name, ...(q.mount ? { mount: q.mount } : {}) } : {}) }; }) },
      change: (m) => setFace(i.id, { plugs: m.cutouts.map((c): Plug | null => (c.con ? { con: c.con, name: c.name ?? c.con, ...(c.label ? { label: c.label } : {}), ...(c.mount ? { mount: c.mount } : {}) } : null)) }) };
  }
  if (isSys(p)) {
    const f = frontOf(p!, i.face), rows = rowsOf(p!, i.face), all = rows.flat(); if (onPlate && !all.some((b) => b.id === onPlate)) onPlate = "";
    return { key: i.id, fixed: true, m: f.m, plates: { list: f.plates, fixed: f.fixed, on: onPlate, choose: (id) => { onPlate = onPlate === id ? "" : id; show(); } }, change: (m) => setFace(i.id, { rows: takeOver(rows, m.cutouts) }),
      ok: (c, o) => { const at = o.id.lastIndexOf(":"), b = all.find((x) => x.id === o.id.slice(0, at)); return !!b && takes(b, +o.id.slice(at + 1), c); } };
  }
  const strip = i.face?.strip, H = p!.size[1]; if (strip && engraver.missing(stripTexts(strip, H)).length) void ready(stripTexts(strip, H)).then((ok) => { if (ok) show(); });
  return { key: i.id, fixed: true, ...(strip ? { strip } : {}), m: { kind: "blende", he: 0.5, thick: 2, cutouts: [], texts: strip ? stripTexts(strip, H, engraver.size) : [] }, change() {} };
}
/** Ausgewähltes Blech einer SYSBOXX */
let onPlate = "";
function setFace(id: string, face: Face) { edit(() => { const i = plan.items.find((x) => x.id === id)!; if (face.strip || face.plugs?.some(Boolean) || face.rows?.some((r) => r.length)) i.face = face; else delete i.face; }); }
/** Eigene Ansicht für ein Line-Array. Sie liegt über dem Raum, darunter bleibt alles stehen, wie es war */
const rig = new ArrayView($("array"), { plan: () => plan, library: () => lib.parts.values(), edit, drag, commit, say, safe: () => guarded, unlock: () => setGuard(false), dialog: (t, ...kids) => frame(t, ...kids), scan: (from, ahead, us) => viewer.slice(from, ahead, us), close() { if (dragged) commit(); rig.hide(); show(); $("stage").focus?.(); } });
function openArray(id: string): boolean { if (plan.level === "komponente") return false; if (dragged) commit(); endTrace(); if (!sel.includes(id)) sel = [id]; return rig.show(id); }
/** Öffnet die LED-Wand, zu der das Teil gehört, und wählt sie ganz */
function openWall(id: string): boolean { if (plan.level === "komponente") return false; if (dragged) commit(); if (!plan.parts[plan.items.find((i) => i.id === id)?.part ?? ""]?.screen) return false; endTrace(); return led.show(id) && (show(), true); }
/** Schließt die eigenen Ansichten für Line-Array und LED-Wand */
function shut() { if (rig.open) rig.hide(); if (led.open) led.hide(); }
/** Patch und Dokumente statt der 3D-Ansicht, nur im Design */
let patchOn = false;
const sheets = new PlansView($("stage"), { plan: () => plan, sel: () => sel, select: (ids) => { sel = ids; show(); }, edit, modes, say, guarded: () => guarded, refused, dialog: (t, ...kids) => frame(t, ...kids), close: () => dialog.close(), paper: (n) => viewer.paper(n), loading: () => viewer.loading, bar: () => bar(), file: () => (cloud?.files ? (name, doc, pdf, crew) => cloud.file(name, doc, pdf, crew) : null) }, () => { show(); bar(); }, saveAs);
viewer.complete = () => { if (patchOn && sheets.page === "docs") sheets.show(true); };
function openPatch(page?: "patch" | "docs") { if (page) sheets.page = page; endTrace(); planner.close(); viewer.measure(null); if (dragged) commit(); shut(); cabling.on = false; cabling.clear(); if (viewer.view === "live") viewer.setView(before); flatItem = ""; patchOn = true; tabs(); show(); bar(); }
/** Bühnenplatten in 2D statt der 3D-Ansicht */
const planner = new DeckPlan($("stage"), { plan: () => plan, items: () => (inRoom ? inside(plan, inRoom) : activeItems(plan)), sel: () => sel, select(ids) { plane = ""; sel = ids; show(); bar(); }, edit(f) { edit(f); bar(); }, library: () => lib.parts, say, hint(t) { $("hint").textContent = t; }, menu, changed() { left(); bar(); }, close() { closeDecks(); }, height: () => deckHeight, setHeight(v) { deckHeight = v; }, whole: () => isStage(),
  marks: () => ({ plane: viewer.plane.on, shown: viewer.plane.shown, curve: viewer.curve, hub: viewer.hub, ...viewer.handles }), pull: pullGrip, pickPlane(id) { pickPlane(id); }, movePlane(id, at, by, done) { dragPlane(id, at, by, done); }, arrange: arrangeSign });
/** Eine Bühne hat eigene Ansichten in 2D für Oben, Vorn, Seite und Hinten. 3D dient zum Überprüfen */
const isStage = () => plan.level === "baugruppe" && plan.kind === "buehne";
const faceOf = (v: View): StageFace | null => (v === "3d" || v === "live" ? null : v);
/** Bearbeitet Podeste eines Plans als Bühne. Ein einzelnes Podest bringt alle mit, an denen es hängt */
function openDecks(ids?: string[]) {
  if (plan.level === "komponente") return; truss = null; viewer.measure(null); cabling.on = false; cabling.clear(); plane = "";
  const on = ids?.filter((i) => isDeck(plan.parts[plan.items.find((x) => x.id === i)!.part])), act = activeItems(plan), list = on?.length === 1 ? [...connected(on[0], act.filter((i) => isDeck(plan.parts[i.part])), plan.parts)] : on; sel = []; planner.start(list); setView("oben");
}
function closeDecks() { $("hint").textContent = ""; if (isStage()) { void leave(); return; } planner.close(); setView("3d"); }
/** Loch am Flugrahmen statt Millimeter, wo der Hersteller die Löcher zählt */
const label = (a: Axis) => (a.step ? a.control?.joints[0].label : undefined), count = (a: Axis, v: number) => Math.round((v - a.min) / a.step!) + 1;
const flatNow = () => (plan.level === "komponente" ? flatOn && partOf(plan).make?.kind === "blende" : !!flatItem);
function openFace(id: string) { endTrace(); planner.close(); viewer.measure(null); sel = [id]; flatItem = id; tabs(); show(); bar(); }
/** Beschriftungen des Steckerfelds, das unter diesem Streifen sitzt */
function under(i: Item): (() => string[]) | null {
  const act = activeItems(plan), s = slotOf(i, act, plan.parts); if (!s) return null;
  const next = act.flatMap((x) => { const o = slotOf(x, act, plan.parts); return o && o.case.id === s.case.id && o.side === s.side && o.u < s.u && o.part.model && "holes" in o.part.model ? [o] : []; }).sort((a, b) => b.u - a.u)[0]; if (!next) return null;
  const [cols] = (next.part.model as { holes: [number, number] }).holes; return () => Array.from({ length: cols }, (_, k) => next.item.face?.plugs?.[k]?.label ?? "");
}

// ---------- Ändern, Rückgängig, Speichern ----------
const state = () => JSON.stringify({ name: plan.name, room: plan.room, rooms: plan.rooms, items: plan.items, parts: plan.parts, choices: plan.choices, notes: plan.notes, look: plan.look, assemblies: plan.assemblies, kind: plan.kind, twins: plan.twins, planes: plan.planes, paths: plan.paths, groups: plan.groups, listen: plan.listen, buy: plan.buy, counts: plan.counts, lift: plan.lift, mvr: plan.mvr, runs: plan.runs, about: plan.about, docs: plan.docs });
let timer = 0, last = "";
/** Am Handy öffnet jeder Plan gesperrt: ansehen, auswählen und messen geht, ändern erst nach „Entsperren“. `free` lässt Gewolltes trotzdem durch */
let guarded = false, free = false, peek = "";
const phone = () => matchMedia("(pointer: coarse) and (max-width: 900px), (pointer: coarse) and (max-height: 500px)").matches;
/** Gesperrt? Dann steht es im Bild. Fenster liegen über dem Plan, dort ist jeder Griff gewollt */
function refused(): boolean { if (!guarded || free || document.querySelector("dialog[open]")) return false; say("Gesperrt. Zum Bearbeiten unten „Entsperren“ antippen"); return true; }
function freely(f: () => void) { const was = free; free = true; try { f(); } finally { free = was; } }
function guard(on: boolean) { guarded = on; viewer.safe = flat.safe = planner.safe = on; document.body.classList.toggle("guarded", on); $<HTMLInputElement>("name").readOnly = on; }
function setGuard(on: boolean) { if (watching) return; if (!on && peek) { const id = peek; void leave().then(() => { guard(false); const c = plan.items.find((i) => i.id === id); if (c) void openRack(c); else { show(); bar(); } }); return; } if (dragged) commit(); endTrace(); viewer.cancel(); guard(on); show(); bar(); say(on ? "Gesperrt, nichts lässt sich aus Versehen verschieben" : "Entsperrt"); }
/** Schloss in der Leiste, nur am Handy. Entsperrt reicht das Symbol */
const lockTool = () => (watching ? false : guarded ? tool("schloss", "Entsperren", { id: "guard", keep: true, title: "Bearbeiten erlauben", onclick: () => setGuard(false) }) : phone() && !inGroup && !truss && tool("offen", "Sperren", { id: "guard", title: "Nur ansehen, nichts verschieben", onclick: () => setGuard(true) }));
function edit(f: () => void) {
  if (refused()) { show(); return; }
  const before = dragged || state(); dragged = ""; f(); gdtfs.settle(plan); settled(before);
  prune(plan);
  if (state() === before) { show(); return; }
  undo.push(before); if (undo.length > 100) undo.shift(); redo = []; touch(); show();
}
function touch() {
  const f = store.filed(plan.id); f.dirty = true; if (f.example && !TEMPLATES.some(([k]) => k === f.example)) { delete f.example; delete f.sum; }   // Beispiele der Startseite sind ab der ersten Änderung eigene Pläne
  plan.updated = new Date().toISOString(); cloud?.count(); savedText(); clearTimeout(timer); timer = window.setTimeout(() => void save(), 500);
}
/** Merkt den Entwurf im Browser. In die Datei schreibt erst `saveFile` */
async function save() {
  if (watching) return;
  clearTimeout(timer);
  const now = state(), told = storageError;
  if (now === last) return;
  const p = structuredClone(slim(plan));
  try { await store.draft(p); last = now; storageError = ""; } catch { storageError = NO_DRAFT; }
  if (p.level) await reload(); else if (p.venue) await reloadVenues(); if (!p.level || (solo && !trail.length)) current(p.id);
  // Nur bei einer neuen Meldung neu zeichnen, sonst verschwindet, was gerade getippt wird
  savedText(); if (storageError !== told) right();
}
const NO_DRAFT = "Dieser Browser merkt sich gerade keine Änderungen. Bitte mit „Speichern“ als Datei sichern, bevor du die Seite schließt.";
/** Was der nächste Start öffnet: ein unverändertes Beispiel frisch, sonst diesen Plan */
function current(id: string) { if (home.open || watching) return; const f = store.filed(id); void meta.set("current", f.example && !f.dirty ? `beispiel:${f.example}` : id).catch(() => {}); }
/** Speichern-Knopf, Cmd+S und Strg+S: schreibt den Plan in seine Datei. Ergebnis: ob er jetzt dort steht */
let saving = false;
async function saveFile(force = false): Promise<boolean> { if (peek || watching) return false;
  if (saving) return false; if (inCloud()) { const ok = await saveCloud(force); if (ok) void cloud!.saved(); return ok; }
  saving = true;
  try {
    (document.activeElement as HTMLElement | null)?.blur?.(); if (dragged) commit(); await save();
    if (store.dir && !store.ready && !(await store.connect(true))) { say(`Der Ordner „${store.dir.name}“ ist nicht verbunden. Unter „Dateien“ lässt er sich verbinden oder trennen`); return false; }
    const now = state(), mine = plan; if (store.filed(plan.id).example) plan.updated = new Date().toISOString();
    const p = structuredClone(slim(plan));
    if (store.ready) await store.write(p, force); else await store.export(p, force);
    conflict = null; storageError = ""; if (mine !== plan) return true;
    if (state() === now) last = now; else { last = ""; store.filed(plan.id).dirty = true; await save(); }
    if (p.level) await reload(); if (!p.level || (solo && !trail.length)) current(p.id);
    notice.ask([]); say(store.filed(p.id).how === "download" ? "Als Datei gesichert" : "Gespeichert"); return true;
  } catch (e) {
    if ((e as Error).name === "AbortError") return false;   // Auswahl oder Teilen abgebrochen: Entwurf bleibt
    if (e instanceof Conflict) conflict = e.theirs; else storageError = `Die Datei ließ sich nicht schreiben. ${store.dir ? "Bitte den Ordner unter „Dateien“ neu verbinden." : "Bitte noch einmal versuchen."} ${storageError ? "" : "Die Änderungen liegen weiter im Browser."}`;
    say("Nicht gespeichert, siehe Hinweis"); return false;
  } finally { saving = false; savedText(); right(); }
}
/** Plan des Unterprojekts in StageCraft offen */
const inCloud = () => !!cloud && plan.id === cloud.id;
async function saveCloud(force: boolean): Promise<boolean> {
  if (!cloud!.write) { say(`Dir fehlt in StageCraft das Recht, ${cloud!.set ? "Equipment" : "Projekte"} zu ändern`); return false; }
  if (conflict && !force) { say("Bitte zuerst rechts wählen, welche Fassung gilt"); return false; }
  saving = true;
  try {
    (document.activeElement as HTMLElement | null)?.blur?.(); if (dragged) commit(); await save();
    const now = state(), mine = plan, p = structuredClone(slim(plan)), theirs = await cloud!.save(p); if (mine !== plan) return !theirs;
    if (theirs === "weg") { conflict = null; say("Der Plan wurde in StageCraft gelöscht. Noch einmal speichern legt ihn neu an"); return false; }
    if (theirs) { conflict = theirs; say("Nicht gespeichert, siehe Hinweis"); return false; }
    conflict = null; storageError = ""; await store.settle(p, "stagecraft"); if (state() === now) last = now; else { last = ""; store.filed(plan.id).dirty = true; await save(); }
    say("Gespeichert"); return true;
  } catch (e) { storageError = (e as Error).message; say("Nicht gespeichert, siehe Hinweis"); return false; } finally { saving = false; savedText(); right(); }
}
/** Öffnet den Plan eines Unterprojekts. Ein Entwurf aus diesem Browser geht vor, solange in StageCraft nichts Neueres liegt */
async function openSub(sub: string) {
  if (inCloud()) { if (dragged) commit(); await save(); }
  const { plan: p, base } = await cloud!.load(sub), rec = await store.get(p.id).catch(() => undefined), draft = rec?.dirty && stamp(rec.plan) !== stamp(p) ? rec.plan : null;
  storageError = ""; openPlan(draft ?? p); const f = store.filed(p.id);
  if (!draft) { f.dirty = false; if (cloud!.rev) await store.settle(p, "stagecraft"); cloud!.based(); } else { f.dirty = true; if ((base ?? 0) !== cloud!.rev && cloud!.rev) conflict = p; else say("Nicht gespeicherte Änderungen wiederhergestellt"); }
  savedText(); right(); viewer.fit(); void cloud!.refresh();
}
const cloud: StageCraft | null = hosted ? new StageCraft({
  torn: () => !!conflict, plan: () => plan, on: () => plan.id === cloud!.id, part: (id) => lib.parts.get(id), hidden: (id) => !!lib.entries.find((e) => e.id === id)?.folder.startsWith("kabel"),
  put: (part, article) => add([{ part, count: 1, article }]), save: () => void saveFile(), open: (sub) => void openSub(sub).catch((e) => fail("StageCraft", e)), redraw: () => { if (inCloud()) show(); }, say: (t) => say(t),
  build: (doc) => put(doc),
  bring(place, doc) { let r!: Room; edit(() => { r = bringRoom(plan, place, doc); }); openRoom(r.id); say(`„${place.name}“ aus der Location übernommen`); },
  housed(id, place, file) { const r = plan.rooms?.find((x) => x.id === id); if (!r) return; r.source = { kind: "venue", ref: place.id, rev: place.rev, ...(place.modelFileId ? { model: place.modelFileId } : {}) }; if (file && r.shell) r.shell.file = file; touch(); show(); },
  async fill(from) { try { const p = typeof from === "string" ? await fresh(from) : readPlan(await from.text()); if (p.level === "komponente" || (p.level && !cloud!.set)) throw new Error("Das ist eine Baugruppe oder Komponente, kein Plan."); delete p.venue;
    openPlan({ ...(cloud!.set && !p.level ? { ...assembly(plan.name, plan.kind ?? "sonstiges", p, activeItems(p)).doc } : p), id: plan.id, name: plan.name, stock: plan.stock }); last = ""; touch(); show(); viewer.fit(); } catch (e) { fail("Plan einsetzen", e); } },
}) : null;
/** Nur ansehen, auf der Venue-Seite von StageCraft */
const watch: Watch | null = watching ? new Watch((p) => { openPlan(p); viewer.fit(); }, (e) => { openPlan(emptyPlan()); fail("Plan ansehen", e); }) : null;
function savedText() {
  ($("save") as HTMLButtonElement).disabled = !!peek;
  if (peek || watching) { $("saved").textContent = "Nur ansehen"; $("saved").title = ""; $("saved").classList.remove("open"); $("save").classList.remove("main"); return; }
  if (inCloud()) {
    const f = store.filed(plan.id), bad = !!conflict || !!storageError, open = bad || !!f.dirty;
    $("saved").textContent = bad ? "Nicht gespeichert" : f.dirty ? "Nicht gespeicherte Änderungen" : cloud!.rev ? "Gespeichert in StageCraft" : "Neuer Plan"; $("saved").title = ""; $("saved").classList.toggle("open", open); $("save").classList.toggle("main", open); return;
  }
  const f = store.filed(plan.id), bad = !!conflict || !!storageError, open = bad || !!f.dirty;
  $("saved").textContent = bad ? "Nicht gespeichert" : f.dirty ? (f.sum || f.example ? "Nicht gespeicherte Änderungen" : "Noch nicht gespeichert") : f.example ? "Beispiel" : f.how === "download" ? "Als Datei gesichert" : `Gespeichert in ${f.how === "datei" ? f.handle!.name : store.dir?.name ?? "Datei"}`;
  $("saved").title = open && !storageError ? "Die Änderungen liegen als Entwurf in diesem Browser. Speichern schreibt sie in die Datei." : "";
  $("saved").classList.toggle("open", open); $("save").classList.toggle("main", open);
}
/** Ziehen an einem Regler: jede Bewegung ist sofort im Bild, Rückgängig nimmt sie als einen Schritt zurück */
let dragged = "";
function drag(f: () => void) { if (refused()) return; dragged ||= state(); f(); if (plan.twins) { const n = plan.items.length; settled(dragged); if (plan.items.length === n) viewer.repose(); } viewer.relight(); }
/** Gleicht die übrigen Exemplare einer Vervielfältigung an */
function settled(before: string) { if (plan.twins || plan.paths) settle(plan, (JSON.parse(before) as Plan).items, sel); }
function commit() { if (dragged && dragged !== state()) { undo.push(dragged); if (undo.length > 100) undo.shift(); redo = []; touch(); } dragged = ""; show(); }
function step(from: string[], to: string[]) { if (refused()) return; endTrace(); if (dragged) commit(); const s = from.pop(); if (!s) return; to.push(state()); delete plan.listen; delete plan.look; delete plan.twins; delete plan.planes; delete plan.paths; delete plan.groups; delete plan.assemblies; delete plan.kind; delete plan.rooms; delete plan.buy; delete plan.counts; delete plan.lift; delete plan.mvr; delete plan.runs; delete plan.about; delete plan.docs; Object.assign(plan, JSON.parse(s)); touch(); show(); bar(); }
/** Racks öffnen in der festen Ansicht von vorn, Rackblenden in 2D, alles andere räumlich. `view` ist die Ansicht, in die es zurückgeht */
function openPlan(p: Plan, inside = false, view?: View) { endTrace(); const other = !inside && p.id !== plan.id; if (other) { guard(watching || (phone() && p.items.length > 0)); if (p.venue) area = "raum"; else if (plan.venue && !p.level && area === "raum") area = "design"; } document.body.classList.remove("boot"); if (!behind) home.close(); planner.close(); viewer.measure(null); shut(); if (!inside) { trail = []; solo = false; peek = ""; } truss = null; inRoom = ""; cabling.on = false; cabling.clear(); plan = structuredClone(p); ensurePlanes(plan); sel = []; inGroup = plane = lastPlane = ""; viewer.veiled.clear(); parts.reset(); undo = []; redo = []; last = state(); conflict = null; dragged = ""; flatOn = true; flatItem = ""; patchOn = false; if (other) { sheets.docs.leave(); sheets.page = "docs"; } if (!p.level) current(p.id); notice.reset(inside); show(); const v = p.level ? (p.level === "baugruppe" && p.kind === "rack" ? "vorn" : p.level === "baugruppe" && p.kind === "buehne" ? "oben" : "3d") : view ?? viewer.view; if (v !== viewer.view) viewer.setView(v); if (isStage()) { planner.show("oben"); show(); } tabs(); viewer.start(other); bar(); savedText(); }

// ---------- Ebenen: Komponente und Baugruppe im eigenen Editor ----------
/** Eigene Locations, aus denen sich Projekte bedienen. In StageCraft liegen die Räume dort an der Location */
let venues: Plan[] = [];
async function reloadVenues() { venues = cloud ? [] : (await store.all().catch(() => [])).filter((r) => r.plan.venue).map((r) => r.plan).sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true })); }
async function reload() { await reloadVenues(); docs = [...(await store.all("komponente").catch(() => [])), ...(await store.all("baugruppe").catch(() => []))].map((r) => r.plan).filter((d) => !d.id.startsWith("sc-")); lib.setOwn(docs.filter((d) => d.level === "komponente").map(partOf)); left(); }
/** Öffnet den Editor über dem, was gerade offen ist */
async function enter(doc: Plan, fresh = false, of?: string) {
  if (home.open) { openSolo(doc, fresh); return; }
  if (dragged) commit(); await save(); trail.push({ plan, undo, redo, spot: viewer.spot(), sel, room: inRoom, ...(of ? { of, buy: doc.buy } : {}) }); openPlan(doc, true); if (fresh) { guard(false); bar(); last = ""; touch(); }
}
/** Öffnet ein Dokument für sich allein, ohne Design darunter */
function openSolo(doc: Plan, fresh = false) { home.close(); openPlan(doc); solo = !!doc.level; if (fresh) { guard(false); bar(); last = ""; touch(); } current(plan.id); show(); }
async function leave() {
  const worked = undo.length > 0; peek = "";
  if (dragged) commit(); await save();
  if (cloud?.set && !trail.length) { location.assign(`/ui/set?id=${encodeURIComponent(cloud.set)}`); return; }
  // „Fertig“ schließt die Arbeit ab: Ist ein Ordner verbunden, kommt der Stand auch in die Datei
  if (store.ready && !conflict && store.filed(plan.id).dirty && (await store.get(plan.id).catch(() => undefined))) await saveFile();
  if (conflict) { say("Bitte zuerst rechts wählen, welche Fassung gilt"); return; }
  if (solo && !trail.length) { await reload(); void meta.set("current", HOME).catch(() => {}); fromEditor = false; await home.show(); return; }
  const buy = plan.buy;
  // Ohne Speicher bleibt die Änderung wenigstens bis zum Neuladen erhalten
  if (storageError) { docs = [...docs.filter((d) => d.id !== plan.id), structuredClone(slim(plan))]; lib.setOwn(docs.filter((d) => d.level === "komponente").map(partOf)); } else await reload();
  const up = trail.pop(), rec = up ? await store.get(up.plan.id).catch(() => undefined) : (await store.all().catch(() => [])).find((r) => !r.example);
  const newer = rec && (!up || rec.updated > up.plan.updated);
  openPlan(newer ? rec.plan : up?.plan ?? emptyPlan(), true, up?.spot.view); if (!up) return;
  if (!newer) { undo = up.undo; redo = up.redo; }
  // Aus dem Design heraus geöffnet: Das Fertige gilt dort sofort, Rückgängig nimmt es zurück
  const done = up.of && outdated(plan, docs).find((x) => x.doc.id === up.of);
  if (up.of && (!guarded || worked)) { const next = mergeOwn(plan.buy, up.buy, buy); freely(() => edit(() => { if (done) update(plan, done.doc); if (next) plan.buy = next; else delete plan.buy; })); }
  if (done && (!guarded || worked)) { say(`„${done.doc.name}“ übernommen${done.count > 1 ? `, an allen ${done.count} Exemplaren` : ""}`); }
  sel = whole(up.sel, activeItems(plan), scope()); inRoom = plan.rooms?.some((r) => r.id === up.room) || up.room === NONE ? up.room : ""; show(); viewer.go(up.spot); tabs(); bar();
}
function openAssembly(of: string) { const d = docs.find((x) => x.id === of && x.level === "baugruppe"); const doc = d && d.updated >= plan.assemblies![of].updated ? d : restore(plan, of), buy = { ...doc.buy, ...plan.buy }; void enter(Object.keys(buy).length ? { ...doc, buy } : doc, false, of); }
/** Ein Rack, das noch lose im Design steht, wird zur Baugruppe und öffnet sich */
async function openRack(c: Item) {
  const items = [c, ...cargo([c.id], activeItems(plan), plan.parts)], { doc } = assembly(plan.parts[c.part].name, "rack", plan, items);
  // Gesperrt nur ansehen: Der Plan bleibt, wie er ist. Beim Entsperren öffnet das Rack richtig
  if (guarded) { await enter(slim(doc)); peek = c.id; show(); savedText(); return; }
  try { await store.save(doc); } catch (e) { fail("Rack bearbeiten", e); return; }
  edit(() => adopt(plan, items, doc)); sel = items.map((i) => i.id); await reload(); openAssembly(doc.id);
}
function openComponent(p: Part) {
  const d = docs.find((x) => x.level === "komponente" && partOf(x).id === p.id); if (d) { void enter(d); return; }
  // Datei der Komponente fehlt hier: aus dem Stand im Plan wiederherstellen
  const c = component(p.name, p.make!.kind === "blende" || p.make!.kind === "gehaeuse" ? "rack" : "sonstiges", p.layer, p.make!); c.id = p.id.replace(/^eigen_/, ""); c.parts = { [p.id]: structuredClone(p) }; c.items[0].part = p.id; c.files = plan.files; void enter(slim(c), true);
}
function openItem(i?: Item): boolean {
  if (!i || plan.level === "komponente") return false;
  if (openArray(i.id) || (!i.asm && openWall(i.id))) return true;
  const g = outer(i, scope()); if (g) { enterGroup(g); sel = grab([i.id]); show(); return true; }
  const c = !plan.level && !i.asm && rackOf(i);
  if (i.asm) openAssembly(i.asm.of); else if (c && !c.asm) void openRack(c); else if (faced(plan.parts[i.part])) openFace(i.id); else if (plan.parts[i.part].make) openComponent(plan.parts[i.part]); else return openStage(i) || openTruss(i);
  return true;
}
/** Podeste samt Geländer und Treppe öffnen von oben */
function openStage(i: Item): boolean {
  const P = plan.parts, near = activeItems(plan).filter((x) => P[x.part].layer === "buehne"); if (P[i.part].layer !== "buehne" || truss) return false;
  const on = isDeck(P[i.part]) ? i.id : [...connected(i.id, near, P)].find((id) => isDeck(P[near.find((x) => x.id === id)!.part])); if (!on) return false;
  if (isStage()) setView("oben"); else if (plan.level) return false; else openDecks([on]); return true;
}
/** Traversen mit allem, was daran hängt, für sich in 3D. Der Rest liegt blass dahinter */
function openTruss(i: Item): boolean {
  if (plan.level || truss) return false; const mine = trussOf(i.id, inRoom ? inside(plan, inRoom) : activeItems(plan), plan.parts); if (!mine.size) return false;
  const spot = viewer.spot(); truss = { others: new Set(activeItems(plan).filter((x) => !mine.has(x.id)).map((x) => x.id)), spot }; sel = [i.id]; setView("3d"); viewer.fit(); return true;
}
function leaveTruss(back = true) { if (!truss) return; const { spot } = truss; truss = null; sel = []; if (!back) return; if (viewer.view !== spot.view) setView(spot.view); show(); viewer.go(spot); bar(); }
/** Eigene Komponenten bringen ihre 3D-Datei mit */
function bring(p: Part) { const f = docs.find((d) => d.level === "komponente" && partOf(d).id === p.id)?.files; if (f) plan.files = { ...plan.files, ...f }; }
function put(doc: Plan) {
  if (doc.level === "komponente") { add([{ part: partOf(doc), count: 1 }]); return; }
  const known = !!plan.assemblies?.[doc.id]; let made: Item[] = [];
  edit(() => { made = insert(plan, doc, [0, 0, 0]); const now = new Set(made.map((i) => i.id)), rest = activeItems(plan).filter((i) => !now.has(i.id)), b = bounds(made, plan.parts), all = bounds(rest, plan.parts), c = viewer.center();
    if (inRoom) { for (const i of made) { i.pos = [i.pos[0] + Math.round(c[0]), i.pos[1], i.pos[2] + Math.round(c[2])]; if (i.aim) i.aim = [i.aim[0] + Math.round(c[0]), i.aim[1], i.aim[2] + Math.round(c[2])]; } into(made); sel = made.map((i) => i.id); return; }
    const at = rest.length ? [all.max.x + 500 - b.min.x, 0, (all.min.z + all.max.z) / 2] : [c[0], 0, c[2]];
    for (const i of made) { i.pos = i.pos.map((x, k) => x + Math.round(at[k])) as Vec3; if (i.aim) i.aim = i.aim.map((x, k) => x + Math.round(at[k])) as Vec3; } sel = made.map((i) => i.id); });
  if (!inRoom) viewer.fit(); if (known && outdated(plan, [doc]).length) say("Eingesetzt im Stand der anderen Exemplare, siehe Hinweis links");
}
/** Bringt Neues in den offenen Raum */
function into(items: Item[]) { const r = plan.rooms?.find((x) => x.id === inRoom); if (!r || !items.length) return; const d = pull(plan, r, items); for (const i of items) { i.pos = i.pos.map((x, k) => x + d[k]) as Vec3; if (i.aim) i.aim = i.aim.map((x, k) => x + d[k]) as Vec3; } }
const fail = (title: string, e: unknown) => frame(title, h("p", { className: "note" }, (e as Error).message));
const shelfOn = {
  docs: () => docs, filter: () => filter, setFilter(k: Kind | "") { filter = k; left(); },
  edit: (d: Plan) => void enter(d), insert: put,
  async copy(d: Plan) { const c = renew(d); c.name += " (Kopie)"; if (c.level === "komponente") partOf(c).name = c.name; c.updated = new Date().toISOString(); try { await store.save(c); await reload(); } catch (e) { fail("Kopieren", e); } },
  async remove(d: Plan) { try { await store.remove(d.id); await reload(); } catch (e) { fail("Löschen", e); } },
  /** `alone`: ohne das offene Design darunter */
  rack: (alone = false) => { frame("Neues Rack", ...newRack(housings(), (name, part, rail) => {
    const doc: Plan = { ...emptyPlan(name), level: "baugruppe", kind: "rack", parts: { [part.id]: structuredClone(part) }, items: [{ id: newId(), part: part.id, pos: [0, stand(part), 0], rot: [0, 0, 0, 1], ...(rail ? { rail } : {}) }] };
    dialog.close(); if (alone) openSolo(doc, true); else void enter(doc, true);
  })); },
  load: () => loadRacks(), examples: () => void exampleRacks(),
  housing: () => void enter(component("Neues Rackgehäuse", "rack", "racks", { kind: "gehaeuse", he: 6, w: 550, d: 600, pad: 30, use: 450, rear: "optional", free: true }), true),
  assembly: () => void enter({ ...emptyPlan("Neue Baugruppe"), level: "baugruppe", kind: filter || "sonstiges" }),
  panel: (alone = false) => { const doc = component("Neue Rackblende", "rack", "racks", { kind: "blende", he: 1, thick: 2, cutouts: [] }); if (alone) openSolo(doc, true); else void enter(doc, true); },
  async gdtf(files: File[]) {
    const bad: string[] = []; let doc: Plan | null = null, n = 0;
    for (const f of files) try { const d = await readLamp(f), old = docs.find((x) => x.id === d.id); doc = old ?? d; if (!old) await store.save(d); n++; } catch (e) { bad.push(`${f.name}: ${(e as Error).message}`); }
    await reload(); if (bad.length) frame("GDTF-Datei", ...bad.map((t) => h("p", { className: "note" }, t))); else if (doc && n === 1) await enter(doc); else say(`${n} Geräte eingelesen, sie stehen unter „Eigene Komponenten“`);
  },
  box: () => void enter(component("Neuer Kasten", filter || "sonstiges", "sonstiges", { kind: "kasten", size: [600, 400, 400] }), true),
  async model(f: File) { try { const { make, data } = await readModel(f), c = component(f.name.replace(/\.glb$/i, ""), filter || "sonstiges", "sonstiges", make); c.files = { [make.file]: data }; await enter(c, true); } catch (e) { fail("3D-Datei", e); } },
};
/** Projekte der Rack-Manufaktur als Baugruppen übernehmen */
function loadRacks(files?: File[]) {
  const title = "Aus der Rack-Manufaktur"; if (!lib.keys.size) { frame(title, h("p", { className: "note" }, "Die Library ist nicht erreichbar. Ohne sie fehlen Gehäuse und Geräte, bitte später noch einmal versuchen.")); return; }
  rackImport({ parts: lib.parts, keys: lib.keys, connectors: () => lib.connectors(), wiring: () => lib.wiring(), inlays: () => lib.inlays(), sysboxx: () => lib.sysboxx(), docs: () => docs, show: (...kids) => frame(title, ...kids), async take(list) {
    for (const d of list) await store.save(d);
    area = "baugruppe"; filter = ""; await reload(); dialog.close(); if (list.length === 1) await enter(list[0]); else if (home.open) await home.update(); say(list.length === 1 ? `„${list[0].name}“ übernommen` : `${list.length} Racks übernommen`);
  } }, files);
}
/** Fertige Racks zum Übernehmen, aus Geräten der Library (public/vorlagen/racks.json, Format der Rack-Manufaktur) */
async function rackSamples() {
  const r = await fetch("/vorlagen/racks.json").catch(() => null), list = r?.ok ? ((await r.json()) as { info: string; rack: RackProject }[]) : [], cons = await lib.connectors().catch(() => null), cables = (await lib.wiring().catch(() => null))?.cables, inserts = (await lib.inlays().catch(() => null))?.inlays, plates = await lib.sysboxx().catch(() => null);
  if (!list.length || !lib.keys.size || !cons) throw new Error("Die Beispiele brauchen die Geräte der Library, und die ist nicht erreichbar. Bitte später noch einmal versuchen.");
  return { list, build(p: RackProject): Plan { const { imported, notes, ...doc } = fromRack(p, lib.parts, lib.keys, cons, cables, inserts, plates); return notes ? { ...doc, notes } : doc; } };
}
async function exampleRacks() {
  const title = "Beispielracks", s = await rackSamples().catch((e) => { fail(title, e); return null; }); if (!s) return;
  const take = async (p: RackProject) => { const d = s.build(p); dialog.close(); area = "baugruppe"; await enter(d, true); };
  frame(title, h("p", { className: "muted" }, "Jedes Beispiel wird eine eigene Baugruppe, die du danach frei ändern kannst."), h("ul", { id: "rack-examples" }, ...s.list.map(({ info, rack }) => h("li", {}, h("span", {}, h("b", {}, titleOf(rack)), h("br"), h("small", { className: "muted" }, info)), h("button", { onclick: () => void take(rack) }, "Übernehmen")))));
}
/** Einlagen für Schubladen, nachgeladen beim ersten Blick auf eine */
let inlays: Inlays | null = null, asked = 0, sys: Sysboxx | null = null, askedSys = 0;
function needSys() { if (sys || Date.now() - askedSys < 30000) return; askedSys = Date.now(); void lib.sysboxx().then((d) => { sys = d; show(); }, () => {}); }
function needInlays() { if (inlays || Date.now() - asked < 30000) return; asked = Date.now(); void lib.inlays().then((d) => { inlays = d; show(); }, () => {}); }
/** Gehäuse aus der Library und eigene */
const housings = () => [...lib.parts.values()].filter((p) => p.bay && !p.bay.dolly);
/** Fragt nach Name und Art und macht aus der Auswahl eine Baugruppe */
function saveAssembly() {
  const items = chosen(), inner = items.some((i) => i.asm), name = h("input", { id: "asm-name", value: "", placeholder: "z. B. Licht-Rack oder Front-Truss", "aria-label": "Name der Baugruppe" }), kind = h("select", { id: "asm-kind" }, ...kinds("sonstiges"));
  const go = async () => {
    const title = name.value.trim(); if (!title) { name.focus(); return; }
    const { doc } = assembly(title, kind.value as Kind, plan, items);
    try { await store.save(doc); } catch (e) { fail("Baugruppe speichern", e); return; }
    edit(() => adopt(plan, items, doc)); sel = whole(items.map((i) => i.id), plan.items, scope()); await reload(); dialog.close(); show(); say(`Baugruppe „${title}“ gespeichert`);
  };
  frame("Als Baugruppe speichern", h("p", { className: "muted" }, `${items.length} Teile werden eine Baugruppe und lassen sich danach als Ganzes setzen und bearbeiten.${inner ? " Enthaltene Baugruppen gehen darin auf." : ""}`),
    h("div", { className: "choice" }, h("label", {}, "Name", name)), h("div", { className: "choice" }, h("label", {}, "Art", kind)), h("div", { className: "row" }, h("button", { className: "main", onclick: () => void go() }, "Speichern")));
  name.onkeydown = (e) => { if (e.key === "Enter") void go(); }; name.focus();
}
function remake(f: (p: Part) => { p?: Partial<Part>; make?: Make }) { edit(() => { const old = partOf(plan), c = f(old); plan.parts[old.id] = build({ ...old, ...c.p }, c.make ?? old.make!); }); }

// ---------- Handgriffe ----------
/** Setzt Teile in den Plan: an das ausgewählte Teil oder das zuletzt gesetzte, sonst frei daneben */
function add(list: { part: Part; count: number; article?: string }[]) {
  if (refused()) return;
  if (plan.level === "komponente") return;
  const at = sel.length === 1 ? sel[0] : "", made: string[] = [];
  edit(() => {
    for (const { part, count, article } of list) {
      if (!plan.parts[part.id]) { plan.parts[part.id] = structuredClone(part); bring(part); }
      for (let n = 0; n < count; n++) { const item = berthed(part) ?? place(part, [made.at(-1), at, berth?.c]); if (article) item.article = article; plan.items.push(item); made.push(item.id); }
    }
    if (inRoom) { const at = placed(plan); into(plan.items.filter((i) => made.includes(i.id) && at.get(i.id) !== inRoom)); } sel = made;
  }); berth = null;
  if (made.length > 1) say(`${made.length} Teile hinzugefügt`); offer(made);
}
/** Ein Gerüst nach Maß, neben das, was schon steht. Eingestellt wird es danach rechts */
async function newScaffold() {
  if (refused()) return; await libReady; const s = PRESETS[0].make();
  try { edit(() => { const box = plan.items.length ? bounds(activeItems(plan), plan.parts) : null, x = box ? Math.ceil((box.max.x + 2500) / 100) * 100 : 0; sel = addScaffold(plan, s, [x, 0, 0], [0, 0, 0, 1], `Gerüst ${Object.values(plan.groups ?? {}).filter((g) => g.scaffold).length + 1}`, (id) => lib.parts.get(id), newId); }); viewer.fit(); }
  catch (e) { say((e as Error).message); }
}
/** Einstellungen, wenn die Auswahl genau ein Gerüst enthält */
function scaffolding(items: Item[]): Child[] {
  const ids = [...new Set(items.flatMap((i) => (i.group && plan.groups?.[i.group]?.scaffold ? [i.group] : [])))], id = ids[0], now = ids.length === 1 && scaffoldOf(plan, id); if (!now || inGroup === id) return [];
  return scaffoldPanel(now, { parts: plan.parts, locked: now.items.some((i) => i.locked), set: (s, view) => { edit(() => { const keep = sel.filter((x) => !now.items.some((i) => i.id === x)), made = rebuild(plan, id, s, (p) => lib.parts.get(p), newId); if (made) sel = [...keep, ...made]; else say("Dafür fehlen Teile aus der Library"); }); if (view) viewer.fit(); } });
}
function place(part: Part, near: (string | undefined)[]): Item {
  const item: Item = { id: newId(), part: part.id, pos: [0, 0, 0], rot: [0, 0, 0, 1] }, all = activeItems(plan), first = near.map((id) => all.find((i) => i.id === id)).find((i) => i);
  if (units(part)) {   // in das Rack, an dem gerade gearbeitet wird, sonst in das einzige im Plan
    const list = cases(all, plan.parts), at = first && slotOf(first, all, plan.parts), c = at?.case ?? list.find((x) => x === first) ?? (list.length === 1 ? list[0] : undefined), side = at?.side ?? "vorn", other = side === "vorn" ? "hinten" : "vorn", pose = c && nextSlot(part, c, all, plan.parts, side), turned = c && !pose && nextSlot(part, c, all, plan.parts, other);
    if (pose) return Object.assign(item, pose); if (turned) { say(`${side === "vorn" ? "Vorn" : "Hinten"} ist kein Platz mehr, „${part.name}“ sitzt ${other}`); return Object.assign(item, turned); }
    if (c) say(`Im Rack ist kein Platz mehr für „${part.name}“, es steht daneben`);
  } else for (const t of [...(first ? [first, ...all.filter((x) => onTray(first, x, plan.parts))] : []), ...all]) {
    const pose = !t.locked && trayPlace({ ...item, pos: t.pos, rot: t.rot }, t, all, plan.parts, -FRONT); if (pose) return Object.assign(item, pose);
  }
  for (const id of near) { const at = plan.items.find((i) => i.id === id), pose = at && attach(item, at, activeItems(plan), plan.parts); if (pose) return Object.assign(item, pose); }
  // frei stehend neben dem, was schon da ist
  const reach = (i: Item, k: 0 | 2) => { const p = plan.parts[i.part].size, side = Math.abs(i.rot[1]) > 0.38 && Math.abs(i.rot[1]) < 0.93 ? 2 - k : k; return (p[side] + part.size[k]) / 2 - 1; };
  const c = viewer.center(), busy = (x: number) => activeItems(plan).some((i) => Math.abs(i.pos[0] - x) < reach(i, 0) && Math.abs(i.pos[2] - z) < reach(i, 2)), z = Math.round(c[2] / 500) * 500;
  let x = Math.round(c[0] / 500) * 500; while (busy(x)) x += 500;
  // Lampen starten über der Bühne, damit man sie an eine Traverse ziehen kann
  item.pos = [x, part.origin === "top" ? deckHeight : part.clamp && !part.clamps?.every((c) => slides(part, c.part)) ? 2500 : -extent(part).min[1], z];
  return item;
}
let said = 0;
/** Kurze Meldung über der Zeichenfläche */
function say(t: string) { if (home.open) { home.say(t); return; } $("hint").textContent = t; clearTimeout(said); said = window.setTimeout(() => { if ($("hint").textContent === t) $("hint").textContent = ""; }, 3000); }
/** Auswahl samt dem Inhalt von Gehäusen und Wannen: was beim Bewegen und Kopieren mitgeht */
const loaded = () => { const c = chosen(); return [...c, ...cargo(c.map((i) => i.id), activeItems(plan), plan.parts)]; };
/** Im Design wird ein lose gebautes Rack immer als Ganzes gewählt, geändert wird es im eigenen Editor */
const rackOf = (i: Item) => { const act = activeItems(plan), t = act.find((x) => onTray(i, x, plan.parts)); return plan.parts[i.part].bay ? i : slotOf(t ?? i, act, plan.parts)?.case; };
function racked(ids: string[]): string[] { const act = activeItems(plan), out = new Set(ids); for (const i of act) if (out.has(i.id) && !i.asm) { const c = rackOf(i); if (c && !c.asm) { out.add(c.id); for (const x of cargo([c.id], act, plan.parts)) out.add(x.id); } } return [...out]; }
/** Das eine ausgewählte Teil, wenn es im Rack eingebaut ist */
const mounted = (): Slot | null => { const c = chosen(); return c.length === 1 ? slotOf(c[0], activeItems(plan), plan.parts) : null; };
const chosen = () => activeItems(plan).filter((i) => sel.includes(i.id));
/** Gesperrtes bleibt stehen. Ergebnis: ob die Änderung unterbleiben muss */
function held(items: Item[]): boolean {
  const n = items.filter((i) => i.locked).length; if (!n) return false;
  say(items.length === 1 ? "Gesperrt. Entsperren mit Taste S oder Rechtsklick" : `${n} von ${items.length} Teilen ${n === 1 ? "ist" : "sind"} gesperrt, die Auswahl bleibt stehen`); show(); return true;
}
function apply(poses: Map<string, Pose>) { if (plan.level === "komponente") { show(); return; } if (held(plan.items.filter((i) => { const p = poses.get(i.id); return p && (p.pos.some((x, k) => Math.abs(x - i.pos[k]) > 0.05) || p.rot.some((x, k) => Math.abs(x - i.rot[k]) > 1e-5) || (p.joints && JSON.stringify(p.joints) !== JSON.stringify(i.joints ?? {}))); }))) return; edit(() => { for (const i of plan.items) Object.assign(i, poses.get(i.id) ?? {}); }); }
/** Auswahl samt allem, was fest damit verbunden ist oder in Gehäusen und auf Wannen mitfährt */
function movers(): Item[] { const all = activeItems(plan), on = new Set(rigid(whole(sel, all, scope()), all)), list = all.filter((i) => on.has(i.id)); return [...list, ...cargo(on, all, plan.parts)]; }
function rotate(axis: Vector3, deg: number) {
  const items = movers(); if (!items.length) return;
  const c = viewer.pivot(chosen());
  apply(moved(items, Viewer.turn(axis, deg), c, c));
}
/** Wechselt ein eingebautes Teil zwischen vorn und hinten */
function turnOver(s: Slot) { if (held([s.item])) return; const had = railOf(s.case, plan.parts[s.case.part].bay!) !== null; let ok = false; edit(() => { ok = moveTo(s, s.side === "vorn" ? "hinten" : "vorn", s.u, activeItems(plan), plan.parts); }); say(ok ? had ? `Jetzt ${s.side === "vorn" ? "hinten" : "vorn"} eingebaut` : "Hinten eingebaut, hintere Schiene ergänzt" : "Dieses Gehäuse hat hinten keine Schiene"); }
/** Schiebt ein eingebautes Teil auf den nächsten freien Platz */
function hop(s: Slot, up: boolean, by: number) { if (held([s.item])) return; const items = activeItems(plan), u = stepTo(s, up, by, items, plan.parts); if (u === null) say(up ? "Darüber ist kein Platz" : "Darunter ist kein Platz"); else edit(() => { moveTo(s, s.side, u, items, plan.parts); }); }
function shift(d: Vec3) { const c = new Vector3(), items = movers(); if (items.length) apply(moved(items, new Quaternion(), c, new Vector3(...d))); }
/** Stellt eine Bewegungsachse ein, bei einem hängenden Array samt Auspendeln */
function drive(id: string, key: string, value: number) {
  const items = activeItems(plan), axis = axesOf(id, items, plan.parts).find((a) => a.key === key); if (!axis) return;
  const poses = adjust(axis, value, items, plan.parts); if (items.some((i) => i.locked && poses.has(i.id))) { say("Daran sitzt ein gesperrtes Teil, es bleibt alles stehen"); return; }
  for (const i of plan.items) Object.assign(i, poses.get(i.id) ?? {});
}

// ---------- Fest verbinden ----------
type Ask = "fragen" | "immer" | "nie";
/** Eingebettet ohne eigenen Speicher wirft schon der Zugriff */
const stored = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
let ask: Ask = ["immer", "nie"].includes(stored("vision.link") ?? "") ? stored("vision.link") as Ask : "fragen";
const askBox = $("ask");
/** Podeste greifen ohnehin ineinander, dort lohnt keine Frage */
const joinable = (m: Mate) => !m.system.startsWith("frame-") && !m.system.startsWith("oeffnung-");
const nameOf = (id: string) => plan.parts[plan.items.find((i) => i.id === id)!.part].name;
const matesOf = (ids: Set<string>) => mates(activeItems(plan), plan.parts).filter((m) => ids.has(m.a.item) !== ids.has(m.b.item) && joinable(m));
function joinAll(list: Mate[], on = true) { edit(() => { for (const m of list) link(plan.items, m, on); }); }
/** Fragt nach dem Ansetzen, ob die Punkte fest verbunden werden sollen. Wer weiterarbeitet, lässt sie lose */
function offer(ids: Iterable<string>) {
  askBox.hidden = true; if (ask === "nie") return;
  const on = new Set(ids), list = matesOf(on).filter((m) => !linked(plan.items, m)); if (!list.length) return;
  if (ask === "immer") { joinAll(list); return; }
  const to = [...new Set(list.map((m) => nameOf(on.has(m.a.item) ? m.b.item : m.a.item)))];
  const done = (yes: boolean) => () => { askBox.hidden = true; if (yes) { joinAll(list); say("Fest verbunden. Bewegungsachsen bleiben verstellbar"); } };
  askBox.replaceChildren(h("span", {}, to.length === 1 ? `Fest mit „${to[0]}“ verbinden?` : `Fest mit ${to.length} Teilen verbinden?`), h("button", { className: "main", title: "Eingabetaste", onclick: done(true) }, "Verbinden"), h("button", { onclick: done(false) }, "Lose lassen")); askBox.style.bottom = `${$("bar").offsetHeight + 24}px`; askBox.hidden = false;
}
addEventListener("pointerdown", (e) => { if (!askBox.contains(e.target as Node)) askBox.hidden = true; }, true);
// ---------- Lasten ----------
const kilo = (n: number) => `${n.toLocaleString("de", { maximumFractionDigits: 1 })} kg`;
const PROOF = "Vergleich mit Herstellerangaben, ohne Wind. Ersetzt keinen Standsicherheitsnachweis.";
/** Beschreibt ein Traversenfeld */
const fieldText = (f: Field) => `${f.span ? `Feld ${f.span.toLocaleString("de", { maximumFractionDigits: 2 })} m` : "Feld"}: ${kilo(f.kg)}${f.limit ? `, laut Tabelle ${kilo(f.limit)} als Einzellast in der Mitte` : ""}`;
/** Was an der Zahl fehlt oder angenommen ist */
const gaps = (l: Load) => [l.missing && `${l.missing} ${l.missing === 1 ? "Teil" : "Teile"} ohne Gewichtsangabe`, l.truss ? [...new Set(l.fields?.filter((f) => f.state !== "fits" && f.why).map((f) => f.why))].slice(0, 3).join(", ") || (l.fields?.length ? "" : "keine gerade Traverse erkannt") : !l.limit && "keine Traglast hinterlegt", l.guess && "Verteilung auf mehr als zwei Punkte ist nur gleichmäßig angesetzt", l.tips && "der Schwerpunkt liegt außerhalb der Haltepunkte", ...l.open].filter(Boolean).join(", ");
const carried = (l: Load) => `${l.missing ? "mindestens " : ""}${kilo(l.kg)}${l.limit ? ` von ${kilo(l.limit)}, ${Math.round((l.kg / l.limit) * 100)} %` : ""}`;
function loadOf(one: Item, list: Load[]): Child[] {
  const l = list.find((x) => x.ids.includes(one.id)); if (!l) return [];
  const f = l.fields?.find((x) => x.ids.includes(one.id));
  if (f) return [h("p", { className: f.state === "fits" ? "note info" : f.state === "over" ? "note over" : "note", id: "load", title: PROOF }, h("b", {}, f.state === "over" ? "Überlast. " : ""), `${fieldText(f)}.${f.why ? ` ${f.state === "over" ? "Das ist " : "Nicht geprüft: "}${f.why}.` : " Gilt für mittige Last, Einleitung an einzelnen Gurten ist nicht geprüft."}`)];
  const why = gaps(l); return [h("p", { className: l.state === "fits" ? "note info" : l.state === "over" ? "note over" : "note", id: "load", title: PROOF }, h("b", {}, l.state === "over" ? "Überlast. " : l.warn ? "Achtung. " : ""), `${l.beam ? `„${nameOf(l.beam)}“ trägt als am stärksten belastetes Teil` : l.truss && l.ids.length > 1 ? "Die Konstruktion trägt" : l.scaffold ? "Das Gerüst trägt" : "Trägt"} ${carried(l)}.${l.lean ? ` Kraft im Strang bei ${l.lean}° Neigung.` : ""}${l.note ? ` Hersteller: ${l.note}.` : ""}${why ? ` Offen: ${why}.` : ""}`)];
}
/** Hält den Satz zur Last beim Ziehen am Regler aktuell */
function reweigh(one: Item) { const old = document.getElementById("load"), now = loadOf(one, loads(activeItems(plan), plan.parts, plan.lift))[0]; if (old && now instanceof Node) old.replaceWith(now); }
/** Streifen unter dem Regler: rot, wo es zu viel wird, orange, wo der Hersteller nichts belegt */
function zones(a: Axis, all: Item[]): Node[] {
  const list = stretches(a, all, plan.parts, plan.lift); if (!list) return [];
  const at = (v: number) => `${(((v - a.min) / (a.max - a.min)) * 100).toFixed(1)}%`, size = (v: number) => label(a) ? `${label(a)} ${count(a, v)}` : `${Math.round(v + a.zero).toLocaleString("de")}${a.kind === "slide" ? " mm" : "°"}`, color = { over: "var(--sc-bad-solid)", warn: "var(--sc-warn)" };
  const bad = list.filter((s) => s.alarm), words = bad.map((s) => `${s.from <= a.min ? (s.to >= a.max ? "Überall" : `Bis ${size(s.to)}`) : s.to >= a.max ? `Ab ${size(s.from)}` : `${size(s.from).replace(/ mm$/, "")} bis ${size(s.to)}`} ${s.alarm === "over" ? "überlastet" : "vom Hersteller nicht belegt"}`);
  return [h("div", { className: "zones", style: `background:linear-gradient(90deg,${list.map((s) => { const c = s.alarm ? color[s.alarm] : "var(--sc-ok)"; return `${c} ${at(s.from)} ${at(s.to)}`; }).join(",")})` }), h("small", { className: "zone-text" }, `${words.map((w, k) => (k ? w[0].toLowerCase() + w.slice(1) : w)).join(", ")}.`)];
}
/** Übersicht: Überlast zuerst, danach was sich nicht beurteilen lässt */
/** Podeste über ihrer Flächenlast und Stehendes, dessen Schwerpunkt neben den Füßen liegt */
const worst = (g: Ground): { ids: string[]; text: string }[] => [...g.decks.filter((d) => d.state === "over").map((d) => ({ ids: [d.id], text: `${kilo(d.kg)} von ${kilo(d.limit!)} Flächenlast` })), ...g.standing.filter((s) => s.tip === "over").map((s) => ({ ids: s.ids, text: `kippt: Schwerpunkt ${(-s.edge!).toLocaleString("de")} mm neben der Standfläche` }))];
const tipText = (s: Standing) => (s.tip === undefined ? "" : s.tip === "over" ? `Kippt: Der Schwerpunkt liegt ${(-s.edge!).toLocaleString("de")} mm neben der Standfläche` : s.edge! < 0 ? "Der Schwerpunkt liegt nah am Rand, ob es sicher steht, hängt von der Stellung der Beine ab" : `Der Schwerpunkt liegt mindestens ${s.edge!.toLocaleString("de")} mm innerhalb der Standfläche${s.tip === "open" ? ", ohne die Teile, deren Gewicht fehlt" : ""}`);
/** Bodenlast, Kippen und Flächenlast für das ausgewählte Teil */
function groundOf(one: Item, g: Ground): Child[] {
  const d = g.decks.find((x) => x.id === one.id); if (d) return [h("p", { className: d.state === "over" ? "note over" : d.state === "open" ? "note" : "note info", id: "deck-load", title: PROOF }, h("b", {}, d.state === "over" ? "Überlast. " : ""), `Darauf stehen ${d.missing ? "mindestens " : ""}${kilo(d.kg)}${d.limit ? ` von ${kilo(d.limit)} Flächenlast` : ""}.${d.why.length ? ` Offen: ${d.why.join(", ")}.` : ""}`)];
  const s = g.standing.find((x) => x.ids.includes(one.id)); if (!s?.kg || (!s.bears && s.ids.length < 2 && !s.tip)) return [];
  return [h("p", { className: s.tip === "over" ? "note over" : s.tip === "open" ? "note" : "note info", id: "stands", title: PROOF }, `Steht mit ${s.missing ? "mindestens " : ""}${kilo(s.kg)} auf ${s.deck ? "dem Podest" : "dem Boden"}. ${tipText(s)}${s.tip ? ", ohne Wind und seitliche Kräfte." : ""}`)];
}
/** Hängende Geräte mit ihren Fangseilen. Ohne geplantes Seil reicht für die Darstellung ein kurzer Weg */
const secured = (act: Item[], list = loads(act, plan.parts)) => hanging(act, plan.parts, list);
const rope = (list: Hung[], on: boolean) => edit(() => { for (const h of list) { if (!on) delete h.item.safety; else h.item.safety ??= { len: lengthFor(h), ...(ropeKg ? { kg: ropeKg } : {}) }; } });
/** Zuletzt eingetragenes zulässiges Gewicht, gilt für die nächsten Seile */
let ropeKg = 0;
function ropeOf(items: Item[], all: Hung[]): Child[] {
  const list = all.filter((h) => items.includes(h.item)); if (!list.length || list.length !== items.length || items.some((i) => i.locked)) return [];
  const have = list.filter((h) => h.safety), one = list.length === 1 ? list[0] : null; if (!have.length) return [h("div", { className: "row", id: "rope" }, h("span", { className: "muted" }, "Zweite Sicherung: keine"), h("button", { id: "rope-add", onclick: () => rope(list, true) }, list.length > 1 ? "Fangseile dazu" : "Fangseil dazu"))];
  const same = (f: (h: Hung) => number | undefined) => { const v = new Set(have.map(f)); return v.size === 1 ? String([...v][0] ?? "") : ""; }, set = (k: "len" | "kg", f: number) => (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber; edit(() => { for (const x of have) { const s = { ...x.item.safety! }; if (v > 0 && v * f <= 20000) s[k] = v * f; else if (k === "kg") delete s.kg; x.item.safety = s; } if (k === "kg") ropeKg = v > 0 ? v : 0; }); };
  const bad = have.find((x) => x.state === "bad"), say1 = bad ?? have.find((x) => x.state === "open") ?? have[0];
  return [h("section", { id: "rope" }, h("p", { className: "muted" }, one ? "Fangseil" : `${have.length} von ${list.length} mit Fangseil`), h("div", { className: "grid3" }, h("label", {}, "Länge cm", h("input", { type: "number", min: "1", step: "10", value: same((x) => x.safety!.len / 10), "data-key": "rope-len", onchange: set("len", 10) })), h("label", { title: "Zulässiges Gerätegewicht laut Hersteller des Seils" }, "Zulässig kg", h("input", { type: "number", min: "0", value: same((x) => x.safety!.kg), "data-key": "rope-kg", onchange: set("kg", 1) }))),
    h("p", { className: bad ? "note over" : "muted" }, `${one && one.drop !== undefined ? `Fallweg etwa ${Math.round(one.drop / 10)} cm. ` : ""}${bad ? "Reicht nicht: " : say1.state === "open" ? "Offen: " : "Gewicht passt: "}${say1.text}.`), h("div", { className: "row" }, have.length < list.length && h("button", { onclick: () => rope(list, true) }, "Fehlende ergänzen"), h("button", { id: "rope-del", onclick: () => rope(have, false) }, "Entfernen")))];
}
function ropePanel(all: Hung[]): Child[] {
  if (!all.length) return []; const none = all.filter((x) => !x.safety), bad = all.filter((x) => x.state === "bad"), open = all.filter((x) => x.state === "open"), pick = (l: Hung[], text: string) => l.length ? h("li", {}, h("button", { className: "link", title: "Im Plan auswählen", onclick: () => { sel = l.map((x) => x.item.id); show(); } }, text)) : null;
  return [h("details", { id: "ropes", open: bad.length > 0 }, h("summary", {}, `Fangseile: ${all.length - none.length} von ${all.length} hängenden Geräten`), h("ul", { className: "loads" }, pick(bad, `${bad.length} zu kurz oder zu schwach`), pick(open, `${open.length} mit fehlender Angabe`), pick(none, `${none.length} ohne Fangseil`)),
    none.length ? h("div", { className: "row" }, h("button", { id: "ropes-add", title: "Kürzeste passende Länge je Gerät", onclick: () => rope(none, true) }, "Fehlende ergänzen")) : null, h("p", { className: "muted" }, "Fangseile zählen in der Materialliste, tragen in der Rechnung aber nichts. Fallweg und Stoß beim Auffangen sind nicht bewertet."))];
}
function loadPanel(list: Load[], g: Ground, act: Item[]): Child[] {
  const floor = g.standing.filter((s) => !s.deck && s.kg >= 1), hot = worst(g), motors = act.some((i) => plan.parts[i.part].strands?.length); if (!list.length && !floor.length && !g.decks.length) return [];
  const group = (state: Load["state"]) => { const m = new Map<string, Load[]>(); for (const l of list) if (l.state === state) { const k = l.scaffold ? "Gerüst" : l.truss ? "Traversenkonstruktion" : nameOf(l.ids[0]); (m.get(k) ?? m.set(k, []).get(k)!).push(l); } return [...m]; };
  const rows = (state: Load["state"]) => h("ul", { className: "loads" }, ...group(state).map(([name, ls]) => { const top = ls.reduce((a, b) => (b.limit ? b.kg / b.limit : b.kg) > (a.limit ? a.kg / a.limit : a.kg) ? b : a); return h("li", {}, h("button", { className: "link", title: "Im Plan auswählen", onclick: () => { sel = ls.flatMap((l) => l.ids); show(); } }, `${ls.length > 1 ? `${ls.length} × ` : ""}${name}`), h("small", { className: "muted" }, `${ls.length > 1 ? `${ls.some((l) => l.kg !== top.kg) ? "höchstens belastet: " : "je "}` : ""}${carried(top)}${gaps(top) ? `. ${state === "open" ? "Offen" : "Dazu"}: ${gaps(top)}` : ""}`)); }));
  const n = (s: Load["state"]) => list.filter((l) => l.state === s).length, over = n("over"), open = n("open"), fits = n("fits"), pick = (ids: string[], name: string, text: string) => h("li", {}, h("button", { className: "link", title: "Im Plan auswählen", onclick: () => { sel = ids; show(); } }, name), h("small", { className: "muted" }, text));
  const what = (s: Standing) => (s.ids.some((x) => plan.parts[plan.items.find((i) => i.id === x)!.part].layer === "geruest") ? "Gerüst" : s.ids.some((x) => plan.parts[plan.items.find((i) => i.id === x)!.part].docks.some((d) => d.system.startsWith("truss-"))) ? "Traversenkonstruktion" : nameOf(s.ids[0])), same = new Map<string, Standing[]>(); for (const s of floor) { const k = `${what(s)}|${s.kg}`; (same.get(k) ?? same.set(k, []).get(k)!).push(s); }
  return [h("h2", {}, "Lasten"), over ? h("div", { className: "note over", id: "overload" }, h("b", {}, over === 1 ? "Ein Teil ist überlastet" : `${over} Teile sind überlastet`), rows("over")) : null,
    hot.length ? h("div", { className: "note over", id: "ground-over" }, h("b", {}, "Am Boden"), h("ul", { className: "loads" }, ...hot.map((x) => pick(x.ids, nameOf(x.ids[0]), x.text)))) : null,
    open ? h("details", { open: loadsOpen, ontoggle: (e: Event) => { loadsOpen = (e.target as HTMLDetailsElement).open; } }, h("summary", {}, `${open} nicht beurteilbar`), rows("open")) : null,
    fits ? h("details", {}, h("summary", {}, `${fits} unter der Herstellerangabe`), rows("fits")) : null,
    floor.length || g.decks.length ? h("details", { id: "ground" }, h("summary", {}, "Bodenlast und Podeste"), h("ul", { className: "loads" }, ...[...same.values()].slice(0, 12).map((l) => pick(l.flatMap((s) => s.ids), `${l.length > 1 ? `${l.length} × ` : ""}${what(l[0])}`, `${l.length > 1 ? "je " : ""}${l[0].missing ? "mindestens " : ""}${kilo(l[0].kg)}${l[0].missing ? `, ${l[0].missing} Teile ohne Gewichtsangabe` : ""}`)),
      g.decks.length ? pick(g.decks.map((d) => d.id), `${g.decks.length} Podeste mit Last`, `höchstens ${kilo(Math.max(...g.decks.map((d) => d.kg)))}${g.decks.some((d) => d.limit) ? ` von ${kilo(Math.min(...g.decks.flatMap((d) => d.limit ?? [])))} Flächenlast` : ""}`) : null), g.foot ? h("p", { className: "muted" }, `Rechnerisch bis etwa ${kilo(g.foot)} an einem Podestfuß, mit Podest und dem, was darauf steht. Publikum und Personen zählen nicht mit.`) : null) : null,
    motors ? h("label", { className: "lift", title: "Anfahren und Bremsen belasten mehr als die ruhende Last. Den Faktor nennt der Hersteller oder die Vorschrift, nach der du arbeitest" }, "Zuschlag Kettenzüge", h("input", { type: "number", id: "lift", min: "0", max: String((LIFT[1] - 1) * 100), step: "5", value: String(Math.round(((plan.lift ?? 1) - 1) * 100)), "data-key": "lift", onchange: (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber; if (Number.isFinite(v) && v >= 0 && v <= (LIFT[1] - 1) * 100) edit(() => { if (v) plan.lift = 1 + v / 100; else delete plan.lift; }); else show(); } }), "%") : null,
    h("p", { className: "muted" }, `${PROOF}${plan.lift ? "" : motors ? " Gerechnet ist die ruhende Last." : ""}`)];
}
let loadsOpen = false;
/** Kettenglieder, die gleich statt quer liegen: Hinweis und Abhilfe. Gedreht wird das Teil mit allem, was fest daran ist, nur wenn es dadurch besser wird */
function crossed(one: Item): Child[] {
  const act = activeItems(plan), bad = clashes(act, plan.parts).filter((m) => m.a.item === one.id || m.b.item === one.id); if (!bad.length) return [];
  const turned = act.map((i) => (i.id === one.id ? { ...i, ...moved([i], Viewer.turn(new Vector3(0, 1, 0), 90), bad[0].at, bad[0].at).get(i.id)! } : i)), better = !one.locked && clashes(turned, plan.parts).filter((m) => m.a.item === one.id || m.b.item === one.id).length < bad.length && mates(turned, plan.parts).length >= mates(act, plan.parts).length;
  const names = [...new Set(bad.map((m) => nameOf(m.a.item === one.id ? m.b.item : m.a.item)))].join(" und ");
  return [h("div", { className: "note", id: "crossed" }, `Greift nicht in „${names}“: Beide liegen gleich, starre Glieder brauchen 90° zueinander. ${better ? "" : "Ein O-Ring oder ein zweiter Schäkel dazwischen löst das."}`, better && h("div", {}, h("button", { className: "main", onclick: () => edit(() => { Object.assign(one, turned.find((i) => i.id === one.id)!); }) }, "Um 90° drehen")))];
}
/** Woran das Teil sitzt, mit Schalter für fest oder lose */
function joins(one: Item): Child[] {
  const list = matesOf(new Set([one.id])), seen = new Map<string, Mate[]>(); for (const m of list) { const k = m.a.item === one.id ? m.b.item : m.a.item; (seen.get(k) ?? seen.set(k, []).get(k)!).push(m); }
  if (!seen.size) return [];
  return [h("h2", {}, "Sitzt an"), h("ul", { id: "joins" }, ...[...seen].slice(0, 12).map(([id, ms]) => { const on = ms.some((m) => linked(plan.items, m)); return h("li", {}, h("button", { className: "link", title: "Dieses Teil auswählen", onclick: () => { sel = [id]; show(); } }, nameOf(id)), h("button", { "aria-pressed": on, className: on ? "on" : "", title: on ? "Fest verbunden, bewegt sich gemeinsam. Klick löst die Verbindung" : "Nur angelegt. Klick verbindet fest", onclick: () => joinAll(ms, !on) }, on ? "fest" : "lose")); }))];
}
function stance(one: Item, part: Part): Child[] {
  const out: Child[] = [], hitch = hitchOf(part, one);
  if (hitch) {
    const load = hitch.docks.find((d) => d.axis[1] < 0), spots = seats(one, activeItems(plan), plan.parts);
    out.push(h("div", { className: "choice" }, h("label", {}, "Anschlagart", h("select", { id: "hitch", onchange: (e: Event) => { const id = (e.target as HTMLSelectElement).value; edit(() => { if (!hang(one, { hitch: id }, plan.items, activeItems(plan), plan.parts)) say("Daran hängt ein gesperrtes Teil, es bleibt alles stehen"); }); } }, ...part.hitches!.map((x) => h("option", { value: x.id, selected: x === hitch }, x.name)))),
      ...(spots.length > 1 ? [h("label", {}, "Sitzt an", h("select", { id: "seat", onchange: (e: Event) => { const s = spots[Number((e.target as HTMLSelectElement).value)]; edit(() => { if (!hang(one, { pos: s.pos }, plan.items, activeItems(plan), plan.parts)) say("Daran hängt ein gesperrtes Teil, es bleibt alles stehen"); }); } }, ...(spots.some((s) => s.on) ? [] : [h("option", { value: "", selected: true, disabled: true }, "bitte wählen")]), ...spots.map((s, k) => h("option", { value: String(k), selected: s.on }, s.name))))] : [])),
      h("p", { className: "muted" }, `${load ? `Last ${(-load.origin[1]).toLocaleString("de")} mm unter ${hitch.clamps.length ? "der Rohrmitte" : "dem Haken"}` : ""}${hitch.loadKg ? `, Traglast laut Hersteller ${hitch.loadKg.toLocaleString("de")} kg` : ""}. Angehängtes geht beim Wechsel mit.`));
  }
  const all = activeItems(plan), axes = axesOf(one.id, all, plan.parts), grip = part.beam ? couplerOf(one, all, plan.parts) : null, offers = grip ? couplers(part, lib.parts.values()) : [];
  if (grip && (offers.length || grip.clamp)) out.push(h("div", { className: "choice" }, h("label", {}, "Klemme", h("select", { id: "coupler", disabled: !!one.asm || !!one.twin, title: one.asm || one.twin ? "Gehört zu einer Baugruppe oder Vervielfältigung" : "", onchange: (e: Event) => { const to = offers.find((c) => c.clamp.id === (e.target as HTMLSelectElement).value) ?? null; reclamp(one, to); } },
    h("option", { value: "", selected: !grip.clamp }, "eingebaut"), ...(grip.clamp && !offers.some((c) => c.clamp.id === grip.clamp) ? [h("option", { value: grip.clamp, selected: true }, plan.parts[grip.clamp].name)] : []), ...offers.map((c) => h("option", { value: c.clamp.id, selected: c.clamp.id === grip.clamp }, `${c.clamp.name}${c.adapter ? ", mit Zapfen" : ""}`))))));
  if (axes.length) out.push(h("h2", {}, "Bewegen"));
  for (const a of axes) {
    const l = label(a), name = a.item === one.id || a.kind === "turn" ? a.name : `${a.name}, ${nameOf(a.item)}`, row = l ? slider(ctx, name, `${l}, 1 ist vorn`, count(a, a.value), [1, count(a, a.max), 1], count(a, 0), (v) => { drive(one.id, a.key, a.min + (v - 1) * a.step!); viewer.repose(); reweigh(one); }) : slider(ctx, name, a.kind === "slide" ? "mm" : "°", a.value + a.zero, [a.min + a.zero, a.max + a.zero, a.step ?? 1], a.kind === "turn" ? 0 : a.zero, (v) => { drive(one.id, a.key, v - a.zero); viewer.repose(); reweigh(one); });
    row.append(...zones(a, all)); out.push(row);
  }
  const hung = hungBy(one.id, all, plan.parts), array = arrayOf(one.id, all, plan.parts);
  if (array) out.push(h("div", { className: "row" }, h("button", { className: "main", id: "array-open", title: "Auch per Doppelklick", onclick: () => openArray(one.id) }, "Line-Array bearbeiten")));
  if (hung) {
    const side = array && sideOf(itemsOf(array), plan.parts, setupOf(array, plan.parts)), frame = plan.parts[plan.items.find((i) => i.id === hung.frame)!.part], limit = side ? side.limit : frame.loadKg, over = limit !== undefined && hung.kg > limit, n = hung.ids.size - 1 - (array?.press ? 1 : 0);
    out.push(h("p", { className: over ? "note" : "note info", id: "hung" }, `${n} ${n === 1 ? "Element" : "Elemente"}, ${hung.kg.toLocaleString("de", { maximumFractionDigits: 1 })} kg${hung.open ? ` ohne ${hung.open} Teil${hung.open > 1 ? "e" : ""} ohne Gewichtsangabe` : ""}. Der Flugrahmen neigt sich ${Math.abs(hung.tilt).toLocaleString("de")}° nach ${hung.tilt < 0 ? "oben" : "unten"}.${limit !== undefined ? ` ${over ? "Zu schwer: " : ""}${side ? `In Loch ${side.frame.hole} von ${holes(array!, plan.parts).count}` : "Er"} trägt ${side ? "er" : ""} laut Hersteller bis ${limit} kg.`.replace("trägt  ", "trägt ") : ""} Gerechnet mit dem Schwerpunkt in der Gehäusemitte, das ersetzt nicht das Prüfprogramm des Herstellers (${plannerOf(frame)}).`));
  }
  return out;
}
/** Wechselt die Klemme einer Lampe. Der Platz am Rohr und die Lichtrichtung bleiben */
function reclamp(one: Item, to: Coupler | null) {
  let ok = false;
  edit(() => { for (const p of to ? [to.clamp, ...(to.adapter ? [to.adapter] : [])] : []) if (!plan.parts[p.id]) { plan.parts[p.id] = structuredClone(p); bring(p); } ok = couple(plan.items, activeItems(plan), plan.parts, one.id, to, newId); });
  say(ok ? to ? `Hängt jetzt an „${to.clamp.name}“${to.adapter ? ` mit „${to.adapter.name}“` : ""}` : "Hängt wieder an der eingebauten Klemme" : "Die Klemme lässt sich hier nicht wechseln, ein Teil ist gesperrt");
}
function remove() {
  const items = chosen(), kept = items.filter((i) => i.locked), gone = new Set(items.filter((i) => !i.locked).map((i) => i.id));
  if (gone.size) edit(() => { plan.items = plan.items.filter((i) => !gone.has(i.id)); sel = kept.map((i) => i.id); });
  if (kept.length) say(kept.length === 1 ? "Ein gesperrtes Teil bleibt stehen" : `${kept.length} gesperrte Teile bleiben stehen`);
}
function duplicate() {
  const s = mounted(), next = s && nextSlot(s.part, s.case, activeItems(plan), plan.parts, s.side);
  if (next && !cargo([s.item.id], activeItems(plan), plan.parts).length) { const c = { ...copies([s.item], [0, 0, 0])[0], ...next }; edit(() => { plan.items.push(c); sel = [c.id]; }); return; }
  if (!loaded().length) return; edit(() => { const copy = copies(loaded(), [500, 0, 500], plan); plan.items.push(...copy); if (plan.level) renumber(plan.items, newId); sel = copy.map((i) => i.id); });
}
/** Ersetzt die ausgewählten Teile durch ein anderes aus der Library, auf Wunsch alle gleichen im Plan */
function exchange() {
  const items = chosen().filter((i) => !slotOf(i, activeItems(plan), plan.parts)), kind = items[0]?.part; if (!items.length || items.some((i) => i.part !== kind)) return;
  if (held(items)) return; if (items.some((i) => i.asm)) { say("Das Teil gehört zu einer Baugruppe. Dort lässt es sich ersetzen"); return; }
  const ids = new Set(items.map((i) => i.id)), old = plan.parts[kind], same = activeItems(plan).filter((i) => i.part === kind && !i.locked && !i.asm), folder = lib.entries.find((e) => e.id === kind)?.folder;
  picker.show(folder, { title: "Teil ersetzen", name: old.name, same: same.length > items.length ? same.length : 0, go(part, all) {
    if (part.id === kind) return; const list = (all ? same : items).map((i) => i.id); let loose = 0;
    edit(() => { if (!plan.parts[part.id]) { plan.parts[part.id] = structuredClone(part); bring(part); } for (const id of list) { const r = swap(plan.items, activeItems(plan), plan.parts, id, plan.parts[part.id]); if (r.has < r.had) loose++; } sel = [...ids]; });
    say(`${list.length === 1 ? "Ersetzt" : `${list.length} Teile ersetzt`}${loose ? `. ${loose === 1 && list.length === 1 ? "Es sitzt" : `${loose} davon sitzen`} nicht mehr an allem, woran vorher etwas saß, bitte prüfen` : ""}`);
  } });
}
/** Gruppe: hält Teile nur in diesem Plan zusammen. Gewählte Gruppen bleiben darin als Gruppen erhalten */
function group() { const ids = chosen().map((i) => i.id); if (ids.length < 2) { say("Zum Gruppieren mindestens zwei Teile auswählen, Umschalt wählt dazu"); return; } if (exactly(plan, chosen())) { say("Das ist schon eine Gruppe"); return; } let g = ""; edit(() => { g = makeGroup(plan, ids); }); say(`${groupName(plan, g)} mit ${ids.length} Teilen`); }
/** Oberste Gruppen in der Auswahl */
const groupsOf = (items: Item[]) => [...new Set(items.flatMap((i) => outer(i, scope()) ?? []))];
function ungroup() { const l = groupsOf(chosen()); if (l.length) edit(() => { for (const g of l) dissolve(plan, g); }); else if (inGroup && sel.length) say("Diese Teile sind in der geöffneten Gruppe einzeln"); }
/** Öffnet eine Gruppe. Ohne Angabe ist wieder der ganze Plan greifbar */
function enterGroup(id: string) { if (dragged) commit(); inGroup = id; plane = ""; sel = []; parts.reveal(chain(plan.groups, id), roomKey(membersOf(plan, id)[0])); show(); bar(); }
function leaveGroup() { const g = inGroup; if (!g) return; enterGroup(plan.groups?.[g]?.in ?? ""); sel = grab(membersOf(plan, g).slice(0, 1).map((i) => i.id)); show(); }
/** Wählt alle Teile dieser Art, in einer geöffneten Gruppe nur die darin */
function sameKind() { const kinds = new Set(chosen().map((i) => i.part)), all = activeItems(plan).filter((i) => kinds.has(i.part) && viewer.seen(i) && (!viewer.inside || viewer.inside.ids.has(i.id)) && (!inGroup || chain(plan.groups, i.group).includes(inGroup))); sel = grab(all.map((i) => i.id)); show(); say(`${sel.length} Teile ausgewählt${sel.length > all.length ? ", Gruppen als Ganzes" : ""}`); }

// ---------- Spiegelebenen ----------
function pickPlane(id: string) { if (dragged) commit(); plane = lastPlane = id; sel = []; show(); }
/** Ordner im Baum, in dem dieses Teil liegt, wenn der Plan nach Räumen geordnet ist */
const roomKey = (i?: Item) => (i && plan.rooms?.length && !inRoom ? `r:${placed(plan).get(i.id) ?? NONE}` : "");
/** Neue Achse, durch die Mitte der Auswahl oder durch den Nullpunkt */
function newAxis(by: Vec3) { const l = chosen(), b = l.length ? bounds(l, plan.parts) : null, c = b ? b.getCenter(new Vector3()).toArray().map(Math.round) as Vec3 : [0, 0, 0] as Vec3; let id = ""; edit(() => { id = addAxis(plan, c, by); }); pickPlane(id); }
/** Pfad als eigenes Element zeichnen, auf der Höhe der Auswahl oder am Boden. `of`: dieser bekommt den neuen Verlauf */
function drawPath(of = "", kind: "path" | "circle" | "rail" = "path") {
  if (refused()) return; const l = chosen(), b = l.length ? bounds(l, plan.parts) : null, base = of ? new Vector3(...plan.paths![of].pts[0]) : b ? b.getCenter(new Vector3()).setY(b.min.y) : new Vector3();
  const rails = kind === "rail" ? railsOf(activeItems(plan), plan.parts) : []; if (kind === "rail" && !rails.length) { say("Im Plan ist noch keine Traverse und kein Rohr"); return; }
  startTrace(new Trace(kind, rails, base, { hint(t) { $("hint").textContent = t; }, changed() { planner.trace(trace); viewer.trace(trace); bar(); }, done(f) { endTrace(); const line = "course" in f ? f.course : "ring" in f ? ringPath(f.ring, new Vector3(...f.up), new Vector3(...f.edge).sub(new Vector3(...f.ring))) : "line" in f ? { pts: f.line.pts, rail: f.line.item } : null; if (!line) return; let id = of; edit(() => { if (of) setPath(plan, of, line); else id = addPath(plan, line); }); pickPlane(id); } }));
}
/** Was sich als Ebene, Achse oder Pfad anlegen lässt */
function planeMenu(x: number, y: number) {
  if (refused()) return; const entry = (sign: string, name: string, id: string, run: () => void) => h("button", { role: "menuitem", className: "way", id, onclick: () => { closeMenu(); run(); } }, icon(sign), h("span", {}, name));
  openMenu(x, y, [[entry("ebene", "Ebene zwischen links und rechts", "new-plane-x", () => newPlane()), entry("ebene", "Ebene zwischen vorn und hinten", "new-plane-z", () => newPlane([0, 0, 0], [0, 0, 1]))], [entry("achse", "Stehende Achse", "new-axis-y", () => newAxis([0, 1, 0])), entry("achse", "Achse von links nach rechts", "new-axis-x", () => newAxis([1, 0, 0])), entry("achse", "Achse von vorn nach hinten", "new-axis-z", () => newAxis([0, 0, 1]))], [entry("pfad", "Pfad zeichnen", "new-path", () => drawPath()), entry("kreis", "Kreis zeichnen", "new-ring", () => drawPath("", "circle")), entry("gurt", "Gurt oder Rohr als Pfad", "new-rail", () => drawPath("", "rail"))], [entry("spiegel", "Symmetrie aus der Auswahl", "new-mirror", () => { if (sel.length) arrangeMenu(x, y, true); else say("Erst die Teile auswählen, die ein Gegenstück bekommen sollen"); })]]);
}
function newPlane(at: Vec3 = [0, 0, 0], by: Vec3 = [1, 0, 0]) { let id = ""; edit(() => { id = addPlane(plan, at, by); }); pickPlane(id); }
/** Zug an einer Spiegelebene, in 3D wie in 2D */
function dragPlane(id: string, at: Vec3, by: Vec3, done: boolean) { if (guarded) return; dragged ||= state(); movePlane(plan, id, at, by); viewer.repose(); if (done) commit(); }
function movedPlane(id: string, at: Vec3, by: Vec3) { if (refused()) { show(); return; } dragged ||= state(); movePlane(plan, id, at, by); commit(); }
/** Liegt die Ebene mitten in diesen Teilen? Dann würde sich die Kopie mit dem Vorbild überschneiden */
const cuts = (id: string, items: Item[]) => { const p = plan.planes![id], n = new Vector3(...p.by).normalize(), b = bounds(items, plan.parts), d = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => new Vector3(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).sub(new Vector3(...p.at)).dot(n)); return Math.min(...d) < -1 && Math.max(...d) > 1; };
const nameOfTwin = (of: string) => { const first = plan.items.filter((i) => i.twin?.of === of && i.twin.n === 0), g = exactly(plan, first); return g ? groupName(plan, g) : first.length === 1 ? nameOf(first[0].id) : first[0]?.asm ? plan.assemblies![first[0].asm.of].name : `${first.length} Teile`; };
/** Anordnen: spiegeln, Reihe, Linie und Kreis (arrange.ts) */
const arranging = new Arrange({ plan: () => plan, movers, sel: () => sel, select(ids) { plane = ""; sel = ids; show(); }, grab, edit(f) { edit(f); if (planner.on) bar(); }, say, held, refused, plane(id) { if (id) lastPlane = id; return lastPlane; }, pickPlane, cuts, num, show: () => show(),
  trace(kind, base, lines, done, start) { startTrace(new Trace(kind, lines, base, { hint(t) { $("hint").textContent = t; }, changed() { planner.trace(trace); viewer.trace(trace); bar(); }, done(f) { endTrace(); done(f); } }, start)); } });
/** Zu welcher Auswahl die Leiste am Handy gerade passt */
let barFor = "";
/** Gerade wird im Bild ein Gurt, ein Pfad oder ein Mittelpunkt gezeigt */
let trace: Trace | null = null;
function startTrace(t: Trace) { closeMenu(); if (phone()) scrollTo({ top: 0 }); arranged.hidden = true; if (flatItem || patchOn || rig.open || led.open || viewer.view === "live") setView("3d"); viewer.measure(null); trace = t; viewer.trace(t); planner.trace(t); clearTimeout(said); $("hint").textContent = t.text(); bar(); }
function endTrace() { if (!trace) return; trace = null; viewer.trace(null); planner.trace(null); $("hint").textContent = ""; bar(); }
/** Liste der Anordnungen, aus dem Menü, der rechten Spalte und der Leiste */
function arrangeMenu(x: number, y: number, mirror = false) {
  if (refused()) return; const items = movers(); if (!items.length) { say("Erst etwas auswählen"); return; } if (held(items)) return; if (!arranging.can(items)) { say("Davon gehört schon etwas zu einer Anordnung, bitte erst lösen"); return; }
  const ways = (all: Way[][]) => openMenu(x, y, all.map((l) => l.map((w) => h("button", { role: "menuitem", className: "way", id: `arrange-${w.id}`, title: w.title, onclick: () => { closeMenu(); if (w.more) ways(w.more); else w.run(); } }, icon(w.icon), h("span", {}, w.name), w.more && h("small", {}, "▸")))));
  const all = arranging.ways(items); ways(mirror ? (all[0].length > 1 ? [all[0]] : all[0][0].more!) : all);
}
/** Am Handy liegt das Feld zur Anordnung auf Wunsch über dem Bild, die rechte Spalte ist dort weit weg */
const arranged = h("div", { id: "arranged", hidden: true }); $("stage").append(arranged);
/** „Anordnen“ in der Leiste. Gehört die Auswahl schon zu einer Anordnung, öffnet sich am Handy deren Feld, sonst steht es rechts */
function arrangeSign(): Child { const c = chosen(), of = arranging.of(c); return of ? phone() && tool("anordnen", "Anordnung", { id: "arranged-open", title: "Anzahl, Abstand und Form der Anordnung", on: !arranged.hidden, onclick: () => { arranged.hidden = !arranged.hidden; show(); bar(); } }) : arranging.can(c) && tool("anordnen", "Anordnen", { id: "bar-arrange", title: "Spiegeln, in einer Reihe, entlang einer Linie oder auf einem Kreis", onclick: () => { const r = $("bar-arrange").getBoundingClientRect(); arrangeMenu(r.left, r.top - 250); } }); }
const arrangeTool = (e: Event) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); arrangeMenu(r.left, r.top); };
/** Sperrt die Auswahl, oder gibt sie frei, wenn alles davon gesperrt ist */
function lock() {
  const items = chosen(), ids = new Set(items.map((i) => i.id)), on = !items.every((i) => i.locked); if (!items.length) return;
  edit(() => { for (const i of plan.items) if (ids.has(i.id)) { if (on) i.locked = true; else delete i.locked; } });
  say(on ? "Gesperrt: kein Verschieben, Drehen oder Löschen" : "Entsperrt");
}
function pointToPoint() { if (!held(chosen())) viewer.pointToPoint(); }

// ---------- Menü der rechten Maustaste ----------
const menuBox = $("menu");
function closeMenu() { menuBox.hidden = true; }
function menu(x: number, y: number) {
  if (refused()) return;
  if (plan.level === "komponente") return;
  const items = chosen(), one = items.length === 1, locked = items.length > 0 && items.every((i) => i.locked);
  const entry = (name: string, key: string, run: () => void) => h("button", { role: "menuitem", onclick: () => { closeMenu(); run(); } }, h("span", {}, name), h("small", {}, key)), at = plane && named(plan, plane);
  const under = viewer.under, mine = groupsOf(items), full = exactly(plan, items), array = one && arrayOf(items[0].id, activeItems(plan), plan.parts) ? items[0].id : under && items.some((i) => i.id === under) && arrayOf(under, activeItems(plan), plan.parts) ? under : "", lit = [items[0]?.id, under].find((id) => id && items.some((i) => i.id === id && !i.asm && plan.parts[i.part].screen)) ?? "", kinds = new Set(items.map((i) => i.part)).size;
  // Nur was gerade geht, in Blöcken
  const blocks: (HTMLElement | false | "" | null | undefined)[][] = at ? [[entry("Umbenennen", "F2", rename), entry(at.hidden ? "Einblenden" : "Ausblenden", "", () => hidePlane(plane)), entry("Entfernen", "Entf", () => removePlane(plane))]]
    : !items.length ? [[entry("Alles auswählen", "Strg A", selectAll), entry("Alles zeigen", "F", () => viewer.fit()), plan.items.some((i) => i.locked) && entry("Alles entsperren", "", () => edit(() => { for (const i of plan.items) delete i.locked; })), (viewer.veiled.size > 0 || viewer.hidden.size > 0) && entry("Alles einblenden", "", () => { viewer.veiled.clear(); viewer.hidden.clear(); show(); })], [!!inGroup && entry(`„${groupName(plan, inGroup)}“ verlassen`, "Esc", leaveGroup), entry("Ebene, Achse oder Pfad anlegen", "▸", () => planeMenu(x, y))]]
    : [[!planner.live && !isStage() && items.some((i) => isDeck(plan.parts[i.part])) && entry("Als Bühne bearbeiten", "", () => openDecks(items.map((i) => i.id))), !!array && entry("Line-Array bearbeiten", "", () => openArray(array)), !!lit && entry("LED-Wand bearbeiten", "", () => openWall(lit)), full && mine.includes(full) && entry("Gruppe öffnen", "", () => enterGroup(full)), !plan.level && only(items) && entry("Baugruppe bearbeiten", "", () => openAssembly(only(items)!.of))],
      [items.length > 1 && !full && entry("Gruppieren", "G", group), mine.length > 0 && entry("Gruppe auflösen", "Umschalt G", ungroup), full && mine.includes(full) && entry("Umbenennen", "F2", rename), !plan.level && !only(items) && items.length > 1 && entry("Als Baugruppe speichern", "", saveAssembly), entry(kinds === 1 ? "Alle dieser Art auswählen" : "Alle dieser Arten auswählen", "", sameKind)],
      [arranging.can(items) && entry("Anordnen", "▸", () => arrangeMenu(x, y)), !locked && !items.some((i) => i.locked) && entry("Von Punkt zu Punkt verschieben", "P", pointToPoint)],
      [entry("Ausblenden", "", () => { for (const i of items) viewer.veiled.add(i.id); sel = []; show(); }), entry(locked ? "Entsperren" : "Sperren", "S", lock), entry("Kopieren", "D", duplicate), !locked && kinds === 1 && !mounted() && !only(items) && entry("Ersetzen", "E", exchange), !locked && entry(one ? "Löschen" : `${items.length} Teile löschen`, "Entf", remove)]];
  openMenu(x, y, blocks);
}
function openMenu(x: number, y: number, blocks: (HTMLElement | false | "" | null | undefined)[][]) {
  menuBox.replaceChildren(...blocks.map((l) => l.filter((x): x is HTMLElement => !!x)).filter((l) => l.length).flatMap((l, k) => (k ? [h("hr"), ...l] : l)));
  menuBox.hidden = false; const b = menuBox.getBoundingClientRect();
  menuBox.style.left = `${Math.max(4, Math.min(x, innerWidth - b.width - 4))}px`; menuBox.style.top = `${Math.max(4, Math.min(y, innerHeight - b.height - 4))}px`;
  menuBox.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
}
menuBox.addEventListener("keydown", (e) => {
  const all = [...menuBox.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")], at = all.indexOf(document.activeElement as HTMLButtonElement);
  if (e.key === "ArrowDown" || e.key === "ArrowUp") all[(at + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length]?.focus(); else if (e.key !== "Tab" && e.key !== "Enter" && e.key !== " ") closeMenu();
  if (e.key === "Escape" || e.key.startsWith("Arrow")) e.preventDefault(); e.stopPropagation();
});
addEventListener("pointerdown", (e) => { if (!menuBox.contains(e.target as Node)) closeMenu(); }, true); addEventListener("blur", closeMenu);
function hidePlane(id: string) { edit(() => { const p = named(plan, id)!; if (p.hidden) delete p.hidden; else p.hidden = true; }); }
function removePlane(id: string) { const path = plan.paths?.[id], axis = plan.planes?.[id]?.axis; edit(() => dropPlane(plan, id)); plane = ""; show(); say(path ? "Pfad entfernt" : axis ? "Achse entfernt" : "Spiegelebene entfernt"); }
/** Öffnet das Namensfeld im Baum, für die gewählte Gruppe oder Ebene */
function rename() { const g = exactly(plan, chosen()); if (!plane && !(sel.length && g)) return; if (plane) parts.reveal([], "planes"); else parts.reveal(chain(plan.groups, g!).slice(1), roomKey(chosen()[0])); parts.name(plane ? `p:${plane}` : `g:${g}`); left(); }
const parts = new Tree({
  nodes: () => outline(plan, inRoom ? inside(plan, inRoom) : activeItems(plan), !inRoom), sel: () => new Set(sel), plane: () => plane, focus: () => inGroup, layers: () => viewer.hidden, veiled: () => viewer.veiled, hiddenPlane: (id) => !!named(plan, id)?.hidden,
  choose(n, more) {
    if (n.key.startsWith("p:")) { pickPlane(n.id); return; }
    if (dragged) commit(); const on = new Set(sel), add = more && sel.length > 0; plane = "";
    // Eine Zeile aus einer anderen Gruppe öffnet diese, beim Dazuwählen die engste gemeinsame
    const was = inGroup; inGroup = (add ? common(plan, plan.items.filter((i) => on.has(i.id) || n.ids.includes(i.id))) : n.up) ?? ""; if (add && inGroup && chain(plan.groups, n.up).indexOf(inGroup) < 0 && n.up !== inGroup) inGroup = plan.groups?.[inGroup]?.in ?? "";
    if (add && n.ids.every((i) => on.has(i))) for (const i of n.ids) on.delete(i);
    sel = add ? grab([...on, ...n.ids.filter((i) => !sel.includes(i))]) : grab(n.ids); viewer.under = null; show(); if (was !== inGroup) bar();
  },
  enter(n) { if (n.kind === "room") openRoom(n.id); else if (n.kind === "group") enterGroup(n.id); else if (n.kind === "asm") openItem(plan.items.find((i) => i.id === n.ids[0])); else if (n.kind === "item") openItem(plan.items.find((i) => i.id === n.id)); },
  menu(n, x, y) { if (n.key.startsWith("p:") ? plane !== n.id : !n.ids.every((i) => sel.includes(i))) this.choose(n, false); viewer.under = null; menu(x, y); },
  eye(n, on) { if (n.key.startsWith("p:")) { hidePlane(n.id); return; } if (n.part && on) viewer.hidden.delete(n.id as Part["layer"]); if (n.kind === "layer" && !n.part) { if (on) viewer.hidden.delete(n.id as Part["layer"]); else viewer.hidden.add(n.id as Part["layer"]); } else for (const i of n.ids) if (on) viewer.veiled.delete(i); else viewer.veiled.add(i); show(); },
  rename(n, name) { edit(() => { if (n.key.startsWith("p:")) named(plan, n.id)!.name = name; else if (n.kind === "group") (plan.groups ??= {})[n.id] = { ...plan.groups?.[n.id], name }; }); },
});
function selectAll() { sel = activeItems(plan).filter((i) => !truss?.others.has(i.id) && (!viewer.inside || viewer.inside.ids.has(i.id)) && viewer.seen(i) && (!inGroup || chain(plan.groups, i.group).includes(inGroup))).map((i) => i.id); show(); }

// ---------- Oberfläche ----------
const VIEWS: [View, string][] = [["3d", "3D"], ["oben", "Oben"], ["vorn", "Vorn"], ["seite", "Seite"], ["hinten", "Hinten"]];
/** Im Rack zählen vorn und hinten, der Rest steht dahinter. Die Tasten bleiben gleich */
const RACK_VIEWS = [2, 4, 3, 0];
/** Knopf der Kopfzeile: am Handy steht das Symbol, sonst der Text */
const sign = (id: string, symbol: string, text: string) => $(id).replaceChildren(icon(symbol, 20), h("span", { className: "t" }, text));
sign("to-home", "start", "Vision"); sign("save", "sichern", "Speichern"); sign("undo", "zurueck", "Rückgängig"); $("more").append(icon("mehr", 20, 3));
{ // Am Handy liegt Selteneres hinter „Mehr“, am großen Bildschirm steht es in der Zeile
  const list = $("more-list"), b = $("more"), set = (on: boolean) => { list.classList.toggle("open", on); b.setAttribute("aria-expanded", String(on)); };
  b.onclick = () => set(!list.classList.contains("open")); list.onclick = () => set(false);
  addEventListener("pointerdown", (e) => { if (!list.contains(e.target as Node) && !b.contains(e.target as Node)) set(false); }, true);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && list.classList.contains("open")) { e.stopImmediatePropagation(); e.preventDefault(); set(false); b.focus(); } }, true);
}
function tabs() {
  const two = flatNow(), blende = plan.level === "komponente" && partOf(plan).make?.kind === "blende";
  $("views").replaceChildren(...(two || blende ? [h("button", { id: "view-2d", className: two ? "on" : "", "aria-pressed": two, title: "Blende von vorn bearbeiten", onclick: () => { flatOn = true; tabs(); show(); bar(); } }, "2D")] : []),
    ...(plan.level === "baugruppe" && plan.kind === "rack" ? RACK_VIEWS : VIEWS.map((_, i) => i)).map((i) => [...VIEWS[i], i] as const).map(([v, n, i]) => h("button", { className: viewer.view === v && !two && !patchOn ? "on" : "", title: `${n} (Taste ${i + 1})`, "aria-pressed": viewer.view === v && !two && !patchOn, onclick: () => setView(v) }, n)),
    ...(plan.level || watching ? [] : [h("button", { id: "view-patch", className: patchOn ? "on" : "", "aria-pressed": patchOn, title: "Patch, Baupläne und Dokumente als PDF", onclick: () => openPatch() }, "Pläne")]));
  const on = viewer.view === "live"; $("live").className = on ? "main" : ""; $("live").setAttribute("aria-pressed", String(on)); sign("live", "licht", on ? "Live-Ansicht beenden" : "Live-Ansicht");
}
let before: View = "3d";
function setView(v: View) {
  flatOn = false; flatItem = ""; patchOn = false;
  if (v === "live" && viewer.view !== "live") {
    if (!Viewer.live(viewer)) { frame("Live-Ansicht", h("p", { className: "note" }, "Diese Grafikkarte oder dieser Browser kann die Live-Ansicht nicht zeichnen. Nötig ist WebGL 2 mit Gleitkomma-Bildern.")); return; }
    before = viewer.view;
  }
  if (v === "live") endTrace(); shut();
  const face = (planner.live || isStage()) && !cabling.on ? faceOf(v) : null; if (face) { viewer.measure(null); planner.show(face); } else planner.hide();
  if (dragged) commit(); viewer.setView(v); tabs(); show(); bar();
}
/** Live-Bild neben dem Editor oder in einem eigenen Fenster */
const mirror = new Mirror($("mirror"), { state: () => ({ plan: { ...plan, files: undefined }, sel, hidden: [...viewer.hidden], veiled: [...viewer.veiled], inside: viewer.inside }), files: () => Object.assign({}, ...docs.map((d) => d.files ?? {}), plan.files ?? {}), changed: () => bar(),
  select(ids) { sel = grab(ids); show(); }, aim(points, done) { drag(() => { for (const i of plan.items) { const a = points.get(i.id); if (a) i.aim = a; } }); if (done) commit(); } });
/** Lampen nach Art-Net und sACN */
const dmx = new DmxIn({ plan: () => plan, modes, apply(on) { viewer.drive(on); mirror.drive(on); }, changed: () => bar(), dialog: (t, ...kids) => frame(t, ...kids) });
/** Mit der FPV-Fernbedienung durch den Plan. Geht auch gesperrt, denn geändert wird nichts */
const flight = new Flight($("stage"), { viewer, bar: () => bar(), say, dialog: (t, ...kids) => frame(t, ...kids), close: () => dialog.close(), sel: () => sel, select: (ids) => { sel = ids; show(); }, light(on) { setView(on ? "live" : before); } });
const flyTool = () => { const b = tool("drohne", "Fliegen", { id: "fly-start", title: "Mit der FPV-Fernbedienung oder der Tastatur durch den Plan fliegen", onclick: () => { if (dragged) commit(); flight.start(); } }); b.classList.add("desk"); return b; };
const dmxButton = () => tool("pult", dmx.state === "aus" ? "DMX-Eingang" : dmx.state === "an" ? "DMX-Eingang: an" : "DMX-Eingang: keine Verbindung", { id: "dmx-in", title: "Lampen folgen dem Lichtpult über Art-Net oder sACN", on: dmx.state === "an", keep: dmx.state !== "aus", onclick: () => dmx.open() });
const ctx: Ctx = { plan: () => plan, sel: () => sel, select: (ids) => { sel = ids; show(); }, viewer, edit, drag, commit };
/** Eigene Ansicht der LED-Wand: bauen und Bildausschnitt */
const led = new WallView($("led"), { ...ctx, library: () => lib.parts.values(), mark: (ids) => { sel = ids; }, say, safe: () => guarded, unlock: () => setGuard(false), close() { if (dragged) commit(); led.hide(); show(); $("stage").focus?.(); } });
/** Eigener Inhalt der LED-Wände. Kamera und Fenster gehören diesem Fenster, das Live-Bild leiht sie sich */
window.visionFeeds = feeds; feeds.on(() => { mirror.update(); left(); right(); led.update(); });
/** Nebel und Belichtung gehören zum Ansehen und gehen auch gesperrt */
const looks: Ctx = { ...ctx, edit: (f) => freely(() => edit(f)), drag: (f) => freely(() => drag(f)) };

const picker = new Picker($<HTMLDialogElement>("picker"), lib, viewer, { add, hint() {
  if (berth) return `Das Teil kommt an ${berth.name}, weitere darunter.`;
  const one = sel.length === 1 && plan.items.find((i) => i.id === sel[0]);
  return one ? `Passende Teile rasten an „${plan.parts[one.part].name}“ ein.` : "Mehrere Teile auf einmal wählen, die Menge steht rechts in der Zeile.";
} });
/** Kurzwege in die Ordner, mit denen eine Bühne meistens anfängt */
const RACK_AREAS = [["rack", "rack", "Rackteile"], ["audio", "audio", "Audio"], ["funk", "funk", "Funk"], ["netzwerk", "netzwerk", "Netzwerk"], ["strom", "strom", "Strom"], ["video", "video", "Video"]] as const;
const AREAS = [["buehne", "buehne", "Bühne"], ["rigging/traversen", "rigging", "Traversen"], ["licht", "licht", "Licht"], ["audio", "audio", "Ton"]] as const;
function left() { const at = $("left").scrollTop; drawLeft(); if ($("left").scrollTop !== at) $("left").scrollTop = at; }
function drawLeft() {
  if (planner.live && !isStage() && !cabling.on && viewer.view !== "live") { fill([h("button", { className: "main wide", id: "stage-end", onclick: closeDecks }, "Fertig"), ...planner.left()], "left"); return; }
  newParts();   // die Leiste gilt in jeder Ansicht, der Hinweis links nur im Design
  if (cabling.on && viewer.view !== "live") { const at = $("left").scrollTop; fill(cabling.left(), "left"); $("left").scrollTop = at; return; }
  if (viewer.view === "live") { $("left").replaceChildren(...[...effectList(ctx), ...laserList(ctx), ...screenList(ctx), ...lampList(ctx)].filter((c): c is Node => c instanceof Node)); return; }
  if (trail.length || plan.level) {
    const up = trail.at(-1)?.plan, back = h("button", { className: "main wide", id: "back", onclick: () => void leave() }, !up && cloud?.set ? "Schließen" : !up && solo ? "Fertig, zur Startseite" : `${up && trail.at(-1)!.of ? "Fertig, zurück" : "Zurück"} ${up ? `zu „${trail.at(-1)!.room ? roomOf(up, trail.at(-1)!.room) : up.name}“` : "zum Design"}`);
    const head = [back, h("h2", {}, peek ? "Rack ansehen" : plan.level === "komponente" ? "Komponente bearbeiten" : plan.kind === "rack" ? "Rack bearbeiten" : !up && cloud?.set ? "Aufbau des Sets" : "Baugruppe bearbeiten"), h("p", { className: "muted" }, peek ? "Zum Ändern unten „Entsperren“ antippen." : trail.at(-1)?.of ? "„Fertig“ übernimmt die Änderung im Design und bringt dich an dieselbe Stelle zurück." : !up && cloud?.set ? "Speichern legt den Aufbau am Set in StageCraft ab. Danach lässt er sich in Projekten als Ganzes setzen." : solo && !up ? `Steht danach unter „${plan.level === "komponente" ? "Komponenten" : "Baugruppen"}“ bereit und lässt sich in jedes Design einsetzen.` : "Gesetzte Exemplare bleiben, wie sie sind, bis du die Änderung im Design übernimmst.")];
    if (flat.sheet && (plan.level === "komponente" || flatItem)) { const at = $("left").scrollTop; $("left").replaceChildren(...head, ...palette(flat).filter((c): c is Node => c instanceof Node)); $("left").scrollTop = at; return; }
    if (plan.level === "komponente") { $("left").replaceChildren(...head); return; }
    $("left").replaceChildren(...head, h("div", { className: "choice" }, h("label", {}, "Art", h("select", { id: "doc-kind", onchange: (e: Event) => { const k = (e.target as HTMLSelectElement).value as Kind; edit(() => { plan.kind = k; }); if (planner.live || isStage()) { planner.close(); setView(isStage() ? "oben" : "3d"); } } }, ...kinds(plan.kind ?? "sonstiges")))), ...partsList()); return;
  }
  const nav = h("nav", { className: "levels", "aria-label": "Ebene" }, ...LEVELS.map(([a, n]) => h("button", { className: a === area ? "on" : "", "aria-pressed": a === area, "data-area": a, onclick: () => { area = a; if (a === "raum") sel = []; show(); } }, n)));
  const back = inRoom && h("button", { className: "main wide", id: "room-back", onclick: () => openRoom("") }, `${roomName(inRoom)} schließen, zurück zur Venue`);
  $("left").replaceChildren(nav, ...(back ? [back] : []), ...(area === "design" ? partsList() : area === "raum" ? roomPanel() : shelf(area, shelfOn).filter((c): c is Node => c instanceof Node)));
}
const roomFields = () => h("div", { className: "grid3" }, ...SIDES.map(([l, k]) => num(l, plan.room[k] / 1000, (v) => { if (v >= 1 && v <= 500) edit(() => { plan.room[k] = v * 1000; grow(plan); }); else show(); }, 0.5)));
const SIDES = [["Breite m", "width"], ["Tiefe m", "depth"], ["Höhe m", "height"]] as const;
/** Öffnet einen Raum: Bild, Material und Neues beziehen sich nur noch auf ihn. Leer führt zurück zur ganzen Venue */
function openRoom(id: string) { if (dragged) commit(); inRoom = id; sel = []; show(); viewer.fit(); }
const roomOf = (p: Plan, id: string) => (id === NONE ? "Ohne Raum" : p.rooms?.find((r) => r.id === id)?.name ?? p.name);
const roomName = (id: string) => roomOf(plan, id);
function roomPanel(): HTMLElement[] {
  const rooms = plan.rooms ?? [], at = placed(plan), count = (id: string) => new Set(activeItems(plan).filter((i) => at.get(i.id) === id).map((i) => i.asm?.id ?? i.id)).size, open = rooms.find((r) => r.id === inRoom);
  const row = (id: string, name: string) => h("button", { className: `part${inRoom === id ? " on" : ""}`, "aria-pressed": inRoom === id, "data-room": id, onclick: () => openRoom(id) }, h("span", {}, name), h("small", {}, count(id)));
  return [...(inRoom ? [] : [h("h2", {}, "Venue"), h("p", { className: "muted" }, "Die Gesamtfläche mit allen Räumen. Sie zählt nicht zum Material."), roomFields()]),
    h("h2", {}, "Räume"), h("p", { className: "muted" }, rooms.length ? "Anklicken oder im Bild doppelt auf den Boden klicken öffnet einen Raum. Was wo steht, ergibt sich aus der Lage." : "Noch keine Räume. Alles steht frei auf der Gesamtfläche."),
    ...rooms.map((r) => row(r.id, r.name)), ...(rooms.length ? [row(NONE, "Ohne Raum")] : []),
    h("div", { className: "row" }, h("button", { id: "room-add", onclick: () => { let r!: Room; edit(() => { r = addRoom(plan, `Raum ${rooms.length + 1}`); }); openRoom(r.id); } }, "Raum anlegen")), ...offered(), ...(inRoom ? [] : locations()),
    ...(open ? roomForm(open) : []), ...houseForm(open)];
}
/** Eigene Locations neben den Projekten: einsetzen, neuen Stand holen, aus einem Projekt anlegen */
function locations(): HTMLElement[] {
  if (cloud) return [];
  if (plan.venue) return [h("h2", {}, "Location"), h("p", { className: "muted" }, "Steht in allen Projekten unter „Venue“ bereit. Mit kommen die Räume, ihre 3D-Modelle, Flugpunkte und vorhandenen Traversen."), h("div", { className: "row" }, h("button", { className: "main", id: "loc-plan", title: "Neues Design mit dieser Location. Sie selbst bleibt unverändert", onclick: () => void planHere() }, "Projekt hier planen"))];
  const fresh = plan.rooms?.some((r) => !r.source), seen = (loc: Plan) => roomsOf(loc).map((s) => { const r = plan.rooms?.find((x) => x.source?.ref === s.place.id); return { s, state: !r ? "einsetzen" : stale(r, s.place) ? "neuer Stand" : "im Plan" }; });
  const item = (key: string, name: string, state: string, go: () => void) => h("button", { className: "part", "data-loc": key, disabled: state === "im Plan", title: state === "neuer Stand" ? "Maße, 3D-Modell und Flugpunkte kommen neu aus der Location, Geplantes bleibt" : "", onclick: go }, h("span", {}, name), h("small", {}, state));
  const take = (loc: Plan, f: () => void) => { edit(f); viewer.fit(); say(`„${loc.name}“ übernommen`); };
  return [h("h2", {}, "Locations"), ...(venues.length ? venues.map((loc) => {
    const l = seen(loc), all = l.every((x) => x.state === "im Plan") ? "im Plan" : l.some((x) => x.state === "einsetzen") ? "einsetzen" : "neuer Stand", one = l.length < 2 || all === "im Plan", whole = item(loc.id, one ? loc.name : "Alle Räume", all, () => take(loc, () => { bringAll(plan, loc); }));
    return one ? whole : h("details", { open: openLocs.has(loc.id), "data-locs": loc.id, ontoggle: (e: Event) => { if ((e.target as HTMLDetailsElement).open) openLocs.add(loc.id); else openLocs.delete(loc.id); } }, h("summary", {}, loc.name, " ", h("small", { className: "muted" }, all === "einsetzen" ? `${l.length} Räume` : all)), whole, ...l.map(({ s, state }) => item(s.place.id, s.place.name, state, () => take(loc, () => { bringRoom(plan, s.place, s.doc); }))));
  }) : [h("p", { className: "muted" }, "Noch keine. Eine Location lässt sich in Projekten für alle Kunden wiederverwenden.")]),
    ...(fresh ? [h("div", { className: "row" }, h("button", { id: "loc-new", title: "Legt die Räume mit 3D-Modell, Flugpunkten und Traversen der Venue neben den Projekten ab. Geplantes bleibt hier", onclick: newLocation }, "Als Location speichern"))] : [])];
}
const openLocs = new Set<string>();
async function planHere() { if (dragged) commit(); await save(); const loc = structuredClone(slim(plan)), p = emptyPlan(`Neues Design, ${loc.name}`); bringAll(p, loc); openSolo(p, true); viewer.fit(); }
/** Schreibt eine Location, die gerade nicht offen ist: in den verbundenen Ordner, sonst als Entwurf in den Browser */
async function storeLocation(loc: Plan) { try { await store.save(loc); } catch (e) { throw e instanceof Conflict ? new Error(`Die Datei von „${loc.name}“ wurde inzwischen an anderer Stelle geändert. Bitte unter „Dateien“ neu einlesen.`) : e; } await reloadVenues(); show(); }
const whereTo = () => (store.ready ? `im Ordner „${store.dir!.name}/Locations“` : "in diesem Browser, sichern lässt sie sich unter „Dateien“");
function newLocation() {
  if (refused()) return; const rooms = plan.rooms!.filter((r) => !r.source), name = h("input", { id: "loc-name", maxLength: 200, value: rooms.length === 1 ? rooms[0].name : plan.name }), note = h("p", { className: "note", hidden: true });
  const go = async () => { const n = name.value.trim(); if (!n) { name.focus(); return; } let loc!: Plan; freely(() => edit(() => { loc = toLocation(plan, n); })); dialog.close(); try { await storeLocation(loc); say(`„${n}“ liegt ${whereTo()}`); } catch (e) { fail("Location", e); } };
  frame("Als Location speichern", h("p", {}, `${rooms.length === 1 ? `Der Raum „${rooms[0].name}“ steht` : `${rooms.length} Räume stehen`} danach in allen Projekten bereit, mit 3D-Modell, Flugpunkten und vorhandenen Traversen. Was hier geplant ist, bleibt nur in diesem Projekt.`), h("div", { className: "choice" }, h("label", {}, "Name der Location", name)), h("div", { className: "row" }, h("button", { className: "main", id: "loc-save", onclick: () => void go() }, "Speichern")), note); name.select();
}
/** Location, aus der ein Raum stammt */
const sourceOf = (r: Room) => { const l = linkOf(r); return l && venues.find((v) => v.id === l.loc); };
async function keepLocal(id: string) {
  if (refused()) return; if (dragged) commit(); const r = plan.rooms?.find((x) => x.id === id), loc = r && sourceOf(r); if (!loc) return;
  try { let next!: Plan; const probe = structuredClone(r); next = keepIn(loc, plan, probe); next.updated = new Date().toISOString(); await storeLocation(next); edit(() => { plan.rooms!.find((x) => x.id === id)!.source = probe.source; }); say(`Raum in „${loc.name}“ gespeichert`); } catch (e) { fail("Raum speichern", e); }
}
/** Räume der Location in StageCraft, die noch nicht im Plan sind oder dort neuer sind */
function offered(): HTMLElement[] {
  const l = inCloud() && !inRoom ? cloud!.offered() : []; if (!l.length) return [];
  return [h("h2", {}, "Räume der Location"), ...l.map(({ p, old }) => h("button", { className: "part", "data-place": p.id, title: old ? "Maße, 3D-Modell und Flugpunkte kommen neu aus StageCraft, Geplantes bleibt" : "Mit Maßen, 3D-Modell und Flugpunkten aus StageCraft", onclick: () => void cloud!.takePlace(p.id) }, h("span", {}, p.name), h("small", {}, old ? "neuer Stand" : "einsetzen")))];
}
async function keepRoom(id: string) { const r = plan.rooms?.find((x) => x.id === id); if (!r) return; if (dragged) commit(); const wrong = await cloud!.keep(r); if (wrong) frame("Raum speichern", h("p", { className: "note" }, wrong)); else say("Raum an der Location gespeichert"); }
/** Traglast für den nächsten Flugpunkt, 0 = offen */
let pointKg = 0;
/** Flugpunkte und 3D-Modell, die der Raum mitbringt */
function houseForm(r?: Room): HTMLElement[] {
  const points = (r ? inside(plan, r.id) : inRoom ? [] : activeItems(plan)).filter((i) => i.house), now = () => plan.rooms!.find((x) => x.id === r!.id)!; if (inRoom && !r) return [];
  const file = h("input", { type: "file", accept: ".glb,.obj", hidden: true, id: "shell-file", onchange: () => { const f = file.files?.[0]; if (f) void takeShell(f, r?.id); } }), load = h("button", { id: "shell-load", title: "GLB oder OBJ, Y zeigt nach oben", onclick: () => file.click() }, r?.shell ? "Anderes 3D-Modell" : r ? "3D-Modell laden" : "Raum aus 3D-Modell");
  return [h("h2", {}, "Von der Venue vorhanden"), h("p", { className: "muted" }, `Flugpunkte und Traversen der Venue tragen und rasten, zählen aber nicht als Material.${points.length ? ` Hier: ${points.length}.` : ""}`),
    h("div", { className: "grid3" }, num("Traglast kg", pointKg, (v) => { pointKg = Math.max(0, v); show(); }, 50)), h("div", { className: "row" }, h("button", { id: "point-add", title: "Setzt ihn an die Decke. Ohne Traglast bleibt sie offen", onclick: () => { edit(() => { sel = [addPoint(plan, pointKg || undefined, r).id]; }); viewer.fit(); } }, "Flugpunkt setzen"), load, file),
    ...(r?.shell ? [h("p", { className: "muted" }, `3D-Modell „${r.shell.name}“. Der Raum hat seine Maße.`), h("div", { className: "choice" }, h("label", {}, "Einheit der Datei", h("select", { id: "shell-unit", onchange: (e: Event) => { const unit = +(e.target as HTMLSelectElement).value; edit(() => { furnish(now(), { ...now().shell!, unit }); grow(plan); }); viewer.fit(); } }, ...UNITS.map(([u, n]) => h("option", { value: String(u), selected: u === r.shell!.unit }, n))))),
      h("label", {}, h("input", { type: "checkbox", id: "shell-solid", checked: !!r.shell.solid, onchange: (e: Event) => { const on = (e.target as HTMLInputElement).checked; edit(() => { const s = now().shell!; if (on) s.solid = true; else delete s.solid; }); } }), "Wände undurchsichtig"), h("div", { className: "row" }, h("button", { id: "shell-del", onclick: () => edit(() => { delete now().shell; }) }, "3D-Modell entfernen"))] : [])];
}
async function takeShell(f: File, id?: string) {
  if (refused()) return;
  const mine = plan.id; try {
    const { shell, data } = await readShell(f); if (plan.id !== mine) return; let r!: Room;
    edit(() => { r = plan.rooms?.find((x) => x.id === id) ?? addRoom(plan, f.name.replace(/\.(glb|obj)$/i, "")); plan.files = { ...plan.files, [shell.file]: data }; furnish(r, shell); grow(plan); }); openRoom(r.id);
  } catch (e) { fail("3D-Modell des Raums", e); }
}
function roomForm(r: Room): HTMLElement[] {
  const now = () => plan.rooms!.find((x) => x.id === r.id)!, rename = (e: Event) => { const v = (e.target as HTMLInputElement).value.trim(); if (v) edit(() => { now().name = v; }); else show(); };
  return [h("h2", {}, "Raum bearbeiten"), h("div", { className: "choice" }, h("label", {}, "Name", h("input", { id: "room-name", value: r.name, onchange: rename }))),
    ...(r.shell ? [] : [h("div", { className: "grid3" }, ...SIDES.map(([l, k]) => num(l, r[k] / 1000, (v) => { if (v >= 1 && v <= 500) edit(() => { now()[k] = v * 1000; grow(plan); }); else show(); }, 0.5)))]),
    h("p", { className: "muted" }, "Lage der Raummitte, der Inhalt zieht mit um"),
    h("div", { className: "grid3" }, ...(["Rechts m", "Boden m", "Vorn m"] as const).map((l, k) => num(l, r.pos[k] / 1000, (v) => { const to = [...r.pos] as Vec3; to[k] = v * 1000; if (Math.abs(v) <= 500) edit(() => moveRoom(plan, now(), to)); else show(); }, 0.5))),
    ...(sourceOf(r) ? [h("div", { className: "row" }, h("button", { id: "room-local", title: "Maße, 3D-Modell, Flugpunkte und Traversen der Venue. Geplantes bleibt im Projekt", onclick: () => void keepLocal(r.id) }, `In „${sourceOf(r)!.name}“ speichern`))] : []),
    ...(inCloud() && cloud!.keeper && (!r.source || isLocal(r)) ? cloud!.vacant().map((p) => h("div", { className: "row" }, h("button", { "data-assign": p.id, title: "Dieser Raum liegt in StageCraft noch ohne Maße. Er bekommt Maße, 3D-Modell, Flugpunkte und Traversen der Venue", onclick: () => { edit(() => { now().source = { kind: "venue", ref: p.id, rev: 0 }; }); void keepRoom(r.id); } }, `An der Location als „${p.name}“ speichern`))) : []),
    ...(inCloud() && r.source && !isLocal(r) && cloud!.keeper ? [h("div", { className: "row" }, h("button", { id: "room-keep", title: "Maße, 3D-Modell, Flugpunkte und Traversen der Venue. Geplantes bleibt im Projekt", onclick: () => void keepRoom(r.id) }, "An der Location speichern"))] : []),
    h("div", { className: "row" }, h("button", { id: "room-del", title: "Der Inhalt bleibt stehen", onclick: () => { inRoom = ""; edit(() => { plan.rooms = plan.rooms!.filter((x) => x.id !== r.id); if (!plan.rooms.length) delete plan.rooms; }); viewer.fit(); } }, "Raum entfernen"))];
}
function partsList(): HTMLElement[] {
  const text = { laden: "Library wird geladen …", aktuell: `Library-Stand ${lib.commit}${lib.date ? ` vom ${new Date(lib.date).toLocaleDateString("de")}` : ""}`, gemerkt: `Library nicht erreichbar, gemerkter Stand ${lib.commit}`, fehlt: "Library nicht erreichbar. Beispielteile gehen trotzdem." }[lib.state];
  return [...(guarded ? [] : [h("button", { className: "main wide", title: "Taste A", onclick: () => picker.show() }, icon("plus", 16, 2), "Teil hinzufügen"),
    h("div", { className: "areas" }, ...(plan.level && plan.kind === "rack" ? RACK_AREAS : AREAS).map(([id, sign, name]) => h("button", { onclick: () => picker.show(id) }, icon(sign), name)), ...(plan.level && plan.kind === "rack" ? [] : [h("button", { id: "scaffold-add", title: "Gerüst nach Maß: Felder, Höhe, Beläge, Ballast. Einzelne Teile stehen unter „Teil hinzufügen“", onclick: () => void newScaffold() }, icon("geruest"), "Gerüst")]))]),
    ...(updates() ?? []), ...(inCloud() ? cloud!.shelf() : []),
    ...(isStage() ? planner.left().filter((c): c is HTMLElement => c instanceof HTMLElement) : []),
    h("div", { className: "tree-head" }, h("h2", {}, "Aufbau"), h("button", { id: "plane-add", title: "Ebene, Achse, Pfad oder Symmetrie anlegen", onclick: (e: Event) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); planeMenu(r.left, r.bottom); } }, "+ Ebene, Achse, Pfad")),
    ...(inGroup ? [h("div", { className: "group-open" }, h("span", {}, `In „${groupName(plan, inGroup)}“`), h("button", { id: "group-leave", title: "Escape", onclick: leaveGroup }, "Verlassen"))] : []),
    ...(plan.items.length || plan.planes || plan.paths || (!inRoom && plan.rooms) ? [parts.element] : [h("p", { className: "muted" }, plan.level && plan.kind === "rack" ? "Noch nichts. Fang mit einem Gehäuse an." : "Noch nichts. Fang mit Podesten oder Traversen an.")]),
    h("p", { className: "muted" }, text), h("div", { className: "row" }, h("button", { onclick: () => void refresh() }, "Library prüfen"))];
}
/** Übernimmt neue Fassungen von Teilen, als ein Schritt für Rückgängig */
const take = (ps: Part[]) => edit(() => { for (const p of ps) { plan.parts[p.id] = structuredClone(p); bring(p); } });
const notice: Notice = new Notice((ps) => { freely(() => take(ps)); say(`${ps.length === 1 ? "Ein Teil" : `${ps.length} Teile`} aktualisiert`); });
/** Teile mit neuer Fassung. Beim Öffnen fragt die Leiste oben nach denen der Library, zurück kommt, was links stehen soll */
function newParts(): News[] {
  if (watching) return [];   // zu sehen ist der Plan, wie er geschickt wurde
  // Ist die Library älter als ein Beispiel, gibt es nichts zu übernehmen
  const f = store.filed(plan.id), c = f.example && exampleDate && !(Date.parse(lib.date) > Date.parse(exampleDate)) ? [] : changedParts(plan, lib.parts);
  const news = plan.level === "komponente" || (f.example && !f.dirty) ? [] : c.filter((x) => x.now.source === "library");
  return notice.parts(plan.id, news) ? c.filter((x) => !news.includes(x)) : c;
}
/** Hinweis, wenn verwendete Teile in der Library geändert wurden */
function updates(): HTMLElement[] | null {
  const rest = newParts(), a = plan.level ? [] : outdated(plan, docs);
  const asm = a.map(({ doc, count }) => h("div", { className: "note", "data-asm": doc.id }, "Die Baugruppe ", h("b", {}, doc.name), ` wurde geändert. ${count === 1 ? "Ein Exemplar im Design hat" : `${count} Exemplare im Design haben`} noch den alten Stand.`, h("div", {}, h("button", { className: "main", onclick: () => edit(() => update(plan, doc)) }, "Aktualisieren"))));
  if (!rest.length) return asm;
  return [...asm, h("div", { className: "note", id: "updates" }, `${rest.length === 1 ? "Ein Teil wurde" : `${rest.length} Teile wurden`} ${rest.every((x) => x.now.source === "eigen") ? "" : "in der Library "}aktualisiert.`,
    ...rest.map((x) => h("div", {}, h("b", {}, x.now.name), `: ${describe(x)}`, rest.length > 1 && h("div", {}, h("button", { onclick: () => take([x.now]) }, "Nur dieses")))),
    h("button", { className: "main", onclick: () => take(rest.map((x) => x.now)) }, rest.length > 1 ? "Alle übernehmen" : "Übernehmen"))];
}
async function refresh() { lib.state = "laden"; left(); await lib.load(); cabling.forget(); if (rig.open) rig.update(); if (patchOn || cabling.on || wiresOf(plan.items).length) show(); else left(); picker.refresh(); renewExample(); }
/** Ein Beispiel ohne eigene Änderungen folgt der Library von selbst */
function renewExample() {
  const f = store.filed(plan.id); if (!f.example || f.dirty || dragged || undo.length || redo.length) return;
  if (freshen(plan, lib.parts, lib.date)) { last = state(); store.example(slim(plan), f.example); show(); }
}

let degrees = 90;
const mm = (v: number) => Math.round(v * 10) / 10;
function num(label: string, value: number, set: (v: number) => void, step = 10) {
  return h("label", {}, label, h("input", { type: "number", value: String(mm(value)), step: String(step), onchange: (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber; if (Number.isFinite(v)) set(v); else show(); } }));
}
/** Füllt die rechte Spalte. Ein Feld mit `data-key` behält dabei den Fokus */
function fill(out: Child[], into: "left" | "right" = "right") {
  const key = (document.activeElement as HTMLElement | null)?.dataset.key; $(into).replaceChildren(...out.filter((c): c is Node => c instanceof Node));
  if (guarded && into === "right") for (const e of $(into).querySelectorAll<HTMLInputElement>(":is(input, select, textarea):not([type=checkbox])")) e.disabled = true;
  const again = key && [...$(into).querySelectorAll<HTMLInputElement>("[data-key]")].find((e) => e.dataset.key === key); if (again) { again.focus(); if (again.type === "number") again.select(); }
}
/** Berechnete Menge in der Materialliste. Eine eigene Zahl gilt, bis das Feld wieder leer ist */
function counted(x: ReturnType<typeof deckParts>[number]) {
  const e = h("input", { type: "number", min: "0", className: "count", value: String(x.n), disabled: !!inRoom, "data-key": `menge:${x.key}`, "aria-label": `Menge ${x.name}`, title: `${x.note ? `${x.note}. ` : ""}Berechnet: ${x.calc}. Eigene Zahl eintragen, leer gilt wieder die berechnete`, onchange: () => { const v = e.valueAsNumber; edit(() => { const c = { ...plan.counts }; if (Number.isInteger(v) && v >= 0 && v !== x.calc) c[x.key] = v; else delete c[x.key]; if (Object.keys(c).length) plan.counts = c; else delete plan.counts; }); } });
  return h("li", { "data-count": x.key }, h("span", {}, `${x.name}, `, h("small", { className: "muted" }, x.own ? `von Hand statt ${x.calc}` : "berechnet")), e);
}
function right() {
  const items = chosen(), out: Child[] = [];
  if (conflict && inCloud()) out.push(h("div", { className: "note", id: "sc-conflict" }, `${cloud!.by || "Jemand"} hat diesen Plan inzwischen gespeichert. Es wurde nichts überschrieben.`, h("br"), h("button", { onclick: async () => { const t = conflict!; await store.settle(t, "stagecraft"); cloud!.based(); openPlan(t); void cloud!.refresh(); } }, "Diese Fassung laden"), h("button", { onclick: () => void saveFile(true) }, "Mit meiner überschreiben")));
  else if (conflict) out.push(h("div", { className: "note" }, "In der Datei liegt eine andere Fassung dieses Plans, zum Beispiel von einem anderen Gerät.", h("br"), h("button", { onclick: async () => { const t = conflict!; await store.settle(t, store.ready ? "ordner" : "datei"); await reload(); openPlan(t, trail.length > 0); } }, "Fassung aus der Datei laden"), h("button", { onclick: () => void saveFile(true) }, "Mit meiner überschreiben")));
  if (storageError) out.push(h("div", { className: "note" }, storageError));
  if (inCloud() && !items.length && !plane && viewer.view !== "live") out.push(...cloud!.panel());
  for (const c of plan.choices ?? []) out.push(h("div", { className: "choice" }, h("label", {}, c.name, h("select", { "data-choice": c.id, onchange: (e: Event) => { const v = +(e.target as HTMLSelectElement).value; edit(() => { plan.choices!.find((x) => x.id === c.id)!.active = v; }); } }, ...c.options.map((o, i) => h("option", { value: String(i), selected: i === c.active }, o))))));
  if (viewer.view === "live") {
    const l = [...effectPanel(ctx, true), ...laserPanel(ctx), ...(led.open ? [] : screenPanel(ctx, (id) => void openWall(id))), ...lampPanel(ctx)]; out.push(...(l.length ? l : [h("h2", {}, "Lampe auswählen"), h("p", { className: "muted" }, "Links in der Liste oder direkt im Bild anklicken, Umschalt wählt dazu. Danach lassen sich Helligkeit, Richtung, Farbe, Gobo und mehr einstellen.")]));
    $("right").replaceChildren(...out.filter((c): c is Node => c instanceof Node)); return;
  }
  if (cabling.on) { fill([...out, ...cabling.right()]); return; }
  if (plan.level === "komponente") {
    out.push(...maker(plan, { make: (make) => remake(() => ({ make })), part: (p) => remake(() => ({ p })), kind: (k) => edit(() => { plan.kind = k; }) }));
    if (flat.sheet) { const own = picked(flat); out.unshift(...own); out.push(...sheetForm(flat, plan.name, say)); }
    fill(out); return;
  }
  const asm = only(items), slot = mounted(), act = inRoom ? inside(plan, inRoom) : activeItems(plan);
  const rackCtx: RackCtx = { plan, items: act, sel, cases: housings(), edit, select: (ids) => { sel = ids; show(); }, say, guide: () => void showGuide(), wire: startWiring, strips: () => void printStrips(act), full: (id) => lib.parts.get(id) };
  if (asm) { const a = plan.assemblies![asm.of]; out.push(h("section", { className: "own", id: "asm" }, h("b", {}, a.name), h("small", { className: "muted" }, `Baugruppe, ${KINDS[a.kind]}`), h("div", { className: "row" }, h("button", { className: "main", title: "Auch per Doppelklick", id: "asm-open", onclick: () => openAssembly(asm.of) }, a.kind === "rack" ? "Rack bearbeiten" : "Bearbeiten"), h("button", { title: "Die Teile bleiben einzeln stehen", onclick: () => edit(() => { for (const i of plan.items) if (i.asm?.id === asm.id) delete i.asm; }) }, "Auflösen")))); }
  const { list: weigh, stands } = weighAll(act, plan.parts, plan.lift), low = ground(act, plan.parts, stands), hung = secured(act, weigh), rope = ropes(hung, inRoom ? {} : plan.counts);
  if (plane && named(plan, plane)) out.push(...planePanel(plan, plane, { move: (at, by) => movedPlane(plane, at, by), rename: (v) => { if (v) edit(() => { named(plan, plane)!.name = v; }); else show(); }, path: (to) => edit(() => setPath(plan, plane, to)), draw: () => drawPath(plane), hide: () => hidePlane(plane), drop: () => removePlane(plane), pick: (of) => { plane = ""; sel = grab(plan.items.filter((i) => i.twin?.of === of).map((i) => i.id)); show(); }, nameOf: nameOfTwin, num }));
  else if (items.length) {
    const one = items.length === 1 ? items[0] : null, p = one && plan.parts[one.part], decks = items.every((i) => plan.parts[i.part].origin === "top");
    const fixed = items.some((i) => i.locked), full = exactly(plan, items), together = !!full && groupsOf(items).includes(full);
    out.push(h("h2", {}, one && !together ? p!.name : together ? `${groupName(plan, full!)}, ${items.length} ${one ? "Teil" : "Teile"}` : `${items.length} Teile ausgewählt`));
    out.push(...scaffolding(items));
    if (!planner.live && !isStage() && items.some((i) => isDeck(plan.parts[i.part]))) out.push(h("div", { className: "row" }, h("button", { className: "main", id: "decks-open", title: "Podeste in 2D setzen, schieben und belegen: von oben, vorn, der Seite und hinten", onclick: () => openDecks(items.map((i) => i.id)) }, "Als Bühne bearbeiten")));
    if (fixed) out.push(h("p", { className: "note" }, items.every((i) => i.locked) ? "Gesperrt: kein Verschieben, Drehen oder Löschen." : `${items.filter((i) => i.locked).length} davon gesperrt, deshalb bleibt die Auswahl stehen.`));
    if (one && faced(p!)) {
      if (flatItem) out.unshift(h("div", { className: "row" }, h("button", { className: "main", id: "flat-back", onclick: () => { flatItem = ""; show(); } }, "Zurück zum Rack")), ...picked(flat));
      if (isStrip(p!)) out.push(...stripForm(one.face?.strip, (strip) => setFace(one.id, strip ? { strip } : {}), under(one), () => void printStrips([one])));
      else if (isSys(p!)) { needSys(); out.push(...platesPanel(p!, one.face, { data: sys, on: onPlate, choose: (id) => { onPlate = id; show(); }, set: (rows) => setFace(one.id, { rows }), idOf: (k) => lib.keys.get(`sbx-plate:${k}`)?.id ?? k, say })); }
      else { const n = one.face?.plugs?.filter(Boolean).length ?? 0, [c, r] = (p!.model as { holes: [number, number] }).holes; out.push(h("p", { className: "muted" }, `${n} von ${c * r} Löchern belegt`)); }
      if (!flatItem) out.push(h("div", { className: "row" }, h("button", { className: "main", id: "flat-open", title: "Auch per Doppelklick", onclick: () => openFace(one.id) }, isStrip(p!) || isSys(p!) ? "In 2D zeigen" : "Stecker einsetzen")));
    }
    if (p) out.push(h("p", { className: "muted" }, `${p.size.join(" × ")} mm${p.weightKg ? `, ${p.weightKg.toLocaleString("de")} kg` : ""}${p.info ? `. ${p.info}` : p.source === "beispiel" ? ", Beispielmaße" : ""}`));
    if (fixed) { /* keine Lage zum Ändern */ }
    else if (slot && plan.level) { out.push(...slotPanel(rackCtx, slot)); if (one && p!.rack?.role === "schublade") { needInlays(); out.push(...drawerPanel(p!, one.drawer, inlays, act.some((i) => onTray(i, one, plan.parts)), (d) => edit(() => { if (d) one.drawer = d; else delete one.drawer; }))); } }
    else if (one) out.push(h("p", { className: "muted" }, "Lage in mm"), h("div", { className: "grid3" }, ...(["Links/rechts", decks ? "Bühnenhöhe" : "Höhe", "Vorn/hinten"] as const).map((l, k) => num(l, one.pos[k], (v) => { if (k === 1 && decks) deckHeight = v; const d: Vec3 = [0, 0, 0]; d[k] = v - one.pos[k]; shift(d); }))));
    else if (decks) out.push(h("div", { className: "grid3" }, num("Bühnenhöhe mm", items[0].pos[1], (v) => { deckHeight = v; apply(new Map(items.map((i) => [i.id, { pos: [i.pos[0], v, i.pos[2]], rot: i.rot }]))); }))); 
    if (!one && !fixed) out.push(h("p", { className: "muted" }, "Verschieben um, in mm"), h("div", { className: "grid3" }, ...(["Links/rechts", "Höhe", "Vorn/hinten"] as const).map((l, k) => num(l, 0, (v) => { const d: Vec3 = [0, 0, 0]; d[k] = v; shift(d); }))));
    out.push(...arranging.panel(items));
    if (one && isPoint(p!) && !fixed) out.push(h("div", { className: "grid3" }, num("Traglast kg", p!.loadKg ?? 0, (v) => edit(() => ratePoint(plan, one, v > 0 ? v : undefined)), 50)));
    if (one) out.push(...loadOf(one, weigh), ...groundOf(one, low));
    if (one && !fixed) out.push(...stance(one, p!));
    if (one) out.push(...crossed(one));
    if (one && !plan.level?.startsWith("komp")) out.push(...joins(one));
    const truss = items.filter((i) => { const p = plan.parts[i.part]; return p.docks.some((k) => k.system.startsWith("truss-")) || /gelaender|eckaussteifung/.test(p.id); });
    if (truss.length) out.push(h("div", { className: "row" }, h("label", {}, h("input", { type: "checkbox", checked: truss.every((i) => i.finish === "schwarz"), onchange: (e: Event) => { const on = (e.target as HTMLInputElement).checked; edit(() => { for (const i of plan.items) if (truss.includes(i)) { if (on) i.finish = "schwarz"; else delete i.finish; } }); } }), "In Schwarz")));
    if (!plan.level && !asm && (items.some((i) => i.house) || items.every((i) => plan.parts[i.part].layer === "traversen")) && !items.some((i) => isPoint(plan.parts[i.part]))) out.push(h("div", { className: "row" }, h("label", { title: "Trägt und rastet wie sonst, zählt aber nicht als Material" }, h("input", { type: "checkbox", id: "house", checked: items.every((i) => i.house), onchange: (e: Event) => { const on = (e.target as HTMLInputElement).checked, ids = new Set(items.map((i) => i.id)); edit(() => { for (const i of plan.items) if (ids.has(i.id)) { if (on) i.house = true; else delete i.house; } }); } }), "Gehört zur Venue")));
    if (!fixed && !slot && !(p && isPoint(p))) out.push(h("p", { className: "muted" }, "Drehen, in Grad um die Achse"), h("div", { className: "turn" }, h("input", { type: "number", id: "deg", step: "15", value: String(degrees), "aria-label": "Winkel in Grad", onchange: (e: Event) => { const v = (e.target as HTMLInputElement).valueAsNumber; if (Number.isFinite(v)) degrees = v; } }),
      ...([["Hoch", "Hochachse: dreht waagerecht. Taste R dreht passend zur Ansicht", [0, 1, 0]], ["Quer", "Querachse: kippt nach vorn oder hinten", [1, 0, 0]], ["Längs", "Längsachse: kippt zur Seite, stellt eine Traverse auf", [0, 0, 1]]] as [string, string, Vec3][]).filter((_, k) => !k || !decks).map(([t, title, a]) => h("button", { title, onclick: () => rotate(new Vector3(...a), degrees) }, t))));
    out.push(h("div", { className: "row" }, !fixed && h("button", { title: "Taste P: erst einen Punkt am Teil, dann den Zielpunkt anklicken", onclick: pointToPoint }, "Punkt zu Punkt"), together && h("button", { id: "group-enter", title: "Auch per Doppelklick", onclick: () => enterGroup(full!) }, "Gruppe öffnen"), items.length > 1 && !together && h("button", { title: "Taste G", onclick: group }, "Gruppieren"), groupsOf(items).length > 0 && h("button", { title: "Umschalt G", onclick: ungroup }, "Gruppe auflösen"),
      h("button", { title: "Taste S", onclick: lock }, items.every((i) => i.locked) ? "Entsperren" : "Sperren"), h("button", { title: "Taste D: Kopie für sich", onclick: duplicate }, "Kopieren"), !fixed && !slot && !asm && !isPoint(plan.parts[items[0].part]) && items.every((i) => i.part === items[0].part) && h("button", { id: "swap", title: "Taste E: anderes Modell an derselben Stelle", onclick: exchange }, "Ersetzen"), arranging.can(items) && h("button", { id: "arrange", title: "Spiegeln, in einer Reihe, entlang einer Linie oder auf einem Kreis", onclick: arrangeTool }, "Anordnen"), inCloud() && cloud!.canShelve(items) && h("button", { id: "shelve", title: "Nimmt es aus dem Plan, in der Materialliste bleibt es", onclick: () => { const ids = items.map((i) => i.id); edit(() => { cloud!.shelve(ids); sel = []; }); } }, "Zurücklegen"), !items.every((i) => i.locked) && h("button", { title: inCloud() ? "Entf: senkt auch die Menge in der Materialliste" : "Entf", onclick: remove }, "Löschen")));
    if (!plan.level) out.push(...ropeOf(items, hung));
    if (one && !plan.level && (p!.beam || p!.effect || p!.laser)) out.push(h("div", { className: "row", id: "dmx" }, h("span", { className: "muted" }, `DMX ${one.patch?.a && one.patch.u ? address(one.patch) : "ohne Adresse"}${one.patch?.n ? `, ${one.patch.n} Kanäle` : ""}`), !patchOn && h("button", { onclick: () => openPatch("patch") }, "Patch")));
    out.push(...effectPanel(ctx, false), ...laserPanel(ctx), ...(led.open ? [] : screenPanel(ctx, (id) => void openWall(id))), ...lampPanel(ctx), gdtfButton());
    if (one && p!.make && !asm) out.push(h("div", { className: "row" }, h("button", { className: "main", title: "Auch per Doppelklick", onclick: () => openComponent(p!) }, "Komponente bearbeiten")));
    if (!plan.level && items.length > 1 && !asm) out.push(h("div", { className: "row" }, h("button", { id: "save-asm", onclick: saveAssembly }, "Als Baugruppe speichern")));
  } else out.push(...(plan.level || area === "raum" ? [] : inRoom && inRoom !== NONE ? [h("h2", {}, roomName(inRoom))] : [h("h2", {}, plan.rooms ? "Venue" : "Raum"), roomFields()]),
    h("p", { className: "muted" }, "Teil anklicken zum Bearbeiten, Doppelklick öffnet Line-Array, LED-Wand, Bühne, Traversen, Rack oder Gruppe in eigener Ansicht, Umschalt wählt dazu. Rechtsklick öffnet das Menü, Escape hebt die Auswahl auf."));
  // In der Baugruppe immer das Rack zeigen, im Design nur, wenn etwas davon ausgewählt ist
  const own = cases(act, plan.parts), rack = slot?.case ?? own.find((c) => sel.includes(c.id)) ?? act.filter((t) => sel.length === 1 && act.some((i) => i.id === sel[0] && onTray(i, t, plan.parts))).map((t) => slotOf(t, act, plan.parts)?.case)[0] ?? (plan.level ? own[0] : undefined);
  if (rack && plan.level) out.push(...rackPanel(rackCtx, rack));
  else if (rack && !asm) out.push(h("h2", {}, "Rack ", h("small", {}, `${plan.parts[rack.part].bay!.he.toLocaleString("de")} HE`)), h("p", { className: "muted" }, "Hier lässt sich das Rack stellen und drehen. Einbauten änderst du von vorn und hinten im eigenen Editor."), h("div", { className: "row" }, h("button", { className: "main", id: "rack-open", onclick: () => void openRack(rack) }, "Rack bearbeiten")));
  const mats = materials({ ...plan, items: act }), rails = own.filter((c) => plan.parts[c.part].bay!.rear === "optional" && railOf(c, plan.parts[c.part].bay!) !== null).length;
  // Eigene Mengen gelten für den ganzen Plan, nicht für einen einzelnen Raum
  const stock = ours(act), stand = feet(stock, plan.parts), small = deckParts(stock, plan.parts, inRoom ? {} : plan.counts);
  // Wie viele Podeste 4, 2 oder 1 Fuß bekommen
  const per = new Map<string, number>(), split = new Map<number, number>();
  for (const f of stand) per.set(f.item, (per.get(f.item) ?? 0) + 1);
  for (const n of per.values()) split.set(n, (split.get(n) ?? 0) + 1);
  const rule = [...split].sort((a, b) => b[0] - a[0]).map(([n, c]) => `${c} × ${n}`).join(", ");
  let kg = 0, open = 0; for (const g of mats) for (const r of g.rows) if (r.part.weightKg) kg += r.part.weightKg * r.count; else open += r.count;
  if ((!items.length && !plane) || weigh.some((l) => l.state === "over") || worst(low).length) out.push(...loadPanel(weigh, low, act)); if (!items.length && !plane && !plan.level) out.push(...ropePanel(hung));
  out.push(h("h2", {}, "Material ", h("small", {}, `${stock.filter((i) => !scenic(plan.parts[i.part])).length} Teile${inRoom ? ` in „${roomName(inRoom)}“` : ""}`)));
  const shown = (l: Layer) => h("label", {}, h("input", { type: "checkbox", checked: !viewer.hidden.has(l), title: "Ebene zeigen", onchange: (e: Event) => { if ((e.target as HTMLInputElement).checked) viewer.hidden.delete(l); else viewer.hidden.add(l); show(); } }), LAYERS[l]);
  for (const g of mats) out.push(h("h2", {}, shown(g.layer)), h("ul", {}, ...g.rows.map((r) => h("li", {}, h("span", {}, r.part.name, r.finish ? `, ${r.finish}` : ""), h("b", {}, r.count))),
    ...(g.layer === "buehne" ? small.map(counted) : []), ...(g.layer === "racks" && rails ? [h("li", {}, h("span", {}, "Rackschienenpaar hinten"), h("b", {}, rails))] : []), ...(g.layer === "buehne" && per.size > 1 ? [h("li", { title: "Podeste mal Füße je Podest, Regel 4-2-2-1: hinten rechts beginnen" }, h("span", { className: "muted" }, `Füße je Podest: ${rule}`))] : [])));
  for (const l of SCENERY) { const n = stock.filter((i) => plan.parts[i.part].layer === l).length; if (n) out.push(h("h2", {}, shown(l), " ", h("small", { title: "Zählt weder als Material noch als Last" }, `${n}, nur fürs Bild`))); }
  if (rope.length) out.push(h("h2", {}, "Fangseile"), h("ul", { id: "rope-count" }, ...rope.map(counted)));
  const plugs = plugList(stock, plan.parts); if (plugs.length) out.push(h("h2", {}, "Stecker ", h("small", {}, plugs.reduce((n, x) => n + x.count, 0))), h("ul", {}, ...plugs.map((x) => h("li", {}, h("span", {}, x.name), h("b", {}, x.count)))));
  const cables = cableList(act, cabling.list.filter((r) => act.includes(r.from))); if (cables.length) out.push(h("h2", {}, "Kabel ", h("small", {}, wiresOf(act).length)), h("ul", { id: "cables" }, ...cables.map((x) => h("li", {}, h("span", {}, x.name), h("b", {}, x.count)))));
  if (kg) out.push(h("p", { className: "muted" }, `Gewicht ${kg.toLocaleString("de", { maximumFractionDigits: 1 })} kg${open ? `, ohne ${open} Teile ohne Gewichtsangabe` : ""}${stand.length ? ", ohne Füße" : ""}`));
  if (stock.length) out.push(h("div", { className: "row" }, h("button", { id: "order", title: "Mit Artikelnummern, Bezugsquellen und Preisen", onclick: () => void showOrder() }, "Stückliste")));
  for (const n of plan.notes ?? []) out.push(h("p", { className: "note info" }, n));
  fill(out);
}
/** Linie, Griffe und Maße zur Auswahl */
const marked = (): Target | null => { const of = plane ? "" : arranging.of(chosen()); return plane && plan.paths?.[plane] ? { path: plane } : of ? { of } : null; };
function remark() { const a = arranging.shown(chosen()), t = marked(); viewer.curve = a.curve; viewer.handles = t && !trace ? marksOf(plan, t) : { grips: [], reads: [] }; viewer.hub = viewer.handles.grips.length ? null : a.hub; }
/** Zug an einem Griff, in 3D wie in 2D */
function pullGrip(id: string, to: Vector3, free: boolean, done: boolean) {
  const t = marked(); if (!t || guarded) return; if (done) { commit(); return; } if (plan.items.some((i) => i.locked && i.twin && ("of" in t ? i.twin.of === t.of : plan.twins?.[i.twin.of]?.track?.path === t.path))) { $("hint").textContent = "Gesperrte Teile in der Anordnung, sie bleibt stehen"; return; }
  dragged ||= state(); const text = pullMark(plan, t, id, to, free ? 0 : 50); remark(); viewer.repose(); $("hint").textContent = matchMedia("(pointer: coarse)").matches ? text : `${text}. Alt: ohne Raster`;
}
function show() {
  const have = new Set(plan.items.map((i) => i.id)); sel = sel.filter((s) => have.has(s));
  if (plane && !named(plan, plane)) plane = ""; if (sel.length) plane = "";
  if (inGroup && !plan.items.some((i) => chain(plan.groups, i.group).includes(inGroup))) { inGroup = ""; bar(); } viewer.focus = inGroup || undefined; viewer.pale = truss && (truss.others = new Set([...truss.others].filter((id) => have.has(id))));
  { const own = plan.items.filter((i) => sel.includes(i.id) && i.twin), of = own[0]?.twin!.of, t = own.length === sel.length && own.every((i) => i.twin!.of === of) ? plan.twins?.[of!] : undefined; viewer.plane = { on: plane, shown: t?.plane ?? t?.track?.path ?? "", pair: t ? plan.items.filter((i) => i.twin?.of === of && !sel.includes(i.id)).map((i) => i.id) : plane ? plan.items.filter((i) => i.twin && [plan.twins?.[i.twin.of]?.plane, plan.twins?.[i.twin.of]?.track?.path].includes(plane)).map((i) => i.id) : [] }; }
  remark();
  if (inRoom && inRoom !== NONE && !plan.rooms?.some((r) => r.id === inRoom)) inRoom = "";
  if (inRoom) {
    const at = placed(plan), out = sel.find((s) => at.has(s) && at.get(s) !== inRoom), ids = new Set([...at].filter(([, r]) => r === inRoom).map(([i]) => i)); viewer.inside = { room: inRoom, ids };
    if (out) { say(at.get(out) === NONE ? "Steht jetzt außerhalb aller Räume" : `Steht jetzt in „${roomName(at.get(out)!)}“`); sel = sel.filter((s) => ids.has(s)); }
  } else viewer.inside = null;
  if (!plan.level) feeds.keep(new Set(plan.items.flatMap((i) => (i.play?.show === "eigen" && i.play.media ? [i.play.media.id] : []))));
  mirror.update(); dmx.update(); viewer.flagged = inCloud() ? cloud!.flagged() : []; const cables = cabling.update(), turned = viewer.frozen !== cabling.on; viewer.frozen = cabling.on; if (turned) bar(); viewer.show(plan, sel, plan.items.some((i) => i.safety) && !cabling.on ? [...cables, ...secured(activeItems(plan)).filter((x) => x.safety).map((x) => ({ id: `fang-${x.item.id}`, item: x.item.id, way: sag(x), color: x.state === "bad" ? 0xd64545 : 0xb9c0c8, d: 8 }))] : cables); if (rig.open) rig.update(); if (led.open) led.update(); const sheet = sheetNow(), now = flatNow(); if (now !== flat.on2d) { flat.show(sheet, now); tabs(); bar(); } else flat.show(sheet, now); sheets.show(patchOn); planner.update(); document.body.classList.toggle("sheet", patchOn || planner.on); left(); right(); if (guarded) for (const e of document.querySelectorAll<HTMLInputElement>("#plan-sheets [data-lock]")) e.disabled = true;
  { const l = !arranged.hidden && !trace ? arranging.panel(chosen()) : []; if (!l.length) arranged.hidden = true; arranged.replaceChildren(...l.filter((x): x is Node => x instanceof Node)); arranged.style.bottom = `${$("bar").offsetHeight + 16}px`; }
  { const now = phone() && !planner.on ? `${arranging.can(chosen())}|${JSON.stringify(plan.twins?.[arranging.of(chosen())] ?? "")}` : ""; if (now !== barFor) { barFor = now; bar(); } }
  if (document.activeElement !== $("name")) $<HTMLInputElement>("name").value = plan.name;
  $<HTMLButtonElement>("undo").disabled = !undo.length; $<HTMLButtonElement>("redo").disabled = !redo.length;
}
watchBar($("stage"));
const fitNow = () => tool("alles", "Alles zeigen", { title: "Alles zeigen (Taste F)", onclick: () => (planner.on ? planner.fit() : viewer.fit()) });
const fitTool = (label = "Alles zeigen") => tool("alles", label, { title: `${label} (Taste F)`, onclick: () => viewer.fit() });
/** Leiste unter der Zeichenfläche: je Ansicht wenige Werkzeuge, alles Einstellbare liegt in Feldern (bar.ts) */
function bar() {
  if (flight.on) return fillBar(flight.bar());
  if (trace) { const t = trace; return fillBar([t.kind === "path" && choice("Nächstes Stück", [{ value: "gerade", text: "Gerade", icon: "pfad" }, { value: "bogen", text: "Bogen", icon: "bogen" }, { value: "rund", text: "Kurve", icon: "kurve" }] as { value: Piece; text: string; icon: string }[], t.piece, (v) => { t.piece = v; viewer.trace(t); planner.trace(t); }), t.kind === "path" && tool("zurueck", "Letzten Punkt löschen", { id: "trace-back", disabled: !t.pts.length, onclick: () => t.back() }), fitNow(), gap(),
    h("button", { id: "trace-stop", title: "Escape", onclick: endTrace }, "Abbrechen"), t.kind === "path" && h("button", { className: "main", id: "trace-done", disabled: !t.ready, title: "Enter", onclick: () => t.finish() }, "Fertig")]); }
  if (planner.on) return fillBar(guarded ? [lockTool(), gap(), ...planner.bar().slice(-2)] : planner.bar());
  if (patchOn) return fillBar([lockTool(), ...sheets.bar(), sheets.page === "patch" && dmxButton()]);
  if (flatNow() && flat.sheet) return fillBar([lockTool(), ...flatBar(flat)]);
  if (viewer.view === "live") { const fire = [...fireBar(ctx), ...laserBar(ctx)], line = gap(); line.classList.add("line"); return fillBar([...fire, !!fire.length && line, lockTool(), ...lookBar(looks, (t) => { $("hint").textContent = t; }), flyTool(), !watching && dmxButton()]); }
  if (viewer.measuring) return fillBar([
    choice("Art der Messung", WAYS.map(([w, n, t]) => ({ value: w, text: n, title: t, icon: w })), viewer.measuring, (w) => { viewer.measure(w); bar(); }), gap(),
    tool("weg", "Maße löschen", { disabled: !viewer.measured, onclick: () => { viewer.clearTapes(); bar(); } }), fitTool(),
    h("button", { className: "main", id: "measure-end", onclick: () => { viewer.measure(null); bar(); } }, "Fertig")]);
  const saved = Number(stored("vision.light") ?? 80), light = h("input", { type: "range", min: "0", max: "100", value: String(saved), title: "Umgebungslicht, Doppelklick setzt zurück" });
  const set = (v: number) => { light.value = String(v); viewer.light(v); try { localStorage.setItem("vision.light", String(v)); } catch { /* gilt bis zum Neuladen */ } };
  light.oninput = () => set(+light.value); light.ondblclick = () => set(80); viewer.light(saved);
  if (cabling.on) return fillBar([lockTool(), h("label", {}, "Licht", light), gap(), fitTool()]);
  const rack = plan.level === "baugruppe" && plan.kind === "rack";   // Achsen, Verbinden und Kegel spielen im Rack keine Rolle
  const snap = tool("magnet", "Einrasten", { id: "snap", title: "Beim Ziehen an Nachbarn einrasten", on: viewer.snap, onclick: () => { viewer.snap = !viewer.snap; press(snap, viewer.snap); } });
  const grids = [[0, "aus"], [10, "1 cm"], [100, "10 cm"], [500, "50 cm"]] as const, gridText = () => (viewer.grid ? grids.find(([v]) => v === viewer.grid)?.[1] ?? "" : "Raster aus"), shown = h("span", {}, gridText());
  const check = (text: string, on: boolean, change: (on: boolean) => void, more: { id?: string; desk?: boolean } = {}, title = "") => h("label", { title, ...(more.desk ? { className: "desk" } : {}) }, text, h("input", { type: "checkbox", checked: on, ...(more.id ? { id: more.id } : {}), onchange: (e: Event) => change((e.target as HTMLInputElement).checked) }));
  fillBar([!!inGroup && tool("raus", "Gruppe verlassen", { id: "bar-leave", title: "Gruppe verlassen (Escape oder Doppelklick daneben)", onclick: leaveGroup }), !inGroup && !!truss && tool("raus", "Zurück zum Plan", { id: "truss-leave", title: "Zurück zum Plan (Escape oder Doppelklick daneben)", onclick: () => leaveTruss() }), !!(inGroup || truss) && gap(),
    lockTool(), phone() && !watching && (guarded || !(inGroup || truss)) && gap(), ...(guarded ? [] : [snap, panel("grid", shown, "Raster, Achsen und Verbinden", [
      row("Raster", choice("Raster", grids.map(([value, text]) => ({ value, text })), viewer.grid, (v) => { viewer.grid = v; shown.textContent = gridText(); })),
      !rack && row("Achsen", choice("Achsen", [{ value: false, text: "Raum" }, { value: true, text: "Teil" }], viewer.local, (v) => { viewer.local = v; show(); }), "Pfeile und Bögen an der Auswahl folgen dem Raum oder dem Teil"),
      !rack && row("Verbinden", choice("Verbinden", (["fragen", "immer", "nie"] as Ask[]).map((value) => ({ value, text: value })), ask, (v) => { ask = v; try { localStorage.setItem("vision.link", v); } catch { /* gilt bis zum Neuladen */ } }), "Ob Teile nach dem Einrasten fest verbunden werden")]), gap()]),
    tool("messen", "Messen", { id: "measure", title: "Abstände und Winkel messen (Taste M)", onclick: () => { viewer.measure("frei"); bar(); } }),
    panel("display", [icon("auge"), h("span", { className: "t" }, "Anzeige")], "Was die Zeichenfläche zeigt", [
      !rack && check("Lichtkegel", viewer.beams, (on) => { viewer.beams = on; show(); }),
      !rack && check("Abstrahlwinkel", viewer.coverage, (on) => { viewer.coverage = on; show(); }, { id: "coverage" }, "Öffnungswinkel der Lautsprecher laut Datenblatt, gezeichnet bis 20 m oder bis zum Boden"),
      plan.level !== "komponente" && !watching && check("Live-Bild", mirror.beside, () => { if (mirror.beside) mirror.close(); else if (Viewer.live(viewer)) mirror.open(); else { say("Diese Grafikkarte oder dieser Browser kann die Live-Ansicht nicht zeichnen"); bar(); } }, { id: "mirror-on", desk: true }, "Beleuchtete Bühne neben dem Plan, auch in einem eigenen Fenster"),
      h("label", {}, "Licht", light)]),
    fitTool(), !plan.level && !(inGroup || truss) && flyTool(), phone() && !guarded && arrangeSign()]);
}

// ---------- Fenster ----------
$("picker").addEventListener("close", () => { queueMicrotask(() => { berth = null; }); });
const dialog = $<HTMLDialogElement>("dialog"); dialog.addEventListener("close", () => { if (home.open) void home.update(); });
const frame = (title: string, ...kids: Child[]) => { dialog.classList.remove("broad"); dialog.replaceChildren(h("header", {}, h("h1", {}, title), h("button", { onclick: () => dialog.close() }, "Schließen")), ...kids.filter((c): c is Node => c instanceof Node)); if (!dialog.open) dialog.showModal(); };
/** Alle Positionen des offenen Plans mit Artikelnummern und Preisen */
async function orderLines() {
  const act = activeItems(plan), [cons, kit] = await Promise.all([lib.connectors().catch(() => null), wiresOf(act).length ? lib.kit(act.map((i) => plan.parts[i.part])).catch(() => null) : null]);
  return () => { const now = ours(activeItems(plan)), runs = kit ? cableRows(now, plan.parts, kit) : []; return { runs, cons, list: lines(now, plan.parts, { goods: lib.goods, keys: lib.keys, cons }, runs, plan.buy, [...deckParts(now, plan.parts, plan.counts), ...ropes(secured(now), plan.counts)].filter((x) => x.n)) }; };
}
async function showOrder() {
  const mine = plan, now = await orderLines(); if (mine !== plan) return; const box = () => cases(activeItems(plan), plan.parts)[0], first = now(), g = plan.level && box() ? guide(plan, activeItems(plan), first.cons, first.runs) : null;
  orderPanel({ name: plan.name, facts: g?.facts.slice(0, 2) ?? [], lines: () => now().list, buy: () => plan.buy, set: (buy) => edit(() => { if (buy) plan.buy = buy; else delete plan.buy; }),
    box: plan.level && box() ? box : null, small: lib.small, put: (extra) => edit(() => { const c = box(); if (extra.length) c.extra = extra; else delete c.extra; }), say, show: (...kids) => { frame(`Stückliste ${plan.name}`, ...kids); dialog.classList.add("broad"); },
    ...(lib.goods.size && first.cons ? {} : { note: "Die Library ist nicht erreichbar, deshalb fehlen Artikelnummern, Preise und ein Teil der Kabel." }) });
  dialog.scrollTop = 0;
}
/** Beschriftungsstreifen in Originalgröße */
async function printStrips(items: Item[]) {
  const all = items.flatMap((i) => { const strip = i.face?.strip, p = plan.parts[i.part], s = slotOf(i, activeItems(plan), plan.parts), bay = s && plan.parts[s.case.part].bay; return strip ? [{ name: `${p.name}${s && bay ? ` (HE ${number(s, bay.he).toLocaleString("de")}, ${s.side})` : ""}`, strip }] : []; });
  if (!(await ready(all.flatMap((x) => stripTexts(x.strip, HE))))) { say("Die Schrift lässt sich nicht laden, bitte noch einmal versuchen"); return; }
  const list = all.map((x) => ({ ...x, texts: stripTexts(x.strip, HE, engraver.size).map((text) => ({ text, shape: engraver.of(text)! })) }));
  saveAs(`${plan.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Rack"} Beschriftungsstreifen.pdf`, bytes(stripPdf(`Beschriftungsstreifen ${plan.name}`, list)), "application/pdf");
}
/** Bauanleitung des offenen Racks. Gedruckt wird nur dieses Fenster */
async function showGuide() {
  const cons = await lib.connectors().catch(() => null), act = activeItems(plan), kit = wiresOf(act).length ? await lib.kit(act.map((i) => plan.parts[i.part])).catch(() => null) : null, runs = kit ? cableRows(act, plan.parts, kit) : [], g = guide(plan, act, cons, runs, (id) => lib.goods.get(id)?.name ?? id); if (!g) return;
  const image = (side: "vorn" | "hinten", name: string) => h("figure", {}, h("img", { src: viewer.shot(side, 900), alt: `Rack von ${side}` }), h("figcaption", {}, name));
  const picture = (side: "vorn" | "hinten") => h("button", { id: `shot-${side}`, title: "In doppelter Größe, auf weißem Grund", onclick: () => { const u = viewer.shot(side, 2000, "png"); if (u) h("a", { href: u, download: `${plan.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Rack"} ${side}.png` }).click(); } }, `Bild von ${side}`);
  const groups = byShop((await orderLines())().list);
  frame(`Bauanleitung ${plan.name}`, h("p", { className: "muted" }, `${g.facts.join(". ")}. Stand ${new Date(plan.updated).toLocaleDateString("de")}.`), h("div", { className: "row" }, h("button", { className: "main", id: "guide-print", onclick: () => print() }, "Drucken oder als PDF sichern"), picture("vorn"), picture("hinten")),
    cons ? null : h("p", { className: "note" }, "Die Library ist nicht erreichbar, deshalb fehlen Angaben zu den Steckern."), ...g.problems.map((t) => h("p", { className: "note" }, t)),
    h("div", { className: "shots" }, image("vorn", "Vorn"), image("hinten", "Hinten")),
    h("ol", { className: "guide" }, ...g.phases.map((p) => h("li", {}, h("h2", {}, p.name), ...p.steps.map((s) => h("section", {}, h("b", {}, s.title), s.care ? h("span", { className: "tag jetzt" }, "Fachgerecht ausführen") : null, s.text ? h("p", {}, s.text) : null, s.list?.length ? h("ul", {}, ...s.list.map((t) => h("li", {}, t))) : null))))),
    h("h2", {}, "Material nach Bezugsquelle"), ...groups.flatMap(([shop, l]) => [h("h3", {}, shop === HAVE ? "Schon vorhanden" : shop), h("ul", {}, ...l.map((x) => h("li", {}, h("span", {}, x.name, x.no ? h("small", { className: "muted" }, x.no) : null), h("b", {}, x.unit === "Stk." ? x.n : `${x.n.toLocaleString("de")} ${x.unit}`))))]));
  dialog.scrollTop = 0;
}
function roadmap() {
  frame("Fahrplan", h("p", { className: "muted" }, "Alle vier Bereiche wachsen nebeneinander. Jeder Stand ist benutzbar."), h("div", { className: "road" }, ...ROADMAP.map((r, i) => h("section", {}, h("h2", {}, `${i + 1}. ${r.title}`), h("ul", {}, ...r.items.map(([s, t]) => h("li", {}, h("span", {}, t), h("span", { className: `tag ${s}` }, s === "jetzt" ? "als Nächstes" : s))))))));
}
let exampleDate = "";
async function fresh(key: string): Promise<Plan> {
  if (key === "einfach") return examplePlan();
  const r = await fetch(`/vorlagen/${key}.json`, { cache: "no-cache" }).catch(() => null);
  if (!r?.ok) throw new Error("Das Beispiel ist nicht erreichbar.");
  const p = readPlan(await r.text()); p.id = newId(); return p;
}
/** Öffnet ein Beispiel im aktuellen Stand. Eigene Änderungen daran werden ein Entwurf, das Beispiel selbst bleibt unverändert */
async function template(key: string, loaded?: Plan) {
  const p = loaded ?? await fresh(key); if (dragged) commit(); await save();
  exampleDate = p.updated; store.example(p, key); openPlan(p); renewExample(); await offerDraft(key, p);
}
/** Fragt, was mit früheren, nicht gespeicherten Änderungen an diesem Beispiel geschehen soll. Ohne Antwort bleiben sie unter „Dateien“ */
async function offerDraft(key: string, now: Plan) {
  const r = (await store.all().catch((): Rec[] => [])).find((x) => x.example === key && x.id !== now.id && !plain(x.plan, now)); if (!r) return;
  const when = new Date(r.updated).toLocaleString("de", { dateStyle: "short", timeStyle: "short" });
  const go = (f: () => Promise<unknown>) => async () => { if (dragged) commit(); await save(); try { await f(); } catch (e) { fail("Entwurf", e); } };
  const drop = h("button", { onclick: async () => { if (!drop.dataset.sure) { drop.dataset.sure = "1"; drop.textContent = "Wirklich verwerfen?"; return; } await go(async () => { await store.remove(r.id); notice.ask([]); })(); } }, "Verwerfen");
  notice.ask([h("p", {}, h("b", {}, "Nicht gespeicherte Änderungen"), h("span", {}, `An diesem Beispiel hast du zuletzt am ${when} etwas geändert. Du siehst gerade das Beispiel im aktuellen Stand.`)),
    h("div", { className: "row" }, h("button", { className: "main", onclick: go(async () => openPlan(r.plan)) }, "Wiederherstellen"),
      h("button", { onclick: go(async () => { const p = { ...r.plan, name: `${r.plan.name} (eigener Plan)`, updated: new Date().toISOString() }; await store.own(p); openPlan(p); const n = $<HTMLInputElement>("name"); n.focus(); n.select(); }) }, "Als neuen Plan anlegen"), drop)]);
}
/** Liest den verbundenen Ordner ein und zeigt eine neuere Fassung des offenen Plans */
async function readFolder(fill: "" | "fill" | "all" = "") { const t = (await store.sync(fill)).find((p) => p.id === plan.id), alone = solo; await reload(); if (t) { behind = home.open; openPlan(t, trail.length > 0); behind = false; solo = alone; } storageError = ""; }

// ---------- Startseite ----------
/** Steht in `current`, wenn zuletzt die Startseite offen war */
const HOME = "start";
const home = new Home({
  begin, create: chooseNew, racks: () => void exampleRacks(), file: () => void plans(), old: () => void oldRacks(),
  recent: async () => [...(await store.all()), ...(await store.all("baugruppe")), ...(await store.all("komponente"))].filter((r) => !r.example).sort((a, b) => b.updated.localeCompare(a.updated)).map((r) => r.plan),
  open(p) { openSolo(p); },
  folder: () => ({ can: store.canPick, name: store.dir?.name ?? "", ready: store.ready }),
  async connect(other, old) {
    if (other || !store.dir) { await store.pick(); await readFolder("all"); } else if (await store.connect(true)) await readFolder("fill"); else throw new Error("Der Ordner ist noch nicht verbunden. Der Browser braucht deine Erlaubnis.");
    savedText(); if (old) await oldRacks(store.dir!);
  },
  back: () => (fromEditor ? plan.name : ""), closed() { left(); current(plan.id); },
});
let fromEditor = false, bootDone!: () => void, libDone!: () => void;
/** Ablage gelesen, Library geladen */
const booted = new Promise<void>((r) => { bootDone = r; }), libReady = new Promise<void>((r) => { libDone = r; });
/** Hinter der Startseite baut sich die Bühne auf. Auf schmalen Schirmen und bei Datensparen steht dort ein Bild */
async function backdrop() {
  if (innerWidth <= 900 || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const p = await fresh(START).catch(() => null); if (!p || !home.open || plan.items.length) return;
  exampleDate = p.updated; store.example(p, START); behind = true; openPlan(p); behind = false;
}
/** Alte Projekte aus dem verbundenen Ordner anbieten. Ohne Angabe oder ohne Fund fragt das Fenster nach Ordner oder Dateien */
async function oldRacks(dir?: FileSystemDirectoryHandle) {
  await libReady; const found: File[] = []; if (dir) for (const f of await walk(dir)) if (rackProjects(await f.text().catch(() => "")).length) found.push(f);
  if (dir && !found.length) home.say("Ordner verbunden. Alte Rack-Projekte liegen nicht darin, du kannst einen anderen Ordner auswählen."); loadRacks(found.length ? found : undefined);
}
/** Ein Eintrag der Startseite: `rack` fängt neu an, `rack-side` öffnet das Beispiel. Erst Änderungen machen daraus etwas Eigenes */
async function begin(key: string): Promise<void> {
  await booted; if (!home.open) { if (dragged) commit(); await save(); if (viewer.view === "live") setView(before); }
  if (!STARTS.some((s) => s.key === key)) { await openSample(key); return; }
  const group = (kind: Kind, name: string, folder: string) => { openSolo({ ...emptyPlan(name), level: "baugruppe", kind }, true); picker.show(folder); };
  if (key === "design" || key === "venue") { area = key === "venue" ? "raum" : "design"; openSolo(key === "venue" ? { ...emptyPlan("Neue Location"), venue: true } : emptyPlan("Neues Design"), true); if (key === "venue") viewer.fit(); return; }
  if (key === "rackblende") { shelfOn.panel(true); return; }
  await libReady;
  if (key === "rack") { if (!housings().length) throw new Error("Die Library ist nicht erreichbar, deshalb fehlen die Gehäuse. Bitte später noch einmal versuchen."); shelfOn.rack(true); }
  else if (key === "buehne") { openSolo({ ...emptyPlan("Neue Bühne"), level: "baugruppe", kind: "buehne" }, true); }
  else if (key === "traversen") group("traversen", "Neues Traversenkonstrukt", "rigging/traversen");
  else if (key === "geruest") { openSolo({ ...emptyPlan("Neues Gerüst"), level: "baugruppe", kind: "geruest" }, true); await newScaffold(); }
  else if (key === "line-array") await openSample("line-array-6");
  else if (key === "led-wand") await openSample("led-wand-6x3");
}
/** „Neues Design“ fragt zuerst, was es werden soll: das Ganze oder nur ein Teil */
function chooseNew() {
  const note = h("p", { className: "note", hidden: true }), pick = (key: string, title: string, text: string) => h("li", {}, h("button", { "data-new": key, onclick: async () => {
    // Beim Rack folgt im selben Fenster die Wahl des Gehäuses
    if (key !== "rack") { dialog.close(); say("Wird geöffnet …"); }
    try { await begin(key); } catch (e) { if (key === "rack") { note.textContent = (e as Error).message; note.hidden = false; } else say((e as Error).message); }
  } }, h("b", {}, title), h("small", {}, text)));
  frame("Was möchtest du planen?", h("h2", {}, "Alles zusammen"), h("ul", { className: "new-list" }, pick("design", "Großes Design", "Bühne, Traversen, Licht, Ton und Racks in einem Plan"), pick("venue", "Location", "Räume nach Maß mit Flugpunkten, für alle Projekte")),
    h("h2", {}, "Nur ein Teil"), h("p", { className: "muted" }, "Racks, Bühnen, Traversenkonstrukte, Gerüste und Rackblenden kannst du später in ein großes Design einsetzen."),
    h("ul", { className: "new-list" }, pick("buehne", "Bühne", "Podeste, Geländer und Treppe"), pick("rack", "Rack", "Gehäuse, Geräte und Verkabelung"), pick("rackblende", "Rackblende", "Stecker, Beschriftung und Bohrschablone"), pick("traversen", "Traversenkonstrukt", "Traversen, Ecken und Stützen"), pick("geruest", "Gerüst", "Turm, Regieplatz oder Delay-Tower nach Maß"), pick("line-array", "Line-Array", "Elemente, Loch und Winkel einstellen"), pick("led-wand", "LED-Wand", "Aus Modulen bauen, Bildausschnitt wählen")), note);
}
async function openSample(key: string) {
  if (TEMPLATES.some(([k]) => k === key)) { const p = await fresh(key); area = "design"; home.close(); await template(key, p); return; }
  let p: Plan;
  if (Object.hasOwn(RACKS, key)) { await libReady; const s = await rackSamples(), r = s.list.find((x) => titleOf(x.rack) === RACKS[key]); if (!r) throw new Error("Das Beispiel ist nicht erreichbar."); p = s.build(r.rack); }
  else p = sample(key, BASE[key] ? await fresh(BASE[key]) : undefined, key.startsWith("rackblende") ? await lib.connectors().catch(() => null) : null);
  if (key.startsWith("venue")) area = "raum"; else if (!p.level) area = "design";
  exampleDate = p.updated; store.example(slim(p), key); openSolo(p); renewExample();
  const head = key.startsWith("line-array") && plan.items.find((i) => arrayOf(i.id, plan.items, plan.parts)?.frame.id === i.id); if (head) openArray(head.id);
  const big = key.startsWith("led-wand") && walls(plan.items, plan.parts).sort((a, b) => b.items.length - a.items.length)[0]; if (big) openWall(big.items[0].id);
}
$("to-home").onclick = async () => { if (dragged) commit(); if (phone() && plan.items.length) guard(true); await save(); shut(); if (viewer.view === "live") setView(before); mirror.close(); fromEditor = true; await home.show(); };

async function plans(message = "") {
  await save().catch(() => {});
  const all = await store.all().catch(() => []);
  const run = (f: () => Promise<unknown>) => async () => { try { await f(); await plans(); } catch (e) { if ((e as Error).name !== "AbortError") await plans(e instanceof Conflict ? "In der Datei liegt eine andere Fassung, siehe rechts." : (e as Error).message); } savedText(); };
  const fromTemplate = (f: string) => async () => { try { await template(f); dialog.close(); } catch (e) { await plans((e as Error).message); } };
  const sync = readFolder;
  const folder = !store.canPick ? h("p", { className: "note info" }, "In diesem Browser lässt sich kein Ordner wählen, das geht in Chrome und Edge. Änderungen bleiben hier als Entwurf, „Speichern“ legt den Plan als Datei ab, auf dem Handy über das Teilen-Menü. Zurück kommt er über „Datei öffnen“.")
    : h("div", {}, h("p", {}, store.dir ? store.ready ? `„Speichern“ schreibt in den Ordner „${store.dir.name}“, je Plan eine Datei.` : `Der Ordner „${store.dir.name}“ muss nach dem Neustart wieder verbunden werden.` : "Wähle einen Ordner, dann liegt jeder Plan dort als eigene Datei."),
      h("div", { className: "row" }, store.dir && !store.ready && h("button", { className: "main", onclick: run(async () => { if (await store.connect(true)) await sync("fill"); }) }, "Verbinden"), h("button", { className: store.dir ? "" : "main", onclick: run(async () => { await store.pick(); await sync("all"); }) }, store.dir ? "Anderen Ordner wählen" : "Ordner wählen"), store.ready && h("button", { onclick: run(() => sync()) }, "Neu einlesen"), store.dir && h("button", { onclick: run(() => store.unlink()) }, "Trennen")));
  const read = async (f: File, handle?: FileSystemFileHandle) => {
    if (rackProjects(await f.text()).length) { loadRacks([f]); return; }
    try {
      const p = readPlan(await f.text()), mine = await store.get(p.id).catch(() => undefined), what = compare(p, mine);
      // Ein anderer oder neuerer Stand hier bleibt stehen, die Datei kommt dann als Kopie dazu
      if (what === "konflikt" || (what === "behalten" && !mine!.dirty)) { const q = renew(p); q.name = `${p.name} (geöffnet)`; if (q.level === "komponente") partOf(q).name = q.name; openPlan(q); last = ""; touch(); await save(); }
      else if (what === "behalten") { openPlan(mine!.plan); say("Hier liegen schon neuere, nicht gespeicherte Änderungen an diesem Plan"); }
      else { await store.settle(p, handle ? "datei" : "download", handle ? { handle } : {}); openPlan(p); }
      if (plan.level) await reload(); else if (plan.venue) { await reloadVenues(); show(); } dialog.close();
    } catch (e) { await plans((e as Error).message); }
  };
  const file = h("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: () => { const f = file.files?.[0]; if (f) void read(f); } });
  const choose = async () => { if (!store.canFile) { file.click(); return; } try { const o = await store.open(); await read(o.file, o.handle); } catch (e) { if ((e as Error).name !== "AbortError") await plans((e as Error).message); } };
  const row = (r: Rec) => h("li", {}, h("span", {}, r.name, " ", h("small", { className: "muted" }, new Date(r.updated).toLocaleString("de", { dateStyle: "short", timeStyle: "short" }))), r.dirty && h("span", { className: "tag open" }, "nicht gespeichert"), r.id === plan.id ? h("span", { className: "tag jetzt" }, "offen") : h("button", { onclick: () => { openPlan(r.plan); dialog.close(); } }, "Öffnen"),
    h("button", { onclick: async (e: Event) => { const b = e.target as HTMLButtonElement; if (b.dataset.sure) { await store.remove(r.id); await reloadVenues(); if (r.id === plan.id) openPlan((await store.all()).find((x) => !x.example)?.plan ?? emptyPlan()); await plans(); } else { b.dataset.sure = "1"; b.textContent = r.file && store.ready ? "Wirklich löschen, auch die Datei?" : "Wirklich löschen?"; } } }, "Löschen"));
  const mvr = h("input", { type: "file", accept: ".mvr", hidden: true, id: "mvr-file", onchange: () => { const f = mvr.files?.[0]; if (f) void openMvr(f, mvrCtx()); } });
  const places = all.filter((r) => r.plan.venue && !r.example), own = all.filter((r) => !r.example && !r.plan.venue), drafts = all.filter((r) => r.example);
  frame("Dateien", message ? h("p", { className: "note" }, message) : null, h("h2", {}, "Ablage"), folder, h("h2", {}, "Pläne"),
    own.length ? h("ul", {}, ...own.map(row)) : h("p", { className: "muted" }, "Noch kein eigener Plan. Ein geändertes Beispiel wird mit „Speichern“ zu einem."),
    places.length ? h("h2", {}, "Locations") : null, places.length ? h("ul", { id: "places" }, ...places.map(row)) : null,
    drafts.length ? h("h2", {}, "Nicht gespeicherte Änderungen an Beispielen") : null, drafts.length ? h("ul", {}, ...drafts.map(row)) : null,
    h("h2", {}, "Beispiele"), h("p", { className: "muted" }, "Öffnen immer im aktuellen Stand, mit den Daten der Library."), h("div", { className: "row" }, ...TEMPLATES.map(([f, t]) => h("button", { onclick: fromTemplate(f) }, t))),
    h("h2", {}, "Neu und Dateien"), h("div", { className: "row" }, h("button", { className: "main", id: "plan-new", onclick: chooseNew }, "Neuer Plan"), h("button", { onclick: () => void choose() }, "Datei öffnen"),
      h("button", { title: "Zusätzliche Kopie, zum Beispiel zum Weitergeben", onclick: () => download(slim(plan)) }, "Kopie herunterladen"), file),
    plan.level ? null : h("p", { className: "muted" }, "MVR tauscht Lampen samt Gerätedaten, Nummern, Adressen und 3D-Modelle mit Lichtpulten und anderen Planungsprogrammen aus."), plan.level ? null : h("div", { className: "row" }, h("button", { id: "mvr-in", onclick: () => mvr.click() }, "MVR einlesen"), h("button", { id: "mvr-out", title: "Offener Plan mit Bühne und Traversen als 3D-Modell, Lampen mit ihren GDTF-Dateien", onclick: async (e: Event) => { const b = e.target as HTMLButtonElement; b.disabled = true; b.textContent = "Wird gepackt …"; try { const p = await packed(); saveAs(`${p.name}.mvr`, p.data as Uint8Array<ArrayBuffer>, "application/zip"); b.textContent = "Als MVR sichern"; } catch (x) { await plans((x as Error).message); } b.disabled = false; } }, "Als MVR sichern"), h("button", { id: "mvr-xchange", title: "Stände mit Lichtpulten und anderen Programmen im selben Netz tauschen (MVR-xchange)", onclick: () => net.open() }, "MVR im Netzwerk"), mvr));
}

// ---------- Tasten ----------
addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "s") { e.preventDefault(); if (!e.repeat && !home.open && !document.querySelector("dialog[open]")) void saveFile(); return; }
  if (document.querySelector("dialog[open]")) return;
  if (home.open) { if (e.key === "Escape" && fromEditor) home.close(); return; }
  if (rig.open || led.open) {
    const k = e.key.toLowerCase(), text = (e.target as HTMLElement).matches?.("input:not([type=range],[type=checkbox])");
    if (k === "escape") { e.preventDefault(); $(led.open ? "led-back" : "array-back").click(); } else if ((e.ctrlKey || e.metaKey) && !text && (k === "z" || k === "y")) { e.preventDefault(); if (k === "y" || e.shiftKey) step(redo, undo); else step(undo, redo); }
    return;
  }
  if (e.key === "Escape" && closePanel(true)) { e.preventDefault(); return; }
  if (!askBox.hidden && (e.key === "Enter" || e.key === "Escape")) { e.preventDefault(); (askBox.querySelectorAll("button")[e.key === "Enter" ? 0 : 1] as HTMLButtonElement).click(); return; }
  const typing = (e.target as HTMLElement).matches?.("input:not([type=checkbox],[type=range]),select,textarea");
  if (flatNow() && !typing && flat.key(e)) { e.preventDefault(); return; }
  if (trace && !typing) {
    const t = trace, k = e.key.toLowerCase(), v = VIEWS[+e.key - 1]; if (v && v[0] !== "live") { e.preventDefault(); setView(v[0]); return; }
    if (k === "escape") { if (!t.back()) endTrace(); } else if (k === "enter") t.finish(); else if (k === "backspace" || ((e.ctrlKey || e.metaKey) && k === "z")) t.back(); else if (k === "f") (planner.on ? planner : viewer).fit(); else return; e.preventDefault(); return;
  }
  if (e.key === "Escape" && flatItem && !typing) { e.preventDefault(); flatItem = ""; show(); return; }
  if (e.key === "Escape" && planner.on) { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur?.(); planner.key(e); bar(); return; }
  if (e.key === "Escape" && viewer.view !== "live") {   // geht immer, auch aus einem Feld heraus
    e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur?.();
    if (cabling.on) { if (!cabling.clear()) cabling.on = false; $("hint").textContent = ""; show(); return; }
    if (viewer.cancel()) return; if (sel.length || plane) { sel = []; plane = ""; show(); } else if (inGroup) leaveGroup(); else leaveTruss(); return;
  }
  if (viewer.measuring && !typing && !(e.ctrlKey || e.metaKey) && !VIEWS[+e.key - 1] && !["f", "l"].includes(e.key.toLowerCase())) { if (e.key.toLowerCase() === "m") { viewer.measure(null); bar(); } return; }
  if (viewer.busy && !(e.ctrlKey || e.metaKey)) return;
  // Beim Verkabeln bleiben nur Ansichten, Zoom, Rückgängig und Löschen
  if (cabling.on && !typing && !(e.ctrlKey || e.metaKey) && !VIEWS[+e.key - 1] && !["f", "l"].includes(e.key.toLowerCase())) { if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); cabling.remove(); } return; }
  if (typing) return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey, s = e.shiftKey ? 100 : 10;
  if (mod && k === "z") { e.preventDefault(); if (e.shiftKey) step(redo, undo); else step(undo, redo); return; }
  if (mod && k === "y") { e.preventDefault(); step(redo, undo); return; }
  if (mod && k === "a" && viewer.view !== "live") { e.preventDefault(); selectAll(); return; }
  if (mod || e.altKey) return;
  if (k === "l") { e.preventDefault(); setView(viewer.view === "live" ? before : "live"); return; }
  if (viewer.view === "live" && (fireKey(ctx, e) || laserKey(ctx, e))) { e.preventDefault(); return; }
  if (viewer.view === "live") { if (k === "f") viewer.fit(); else if (k === "escape") { if (sel.length) { sel = []; show(); } else setView(before); } else if (VIEWS[+k - 1]) setView(VIEWS[+k - 1][0]); else return; e.preventDefault(); return; }
  if (planner.on && !(mod || e.altKey) && planner.key(e)) { e.preventDefault(); bar(); return; }
  if (planner.on && (k === "delete" || k === "backspace")) { e.preventDefault(); planner.remove(); bar(); return; }
  if (planner.on && !VIEWS[+k - 1] && !["g", "s", "l", "a", "d", "f2"].includes(k) && !(sel.length && /^(arrow|page)/.test(k))) return;
  if ((flatNow() || patchOn) && !VIEWS[+k - 1] && k !== "l") return;
  const v = VIEWS[+k - 1], top = viewer.view === "oben" || viewer.view === "3d", side = viewer.view === "seite", from = viewer.view === "hinten" ? -1 : 1;
  const go: Record<string, Vec3> = { arrowleft: side ? [0, 0, s] : [-s * from, 0, 0], arrowright: side ? [0, 0, -s] : [s * from, 0, 0], arrowup: top ? [0, 0, -s] : [0, s, 0], arrowdown: top ? [0, 0, s] : [0, -s, 0], pageup: [0, s, 0], pagedown: [0, -s, 0] };
  if (plan.level === "komponente" && !v && k !== "f") return;
  if (v) setView(v[0]); else if (k === "a") { if (!refused()) picker.show(); } else if (k === "r" && mounted()) turnOver(mounted()!); else if (k === "r") rotate(viewer.axis(), e.shiftKey ? -15 : -90); else if (k === "d") duplicate(); else if (k === "e" && !mounted()) exchange(); else if (k === "f") viewer.fit(); else if (k === "f2") rename(); else if ((k === "delete" || k === "backspace") && plane) removePlane(plane); else if (k === "delete" || k === "backspace") remove(); else if (k === "g") { if (e.shiftKey) ungroup(); else group(); } else if (k === "s") lock(); else if (k === "p") pointToPoint(); else if (k === "m") { viewer.measure("frei"); bar(); } else if (mounted() && go[k]) { if (/up|down/.test(k)) hop(mounted()!, k.endsWith("up"), e.shiftKey ? 1 : 0.5); } else if (go[k] && sel.length) shift(go[k]); else return;
  e.preventDefault();
});
$("save").onclick = () => void saveFile(); $("undo").onclick = () => step(undo, redo); $("redo").onclick = () => step(redo, undo); $("plans").onclick = () => void plans(); $("road").onclick = roadmap; $("live").onclick = () => setView(viewer.view === "live" ? before : "live");
$("name").onchange = () => { const v = $<HTMLInputElement>("name").value.trim(); edit(() => { plan.name = v || (plan.level === "baugruppe" ? "Neue Baugruppe" : plan.level ? "Neue Komponente" : "Neuer Plan"); if (plan.level === "komponente") partOf(plan).name = plan.name; }); $<HTMLInputElement>("name").value = plan.name; };
addEventListener("focus", () => { if (Date.now() - lib.checked > 600_000) void refresh(); });
addEventListener("pagehide", () => void save()); document.addEventListener("visibilitychange", () => { if (document.hidden) void save(); });
// Nur wenn der Browser den Entwurf nicht halten kann, geht beim Schließen etwas verloren
addEventListener("beforeunload", (e) => { if (storageError && store.filed(plan.id).dirty) e.preventDefault(); });

// ---------- Start ----------
if (matchMedia("(prefers-reduced-motion: reduce)").matches) LOOK.motion = false;
tabs(); bar(); listen(ctx); last = state();   // der leere Plan vor dem Laden ist kein Entwurf
const query = new URLSearchParams(location.search), wish = known(query.get("start") ?? "") ? query.get("start")! : "", level = LEVELS.find(([a]) => a === query.get("ebene"));
// Neu laden soll dort weitermachen, wo man ist, und nicht noch einmal beginnen
if (query.has("start")) { query.delete("start"); history.replaceState(null, "", `${location.pathname}${query.size ? `?${query}` : ""}`); }
if (watch) { document.body.classList.add("watching"); watch.ready(); }
else if (cloud) {
  document.body.classList.add("hosted");
  // Im Reiter von StageCraft ist wenig Platz. Das iPhone kann kein Vollbild, dort fehlt der Knopf
  if (document.fullscreenEnabled) {
    const full = h("button", { id: "full", className: cloud?.set ? "main" : "", title: "Vision über den ganzen Bildschirm, Escape beendet", onclick: () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => say("Vollbild geht in diesem Browser nicht")) }, "Vollbild");
    $("road").after(full); document.addEventListener("fullscreenchange", () => { full.textContent = document.fullscreenElement ? "Vollbild beenden" : "Vollbild"; });
  }
  try { await store.init(); await reload(); await cloud.begin(); await openSub(cloud.sub); } catch (e) { openPlan(emptyPlan()); fail("StageCraft", e); }
} else try {
  await store.init(); if (store.ready) await store.sync();
  await reload();
  const cur = await meta.get<string>("current"), rec = (cur && !cur.startsWith("beispiel:") && (await store.get(cur))) || undefined, all = await store.all(), example = cur?.startsWith("beispiel:") ? cur.slice(9) : "";
  // Die Startseite sieht, wer neu ist, sie zuletzt offen hatte oder dort nur ein Beispiel angesehen hat
  if (wish || (!level && (cur === HOME || (!cur && !all.length && !docs.length) || (example && !TEMPLATES.some(([k]) => k === example))))) {
    await home.show(); bootDone(); void (wish ? begin(wish).catch((e) => home.say((e as Error).message)) : Promise.resolve()).then(backdrop);
  } else {
    // Zuletzt ein Beispiel oder noch nichts Eigenes: das Beispiel im aktuellen Stand, frühere Änderungen daran auf Nachfrage
    const own = rec ?? (example ? undefined : all.find((r) => !r.example)), old = own?.example === "einfach" && plain(own.plan, examplePlan()), key = old ? START : own?.example ?? example;
    if (own && !own.example) openSolo(own.plan);
    else { try { await template(TEMPLATES.some(([k]) => k === key) ? key : START); } catch { if (own) openPlan(own.plan); else await template("einfach"); } }
  }
} catch { const p = examplePlan(); exampleDate = p.updated; store.example(p, "einfach"); openPlan(p); storageError = NO_DRAFT; savedText(); right(); if (!level) { bootDone(); await home.show(); if (wish) void begin(wish).catch((e) => home.say((e as Error).message)); } }
bootDone();
await refresh(); libDone(); void feeds.init();
// Direkt in eine Ebene: ?ebene=komponente&art=rack. Dorthin soll später die Adresse der Rack-Manufaktur zeigen
if (level) { const k = query.get("art"); area = level[0]; if (k && Object.hasOwn(KINDS, k)) filter = k as Kind; left(); }

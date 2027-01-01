// Verkabelung im Rack: Anschlüsse aus den Library-Daten, Prüfung, passendes Kabel, Länge, Weg und Kabelliste. Ohne Browser nutzbar.
// Ein Kabel steht an einem seiner beiden Teile (`Item.wires`), wie feste Verbindungen. So geht es mit Kopien, Baugruppen und Rückgängig mit.
// Regeln und Daten stammen aus der Rack-Manufaktur (docs/plan-wiring.md dort, wiring.json der Library). Beschreibung: docs/verkabelung.md
import { Quaternion, Vector3 } from "three";
import { gridOf, type Connector, type Connectors } from "./panel.ts";
import type { Item, Part, Vec3 } from "./plan.ts";
import { frontOf, isSys } from "./sysboxx.ts";
import { cases, FRONT, HE, number, onTray, slotIn, type Slot } from "./rack.ts";

/** Kabel: eigener Anschluss, anderes Objekt, Anschluss dort. `cable` fehlt bei selbst konfektionierten, `name` ist dann die Leitung */
export interface Wire { id: string; nr: number; own: string; to: string; at: string; cable?: string; name?: string; /** Länge in m */ len: number; label?: string }
/** Eine Seite einer Verbindung: Steckgesicht mit Stecker (m) oder Buchse (f), oder eine Anschlussart zum Löten und Schrauben */
export interface End { face?: string; gender?: "m" | "f"; term?: string }
interface Named { n: string }
export interface CableType extends Named { kind: "patch" | "bulk"; a?: End; b?: End; lengths?: number[]; spec?: string }
/** Steckgesichter, Anschlussarten, Kabel und Kabelstecker (rackmanufaktur/wiring.json) */
export interface Wiring {
  faces: Record<string, Named & { fam?: string; mates?: string[]; any?: boolean }>; terminations: Record<string, Named>;
  ioFaces: Record<string, End & { none?: boolean }>; cables: Record<string, CableType>; plugs: Record<string, Named & { art?: string; front?: End }>;
  /** 3D-Formen der Stecker und Bedienteile, gelesen von rack3d.js */
  models3d?: unknown;
}
type Dir = "in" | "out" | "io";
export interface IoGroup { type: string; count: number; label?: string | null; dir?: Dir | null; ports?: ({ label?: string; dir?: Dir; face?: string; gender?: "m" | "f" } | null)[] | null }
/** Anschlüsse eines Library-Geräts, vorn und hinten */
export interface Io { front?: IoGroup[] | null; rear?: IoGroup[] | null }
interface Mark { t: string; io?: string; x: number; y: number }
/** Maßstäbliche Ansicht eines Geräts (views/….json) */
export interface DeviceView { w?: number; h?: number; hw?: number; f?: Mark[]; r?: Mark[] }
/** Alles aus der Library, was die Verkabelung braucht */
export interface Kit { wiring: Wiring; cons: Connectors; io(part: string): Io | undefined; view(part: string): DeviceView | null | undefined }

export interface Port {
  key: string; item: string; port: string;
  /** Gerät oder Blende, dazu der Platz im Rack */
  owner: string; where: string; label: string;
  mate: End | null; /** Vorderseite eines Blendensteckers */ front?: End | null; dir?: Dir | null;
  /** Lage im Raum und Richtung, in die der Anschluss zeigt */
  at: Vec3; n: Vec3; /** Ein Einbauteil der Gegenseite sitzt davor */ hidden: boolean;
}

const V = (a: Vec3) => new Vector3(...a), Q = (i: Item) => new Quaternion(...i.rot), r1 = (x: number) => Math.round(x * 10) / 10 + 0;
const text = (v: unknown, max: number) => typeof v === "string" && v.length <= max;
export const validWires = (l: Wire[]) => Array.isArray(l) && l.length <= 2000 && l.every((w) => !!w && text(w.id, 100) && Number.isInteger(w.nr) && w.nr > 0 && text(w.own, 200) && text(w.to, 100) && text(w.at, 200) && Number.isFinite(w.len) && w.len > 0 && w.len <= 1000 && [[w.cable, 80], [w.name, 200], [w.label, 200]].every(([v, m]) => v === undefined || text(v, m as number)));

// ---------- Anschlüsse ----------
/** Anschlüsse eines Geräts oder einer Blende, Lage ab dem Ursprung des Teils (Unterkante, Mitte) */
function local(i: Item, p: Part, kit: Kit): Omit<Port, "key" | "item" | "owner" | "where" | "hidden">[] {
  const [w, h, d] = p.size, out: Omit<Port, "key" | "item" | "owner" | "where" | "hidden">[] = [];
  // Blendenstecker: angeschlossen wird hinter dem Steckerkörper
  const con = (port: string, x: number, y: number, key: string, name: string, back: number) => {
    const c: Connector | undefined = kit.cons.connectors[key]; if (!c || c.type === "blank" || c.type === "open") return;
    out.push({ port, label: `${name} · ${c.s || c.n}`, mate: c.sides?.rear ?? null, front: c.sides?.front ?? null, at: [r1(x - FRONT / 2), r1(h - y), r1(back - (c.b3d?.body?.depth ?? 22))], n: [0, 0, -1] });
  };
  const said = (l?: string) => (l ? ` „${l}“` : "");
  if (p.make?.kind === "blende") { p.make.cutouts.forEach((c, k) => { if (c.con) con(`c:${c.id}`, c.x, c.y, c.con, `Stecker ${k + 1}${said(c.label)}`, -d / 2); }); return out; }
  if (p.model && "holes" in p.model) { const g = gridOf(p.model.holes); i.face?.plugs?.forEach((q, k) => { if (q && g[k]) con(`p:${k}`, g[k].x, g[k].y, q.con, `Loch ${k + 1}${said(q.label)}`, d / 2 - 2); }); return out; }
  if (isSys(p)) { const b = i.face?.rows?.flat() ?? []; frontOf(p, i.face).m.cutouts.forEach((c) => { if (!c.con) return; const [id, k] = [c.id.slice(0, c.id.lastIndexOf(":")), +c.id.slice(c.id.lastIndexOf(":") + 1)]; con(`x:${c.id}`, c.x, c.y, c.con, `Blech ${b.findIndex((x) => x.id === id) + 1}, Loch ${k + 1}${said(c.label)}`, d / 2 - 2); }); return out; }
  const io = kit.io(p.id); if (!io) return out;
  const view = kit.view(p.id), W = view?.w ?? FRONT, H = view?.h ?? Math.max(0.5, Math.round((h / HE) * 2) / 2) * HE;
  for (const s of ["f", "r"] as const) {
    const marks = view?.[s] ?? [], used = new Set<number>(), spread: (typeof out)[number][] = [], shift = s === "r" && !view?.w ? (FRONT - (view?.hw ?? FRONT)) / 2 : 0, turn = s === "f" ? 1 : -1;
    const place = (o: (typeof out)[number], x: number, y: number) => { o.at = [r1(turn * (x - 0.5) * w), r1((1 - y) * h), r1((turn * d) / 2)]; };
    (io[s === "f" ? "front" : "rear"] ?? []).forEach((g, k) => {
      const f = kit.wiring.ioFaces[g.type]; if (f?.none) return;   // Anzeige, Taster, Sicherung
      for (let n = 0; n < Math.min(200, g.count); n++) {
        const q = g.ports?.[n] ?? {}, name = g.label || kit.wiring.faces[f?.face ?? ""]?.n || g.type, gender = q.gender ?? f?.gender, face = q.face ?? f?.face;
        const o: (typeof out)[number] = { port: `${s}:${k}:${n}`, label: q.label || (g.count > 1 ? `${name} · ${n + 1}/${g.count}` : name), mate: face ? { face, ...(gender ? { gender } : {}) } : null, dir: q.dir ?? g.dir ?? null, at: [0, 0, 0], n: [0, 0, turn] };
        const at = marks.findIndex((m, j) => !used.has(j) && (m.t === g.type || m.io === g.type)); if (at < 0) spread.push(o); else { used.add(at); place(o, (marks[at].x + shift) / W, marks[at].y / H); }
        out.push(o);
      }
    });
    // Ohne maßstäbliche Ansicht: gleichmäßig über die Seite verteilt
    spread.forEach((o, n) => place(o, 0.06 + (0.88 * (n + 0.5)) / spread.length, 0.5));
  }
  return out;
}
/** Platz eines Teils: das Gehäuse und der Einbauplatz, bei Geräten auf einer Wanne der Platz der Wanne */
function home(i: Item, items: Item[], parts: Record<string, Part>): { box: Item; slot: Slot | null } | null {
  for (const box of cases(items, parts)) { const s = slotIn(i, box, parts); if (s) return { box, slot: s }; }
  const t = items.find((x) => x !== i && onTray(i, x, parts)); if (t) return home(t, items, parts);
  return null;
}
const over = (a: Slot, b: Slot) => a.u < b.u + b.he - 0.01 && b.u < a.u + a.he - 0.01;
/** Alle Anschlüsse dieser Teile. `only` beschränkt auf einzelne, für die Lage der Nachbarn zählen trotzdem alle */
export function ports(items: Item[], parts: Record<string, Part>, kit: Kit, only?: Set<string>): Port[] {
  const all = items.flatMap((i) => { const s = !only || only.has(i.id) ? home(i, items, parts) : null; return s ? [{ i, ...s }] : []; }), sides = new Map<string, Slot[]>();
  for (const box of cases(items, parts)) sides.set(box.id, items.flatMap((i) => slotIn(i, box, parts) ?? []));
  return items.flatMap((i) => {
    if (only && !only.has(i.id)) return []; const p = parts[i.part], list = p ? local(i, p, kit) : []; if (!list.length) return [];
    const at = all.find((x) => x.i === i), s = at?.slot, q = Q(i), pos = V(i.pos), where = s && at ? `HE ${number(s, parts[at.box.part].bay!.he).toLocaleString("de")}, ${s.side}` : "";
    const block = s && at ? sides.get(at.box.id)!.some((o) => o.side !== s.side && o.item !== i && over(o, s)) : false, out = at ? new Vector3(0, 0, s?.side === "hinten" ? -1 : 1).applyQuaternion(Q(at.box)) : null;
    return list.map((o) => { const n = V(o.n).applyQuaternion(q); return { ...o, key: `${i.id}|${o.port}`, item: i.id, owner: p.name, where, at: V(o.at).applyQuaternion(q).add(pos).toArray().map(r1) as Vec3, n: n.toArray().map(r1) as Vec3, hidden: block && !!out && n.dot(out) < 0 }; });
  });
}

// ---------- Prüfung ----------
export type Fit = "ok" | "make" | "warn" | "bad";
export const FITS: Record<Fit, string> = { ok: "passt", make: "selbst konfektionieren", warn: "prüfen", bad: "passt nicht" };
export interface Check { fit: Fit; text: string; /** Fertige Kabel, die auf beiden Seiten passen */ cables: string[] }
const famOf = (w: Wiring, f: string) => w.faces[f]?.fam ?? f;
export const sideName = (w: Wiring, e?: End | null) => (!e ? "unbekannt" : e.term ? w.terminations[e.term]?.n ?? e.term : `${w.faces[e.face ?? ""]?.n ?? e.face ?? "unbekannt"}${e.gender ? (e.gender === "m" ? " Stecker" : " Buchse") : ""}`);
/** Steckt dieses Kabelende in diesem Anschluss? */
export function plugFits(w: Wiring, end?: End, port?: End | null): boolean {
  if (!end?.face || !port?.face) return false; const a = famOf(w, end.face), b = famOf(w, port.face), mates = w.faces[port.face]?.mates ?? [], any = (f: string) => !!w.faces[f]?.any;
  const face = end.face === port.face || mates.includes(end.face) || mates.includes(a) || (a === b && (any(port.face) || any(end.face) || a === "rj45" || (a === "speakon" && end.face === "speakon4")));
  return face && !(port.gender && end.gender && port.gender === end.gender);
}
const patch = (w: Wiring, a: End, b: End) => Object.keys(w.cables).filter((k) => { const c = w.cables[k]; return c.kind === "patch" && ((plugFits(w, c.a, a) && plugFits(w, c.b, b)) || (plugFits(w, c.a, b) && plugFits(w, c.b, a))); });
/** Kabelstecker zum Selbstanschluss für diesen Anschluss */
const plugFor = (w: Wiring, port: End) => Object.values(w.plugs).find((p) => plugFits(w, p.front, port));
const POWER = /^(powercon|iec|schuko|cee|powerlock|cpot|dc$|han_|lk\d)/;
const DOMAIN: Record<string, Domain> = { xlr3: "audio", jack63: "audio", rca: "audio", combo: "audio", euroblock: "audio", xlr5: "dmx", rj45: "netz", ethercon: "netz", sfp: "netz", optical: "netz", bnc: "video", hdmi: "video", speakon4: "lautsprecher", speakon8: "lautsprecher" };
export type Domain = "strom" | "audio" | "dmx" | "netz" | "video" | "lautsprecher" | "sonstiges";
export const DOMAINS: Record<Domain, string> = { strom: "Strom", audio: "Audio", dmx: "DMX", netz: "Netzwerk", video: "Video und Takt", lautsprecher: "Lautsprecher", sonstiges: "Sonstiges" };
const domain = (f?: string): Domain | null => (!f ? null : POWER.test(f) ? "strom" : DOMAIN[f] ?? "sonstiges");
/** Steckgesicht, das über das Signal entscheidet: am Gerät der Anschluss selbst, an Lötblenden die Vorderseite */
const signal = (p: Port) => (p.mate?.face ? p.mate : p.front ?? null);
export const domainOf = (a: Port, b?: Port): Domain => domain(signal(a)?.face) ?? (b && domain(signal(b)?.face)) ?? "sonstiges";
export function check(a: Port, b: Port, w: Wiring): Check {
  const x = a.mate, y = b.mate, notes: string[] = []; let fit: Fit = "ok", said = "", cables: string[] = [];
  if (!x || !y) return { fit: "warn", text: "Anschlussart fehlt in der Library, bitte am Gerät prüfen", cables };
  if (x.term || y.term) {
    // Ein Lötanschluss trägt, was sein Stecker vorn trägt. Strom darf nie an ein Signal
    const s = signal(a), t = signal(b), da = domain(s?.face), db = domain(t?.face), names = `${sideName(w, s)} und ${sideName(w, t)}`;
    if (da && db && da !== db) { if (da === "strom" || db === "strom") return { fit: "bad", text: `Strom und Signal: ${names}`, cables }; notes.push(`Signal prüfen: ${names}`); }
    if (x.term && y.term) { fit = notes.length ? "warn" : "make"; said = `Leitung direkt anschließen: ${sideName(w, x)} und ${sideName(w, y)}`; }
    else { const port = x.term ? y : x, plug = plugFor(w, port); fit = notes.length ? "warn" : "make"; said = `Kabel konfektionieren: ${sideName(w, x.term ? x : y)} und ${plug ? plug.art ?? plug.n : `Kabelstecker passend zu ${sideName(w, port)}`}`; }
  } else {
    cables = patch(w, x, y); const [f, g] = [x.face!, y.face!], fa = famOf(w, f), fb = famOf(w, g), ma = w.faces[f]?.mates ?? [], mb = w.faces[g]?.mates ?? [], da = domain(f), db = domain(g);
    if (!cables.length) { if (!(fa === fb || ma.includes(fb) || mb.includes(fa) || ma.includes(g) || mb.includes(f)) || (da !== db && (da === "strom" || db === "strom"))) return { fit: "bad", text: `${sideName(w, x)} passt nicht zu ${sideName(w, y)}`, cables }; fit = "make"; said = "Kein fertiges Kabel in der Library, Adapter oder eigenes Kabel"; }
    if (!x.gender || !y.gender) { if (fit === "ok") fit = "warn"; notes.push("Stecker oder Buchse am Gerät nicht angegeben, vor dem Bestellen prüfen"); }
  }
  if (a.dir && a.dir === b.dir && a.dir !== "io") { fit = "warn"; notes.push(a.dir === "out" ? "Zwei Ausgänge verbunden" : "Zwei Eingänge verbunden"); }
  return { fit, text: [said, ...notes].filter(Boolean).join(". "), cables };
}

// ---------- Kabel, Länge, Weg ----------
const BULK: Record<string, string> = { xlr: "meter_mic", rj45: "meter_cat6a", bnc: "meter_coax75", powercon: "meter_h07rnf", iec: "meter_h07rnf", schuko: "meter_h07rnf", speakon: "meter_ls4" };
/** Leitung für selbst konfektionierte Kabel */
export function bulkFor(a: Port, b: Port, w: Wiring): string | null {
  const f = [signal(a)?.face, signal(b)?.face].filter((x) => x !== undefined), id = f.includes("xlr5") ? "meter_dmx" : f.map((x) => BULK[famOf(w, x)]).find(Boolean); return id && w.cables[id] ? id : null;
}
/** Geschätzte Länge in m: Abstand in Breite, Höhe und Tiefe, dazu 10 cm Führung und 30 cm Reserve */
export const need = (a: Port, b: Port) => (a.at.reduce((s, x, k) => s + Math.abs(x - b.at[k]), 0) + 400) / 1000;
export const pickLen = (list: number[] | undefined, m: number) => { const l = [...(list ?? [])].sort((x, y) => x - y); return l.find((x) => x >= m - 1e-9) ?? null; };
const half = (m: number) => Math.ceil(m * 2 - 1e-9) / 2;
/** Passende Länge zu einem Kabel. Reicht die längste nicht, wird auf halbe Meter gerundet */
export const lengthOf = (cable: string | undefined, a: Port, b: Port, w: Wiring) => pickLen(cable ? w.cables[cable]?.lengths : undefined, need(a, b)) ?? half(need(a, b));
/** Reicht diese Länge für den geschätzten Weg? */
export const short = (x: Wire, a: Port, b: Port) => x.len < need(a, b) - 0.4;
/** Kabel oder Leitung einer Verbindung, mit dem Namen als Rückfall ohne Library */
export function use(x: Wire, cable: string | undefined, a: Port, b: Port, w: Wiring): void {
  const name = w.cables[cable ?? bulkFor(a, b, w) ?? ""]?.n; if (cable) x.cable = cable; else delete x.cable; if (name) x.name = name; else delete x.name; x.len = lengthOf(cable, a, b, w);
}
export const wiresOf = (items: Item[]) => items.flatMap((i) => (i.wires ?? []).map((wire) => ({ from: i, wire }))).sort((a, b) => a.wire.nr - b.wire.nr);
/** Verbindet zwei Anschlüsse. null, wenn sie nicht zueinander passen oder schon belegt sind */
export function connect(a: Port, b: Port, items: Item[], w: Wiring, id: string): Wire | null {
  const c = check(a, b, w), all = wiresOf(items), busy = new Set(all.flatMap(({ from, wire }) => [`${from.id}|${wire.own}`, `${wire.to}|${wire.at}`])), from = items.find((i) => i.id === a.item);
  if (!from || a.key === b.key || c.fit === "bad" || busy.has(a.key) || busy.has(b.key)) return null;
  const x: Wire = { id, nr: Math.max(0, ...all.map((o) => o.wire.nr)) + 1, own: a.port, to: b.item, at: b.port, len: 1 }; use(x, c.cables[0], a, b, w); (from.wires ??= []).push(x); return x;
}
/** Entfernt Kabel */
export function cut(items: Item[], ids: Set<string>): void { for (const i of items) if (i.wires?.some((w) => ids.has(w.id))) { i.wires = i.wires.filter((w) => !ids.has(w.id)); if (!i.wires.length) delete i.wires; } }
/** Nach dem Kopieren im selben Rack: Jede Nummer und jede Kennung gibt es nur einmal */
export function renumber(items: Item[], id: () => string): void {
  const nr = new Set<number>(), ids = new Set<string>(); let top = Math.max(0, ...wiresOf(items).map((x) => x.wire.nr));
  for (const { wire } of wiresOf(items)) { if (nr.has(wire.nr)) wire.nr = ++top; if (ids.has(wire.id)) wire.id = id(); nr.add(wire.nr); ids.add(wire.id); }
}

/** Freier Kanal zwischen Geräten (434 mm) und Schienen */
const DUCT = 228;
/** Weg des Kabels: aus dem Anschluss, zur näheren Seitenwand, daran hoch oder herunter, zum Ziel. Nachbarn laufen etwas versetzt */
export function route(a: Port, b: Port, items: Item[], parts: Record<string, Part>, nr = 0): Vec3[] {
  const from = items.find((i) => i.id === a.item)!, box = home(from, items, parts)?.box, q = box ? Q(box) : new Quaternion(), zero = box ? V(box.pos) : new Vector3(), back = q.clone().invert();
  const inn = (p: Vec3) => V(p).sub(zero).applyQuaternion(back), dir = (p: Vec3) => V(p).applyQuaternion(back), A = inn(a.at), B = inn(b.at), step = ((nr * 3) % 7) - 3, out = 34 + step * 3;
  const A1 = A.clone().addScaledVector(dir(a.n), out), B1 = B.clone().addScaledVector(dir(b.n), out), pts = [A, A1], near = Math.abs(A.y - B.y) < 30 && Math.abs(A1.z - B1.z) < 60;
  if (near) { const low = Math.min(A.y, B.y) - Math.min(24, 8 + Math.abs(A.x - B.x) / 8); pts.push(new Vector3((A.x + B.x) / 2, low, (A1.z + B1.z) / 2)); }
  else if (box) { const x = (A.x + B.x < 0 ? -1 : 1) * (DUCT + step * 1.5); pts.push(new Vector3(x, A.y, A1.z), new Vector3(x, B.y, B1.z)); }
  pts.push(B1, B); return pts.map((p) => p.applyQuaternion(q).add(zero).toArray().map(r1) as Vec3);
}

// ---------- Liste ----------
export interface Row { wire: Wire; from: Item; /** fehlt, wenn es den Anschluss nicht mehr gibt */ a?: Port; b?: Port; check?: Check; plugs: string[]; /** Artikel dazu, soweit bekannt */ plugIds: (string | null)[]; /** Artikel der Leitung bei selbst konfektionierten */ bulk?: string; short: boolean }
/** Alle Kabel mit Anschlüssen, Prüfung und den Kabelsteckern für selbst konfektionierte */
export function rows(items: Item[], parts: Record<string, Part>, kit: Kit, all?: Port[]): Row[] {
  const list = wiresOf(items); if (!list.length) return [];
  const at = new Map((all ?? ports(items, parts, kit, new Set(list.flatMap((x) => [x.from.id, x.wire.to])))).map((p) => [p.key, p]));
  return list.map(({ from, wire: raw }) => {
    let wire = raw; const a = at.get(`${from.id}|${wire.own}`), b = at.get(`${wire.to}|${wire.at}`); if (!a || !b) return { wire, from, ...(a ? { a } : {}), ...(b ? { b } : {}), plugs: [], plugIds: [], short: false };
    // Übernommene Kabel ohne Namen bekommen ihn aus der Library
    const bulk = wire.cable ? null : bulkFor(a, b, kit.wiring), name = wire.name ?? kit.wiring.cables[wire.cable ?? bulk ?? ""]?.n, ends = wire.cable ? [] : [a, b].flatMap((p) => (p.mate?.face ? [{ mate: p.mate, plug: plugFor(kit.wiring, p.mate) }] : [])); if (name && !wire.name) wire = { ...wire, name };
    const c = check(a, b, kit.wiring); if (wire.cable && c.fit !== "bad" && !c.cables.includes(wire.cable)) { c.fit = "warn"; c.text = ["Das gewählte Kabel passt nicht auf beiden Seiten", c.text].filter(Boolean).join(". "); }
    return { wire, from, a, b, check: c, short: short(wire, a, b), ...(bulk ? { bulk } : {}), plugs: ends.map(({ mate, plug: f }) => f?.art ?? f?.n ?? `Kabelstecker passend zu ${sideName(kit.wiring, mate)}`), plugIds: ends.map(({ plug: f }) => (f ? Object.keys(kit.wiring.plugs).find((k) => kit.wiring.plugs[k] === f) ?? null : null)) };
  });
}
export const m = (x: number) => `${x.toLocaleString("de", { maximumFractionDigits: 2 })} m`;
export const wireName = (x: Wire) => (x.cable ? x.name ?? "Kabel" : `${x.name ?? "Leitung"}, selbst konfektionieren`);
export const endName = (p?: Port) => (p ? `${p.owner}${p.where ? ` (${p.where})` : ""}, ${p.label}` : "Anschluss fehlt");
/** Material: fertige Kabel je Länge, Leitung in Metern, dazu die Kabelstecker. Geht auch ohne Library, dann ohne Stecker */
export function cableList(items: Item[], list: Row[] = []): { name: string; count: string; /** Stück, bei Leitung Meter */ n: number }[] {
  const ready = new Map<string, number>(), metres = new Map<string, number>(), plugs = new Map<string, number>(), add = (x: Map<string, number>, k: string, n: number) => x.set(k, (x.get(k) ?? 0) + n);
  const known = new Map(list.map((r) => [r.wire.id, r.wire.name])); for (const { wire } of wiresOf(items)) { const w = { ...wire, name: wire.name ?? known.get(wire.id) }; if (w.cable) add(ready, `${w.name ?? "Kabel"}, ${m(w.len)}`, 1); else add(metres, w.name ?? "Leitung, Art offen", w.len); }
  for (const r of list) for (const p of r.plugs) add(plugs, p, 1);
  const sorted = (x: Map<string, number>) => [...x].sort((a, b) => a[0].localeCompare(b[0], "de", { numeric: true }));
  return [...sorted(ready).map(([name, n]) => ({ name, count: String(n), n })), ...sorted(metres).map(([name, n]) => ({ name, count: m(n), n })), ...sorted(plugs).map(([name, n]) => ({ name, count: String(n), n }))];
}
const PINS: Record<string, string> = {
  xlr3: "XLR 3-polig: Pin 1 Schirm, 2 heiß (+), 3 kalt (−)", xlr5: "DMX 5-polig: Pin 1 Schirm, 2 Data −, 3 Data +, 4 und 5 frei", speakon4: "speakON: 1+ und 1− Weg 1, 2+ und 2− Weg 2", speakon8: "speakON 8-polig: 1± bis 4± je Weg",
  rj45: "RJ45: T568B", ethercon: "RJ45: T568B", bnc: "BNC: Innenleiter Signal, Schirm Masse", jack63: "Klinke: Spitze heiß (+), Ring kalt (−), Hülse Schirm", rca: "Cinch: Stift Signal, Hülse Schirm",
};
/** Übliche Belegung für selbst konfektionierte Kabel */
export function pinout(r: Row): string[] { return [...new Set([r.a, r.b].flatMap((p) => { const f = p && signal(p)?.face; return !f ? [] : /^(powercon|iec|schuko)/.test(f) ? ["Netz: L braun, N blau, PE grün-gelb"] : PINS[f] ? [PINS[f]] : []; }))]; }
/** Feld einer CSV-Datei, ohne dass Excel es als Formel liest */
export const cell = (x: string | number) => { const s = String(x), t = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
/** Kabelliste zum Beschriften und Bestellen, für Excel mit Semikolon */
export function csv(list: Row[]): string {
  return `\ufeff${[["Nummer", "Von", "Anschluss", "Nach", "Anschluss", "Kabel", "Länge m", "Beschriftung", "Prüfung"], ...list.map((r) => [r.wire.nr, ...[r.a, r.b].flatMap((p) => (p ? [`${p.owner}${p.where ? ` (${p.where})` : ""}`, p.label] : ["Anschluss fehlt", ""])), wireName(r.wire), r.wire.len.toLocaleString("de", { useGrouping: false }), r.wire.label ?? "", r.check ? [FITS[r.check.fit], r.check.text].filter(Boolean).join(": ") : ""])].map((l) => l.map(cell).join(";")).join("\r\n")}\r\n`;
}

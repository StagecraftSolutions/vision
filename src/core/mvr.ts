// MVR (My Virtual Rig, DIN SPEC 15801): Zip mit GeneralSceneDescription.xml, GDTF-Dateien und 3D-Modellen für Lichtpulte und andere Planungsprogramme. Ohne Browser nutzbar.
// Achsen: MVR rechnet in mm mit Z nach oben und Y vom Publikum weg, Vision mit Y nach oben und Z zum Publikum. docs/mvr.md
import { Matrix4, Quaternion, Vector3 } from "three";
import { strFromU8, strToU8, zipSync } from "three/addons/libs/fflate.module.js";
import { DROP } from "./gdtf.ts";
import { HOOK } from "./gear.ts";
import type { Groups } from "./groups.ts";
import { direction, optics, settings } from "./light.ts";
import { archive, ID, mul, type Mat } from "./mesh.ts";
import { LAYERS, newId, type Item, type Layer, type Mvr, type Part, type Vec3 } from "./plan.ts";
import { MAXU, SIZE, withMode, type Mode, type Patch } from "./patch.ts";
import { all, at, el, esc, kid, kids, parse, text, val, type Node } from "./xml.ts";

type Parts = Record<string, Part>;
const FILE = "GeneralSceneDescription.xml", BAD = "Die MVR-Datei ist beschädigt.";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Feste UUID zu einer Kennung, damit ein Teil beim nächsten Austausch wiedererkannt wird */
export function uuidOf(id: string): string {
  if (UUID.test(id)) return id.toLowerCase();
  let x = ""; for (let s = 0; s < 4; s++) { let a = 0x811c9dc5 ^ (s * 0x9e3779b1); for (let i = 0; i < id.length; i++) a = Math.imul(a ^ id.charCodeAt(i), 0x01000193) ^ (a >>> 13); x += ((Math.imul(a ^ (a >>> 16), 2654435761) ^ (a >>> 7)) >>> 0).toString(16).padStart(8, "0"); }
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-4${x.slice(13, 16)}-8${x.slice(17, 20)}-${x.slice(20, 32)}`;
}
const C = new Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1), BACK = C.clone().invert(), num = (n: number) => String(+n.toFixed(6) || 0);
export function toMatrix(pos: Vec3, rot: Item["rot"] = [0, 0, 0, 1]): string {
  const m = C.clone().multiply(new Matrix4().compose(new Vector3(...pos), new Quaternion(...rot), new Vector3(1, 1, 1))).multiply(BACK), e = m.elements;
  return [0, 4, 8, 12].map((k) => `{${num(e[k])},${num(e[k + 1])},${num(e[k + 2])}}`).join("");
}
export function fromMatrix(m: Matrix4): { pos: Vec3; rot: Item["rot"] } {
  const p = new Vector3(), q = new Quaternion(); BACK.clone().multiply(m).multiply(C).decompose(p, q, new Vector3());
  return { pos: p.toArray().map((x) => Math.round(x * 10) / 10) as Vec3, rot: q.normalize().toArray().map((x) => +x.toFixed(6)) as Item["rot"] };
}
const matrix = (s: string): Matrix4 => {
  const v = [...s.matchAll(/\{([^}]*)\}/g)].map((x) => x[1].split(",").map(Number)); if (v.length < 4 || v.slice(0, 4).some((r) => r.length < 3 || r.some((n) => !Number.isFinite(n)))) return new Matrix4();
  return new Matrix4().set(v[0][0], v[1][0], v[2][0], v[3][0], v[0][1], v[1][1], v[2][1], v[3][1], v[0][2], v[1][2], v[2][2], v[3][2], 0, 0, 0, 1);
};
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), gam = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
/** Farbe als CIE xyY und zurück */
export function toCie(hex: string): string { const [r, g, b] = [1, 3, 5].map((k) => lin(parseInt(hex.slice(k, k + 2), 16) / 255)), X = 0.4124 * r + 0.3576 * g + 0.1805 * b, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = 0.0193 * r + 0.1192 * g + 0.9505 * b, s = X + Y + Z || 1; return [X / s, Y / s, Y * 100].map((n) => n.toFixed(4)).join(","); }
export function fromCie(s: string): string | undefined {
  const [x, y, Y] = s.split(",").map(Number); if (![x, y, Y].every(Number.isFinite) || y <= 0 || Y <= 0) return;
  const X = (x / y), Z = (1 - x - y) / y, rgb = [3.2406 * X - 1.5372 - 0.4986 * Z, -0.9689 * X + 1.8758 + 0.0415 * Z, 0.0557 * X - 0.204 + 1.057 * Z].map((n) => Math.max(0, n)), top = Math.max(...rgb) || 1;
  return `#${rgb.map((n) => Math.round(Math.min(1, gam(n / top)) * 255).toString(16).padStart(2, "0")).join("")}`;
}
/** Name wie bei GDTF: Hersteller@Modell. Der Hersteller ist das erste Wort des Namens */
export const specOf = (name: string) => `${name.replace(/[\\/:*?"<>|@]+/g, " ").trim().replace(/\s+/, "@")}.gdtf`;
export const isLamp = (p: Part) => !!p.beam || !!p.effect || !!p.laser;

/** Abstand vom Ursprung des Teils nach unten bis zum Bezugspunkt im Austausch: bei GDTF die Grundplatte, in Vision die Mitte des Rohrs */
export const dropOf = (p: Part): number => {
  if (p.gdtf) return p.gdtf.drop; if (!p.beam) return 0; const d = p.docks.find((x) => x.system.startsWith("thread-")); return d ? -d.origin[1] : p.rig ? DROP : HOOK;   // dort sitzt die Schraube der Klemme
};
const shift = (pos: Vec3, rot: Item["rot"], by: number): Vec3 => (by ? new Vector3(0, by, 0).applyQuaternion(new Quaternion(...rot)).add(new Vector3(...pos)).toArray().map((x) => Math.round(x * 10) / 10 + 0) as Vec3 : pos);

// ---------- Schreiben ----------
/** Was außer dem Plan in die Datei kommt */
/** Name, wie ihn GDTF erlaubt: Punkt und Komma trennen dort Verweise */
export const plain = (s: string): string => s.replace(/[^\p{L}\p{N} "#%'()*+\-/:;<=>@_`]+/gu, " ").replace(/\s+/g, " ").trim();
export interface Cargo {
  /** GLB je Teil, das keine Lampe ist. `of`: Objekt → Dateiname. Gleiche Inhalte teilen sich eine Datei */
  files: Map<string, Uint8Array>; of: Map<string, string>;
  /** GDTF-Datei je Teil: Name ohne Endung und Inhalt */
  gdtf?: Map<string, { name: string; data: Uint8Array; /** Modus einer erzeugten Datei, wenn an der Lampe keiner gewählt ist */ mode?: string }>;
  groups?: Groups; /** Aus einer eingelesenen Datei behalten */ mvr?: Mvr; /** Dateien dazu, nach Schlüssel */ kept?: (key: string) => Uint8Array | null;
}
/** Behaltene Angaben eines Objekts, neu geschrieben und damit sicher gültig */
function kept(i: Item): Node[] { if (!i.mvr?.keep) return []; try { return kids(parse(`<x>${i.mvr.keep}</x>`, BAD).kids[0]); } catch { return []; } }
const TAGS = ["SceneObject", "Truss", "Support", "VideoScreen", "Projector"];
/** Reihenfolge der Angaben nach der Norm */
const ORDER = ["Matrix", "Classing", "GDTFSpec", "GDTFMode", "Focus", "CastShadow", "DMXInvertPan", "DMXInvertTilt", "Position", "Function", "FixtureID", "FixtureIDNumeric", "UnitNumber", "ChildPosition", "ChainLength", "Geometries", "Sources", "Projections", "Addresses", "Protocols", "Alignments", "CustomCommands", "Overwrites", "Connections", "FixtureTypeId", "Color", "CustomIdType", "CustomId", "Mappings", "Gobo", "ChildList"];
const rank = (t: string) => { const k = ORDER.indexOf(t); return k < 0 ? ORDER.length - 2 : k; };

export function writeMvr(items: Item[], parts: Parts, cargo: Cargo = { files: new Map(), of: new Map() }): Uint8Array {
  const aims = new Map<string, Vec3>(), ids = new Map(items.map((i) => [uuidOf(i.id), i])), layerOf = (i: Item) => i.mvr?.layer ?? LAYERS[parts[i.part].layer], used = new Set<string>(); let n = 0;
  const pose = (i: Item) => { const p = parts[i.part]; return matrix(toMatrix(shift(i.pos, i.rot, -dropOf(p)), i.rot)); }, rows = (m: Matrix4) => { const e = m.elements; return [0, 4, 8, 12].map((k) => `{${num(e[k])},${num(e[k + 1])},${num(e[k + 2])}}`).join(""); };
  // Ein Objekt hängt unter dem, zu dem es in der eingelesenen Datei gehörte, solange beide noch da sind
  const boss = (i: Item): Item | undefined => { const seen = new Set([i.id]); let up = i.mvr?.up ? ids.get(i.mvr.up) : undefined; for (let x = up; x; x = x.mvr?.up ? ids.get(x.mvr.up) : undefined) { if (seen.has(x.id)) return undefined; seen.add(x.id); } if (up && layerOf(up) !== layerOf(i)) up = undefined; return up; };
  const below = new Map<string, Item[]>(), roots: Item[] = []; for (const i of items) { const b = boss(i); if (b) (below.get(b.id) ?? below.set(b.id, []).get(b.id)!).push(i); else roots.push(i); }
  const focus = (i: Item, p: Part): string | undefined => {
    if (!p.beam) return; if (i.aim) { const f = uuidOf(`ziel ${i.aim.join()}`); aims.set(f, i.aim); return f; }
    const s = settings(i, p), g = p.rig; if (!g || !optics(p) || (!i.light?.pan && !i.light?.tilt)) return;   // feste Kopfstellung: Punkt 5 m voraus
    const r = new Quaternion(...i.rot), from = new Vector3(...g.tilt.origin).applyQuaternion(r).add(new Vector3(...i.pos)), f = uuidOf(`kopf ${uuidOf(i.id)}`); aims.set(f, from.addScaledVector(direction(s.pan, s.tilt, i.rot), 5000).toArray().map(Math.round) as Vec3); return f;
  };
  const write = (i: Item, up: Matrix4 | null): string => {
    const p = parts[i.part], m = pose(i), rel = up ? up.clone().invert().multiply(m) : m, keep = kept(i), g = cargo.gdtf?.get(p.id), a = i.patch, out = new Map<string, string>(), lamp = isLamp(p), tag = lamp ? "Fixture" : i.mvr?.tag && TAGS.includes(i.mvr.tag) ? i.mvr.tag : p.docks.some((d) => d.system.startsWith("truss-")) ? "Truss" : "SceneObject"; n++; if (g) used.add(p.id);
    for (const k of keep) if (k.tag !== "Addresses") out.set(k.tag, (out.get(k.tag) ?? "") + text(k));
    const nets = keep.filter((k) => k.tag === "Addresses").flatMap((k) => kids(k, "Network")).map(text); out.set("Matrix", el("Matrix", {}, rows(rel)));
    const adr = [...(a?.u && a.a ? [{ u: a.u, a: a.a }] : []), ...(a?.more ?? [])].flatMap((s, k) => (s.u && s.a ? [el("Address", { break: k }, String((s.u - 1) * SIZE + s.a))] : []));
    if (lamp) {
      const f = focus(i, p); out.set("GDTFSpec", el("GDTFSpec", {}, esc(g ? `${g.name}.gdtf` : p.gdtf ? `${p.gdtf.spec}.gdtf` : specOf(p.name)))); out.set("GDTFMode", el("GDTFMode", {}, esc((g && !p.gdtf ? plain(a?.mode ?? "") || g.mode : a?.mode) ?? "Default"))); if (f) out.set("Focus", el("Focus", {}, f));
      if (!out.has("CastShadow")) out.set("CastShadow", "<CastShadow>false</CastShadow>"); out.set("Addresses", el("Addresses", {}, ...adr, ...nets));
      out.set("FixtureID", el("FixtureID", {}, esc(a?.id ?? String(a?.no ?? "")))); out.set("FixtureIDNumeric", el("FixtureIDNumeric", {}, String(a?.no ?? 0))); if (!out.has("UnitNumber")) out.set("UnitNumber", el("UnitNumber", {}, String(n)));
      if (i.color) out.set("Color", el("Color", {}, toCie(i.color)));
    } else {
      const file = cargo.of.get(i.id); if (p.gdtf) { out.set("GDTFSpec", el("GDTFSpec", {}, esc(g ? `${g.name}.gdtf` : `${p.gdtf.spec}.gdtf`))); if (a?.mode) out.set("GDTFMode", el("GDTFMode", {}, esc(a.mode))); }
      out.set("Geometries", el("Geometries", {}, file && !p.gdtf ? el("Geometry3D", { fileName: file }) : undefined)); if (adr.length || nets.length) out.set("Addresses", el("Addresses", {}, ...adr, ...nets));
    }
    const under = below.get(i.id); if (under) out.set("ChildList", el("ChildList", {}, ...under.map((x) => write(x, m))));
    return el(tag, { ...(i.mvr?.at ?? {}), name: i.mvr?.name ?? p.name, uuid: uuidOf(i.id) }, ...[...out].sort((x, y) => rank(x[0]) - rank(y[0])).map((x) => x[1]));
  };
  // Gruppen stehen in der Ebene, in der alle ihre Teile liegen. Sonst bleiben die Teile einzeln
  const layers = new Map<string, string[]>(), put = (l: string, x: string) => (layers.get(l) ?? layers.set(l, []).get(l)!).push(x), G = cargo.groups ?? {};
  for (const l of cargo.mvr?.layers ?? []) layers.set(l, []);
  const way = (i: Item) => { const w: string[] = []; for (let g = i.group; g && !w.includes(g) && w.length < 50; g = G[g]?.in) w.unshift(g); return w; }, spread = new Map<string, Set<string>>(); for (const i of roots) for (const g of way(i)) (spread.get(g) ?? spread.set(g, new Set()).get(g)!).add(layerOf(i));
  interface Box { kids: string[]; sub: Map<string, Box> } const tops = new Map<string, Box>(), box = (): Box => ({ kids: [], sub: new Map() });
  for (const i of roots) { const l = layerOf(i); let b = tops.get(l) ?? tops.set(l, box()).get(l)!; for (const g of way(i)) if (spread.get(g)!.size === 1) b = b.sub.get(g) ?? b.sub.set(g, box()).get(g)!; b.kids.push(write(i, null)); }
  const pack = (b: Box): string[] => [...b.kids, ...[...b.sub].map(([g, x]) => el("GroupObject", { name: G[g]?.name ?? "Gruppe", uuid: uuidOf(g) }, el("Matrix", {}, ONE), el("ChildList", {}, ...pack(x))))]; for (const [l, b] of tops) for (const x of pack(b)) put(l, x);
  if (aims.size) for (const [k, [id, p]] of [...aims].entries()) put("Zielpunkte", el("FocusPoint", { name: `Ziel ${k + 1}`, uuid: id }, el("Matrix", {}, toMatrix(p)), "<Geometries/>"));
  const again = (s: string | undefined, tag: string) => { try { return s ? text(parse(s, BAD).kids.find((x) => x.tag === tag)!) : ""; } catch { return ""; } };
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<GeneralSceneDescription verMajor="1" verMinor="6" provider="StageCraft Vision" providerVersion="1">\n${again(cargo.mvr?.user, "UserData")}<Scene>${again(cargo.mvr?.aux, "AUXData") || "<AUXData/>"}<Layers>\n${[...layers].map(([name, l]) => `<Layer name="${esc(name)}" uuid="${uuidOf(`ebene ${name}`)}">\n<ChildList>\n${l.join("\n")}\n</ChildList></Layer>`).join("\n")}\n</Layers></Scene>\n</GeneralSceneDescription>\n`;
  const files: Record<string, [Uint8Array, { level: 0 | 6 }]> = { [FILE]: [strToU8(xml), { level: 6 }] };
  for (const [k, key] of Object.entries(cargo.mvr?.files ?? {})) { const b = cargo.kept?.(key); if (b) files[k] = [b, { level: 0 }]; }
  for (const [k, v] of cargo.files) files[k] = [v, { level: 6 }]; for (const [id, g] of cargo.gdtf ?? []) if (used.has(id)) files[`${g.name}.gdtf`] = [g.data, { level: 0 }]; return zipSync(files);
}
const ONE = "{1,0,0}{0,1,0}{0,0,1}{0,0,0}";

// ---------- Lesen ----------
interface Base { uuid: string; name: string; /** Name der GDTF-Datei ohne Endung */ spec: string; mode: string; pos: Vec3; rot: Item["rot"]; group?: string; meta: NonNullable<Item["mvr"]> }
export interface Fixture extends Base { aim?: Vec3; no?: number; id?: string; u?: number; a?: number; more?: { u: number; a: number }[]; flip?: Patch["flip"]; color?: string }
/** Alles, was keine Lampe ist. `geo`: Dateien im Archiv mit ihrer Lage im Objekt, in mm und den Achsen von MVR */
export interface Thing extends Base { tag: string; layer: Layer; geo: [string, Mat][] }
export interface Rig { fixtures: Fixture[]; things: Thing[]; groups: Groups; /** Klassen, Positionen und Angaben anderer Programme, die Vision nicht braucht und wieder mitgibt */ extra: { aux?: string; user?: string; layers: string[]; names: string[] }; names: string[]; read(name: string): Uint8Array | null }
const OWN = new Set(["Matrix", "GDTFSpec", "GDTFMode", "Focus", "FixtureID", "FixtureIDNumeric", "Color", "Geometries", "ChildList"]);
const layerBy = new Map(Object.entries(LAYERS).map(([k, v]) => [v, k as Layer])), flat = (m: Matrix4): Mat => { const e = m.elements; return [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]]; };
const key = (s: string) => s.trim().toLowerCase().replace(/[{}]/g, "");
/** Teilt eine Lage in Drehung und Verschiebung und das, was übrig bleibt: Maßstab, Spiegelung */
function split(m: Matrix4): { m: Matrix4; rest: Mat | null } {
  const p = new Vector3(), q = new Quaternion(); m.decompose(p, q, new Vector3()); const clean = new Matrix4().compose(p, q, new Vector3(1, 1, 1)), rest = clean.clone().invert().multiply(m), f = flat(rest); return { m: clean, rest: f.every((x, k) => Math.abs(x - ID[k]) < 2e-4 * (k % 4 === 3 ? 1000 : 1)) ? null : f };
}
export function readMvr(data: Uint8Array): Rig {
  const zip = archive(data, "Das ist keine lesbare MVR-Datei."), raw = zip.read(FILE) ?? zip.read(zip.names.find((n) => n.split("/").pop() === FILE) ?? "") ; if (!raw) throw new Error("Das ist keine lesbare MVR-Datei.");
  const doc = kid(parse(strFromU8(raw).replace(/^\uFEFF/, ""), BAD), "GeneralSceneDescription"), scene = kid(doc, "Scene"), aux = kid(scene, "AUXData"), rig: Rig = { fixtures: [], things: [], groups: {}, extra: { layers: [], names: [] }, names: zip.names, read: zip.read }, focus = new Map<string, Vec3>(), want: [Fixture, string][] = [], symbols = new Map(kids(aux, "Symdef").map((s) => [key(at(s, "uuid")), s]));
  const model = (f: string) => (/\.[a-z0-9]{2,4}$/i.test(f) ? f : `${f}.3ds`);
  const shapes = (n: Node | undefined, up: Matrix4, depth: number, out: [string, Mat][] = []): [string, Mat][] => {
    for (const k of kids(n)) { const own = kid(k, "Matrix"), m = own ? up.clone().multiply(matrix(own.text)) : up; if (out.length >= 2000) break;
      if (k.tag === "Geometry3D" && at(k, "fileName")) out.push([model(at(k, "fileName")), flat(m)]); else if (k.tag === "Symbol" && depth < 20) { const s = symbols.get(key(at(k, "symdef"))); if (s) shapes(kid(s, "ChildList"), m, depth + 1, out); } } return out;
  };
  const keep = (n: Node) => n.kids.filter((k) => !OWN.has(k.tag) && (k.tag !== "Addresses" || kid(k, "Network"))).sort((a, b) => rank(a.tag) - rank(b.tag)).map((k) => text(k.tag === "Addresses" ? { ...k, kids: kids(k, "Network") } : k)).join("");
  const walk = (n: Node | undefined, up: Matrix4, layer: string, group: string, boss: string, depth: number) => { for (const k of kids(n)) {
    const own = kid(k, "Matrix"), m = own ? up.clone().multiply(matrix(own.text)) : up, id = key(at(k, "uuid"));
    if (depth > 100) return; if (k.tag === "FocusPoint") { focus.set(id, fromMatrix(m).pos); continue; }
    if (k.tag === "GroupObject") { const g = UUID.test(id) ? id : newId(); rig.groups[g] = { name: at(k, "name") || "Gruppe", ...(group ? { in: group } : {}) }; walk(kid(k, "ChildList"), m, layer, g, boss, depth + 1); continue; }
    if (k.tag !== "Fixture" && !TAGS.includes(k.tag)) continue;
    const s = split(m), more = Object.fromEntries(Object.entries(k.at).filter(([x]) => !["name", "uuid"].includes(x))), rest = keep(k), spec = val(k, "GDTFSpec").replace(/\.gdtf$/i, ""), base: Base = { uuid: id, name: at(k, "name"), spec, mode: val(k, "GDTFMode"), ...fromMatrix(s.m), ...(group ? { group } : {}), meta: { ...(k.tag !== "Fixture" ? { tag: k.tag } : {}), ...(layer ? { layer } : {}), ...(at(k, "name") ? { name: at(k, "name") } : {}), ...(Object.keys(more).length ? { at: more } : {}), ...(rest ? { keep: rest } : {}), ...(boss ? { up: boss } : {}) } };
    if (k.tag === "Fixture") {
      const adr = kids(kid(k, "Addresses"), "Address").sort((a, b) => +(a.at.break ?? 0) - +(b.at.break ?? 0)).map((x) => { const t = x.text.trim(), d = t.match(/^(\d+)\.(\d+)$/), abs = d ? (+d[1] - 1) * SIZE + +d[2] : +t; return Number.isInteger(abs) && abs > 0 && abs <= MAXU * SIZE ? { u: Math.floor((abs - 1) / SIZE) + 1, a: ((abs - 1) % SIZE) + 1 } : { u: 0, a: 0 }; });
      const word = val(k, "FixtureID"), no = parseInt(val(k, "FixtureIDNumeric"), 10) || (/^\d+$/.test(word) ? +word : 0), color = fromCie(val(k, "Color")), yes = (t: string) => /^(true|1)$/i.test(val(k, t)), flip = { ...(yes("DMXInvertPan") ? { pan: true as const } : {}), ...(yes("DMXInvertTilt") ? { tilt: true as const } : {}) };
      const f: Fixture = { ...base, spec: spec || base.name || "Ohne Typ", ...(no > 0 && no <= 99999 ? { no } : {}), ...(word && word !== String(no) ? { id: word.slice(0, 200) } : {}), ...(adr[0]?.u ? adr[0] : {}), ...(adr.length > 1 ? { more: adr.slice(1, 65) } : {}), ...(Object.keys(flip).length ? { flip } : {}), ...(color ? { color } : {}) };
      rig.fixtures.push(f); const t = key(val(k, "Focus")); if (t) want.push([f, t]);
    } else { const geo = shapes(kid(k, "Geometries"), new Matrix4(), 0).map(([f, g]): [string, Mat] => [f, s.rest ? mul(s.rest, g) : g]); rig.things.push({ ...base, tag: k.tag, geo, layer: layerBy.get(layer) ?? (/^(Truss|Support)$/.test(k.tag) ? "traversen" : /^(VideoScreen|Projector)$/.test(k.tag) ? "video" : "sonstiges") }); }
    walk(kid(k, "ChildList"), m, layer, group, UUID.test(id) ? id : boss, depth + 1);
  } };
  for (const l of kids(kid(scene, "Layers"), "Layer")) { const name = at(l, "name") || "Ebene", own = kid(l, "Matrix"); if (name !== "Zielpunkte") rig.extra.layers.push(name); walk(kid(l, "ChildList"), own ? matrix(own.text) : new Matrix4(), name, "", "", 0); }
  for (const [f, t] of want) { const a = focus.get(t); if (a && t !== uuidOf(`kopf ${f.uuid}`)) f.aim = a; }
  // Symdefs stecken schon in den Objekten. Alles andere bleibt stehen, samt den Dateien, auf die es zeigt
  const rest = kids(aux).filter((x) => x.tag !== "Symdef"); if (rest.length) rig.extra.aux = text({ tag: "AUXData", at: {}, kids: rest, text: "" }); const user = kid(doc, "UserData"); if (user?.kids.length) rig.extra.user = text(user);
  const words = new Set([...rest.flatMap((x) => all(x)), ...rig.fixtures.concat(rig.things as never[]).flatMap((f) => (f.meta.keep && /<(Gobo|Sources|Mappings)/.test(f.meta.keep) ? all(parse(f.meta.keep, BAD)) : []))].filter((x) => x.text.trim() && !x.kids.length).map((x) => x.text.trim().toLowerCase()));
  rig.extra.names = zip.names.filter((n) => !/\.(gdtf|xml|3ds|glb|gltf)$/i.test(n) && (words.has(n.toLowerCase()) || words.has(n.toLowerCase().replace(/\.[^.]+$/, "")))); return rig;
}
const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/@/g, " ").split(/[^a-z0-9]+/).filter(Boolean);
/** Passende Lampe zu einem GDTF-Namen: Alle Wörter ihres Namens müssen darin stehen, die mit den meisten gewinnt */
export function match(spec: string, lamps: Part[]): Part | undefined {
  const s = words(spec).join(""); return lamps.map((p) => ({ p, w: words(p.name) })).filter((x) => x.w.length > 0 && x.w.every((w) => s.includes(w))).sort((a, b) => b.w.join("").length - a.w.join("").length)[0]?.p;
}
/** Setzt die Lampen und Objekte der Datei in den Plan. Bekannte werden an derselben Kennung erkannt und aktualisiert */
export function mergeRig(items: Item[], parts: Parts, rig: Pick<Rig, "fixtures"> & Partial<Rig>, pick: (f: Fixture) => Part | undefined, modes: Map<string, Mode[]>, solid: (t: Thing) => Part | undefined = () => undefined, groups: Groups = {}): { added: Item[]; changed: number; skipped: number } {
  const known = new Map(items.map((i) => [uuidOf(i.id), i])), taken = new Set(items.map((i) => i.id)), out = { added: [] as Item[], changed: 0, skipped: 0 }, same = (a: number[], b: number[], e: number) => a.every((x, k) => Math.abs(x - b[k]) <= e);
  const told = ({ mvr: _, ...i }: Item) => JSON.stringify(i);   // Angaben, die nur mitreisen, zählen nicht als Änderung
  const fresh = (f: Base, p: Part): Item => { const id = UUID.test(f.uuid) && !taken.has(f.uuid) ? f.uuid : newId(); taken.add(id); parts[p.id] ??= p; const i: Item = { id, part: p.id, pos: f.pos, rot: f.rot }; items.push(i); out.added.push(i); return i; };
  const settle = (i: Item, f: Base, old: boolean) => {
    const pos = shift(f.pos, f.rot, dropOf(parts[i.part])), turn = same(f.rot, i.rot, 2e-5) || same(f.rot.map((x) => -x), i.rot, 2e-5); if (!turn) i.rot = f.rot; if (!same(pos, i.pos, 0.15)) i.pos = pos;
    if (!old && f.group && !i.group) { i.group = f.group; for (let g: string | undefined = f.group; g && !groups[g]; g = groups[g].in) { const x: Groups[string] | undefined = rig.groups?.[g]; if (!x) break; groups[g] = { ...x }; } }
    const meta = { ...f.meta }; if (meta.name === parts[i.part].name) delete meta.name; if (meta.layer === LAYERS[parts[i.part].layer]) delete meta.layer; if (!old || i.mvr) { if (Object.keys(meta).length) i.mvr = meta; else delete i.mvr; }
  };
  for (const f of rig.fixtures) {
    const old = known.get(f.uuid), p = old ? parts[old.part] : pick(f); if (!p || old?.locked || (old && !isLamp(p))) { out.skipped++; continue; }
    const was = old ? told(old) : "", i = old ?? fresh(f, p); settle(i, f, !!old);
    if (f.aim) { if (!i.aim || !same(f.aim, i.aim, 0.15)) i.aim = f.aim; } else delete i.aim; if (f.color) { if (!i.color || toCie(i.color) !== toCie(f.color)) i.color = f.color; }
    const m = (modes.get(i.part) ?? []).find((x) => plain(x.name).toLowerCase() === plain(f.mode).toLowerCase()); let patch: Patch = { ...i.patch }; for (const k of ["no", "u", "a", "id", "flip"] as const) { if (f[k]) Object.assign(patch, { [k]: f[k] }); else delete patch[k]; }
    if (m) patch = { ...patch, ...withMode(patch, m) }; else if (f.mode && f.mode !== "Default" && !patch.mode) patch.mode = f.mode.slice(0, 200);
    const size = patch.more?.length || !f.more ? patch.more?.map((x) => x.n) : f.more.map(() => 1); if (size) patch.more = size.map((n, k) => ({ u: f.more?.[k]?.u ?? 0, a: f.more?.[k]?.a ?? 0, n })); if (!patch.more?.length) delete patch.more;
    if (Object.keys(patch).length) i.patch = patch; else delete i.patch; if (old && told(i) !== was) out.changed++;
  }
  for (const t of rig.things ?? []) {
    const old = known.get(t.uuid); if (old?.locked) continue; if (old) { const was = told(old); settle(old, t, true); if (told(old) !== was) out.changed++; continue; }
    const p = solid(t); if (p) settle(fresh(t, p), t, false);
  }
  return out;
}

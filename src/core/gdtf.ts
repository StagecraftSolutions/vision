// GDTF (DIN SPEC 15800) lesen: aus der Datei eines Geräts werden ein Teil mit Gelenken und Lichtdaten, sein 3D-Modell und die DMX-Modi. docs/gdtf.md
// Achsen: GDTF rechnet hängend, in Metern, mit Z nach oben und Y vom Publikum weg. Hier gilt wie überall: mm, Y nach oben, Z zum Publikum.
import type { DmxChannel, DmxFn, DmxMode } from "./dmx.ts";
import type { Optics } from "./light.ts";
import { archive, bounds, DOWN, ID, move, mul, primitive, put, read3DS, readGLB, UP, writeGLB, type Body, type Mat, type Tris } from "./mesh.ts";
import type { Head, Joint, Layer, Part, Rig, Vec3 } from "./plan.ts";
import { all, at, kid, kids, num, parse, type Node } from "./xml.ts";
import { strFromU8 } from "three/addons/libs/fflate.module.js";

const BAD = "Das ist keine lesbare GDTF-Datei.";
/** mm von der Rohrmitte bis zur Grundplatte, wie bei den Lampen der Library angenommen. GDTF nennt keine Klammer */
export const DROP = 80;
const MAX_NODES = 8000, MAX_FLOATS = 30e6;

export interface Gdtf { name: string; maker: string; long: string; type: Node; /** Bauformen: Die Geometrie eines Modus kann von der eines anderen abweichen */ roots: string[]; read(file: string): Uint8Array | null }
export function readGdtf(data: Uint8Array): Gdtf {
  const zip = archive(data, BAD), raw = zip.read("description.xml"); if (!raw) throw new Error(BAD);
  const text = raw[0] === 0xff && raw[1] === 0xfe ? new TextDecoder("utf-16le").decode(raw) : strFromU8(raw), type = kid(parse(text.replace(/^\uFEFF/, ""), BAD), "GDTF", "FixtureType"); if (!type) throw new Error(BAD);
  const have = kids(kid(type, "Geometries")).map((g) => at(g, "Name")), used = [...new Set(kids(kid(type, "DMXModes"), "DMXMode").map((m) => at(m, "Geometry")).filter((g) => have.includes(g)))];
  return { name: at(type, "Name") || at(type, "LongName") || "Ohne Namen", maker: at(type, "Manufacturer"), long: at(type, "LongName") || at(type, "Name"), type, roots: used.length ? used : have.slice(0, 1), read: zip.read };
}
/** Die Bauform, die zu einem Modus gehört */
export const rootOf = (g: Gdtf, mode?: string): string => { const m = kids(kid(g.type, "DMXModes"), "DMXMode").find((x) => at(x, "Name") === mode); return m && g.roots.includes(at(m, "Geometry")) ? at(m, "Geometry") : g.roots[0] ?? ""; };

// ---------- Hilfen ----------
const r = (v: number, d = 0) => { const f = 10 ** d; return Math.round(v * f) / f + 0; };
const span = (l: number[]): [number, number] | null => (l.length ? [Math.min(...l), Math.max(...l)] : null);
const matrix = (s: string): Mat => { const v = (s.match(/[-+]?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number); return v.length === 16 && v.every(Number.isFinite) ? v.slice(0, 12) : ID; };
const column = (m: Mat, c: number): Vec3 => { const v: Vec3 = [m[c], m[4 + c], m[8 + c]], l = Math.hypot(...v) || 1; return v.map((x) => x / l) as Vec3; };
const where = (m: Mat): Vec3 => [m[3], m[7], m[11]].map((v) => v * 1000) as Vec3;
const RAD = Math.PI / 180;
/** Drehung um eine senkrechte oder eine waagerechte Achse durch `o` in Metern */
const turnY = (deg: number, [x, , z]: Vec3): Mat => { const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD); return [c, 0, s, x - c * x - s * z, 0, 1, 0, 0, -s, 0, c, z + s * x - c * z]; };
const turnX = (deg: number, [, y, z]: Vec3): Mat => { const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD); return [1, 0, 0, 0, 0, c, -s, y - c * y + s * z, 0, s, c, z - s * y - c * z]; };
/** CIE xyY als #rrggbb, auf den hellsten Kanal gebracht */
function cie(s: string): string | undefined {
  const [x, y] = s.split(",").map(parseFloat); if (!(x >= 0) || !(y > 0)) return;
  const X = x / y, Z = (1 - x - y) / y, c = [3.2406 * X - 1.5372 - 0.4986 * Z, -0.9689 * X + 1.8758 + 0.0415 * Z, 0.0557 * X - 0.204 + 1.057 * Z].map((v) => Math.max(0, v)), m = Math.max(...c) || 1;
  return `#${c.map((v) => { const q = v / m; return Math.round(255 * (q <= 0.0031308 ? 12.92 * q : 1.055 * q ** (1 / 2.4) - 0.055)).toString(16).padStart(2, "0"); }).join("")}`;
}

// ---------- Räder ----------
export interface Slot { name: string; color?: string; image?: string; facets?: number }
export interface Wheel { name: string; slots: Slot[] }
export function wheels(g: Gdtf): Wheel[] {
  const filters = new Map(kids(kid(g.type, "PhysicalDescriptions", "Filters"), "Filter").map((f) => [at(f, "Name"), at(f, "Color")]));
  return kids(kid(g.type, "Wheels"), "Wheel").map((w) => ({ name: at(w, "Name"), slots: kids(w, "Slot").map((s, k) => {
    const c = filters.get(at(s, "Filter").split(".").at(-1)!) ?? at(s, "Color"), color = c ? cie(c) : undefined, image = at(s, "MediaFileName"), facets = kids(s, "Facet").length + kids(s, "PrismFacet").length;
    return { name: at(s, "Name") || `Platz ${k + 1}`, ...(color ? { color } : {}), ...(image ? { image } : {}), ...(facets ? { facets } : {}) };
  }) }));
}

// ---------- Geometrie ----------
interface Axle { id: string; kind: "Pan" | "Tilt"; name: string; origin: Vec3; axis: Vec3; lim: [number, number] | null }
interface Piece { chain: Axle[]; hinge: Vec3 | null; tris: Tris[] }
interface Light { node: Node; names: string[]; chain: Axle[]; hinge: Vec3 | null; origin: Vec3; dir: Vec3 }
interface Tree { pieces: Piece[]; lights: Light[]; simple: number; nodes: Node[] }
const isAxis = (a: string) => a.match(/^(Pan|Tilt)(Rotate)?$/);

/** Geht den Geometriebaum einer Bauform ab, in der Lage der Norm: hängend, alle Achsen auf 0 */
function tree(g: Gdtf, root: string): Tree {
  const defs = new Map(kids(kid(g.type, "Models"), "Model").map((m) => [at(m, "Name"), m])), tops = kids(kid(g.type, "Geometries")), byName = new Map(tops.map((x) => [at(x, "Name"), x]));
  const axles = new Map<string, { Pan?: number[]; Tilt?: number[]; free: Set<string> }>();
  for (const mode of kids(kid(g.type, "DMXModes"), "DMXMode").filter((m) => at(m, "Geometry") === root)) for (const c of kids(kid(mode, "DMXChannels"), "DMXChannel")) for (const l of kids(c, "LogicalChannel")) for (const f of [l, ...kids(l, "ChannelFunction")]) {
    const m = isAxis(at(f, "Attribute")); if (!m) continue; const key = at(c, "Geometry"), e = axles.get(key) ?? { free: new Set<string>() }, kind = m[1] as "Pan" | "Tilt"; axles.set(key, e); e[kind] ??= [];
    if (m[2]) e.free.add(kind); else if (f.tag === "ChannelFunction") { const a = num(f, "PhysicalFrom"), b = num(f, "PhysicalTo"); if (a !== null && b !== null && Math.abs(b - a) > 2) e[kind]!.push(a, b); }
  }
  for (const [k, e] of axles) { for (const kind of ["Pan", "Tilt"] as const) if (e[kind] && !e[kind].length && !e.free.has(kind)) delete e[kind]; if (!e.Pan && !e.Tilt) axles.delete(k); }   // ohne Weg bewegt ein Kanal nichts
  const out: Tree = { pieces: [], lights: [], simple: 0, nodes: [] }, cache = new Map<string, Tris[]>(); let visited = 0, floats = 0, count = 0;
  const load = (name: string): Tris[] => {
    const known = cache.get(name); if (known) return known; let tris: Tris[] = []; const m = defs.get(name);
    if (m) {
      const file = at(m, "File"), dim = ["Length", "Width", "Height"].map((k) => num(m, k) ?? 0) as Vec3;
      if (file) for (const [path, get] of [["gltf", ".glb"], ["3ds", ".3ds"], ["gltf_low", ".glb"], ["3ds_low", ".3ds"], ["gltf_high", ".glb"], ["3ds_high", ".3ds"]].map(([p, e]) => [`models/${p}/${file}${e}`, e === ".glb" ? (b: Uint8Array) => readGLB(b).map((t) => ({ ...t, pos: move(UP, t.pos) })) : read3DS] as const)) {
        try { const b = g.read(path); if (b) tris = get(b); } catch { /* nicht lesbar: nächste Fassung, sonst Grundkörper */ } if (tris.some((t) => t.pos.length)) break;
      }
      if (tris.some((t) => t.pos.length)) {
        const [lo, hi] = bounds(tris), ext = hi.map((v, k) => v - lo[k]), s = dim.map((d, k) => (d && ext[k] > 1e-9 ? d / ext[k] : 0)), any = s.find(Boolean) || (Math.max(...ext) > 20 ? 0.001 : 1), [x, y, z] = s.map((v) => v || any);   // ohne Maße: große Zahlen sind mm
        tris = tris.map((t) => ({ ...t, pos: move([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0], t.pos) }));
      } else if (dim.every((d) => d > 0)) { tris = primitive(at(m, "PrimitiveType"), dim); out.simple++; } else tris = [];
    }
    cache.set(name, tris); return tris;
  };
  const walk = (n: Node, up: Mat, chain: Axle[], names: string[], hinge: Vec3 | null, depth: number, top: boolean) => {
    if (depth > 40 || ++visited > MAX_NODES) return; const ref = n.tag === "GeometryReference" ? byName.get(at(n, "Geometry")) : undefined; if (n.tag === "GeometryReference" && !ref) return;
    const src = ref ?? n, here = mul(up, top ? ID : matrix(at(n, "Position"))), lib = mul(DOWN, here), way = [...names, at(n, "Name"), ...(ref ? [`${at(n, "Name")}/${at(src, "Name")}`] : [])], own = axles.get(at(src, "Name")) ?? axles.get(at(n, "Name")); out.nodes.push(src);
    let line = chain;
    for (const kind of ["Pan", "Tilt"] as const) { const v = own?.[kind]; if (!v) continue; line = [...line, { id: `${kind}${++count}`, kind, name: at(n, "Name"), origin: where(lib), axis: column(lib, kind === "Pan" ? 2 : 0), lim: span(v) ?? (own.free.has(kind) ? [-180, 180] : null) }]; }
    for (const t of load(at(n, "Model") || at(src, "Model"))) { floats += t.pos.length; if (floats > MAX_FLOATS) throw new Error("Das 3D-Modell in der GDTF-Datei ist zu groß."); out.pieces.push({ chain: line, hinge, tris: [{ ...t, pos: move(lib, t.pos) }] }); }
    if (src.tag === "Axis" && !own) { hinge = where(lib); const last = out.pieces.at(-1); if (last && load(at(n, "Model") || at(src, "Model")).length) last.hinge = hinge; }   // Bügel ohne DMX: von Hand gekippt
    if (src.tag === "Beam") out.lights.push({ node: src, names: way, chain: line, hinge, origin: where(lib), dir: column(lib, 2).map((v) => -v) as Vec3 });
    for (const c of src.kids) if (c.at.Name !== undefined && c.tag !== "Break") walk(c, here, line, way, hinge, depth + 1, false);
  };
  const first = byName.get(root) ?? tops[0]; if (first) walk(first, ID, [], [], null, 0, true); return out;
}

/** Einfache Klemme von der Rohrmitte bis zur Grundplatte, in Metern */
function clampBody(): Tris[] {
  const pos: number[] = [], n = 24, p = (k: number, rad: number, x: number): Vec3 => [x, rad * Math.cos((k / n) * 2 * Math.PI), rad * Math.sin((k / n) * 2 * Math.PI)], quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let k = 0; k < n; k++) { quad(p(k, 0.033, -0.024), p(k, 0.033, 0.024), p(k + 1, 0.033, 0.024), p(k + 1, 0.033, -0.024)); for (const x of [-0.024, 0.024]) quad(p(k, 0.026, x), p(k, 0.033, x), p(k + 1, 0.033, x), p(k + 1, 0.026, x)); }
  return [{ pos: Float32Array.from(pos), color: null }, ...primitive("Cube", [0.02, 0.02, DROP / 1000 - 0.032]).map((t) => ({ ...t, pos: move([1, 0, 0, 0, 0, 0, 1, -DROP / 1000 + offset(t), 0, -1, 0, 0], t.pos) }))];
}
/** Hebt einen Grundkörper auf seine Unterkante */
const offset = (t: Tris) => -bounds([t])[0][2];
/** Ein Kopf: alle Lichtaustritte, die gemeinsam schwenken und neigen */
interface Aim { lights: Light[]; pan?: Axle; tilt?: Axle; hand?: Vec3; /** Lage von Hand gekippt, ohne Gelenk in der Datei */ loose?: boolean; psi: number; n0: number; ps: number; ts: number; pivot: Vec3; post: Vec3 }
const even = (v: Vec3) => Math.hypot(v[0], v[2]);
function aims(t: Tree): { heads: Aim[]; use: Light[] } {
  const real = t.lights.filter((l) => !/^(None|Glow)$/.test(at(l.node, "BeamType"))), use = real.length ? real : t.lights, groups = new Map<string, Aim>();
  const alone = use.length > 0 && !t.pieces.some((p) => p.chain.length) && !use.some((l) => l.chain.length);
  for (const l of use) {
    const pan = l.chain.find((a) => a.kind === "Pan" && Math.abs(a.axis[1]) > 0.99), i = l.chain.findIndex((a) => a.kind === "Tilt" && Math.abs(a.axis[1]) < 0.02), tilt = i >= (pan ? l.chain.indexOf(pan) : 0) ? l.chain[i] : undefined;
    const ts = tilt ? (tilt.axis[0] < -1e-3 || (Math.abs(tilt.axis[0]) <= 1e-3 && tilt.axis[2] > 0) ? -1 : 1) : 1, psi = tilt ? Math.atan2(-ts * tilt.axis[2], ts * tilt.axis[0]) / RAD : even(l.dir) > 0.05 ? Math.atan2(l.dir[0], l.dir[2]) / RAD : 0;
    const d = put(turnY(-psi, [0, 0, 0]), l.dir), n0 = Math.atan2(-d[1], d[2]) / RAD, down = l.dir[1] < -0.95, hand = !tilt && !pan && alone && down ? l.hinge ?? undefined : undefined, loose = !tilt && !pan && alone && down && !l.hinge;
    const key = [pan?.id, tilt?.id, tilt ? "" : `${r(psi / 2)},${r(n0 / 2)}`, hand?.map((v) => r(v)).join()].join("|"), e = groups.get(key);
    if (e) e.lights.push(l); else groups.set(key, { lights: [l], pan, tilt, hand, loose, psi: r(psi, 2), n0: r(n0, 2), ps: pan && pan.axis[1] < 0 ? -1 : 1, ts, pivot: tilt?.origin ?? hand ?? l.origin, post: pan?.origin ?? [0, 0, 0] });
  }
  let heads = [...groups.values()];
  if (heads.length > 1) for (const h of heads) { h.hand = undefined; h.loose = false; }   // mehrere Richtungen am selben Gehäuse: fest
  // Köpfe an derselben Schwenkachse teilen sich deren Nulllage
  for (const h of heads) { const first = h.pan && heads.find((x) => x.pan === h.pan)!; if (first && first !== h && Math.abs(first.psi - h.psi) > 1) { h.tilt = undefined; h.psi = first.psi; } }
  for (const h of heads) if (!h.tilt && !h.hand) { const q = h.lights, mid = [0, 1, 2].map((k) => q.reduce((s, l) => s + l.origin[k], 0) / q.length) as Vec3; h.pivot = mid; }
  if (heads.some((h) => h.loose)) { const [lo, hi] = bounds(t.pieces.flatMap((p) => p.tris)); if (Number.isFinite(lo[0])) heads[0].pivot = [0, ((lo[1] + hi[1]) / 2) * 1000, ((lo[2] + hi[2]) / 2) * 1000]; }
  return { heads: heads.slice(0, 64), use };
}
const jid = (k: number, name: string) => (k ? `${name}_${k + 1}` : name);
/** Winkel der Norm in die von Vision: Tilt 0 zeigt nach unten, positive Werte nach vorn */
const panOf = (h: Aim, deg: number) => r(h.psi + h.ps * deg, 2), tiltOf = (h: Aim, deg: number) => r(90 - h.n0 - h.ts * deg, 2);

export interface Built { part: Part; modes: DmxMode[]; glb(): Uint8Array }
/** Baut ein Teil aus der Datei. `file`: Schlüssel der GDTF-Datei in `Plan.files` */
export function gdtfPart(g: Gdtf, file: string, root = g.roots[0] ?? "", id = `eigen_gdtf_${file}${root === g.roots[0] ? "" : `_${g.roots.indexOf(root)}`}`): Built {
  const t = tree(g, root), { heads, use } = aims(t), list = wheels(g), m = (v: Vec3) => v.map((x) => x / 1000) as Vec3;
  const [lo, hi] = bounds(t.pieces.flatMap((p) => p.tris)), solid = Number.isFinite(lo[0]);
  // Ohne Bügel liegt der Ursprung oft mitten im Gehäuse: dann hängt es an seiner Oberkante
  const DROPS = heads[0]?.loose && solid ? DROP + Math.max(0, Math.round(hi[1] * 1000)) : DROP, low = ([x, y, z]: Vec3): Vec3 => [r(x, 1), r(y - DROPS, 1), r(z, 1)];
  const panName = heads.map((h, k) => { const first = h.pan ? heads.findIndex((x) => x.pan === h.pan) : k; return jid(first, "drehung"); });
  /** Aus der Lage der Norm in die gezeichnete: geradeaus, waagerecht nach vorn leuchtend */
  const flat = (h: Aim) => turnY(-h.psi, m(h.post)), fore = (h: Aim) => { const y = flat(h), p = put(y, m(h.pivot)); return mul(turnX(-h.n0, p), y); };
  const joint = (name: string, title: string, origin: Vec3, axis: Vec3, min: number, max: number, parent?: string): Joint => ({ id: name, name: title, type: "hinge", ...(parent ? { parent } : {}), origin, axis, min, max });
  const rigs: Head[] = heads.map((h, k) => {
    const sort = (a: number, b: number): [number, number] => [Math.min(a, b), Math.max(a, b)], free = h.hand || h.loose, [p0, p1] = h.pan ? sort(panOf(h, h.pan.lim?.[0] ?? 0), panOf(h, h.pan.lim?.[1] ?? 0)) : free ? [-180, 180] : [h.psi, h.psi];
    const lim = h.tilt?.lim, [n0, n1] = h.tilt ? sort(h.n0 + h.ts * (lim?.[0] ?? 0), h.n0 + h.ts * (lim?.[1] ?? 0)) : free ? [-45, 180] : [h.n0, h.n0], f = fore(h), y = flat(h);
    const spots = h.lights.map((l) => ({ o: put(f, m(l.origin)).map((v) => v * 1000) as Vec3, r: Math.max(1, (num(l.node, "BeamRadius") ?? 0.05) * 1000) })), mid = [0, 1, 2].map((a) => spots.reduce((s, x) => s + x.o[a], 0) / spots.length) as Vec3;
    const size = Math.min(Math.sqrt(spots.reduce((s, x) => s + x.r ** 2, 0)), Math.max(...spots.map((x) => Math.hypot(...x.o.map((v, a) => v - mid[a])) + x.r)));
    return { pan: joint(panName[k], "Drehung (Pan)", low(h.post), [0, 1, 0], r(p0, 1), r(p1, 1)), tilt: joint(jid(k, "neigung"), "Neigung (Tilt)", low(put(y, m(h.pivot)).map((v) => v * 1000) as Vec3), [1, 0, 0], r(n0, 1), r(n1, 1), panName[k]), lens: { origin: low(mid), r: r(size, 1) }, rest: [r(h.psi, 1), r(90 - h.n0, 1)] };
  });
  const main = rigs[0], modes = dmxModes(g, root, heads, list, use), fns = modes.flatMap((x) => x.channels.flatMap((c) => c.functions ?? [])), has = (re: RegExp) => fns.some((f) => re.test(f.attr));
  const phys = (re: RegExp, ok: (v: number) => boolean) => span(fns.filter((f) => re.test(f.attr) && f.phys?.every(ok)).flatMap((f) => f.phys!)), info: string[] = ["Aus einer GDTF-Datei"];
  let light: Pick<Part, "beam" | "optics" | "rig"> = {};
  if (main && use.length) {
    const own = heads[0].lights, n0 = own[0].node, val = (k: string, d: number) => { const v = num(n0, k); return v && v > 0 ? v : d; }, type = at(n0, "BeamType") || "Wash", wide = (v: number) => Math.max(1, Math.min(160, v));
    const angle = type === "Rectangle" ? (2 * Math.atan(0.5 / val("ThrowRatio", 1))) / RAD : /^(None|Glow)$/.test(type) ? 120 : val("BeamAngle", 25), zoom = phys(/^Zoom\d*$/, (v) => v > 1 && v < 180), cct = phys(/^(CTO|CTC|CTB)\d*$/, (v) => v >= 1000 && v <= 25000);
    // Haben nur einzelne Lichtaustritte gepflegte Werte, zählen nur diese: Die übrigen tragen den Vorgabewert 10.000 lm
    const flux = use.map((l) => num(l.node, "LuminousFlux") ?? 10000), set = flux.filter((v) => v !== 10000), lm = (set.length ? set : flux).reduce((a, b) => a + b, 0), lamp = at(n0, "LampType"), warm = /Tungsten|Halogen/.test(lamp);
    if (!set.length) info.push("Lichtstrom ist der Vorgabewert des Formats"); const turning = heads[0];
    if (!turning.tilt) info.push(turning.hand ? "Neigung von Hand, Grenzen angenommen" : turning.loose ? "Kipppunkt angenommen, die Datei nennt keinen" : "Feste Strahlrichtung");
    const wheelAt = (attr: string) => list.find((w) => w.name === fns.find((f) => f.attr === attr && f.wheel)?.wheel), paint = wheelAt("Color1"), masks = [wheelAt("Gobo1"), wheelAt("Gobo2")], mix = has(/^(ColorAdd_[RGB]|ColorSub_[CMY]|ColorRGB_|HSB_Hue|CIE_X)/);
    const { pan, tilt, rest } = main, cells = new Set(modes.flatMap((x) => x.channels.flatMap((c) => c.part ?? []))).size;
    const optics: Optics = {
      lm: r(lm) || 1000, zoom: zoom && zoom[0] < zoom[1] ? (zoom.map((v) => r(wide(v), 1)) as [number, number]) : [r(wide(angle), 1), r(wide(angle), 1)], edge: /^(Spot|Rectangle)$/.test(type) ? "hart" : "weich",
      pan: Math.max(-pan.min, pan.max), tilt: r(90 - tilt.min, 1), low: r(90 - tilt.max, 1), ...(pan.min !== -pan.max ? { turn: [pan.min, pan.max] as [number, number] } : {}), ...(rest.some((x) => x) ? { rest } : {}),
      ...(mix ? { mix: true } : {}), ...(paint ? { wheel: true, colors: paint.slots.slice(1).map((s) => [s.name, s.color ?? "#ffffff"] as [string, string]) } : {}), ...(masks[0] ? { gobos: true } : {}), ...(masks[1] ? { statics: true } : {}),
      ...(masks.some(Boolean) ? { images: masks.map((w) => w?.slots.slice(1).map((s) => [s.name, s.image ?? ""] as [string, string]) ?? []) as Optics["images"] } : {}),
      ...(has(/^Prism\d*/) ? { prism: true } : {}), ...(has(/^Iris$/) ? { iris: true } : {}), ...(has(/^Frost\d*$/) ? { frost: true } : {}), ...(has(/Strobe/) ? { strobe: true } : {}), ...(cct && cct[0] < cct[1] ? { cct: [r(cct[0]), r(cct[1])] as [number, number] } : {}),
      ...(warm ? { tungsten: true } : {}), ...(!mix ? { kelvin: r(val("ColorTemperature", 6000)) } : {}),
    };
    light = { beam: Math.round((optics.zoom[0] + optics.zoom[1]) / 2), optics, rig: { pan, tilt, lens: main.lens, ...(rigs.length > 1 ? { more: rigs.slice(1) } : {}) } as Rig }; if (cells > 1) info.push(`${cells} einzeln steuerbare Leuchtflächen, gezeigt als eine`);
  }
  if (t.simple) info.push(`${t.simple === 1 ? "Ein Teil ist" : `${t.simple} Teile sind`} nur als Grundkörper gezeichnet`);
  const kg = num(kid(g.type, "PhysicalDescriptions", "Properties", "Weight"), "Value"), box = solid ? { min: low(lo.map((v) => v * 1000) as Vec3), max: low(hi.map((v) => v * 1000) as Vec3) } : { min: [-50, -DROP - 100, -50] as Vec3, max: [50, -DROP, 50] as Vec3 };
  const layer: Layer = use.length ? "licht" : t.nodes.some((n) => /^(Structure|Support|Magnet)$/.test(n.tag)) ? "traversen" : t.nodes.some((n) => /^(Display|MediaServer)/.test(n.tag)) ? "video" : has(/^(Fog|Haze)/) ? "effekte" : "sonstiges", name = [g.maker, g.long.toLowerCase().startsWith(g.maker.toLowerCase()) ? g.long.slice(g.maker.length).trim() || g.long : g.long].filter(Boolean).join(" ");
  const part: Part = {
    id, name: g.roots.length > 1 ? `${name} (${root})` : name, layer, size: box.max.map((v, k) => Math.max(1, r(v - box.min[k], 1))) as Vec3, ...(kg && kg > 0 ? { weightKg: r(kg, 2) } : {}), docks: light.beam ? ["thread-m10", "thread-m12"].map((system) => ({ id: system, system, gender: "f" as const, origin: [0, -DROP, 0] as Vec3, axis: [0, 1, 0] as Vec3, up: [0, 0, 1] as Vec3, turns: 24 })) : [], rails: [], ...(light.beam ? { clamp: "tube-50" } : {}), origin: "center", box, ...light,
    ...(solid || use.length ? { model: { own: `${file}#${root}` } } : {}), info: `${info.join(". ")}.`, gdtf: { file, root, spec: `${g.maker}@${g.name}`, drop: DROPS }, source: "eigen",
  };
  const glb = () => {
    const sink = new Map<string, Tris[]>([["fest", []]]), drop: Mat = [1, 0, 0, 0, 0, 1, 0, -DROPS / 1000, 0, 0, 1, 0], add = (node: string, q: Mat, l: Tris[]) => { const to = sink.get(node) ?? sink.set(node, []).get(node)!, all = mul(drop, q); for (const x of l) to.push({ ...x, pos: move(all, x.pos), color: x.color && (x.color.map((v) => Math.max(0.02, v)) as Vec3) }); };
    for (const p of t.pieces) {
      const tilted = heads.findIndex((h) => (h.tilt && p.chain.includes(h.tilt)) || (h.hand && p.hinge?.join() === h.hand.join()) || h.loose), panned = tilted >= 0 ? -1 : heads.findIndex((h) => (h.pan ? p.chain.includes(h.pan) : !!h.hand));
      if (tilted >= 0) add(rigs[tilted].tilt.id, fore(heads[tilted]), p.tris); else if (panned >= 0) add(panName[panned], flat(heads[panned]), p.tris); else add("fest", ID, p.tris);
    }
    // Leuchtende Flächen: je Lichtaustritt eine Scheibe
    heads.forEach((h, k) => { const f = fore(h), pos: number[] = []; for (const l of h.lights.slice(0, 2000)) { const [x, y, z] = put(f, m(l.origin)), rad = Math.max(0.001, num(l.node, "BeamRadius") ?? 0.05), n = h.lights.length > 50 ? 8 : 24, e = (i: number) => [x + rad * Math.cos((i / n) * 2 * Math.PI), y + rad * Math.sin((i / n) * 2 * Math.PI), z + 0.001]; for (let i = 0; i < n; i++) pos.push(x, y, z + 0.001, ...e(i), ...e(i + 1)); }
      const id = rigs[k].tilt.id, to = sink.get(id) ?? sink.set(id, []).get(id)!; to.push({ pos: move(drop, Float32Array.from(pos)), color: [0.5, 0.5, 0.5], name: "linse" }); });
    const bodies: Body[] = [{ name: "fest", tris: sink.get("fest")! }]; rigs.forEach((h, k) => { if (!bodies.some((b) => b.name === panName[k])) bodies.push({ name: panName[k], parent: "fest", tris: sink.get(panName[k]) ?? [] }); bodies.push({ name: h.tilt.id, parent: panName[k], tris: sink.get(h.tilt.id) ?? [] }); });
    if (light.beam) bodies.push({ name: "klammer", parent: "fest", tris: clampBody() });   // nur gezeichnet, wenn die Lampe an einem Rohr hängt
    return writeGLB(bodies, [0.04, 0.042, 0.046]);
  };
  return { part, modes, glb };
}

// ---------- DMX ----------
/** Wert „Zahl/Bytes“ auf das obere Byte gebracht, so zeigen ihn Pulte und Handbücher */
const dmx8 = (s: string) => { const [v, n = "1"] = s.split("/"); return Math.max(0, Math.min(255, Math.floor((parseFloat(v) || 0) / 256 ** ((parseInt(n) || 1) - 1)))); };
const until = <T extends { from: number }>(list: T[], last: number): (T & { to: number })[] => list.map((x, i) => ({ ...x, to: Math.max(x.from, (list.slice(i + 1).find((y) => y.from > x.from)?.from ?? last + 1) - 1) }));
function dmxModes(g: Gdtf, root: string, heads: Aim[], list: Wheel[], use: Light[]): DmxMode[] {
  const tops = kids(kid(g.type, "Geometries")), main = tops.find((x) => at(x, "Name") === root) ?? tops[0], home = new Map<string, Node>(); for (const x of tops) for (const n of [x, ...all(x)]) if (n.at.Name) home.set(n.at.Name, x);
  const refs = new Map<string, Node[]>(); for (const n of all(main)) if (n.tag === "GeometryReference") { const k = at(n, "Geometry"); refs.set(k, [...(refs.get(k) ?? []), n]); }
  return kids(kid(g.type, "DMXModes"), "DMXMode").filter((x) => at(x, "Geometry") === root || g.roots.length < 2).map((mode): DmxMode => {
    const size = new Map<number, number>(), channels: DmxChannel[] = [];
    for (const c of kids(kid(mode, "DMXChannels"), "DMXChannel")) {
      const off = at(c, "Offset").split(",").map(Number).filter((n) => n > 0), brk = at(c, "DMXBreak") || "1", geo = at(c, "Geometry"), from = home.get(geo), logical = kids(c, "LogicalChannel"), attrs = [...new Set(logical.map((l) => at(l, "Attribute")).filter(Boolean))], init = at(c, "InitialFunction").split(".").at(-1);
      let start = at(c, "Default"); const uses = from && from !== main ? refs.get(at(from, "Name")) ?? [] : [undefined];
      for (const u of uses) {
        const name = u ? at(u, "Name") : geo, under = use.filter((l) => l.names.includes(name)), mine = new Set(under.map((l) => heads.findIndex((h) => h.lights.includes(l)))), head = mine.size === 1 && heads.length > 1 ? [...mine][0] : undefined, axle = head !== undefined ? heads[head] : heads.find((h) => h.pan?.name === name || h.tilt?.name === name) ?? heads[0];
        const whole = !under.length ? geo === at(main, "Name") || attrs.every((a) => isAxis(a)) || !/^(Dimmer|Color|Shutter|Zoom|Gobo|Prism|Iris|Frost)/.test(attrs[0] ?? "") || from === main : under.length === (head === undefined ? use.length : heads[head].lights.length);
        const functions = logical.flatMap((l): DmxFn[] => {
          const groups = new Map<string, { f: Node; from: number }[]>(), fl = kids(l, "ChannelFunction");   // Was ein anderer Kanal umschaltet, belegt denselben Bereich mehrfach
          for (const f of fl.length ? fl : [{ tag: "ChannelFunction", at: {}, kids: [], text: "" }]) { const k = `${at(f, "ModeMaster")}|${at(f, "ModeFrom")}`; groups.set(k, [...(groups.get(k) ?? []), { f, from: dmx8(at(f, "DMXFrom") || "0/1") }]); if (!start && init && at(f, "Name") === init) start = at(f, "Default"); }
          return [...groups.values()].flatMap((x) => until(x, 255)).map(({ f, from: lo8, to: hi8 }): DmxFn => {
            const attr = at(f, "Attribute") || at(l, "Attribute"), w = list.find((x) => x.name === at(f, "Wheel").split(".")[0]), lo = num(f, "PhysicalFrom"), hi = num(f, "PhysicalTo"), m = isAxis(attr), fix = (v: number) => (m && !m[2] && axle ? (m[1] === "Pan" ? panOf(axle, v) : tiltOf(axle, v)) : r(v, 3));
            const sets = until(kids(f, "ChannelSet").map((s) => ({ name: at(s, "Name"), from: dmx8(at(s, "DMXFrom") || "0/1"), slot: num(s, "WheelSlotIndex") ?? 0, a: num(s, "PhysicalFrom"), b: num(s, "PhysicalTo") })), hi8).filter((s) => s.name || s.slot > 0 || s.a !== null)
              .map((s) => ({ name: s.name || w?.slots[s.slot - 1]?.name || "", from: s.from, to: s.to, ...(w && s.slot > 0 ? { slot: s.slot } : {}), ...(s.a !== null || s.b !== null ? { phys: [fix(s.a ?? lo ?? 0), fix(s.b ?? hi ?? 1)] as [number, number] } : {}) }));
            const word = at(f, "OriginalAttribute") || at(f, "Name"), master = at(f, "ModeMaster");
            return { attr, ...(word ? { name: word } : {}), from: lo8, to: hi8, ...(lo !== null || hi !== null ? { phys: [fix(lo ?? 0), fix(hi ?? 1)] as [number, number] } : {}), ...(w ? { wheel: w.name } : {}), ...(master ? { on: { id: master.split(".")[0], from: dmx8(at(f, "ModeFrom") || "0/1"), to: dmx8(at(f, "ModeTo") || "0/1") } } : {}), ...(sets.length ? { sets } : {}) };
          });
        });
        const bs = kids(u, "Break"), b = brk === "Overwrite" ? bs.at(-1) : bs.find((x) => (at(x, "DMXBreak") || "1") === brk), add = b ? (num(b, "DMXOffset") ?? 1) - 1 : 0, no = +(brk === "Overwrite" ? at(b, "DMXBreak") || 1 : brk) || 1;
        for (const n of off) size.set(no, Math.max(size.get(no) ?? 0, n + add));
        channels.push({ id: `${geo}_${attrs[0] ?? ""}`, ...(no > 1 ? { break: no } : {}), at: off.map((n) => n + add), attr: attrs.join(", "), ...(whole ? {} : { part: name }), ...(head !== undefined ? { head } : {}), ...(start ? { default: dmx8(start) } : {}), functions });
      }
    }
    channels.sort((a, b) => (a.break ?? 1) - (b.break ?? 1) || (a.at[0] ?? 1e9) - (b.at[0] ?? 1e9)); const breaks = [...size].sort((a, b) => a[0] - b[0]);
    return { name: at(mode, "Name") || "Ohne Namen", n: breaks[0]?.[1] ?? 0, channels, ...(breaks.length > 1 ? { more: breaks.slice(1).map(([b, n]) => ({ b, n })) } : {}) };
  });
}
/** PNG aus der Datei: Gobo oder Vorschaubild */
export function gdtfImage(g: Gdtf, name: string): Uint8Array | null { if (!/^[^/\\]+$/.test(name)) return null; const b = g.read(`wheels/${name}.png`) ?? g.read(`wheels/${name}`) ?? g.read(`${name}.png`); return b && b.length > 8 && b[0] === 0x89 && b[1] === 0x50 ? b : null; }

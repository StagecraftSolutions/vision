// Übersetzt Library-Artikel in Teile und liefert Beispielteile, solange die Library noch keine Traversen und Lampen hat.
import { hitchBox } from "./joints.ts";
import type { Bay, CaseBody, Clamp, Dock, Hitch, Joint, Kit, Layer, Part, Rail, Rated, Strand, Vec3 } from "./plan.ts";
import type { DmxChannel } from "./dmx.ts";
import { GOBOS, STATICS, type Optics, type Side } from "./light.ts";
import { BOUNDS } from "./bounds.ts";
import { GEAR } from "./gear.ts";
import { caseBox } from "./make.ts";
import type { Goods } from "./order.ts";
import type { Screen } from "./screen.ts";
import type { Sound } from "./sound.ts";
import { HE } from "./rack.ts";
import type { Io } from "./wiring.ts";

interface Hang { id: string; role: "up" | "down"; origin: Vec3; part?: string; along?: Vec3 }
/** Die Felder eines Library-Artikels, die Vision liest (https://library.stagecraft.solutions/api/v1/articles.json) */
/** Fähigkeiten eines Scheinwerfers, Library docs/licht.md */
interface ArticleOptics extends Partial<Pick<Optics, "mix" | "wheel" | "gobos" | "statics" | "prism" | "iris" | "frost" | "strobe" | "cct" | "tungsten">> {
  wheels?: { name: string; slots: { name: string; color?: string }[] }[]; emitters?: { name: string }[];
}
interface Price { eur?: number | null; source?: string; note?: string }
export interface Article {
  id: string; name: string; category: string; kind: string; weightKg?: number | null;
  manufacturer?: string; partNumber?: string | null; categoryNames?: string[];
  /** Rackgeräte haben Höheneinheiten oder einen Anteil der Rackbreite statt eigener Maße */
  rack?: { mount?: string; units?: number | null; fraction?: number | null; width?: number | null; height?: number | null; depth?: number | null } | null;
  view?: { front?: boolean } | null; rackmanufaktur?: { key?: string; extra?: { col?: string; lids?: boolean; rail?: string; rear?: string; railMin?: number; railMax?: number; use?: number; body?: CaseBody } | null } | null;
  /** Ausschnitt eines Steckers ohne D-Form */
  cutout?: { cut?: { t: string; d?: number; w?: number; h?: number }[] } | null;
  /** Zeichenangaben der Einbauteile */
  part3d?: Kit | null;
  /** Bauhöhen eines Gehäuses, jede mit eigener Artikelnummer */
  variants?: { units?: number | null; partNumber?: string | null; dimensions?: string | null; usableDepth?: number | null; price?: Price | null }[] | null;
  url?: string | null; price?: Price | null;
  dimensions?: { w?: number | null; h?: number | null; d?: number | null };
  mount?: { fits?: string[]; provides?: { system: string }[] };
  specs?: { legInset?: number | null; loadKnM2?: number | null; system?: string | null; form?: string | null; function?: string | null; length?: number | null; loadKg?: number | null; loadNote?: string | null; loadBasis?: string | null; planner?: string | null; pressKg?: number | null; splMax?: number | null; innerWidth?: number | null };
  media?: { model?: { file?: string } | null };
  dock?: Dock[] | null; rails?: Rail[] | null; clamps?: Clamp[] | null;
  hang?: Hang[] | null;
  /** Anschlüsse vorn und hinten */
  io?: Io | null;
  sound?: Omit<Sound, "max"> | null;
  dmx?: { modes?: { name: string; footprint: number; channels?: DmxChannel[] }[] } | null;
  loads?: Rated[] | null;
  motion?: (Omit<Joint, "type"> & { type: string; drive?: string })[] | null; strands?: Strand[] | null;
  beam?: { part?: string; lens: { origin: Vec3; axis: Vec3; d: number }; edge: "soft" | "hard"; angle: [number, number]; lumens?: number | [number, number]; kelvin?: number; source?: string; doors?: { part?: string; offset: number; leaves: { side: Side; part: string; length: number }[] }; assumed?: string[] } | null;
  optics?: ArticleOptics | null;
  screen?: Screen | null;
  hitches?: { id: string; name: string; loadKg?: number; clamps?: Clamp[]; hang: Hang[] }[] | null;
}

/** Punkte rund um ein Podest: an beiden Enden jeder Seite und alle 500 mm, damit auch halbe Platten versetzt passen */
export function deckDocks(w: number, h: number, d: number, system: string): Dock[] {
  const out: Dock[] = [], y = -h / 2;
  const side = (id: string, len: number, at: (t: number) => Vec3, axis: Vec3) => {
    const t = new Set<number>([-len / 2, len / 2]);
    for (let x = 500; x < len; x += 500) { t.add(x - len / 2); t.add(len / 2 - x); }
    [...t].sort((a, b) => a - b).forEach((x, i) => out.push({ id: `${id}${i}`, system, origin: at(x), axis, up: [0, 1, 0], turns: 1 }));
  };
  side("v", w, (t) => [t, y, d / 2], [0, 0, 1]); side("h", w, (t) => [t, y, -d / 2], [0, 0, -1]);
  side("r", d, (t) => [w / 2, y, t], [1, 0, 0]); side("l", d, (t) => [-w / 2, y, t], [-1, 0, 0]);
  return out;
}

const LAYER: [RegExp, Layer][] = [[/^buehne\/geruest/, "geruest"], [/^buehne/, "buehne"], [/^rigging/, "traversen"], [/^licht/, "licht"], [/^(audio|funk)/, "ton"], [/^video/, "video"], [/^rack/, "racks"], [/^backline/, "backline"], [/^gelaende/, "gelaende"], [/^umgebung\/baeume/, "baeume"], [/^umgebung/, "menschen"]];
/** Ohne eigenen Platz im Raum: Füße rechnet Vision später aus, Stecker und Kabel gehören nicht in den Plan */
const SKIP = new Set(["stage_leg", "stage_connector", "connector", "cable", "hardware", "rail", "accessory"]);

/** Öffnungen in den Podestecken: Darin stecken Füße, Geländerbolzen und Adapter */
const HOLE = "oeffnung-nivtec";
const hole = (id: string, x: number, z: number, up: number): Dock => ({ id, system: HOLE, origin: [x, 0, z], axis: [0, up, 0], up: [0, 0, 1], turns: 4 });
/** Anschlagpunkte (hang) rasten wie andere Punkte ein: `up` hängt an `down`, Drehung um die Hochachse frei in 15°-Schritten */
const hangDocks = (hang: Hang[]): Dock[] => hang.map((k) => ({ id: k.id, ...(k.part ? { part: k.part } : {}), system: "hang", origin: k.origin, axis: [0, k.role === "up" ? 1 : -1, 0], up: [0, 0, 1], turns: 24, ...(k.along ? { along: k.along } : {}) }));

/** Hat das Teil einen eigenen Platz im Raum? Frontbleche für Bausätze haben keinen, Bolzen, Adapter und Verbinder gehören zum Geländer */
export const placeable = (a: Article) => (!SKIP.has(a.kind) && !(a.kind === "panel" && a.rack?.mount !== "rack")) || (a.kind === "stage_connector" && a.specs?.function === "Geländer");
const RACK = new Set(["device19", "device", "panel", "drawer", "carrier"]);
/** Tiefe ohne Angabe in der Library, wie in der Rack-Manufaktur: Steckerfeld mit Steckern 80 mm, Blende mit 14 mm Abkantung */
const ASSUMED = (a: Article) => (a.kind === "panel" ? (a.category === "rack/anschlussfelder" ? 80 : 17) : a.kind === "carrier" ? 20 : null);
/** Außenmaße eines Rackgeräts, gerechnet wie in der Rack-Manufaktur */
function rackSize(a: Article): (number | null | undefined)[] {
  const r = a.rack, part = r?.fraction ? Math.round(r.fraction * 432) : null;
  return !RACK.has(a.kind) || !r ? [] : r.mount === "rack" ? [482.6, r.units ? Math.round(r.units * 444.5 - 8) / 10 : null, r.depth || ASSUMED(a)] : [r.width ?? part, r.height ?? (part ? 41 : null), r.depth];
}

/** Gehäuse: jede Bauhöhe ist ein eigenes Teil, Kennung `artikel@HE` */
export function casesOf(a: Article): { part: Part; no?: string }[] {
  if (a.kind !== "case") return [];
  const x = a.rackmanufaktur?.extra ?? {}, body = x.body;
  return (a.variants ?? []).flatMap((o) => {
    const he = o.units, use = o.usableDepth ?? x.use, size = o.dimensions?.replace(/ca\.|mm.*$/g, "").split("×").map((s) => parseFloat(s)); if (!he || !use || size?.length !== 3 || !size.every((s) => s > 0)) return [];
    const H = he * HE, feet = body?.castor ? body.castor + 2 : 8, round = (k: number) => Math.round(k * 10) / 10;
    const box = body ? { min: [-body.w / 2, round(-body.pad - feet), body.front - body.d] as Vec3, max: [body.w / 2, round(H + body.pad), body.front] as Vec3 } : caseBox(size[0], size[1], size[2], he, use);
    const bay: Bay = { he, use, rear: x.rear === "std" ? "serie" : x.rear === "none" ? "keine" : "optional", ...(x.lids ? { lids: true as const } : {}), ...(x.railMin ? { min: x.railMin } : {}), ...(x.railMax ? { max: x.railMax } : {}), ...(x.rail === "rss" || x.rail === "alu" ? { free: true as const } : {}), ...(body ? { body } : {}) };
    return [{ part: { id: `${a.id}@${he}`, name: `${a.name}, ${he} HE`, layer: "racks" as const, size: body ? [body.w, round(H + 2 * body.pad + feet), body.d] as Vec3 : size as Vec3, docks: [], rails: [], origin: "bottom" as const, box, bay, source: "library" as const }, ...(o.partNumber ? { no: o.partNumber } : {}) }];
  });
}

/** Angaben zum Einkauf, bei Gehäusen je Bauhöhe */
export function goodsOf(a: Article): Goods[] {
  const one = (id: string, name: string, no?: string | null, p?: Price | null): Goods => { const pack = /(\d+) Stk/.exec(name)?.[1], note = p?.note ?? (p?.source === "check" ? "Artikel vor dem Bestellen prüfen" : undefined); return { id, name, ...(a.manufacturer ? { maker: a.manufacturer } : {}), ...(no ? { no } : {}), ...(a.url ? { url: a.url } : {}), ...(typeof p?.eur === "number" ? { price: p.eur } : {}), ...(note ? { note } : {}), ...(a.weightKg ? { kg: a.weightKg } : {}), ...(pack ? { pack: +pack } : {}) }; };
  return a.kind === "case" ? (a.variants ?? []).flatMap((o) => (o.units ? [one(`${a.id}@${o.units}`, `${a.name}, ${o.units} HE`, o.partNumber, o.price)] : [])) : [one(a.id, a.name, a.partNumber, a.price)];
}
const joint = ({ id, name, type, parent, origin, axis, min, max, step, zero, drive, label }: NonNullable<Article["motion"]>[number]) => ({ id, name, type, ...(parent ? { parent } : {}), origin, axis, min, max, ...(step ? { step } : {}), ...(zero ? { zero } : {}), ...(drive ? { drive } : {}), ...(label ? { label } : {}) }) as Joint;
/** Scheinwerfer: Lichtdaten und Gelenke aus dem Feld `beam`. Ohne die Gelenke `drehung` und `neigung` bleibt er ein Teil ohne Licht */
function lampOf(a: Article): Pick<Part, "beam" | "optics" | "rig"> | null {
  const b = a.beam, find = (id?: string) => { const j = a.motion?.find((x) => x.id === id); return j && joint(j); }, pan = find("drehung"), tilt = find("neigung"); if (!b || !pan || !tilt) return null;
  const [lo, hi] = b.angle, r = b.lens.d / 2, leaves = b.doors?.leaves.map((l) => ({ ...l, joint: find(l.part)! })) ?? [], turn = find(b.doors?.part), full = leaves.length === 4 && leaves.every((l) => l.joint);
  const f = a.optics ?? {}, can = Object.fromEntries((["mix", "wheel", "gobos", "statics", "prism", "iris", "frost", "strobe", "cct"] as const).filter((k) => f[k]).map((k) => [k, f[k]])) as Partial<Optics>;
  const paint = f.wheels?.find((w) => w.slots.slice(1).some((x) => x.color)), masks = f.wheels?.filter((w) => w !== paint) ?? [], colors = paint?.slots.slice(1).map((x) => [x.name, x.color ?? "#ffffff"] as [string, string]);
  const motifs = masks.length ? ([GOBOS, STATICS].map((g, i) => Math.min(g.length, Math.max(0, (masks[i]?.slots.length ?? 1) - 1))) as [number, number]) : null;
  // Eine LED in Amber neben Weiß bildet das Nachglühen einer Glühlampe nach
  const warm = b.source === "halogen" || f.tungsten || (!f.mix && f.emitters?.some((e) => e.name === "Amber"));
  const each = <T>(f: (l: (typeof leaves)[number]) => T) => Object.fromEntries(leaves.map((l) => [l.side, f(l)])) as Record<Side, T>;
  return {
    beam: Math.round((lo + hi) / 2),
    optics: { lm: b.lumens ?? 6000, zoom: [lo, hi], edge: b.edge === "hard" ? "hart" : "weich", pan: Math.max(-pan.min, pan.max), tilt: 90 - tilt.min, ...(tilt.max - 90 !== 90 - tilt.min ? { low: 90 - tilt.max } : {}), ...can, ...(colors ? { colors } : {}), ...(motifs ? { motifs } : {}), ...(warm ? { tungsten: true } : {}), ...(!f.mix && b.kelvin ? { kelvin: b.kelvin } : {}), ...(full ? { doors: { r, offset: b.doors!.offset, leaves: each((l) => ({ gap: l.joint.origin[2] - b.lens.origin[2], length: l.length })) } } : {}) },
    rig: { pan, tilt, lens: { origin: b.lens.origin, r }, ...(full && turn ? { turn } : {}), ...(full ? { doors: each((l) => l.joint) } : {}) },
  };
}

/** Innenmaße der Schubladen in mm (Breite, Höhe, Tiefe), solange die Library sie nur im Text und nicht in `specs` nennt. Sonst rechnet Vision sie aus dem Außenmaß */
const DRAWERS: Record<string, Record<number, Vec3>> = { ah: { 1: [401, 35, 373], 2: [401, 75, 373], 3: [401, 119, 373], 4: [401, 163, 373] }, ah_2s: { 2: [401, 74, 200] }, thon_2s: { 2: [404, 74, 210] }, fp_28: { 2: [410, 70, 270], 3: [411, 115, 273] } };
function drawerRoom(a: Article, depth: number) { const he = a.rack?.units ?? 1, [inner, high, deep] = DRAWERS[a.part3d?.dw ?? ""]?.[he] ?? [401, Math.round((he * HE - 14) * 10) / 10, depth - 19]; return { inner, high, deep }; }

export function fromArticle(a: Article): Part | null {
  if (!placeable(a) || a.kind === "case") return null;
  // Fehlen Maße, zählt die Ausdehnung des 3D-Modells
  const b = BOUNDS[a.id], rack = rackSize(a), [w, h, d] = (["w", "h", "d"] as const).map((k, i) => a.dimensions?.[k] || rack[i] || (b ? Math.max(1, b[i + 3] - b[i]) : 0));
  if (!w || !h || !d) return null;
  const deck = a.kind === "stage_deck", frame = a.mount?.provides?.find((p) => p.system.startsWith("frame-"))?.system;
  const file = a.media?.model?.file, inset = a.specs?.legInset ?? 60, post = a.specs?.system === "Nivtec" && a.specs.form === "Geländer" ? (a.specs.length ?? 0) / 2 : 0;
  const docks = [...(a.dock ?? (deck && frame ? deckDocks(w, h, d, frame) : [])), ...hangDocks(a.hang ?? []),
    ...(deck && frame === "frame-nivtec" ? [-1, 1].flatMap((s) => [-1, 1].map((t) => hole(`ecke${s}${t}`, s * (w / 2 - inset), t * (d / 2 - inset), 1))) : []),
    ...(post ? [hole("a", -post, 0, -1), hole("b", post, 0, -1)] : [])];
  // Alle Schübe und Gelenke außer an Lampen, dort steuert das Licht die Gelenke. Schwanenhälse und Kugelgelenke folgen
  const light = lampOf(a), motion = !light && a.motion?.every((j) => j.type === "slide" || j.type === "hinge") ? a.motion.map(joint) : null;
  const holes = /^panel_d(\d+)/.exec(a.id), inner = a.specs?.innerWidth ?? 440;
  // Die 1-HE-Wanne hat in der Library noch keine Zeichenangaben, die Form kennt parts3d.js
  const kit: Kit | null = a.kind === "carrier" && a.id === "tray1" ? { kind: "shelf", he: 1, shelf: "ah_1u" } : RACK.has(a.kind) && a.part3d ? a.part3d : null;
  const hitches = a.hitches?.map((k): Hitch => ({ id: k.id, name: k.name, ...(k.loadKg ? { loadKg: k.loadKg } : {}), clamps: k.clamps ?? [], docks: hangDocks(k.hang) }));
  const box = hitches ? hitchBox(hitches[0]) : b && { min: [b[0], b[1], b[2]] as Vec3, max: [b[3], b[4], b[5]] as Vec3 };
  const strands = motion && a.strands?.map(({ d, from, to }) => ({ d, from, to }));
  return {
    id: a.id, name: a.name, layer: a.kind === "speaker_mount" || a.mount?.provides?.some((p) => p.system === "thread-38") ? "ton" : LAYER.find(([re]) => re.test(a.category))?.[1] ?? "sonstiges", size: [w, h, d],
    ...(a.weightKg ? { weightKg: a.weightKg } : {}),
    docks, rails: a.rails ?? [],
    ...(file && /\.(glb|gltf)$/i.test(file) ? { model: { file } } : kit ? { model: { kit } } : holes ? { model: { holes: [+holes[1] / (a.rack?.units || 1), a.rack?.units || 1] as [number, number] } } : a.view?.front ? { model: { view: a.id, ...(a.rackmanufaktur?.extra?.col === "silver" ? { silver: true } : {}) } } : {}),
    ...(a.rack && !a.rack.depth && (a.kind === "carrier" || a.category === "rack/anschlussfelder") ? { info: `Einbautiefe ${d} mm angenommen` } : a.rack?.fraction && !a.rack.width ? { info: "Breite und Höhe ungefähr, aus dem Anteil an der Rackbreite" } : {}),
    ...(a.clamps?.length ? { clamp: a.clamps[0].system } : {}), ...(a.clamps && (a.clamps.length > 1 || motion) ? { clamps: a.clamps } : {}), ...(motion ? { motion } : {}), ...(strands ? { strands } : {}), ...(a.loads?.length ? { loads: a.loads } : {}), ...(a.specs?.loadKg ? { loadKg: a.specs.loadKg } : {}), ...(a.specs?.planner ? { planner: a.specs.planner } : {}), ...(a.specs?.pressKg ? { press: a.specs.pressKg } : {}), ...(a.specs?.loadNote ?? a.specs?.loadBasis ? { loadNote: (a.specs.loadNote ?? a.specs.loadBasis)! } : {}), ...(a.kind === "panel" && a.category === "rack/blenden" ? { rack: { role: "blende" as const } } : a.kind === "carrier" && !a.id.startsWith("sysboxx") ? { rack: { role: "wanne" as const, inner } } : a.kind === "carrier" ? { rack: { role: "sysboxx" as const } } : a.kind === "drawer" ? { rack: { role: "schublade" as const, ...drawerRoom(a, d) } } : {}), ...(hitches ? { hitches } : {}), ...(box ? { box } : {}), ...light, ...(a.screen ? { screen: { origin: a.screen.origin, size: a.screen.size, px: a.screen.px } } : {}), ...(a.sound ? { sound: { ...a.sound, ...(a.specs?.splMax ? { max: a.specs.splMax } : {}) } } : {}), ...(a.beam?.assumed?.length ? { info: "Maße und Lichtdaten teilweise angenommen" } : {}),
    origin: a.beam ? "center" : deck ? "top" : a.dock ? "center" : "bottom", ...(deck ? { legInset: a.specs?.legInset ?? 60, ...(a.specs?.loadKnM2 ? { loadKnM2: a.specs.loadKnM2 } : {}) } : {}), source: "library",
  };
}

// ---------- Beispielteile: neutrale Maße, kein Herstellerprodukt ----------
const SYS = "truss-beispiel", TUBE = "tube-50", C = 120, ARM = 355;
export const TRUSS = { chord: C, tube: 25 };
const upFor = (a: Vec3): Vec3 => (Math.abs(a[1]) > 0.5 ? [0, 0, 1] : [0, 1, 0]);
const end = (id: string, axis: Vec3, len: number): Dock => ({ id, system: SYS, origin: axis.map((x) => x * len + 0) as Vec3, axis, up: upFor(axis), turns: 4 });

function straight(len: number): Part {
  const x = len / 2, rails: Rail[] = [];
  for (const y of [-C, C]) for (const z of [-C, C]) rails.push({ id: `gurt${rails.length + 1}`, system: TUBE, from: [-x, y, z], to: [x, y, z] });
  return { id: `beispiel_traverse_${len}`, name: `Vierpunkt-Traverse ${(len / 1000).toLocaleString("de")} m`, layer: "traversen", size: [len, 290, 290], docks: [end("a", [1, 0, 0], x), end("b", [-1, 0, 0], x)], rails, model: { shape: "truss" }, origin: "center", source: "beispiel" };
}
const corner = (id: string, name: string, arms: Vec3[]): Part => ({
  id: `beispiel_${id}`, name, layer: "traversen", size: [500, 500, 500], docks: arms.map((a, i) => end("abcdef"[i], a, ARM)), rails: [], model: { shape: "corner", arms }, origin: "center", source: "beispiel",
});

export const EXAMPLES: Part[] = [
  straight(500), straight(1000), straight(2000), straight(3000),
  corner("ecke_2", "Ecke 90°", [[1, 0, 0], [0, -1, 0]]),
  corner("ecke_3", "Ecke 3-Wege", [[1, 0, 0], [0, 0, 1], [0, -1, 0]]),
  corner("t_stueck", "T-Stück", [[1, 0, 0], [-1, 0, 0], [0, -1, 0]]),
  { id: "beispiel_bodenplatte", name: "Bodenplatte", layer: "traversen", size: [700, 10, 700], docks: [{ id: "a", system: SYS, origin: [0, 10, 0], axis: [0, 1, 0], up: [0, 0, 1], turns: 4 }], rails: [], model: { shape: "base" }, origin: "bottom", source: "beispiel" },
  { id: "beispiel_lampe", name: "Scheinwerfer", layer: "licht", size: [300, 420, 300], docks: [], rails: [], clamp: TUBE, model: { shape: "lamp" }, box: { min: [-150, -455, -150], max: [150, 35, 150] }, beam: 27, origin: "center", source: "beispiel" },
  ...GEAR,
];

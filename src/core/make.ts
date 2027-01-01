// Eigene Komponenten: aus wenigen Angaben entsteht ein Teil. Ohne Browser nutzbar.
import type { Bay, Kind, Layer, Part, Plan, Vec3 } from "./plan.ts";
import { D, D_HOLES, footprint, roughSize, validHole, validText, type Box, type Connector, type Hole, type Text } from "./panel.ts";
import { FRONT, HE } from "./rack.ts";

export { FRONT, HE };
/** Seitlicher Rand für die Rackschienen, hier darf kein Ausschnitt liegen */
export const EAR = 17;
/** Ausschnitt einer Rackblende. x und y sind die Mitte ab der linken oberen Ecke der Front, wie im Steckerfeld-Editor der Rack-Manufaktur */
export interface Cutout {
  id: string;
  /** flansch: Stecker mit eigenem Lochbild, w und h sind sein Flansch und `cut` die Löcher */
  type: "d" | "rund" | "eckig" | "flansch"; x: number; y: number; w: number; h: number; label: string;
  /** Eingebauter Stecker: Schlüssel in der Library und sein Name */
  con?: string; name?: string; mount?: "hinten"; cut?: Hole[];
  /** Um 90° gedreht, nur auf den Blechen einer SYSBOXX */
  turn?: true;
}
export type Make =
  | { kind: "blende"; he: number; thick: number; cutouts: Cutout[]; texts?: Text[] }
  | { kind: "kasten"; size: Vec3 }
  /** Rackgehäuse: Außenbreite und -tiefe, Rand über und unter der Öffnung, nutzbare Tiefe */
  | { kind: "gehaeuse"; he: number; w: number; d: number; pad: number; use: number; rear: Bay["rear"]; free: boolean }
  | { kind: "datei"; name: string; size: Vec3; box: { min: Vec3; max: Vec3 }; file: string }
  /** Gerät aus einer GDTF-Datei (src/core/gdtf.ts) */
  | { kind: "gdtf"; name: string; file: string };

/** Alle Löcher eines Ausschnitts, ab seiner Mitte */
export const holesOf = (c: Cutout): Hole[] => (c.type === "d" ? D_HOLES : c.type === "rund" ? [{ t: "c", d: c.w }] : c.type === "eckig" ? [{ t: "r", w: c.w, h: c.h }] : c.cut ?? []);
/** Angaben eines Ausschnitts für diesen Stecker */
export function socket(key: string, c: Connector): Pick<Cutout, "type" | "w" | "h" | "con" | "name"> & { cut?: Hole[] } {
  const f = footprint(c), name = c.art || c.n; return c.fit === "fp" ? { type: "flansch", w: f.w, h: f.h, cut: f.cut, con: key, name } : { type: "d", w: 24, h: 24, con: key, name };
}
/** Platz, den ein Ausschnitt auf der Blende braucht */
export const room = (c: Cutout): [number, number] => (c.type === "d" ? [D.w, D.h] : c.type === "rund" ? [c.w, c.w] : [c.w, c.h]);

const num = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const vec = (v: unknown, min: number, max: number) => Array.isArray(v) && v.length === 3 && v.every((x) => num(x, min, max));
export function validMake(m: Make): boolean {
  if (m?.kind === "blende") return num(m.he, 0.5, 20) && num(m.thick, 0.5, 20) && Array.isArray(m.cutouts) && m.cutouts.length <= 500
    && m.cutouts.every((c) => typeof c?.id === "string" && typeof c.label === "string" && ["d", "rund", "eckig", "flansch"].includes(c.type) && num(c.x, -1000, 1000) && num(c.y, -1000, 1000) && num(c.w, 0.5, 1000) && num(c.h, 0.5, 1000)
      && [c.con, c.name].every((x) => x === undefined || typeof x === "string") && [undefined, "hinten"].includes(c.mount) && (c.type === "flansch" ? Array.isArray(c.cut) && c.cut.length > 0 && c.cut.length <= 50 && c.cut.every(validHole) : c.cut === undefined))
    && (m.texts === undefined || (Array.isArray(m.texts) && m.texts.length <= 500 && m.texts.every(validText)));
  if (m?.kind === "kasten") return vec(m.size, 1, 50000);
  if (m?.kind === "gehaeuse") return num(m.he, 1, 60) && num(m.w, FRONT, 2000) && num(m.d, 50, 3000) && num(m.pad, 0, 500) && num(m.use, 50, 3000) && ["keine", "optional", "serie"].includes(m.rear) && typeof m.free === "boolean";
  if (m?.kind === "gdtf") return typeof m.name === "string" && typeof m.file === "string";
  return m?.kind === "datei" && typeof m.name === "string" && typeof m.file === "string" && vec(m.size, 0, 1e6) && vec(m.box?.min, -1e6, 1e6) && vec(m.box?.max, -1e6, 1e6);
}

const mm = (x: number) => Math.round(x * 10) / 10;
/** Ausdehnung eines Gehäuses um die Mitte seiner Öffnung: Die Öffnung sitzt mittig, vor der Schiene bleibt etwa die Hälfte der restlichen Tiefe */
export function caseBox(w: number, h: number, d: number, he: number, use: number): { min: Vec3; max: Vec3 } {
  const y = (h - he * HE) / 2, front = Math.max(0, (d - use) / 2);
  return { min: [-w / 2, mm(-y), mm(front - d)], max: [w / 2, mm(he * HE + y), mm(front)] };
}

/** Baut das Teil aus seinen Angaben. Name, Ebene und Gewicht bleiben, wie sie sind */
export function build(p: Pick<Part, "id" | "name" | "layer" | "weightKg"> & Partial<Part>, make: Make): Part {
  if (make.kind === "gdtf") return { size: [1, 1, 1], docks: [], rails: [], origin: "center", source: "eigen", ...p, make };   // alles andere steht in der Datei
  if (make.kind === "gehaeuse") return { ...build(p, { kind: "kasten", size: [make.w, mm(make.he * HE + 2 * make.pad), make.d] }), make, box: caseBox(make.w, make.he * HE + 2 * make.pad, make.d, make.he, make.use), bay: { he: make.he, use: make.use, rear: make.rear, ...(make.free ? { free: true as const } : {}) } };
  const size: Vec3 = make.kind === "blende" ? [FRONT, Math.round(make.he * HE * 100) / 100, make.thick] : make.size;
  return {
    id: p.id, name: p.name, layer: p.layer, size, ...(p.weightKg ? { weightKg: p.weightKg } : {}), docks: [], rails: [], origin: "bottom", make, source: "eigen",
    ...(make.kind === "datei" ? { model: { own: make.file }, box: make.box } : {}),
  };
}

/** Neue Komponente als eigenes Dokument mit genau einem Teil */
export function component(name: string, kind: Kind, layer: Layer, make: Make): Plan {
  const id = crypto.randomUUID(), part = build({ id: `eigen_${id}`, name, layer }, make);
  return {
    format: "stagecraft-vision", version: 1, id, name, updated: new Date().toISOString(), level: "komponente", kind,
    room: { width: 2000, depth: 2000, height: 2000 }, items: [{ id: crypto.randomUUID(), part: part.id, pos: [0, 0, 0], rot: [0, 0, 0, 1] }], parts: { [part.id]: part },
  };
}
export const partOf = (c: Plan): Part => c.parts[c.items[0].part];

/** Platz für einen neuen Ausschnitt: die erste freie Stelle von links, auf halber Höhe */
export function freeSpot(m: Extract<Make, { kind: "blende" }>, c: Omit<Cutout, "x" | "y">): [number, number] {
  const y = Math.round(m.he * HE * 5) / 10;
  const [w] = room({ ...c, x: 0, y });
  for (let x = Math.ceil(EAR + w / 2 + 6); x <= FRONT - EAR - w / 2; x++) if (!m.cutouts.some((o) => overlap({ ...c, x: x - 2, y }, o) || overlap({ ...c, x: x + 2, y }, o))) return [x, y];
  return [FRONT / 2, y];
}
function overlap(a: Cutout, b: Cutout): boolean {
  const [aw, ah] = room(a), [bw, bh] = room(b), dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
  if (a.type === "rund" && b.type === "rund") return Math.hypot(dx, dy) < (aw + bw) / 2 - 0.01;
  return dx < (aw + bw) / 2 - 0.01 && dy < (ah + bh) / 2 - 0.01;
}
/** Verteilt alle Ausschnitte in ihrer Reihenfolge von links mit gleichen Abständen */
export function spread(m: Extract<Make, { kind: "blende" }>): Cutout[] {
  const list = [...m.cutouts].sort((a, b) => a.x - b.x), n = list.length, step = (FRONT - 2 * EAR) / Math.max(1, n);
  const at = new Map(list.map((c, i) => [c.id, Math.round((EAR + step * (i + 0.5)) * 10) / 10]));
  return m.cutouts.map((c) => ({ ...c, x: at.get(c.id)! }));
}
/** Was an der Blende nicht passt, in Worten, mit den betroffenen Elementen. `size` misst einen Text */
export function issues(m: Make, size: (t: Text) => [number, number] = roughSize): { text: string; ids: string[] }[] {
  if (m.kind !== "blende") return [];
  const out: { text: string; ids: string[] }[] = [], H = m.he * HE, name = (c: Cutout) => c.label || (c.name ? `${c.name} (${m.cutouts.indexOf(c) + 1})` : `Ausschnitt ${m.cutouts.indexOf(c) + 1}`);
  m.cutouts.forEach((c, i) => {
    const [w, h] = room(c);
    if (c.x - w / 2 < EAR || c.x + w / 2 > FRONT - EAR || c.y - h / 2 < 1.5 || c.y + h / 2 > H - 1.5) out.push({ text: `„${name(c)}“ ragt über den nutzbaren Bereich der Blende${h > H - 3 ? `, dafür braucht sie mindestens ${Math.ceil((h + 3) / HE)} HE` : ""}.`, ids: [c.id] });
    for (const o of m.cutouts.slice(i + 1)) if (overlap(c, o)) out.push({ text: `„${name(c)}“ und „${name(o)}“ überlappen.`, ids: [c.id, o.id] });
  });
  for (const t of m.texts ?? []) {
    if (!t.s.trim()) continue; const [w, h] = size(t), title = `Der Text „${t.s.split("\n")[0]}“`;
    if (t.x - w / 2 < EAR || t.x + w / 2 > FRONT - EAR || t.y - h / 2 < 1 || t.y + h / 2 > H - 1) out.push({ text: `${title} ragt über den nutzbaren Bereich der Blende.`, ids: [t.id] });
    const c = m.cutouts.find((o) => { const [ow, oh] = room(o); return Math.abs(o.x - t.x) < (w + ow) / 2 - 0.01 && Math.abs(o.y - t.y) < (h + oh) / 2 - 0.01; }); if (c) out.push({ text: `${title} liegt unter „${name(c)}“.`, ids: [t.id, c.id] });
  }
  return out;
}
/** Ausschnitte und Texte mit Mitte und Größe */
export const boxes = (m: Extract<Make, { kind: "blende" }>, size: (t: Text) => [number, number] = roughSize): Map<string, Box> => new Map([
  ...m.cutouts.map((c): [string, Box] => { const [w, h] = room(c); return [c.id, { x: c.x, y: c.y, w, h }]; }),
  ...(m.texts ?? []).map((t): [string, Box] => { const [w, h] = size(t); return [t.id, { x: t.x, y: t.y, w: Math.max(4, w), h }]; }),
]);

/** Prüft eine GLB-Datei. Sie muss alles selbst enthalten: Verweise nach außen würden beim Öffnen eines fremden Plans Daten nachladen */
export function checkGlb(b: ArrayBuffer): void {
  const v = new DataView(b), bad = new Error("Die Datei ist kein lesbares 3D-Modell im Format GLB.");
  if (b.byteLength < 20 || v.getUint32(0, true) !== 0x46546c67 || v.getUint32(4, true) !== 2 || v.getUint32(16, true) !== 0x4e4f534a) throw bad;
  let g: { buffers?: { uri?: unknown }[]; images?: { uri?: unknown }[] };
  try { g = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, v.getUint32(12, true)))); } catch { throw bad; }
  if ([...(g.buffers ?? []), ...(g.images ?? [])].some((x) => x.uri !== undefined && !(typeof x.uri === "string" && x.uri.startsWith("data:")))) throw new Error("Die 3D-Datei verweist auf weitere Dateien. Bitte als eine GLB-Datei mit allem darin exportieren.");
}

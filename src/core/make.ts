// Eigene Komponenten: aus wenigen Angaben entsteht ein Teil. Ohne Browser nutzbar.
import type { Bay, Kind, Layer, Part, Plan, Vec3 } from "./plan.ts";
import { FRONT, HE } from "./rack.ts";

export { FRONT, HE };
/** Seitlicher Rand für die Rackschienen, hier darf kein Ausschnitt liegen */
export const EAR = 17;
/** Ausschnitt einer Rackblende. x und y sind die Mitte ab der linken oberen Ecke der Front, wie im Steckerfeld-Editor der Rack-Manufaktur */
export interface Cutout { id: string; type: "d" | "rund" | "eckig"; x: number; y: number; w: number; h: number; label: string }
export type Make =
  | { kind: "blende"; he: number; thick: number; cutouts: Cutout[] }
  | { kind: "kasten"; size: Vec3 }
  /** Rackgehäuse: Außenbreite und -tiefe, Rand über und unter der Öffnung, nutzbare Tiefe */
  | { kind: "gehaeuse"; he: number; w: number; d: number; pad: number; use: number; rear: Bay["rear"]; free: boolean }
  | { kind: "datei"; name: string; size: Vec3; box: { min: Vec3; max: Vec3 }; file: string };

/** Einbaumaß der D-Form: Flansch 26 × 31 mm, Loch 24 mm, zwei Schrauben schräg gegenüber */
export const D = { w: 26, h: 31, hole: 24, screw: 3.2, dx: 9.5, dy: 12 };
/** Platz, den ein Ausschnitt auf der Blende braucht */
export const room = (c: Cutout): [number, number] => (c.type === "d" ? [D.w, D.h] : c.type === "rund" ? [c.w, c.w] : [c.w, c.h]);

const num = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const vec = (v: unknown, min: number, max: number) => Array.isArray(v) && v.length === 3 && v.every((x) => num(x, min, max));
export function validMake(m: Make): boolean {
  if (m?.kind === "blende") return num(m.he, 0.5, 20) && num(m.thick, 0.5, 20) && Array.isArray(m.cutouts) && m.cutouts.length <= 500
    && m.cutouts.every((c) => typeof c?.id === "string" && typeof c.label === "string" && ["d", "rund", "eckig"].includes(c.type) && num(c.x, -1000, 1000) && num(c.y, -1000, 1000) && num(c.w, 0.5, 1000) && num(c.h, 0.5, 1000));
  if (m?.kind === "kasten") return vec(m.size, 1, 50000);
  if (m?.kind === "gehaeuse") return num(m.he, 1, 60) && num(m.w, FRONT, 2000) && num(m.d, 50, 3000) && num(m.pad, 0, 500) && num(m.use, 50, 3000) && ["keine", "optional", "serie"].includes(m.rear) && typeof m.free === "boolean";
  return m?.kind === "datei" && typeof m.name === "string" && typeof m.file === "string" && vec(m.size, 0, 1e6) && vec(m.box?.min, -1e6, 1e6) && vec(m.box?.max, -1e6, 1e6);
}

const mm = (x: number) => Math.round(x * 10) / 10;
/** Ausdehnung eines Gehäuses um die Mitte seiner Öffnung: Die Öffnung sitzt mittig, vor der Schiene bleibt etwa die Hälfte der restlichen Tiefe */
export function caseBox(w: number, h: number, d: number, he: number, use: number): { min: Vec3; max: Vec3 } {
  const y = (h - he * HE) / 2, front = Math.max(0, (d - use) / 2);
  return { min: [-w / 2, mm(-y), mm(front - d)], max: [w / 2, mm(he * HE + y), mm(front)] };
}

/** Baut das Teil aus seinen Angaben. Name, Ebene und Gewicht bleiben, wie sie sind */
export function build(p: Pick<Part, "id" | "name" | "layer" | "weightKg">, make: Make): Part {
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
/** Was an der Blende nicht passt, in Worten */
export function problems(m: Make): string[] {
  if (m.kind !== "blende") return [];
  const out: string[] = [], H = m.he * HE, name = (c: Cutout) => c.label || `Ausschnitt ${m.cutouts.indexOf(c) + 1}`;
  m.cutouts.forEach((c, i) => {
    const [w, h] = room(c);
    if (c.x - w / 2 < EAR || c.x + w / 2 > FRONT - EAR || c.y - h / 2 < 1.5 || c.y + h / 2 > H - 1.5) out.push(`„${name(c)}“ ragt über den nutzbaren Bereich der Blende.`);
    for (const o of m.cutouts.slice(i + 1)) if (overlap(c, o)) out.push(`„${name(c)}“ und „${name(o)}“ überlappen.`);
  });
  return out;
}

/** Prüft eine GLB-Datei. Sie muss alles selbst enthalten: Verweise nach außen würden beim Öffnen eines fremden Plans Daten nachladen */
export function checkGlb(b: ArrayBuffer): void {
  const v = new DataView(b), bad = new Error("Die Datei ist kein lesbares 3D-Modell im Format GLB.");
  if (b.byteLength < 20 || v.getUint32(0, true) !== 0x46546c67 || v.getUint32(4, true) !== 2 || v.getUint32(16, true) !== 0x4e4f534a) throw bad;
  let g: { buffers?: { uri?: unknown }[]; images?: { uri?: unknown }[] };
  try { g = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, v.getUint32(12, true)))); } catch { throw bad; }
  if ([...(g.buffers ?? []), ...(g.images ?? [])].some((x) => x.uri !== undefined && !(typeof x.uri === "string" && x.uri.startsWith("data:")))) throw new Error("Die 3D-Datei verweist auf weitere Dateien. Bitte als eine GLB-Datei mit allem darin exportieren.");
}

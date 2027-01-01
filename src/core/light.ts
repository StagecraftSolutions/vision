// Lampen: was ein Modell kann (Optics) und wie eine Lampe im Plan eingestellt ist (Light). Ohne Browser nutzbar.
import { Quaternion, Vector3 } from "three";
import type { Head, Item, Part, Plan, Vec3 } from "./plan.ts";

/** Fähigkeiten eines Modells. Nur was hier steht, bietet die Oberfläche an. */
export interface Optics {
  /** Lichtstrom in Lumen. Zwei Werte: beim kleinsten und beim größten Zoom */
  lm: number | [number, number];
  /** Kleinster und größter Öffnungswinkel in Grad */
  zoom: [number, number];
  /** Scharf abbildende Optik (Spot) oder weicher Rand (Wash, Stufenlinse, Blinder) */
  edge: "hart" | "weich";
  /** Schwenken und Neigen, jeweils in beide Richtungen, in Grad */
  pan: number; tilt: number;
  /** Untere Grenze der Neigung, wenn sie nicht `-tilt` ist */
  low?: number;
  /** Grenzen von Pan, wenn sie nicht gleich weit in beide Richtungen gehen */
  turn?: [number, number];
  /** Pan und Tilt ohne Einstellung, wenn nicht 0 */
  rest?: [number, number];
  /** Motive aus der Datei des Geräts je Goborad: Name und Bild (src/app/gobos.ts) */
  images?: [[string, string][], [string, string][]];
  mix?: boolean; wheel?: boolean; gobos?: boolean; statics?: boolean; prism?: boolean; iris?: boolean; frost?: boolean; strobe?: boolean;
  /** Farbtemperatur in Kelvin */
  cct?: [number, number];
  /** Glühlicht: wird beim Dimmen wärmer */
  tungsten?: boolean;
  /** Farbrad ab dem ersten Platz nach „offen“: Name und ungefähre Farbe. Ohne Angabe gilt WHEEL */
  colors?: [string, string][];
  /** Anzahl der Motive im ersten und zweiten Goborad, höchstens so viele wie GOBOS und STATICS */
  motifs?: [number, number];
  /** Eigenes Weiß der Lampe in Kelvin, wenn sie keine Farben mischt */
  kelvin?: number;
  doors?: Doors;
}
/** Torblenden vor der Linse, mm: Radius der Linse, Abstand der Scharniere von der Strahlmitte und je Flügel Abstand zur Linse und Länge */
export interface Doors { r: number; offset: number; leaves: Record<Side, { gap: number; length: number }> }
export type Side = "oben" | "unten" | "links" | "rechts";
/** Links und rechts in Lichtrichtung gesehen */
export const SIDES: Side[] = ["oben", "unten", "links", "rechts"];
export const DOOR = { oben: "doorUp", unten: "doorDown", links: "doorLeft", rechts: "doorRight" } as const;
/** Ganz aufgeklappt, in Grad */
export const OPEN = 135;
/** Einstellung einer Lampe. Alles ist freiwillig, ohne Angabe gilt: volle Helligkeit, kein Effekt. */
export interface Light {
  /** 0 bis 100 % */
  dim?: number;
  /** Blitze je Sekunde, 0 = Dauerlicht */
  strobe?: number;
  /** Feste Kopfstellung in Grad. Hat `item.aim` einen Zielpunkt, zählt der */
  pan?: number; tilt?: number;
  /** Öffnungswinkel in Grad */
  zoom?: number;
  /** 0 bis 100 %: 100 = scharf, Iris 100 = offen */
  focus?: number; iris?: number; frost?: number;
  kelvin?: number;
  /** Platz im Farbrad und in den Goborädern, 0 = offen */
  wheel?: number; gobo?: number; gobo2?: number;
  /** Lage in Grad und Drehung in Grad je Sekunde */
  goboTurn?: number; goboSpin?: number;
  /** 0 = ohne, 1 = rund, 2 = linear */
  prism?: number; prismTurn?: number; prismSpin?: number;
  /** Torblenden in Grad: 0 = zu, 90 = parallel zum Strahl. `doorTurn` dreht den Rahmen, in Lichtrichtung gesehen im Uhrzeigersinn */
  doorUp?: number; doorDown?: number; doorLeft?: number; doorRight?: number; doorTurn?: number;
}
/** Bild der Live-Ansicht */
export interface Look { haze: number; ambient: number; exposure: number; motion: boolean }
export const LOOK: Look = { haze: 45, ambient: 4, exposure: 0, motion: true };

/** Eigene Muster, keine Herstellermotive. Reihenfolge = Platz im Rad. Zeichnung: src/app/gobos.ts */
export const GOBOS = ["Punktkranz", "Strahlen", "Blätter", "Dreiecke", "Spirale", "Ringe", "Gitter", "Scherben"];
export const STATICS = ["Punktfeld", "Streifen", "Wellen", "Stern", "Kreuz", "Pflaster", "Fenster", "Wolken", "Äste", "Schmaler Strahl", "Zacken"];
/** Farbrad: übliche Farben, keine Messwerte */
export const WHEEL: [string, string][] = [["Rot", "#ff1408"], ["Blau", "#0a22ff"], ["Grün", "#0cff2a"], ["Gelb", "#ffe000"], ["Magenta", "#ff10b0"], ["Cyan", "#00d8ff"], ["Orange", "#ff6a00"], ["Warmweiß", "#ffc98a"]];
export const PRISMS = ["ohne", "rund, 3-fach", "linear, 4-fach"];

const KNOWN: Record<string, Optics> = {
  // Hersteller: 13.000 lm, Zoom 5–50°, CMY, Farbrad mit 8 Farben, Goboräder mit 8 drehbaren und 11 festen Motiven, Prismen. Pan/Tilt angenommen
  form_azor_s2: { lm: 13000, zoom: [5, 50], edge: "hart", pan: 270, tilt: 135, mix: true, wheel: true, gobos: true, statics: true, prism: true, strobe: true },
  // Hersteller: 15–50°, 2.800–10.000 K, RGBW, Neigung ± 90°. Lichtstrom angenommen
  form_arri_l7c: { lm: 9000, zoom: [15, 50], edge: "weich", pan: 180, tilt: 90, mix: true, cct: [2800, 10000] },
  // Alles Weitere angenommen
  form_mac_aura: { lm: 6000, zoom: [11, 58], edge: "weich", pan: 270, tilt: 116, mix: true, cct: [2500, 10000], strobe: true },
  form_wash: { lm: 8000, zoom: [10, 60], edge: "weich", pan: 270, tilt: 115, mix: true, cct: [2500, 10000], strobe: true },
  form_spot: { lm: 10000, zoom: [8, 40], edge: "hart", pan: 270, tilt: 130, mix: true, wheel: true, gobos: true, statics: true, prism: true, iris: true, frost: true, strobe: true },
  form_blinder: { lm: 40000, zoom: [60, 60], edge: "weich", pan: 180, tilt: 120, tungsten: true },
};
/** Fähigkeiten eines Teils. Unbekannte Lampen bekommen Dimmer, Farbe und ihren festen Winkel. */
export function optics(p: Part): Optics | null {
  if (!p.beam) return null;
  return p.optics ?? KNOWN[p.id] ?? { lm: 6000, zoom: [p.beam, p.beam], edge: "weich", pan: 180, tilt: 90, mix: true };
}

const split = new WeakMap<Part, Part[]>();
/** Jeder Kopf eines Geräts als eigene Lampe: eigene Gelenke und Grenzen, der Lichtstrom verteilt sich. Bei einem Kopf das Teil selbst */
export function headsOf(p: Part): Part[] {
  const g = p.rig, o = optics(p); if (!g?.more?.length || !o) return [p]; const old = split.get(p); if (old) return old;
  const n = g.more.length + 1, lm = (typeof o.lm === "number" ? o.lm / n : o.lm.map((x) => x / n)) as Optics["lm"], out = [p, ...g.more].map((h, k): Part => k ? { ...p, rig: h as Head, optics: { ...o, lm, pan: Math.max(-(h as Head).pan.min, (h as Head).pan.max), turn: [(h as Head).pan.min, (h as Head).pan.max], tilt: 90 - (h as Head).tilt.min, low: 90 - (h as Head).tilt.max, rest: (h as Head).rest } } : { ...p, optics: { ...o, lm } });
  split.set(p, out); return out;
}
/** Plätze im Farbrad ohne „offen“ */
export const wheelOf = (o: Optics) => o.colors ?? WHEEL;
export const lowest = (o: Optics) => o.low ?? -o.tilt;
export const swing = (o: Optics): [number, number] => o.turn ?? [-o.pan, o.pan];
/** Motive im Goborad ohne „offen“: Name, und das Bild aus der Datei des Geräts, falls es eines gibt */
export const motifs = (o: Optics, k: 0 | 1): [string, string?][] => o.images?.[k] ?? [GOBOS, STATICS][k].slice(0, o.motifs?.[k]).map((n) => [n]);
export const DEFAULT_COLOR = "#ffe2a6";
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Einstellung mit allen Werten, auf das Modell begrenzt */
export function settings(i: Pick<Item, "light">, p: Part): Required<Light> {
  const o = optics(p)!, l = i.light ?? {}, door = (v?: number) => (o.doors ? clamp(v ?? OPEN, 0, 180) : OPEN);
  return {
    dim: clamp(l.dim ?? 100, 0, 100), strobe: o.strobe ? clamp(l.strobe ?? 0, 0, 10) : 0,
    pan: clamp(l.pan ?? o.rest?.[0] ?? 0, ...swing(o)), tilt: clamp(l.tilt ?? o.rest?.[1] ?? 0, lowest(o), o.tilt), zoom: clamp(l.zoom ?? p.beam!, ...o.zoom),
    focus: o.gobos ? clamp(l.focus ?? 100, 0, 100) : 100, iris: o.iris ? clamp(l.iris ?? 100, 5, 100) : 100, frost: o.frost ? clamp(l.frost ?? 0, 0, 100) : 0,
    kelvin: o.cct ? (l.kelvin ? clamp(l.kelvin, ...o.cct) : 0) : 0,
    wheel: o.wheel ? clamp(l.wheel ?? 0, 0, wheelOf(o).length) : 0, gobo: o.gobos ? clamp(l.gobo ?? 0, 0, motifs(o, 0).length) : 0, gobo2: o.statics ? clamp(l.gobo2 ?? 0, 0, motifs(o, 1).length) : 0,
    goboTurn: l.goboTurn ?? 0, goboSpin: clamp(l.goboSpin ?? 0, -180, 180), prism: o.prism ? clamp(l.prism ?? 0, 0, 2) : 0, prismTurn: l.prismTurn ?? 0, prismSpin: clamp(l.prismSpin ?? 0, -180, 180),
    doorUp: door(l.doorUp), doorDown: door(l.doorDown), doorLeft: door(l.doorLeft), doorRight: door(l.doorRight), doorTurn: o.doors ? clamp(l.doorTurn ?? 0, -180, 180) : 0,
  };
}

/** Was die Torblenden übrig lassen. Alle Werte sind Steigungen, also Abstand von der Strahlmitte je Weg */
export interface Cut {
  /** Halber Öffnungswinkel der Linse */
  core: number;
  /** Je Flügel (Reihenfolge SIDES): wo das Licht halb abgeschattet ist und wie breit der weiche Rand nach jeder Seite ist */
  at: number[]; soft: number[];
  /** Drehung des Rahmens in Bogenmaß */
  turn: number;
  /** Abstand vom gedachten Ursprung des Strahls bis zur Spitze des längsten Flügels, mm */
  reach: number;
}
/** Der Strahl kommt gedanklich aus einem Punkt hinter der Linse. Ein Flügel lässt durch, was an seiner Spitze und am Scharnier vorbeikommt */
export function cut(i: Pick<Item, "light">, p: Part): Cut | null {
  const d = optics(p)?.doors; if (!d) return null;
  const s = settings(i, p), rad = Math.PI / 180, core = Math.tan((s.zoom / 2) * rad), back = d.r / core, at: number[] = [], soft: number[] = []; let reach = 0;
  for (const side of SIDES) {
    const { gap, length } = d.leaves[side], a = s[DOOR[side]] * rad, tip = back + gap + length * Math.sin(a), x = (d.offset - length * Math.cos(a)) / tip;
    // Die Lichtquelle ist kein Punkt, daher ein weicher Rand: angenommen ein Fünftel der Linse
    at.push(Math.min(x, d.offset / (back + gap))); soft.push((d.r * 0.2) / tip); reach = Math.max(reach, tip);
  }
  return { core, at, soft, turn: s.doorTurn * rad, reach };
}
/** Richtung „nach oben“ und „nach rechts“ des Blendenrahmens, x nach rechts und y nach oben in Lichtrichtung gesehen */
const axes = (c: Cut) => [[Math.sin(c.turn), Math.cos(c.turn)], [Math.cos(c.turn), -Math.sin(c.turn)]];
/** Umriss des Lichts in Steigungen, x nach rechts und y nach oben in Lichtrichtung gesehen. Leer, wenn nichts durchkommt */
export function outline(c: Cut, n = 48): [number, number][] {
  let poly = Array.from({ length: n }, (_, k) => [c.core * Math.cos((k / n) * 2 * Math.PI), c.core * Math.sin((k / n) * 2 * Math.PI)] as [number, number]);
  const [u, r] = axes(c);
  [u, u.map((x) => -x), r.map((x) => -x), r].forEach((a, k) => {
    const over = (q: number[]) => q[0] * a[0] + q[1] * a[1] - c.at[k];
    poly = poly.flatMap((q, j) => { const b = poly[(j + 1) % poly.length], x = over(q), y = over(b), mid = [q[0] + ((b[0] - q[0]) * x) / (x - y), q[1] + ((b[1] - q[1]) * x) / (x - y)] as [number, number]; return [...(x <= 0 ? [q] : []), ...(x * y < 0 ? [mid] : [])]; });
  });
  return poly.length > 2 ? poly : [];
}
/** Anteil des Lichts, der durchkommt, und seine Mitte in Steigungen */
export function passed(c: Cut, n = 24): { share: number; x: number; y: number } {
  const [u, r] = axes(c); let all = 0, sum = 0, sx = 0, sy = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = ((i + 0.5) / n) * 2 - 1, y = ((j + 0.5) / n) * 2 - 1, w = Math.exp(-1.9 * (x * x + y * y)); if (x * x + y * y > 1) continue;
    const v = (x * u[0] + y * u[1]) * c.core, h = (x * r[0] + y * r[1]) * c.core, k = [v, -v, -h, h].reduce((q, z, m) => q * clamp((c.at[m] + c.soft[m] - z) / (2 * c.soft[m]), 0, 1), w); all += w; sum += k; sx += k * x; sy += k * y;
  }
  return { share: sum / all, x: sum ? (sx / sum) * c.core : 0, y: sum ? (sy / sum) * c.core : 0 };
}
/** Öffnungswinkel in Grad, quer und längs zum Blendenrahmen */
export function spread(c: Cut): { wide: number; high: number } {
  const half = c.at.map((x) => (Math.atan(Math.min(x, c.core)) * 180) / Math.PI);
  return { wide: Math.max(0, half[2] + half[3]), high: Math.max(0, half[0] + half[1]) };
}

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hex = (s: string): Vec3 => [1, 3, 5].map((k) => linear(parseInt(s.slice(k, k + 2), 16) / 255)) as Vec3;
/** Farbe einer Temperatur, linear, hellster Kanal 1 (Näherung nach Tanner Helland) */
export function kelvin(k: number): Vec3 {
  const t = k / 100, c = [
    t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332, t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755, t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04,
  ].map((x) => linear(clamp(x, 0, 255) / 255)), m = Math.max(...c);
  return c.map((x) => x / m) as Vec3;
}
/** Weißes Licht, wie eine auf 4.500 K eingestellte Kamera es sieht: Glühlicht warm, aber nicht orange. Gedimmt sinkt die Temperatur */
function glow(full: number, dim: number): Vec3 { const a = kelvin(full * (0.6 + 0.4 * (dim / 100) ** 0.5)), w = kelvin(4500), c = a.map((x, k) => x / w[k]), m = Math.max(...c); return c.map((x) => x / m) as Vec3; }
/** Lichtstrom beim eingestellten Zoom */
export function lumens(o: Optics, zoom: number): number { if (typeof o.lm === "number") return o.lm; const [a, b] = o.lm, [lo, hi] = o.zoom; return hi > lo ? a + (b - a) * clamp((zoom - lo) / (hi - lo), 0, 1) : b; }
/** Lichtfarbe aus Mischung, Farbrad und Temperatur, linear 0 bis 1 */
export function colour(i: Pick<Item, "light" | "color">, p: Part): Vec3 {
  const o = optics(p)!, s = settings(i, p), out = hex(o.mix ? i.color ?? DEFAULT_COLOR : "#ffffff");
  for (const c of [s.wheel ? hex(wheelOf(o)[s.wheel - 1][1]) : null, s.kelvin ? kelvin(s.kelvin) : null, o.tungsten && o.kelvin ? glow(o.kelvin, s.dim) : o.tungsten ? kelvin(1900 + 1300 * (s.dim / 100) ** 0.5) : !o.mix && o.kelvin ? glow(Math.min(o.kelvin, 7500), 100) : null]) if (c) out.forEach((x, k) => { out[k] = x * c[k]; });
  return out;
}

/** Kopfstellung in Grad. `head` = Drehpunkt des Kopfs im Raum. Tilt 0 zeigt vom Haken weg, Pan 0 und Tilt > 0 nach vorn. */
export function panTilt(i: Pick<Item, "aim" | "light" | "rot">, p: Part, head: Vector3): { pan: number; tilt: number } {
  const o = optics(p)!, s = settings(i, p);
  if (!i.aim) return { pan: s.pan, tilt: s.tilt };
  const d = new Vector3(...i.aim).sub(head);
  if (d.lengthSq() < 1) return { pan: 0, tilt: 0 };
  d.normalize().applyQuaternion(new Quaternion(...i.rot).invert());
  const flat = Math.hypot(d.x, d.z) < 1e-4;
  return { pan: flat ? 0 : clamp((Math.atan2(d.x, d.z) * 180) / Math.PI, ...swing(o)), tilt: clamp((Math.acos(clamp(-d.y, -1, 1)) * 180) / Math.PI, Math.max(0, lowest(o)), o.tilt) };
}
/** Strahlrichtung im Raum */
export function direction(pan: number, tilt: number, rot: Item["rot"]): Vector3 {
  const a = (pan * Math.PI) / 180, t = (tilt * Math.PI) / 180;
  return new Vector3(Math.sin(t) * Math.sin(a), -Math.cos(t), Math.sin(t) * Math.cos(a)).applyQuaternion(new Quaternion(...rot));
}

/** Lampen mit laufender Nummer je Modell, in der Reihenfolge des Plans */
export function lamps(items: Item[], parts: Plan["parts"]): { item: Item; part: Part; no: number }[] {
  const n = new Map<string, number>();
  return items.filter((i) => parts[i.part].beam).map((item) => { const no = (n.get(item.part) ?? 0) + 1; n.set(item.part, no); return { item, part: parts[item.part], no }; });
}

const WHOLE = { wheel: 64, gobo: 64, gobo2: 64, prism: PRISMS.length - 1 };
const KEYS = new Set(["dim", "strobe", "pan", "tilt", "zoom", "focus", "iris", "frost", "kelvin", "goboTurn", "goboSpin", "prismTurn", "prismSpin", "doorTurn", ...Object.values(DOOR), ...Object.keys(WHOLE)]);
/** Prüft Angaben aus einer Plandatei */
export const validLight = (l: unknown): l is Light => !!l && typeof l === "object" && !Array.isArray(l) && Object.entries(l).every(([k, v]) => KEYS.has(k) && Number.isFinite(v) && (!(k in WHOLE) || (Number.isInteger(v) && v >= 0 && v <= WHOLE[k as keyof typeof WHOLE])));
export const validLook = (l: Look) => !!l && [l.haze, l.ambient].every((x) => Number.isFinite(x) && x >= 0 && x <= 100) && Number.isFinite(l.exposure) && Math.abs(l.exposure) <= 5 && typeof l.motion === "boolean";

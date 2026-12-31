// Bühneneffekte: Flammen, CO2 und Nebel. Was ein Gerät kann, was eingestellt ist und wie der Strahl läuft. Ohne Browser nutzbar.
import type { Item, Part, Vec3 } from "./plan.ts";

export type EffectKind = "flamme" | "co2" | "nebel";
/** Teil mit Auslass: wo es austritt und wohin */
export interface Emitter { kind: EffectKind; origin: Vec3; axis: Vec3 }
/** Einstellung am Objekt, nur abweichende Werte. `reach` in m, `time` in s, `key` ein Buchstabe */
export interface Shot { reach?: number; time?: number; key?: string }

/**
 * Bewegung des Strahls: Er tritt schnell aus und wird langsamer. Weg nach der Zeit a: reach * (1 - e^(-a / tau)) + drift * a.
 * `rise` ist der Auftrieb quer zum Strahl in m/s, `life` die Zeit in s, nach der nichts mehr zu sehen ist.
 */
export interface Flow { reach: number; tau: number; drift: number; rise: number; life: number }
interface Kind { name: string; group: string; key: string; reach: [number, number, number]; time: [number, number, number]; first: { reach: number; time: number }; label: string; flow: Omit<Flow, "reach"> }
export const EFFECTS: Record<EffectKind, Kind> = {
  flamme: { name: "Flamme", group: "Flammen", key: "b", label: "Flammenhöhe", reach: [1.5, 8, 0.5], time: [0.1, 3, 0.1], first: { reach: 4.5, time: 0.4 }, flow: { tau: 0.32, drift: 1.3, rise: 0.8, life: 1.25 } },
  co2: { name: "CO₂-Stoß", group: "CO₂", key: "c", label: "Reichweite", reach: [2, 10, 0.5], time: [0.2, 5, 0.1], first: { reach: 6, time: 1 }, flow: { tau: 0.36, drift: 0.25, rise: -0.15, life: 3.4 } },
  nebel: { name: "Nebelstoß", group: "Nebel", key: "n", label: "Reichweite", reach: [1.5, 6, 0.5], time: [0.5, 20, 0.5], first: { reach: 3.5, time: 3 }, flow: { tau: 0.9, drift: 0.28, rise: 0.12, life: 14 } },
};
/** Schon vergeben: F Vom Publikum, L Live-Ansicht */
export const KEYS = [..."abcdeghijkmnopqrstuvwxyz"];

export interface Effect { item: Item; part: Part; no: number; kind: EffectKind }
export function effects(items: Item[], parts: Record<string, Part>): Effect[] {
  const n = new Map<string, number>();
  return items.flatMap((item) => { const part = parts[item.part], e = part.effect; if (!e) return []; const no = (n.get(item.part) ?? 0) + 1; n.set(item.part, no); return [{ item, part, no, kind: e.kind }]; });
}
export function shot(item: Pick<Item, "shot">, part: Part): Required<Shot> {
  const k = EFFECTS[part.effect!.kind], s = item.shot ?? {}, fit = (v: number, [a, b]: number[]) => Math.min(b, Math.max(a, v));
  return { reach: fit(s.reach ?? k.first.reach, k.reach), time: fit(s.time ?? k.first.time, k.time), key: s.key ?? k.key };
}
export const flowOf = (item: Pick<Item, "shot">, part: Part): Flow => ({ ...EFFECTS[part.effect!.kind].flow, reach: shot(item, part).reach });
export const travel = (f: Flow, a: number) => f.reach * (1 - Math.exp(-a / f.tau)) + f.drift * a;
/** Umkehrung von `travel`: Wie lange ist das Gas unterwegs, das gerade in der Höhe h steht? Dieselbe Rechnung läuft im Shader */
export function age(f: Flow, h: number): number {
  if (h <= 0) return 0;
  let a = h < f.reach * 0.95 ? -f.tau * Math.log(1 - h / f.reach) : Math.max(3 * f.tau, (h - f.reach) / f.drift);
  for (let i = 0; i < 4; i++) { const e = Math.exp(-a / f.tau); a = Math.max(0, a - (f.reach * (1 - e) + f.drift * a - h) / ((f.reach / f.tau) * e + f.drift)); }
  return a;
}
/** Alles, was dieselbe Taste auslöst, in der Reihenfolge Flammen, CO2, Nebel */
export function triggers(list: Effect[]): { key: string; label: string; ids: string[] }[] {
  const out = new Map<string, Effect[]>(), order = Object.keys(EFFECTS);
  for (const e of [...list].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))) { const k = shot(e.item, e.part).key; out.set(k, [...(out.get(k) ?? []), e]); }
  return [...out].map(([key, es]) => ({ key, ids: es.map((e) => e.item.id), label: [...new Set(es.map((e) => EFFECTS[e.kind].group))].join(" und ") }));
}

/**
 * Auslöser eines Geräts: Taste gedrückt halten hält den Stoß, kurzes Tippen gibt die eingestellte Dauer.
 * `now` ist die Uhr der Live-Ansicht in s.
 */
export class Bursts {
  list: { from: number; to: number }[] = [];
  private held = new Set<string>();
  press(by: string, now: number) {
    const last = this.list.at(-1); if (!this.held.size) { if (last && last.to > now) last.to = Infinity; else this.list.push({ from: now, to: Infinity }); }
    this.held.add(by);
  }
  release(by: string, now: number, time: number) { if (!this.held.delete(by) || this.held.size) return; const last = this.list.at(-1)!; last.to = Math.max(now, last.from + time); }
  /** Vergisst, was nicht mehr zu sehen ist. Wahr, solange noch etwas da ist */
  alive(now: number, life: number) { this.list = this.list.filter((b) => b.to > now - life); return this.list.length > 0; }
  running(now: number) { const b = this.list.at(-1); return !!b && b.to > now; }
  /** Austritt vor `a` Sekunden: 0 bis 1, mit kurzem Anlauf und Auslauf. `front` ist 1 an der Spitze des Stoßes */
  at(now: number, a: number, soft = 0.04): { flow: number; front: number } {
    const t = now - a; let flow = 0, front = 0;
    for (const b of this.list) if (t >= b.from && t <= b.to) { flow = Math.max(flow, Math.min(1, (t - b.from) / soft, (b.to - t) / soft)); front = Math.max(front, Math.exp(-(t - b.from) / (soft * 2.5))); }
    return { flow, front };
  }
}

const vec = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x));
export const validEmitter = (e: Emitter) => !!e && Object.hasOwn(EFFECTS, e.kind) && vec(e.origin) && vec(e.axis) && Math.hypot(...e.axis) > 0.5;
export const validShot = (s: Shot) => !!s && typeof s === "object" && Object.keys(s).every((k) => ["reach", "time", "key"].includes(k)) && [s.reach, s.time].every((x) => x === undefined || (Number.isFinite(x) && x > 0)) && (s.key === undefined || KEYS.includes(s.key));

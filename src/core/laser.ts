// Laser: was ein Gerät kann, was eingestellt ist und welche Strahlen das Muster zu einem Zeitpunkt zeichnet. Ohne Browser nutzbar. Beschreibung: docs/laser.md
import type { Item, Part, Vec3 } from "./plan.ts";

/** Teil mit Laser: Drehpunkt des Gehäuses, Abstand bis zum Austritt (nach vorn, z), größter Ablenkwinkel in Grad von Rand zu Rand */
export interface LaserHead { pivot: Vec3; out: number; angle: number }
/** Einstellung am Objekt, nur abweichende Werte. Winkel in Grad, `tilt` hebt die Mitte an, `turn` dreht das Muster */
export interface Laser { show?: LaserShow; wide?: number; high?: number; rays?: number; turn?: number; tilt?: number; speed?: number; dim?: number; tint?: LaserTint }
export const LASERS = { faecher: "Fächer", strahl: "Einzelstrahl", kegel: "Kegel", gitter: "Gitter", flaeche: "Fläche", welle: "Welle", tunnel: "Tunnel" } as const;
export type LaserShow = keyof typeof LASERS;
/** Farbe: eine, zur Nachbarfarbe am Rand verlaufend oder wandernder Regenbogen */
export const TINTS = { eine: "Eine Farbe", verlauf: "Verlauf", bunt: "Regenbogen" } as const;
export type LaserTint = keyof typeof TINTS;
export const GREEN = "#19ff4a";
/** Muster, die als leuchtendes Blatt im Nebel stehen statt als einzelne Strahlen */
export const SHEETS = new Set<LaserShow>(["flaeche", "welle", "tunnel"]);
export const RANGE = { wide: [0, 90, 1], high: [0, 60, 1], rays: [2, 40, 1], turn: [-90, 90, 1], tilt: [-45, 60, 1], speed: [0, 100, 1], dim: [0, 100, 1] } as const satisfies Record<string, readonly [number, number, number]>;
export const FIRST: Required<Laser> = { show: "faecher", wide: 50, high: 16, rays: 12, turn: 0, tilt: 10, speed: 30, dim: 70, tint: "eine" };
/** So viele Strahlen oder Stützpunkte hat ein Muster höchstens */
export const RAYS = 96;

export function laser(item: Pick<Item, "laser">, part: Part): Required<Laser> {
  const s = { ...FIRST, ...item.laser }, most = part.laser!.angle;
  for (const k of Object.keys(RANGE) as (keyof typeof RANGE)[]) s[k] = Math.min(RANGE[k][1], Math.max(RANGE[k][0], s[k]));
  s.wide = Math.min(s.wide, most); s.high = Math.min(s.high, most); s.rays = Math.round(s.rays); return s;
}
/** Ein Strahl: Ablenkung nach rechts und oben in Grad, `u` Platz im Muster (0 bis 1, für den Farbverlauf), `k` Anteil der Leistung */
export interface Ray { x: number; y: number; u: number; k: number }
/** Muster zur Zeit t in s. Bei Flächen gehören aufeinanderfolgende Punkte zusammen, der Tunnel schließt sich im letzten. Die Leistung teilt sich auf alle Strahlen auf */
export function rays(s: Required<Laser>, t: number): Ray[] {
  const w = s.wide / 2, h = s.high / 2, a = t * (s.speed / 100) * 2.5, out: Ray[] = [], put = (x: number, y: number, u: number, k = 1) => out.push({ x, y, u, k }), TAU = Math.PI * 2;
  const line = (n: number, f: (u: number, c: number) => void) => { for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) : 0.5; f(u, u * 2 - 1); } };
  if (s.show === "strahl") put(w * Math.sin(a), h * Math.sin(a * 1.7), 0.5);
  else if (s.show === "faecher") line(s.rays, (u, c) => put(c * w * (0.8 + 0.2 * Math.cos(a * 0.8)), h * Math.sin(a), u));
  else if (s.show === "kegel") for (let i = 0; i < s.rays; i++) { const u = i / s.rays; put(w * Math.cos(u * TAU + a), h * Math.sin(u * TAU + a), u); }
  else if (s.show === "gitter") { const rows = Math.min(3, s.rays), cols = Math.max(1, Math.floor(s.rays / rows)); for (let r = 0; r < rows; r++) line(cols, (u, c) => put(c * w, rows > 1 ? (r - (rows - 1) / 2) * (s.high / (rows - 1)) : 0, u, 0.15 + 0.85 * (0.5 + 0.5 * Math.sin(u * TAU + r * 2 - a * 2)))); }
  else if (s.show === "tunnel") for (let i = 0; i <= 72; i++) { const u = i / 72, p = u * TAU, r = 1 - 0.12 * (0.5 + 0.5 * Math.sin(p * 4 + a * 2)); put(w * r * Math.cos(p), h * r * Math.sin(p), u); }
  else line(64, (u, c) => put(c * w, s.show === "welle" ? h * Math.sin(c * Math.PI * 1.6 + a * 1.4) : h * Math.sin(a * 0.7), u));
  const sin = Math.sin((s.turn * Math.PI) / 180), cos = Math.cos((s.turn * Math.PI) / 180);
  return out.map((r) => ({ ...r, x: r.x * cos - r.y * sin, y: r.x * sin + r.y * cos, k: r.k / out.length }));
}
const hsv = (h: number): Vec3 => [5, 3, 1].map((n) => { const k = (n + h * 6) % 6; return 1 - Math.max(0, Math.min(1, k, 4 - k)); }) as Vec3;
/** Farbe eines Strahls, lineare Anteile. `own`: gewählte Farbe */
export function tone(s: Required<Laser>, own: Vec3, u: number, t: number): Vec3 {
  if (s.tint === "bunt") return hsv((u * 0.8 + t * (s.speed / 100) * 0.4) % 1);
  if (s.tint === "eine") return own;
  const e = Math.abs(u * 2 - 1); return own.map((v, k) => v * (1 - e) + own[(k + 1) % 3] * e) as Vec3;
}
/** Richtung im Gerät: z nach vorn, y oben. `tilt` hebt die Mitte an */
export function direction(r: Pick<Ray, "x" | "y">, tilt = 0): Vec3 {
  const d = Math.PI / 180, x = Math.tan(r.x * d), y = Math.tan(r.y * d), n = Math.hypot(x, y, 1), c = Math.cos(tilt * d), s = Math.sin(tilt * d); return [x / n, (y * c + s) / n, (c - y * s) / n];
}
/** Austritt im Gerät bei geneigtem Gehäuse */
export const outlet = (l: LaserHead, tilt: number): Vec3 => { const d = (tilt * Math.PI) / 180; return [l.pivot[0], l.pivot[1] + Math.sin(d) * l.out, l.pivot[2] + Math.cos(d) * l.out]; };

const vec = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x));
export const validHead = (l: LaserHead) => !!l && vec(l.pivot) && Number.isFinite(l.out) && l.out >= 0 && Number.isFinite(l.angle) && l.angle > 0 && l.angle <= 120;
export const validLaser = (s: Laser) => !!s && typeof s === "object" && Object.entries(s).every(([k, v]) => k === "show" ? typeof v === "string" && Object.hasOwn(LASERS, v) : k === "tint" ? typeof v === "string" && Object.hasOwn(TINTS, v) : Object.hasOwn(RANGE, k) && Number.isFinite(v));

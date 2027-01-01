// Messen: Abstand frei, lotrecht oder waagerecht und der Winkel über drei Punkte. Beschreibung: docs/bedienung.md
import { Vector3 } from "three";

export type Way = "frei" | "lot" | "waage" | "winkel";
export const WAYS: [Way, string, string][] = [["frei", "Frei", "Kürzester Abstand von Punkt zu Punkt"], ["lot", "Lotrecht", "Nur der Höhenunterschied"], ["waage", "Waagerecht", "Nur der Abstand im Grundriss"], ["winkel", "Winkel", "Erster Schenkel, Scheitel, zweiter Schenkel"]];
/** `lines`: gemessene Strecken, `help`: Hilfslinien dazu, `at`: Platz des Schilds */
export interface Reading { way: Way; value: number; text: string; more: string; lines: [Vector3, Vector3][]; help: [Vector3, Vector3][]; at: Vector3 }

export const need = (way: Way) => (way === "winkel" ? 3 : 2);
const metres = (mm: number) => `${(mm / 1000).toLocaleString("de", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m`;
const degrees = (a: number) => `${a.toLocaleString("de", { maximumFractionDigits: 1 })}°`, half = (a: Vector3, b: Vector3) => a.clone().add(b).multiplyScalar(0.5);

/** Ergebnis, sobald genug verschiedene Punkte da sind */
export function read(way: Way, p: Vector3[]): Reading | null {
  if (p.length < need(way)) return null; const [a, b, c] = p;
  if (way === "winkel") {
    const u = a.clone().sub(b), w = c.clone().sub(b); if (u.length() < 0.5 || w.length() < 0.5) return null;
    const value = (u.angleTo(w) * 180) / Math.PI, r = Math.min(u.length(), w.length()) * 0.3, n = u.clone().cross(w), help: [Vector3, Vector3][] = [];
    if (n.length() > 1e-3) { n.normalize(); const on = (k: number) => u.clone().setLength(r).applyAxisAngle(n, (k / 24) * u.angleTo(w)).add(b); for (let k = 0; k < 24; k++) help.push([on(k), on(k + 1)]); }
    const mid = u.clone().normalize().add(w.clone().normalize()); return { way, value, text: degrees(value), more: `Gegenwinkel ${degrees(180 - value)}`, lines: [[a, b], [b, c]], help, at: mid.length() > 1e-3 ? mid.setLength(r).add(b) : b.clone() };
  }
  const d = b.clone().sub(a), flat = Math.hypot(d.x, d.z), high = Math.abs(d.y); if (d.length() < 0.5) return null;
  if (way === "lot") { const e = new Vector3(a.x, b.y, a.z); return { way, value: high, text: metres(high), more: `waagerecht dazwischen ${metres(flat)}`, lines: [[a, e]], help: flat > 0.5 ? [[e, b]] : [], at: half(a, e) }; }
  if (way === "waage") { const e = new Vector3(b.x, a.y, b.z); return { way, value: flat, text: metres(flat), more: `links/rechts ${metres(Math.abs(d.x))}, vorn/hinten ${metres(Math.abs(d.z))}`, lines: [[a, e]], help: high > 0.5 ? [[e, b]] : [], at: half(a, e) }; }
  return { way, value: d.length(), text: metres(d.length()), more: `waagerecht ${metres(flat)}, Höhe ${metres(high)}, Neigung ${degrees((Math.atan2(high, flat) * 180) / Math.PI)}`, lines: [[a, b]], help: [], at: half(a, b) };
}

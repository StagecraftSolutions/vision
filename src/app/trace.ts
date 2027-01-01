// Im Bild zeigen, woran etwas angeordnet wird: ein Gurt oder Rohr, ein gezeichneter Pfad oder ein Mittelpunkt. Gilt für 3D und alle 2D-Ansichten, die jeweilige Ansicht rechnet nur um
import { Vector3 } from "three";
import { outline, type Line } from "../core/arrange.ts";
import type { Vec3 } from "../core/plan.ts";

/** Stelle im Bild, `z` ordnet nach der Tiefe, kleiner liegt weiter vorn. null: nicht im Bild */
export type Shown = (p: Vector3) => { x: number; y: number; z: number } | null;
export type Found = { line: Line } | { pts: Vec3[]; smooth: boolean; closed: boolean } | { at: Vec3 };
/** Am Handy gibt es kein Escape und kein Enter, dort stehen die Knöpfe in der Leiste */
const keys = matchMedia("(pointer: coarse)").matches ? ["", "Der erste Punkt schließt den Pfad"] : [". Escape bricht ab", "Enter beendet den Pfad, der erste Punkt schließt ihn"];
const ask = { rail: "Gurt oder Rohr antippen", point: "Mitte des Kreises antippen" };
const plain = (v: Vector3) => v.toArray().map((x) => Math.round(x * 100) / 100 + 0) as Vec3;

export class Trace {
  pts: Vector3[] = []; /** Punkt unter dem Zeiger */ at: Vector3 | null = null; over: Line | null = null; /** Der nächste Punkt schließt den Pfad */ shut = false; smooth = false;
  readonly kind: "rail" | "path" | "point"; readonly lines: Line[]; /** Mitte der Auswahl. Was die Ansicht nicht zeigt, kommt von hier: von vorn die Tiefe, von oben die Höhe */ readonly base: Vector3;
  private on: { hint(t: string): void; changed(): void; done(f: Found): void };
  constructor(kind: Trace["kind"], lines: Line[], base: Vector3, on: Trace["on"]) { this.kind = kind; this.lines = lines; this.base = base; this.on = on; }
  text(): string { return this.kind !== "path" ? `${ask[this.kind]}${keys[0]}` : this.pts.length < 2 ? `${this.pts.length ? "Nächsten" : "Ersten"} Punkt des Pfads antippen` : `Nächsten Punkt antippen. ${keys[1]}`; }
  /** Zeiger an der Stelle x, y im Bild. `free` liefert die Stelle im Raum */
  move(see: Shown, x: number, y: number, reach: number, free: () => { at: Vector3; name: string } | null) {
    if (this.kind === "rail") { this.over = this.find(see, x, y, reach); this.on.hint(this.over ? `${this.over.name}, ${metres(new Vector3(...this.over.pts[0]).distanceTo(new Vector3(...this.over.pts[1])))}` : this.text()); return; }
    const first = this.pts.length > 2 ? see(this.pts[0]) : null; this.shut = !!first && Math.hypot(first.x - x, first.y - y) < reach; const f = this.shut ? null : free(); this.at = this.shut ? this.pts[0].clone() : f?.at ?? null; const last = this.pts.at(-1);
    this.on.hint(this.shut ? "Hier schließt sich der Pfad" : last && this.at ? `${metres(last.distanceTo(this.at))} bis hier. ${this.text()}` : f ? `${f.name}. ${this.text()}` : this.text());
  }
  private find(see: Shown, x: number, y: number, reach: number): Line | null {
    let best: { l: Line; d: number; z: number } | null = null;
    for (const l of this.lines) {
      const a = new Vector3(...l.pts[0]), b = new Vector3(...l.pts[1]); let from = see(a);
      for (let k = 1; k <= 12; k++) {
        const to = see(a.clone().lerp(b, k / 12)); if (from && to) { const dx = to.x - from.x, dy = to.y - from.y, t = Math.max(0, Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(from.x + dx * t - x, from.y + dy * t - y), z = from.z + (to.z - from.z) * t;
          // Liegen zwei Gurte im Bild übereinander, zählt der vordere
          if (d < reach && (!best || d < best.d - 3 || (d < best.d + 3 && z < best.z))) best = { l, d, z }; } from = to;
      }
    }
    return best?.l ?? null;
  }
  /** Antippen an der Stelle des letzten `move` */
  click() {
    if (this.kind === "rail") { if (this.over) this.on.done({ line: this.over }); return; }
    if (this.shut) { this.finish(true); return; } if (!this.at) return; if (this.kind === "point") { this.on.done({ at: plain(this.at) }); return; }
    if (this.pts.length && this.pts.at(-1)!.distanceTo(this.at) < 1) return; this.pts.push(this.at.clone()); this.at = null; this.on.hint(this.text()); this.on.changed();
  }
  get ready() { return this.pts.length > 1; }
  finish(closed = false) { if (this.ready) this.on.done({ pts: this.pts.map(plain), smooth: this.smooth, closed }); }
  /** Nimmt den letzten Punkt weg. Ergebnis: ob es einen gab */
  back(): boolean { if (!this.pts.length) return false; this.pts.pop(); this.at = null; this.shut = false; this.on.hint(this.text()); this.on.changed(); return true; }
  /** Der Pfad, wie er gerade wäre, samt Zeiger */
  way(): Vector3[] { const p = [...this.pts, ...(this.at && !this.shut ? [this.at] : [])].map((x) => x.toArray() as Vec3); return p.length < 2 ? [] : outline({ pts: p, smooth: this.smooth || undefined, closed: this.shut || undefined }); }
}
const metres = (mm: number) => `${(mm / 1000).toLocaleString("de", { maximumFractionDigits: 2 })} m`;

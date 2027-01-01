// Im Bild zeigen, woran etwas angeordnet wird: ein Gurt oder Rohr, ein gezeichneter Pfad oder ein Mittelpunkt. Gilt für 3D und alle 2D-Ansichten, die jeweilige Ansicht rechnet nur um
import { Vector3 } from "three";
import { arc3, joined, outline, ringPath, type Line } from "../core/arrange.ts";
import { metres, type Reading } from "../core/grips.ts";
import type { Course } from "../core/groups.ts";
import type { Vec3 } from "../core/plan.ts";

/** Stelle im Bild, `z` ordnet nach der Tiefe, kleiner liegt weiter vorn. null: nicht im Bild */
export type Shown = (p: Vector3) => { x: number; y: number; z: number } | null;
export type Found = { line: Line } | { course: Course } | { at: Vec3 } | { ring: Vec3; edge: Vec3; up: Vec3 };
/** Am Handy gibt es kein Escape und kein Enter, dort stehen die Knöpfe in der Leiste */
const keys = matchMedia("(pointer: coarse)").matches ? ["", "Der erste Punkt schließt den Pfad"] : [". Escape bricht ab", "Enter beendet den Pfad, der erste Punkt schließt ihn"];
const ask = { rail: "Gurt oder Rohr antippen", point: "Mitte des Kreises antippen", circle: "Mitte des Kreises antippen" };
/** Am Handy gibt es keine Vorschau vor dem Antippen. Dort steht der Kreis nach der Mitte sofort und lässt sich am Griff ziehen */
const coarse = matchMedia("(pointer: coarse)").matches;
export type Piece = "gerade" | "bogen" | "rund";
const plain = (v: Vector3) => v.toArray().map((x) => Math.round(x * 100) / 100 + 0) as Vec3;

export class Trace {
  pts: Vector3[] = []; /** Punkt unter dem Zeiger */ at: Vector3 | null = null; over: Line | null = null; /** Der nächste Punkt schließt den Pfad */ shut = false; /** Art des nächsten Stücks. „rund“ gilt für den ganzen Pfad */ piece: Piece = "gerade"; /** Bögen zu den Strecken */ private mids: (Vector3 | null)[] = []; /** Senkrecht zum Kreis, setzt die Ansicht */ up = new Vector3(0, 1, 0);
  get smooth() { return this.piece === "rund"; }
  readonly kind: "rail" | "path" | "point" | "circle"; readonly lines: Line[]; /** Mitte der Auswahl. Was die Ansicht nicht zeigt, kommt von hier: von vorn die Tiefe, von oben die Höhe */ readonly base: Vector3;
  private on: { hint(t: string): void; changed(): void; done(f: Found): void };
  /** Radius, mit dem ein Kreis am Handy beginnt */ private start: number;
  constructor(kind: Trace["kind"], lines: Line[], base: Vector3, on: Trace["on"], start = 1000) { this.start = start; this.kind = kind; this.lines = lines; this.base = base; this.on = on; }
  text(): string { return this.kind === "circle" && this.pts.length ? `Radius antippen${keys[0]}` : this.kind !== "path" ? `${ask[this.kind]}${keys[0]}` : this.pts.length < 2 ? `${this.pts.length ? "Nächsten" : "Ersten"} Punkt des Pfads antippen` : `Nächsten Punkt antippen. ${keys[1]}`; }
  /** Zeiger an der Stelle x, y im Bild. `free` liefert die Stelle im Raum */
  move(see: Shown, x: number, y: number, reach: number, free: () => { at: Vector3; name: string } | null) {
    if (this.kind === "rail") { this.over = this.find(see, x, y, reach); this.on.hint(this.over ? `${this.over.name}, ${metres(new Vector3(...this.over.pts[0]).distanceTo(new Vector3(...this.over.pts[1])))}` : this.text()); return; }
    const first = this.pts.length > 2 ? see(this.pts[0]) : null; this.shut = !!first && Math.hypot(first.x - x, first.y - y) < reach; const f = this.shut ? null : free(); this.at = this.shut ? this.pts[0].clone() : f?.at ?? null; const last = this.pts.at(-1); if (this.kind === "circle" && last && this.at) { const d = this.at.clone().sub(last); d.addScaledVector(this.up, -d.dot(this.up)); const l = d.length(); if (l > 50 && / ?Stelle/.test(f?.name ?? "")) d.multiplyScalar((Math.round(l / 50) * 50) / l); this.at = last.clone().add(d); }
    if (this.kind === "circle" && last && this.at) { this.on.hint(`${this.reads()[0]?.text ?? ""}. ${this.text()}`); return; }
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
    if (this.shut) { this.finish(true); return; } if (!this.at) return;
    if (this.kind === "circle") { const c = this.pts[0]; if (c) { if (c.distanceTo(this.at) < 50) return; this.ring(c, this.at); return; } if (coarse) { const side = Math.abs(this.up.x) > 0.9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0); this.ring(this.at, this.at.clone().addScaledVector(side, this.start)); return; } } if (this.kind === "point") { this.on.done({ at: plain(this.at) }); return; }
    if (this.pts.length && this.pts.at(-1)!.distanceTo(this.at) < 1) return; if (this.pts.length) this.mids.push(this.bow(this.at)); this.pts.push(this.at.clone()); this.at = null; this.on.hint(this.text()); this.on.changed();
  }
  private ring(c: Vector3, edge: Vector3) { this.on.done({ ring: plain(c), edge: plain(edge), up: plain(this.up) }); }
  /** Der Bogen zu `to` setzt ohne Knick am letzten Stück an. Als erstes Stück wölbt er sich leicht zur Seite */
  private bow(to: Vector3): Vector3 | null {
    if (this.piece !== "bogen") return null; const n = this.pts.length, a = this.pts[n - 1], b = this.pts[n - 2], m = this.mids[n - 2]; if (!b) { const d = to.clone().sub(a); return a.clone().add(to).multiplyScalar(0.5).add(this.up.clone().cross(d).multiplyScalar(0.25)); }
    const g = m ? arc3(b, m, a) : null; return joined(a, g ? g.n.clone().cross(a.clone().sub(g.c)) : a.clone().sub(b), to);
  }
  private course(closed: boolean, tip: Vector3 | null = null): Course { const pts = tip ? [...this.pts, tip] : this.pts, mids = [...this.mids, ...(tip ? [this.bow(tip)] : closed && this.pts.length > 2 ? [this.bow(this.pts[0])] : [])]; return { pts: pts.map(plain), ...(this.smooth ? { smooth: true as const } : mids.some((m) => m) ? { mids: mids.map((m) => m && plain(m)) } : {}), ...(closed ? { closed: true as const } : {}) }; }
  get ready() { return this.kind === "path" && this.pts.length > 1; }
  finish(closed = false) { if (this.ready) this.on.done({ course: this.course(closed) }); }
  /** Nimmt den letzten Punkt weg. Ergebnis: ob es einen gab */
  back(): boolean { if (!this.pts.length) return false; this.pts.pop(); this.mids.length = Math.max(0, this.pts.length - 1); this.at = null; this.shut = false; this.on.hint(this.text()); this.on.changed(); return true; }
  /** Der Pfad oder Kreis, wie er gerade wäre, samt Zeiger */
  way(): Vector3[] {
    if (this.kind === "circle") { const c = this.pts[0], d = c && this.at?.clone().sub(c); return d && d.length() > 1 ? outline(ringPath(plain(c), this.up, d)) : []; }
    const tip = this.at && !this.shut && this.pts.length && this.at.distanceTo(this.pts.at(-1)!) > 1 ? this.at : null; return this.pts.length + (tip ? 1 : 0) < 2 ? [] : outline(this.course(this.shut, tip));
  }
  /** Maße zur Vorschau: Durchmesser, Länge des nächsten Stücks, Radius eines Bogens */
  reads(): Reading[] {
    const a = this.pts.at(-1), b = this.at; if (!a || !b || a.distanceTo(b) < 1) return []; if (this.kind === "circle") { const r = a.distanceTo(b); return [{ from: a.clone().multiplyScalar(2).sub(b), to: b, text: `Ø ${metres(2 * r)}`, at: 0.25 }]; }
    const m = this.shut ? null : this.bow(b), g = m ? arc3(a, m, b) : null; return [g ? { from: g.c, to: m!, text: `R ${metres(g.r)}, Länge ${metres(g.r * g.angle)}` } : { from: a, to: b, text: metres(a.distanceTo(b)), bare: true }];
  }
}

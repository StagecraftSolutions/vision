// Flug mit der FPV-Fernbedienung: Belegung der Knüppel, Flugverhalten der Drohne und Anstoßen. Meter, Sekunden und Bogenmaß.
// Beschreibung: docs/fliegen.md
import { Quaternion, Vector3 } from "three";

// ---------- Fernbedienung ----------
export type Stick = "gas" | "gier" | "nick" | "roll";
/** In dieser Reihenfolge fragt die Einrichtung. Jede Richtung zählt danach als +1 */
export const STICKS: [Stick, string, string][] = [["gas", "Gas", "Gas ganz nach oben schieben"], ["gier", "Drehen", "Drehen: den Knüppel ganz nach rechts"], ["nick", "Vor und zurück", "Vorwärts: den Knüppel ganz nach vorn"], ["roll", "Seitlich", "Seitwärts: den Knüppel ganz nach rechts"]];
/** Eine Achse des Geräts: Werte bei −1, in Ruhe und bei +1 */
export interface Lane { axis: number; low: number; mid: number; high: number }
/** `reset`: Knopf oder Achse (`a5`) für den Neustart. `sprung`: Gas geht von selbst in die Mitte, wie am Gamepad */
export interface Layout { lanes: Record<Stick, Lane>; sprung: boolean; reset?: string }
export type Sticks = Record<Stick, number>;
export const IDLE: Sticks = { gas: 0, gier: 0, nick: 0, roll: 0 };
const lane = (axis: number, flip = false): Lane => (flip ? { axis, low: 1, mid: 0, high: -1 } : { axis, low: -1, mid: 0, high: 1 });
/** Gamepad mit bekannter Belegung, wie Mode 2: links Gas und Drehen, rechts vor und seitlich */
export const PAD: Layout = { lanes: { gas: lane(1, true), gier: lane(0), nick: lane(3, true), roll: lane(2) }, sprung: true, reset: "0" };
/** Übliche Reihenfolge der Kanäle bei Funkfernbedienungen (AETR). Andere stellt die Einrichtung ein */
export const RADIO: Layout = { lanes: { roll: lane(0), nick: lane(1), gas: lane(2), gier: lane(3) }, sprung: false };
const DEAD = 0.03;
/** Wert −1 bis 1. Um die Mitte ist ein kleiner Bereich tot, Gas ohne Feder hat keine Mitte */
export function level(l: Lane, axes: readonly number[], centred = true): number {
  const v = axes[l.axis]; if (!Number.isFinite(v)) return 0; const clamp = (x: number) => Math.max(-1, Math.min(1, x));
  if (!centred) return clamp(((v - l.low) / (l.high - l.low)) * 2 - 1);
  const up = (v - l.mid) * (l.high - l.mid) >= 0, x = clamp(up ? (v - l.mid) / (l.high - l.mid) : -(v - l.mid) / (l.low - l.mid)), a = Math.abs(x); return a < DEAD || !Number.isFinite(x) ? 0 : (Math.sign(x) * (a - DEAD)) / (1 - DEAD);
}
export const read = (m: Layout, axes: readonly number[]): Sticks => ({ gas: level(m.lanes.gas, axes, m.sprung), gier: level(m.lanes.gier, axes), nick: level(m.lanes.nick, axes), roll: level(m.lanes.roll, axes) });
/** Gespeicherte Belegung prüfen. Unbrauchbares gilt als nicht eingerichtet */
export function validLayout(x: unknown): x is Layout {
  const m = x as Layout | null, ok = (l?: Lane) => !!l && Number.isInteger(l.axis) && l.axis >= 0 && [l.low, l.mid, l.high].every(Number.isFinite) && l.low !== l.high; return !!m?.lanes && STICKS.every(([k]) => ok(m.lanes[k])) && typeof m.sprung === "boolean" && (m.reset === undefined || typeof m.reset === "string");
}

/** Lernt die Belegung: erst Ruhelage, dann nacheinander jede Richtung bis zum Anschlag. Zwischen zwei Schritten muss der Knüppel zurück */
export class Lesson {
  step = 0; private rest: number[]; private seen: { low: number; high: number }[]; private found: Partial<Record<Stick, { axis: number; to: number }>> = {}; private held = 0; private back: number | null = null;
  constructor(rest: readonly number[]) { this.rest = [...rest]; this.seen = rest.map((v) => ({ low: v, high: v })); }
  get stick(): (typeof STICKS)[number] | null { return STICKS[this.step] ?? null; }
  /** Wartet, bis der letzte Knüppel wieder in Ruhe ist */
  get waits() { return this.back !== null; }
  feed(axes: readonly number[], dt: number): void {
    axes.forEach((v, k) => { const s = this.seen[k]; if (s) { s.low = Math.min(s.low, v); s.high = Math.max(s.high, v); } });
    const now = this.stick; if (!now) return; if (this.back !== null) { if (Math.abs(axes[this.back] - this.rest[this.back]) < 0.25) this.back = null; return; }
    const used = new Set(Object.values(this.found).map((f) => f.axis)); let best = -1, far = 0.45;
    axes.forEach((v, k) => { const d = Math.abs(v - this.rest[k]); if (!used.has(k) && d > far) { far = d; best = k; } });
    if (best < 0) { this.held = 0; return; } this.held += dt; if (this.held < 0.35) return;
    this.found[now[0]] = { axis: best, to: axes[best] }; this.held = 0; this.step++; this.back = best;
  }
  /** Fertige Belegung. Der Gegenanschlag kommt aus dem, was zu sehen war, sonst gespiegelt */
  layout(): Layout | null {
    if (this.stick) return null; const lanes = {} as Record<Stick, Lane>;
    for (const [k] of STICKS) { const { axis, to } = this.found[k]!, mid = this.rest[axis], s = this.seen[axis], up = to > mid, far = up ? s.low : s.high, high = up ? s.high : s.low; lanes[k] = { axis, mid, high, low: Math.abs(far - mid) > 0.4 ? far : Math.max(-1, Math.min(1, 2 * mid - high)) }; }
    // Gas lag unten: ohne Feder. Lag es in der Mitte, federt es zurück
    const g = lanes.gas, sprung = Math.abs(g.mid) < 0.3; if (!sprung) g.low = g.mid; return { lanes, sprung };
  }
}
/** Gedrückter Knopf oder umgelegter Schalter gegenüber `was`, als Kennung für `Layout.reset` */
export function switched(was: { axes: readonly number[]; buttons: readonly boolean[] }, now: typeof was, used: number[] = []): string | undefined {
  const b = now.buttons.findIndex((x, k) => x && !was.buttons[k]); if (b >= 0) return String(b); const a = now.axes.findIndex((v, k) => !used.includes(k) && Math.abs(v - (was.axes[k] ?? v)) > 0.6); return a >= 0 ? `a${a}` : undefined;
}

// ---------- Drohne ----------
export type Mode = "ruhig" | "stabil" | "acro";
export const MODES: [Mode, string, string][] = [["ruhig", "Ruhig", "Hält Höhe und Platz, wenn du die Knüppel loslässt. Gas in der Mitte schwebt"], ["stabil", "Stabil", "Richtet sich von selbst waagerecht aus, das Gas steuerst du selbst"], ["acro", "Acro", "Wie im FPV-Simulator: Die Knüppel geben die Drehgeschwindigkeit vor, nichts richtet sich von selbst aus"]];
export interface Tune { mode: Mode; /** Kamera nach oben, Grad */ tilt: number; /** senkrechter Bildwinkel, Grad */ fov: number; /** Höchsttempo waagerecht, m/s */ speed: number; /** Gasstellung zum Schweben, % */ hover: number; /** Drehgeschwindigkeit am Anschlag in Acro, °/s */ rate: number; /** an Wänden und Teilen anstoßen */ solid: boolean }
export const TUNE: Tune = { mode: "ruhig", tilt: 20, fov: 75, speed: 10, hover: 40, rate: 550, solid: true };
export const LIMITS: Record<"tilt" | "fov" | "speed" | "hover" | "rate", [number, number, number]> = { tilt: [0, 50, 1], fov: [45, 110, 1], speed: [2, 30, 1], hover: [20, 60, 1], rate: [200, 1000, 10] };
export function tuned(x: unknown): Tune {
  const t = { ...TUNE }, s = (x && typeof x === "object" ? x : {}) as Partial<Tune>; if (MODES.some(([m]) => m === s.mode)) t.mode = s.mode!; if (typeof s.solid === "boolean") t.solid = s.solid;
  for (const [k, [lo, hi]] of Object.entries(LIMITS) as [keyof typeof LIMITS, [number, number, number]][]) if (Number.isFinite(s[k])) t[k] = Math.max(lo, Math.min(hi, s[k]!)); return t;
}
/** Halbmesser der Drohne, auch der Abstand der Kamera zu allem */
export const SIZE = 0.15;
const G = 9.81, LIFT = 4, LEAN = (50 * Math.PI) / 180, STEP = 1 / 240, UP = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1), SOFT = 0.35;
/** Schiebt eine Kugel an `p` aus allem heraus und gibt die Richtung zurück. null: berührt nichts */
export type Push = (p: Vector3, r: number) => Vector3 | null;
const turn = (by: Vector3, a: number) => new Quaternion().setFromAxisAngle(by, a);

export class Drone {
  pos = new Vector3(); vel = new Vector3(); att = new Quaternion(); private spin = new Vector3(); private yaw = 0; private rest = 0; private left = 0;
  /** Erst fliegen, wenn das Gas einmal unten war. Sonst springt sie beim Start los */
  armed = false; private home = { pos: new Vector3(), yaw: 0 };
  /** Startplatz und Blickrichtung (0 = nach hinten, −z) */
  place(pos: Vector3, yaw: number) { this.home = { pos: pos.clone(), yaw }; this.reset(); }
  reset() { this.pos.copy(this.home.pos); this.vel.set(0, 0, 0); this.spin.set(0, 0, 0); this.yaw = this.home.yaw; this.att.copy(turn(UP, this.yaw)); this.armed = false; this.left = this.rest = 0; }
  /** Bild der Kamera */
  view(t: Tune): Quaternion { return this.att.clone().multiply(turn(X, t.mode === "ruhig" ? 0 : (t.tilt * Math.PI) / 180)); }
  private heading() { const f = new Vector3(0, 0, -1).applyQuaternion(this.att); if (Math.hypot(f.x, f.z) < 0.2) { f.set(0, 1, 0).applyQuaternion(this.att).multiplyScalar(f.y > 0 ? -1 : 1); } return Math.atan2(-f.x, -f.z); }
  /** Rechnet `dt` Sekunden in festen Schritten, damit sie bei jeder Bildrate gleich fliegt */
  fly(s: Sticks, t: Tune, dt: number, sprung: boolean, push: Push = () => null) {
    if (!this.armed) { if (sprung || t.mode === "ruhig" ? Math.abs(s.gas) < 0.15 || s.gas < -0.85 : s.gas < -0.85) this.armed = true; else return; }
    if (sprung) t = { ...t, hover: 50 };   // Gas in der Mitte schwebt
    this.left = Math.min(this.left + dt, 0.1); while (this.left >= STEP) { this.left -= STEP; this.tick(s, t, push); }
  }
  private tick(s: Sticks, t: Tune, push: Push) {
    const h = STEP, blend = (k: number) => 1 - Math.exp(-h * k), soft = (x: number) => x * (1 - SOFT) + x ** 3 * SOFT;
    if (t.mode === "acro") {
      const max = (t.rate * Math.PI) / 180, to = new Vector3(-soft(s.nick) * max, -soft(s.gier) * max * 0.7, -soft(s.roll) * max); this.spin.lerp(to, blend(30));
      const a = this.spin.length() * h; if (a > 1e-9) this.att.multiply(turn(this.spin.clone().normalize(), a)).normalize(); this.yaw = this.heading();
    } else {
      this.spin.set(0, 0, 0); this.yaw -= soft(s.gier) * (t.mode === "ruhig" ? 1.9 : 3.5) * h; const lean = t.mode === "ruhig" ? 0.14 : LEAN;
      this.att.slerp(turn(UP, this.yaw).multiply(turn(X, -soft(s.nick) * lean)).multiply(turn(Z, -soft(s.roll) * lean)), blend(t.mode === "ruhig" ? 5 : 12));
    }
    if (t.mode === "ruhig") {
      const to = new Vector3(soft(s.roll), 0, -soft(s.nick)); if (to.length() > 1) to.normalize(); to.multiplyScalar(t.speed).applyAxisAngle(UP, this.yaw); to.y = soft(s.gas) * Math.min(4, t.speed * 0.5);
      const a = to.sub(this.vel).multiplyScalar(3.5); if (a.length() > 9) a.setLength(9); this.vel.addScaledVector(a, h);
    } else {
      // Kennlinie so, dass die Drohne bei der eingestellten Gasstellung schwebt und am Anschlag mit vierfacher Kraft steigt
      const thrust = G * LIFT * ((s.gas + 1) / 2) ** (Math.log(1 / LIFT) / Math.log(t.hover / 100)), a = new Vector3(0, thrust, 0).applyQuaternion(this.att); a.y -= G;
      // Luftwiderstand: Bei 50° Neigung in gleicher Höhe ist das Höchsttempo erreicht. Senkrecht bremst die Luft weniger
      const k = (G * Math.tan(LEAN)) / t.speed ** 2, v = this.vel.length(); a.x -= this.vel.x * v * k; a.z -= this.vel.z * v * k; a.y -= this.vel.y * v * k * 0.3; this.vel.addScaledVector(a, h);
    }
    this.pos.addScaledVector(this.vel, h);
    const n = push(this.pos, SIZE); if (!n) { this.rest = 0; return; }
    const into = this.vel.dot(n); if (into < 0) { this.vel.addScaledVector(n, -into * (into < -1 ? 1.3 : 1)); this.vel.multiplyScalar(n.y > 0.7 && s.gas < -0.5 ? 1 - blend(6) : 1 - blend(1.5)); }
    // Liegt sie gekippt am Boden, richtet sie sich nach kurzer Zeit wieder auf
    const tipped = UP.clone().applyQuaternion(this.att).y < (this.rest > 0.8 ? 0.999 : 0.9); this.rest = n.y > 0.7 && tipped && this.vel.length() < 0.6 ? this.rest + h : 0; if (this.rest > 0.8) { this.att.slerp(turn(UP, this.yaw), blend(8)); this.spin.set(0, 0, 0); }
  }
}

// Ablauf des Intros beim Laden: wann welches Teil an seinen Platz fliegt. Ohne Zeichenfläche, damit es prüfbar bleibt.
import type { Layer, Vec3 } from "./plan.ts";

/** So lange wartet ein Teil auf sein Modell, in Sekunden */
export const PATIENCE = 6;
/** Sekunden: Flug eines Teils, Verteilung aller Starts, Grenze nach dem letzten Modell. Nebel: Dichte am Anfang, wie schnell er weicht (je Sekunde), wie schnell er es ohne neue Teile tut */
export interface Pace { flight: number; spread: number; limit: number; fog: number; clear: number; drift: number }
/** Beim Laden der Seite und, deutlich kürzer, bei jedem weiteren Plan */
export const START: Pace = { flight: 0.65, spread: 0.6, limit: 2, fog: 1, clear: 2.2, drift: 0.6 }, AGAIN: Pace = { flight: 0.4, spread: 0.22, limit: 1, fog: 0.6, clear: 2.4, drift: 0.9 };
const ORDER: Layer[] = ["buehne", "geruest", "traversen", "dach", "ton", "licht", "video", "racks", "backline", "gelaende", "baeume", "menschen", "sonstiges"];

export interface Arrival { id: string; layer: Layer; at: Vec3 }
/** `shift` in mm und `turn` in Radiant gegenüber dem Platz, `scale` 0 bis 1 */
export interface Offset { shift: Vec3; turn: Vec3; scale: number }
interface Leg { slot: number; start: number | null; from: Vec3; turn: Vec3 }

/** Immer gleiche „Zufallszahl“ 0 bis 1 */
const dice = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

export class Intro {
  private legs = new Map<string, Leg>();
  /** Eigene Uhr: Ruckler beim Einlesen halten sie an, statt Flüge zu überspringen */
  private t = 0; private wall = 0; private ready = 0; private rate = 1; private mist: number; private pace: Pace;

  /** `eye`: Blickrichtung zur Kamera (waagerecht), von dort kommt nichts */
  constructor(list: Arrival[], eye: Vec3 = [0, 0, 1], pace = START) {
    this.pace = pace; this.mist = pace.fog;
    const mid = [0, 1, 2].map((k) => list.reduce((s, a) => s + a.at[k], 0) / (list.length || 1)), size = Math.max(500, ...list.map((a) => Math.hypot(...a.at.map((x, k) => x - mid[k]))));
    // Von unten nach oben und Ebene für Ebene, wie beim Aufbau
    const rank = list.map((a, n) => ({ a, n, r: ORDER.indexOf(a.layer) + (a.at[1] / size) * 0.8 + dice(n) * 1.2 })).sort((x, y) => x.r - y.r);
    rank.forEach(({ a, n }, k) => {
      const out = [a.at[0] - mid[0] + (dice(n + 0.3) - 0.5) * size, a.at[2] - mid[2] + (dice(n + 0.6) - 0.5) * size], l = Math.hypot(...out) || 1;
      let x = out[0] / l, z = out[1] / l; const near = x * eye[0] + z * eye[2]; if (near > 0) { x -= 1.6 * near * eye[0]; z -= 1.6 * near * eye[2]; }
      const far = size * (1.1 + dice(n + 0.9) * 0.7);
      this.legs.set(a.id, { slot: list.length > 1 ? (k / (list.length - 1)) * pace.spread : 0, start: null, from: [x * far, size * (0.15 + dice(n + 1.7) * 0.6), z * far], turn: [0, 1, 2].map((j) => (dice(n * 3 + j) - 0.5) * 2.4) as Vec3 });
    });
  }
  /** `dt` in Sekunden seit dem letzten Bild, `waits`: Modell noch nicht da */
  tick(dt: number, waits: (id: string) => boolean) {
    this.wall += dt; const { fog, clear, drift } = this.pace, step = Math.min(dt, 0.07); this.t += step * this.rate; let open = 0, down = 0;
    for (const [id, l] of this.legs) {
      const wait = waits(id); if (wait) open++;
      if (l.start === null && this.t >= l.slot && (!wait || this.rate > 1 || this.wall > PATIENCE)) l.start = this.t + (this.rate > 1 || this.t - l.slot < 0.1 ? 0 : l.slot * 0.35);   // gleichzeitig Geladenes startet versetzt
      if (this.progress(l) >= 1) down++;
    }
    this.ready = open ? 0 : this.ready + dt;
    // Der Nebel weicht mit den Teilen, aber auch bei langsamem Netz nach kurzer Zeit
    const goal = Math.max(0, Math.min(fog * (1 - (this.legs.size ? down / this.legs.size : 1) * 1.2), fog * 1.15 - this.t * drift)); this.mist = Math.max(goal, this.mist - step * this.rate * clear);
    this.landed = down === this.legs.size;
  }
  private landed = false;
  private progress(l: Leg) { return l.start === null ? 0 : Math.max(0, Math.min(1, (this.t - l.start) / this.pace.flight)); }
  /** 1 = dicht, 0 = klar */
  get fog() { return this.mist; }
  get done() { return (this.landed && this.mist <= 0) || this.ready > this.pace.limit; }
  /** Wer etwas anfasst, muss nicht warten: alles kommt sofort an */
  hurry() { if (this.rate > 1) return; this.rate = 6; for (const l of this.legs.values()) { l.slot = 0; if (l.start !== null) l.start = Math.min(l.start, this.t); } }
  /** 0 = fehlt noch, 1 = steht am Platz */
  share(id: string) { const l = this.legs.get(id); return l ? this.progress(l) : 1; }
  /** Abweichung vom Platz. null: noch nicht zu sehen */
  offset(id: string): Offset | null {
    const l = this.legs.get(id), p = l ? this.progress(l) : 1; if (!l || p >= 1) return { shift: [0, 0, 0], turn: [0, 0, 0], scale: 1 };
    if (p <= 0) return null;
    const k = (1 - p) ** 3; return { shift: l.from.map((x) => x * k) as Vec3, turn: l.turn.map((x) => x * k) as Vec3, scale: Math.min(1, 0.15 + p * 3) };
  }
}

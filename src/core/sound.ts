// Vereinfachte Lautsprecherberechnung aus Datenblattwerten: Freifeld, keine Reflexionen, keine Messdaten. Beschreibung: docs/line-array.md

/** Abstrahlung eines Lautsprechers laut Hersteller (Library, Feld `sound`) */
export interface Sound {
  /** Öffnungswinkel waagerecht × senkrecht in Grad bei −6 dB, beim Line-Array für ein Element */
  coverage: [number, number];
  rotatable?: true;
  /** Trennfrequenz und Übertragungsbereich in Hz */
  crossover?: number; range?: [number, number];
  /** Line-Array: Höhe der abstrahlenden Linie eines Elements in mm */
  height?: number;
  /** Schalterstellungen: [bis Zahl der Elemente, Stellung] und [bis Entfernung in m, Stellung] */
  coupling?: [number | null, string][]; compensation?: [number | null, string][];
  assumed?: string[];
  /** Höchster Pegel in 1 m, dB */
  max?: number;
}
/** Abstrahlende Linie eines Elements in der Schnittebene, Maße in m. `dir`: Richtung über der Waagerechten im Bogenmaß */
export interface Line { u: number; y: number; dir: number; h: number }

/** Terzbänder von 80 Hz bis 16 kHz */
export const THIRDS = [80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000];
export const bandsIn = (s: Sound) => THIRDS.filter((f) => !s.range || (f >= s.range[0] && f <= s.range[1]));
const C = 343.2;

/** Luftdämpfung in dB je m nach ISO 9613-1, Normaldruck */
export function air(f: number, celsius = 20, humidity = 50): number {
  const T = celsius + 273.15, t = T / 293.15, h = humidity * 10 ** (-6.8346 * (273.16 / T) ** 1.261 + 4.6151);
  const o = 24 + 4.04e4 * h * (0.02 + h) / (0.391 + h), n = t ** -0.5 * (9 + 280 * h * Math.exp(-4.17 * (t ** (-1 / 3) - 1)));
  return 8.686 * f * f * (1.84e-11 * Math.sqrt(t) + t ** -2.5 * (0.01275 * Math.exp(-2239.1 / T) / (o + f * f / o) + 0.1068 * Math.exp(-3352 / T) / (n + f * f / n)));
}
/** Um wie viel ein Gehäuse nach hinten leiser ist, dB. Angenommen: unter 100 Hz rundum, ab 1 kHz 25 dB */
const back = (f: number) => 25 * Math.min(1, Math.max(0, Math.log10(f / 100)));
const CUTS = 3;

/**
 * Energie an einem Punkt, 1 = ein Element allein auf seiner Achse in 1 m. Jedes Element ist eine gleichphasige Linie, in drei Stücke geteilt,
 * damit es auch in der Nähe stimmt. Alle Stücke werden mit ihrer Laufzeit addiert, daraus entstehen Bündelung und Auslöschungen.
 */
export function energy(lines: Line[], f: number, u: number, y: number): number {
  const k = 2 * Math.PI * f / C, wane = air(f) / 8.686, rear = back(f) / 8.686 / 2; let re = 0, im = 0;
  for (const l of lines) {
    const c = Math.cos(l.dir), s = Math.sin(l.dir), piece = l.h / CUTS;
    for (let i = 0; i < CUTS; i++) {
      const off = (i - (CUTS - 1) / 2) * piece, du = u - (l.u - s * off), dy = y - (l.y + c * off), r = Math.max(0.1, Math.hypot(du, dy)), ahead = (du * c + dy * s) / r, across = (dy * c - du * s) / r;
      const x = k * piece / 2 * across, a = (Math.abs(x) < 1e-4 ? 1 : Math.sin(x) / x) * Math.exp(-rear * (1 - ahead) - wane * r) / r / CUTS;
      re += a * Math.cos(k * r); im -= a * Math.sin(k * r);
    }
  }
  return re * re + im * im;
}
/** Mittelwert über ein Terzband, glättet Auslöschungen, die im Betrieb niemand hört */
const TIMES = [2 ** (-1 / 9), 1, 2 ** (1 / 9)];
export const band = (lines: Line[], f: number, u: number, y: number) => TIMES.reduce((s, t) => s + energy(lines, f * t, u, y), 0) / 3;
/** Mehrere Bänder gemeinsam, jedes für sich auf `ref` bezogen (siehe `loudest`) */
export const dB = (e: number) => 10 * Math.log10(Math.max(e, 1e-12));

/** Lautester Platz im Publikum je Band. Darauf beziehen sich alle Farben */
export function loudest(lines: Line[], f: number, from: number, to: number, ear: number, steps = 60): number {
  let m = 0; for (let i = 0; i <= steps; i++) m = Math.max(m, band(lines, f, from + (to - from) * i / steps, ear)); return m;
}
/** Richtwert für den Spitzenpegel an einem Platz: höchster Pegel des Elements, gemittelt über die Bänder um 1 bis 4 kHz */
export const peak = (lines: Line[], max: number, u: number, y: number) => max + dB([1000, 1250, 1600, 2000, 2500, 3150, 4000].reduce((s, f) => s + band(lines, f, u, y), 0) / 7);
/** Schalterstellung zu einem Wert */
export const position = (list: [number | null, string][] | undefined, x: number) => list?.find(([to]) => to === null || x <= to)?.[1];

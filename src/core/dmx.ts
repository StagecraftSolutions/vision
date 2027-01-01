// Lampen nach DMX-Werten: Kanalbelegung aus der Library (docs/licht.md dort) auf Helligkeit, Farbe, Kopfstellung und Räder übersetzen. docs/dmx.md
import type { Light } from "./light.ts";
import type { Item } from "./plan.ts";
import { SIZE } from "./patch.ts";

export interface DmxFn { attr: string; name?: string; from: number; to: number; phys?: [number, number]; sets?: { name: string; from: number; to: number; slot?: number }[] }
export interface DmxChannel { at: number[]; attr: string; part?: string; break?: number; functions?: DmxFn[] }
export interface DmxMode { name: string; n: number; channels: DmxChannel[] }
/** Was DMX an einer Lampe überschreibt. `color` fehlt, wenn die Lampe keine Farbkanäle hat */
export interface Driven { light: Light; color?: string }
/** Achsen sind kein eigener Leuchtteil */
const AXES = new Set(["drehung", "neigung"]);
const RGB: Record<string, [number, number, number]> = { ColorAdd_R: [1, 0, 0], ColorAdd_G: [0, 1, 0], ColorAdd_B: [0, 0, 1], ColorAdd_W: [1, 1, 1], ColorAdd_CW: [0.86, 0.93, 1], ColorAdd_WW: [1, 0.8, 0.55], ColorAdd_RY: [1, 0.6, 0], ColorAdd_C: [0, 1, 1], ColorAdd_M: [1, 0, 1], ColorAdd_Y: [1, 1, 0] };
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length, hex = (c: number[]) => `#${c.map((x) => Math.round(Math.max(0, Math.min(1, x)) ** (1 / 2.2) * 255).toString(16).padStart(2, "0")).join("")}`;
/** `data`: 512 Werte des Universums, `a`: Startadresse ab 1 */
export function drive(mode: DmxMode, data: ArrayLike<number>, a: number): Driven {
  const light: Light = { dim: 100, strobe: 0 }, main = mode.channels.filter((c) => !(c.break && c.break > 1)), whole = (c: DmxChannel) => !c.part || AXES.has(c.part);
  const family = (c: DmxChannel) => c.attr.startsWith("ColorAdd") || c.attr.startsWith("ColorSub") ? "farbe" : c.attr, global = new Set(main.filter(whole).map(family)), dims: number[] = [], sum = [0, 0, 0], sub = [1, 1, 1]; let adds = 0, cells = new Set<string>(), cmy = false, shut = false, prism2 = false, cct: number | undefined;
  const turn = (f: DmxFn, t: number) => { const n = f.name ?? ""; if (/halt/i.test(n)) return 0; const speed = 4 + 176 * (/schnell bis langsam/i.test(n) ? 1 - t : t); return /rückwärts/i.test(n) ? -speed : speed; };
  for (const c of main) {
    // Nebenlicht wie der Aura-Ring zählt nicht, einzelne Zellen nur, wenn es keinen Kanal für die ganze Lampe gibt
    if (!whole(c) && (global.has(family(c)) || (c.attr !== "Dimmer" && family(c) !== "farbe"))) continue;
    const raw = c.at.map((k) => data[a - 1 + k - 1] ?? 0), hi = raw[0], v = hi + (raw[1] ?? 0) / 256, all = c.functions?.length ? c.functions : [{ attr: c.attr, from: 0, to: 255 } as DmxFn], f = all.find((x) => hi >= x.from && hi <= x.to); if (!f) continue;
    const t = Math.max(0, Math.min(1, (v - f.from) / Math.max(1, f.to - f.from + (raw.length > 1 ? 255 / 256 : 0)))), phys = f.phys ? f.phys[0] + (f.phys[1] - f.phys[0]) * t : undefined, set = f.sets?.find((s) => hi >= s.from && hi <= s.to), slot = Math.max(0, (set?.slot ?? 1) - 1), name = f.name ?? "";
    if (f.attr === "Dimmer") dims.push(t); else if (RGB[f.attr]) { RGB[f.attr].forEach((x, k) => { sum[k] += x * t; }); adds++; cells.add(c.part ?? ""); }
    else if (/^ColorSub_[CMY]$/.test(f.attr)) { cmy = true; sub["CMY".indexOf(f.attr.at(-1)!)] = 1 - t; }
    else if (f.attr === "Pan") light.pan = phys ?? 0; else if (f.attr === "Tilt") light.tilt = phys ?? 0; else if (f.attr === "Zoom") { if (phys) light.zoom = phys; }
    else if (/^Shutter1$/.test(f.attr)) { if (/^zu\b|geschlossen/i.test(name)) shut = true; } else if (/^Shutter\dStrobe/.test(f.attr)) light.strobe = Math.max(0.5, Math.min(10, phys ?? 1 + 9 * (/schnell bis langsam/i.test(name) ? 1 - t : t)));
    else if (f.attr === "Color1") light.wheel = slot; else if (/^Gobo1(SelectShake)?$/.test(f.attr)) light.gobo = slot; else if (/^Gobo2(SelectShake)?$/.test(f.attr)) light.gobo2 = slot;
    else if (f.attr === "Gobo1Pos") light.goboTurn = phys ?? 0; else if (f.attr === "Gobo1PosRotate") light.goboSpin = turn(f, t);
    else if (f.attr === "Prism1") { light.prism = !set || /^aus/i.test(set.name) ? 0 : /^prisma 2/i.test(set.name) ? 2 : 1; prism2 = light.prism === 2; } else if (/^Prism[12]Pos$/.test(f.attr)) { if (prism2 === (f.attr === "Prism2Pos") || !main.some((x) => x.attr.startsWith("Prism2"))) light.prismTurn = phys ?? 0; } else if (/^Prism[12]PosRotate$/.test(f.attr)) { if (prism2 === f.attr.startsWith("Prism2") || !main.some((x) => x.attr.startsWith("Prism2"))) light.prismSpin = turn(f, t); }
    else if (f.attr === "Frost1") light.frost = /kein/i.test(name) ? 0 : 100 * (phys ?? t); else if (f.attr === "Iris") light.iris = 100 * (phys ?? 1 - t); else if ((f.attr === "CTO" || f.attr === "CTC") && phys && phys > 1000) cct = phys;
  }
  let dim = shut ? 0 : dims.length ? mean(dims) : 1, color: string | undefined;
  if (adds) { const top = Math.max(...sum), cell = Math.max(1, cells.size); dim *= Math.min(1, top / cell); color = top > 0 ? hex(sum.map((x) => x / top)) : "#ffffff"; } else if (cmy) color = hex(sub);
  if (cct) light.kelvin = cct; light.dim = Math.round(dim * 1000) / 10; return { light, ...(color ? { color } : {}) };
}
/** Belegung zum eingestellten Modus, sonst die einzige mit derselben Kanalzahl */
export function modeOf(i: Pick<Item, "patch">, modes: DmxMode[] | undefined): DmxMode | undefined {
  const p = i.patch, l = (modes ?? []).filter((m) => m.channels.length); if (!p) return; const same = l.filter((m) => m.n === p.n); return l.find((m) => m.name === p.mode && (!p.n || m.n === p.n)) ?? (same.length === 1 ? same[0] : undefined);
}
/** Alle Lampen, für deren Universum Werte da sind. Ohne Adresse oder Belegung bleibt die Einstellung im Plan */
export function driven(items: Item[], modes: Map<string, DmxMode[]>, data: Map<number, Uint8Array>): { on: Map<string, Driven>; blind: Item[] } {
  const on = new Map<string, Driven>(), blind: Item[] = [];
  for (const i of items) { const p = i.patch; if (!p?.u || !p.a) continue; const d = data.get(p.u); if (!d) continue; const m = modeOf(i, modes.get(i.part)); if (m && p.a + m.n - 1 <= SIZE) on.set(i.id, drive(m, d, p.a)); else blind.push(i); }
  return { on, blind };
}

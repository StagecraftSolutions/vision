// Lampen nach DMX-Werten: Kanalbelegung aus der Library (docs/licht.md dort) auf Helligkeit, Farbe, Kopfstellung und Räder übersetzen. docs/dmx.md
import type { Light } from "./light.ts";
import type { Item } from "./plan.ts";
import { SIZE, type Patch } from "./patch.ts";

export interface DmxFn { attr: string; name?: string; from: number; to: number; phys?: [number, number]; wheel?: string; /** gilt nur, solange dieser Kanal im Bereich steht */ on?: { id: string; from: number; to: number }; sets?: { name: string; from: number; to: number; slot?: number; phys?: [number, number] }[] }
export interface DmxChannel { id?: string; at: number[]; attr: string; part?: string; /** Nummer des Kopfs bei Geräten mit mehreren */ head?: number; break?: number; default?: number; functions?: DmxFn[] }
/** `more`: weitere Adressbereiche (DMX-Break) mit ihrer Kanalzahl */
export interface DmxMode { name: string; n: number; channels: DmxChannel[]; more?: { b: number; n: number }[] }
/** Was DMX an einer Lampe überschreibt. `color` fehlt, wenn die Lampe keine Farbkanäle hat. `heads`: je Kopf, wenn das Gerät mehrere einzeln steuert */
export interface Driven { light: Light; color?: string; heads?: { light: Light; color?: string }[] }
/** Ein Adressbereich: 512 Werte des Universums und die Startadresse ab 1 */
export interface Feed { data: ArrayLike<number>; a: number }
/** Achsen sind kein eigener Leuchtteil */
const AXES = new Set(["drehung", "neigung"]);
const RGB: Record<string, [number, number, number]> = { R: [1, 0, 0], G: [0, 1, 0], B: [0, 0, 1], W: [1, 1, 1], CW: [0.86, 0.93, 1], WW: [1, 0.8, 0.55], RY: [1, 0.6, 0], GY: [0.6, 1, 0], GC: [0, 1, 0.6], BC: [0, 0.5, 1], BM: [0.4, 0, 1], RM: [1, 0, 0.4], UV: [0.15, 0, 0.4], C: [0, 1, 1], M: [1, 0, 1], Y: [1, 1, 0], RED: [1, 0, 0], GREEN: [0, 1, 0], BLUE: [0, 0, 1] };
const mixOf = (attr: string) => { const m = attr.match(/^Color(?:Add|RGB)_(.+)$/); return m ? RGB[m[1]] ?? RGB[m[1].toUpperCase()] : undefined; };
const OFF = /^(aus|kein|open|off|out|no\b|ohne)/i, SHUT = /^(zu\b|geschlossen|closed?\b|blackout)/i;
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length, hex = (c: number[]) => `#${c.map((x) => Math.round(Math.max(0, Math.min(1, x)) ** (1 / 2.2) * 255).toString(16).padStart(2, "0")).join("")}`;
/** `data`: 512 Werte des Universums, `a`: Startadresse ab 1, `more`: weitere Adressbereiche nach ihrer Nummer */
export function drive(mode: DmxMode, data: ArrayLike<number>, a: number, more: Map<number, Feed> = new Map(), flip: Patch["flip"] = {}): Driven {
  const feed = (c: DmxChannel): Feed | undefined => ((c.break ?? 1) > 1 ? more.get(c.break!) : { data, a }), list = mode.channels.filter((c) => c.at.length && feed(c)), n = Math.max(-1, ...list.map((c) => c.head ?? -1)) + 1;
  if (!n) return one(list, feed, flip); const heads = Array.from({ length: n }, (_, k) => one(list.filter((c) => c.head === undefined || c.head === k), feed, flip)); return { ...heads[0], heads };
}
function one(main: DmxChannel[], feed: (c: DmxChannel) => Feed | undefined, flip: NonNullable<Patch["flip"]>): { light: Light; color?: string } {
  const light: Light = { dim: 100, strobe: 0 }, whole = (c: DmxChannel) => !c.part || AXES.has(c.part), raws = (c: DmxChannel) => { const f = feed(c)!; return c.at.map((k) => f.data[f.a - 1 + k - 1] ?? 0); };
  const family = (c: DmxChannel) => /^Color(Add|Sub|RGB)/.test(c.attr) ? "farbe" : c.attr, global = new Set(main.filter(whole).map(family)), dims: number[] = [], parts: number[] = [], sum = [0, 0, 0], sub = [1, 1, 1], byId = new Map(main.flatMap((c) => (c.id ? [[c.id, c] as const] : []))); let adds = 0, cells = new Set<string>(), cmy = false, shut = false, prism2 = false, cct: number | undefined, hue: number | undefined, sat = 1;
  const turn = (f: DmxFn, t: number, phys?: number) => { const n = f.name ?? ""; if (/halt|stop/i.test(n)) return 0; if (phys !== undefined) return Math.max(-180, Math.min(180, phys)); const speed = 4 + 176 * (/schnell bis langsam/i.test(n) ? 1 - t : t); return /rückwärts/i.test(n) ? -speed : speed; };
  const valid = (f: DmxFn) => { if (!f.on) return true; const c = byId.get(f.on.id); if (!c) return true; const v = raws(c)[0]; return v >= f.on.from && v <= f.on.to; };
  for (const c of main) {
    // Nebenlicht wie der Aura-Ring zählt nicht, einzelne Zellen nur, wenn es keinen Kanal für die ganze Lampe gibt. Bei GDTF wirken Zelle und ganze Lampe zusammen
    const cell = !whole(c), gdtf = c.id !== undefined; if (cell && ((global.has(family(c)) && !(gdtf && c.attr === "Dimmer")) || (c.attr !== "Dimmer" && family(c) !== "farbe"))) continue;
    const raw = raws(c).map((x) => ((flip.pan && c.attr === "Pan") || (flip.tilt && c.attr === "Tilt") ? 255 - x : x)), hi = raw[0], v = hi + (raw[1] ?? 0) / 256 + (raw[2] ?? 0) / 65536, all = c.functions?.length ? c.functions : [{ attr: c.attr, from: 0, to: 255 } as DmxFn], f = all.find((x) => hi >= x.from && hi <= x.to && valid(x)); if (!f) continue;
    const t = Math.max(0, Math.min(1, (v - f.from) / Math.max(1, f.to - f.from + (raw.length > 1 ? 255 / 256 : 0)))), set = f.sets?.find((s) => hi >= s.from && hi <= s.to), phys = set?.phys && f.phys ? set.phys[0] + (set.phys[1] - set.phys[0]) * Math.max(0, Math.min(1, (v - set.from) / Math.max(1, set.to - set.from + (raw.length > 1 ? 255 / 256 : 0)))) : f.phys ? f.phys[0] + (f.phys[1] - f.phys[0]) * t : undefined, slot = Math.max(0, (set?.slot ?? 1) - 1), name = f.name ?? "", mix = mixOf(f.attr);
    if (f.attr === "Dimmer") (cell ? parts : dims).push(t); else if (mix) { mix.forEach((x, k) => { sum[k] += x * t; }); adds++; cells.add(c.part ?? ""); }
    else if (/^ColorSub_[CMY]$/.test(f.attr)) { cmy = true; sub["CMY".indexOf(f.attr.at(-1)!)] = 1 - t; } else if (f.attr === "HSB_Hue") hue = phys !== undefined && f.phys![1] > 1 ? phys : t * 360; else if (f.attr === "HSB_Saturation") sat = t; else if (f.attr === "HSB_Brightness") dims.push(t);
    else if (f.attr === "Pan") light.pan = phys ?? 0; else if (f.attr === "Tilt") light.tilt = phys ?? 0; else if (f.attr === "Zoom") { if (phys) light.zoom = phys; }
    else if (/^Shutter1$/.test(f.attr)) { const s = set?.name || name; if (SHUT.test(s) || (!/^(auf|offen|open)/i.test(s) && f.phys?.every((x) => x === 0))) shut = true; } else if (/^Shutter\dStrobe/.test(f.attr)) light.strobe = Math.max(0.5, Math.min(10, phys ?? 1 + 9 * (/schnell bis langsam/i.test(name) ? 1 - t : t)));
    else if (/^Color1(WheelIndex)?$/.test(f.attr)) light.wheel = slot; else if (/^Gobo1(SelectShake|SelectSpin|WheelIndex|WheelShake)?$/.test(f.attr)) light.gobo = slot; else if (/^Gobo2(SelectShake|SelectSpin|WheelIndex|WheelShake)?$/.test(f.attr)) light.gobo2 = slot;
    else if (f.attr === "Gobo1Pos") light.goboTurn = phys ?? 0; else if (f.attr === "Gobo1PosRotate") light.goboSpin = turn(f, t, gdtf ? phys : undefined);
    else if (f.attr === "Prism1") { light.prism = (!set && !gdtf) || OFF.test(set?.name || name) || set?.slot === 1 ? 0 : /^prisma 2|lin/i.test(set?.name ?? "") ? 2 : 1; prism2 = light.prism === 2; } else if (/^Prism[12]Pos$/.test(f.attr)) { if (prism2 === (f.attr === "Prism2Pos") || !main.some((x) => x.attr.startsWith("Prism2"))) light.prismTurn = phys ?? 0; } else if (/^Prism[12]PosRotate$/.test(f.attr)) { if (prism2 === f.attr.startsWith("Prism2") || !main.some((x) => x.attr.startsWith("Prism2"))) light.prismSpin = turn(f, t, gdtf ? phys : undefined); }
    else if (f.attr === "Frost1") light.frost = OFF.test(set?.name || name) || /kein/i.test(name) ? 0 : 100 * Math.min(1, phys ?? t); else if (f.attr === "Iris") light.iris = 100 * Math.min(1, phys ?? 1 - t); else if ((f.attr === "CTO" || f.attr === "CTC" || f.attr === "CTB") && phys && phys > 1000) cct = phys;
  }
  let dim = shut ? 0 : (dims.length ? mean(dims) : 1) * (parts.length ? mean(parts) : 1), color: string | undefined;
  if (adds) { const top = Math.max(...sum), cell = Math.max(1, cells.size); dim *= Math.min(1, top / cell); color = top > 0 ? hex(sum.map((x) => x / top)) : "#ffffff"; } else if (cmy) color = hex(sub); else if (hue !== undefined) color = hex([5, 3, 1].map((k) => { const x = (k + hue! / 60) % 6; return 1 - sat * Math.max(0, Math.min(x, 4 - x, 1)); }));
  if (cct) light.kelvin = cct; light.dim = Math.round(dim * 1000) / 10; return { light, ...(color ? { color } : {}) };
}
/** Belegung zum eingestellten Modus, sonst die einzige mit derselben Kanalzahl */
export function modeOf(i: Pick<Item, "patch">, modes: DmxMode[] | undefined): DmxMode | undefined {
  const p = i.patch, l = (modes ?? []).filter((m) => m.channels.length); if (!p) return; const same = l.filter((m) => m.n === p.n); return l.find((m) => m.name === p.mode && (!p.n || m.n === p.n)) ?? (same.length === 1 ? same[0] : undefined);
}
/** Alle Lampen, für deren Universum Werte da sind. Ohne Adresse oder Belegung bleibt die Einstellung im Plan */
export function driven(items: Item[], modes: Map<string, DmxMode[]>, data: Map<number, Uint8Array>): { on: Map<string, Driven>; blind: Item[] } {
  const on = new Map<string, Driven>(), blind: Item[] = [];
  for (const i of items) { const p = i.patch; if (!p?.u || !p.a) continue; const d = data.get(p.u); if (!d) continue; const m = modeOf(i, modes.get(i.part)); if (!m || p.a + m.n - 1 > SIZE) { blind.push(i); continue; }
    const more = new Map((m.more ?? []).flatMap(({ b }, k): [number, Feed][] => { const x = p.more?.[k], e = x && data.get(x.u); return e ? [[b, { data: e, a: x.a }]] : []; })); on.set(i.id, drive(m, d, p.a, more, p.flip)); }
  return { on, blind };
}

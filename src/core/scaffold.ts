// Gerüst aus Layher-Allround-Teilen: aus wenigen Angaben (Felder, Höhe, Belag, Ausleger, Ballast) entsteht der ganze Aufbau. Beschreibung: docs/geruest.md
import { Quaternion, Vector3 } from "three";
import type { Group } from "./groups.ts";
import { activeItems, type Item, type Part, type Plan, type Quat, type Vec3 } from "./plan.ts";
import { mates } from "./snap.ts";

/** Einstellungen eines Gerüsts. Längen in mm, Höhen in Stufen von 50 cm (Abstand der Rosetten) */
export interface Scaffold {
  /** Feldlängen von links nach rechts und von hinten nach vorn */
  x: number[]; z: number[];
  /** Belag oben auf dieser Stufe, 0 ohne Belag */
  deck: number;
  /** Oberste Rosette */
  top: number;
  /** Abstand der Belaglagen nach unten in Stufen, 0: nur die oberste */
  every: number;
  /** Seitenschutz: Geländer, Zwischenholm und Bordbrett an jeder Lage */
  guard: boolean;
  /** Durchstiege und Leitern */
  ladder: boolean;
  /** Ballastkörper übereinander je Feld, in das sie passen */
  ballast: number;
  /** Breite der unteren Felder rundum, 0 ohne. Sie sind 2 m hoch */
  base: number;
  /** Ausleger nach vorn oben, 0 ohne */
  arm: number;
}
export const STEP = 500, LIFT = 4;
/** Höhe der Rosette des Anfangsstücks über dem Boden: Spindelmutter 150 mm, Rosette 60 mm darüber. Stiele sitzen 100 mm darüber */
export const FOOT = 210;
const SEAT = 310, NUT = 150, DECK = 28, REST = 20;
/** Feldlängen, für die es Riegel, Diagonalen und Beläge gibt */
export const BAYS = [730, 1040, 1090, 1400, 1570, 2070, 2570, 3070];
export const LIMIT = { bays: 8, rows: 6, top: 48, ballast: 5 };
/** Oberkante eines Belags auf Stufe `k` über dem Boden */
export const deckAt = (k: number) => FOOT + k * STEP + REST + DECK;
const cm = (mm: number) => String(Math.round(mm / 10)).padStart(3, "0"), P = "layher_allround_";
const BOARDS = new Set([730, 1090, 1400, 1570, 2070, 2570, 3070]), HATCH = new Set([1570, 2070, 2570, 3070]), BEAMS = new Set([2070, 2570, 3070]), FLAT = new Set([1090, 1570, 2070, 2570, 3070]), FILL = new Set([730, 1090, 1400, 1570, 2070, 2570, 3070]);

export const PRESETS: { key: string; name: string; text: string; make: () => Scaffold }[] = [
  { key: "turm", name: "Turm", text: "2,07 × 2,07 m, Belag auf 4 m", make: () => ({ x: [2070], z: [2070], deck: 8, top: 10, every: 4, guard: true, ladder: true, ballast: 0, base: 0, arm: 0 }) },
  { key: "delay", name: "Delay-Tower", text: "mit breitem Fuß, Ballast und Ausleger für die Lautsprecher", make: () => ({ x: [2070], z: [2070], deck: 12, top: 17, every: 4, guard: true, ladder: true, ballast: 4, base: 1040, arm: 1040 }) },
  { key: "foh", name: "Regieplatz", text: "2 × 2 Felder, zwei Ebenen", make: () => ({ x: [2570, 2570], z: [2070, 2070], deck: 6, top: 10, every: 4, guard: true, ladder: true, ballast: 0, base: 0, arm: 0 }) },
  { key: "wand", name: "Arbeitsgerüst", text: "lang und schmal, zum Beispiel vor einer Wand", make: () => ({ x: [2570, 2570, 2570], z: [1090], deck: 8, top: 10, every: 4, guard: true, ladder: true, ballast: 0, base: 0, arm: 0 }) },
];

/** Felder, in denen Ballastkörper liegen können: Länge 2,07 m, seitlich Platz für 1,20 m. Das Feld mit der Leiter bleibt frei, wenn es noch ein anderes gibt */
export function ballastBays(s: Scaffold): [number, number][] {
  const all = s.x.flatMap((x, i) => s.z.flatMap((z, j): [number, number][] => (x === 2070 && BEAMS.has(z) ? [[i, j]] : []))), [ax, az] = access(s);
  const free = all.filter(([i, j]) => !(s.ladder && i === ax && j === az)); return free.length ? free : all;
}
/** Feld mit dem Aufstieg: rechts hinten, sonst das erste, in das ein Durchstieg passt */
const access = (s: Scaffold): [number, number] => { const i = s.x.map((x) => HATCH.has(x)).lastIndexOf(true); return [i, i < 0 ? -1 : 0]; };
/** Aufstieg über die Schmalseite des breiten Fußes, wenn im Feld darunter Ballast liegt: Podest links auf 2 m */
const landing = (s: Scaffold) => { const [i, j] = access(s); return s.ladder && s.base === 1040 && i === 0 && s.z[j] >= 2070 && decksOf(s).at(-1) === LIFT && s.ballast > 0 && ballastBays(s).some(([a, b]) => a === i && b === j); };
/** Stufen mit Belag, von oben nach unten */
export const decksOf = (s: Scaffold) => { const out: number[] = []; for (let k = s.deck; k >= 2 && (out.length === 0 || s.every); k -= s.every) out.push(k); return out; };
/** Bringt Angaben in den Bereich, den die Teile hergeben. `null`, wenn sie unbrauchbar sind */
export function tidyScaffold(a: unknown): Scaffold | null {
  const s = a as Scaffold, list = (l: unknown, most: number) => Array.isArray(l) && l.length > 0 && l.length <= most && l.every((x) => BAYS.includes(x)), whole = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;
  if (!s || typeof s !== "object" || !list(s.x, LIMIT.bays) || !list(s.z, LIMIT.rows) || ![s.deck, s.top, s.every, s.ballast].every(whole) || ![0, 1040, 1570, 2070].includes(s.base) || ![0, 1040].includes(s.arm)) return null;
  const deck = Math.min(s.deck === 1 ? 2 : s.deck, LIMIT.top - 2), wide = s.x.every((x) => BEAMS.has(x));
  const top = Math.min(LIMIT.top, Math.max(s.top, deck + (s.guard && deck ? 2 : 0), s.base ? LIFT + 1 : 2, s.arm ? LIFT + 2 : 0)), held = ballastBays(s).length > 0;
  return { x: [...s.x], z: [...s.z], deck, top, every: [0, 4].includes(s.every) ? s.every : 4, guard: !!s.guard, ladder: !!s.ladder, ballast: held ? Math.min(s.ballast, LIMIT.ballast, deck && decksOf({ ...s, deck }).at(-1)! < 4 ? 1 : 9) : 0, base: s.base, arm: wide ? s.arm : 0 };
}

export interface Piece { part: string; pos: Vec3; rot: Quat }
const round = (v: number, k = 100) => Math.round(v * k) / k + 0, turn = (...list: [Vec3, number][]): Quat => { const q = new Quaternion(); for (const [a, d] of list) q.multiply(new Quaternion().setFromAxisAngle(new Vector3(...a), (d * Math.PI) / 180)); return q.toArray().map((x) => round(x, 1e6)) as Quat; };
const Y: Vec3 = [0, 1, 0], ACROSS = turn([Y, 90]);
/** Stiele von unten nach oben, zusammen `n` Stufen hoch */
const posts = (n: number) => { const out: number[] = []; while (n > 0) { const l = [6, 5, 4, 3, 2, 1].find((x) => x <= n)!; out.push(l); n -= l; } return out; };
/** Alle Teile. Ursprung: Mitte der Grundfläche am Boden, vorn ist +z. Das erste Teil ist immer eine Fußspindel */
export function build(s: Scaffold): Piece[] {
  const out: Piece[] = [], put = (part: string, x: number, y: number, z: number, rot: Quat = [0, 0, 0, 1]) => { out.push({ part, pos: [round(x), round(y), round(z)], rot }); };
  const sum = (l: number[]) => l.reduce((a, b) => a + b, 0), axis = (l: number[]) => { let at = -sum(l) / 2; return [at, ...l.map((n) => (at += n))]; }, X = axis(s.x), Z = axis(s.z), nx = s.x.length, nz = s.z.length;
  // Mit breitem Fuß kommt rundum eine Reihe Stiele dazu, 2 m hoch
  const b = s.base, GX = b ? [X[0] - b, ...X, X[nx] + b] : X, GZ = b ? [Z[0] - b, ...Z, Z[nz] + b] : Z, o = b ? 1 : 0, side = landing(s), inner = (i: number, j: number) => i >= o && i <= nx + o && j >= o && j <= nz + o, y = (k: number) => FOOT + k * STEP;
  for (const [j, z] of GZ.entries()) for (const [i, x] of GX.entries()) {
    put("layher_spindel_60", x, 0, z); put("layher_anfangsstueck", x, NUT, z);
    let at = SEAT; for (const l of posts(inner(i, j) ? s.top : side && !i && (j === o || j === o + 1) ? LIFT + 2 : LIFT)) { put(`${P}stiel_${cm(l * STEP)}`, x, at, z); at += l * STEP; }
  }
  // Waagerechte je Stelle einmal: Ein Riegel mit Auflage geht vor
  const seen = new Map<string, { part: string; x: number; y: number; z: number; rot: Quat }>(), lay = (k: number, dir: "x" | "z", i: number, j: number, len: number, part: string, strong = false) => {
    const key = `${k}${dir}${i},${j}`, x = dir === "x" ? (GX[i] + GX[i + 1]) / 2 : GX[i], z = dir === "z" ? (GZ[j] + GZ[j + 1]) / 2 : GZ[j]; if (strong || !seen.has(key)) seen.set(key, { part: `${P}${part}_${cm(len)}`, x, y: y(k), z, rot: dir === "x" ? [0, 0, 0, 1] : ACROSS });
  };
  const size = (l: number[], i: number) => Math.round(l[i + 1] - l[i]), O = "o_riegel", ledge = (len: number) => (len >= 1400 ? "u_riegel_v" : "u_riegel"), layers = decksOf(s);
  for (const k of layers) for (let i = o; i <= nx + o; i++) for (let j = o; j < nz + o; j++) lay(k, "z", i, j, size(GZ, j), ledge(size(GZ, j)), true);
  // Ballast liegt quer auf zwei U-Gitterträgern dicht über dem Boden, sie ersetzen dort den unteren Riegel
  const heavy = s.ballast ? ballastBays(s) : [], skip = new Set<string>();
  for (const [i, j] of heavy) { for (const k of [0, 1]) { lay(1, "z", i + o + k, j + o, s.z[j], "u_gittertraeger", true); skip.add(`0z${i + o + k},${j + o}`); } for (let n = 0; n < s.ballast; n++) put("layher_ballastkoerper_1250", (X[i] + X[i + 1]) / 2, y(1) + REST + n * 200, (Z[j] + Z[j + 1]) / 2); }
  // Ebenen mit Riegeln rundum: an jeder Lage, dazwischen und darüber alle 2 m. Zwischen ihnen sitzen die Diagonalen
  const flats = new Set([0, s.top, ...(b ? [LIFT] : [])]), from = layers.at(-1) ?? LIFT; for (let k = from; k > 0; k -= LIFT) flats.add(k); for (let k = from; k < s.top; k += LIFT) flats.add(k);
  const levels = [...flats].sort((p, q) => p - q);
  for (const k of flats) for (let j = 0; j < GZ.length; j++) for (let i = 0; i < GX.length; i++) {
    const ring = k <= LIFT;
    if (i + 1 < GX.length && (ring || (inner(i, j) && inner(i + 1, j)))) lay(k, "x", i, j, size(GX, i), O);
    if (j + 1 < GZ.length && (ring || (inner(i, j) && inner(i, j + 1)))) lay(k, "z", i, j, size(GZ, j), O);
  }
  // Seitenschutz außen an jeder Lage
  const edges = [o, nz + o].flatMap((j) => s.x.map((_, i) => ["x", i + o, j] as const)).concat([o, nx + o].flatMap((i) => s.z.map((_, j) => ["z", i, j + o] as const)) as never[]) as unknown as ["x" | "z", number, number][];
  if (side) { for (const i of [0, 1]) lay(LIFT, "z", i, o, size(GZ, o), ledge(size(GZ, o)), true); for (const h of [1, 2]) { lay(LIFT + h, "z", 0, o, size(GZ, o), O); lay(LIFT + h, "x", 0, o + 1, b, O); } }
  for (const k of layers) for (const [dir, i, j] of edges) {
    const len = dir === "x" ? size(GX, i) : size(GZ, j); lay(k, dir, i, j, len, O); if (side && k === LIFT && dir === "z" && i === o && j === o) continue;
    if (s.guard) { for (const h of [1, 2]) if (k + h <= s.top) lay(k + h, dir, i, j, len, O); if (BOARDS.has(len)) put(`${P}bordbrett_${cm(len)}`, dir === "x" ? (GX[i] + GX[i + 1]) / 2 : GX[i], y(k) + REST + DECK - 13, dir === "z" ? (GZ[j] + GZ[j + 1]) / 2 : GZ[j], dir === "x" ? [0, 0, 0, 1] : ACROSS); }
  }
  // Ausleger: zwei Stiele vor der Vorderseite, oben und unten angebunden, schräg nach unten abgestützt
  if (s.arm) {
    const front = Z[nz], z = front + s.arm, T = s.top, low = levels.includes(T - LIFT) ? T - LIFT - 1 : T - LIFT; for (const x of X) {
      put(`${P}stiel_100`, x, y(T - 1) - 400, z); for (const k of [T, T - 1]) put(`${P}o_riegel_${cm(s.arm)}`, x, y(k), front + s.arm / 2, ACROSS);
      put(`${P}diagonale_${cm(s.arm)}x200`, x, y(low + 2), front + s.arm / 2, turn([Y, -90]));
    }
    s.x.forEach((len, i) => put(`${P}o_gittertraeger_${cm(len)}`, (X[i] + X[i + 1]) / 2, y(T), z)); for (let i = o; i < nx + o; i++) lay(T - 1, "x", i, nz + o, size(GX, i), O);
  }
  for (const [key, p] of seen) if (!skip.has(key)) put(p.part, p.x, p.y, p.z, p.rot);
  // Diagonalen außen, je Seite im ersten und dann in jedem fünften Feld, alle in derselben Richtung
  const brace = (dir: "x" | "z", i: number, j: number, k: number, high: number, face: number) => { const len = dir === "x" ? size(GX, i) : size(GZ, j); put(`${P}diagonale_${cm(len)}x${high * 50}`, dir === "x" ? (GX[i] + GX[i + 1]) / 2 : GX[i], y(k) + (high * STEP) / 2, dir === "z" ? (GZ[j] + GZ[j + 1]) / 2 : GZ[j], turn([Y, face])); };
  const sides = (bottom: number, to: number, x0: number, x1: number, z0: number, z1: number) => {
    for (const [n, k] of levels.entries()) {
      const room = levels[n + 1] - k, high = room >= LIFT ? LIFT : 2; if (k < bottom || k >= to || !(room >= 2)) continue; for (let i = x0; i < x1; i += 5) { brace("x", i, z1, k, high, 0); brace("x", x1 - 1 - (i - x0), z0, k, high, 180); } for (let j = z0; j < z1; j += 5) { brace("z", x1, z1 - 1 - (j - z0), k, high, 90); brace("z", x0, j, k, high, -90); }
    }
  };
  sides(b ? LIFT : 0, s.top, o, nx + o, o, nz + o);
  if (b) { sides(0, LIFT, 0, GX.length - 1, 0, GZ.length - 1); for (const j of [o, nz + o]) for (const i of [0, GX.length - 2]) brace("x", i, j, 0, LIFT, j === o ? 180 : 0); for (const i of [o, nx + o]) for (const j of [0, GZ.length - 2]) brace("z", i, j, 0, LIFT, i === o ? -90 : 90); }
  // Ohne Belag steift eine waagerechte Diagonale das oberste quadratische Feld aus
  if (!layers.includes(s.top)) s.x.forEach((x, i) => s.z.forEach((z, j) => { if (x === z && FLAT.has(x)) put(`${P}horizontaldiagonale_${cm(x)}`, (X[i] + X[i + 1]) / 2, y(s.top), (Z[j] + Z[j + 1]) / 2, turn([Y, 45])); }));
  // Beläge längs, im Feld mit dem Aufstieg hinten ein Durchstieg, seine Klappe wechselt von Lage zu Lage die Seite
  const [ax, az] = access(s), climb = s.ladder && ax >= 0 && layers.length > 0, low = layers.at(-1) ?? 0, free = heavy.some(([i, j]) => i === ax && j === az);
  for (const [n, k] of [...layers].reverse().entries()) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const len = s.x[i], wide = s.z[j], x = (X[i] + X[i + 1]) / 2, hatch = climb && i === ax && j === az && (k !== low || (k <= LIFT && !free)), room = wide - 50, rows = Math.floor(room / 320), rest = room - rows * 320, fill = rest >= 200 && FILL.has(len), all = rows * 320 + (fill ? 190 : 0); let z = (Z[j] + Z[j + 1]) / 2 - all / 2;
    if (hatch) { put(`${P}u_durchstieg_${cm(len)}`, x, y(k) + REST, z + 320, n % 2 ? turn([Y, 180]) : undefined); const gap = (k === low ? deckAt(k) : LIFT * STEP), tilt = Math.max(0.2, Math.acos(Math.min(1, gap / 2150))), side = n % 2 ? -1 : 1, head = x + side * (len / 2 - 130); put("layher_etagenleiter_215", head - side * Math.sin(tilt) * 2150, k === low ? 0 : deckAt(k) - gap, z + 320, turn([[0, 0, 1], (-side * tilt * 180) / Math.PI], [Y, 90])); z += 640; }
    for (let r = hatch ? 2 : 0; r < rows; r++) { put(`${P}u_stahlboden_${cm(len)}x32`, x, y(k) + REST, z + 160); z += 320; } if (fill) put(`${P}u_stahlboden_${cm(len)}x19`, x, y(k) + REST, z + 95);
  }
  // Podest am breiten Fuß: Leiter längs im schmalen Feld, oben drei Beläge bis zur Vorderkante
  if (side) { const x = (GX[0] + GX[1]) / 2, to = GZ[o + 1] - 50; for (let r = 0; r < 3; r++) put(`${P}u_stahlboden_${cm(b)}x32`, x, y(LIFT) + REST, to - 160 - r * 320); const head = to - 960 - 60; put("layher_etagenleiter_215", x, 0, head - Math.sin(0.25) * 2150, turn([[1, 0, 0], (0.25 * 180) / Math.PI])); }
  return out;
}
/** Mitte des vorderen Trägers am Ausleger, an der die Lautsprecher hängen können */
export function armAt(s: Scaffold): Vec3 | null { if (!s.arm) return null; const sum = (l: number[]) => l.reduce((a, b) => a + b, 0), m = Math.floor(s.x.length / 2); return [sum(s.x.slice(0, m)) + s.x[m] / 2 - sum(s.x) / 2, FOOT + s.top * STEP, sum(s.z) / 2 + s.arm]; }

// ---------- Gerüst als Gruppe im Plan ----------
export const needed = (s: Scaffold) => [...new Set(build(s).map((p) => p.part))];
/** Fügt ein Gerüst ein. `part` liefert das Teil aus der Library, `id` neue Kennungen */
export function addScaffold(plan: Plan, s: Scaffold, at: Vec3, rot: Quat, name: string, part: (id: string) => Part | undefined, id: () => string, group = id(), before?: Item): string[] {
  const q = new Quaternion(...rot), set = build(s), lack = needed(s).filter((x) => !plan.parts[x] && !part(x)); if (lack.length) throw new Error(`In der Library fehlen Gerüstteile: ${lack.slice(0, 3).join(", ")}`);
  for (const x of needed(s)) plan.parts[x] ??= structuredClone(part(x)!);
  const items = set.map((p): Item => ({ id: id(), part: p.part, pos: new Vector3(...p.pos).applyQuaternion(q).add(new Vector3(...at)).toArray().map((v) => round(v)) as Vec3, rot: q.clone().multiply(new Quaternion(...p.rot)).normalize().toArray().map((v) => round(v, 1e6)) as Quat, group, ...(before?.option ? { option: before.option } : {}) }));
  plan.items.push(...items); (plan.groups ??= {})[group] = { ...plan.groups[group], name: plan.groups[group]?.name ?? name, scaffold: s }; return items.map((i) => i.id);
}
export interface Standing { scaffold: Scaffold; at: Vec3; rot: Quat; items: Item[]; /** Von Hand geändert: Neuaufbau verwirft das */ touched: boolean }
/** Gerüst einer Gruppe mit seiner Lage. Sie ergibt sich aus der ersten Fußspindel, damit es nach Schieben und Drehen stimmt */
export function scaffoldOf(plan: Plan, group: string): Standing | null {
  const scaffold = tidyScaffold((plan.groups?.[group] as Group | undefined)?.scaffold); if (!scaffold) return null;
  const items = plan.items.filter((i) => i.group === group), set = build(scaffold), n = items.findIndex((i) => i.part === set[0].part); if (n < 0) return null;
  const q = new Quaternion(...items[n].rot).multiply(new Quaternion(...set[0].rot).invert()).normalize(), at = new Vector3(...items[n].pos).sub(new Vector3(...set[0].pos).applyQuaternion(q));
  const touched = items.length !== set.length || set.some((p, k) => items[k].part !== p.part || new Vector3(...p.pos).applyQuaternion(q).add(at).distanceTo(new Vector3(...items[k].pos)) > 3);
  return { scaffold, at: at.toArray() as Vec3, rot: q.toArray() as Quat, items, touched };
}
/** Was am vorderen Träger des Auslegers hängt, mit allem daran */
function onArm(plan: Plan, now: Standing): Item[] {
  const at = armAt(now.scaffold), q = new Quaternion(...now.rot); if (!at) return []; const mine = new Set(now.items.map((i) => i.id)), act = activeItems(plan), all = mates(act, plan.parts);
  const beams = now.items.filter((i) => i.part.includes("_o_gittertraeger_") && Math.abs(new Vector3(...i.pos).sub(new Vector3(...now.at)).applyQuaternion(q.clone().invert()).z - at[2]) < 5).map((i) => i.id), seen = new Set(beams), todo = [...beams];
  for (let x; (x = todo.pop());) for (const m of all) for (const [a, b] of [[m.a.item, m.b.item], [m.b.item, m.a.item]]) if (a === x && !seen.has(b) && !mine.has(b)) { seen.add(b); todo.push(b); }
  return act.filter((i) => seen.has(i.id) && !mine.has(i.id));
}
/** Baut ein Gerüst an derselben Stelle neu auf, was am Ausleger hängt geht mit. Ergebnis: die Kennungen der neuen Teile */
export function rebuild(plan: Plan, group: string, to: Scaffold, part: (id: string) => Part | undefined, id: () => string): string[] | null {
  const now = scaffoldOf(plan, group), s = tidyScaffold(to); if (!now || !s) return null; const lack = needed(s).filter((x) => !plan.parts[x] && !part(x)); if (lack.length) return null;
  const from = armAt(now.scaffold), goal = armAt(s), hung = from && goal ? onArm(plan, now) : []; if (from && goal) { const by = new Vector3(...goal).sub(new Vector3(...from)).applyQuaternion(new Quaternion(...now.rot)); for (const i of hung) i.pos = new Vector3(...i.pos).add(by).toArray().map((v) => round(v)) as Vec3; }
  const old = new Set(now.items.map((i) => i.id)), where = plan.items.findIndex((i) => old.has(i.id)); plan.items = plan.items.filter((i) => !old.has(i.id)); for (const i of plan.items) if (i.links) { i.links = i.links.filter((l) => !old.has(l.to)); if (!i.links.length) delete i.links; }
  const ids = addScaffold(plan, s, now.at, now.rot, "Gerüst", part, id, group, now.items[0]), mine = plan.items.splice(plan.items.length - ids.length); plan.items.splice(where, 0, ...mine); return ids;
}

// Line-Array: Flugrahmen und die Elemente darunter als ein System. Liest es aus dem Plan, stellt Loch und Winkel ein und leitet die Aufbauanleitung ab.
// Beschreibung: docs/line-array.md
import { Matrix4, Quaternion, Vector3 } from "three";
import { axesOf, link, setAxis, swing } from "./axes.ts";
import { slopes, strike, type Listen } from "./floor.ts";
import { controls, limit, setValue, under, valueOf, type Control } from "./joints.ts";
import { extent, newId, type Item, type Joint, type Part, type Vec3 } from "./plan.ts";
import { attach, mates, moved, worldDocks, type Mate, type Pose } from "./snap.ts";
import { position, type Line, type Sound } from "./sound.ts";

type Parts = Record<string, Part>;
const v = (a: Vec3) => new Vector3(...a), DEG = 180 / Math.PI, near = (n: number) => Math.round(n * 10) / 10 + 0;
const RIG = /^rig-/;
/** Drehpunkt eines Teils zum nächsten darunter */
const splayOf = (p: Part): Joint | undefined => p.motion?.find((j) => j.type === "hinge" && p.docks.some((d) => d.part === j.id && RIG.test(d.system)));
const slotOf = (p: Part): Control | undefined => controls(p).find((c) => c.type === "slide" && !!c.step && p.docks.some((d) => onSlot(p, c, d)));
/** Aufhängung im wählbaren Loch, auch über einen Lastbügel, der sich darin dreht */
const onSlot = (p: Part, c: Control, d: { system: string; part?: string }) => d.system === "hang" && under(p, d.part, new Set([c.id]));
/** Mitte des Lochs: Drehachse des Lastbügels, ohne ihn der Anschlagpunkt selbst */
const holeOf = (p: Part, c: Control): Vec3 => { const d = p.docks.find((k) => onSlot(p, c, k))!; return d.part === c.id ? d.origin : p.motion!.find((j) => j.id === d.part)!.origin; };

export interface LineArray {
  frame: Item; modules: Item[];
  /** Kompressionsrahmen unter dem untersten Element */
  press?: Item;
  /** Haken, an denen der Rahmen hängt */
  hooks: Mate[];
  /** hängt an genau einem Haken im wählbaren Loch und pendelt aus */
  free: boolean;
}
/** Alle Teile eines Arrays von oben nach unten */
export const itemsOf = (a: LineArray): Item[] => [a.frame, ...a.modules, ...(a.press ? [a.press] : [])];
/** Das Line-Array, zu dem ein Teil gehört */
export function arrayOf(id: string, items: Item[], parts: Parts, all: Mate[] = mates(items, parts)): LineArray | null {
  const byId = new Map(items.map((i) => [i.id, i])), rig = all.filter((m) => RIG.test(m.system)), seen = [id], me = byId.get(id); if (!me || !parts[me.part]?.docks.some((d) => RIG.test(d.system))) return null;
  for (const x of seen) for (const m of rig) for (const [a, b] of [[m.a, m.b], [m.b, m.a]]) if (a.item === x && !seen.includes(b.item)) seen.push(b.item);
  const frame = seen.map((x) => byId.get(x)!).find((i) => slotOf(parts[i.part])); if (!frame) return null;
  const modules: Item[] = []; let press: Item | undefined;
  for (let at = frame; ;) {
    const next = rig.flatMap((m) => m.a.item === at.id ? [m.b.item] : m.b.item === at.id ? [m.a.item] : []).find((x) => x !== frame.id && !modules.some((i) => i.id === x)); if (!next) break;
    at = byId.get(next)!; if (parts[at.part].press) { press = at; break; } modules.push(at);
  }
  const fp = parts[frame.part], slot = slotOf(fp)!, inSlot = (e: { part?: string }) => under(fp, e.part, new Set([slot.id])), own = (m: Mate) => m.a.item === frame.id ? m.a : m.b, at = (m: Mate) => own(m) === m.a ? m.b.item : m.a.item;
  // Je Haken eine Verbindung. Am Rand liegen das wählbare und ein festes Loch übereinander, dann zählt das wählbare
  const hooks = all.filter((m) => m.system === "hang" && (m.a.item === frame.id || m.b.item === frame.id)).sort((a, b) => +inSlot(own(b)) - +inSlot(own(a))).filter((m, k, l) => l.findIndex((x) => at(x) === at(m)) === k);
  return modules.length ? { frame, modules, ...(press ? { press } : {}), hooks, free: hooks.length === 1 && inSlot(own(hooks[0])) } : null;
}

export interface Setup {
  /** Loch am Flugrahmen, 1 ist vorn */
  hole: number;
  /** Winkel über jedem Element in Grad: der erste zwischen Rahmen und Element 1 */
  pins: number[];
  /** Teil des Kompressionsrahmens: Das Array hängt gerade und wird danach gespannt. Ohne Angabe hängt es auf Zug */
  press?: string;
}
/** Raster eines Winkels: Zahl der Rasten und Schritt */
export interface Pin { min: number; max: number; step: number }
const pinOf = (p: Part): Pin | null => { const j = splayOf(p); return j ? { min: j.min, max: j.max, step: j.step ?? 1 } : null; };
/** Möglicher Winkel über Element `i`. null: nicht verstellbar */
export const pin = (a: LineArray, parts: Parts, i: number) => pinOf(parts[(i ? a.modules[i - 1] : a.frame).part]);
export function holes(a: LineArray, parts: Parts) { const c = slotOf(parts[a.frame.part])!; return { count: Math.round((c.max - c.min) / c.step!) + 1, step: c.step!, control: c }; }
export function setupOf(a: LineArray, parts: Parts): Setup {
  const c = slotOf(parts[a.frame.part])!, at = (i: Item) => { const j = splayOf(parts[i.part]); return j ? i.joints?.[j.id] ?? 0 : 0; };
  return { hole: Math.round((valueOf(c, a.frame) - c.min) / c.step!) + 1, pins: [a.frame, ...a.modules.slice(0, -1)].map(at), ...(a.press ? { press: a.press.part } : {}) };
}
/** Kompressionsrahmen, der an dieses Array passt. null: Der Hersteller bietet keinen an, oder die Library kennt ihn noch nicht */
export function pressFor(a: LineArray, parts: Parts, more: Iterable<Part>): Part | null {
  const rig = new Set(parts[(a.modules.at(-1) ?? a.frame).part].docks.filter((d) => RIG.test(d.system)).map((d) => d.system)); if (a.press) return parts[a.press.part];
  for (const p of more) if (p.press && p.docks.some((d) => rig.has(d.system))) return p; return null;
}
/** Weiteres Element wie das unterste. Zu Vervielfältigung und Baugruppe gehört es erst, wenn es dort sitzt */
const another = (i: Item): Item => { const { links, twin, asm, locked, joints, ...rest } = structuredClone(i); return { ...rest, id: newId() }; };
const withSplay = (i: Item, p: Part, deg: number): Item => { const j = splayOf(p); return j ? { ...i, joints: { ...i.joints, [j.id]: limit({ ...j, endless: false }, deg) } } : i; };

/**
 * Baut das Array mit neuer Einstellung auf. Ergebnis: Rahmen und Elemente in neuer Lage; vorhandene Elemente behalten ihre Kennung.
 * Hängt der Rahmen an einem Haken, bleibt der Haken, wo er ist, und das Array pendelt aus. Sonst bleibt der Rahmen stehen, `tilt` neigt ihn.
 */
export function arrange(a: LineArray, to: Setup, items: Item[], parts: Parts, tilt?: number): Item[] {
  const slot = slotOf(parts[a.frame.part])!, value = slot.min + (Math.max(1, Math.min(holes(a, parts).count, to.hole)) - 1) * slot.step!;
  let frame = withSplay({ ...a.frame, joints: setValue(slot, a.frame, value) }, parts[a.frame.part], to.pins[0] ?? 0);
  if (a.free) { const m = a.hooks[0], own = m.a.item === frame.id ? m.a.id : m.b.id, eye = worldDocks([frame], parts).find((d) => d.dock.id === own)!.at; frame = { ...frame, pos: v(frame.pos).add(m.at).sub(eye).toArray() as Vec3 }; }
  else if (tilt !== undefined && !a.hooks.length) { const x = new Vector3(1, 0, 0).applyQuaternion(new Quaternion(...frame.rot)); frame = { ...frame, ...moved([frame], new Quaternion().setFromAxisAngle(x, (tilt - tiltOf(frame)) / DEG), v(frame.pos), v(frame.pos)).get(frame.id)! }; }
  const set: Item[] = [frame];
  for (let i = 0; i < to.pins.length; i++) {
    const old = a.modules[i], base = old ?? another(a.modules.at(-1)!), last = set.at(-1)!;
    const next = withSplay({ ...base, pos: [0, 0, 0], rot: last.rot }, parts[base.part], to.pins[i + 1] ?? 0);
    const pose = attach(next, last, set, parts); if (!pose) break; set.push({ ...next, ...pose });
  }
  if (to.press && parts[to.press]) {
    const last = set.at(-1)!, old = a.press?.part === to.press ? a.press : null, { joints: _, ...base } = old ?? another({ ...a.modules.at(-1)!, part: to.press }), next: Item = { ...base, pos: [0, 0, 0], rot: last.rot }, pose = attach(next, last, set, parts); if (pose) set.push({ ...next, ...pose });
  }
  if (a.free) { const m = a.hooks[0], up = items.find((i) => i.id === (m.a.item === frame.id ? m.b.item : m.a.item))!, now = swing(frame.id, [up, ...set], parts); for (const i of set) Object.assign(i, now.get(i.id) ?? {}); }
  // Fest verbunden wie das übrige Array
  if (itemsOf(a).some((i) => i.links?.length)) { const fresh = new Set(set.filter((i) => !itemsOf(a).some((m) => m.id === i.id)).map((i) => i.id)); for (const m of mates(set, parts)) if (RIG.test(m.system) && (fresh.has(m.a.item) || fresh.has(m.b.item))) link(set, m, true); }
  for (const i of set) for (const [k, x] of Object.entries(i.joints ?? {})) if (!x) { const { [k]: _, ...rest } = i.joints!; if (Object.keys(rest).length) i.joints = rest; else delete i.joints; }
  return set;
}
/** Trägt das Ergebnis von `arrange` in den Plan ein: vorhandene Teile an Ort und Stelle, neue dazu, entfallene weg */
export function place(items: Item[], a: LineArray, set: Item[]): void {
  const now = new Map(set.map((i) => [i.id, i]));
  for (const m of itemsOf(a)) if (!now.has(m.id)) { items.splice(items.findIndex((i) => i.id === m.id), 1); for (const i of items) if (i.links) { i.links = i.links.filter((l) => l.to !== m.id); if (!i.links.length) delete i.links; } }
  for (const i of items) { const n = now.get(i.id); if (!n) continue; for (const k of ["joints", "links"] as const) if (!n[k]) delete i[k]; Object.assign(i, n); if (i.links) { const have = new Set(items.map((x) => x.id)); i.links = i.links.filter((l) => have.has(l.to) || now.has(l.to)); if (!i.links.length) delete i.links; } now.delete(i.id); }
  items.push(...now.values());
}
const rise = (i: Pose) => Math.asin(Math.max(-1, Math.min(1, new Vector3(0, 0, 1).applyQuaternion(new Quaternion(...i.rot)).y)));
/** Neigung nach vorn unten in Grad, gegenüber der Waagerechten */
export const tiltOf = (i: Pose) => near(-rise(i) * DEG);

export interface Element { id: string; part: Part; /** Winkel zum Teil darüber */ pin: number; /** Neigung gegenüber der Waagerechten, negativ zeigt nach unten */ angle: number;
  /** Umriss in der Seitenansicht, in m: vorn oben, vorn unten, hinten unten, hinten oben */ shape: [number, number][];
  /** Bolzen vorn und hinten, über die es am Teil darüber sitzt */ front: [number, number]; rear: [number, number] }
export interface Side {
  /** Nullpunkt der Seitenansicht im Raum: `u` zählt ab hier nach vorn, Höhen sind echte Höhen */
  origin: Vector3; ahead: Vector3;
  frame: { angle: number; bar: [[number, number], [number, number]]; holes: [number, number][]; hole: number };
  elements: Element[]; lines: Line[]; kg: number; open: number; center: [number, number];
  /** Unterkante und Oberkante in m */ low: number; high: number;
  /** Lasten bei zwei Aufhängungen im ersten und letzten Loch, kg */ two: { front: number; rear: number };
  /** Kompression: Rahmen unter dem untersten Element, Kette von der Lochschiene zu seinem Schäkel und höchste Kraft in kg */ press?: { part: Part; shape: [number, number][]; chain: [[number, number], [number, number]]; max: number };
  /** Höchste Last am gewählten Loch laut Hersteller */ limit?: number; twoLimit?: number;
}
/** Kompressionskette im Raum: hinten unten an der Lochschiene bis zum Schäkel am Kompressionsrahmen. Lage an der Schiene aus der Zeichnung abgelesen */
export function chainOf(frame: Item, press: Item, parts: Parts): [Vector3, Vector3] {
  const fp = parts[frame.part], out = (i: Item, p: Vector3) => p.applyQuaternion(new Quaternion(...i.rot)).add(v(i.pos)), grip = parts[press.part].docks.find((d) => d.system === "hang");
  return [out(frame, new Vector3(0, holeOf(fp, slotOf(fp)!)[1] - 60, extent(fp).min[2] + 20)), out(press, grip ? v(grip.origin) : new Vector3(0, 0, extent(parts[press.part]).min[2]))];
}
/** Seitenansicht eines Arrays in Metern */
export function sideOf(set: Item[], parts: Parts, to: Setup): Side {
  const [frame, ...rest] = set, modules = rest.filter((i) => !parts[i.part].press), press = rest.find((i) => parts[i.part].press), fp = parts[frame.part], q = new Quaternion(...frame.rot), ahead = new Vector3(0, 0, 1).applyQuaternion(q).setY(0).normalize(), origin = v(frame.pos).setY(0);
  const flat = (p: Vector3): [number, number] => [p.clone().sub(origin).dot(ahead) / 1000, p.y / 1000], place = (i: Item) => new Matrix4().compose(v(i.pos), new Quaternion(...i.rot), new Vector3(1, 1, 1)), at = (i: Item, p: Vec3) => flat(v(p).applyMatrix4(place(i)));
  const slot = slotOf(fp)!, n = Math.round((slot.max - slot.min) / slot.step!) + 1, eye = holeOf(fp, slot), dir = v(slot.joints[0].axis), holeAt = (k: number) => at(frame, v(eye).addScaledVector(dir, slot.min + k * slot.step!).toArray() as Vec3), fe = extent(fp), mid = (fe.min[1] + fe.max[1]) / 2;
  let kg = 0, open = 0; const c: [number, number] = [0, 0];
  for (const i of set) { const p = parts[i.part], { min, max } = extent(p); if (!p.weightKg) { open++; continue; } const x = at(i, [0, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]); kg += p.weightKg; c[0] += x[0] * p.weightKg; c[1] += x[1] * p.weightKg; }
  if (kg) { c[0] /= kg; c[1] /= kg; }
  const elements = modules.map((i, k): Element => {
    const p = parts[i.part], { min, max } = extent(p), over = k ? modules[k - 1] : frame, joint = splayOf(parts[over.part]), taper = (max[2] - min[2]) * Math.tan(((splayOf(p)?.max ?? 0) / 2) / DEG);
    const hinge = joint ? at(over, joint.origin) : at(i, [0, max[1], max[2]]);
    return { id: i.id, part: p, pin: to.pins[k], angle: near(-tiltOf(i)), front: hinge, rear: at(i, [0, max[1] + 8, min[2] + 25]), shape: [at(i, [0, max[1], max[2]]), at(i, [0, min[1], max[2]]), at(i, [0, min[1] + taper, min[2]]), at(i, [0, max[1] - taper, min[2]])] };
  });
  const lines = modules.map((i): Line => { const p = parts[i.part], { max } = extent(p), [u, y] = at(i, [0, 0, max[2]]); return { u, y, dir: rise(i), h: (p.sound?.height ?? p.size[1]) / 1000 }; });
  const first = holeAt(0), last = holeAt(n - 1), rear = Math.min(1, Math.max(0, (first[0] - c[0]) / (first[0] - last[0] || 1))), ys = elements.flatMap((e) => e.shape.map((s) => s[1]));
  const pp = press && parts[press.part], chain = press && chainOf(frame, press, parts);
  const load = fp.loads?.find((l) => !l.held && l.curve?.by === "joint"), pair = fp.loads?.find((l) => l.held === 2)?.kg ?? fp.loadKg, shown = slot.min + (to.hole - 1) * slot.step! + slot.zero, curve = load?.curve?.points;
  return { origin, ahead, frame: { angle: near(-tiltOf(frame)), bar: [at(frame, [0, mid, fe.max[2]]), at(frame, [0, mid, fe.min[2]])], holes: Array.from({ length: n }, (_, k) => holeAt(k)), hole: to.hole }, elements, lines, kg: near(kg), open, center: c, low: Math.min(...ys), high: Math.max(first[1], last[1]),
    ...(pp && press ? { press: { part: pp, shape: ([[1, -15], [1, -61], [-1, -61], [-1, -15]] as const).map(([z, y]) => at(press, [0, y, z > 0 ? extent(pp).max[2] : extent(pp).min[2]])), chain: chain!.map(flat) as [[number, number], [number, number]], max: pp.press! } } : {}),
    two: { front: near(kg * (1 - rear)), rear: near(kg * rear) }, ...(curve ? { limit: curve.find(([x]) => shown <= x + 0.01)?.[1] ?? 0 } : fp.loadKg ? { limit: fp.loadKg } : {}), ...(pair ? { twoLimit: pair } : {}) };
}

/** Wo die Achse jedes Elements auf Ohrhöhe über dem Boden trifft, in m ab dem Array. null: zielt nicht dorthin */
export const hits = (s: Side, listen: Listen) => s.lines.map((l) => strike(listen, l.u, l.y, l.dir));

export interface Guide { parts: { name: string; count: number }[]; rows: { no: number; name: string; pin: number; angle: number; distance: string; compensation?: string }[]; coupling?: string; steps: string[]; checks: string[] }
const deg = (x: number) => `${x.toLocaleString("de").replace("-", "−")}°`, m = (x: number) => `${x.toLocaleString("de", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`, kilo = (x: number) => `${x.toLocaleString("de", { maximumFractionDigits: 1 })} kg`;
/** Programm des Herstellers, das den Aufbau prüft. Ältere Pläne nennen es noch nicht */
export const plannerOf = (frame: Part) => frame.planner ?? (frame.id.startsWith("dbtechnologies_") ? "dBTechnologies Composer" : "Programm des Herstellers");
/** Aufbauanleitung für ein geflogenes Array. Ablauf nach Handbuch VIO L208 und Rigging manual GSL/KSL, in eigenen Worten */
export function guide(s: Side, frame: Part, to: Setup, listen: Listen, hooks: number): Guide {
  const n = s.elements.length, aim = hits(s, listen), snd: Sound | undefined = s.elements[0].part.sound, count = new Map<string, number>([[frame.name, 1]]); for (const e of s.elements) count.set(e.part.name, (count.get(e.part.name) ?? 0) + 1);
  const blocks: [number, number][] = []; for (let i = 1; i <= n; i += 4) blocks.push([i, Math.min(n, i + 3)]);
  const c = s.press; if (c) count.set(c.part.name, 1);
  const two = hooks > 1, name = (a: number, b: number) => a === b ? `Element ${a}` : `Element ${a} bis ${b}`, hookAt = s.frame.holes[to.hole - 1][1];
  return {
    parts: [...count].map(([name, count]) => ({ name, count })), ...(snd?.coupling ? { coupling: position(snd.coupling, n) } : {}),
    rows: s.elements.map((e, i) => { const d = aim[i], far = d === null || d > listen.to; return { no: i + 1, name: e.part.name, pin: e.pin, angle: e.angle, distance: far ? `über ${m(listen.to).replace(",00", "")} hinaus` : m(d!), ...(e.part.sound?.compensation ? { compensation: position(e.part.sound.compensation, far ? listen.to : d!) } : {}) }; }),
    steps: [
      `Löcher, Winkel und Lasten mit dem Programm des Herstellers prüfen${frame.planner || frame.id.startsWith("dbtechnologies_") ? ` (${plannerOf(frame)})` : ""}. Weicht es ab, gilt dessen Ergebnis.`,
      `Elemente in der Reihenfolge der Tabelle bereitstellen, Element 1 hängt oben. ${c ? "Hinten die Winkel der Tabelle im unteren Lochfeld stecken (Bolzen 3), die Bolzen 1 und 2 bleiben im oberen Lochfeld bei 0° und 2°." : "Hinten je einen Bolzen in das Winkelloch stecken, vorn die Bügel aufstellen und sichern."}`,
      snd?.coupling ? `Strom, Signal und RDNet verbinden, solange alles unten steht. Schalter nach Tabelle einstellen, Speaker Coupling bei ${n} Elementen auf ${position(snd.coupling, n)}.` : "Elemente verkabeln, solange alles unten steht. Belegung und Zahl je Endstufe stehen im Handbuch des Herstellers.",
      `Flugrahmen auf Element 1 setzen: vorn beide Bolzen, hinten den Bolzen in das Loch ${deg(to.pins[0])}.`,
      two ? `Aufhängungen in Loch 1 (vorn) und Loch ${s.frame.holes.length} (hinten) einsetzen. Vorn hängen etwa ${kilo(s.two.front)}, hinten ${kilo(s.two.rear)}.` : `Aufhängung in Loch ${to.hole} einsetzen, gezählt von vorn. Der Haken hängt mittig, vor dem Anheben die Verschlüsse prüfen.`,
      ...(c ? ["Kompressionskette hinten an der Lochschiene einhängen. Das Kettenglied für den Hebelzug an die Stelle setzen, die das Programm des Herstellers nennt."] : []),
      ...blocks.map(([a, b], k) => k === 0 ? `${name(a, b)} anheben, bis die Last frei hängt. Alle Bolzen prüfen: ganz eingeschoben und verriegelt.` : `${name(a, b)} darunter fahren, absenken und an Element ${a - 1} ansetzen: erst vorn, dann hinten im Loch ${c ? "0°. Das Array hängt noch gerade" : deg(s.elements[a - 1].pin)}. Die Last bleibt dabei am Zug. Danach wieder anheben und prüfen.`),
      ...(c ? [`Kompressionsrahmen unter Element ${n} ansetzen: vorn beide Bolzen, hinten den Splay Link im Loch 0°. Hebelzug zwischen Kettenglied und Schäkel des Rahmens einhängen.`, `Array mit dem Hebelzug spannen, bis alle Winkel erreicht sind, höchstens ${kilo(c.max)} Kompressionskraft. Nennt das Programm des Herstellers Elemente, die so nicht schließen, diese vorher einzeln auf Zug stecken.`, "Das zweite Kettenende des Rahmens als Sicherung in die Kompressionskette einhängen, nicht in die Lastkette des Hebelzugs."] : []),
      `Neigung mit dem Neigungsmesser prüfen: Flugrahmen ${deg(s.frame.angle)}, unterstes Element ${deg(s.elements[n - 1].angle)} gegenüber der Waagerechten.`,
      `Auf Höhe fahren: Aufhängung am Flugrahmen ${m(hookAt)}, Unterkante ${m(s.low)} über dem Boden.`,
      `Zweite Sicherung anbringen und das Array gegen Verdrehen und Wind sichern.`,
      ...(c ? ["Beim Abbau zuerst etwa 30 cm über dem Boden mit dem Hebelzug entspannen, bis das Array gerade hängt. Erst danach die Elemente lösen."] : []),
    ],
    checks: [...slopes(listen).slice(0, 4).map((x) => `Boden von ${m(x.from)} bis ${m(x.to)}: ${deg(Math.round(x.deg * 10) / 10)}, ${x.rise > 0 ? "steigt" : "fällt"} um ${m(Math.abs(x.rise))}.`), `Gewicht ${s.open ? "mindestens " : ""}${kilo(s.kg)}${s.open ? `, ${s.open} Teile ohne Gewichtsangabe` : ""}, ohne Aufhängung, Kabel und Sicherung.`,
      ...(c ? ["Auf Kompression aufgebaut. Die nötige Kraft rechnet Vision nicht, sie steht im Programm des Herstellers."] : []),
      ...(two ? (s.twoLimit ? [`An zwei Aufhängungen trägt der Rahmen laut Hersteller bis ${kilo(s.twoLimit)}.`] : []) : s.limit ? [`In Loch ${to.hole} trägt der Rahmen laut Hersteller bis ${kilo(s.limit)}.`] : []),
      ...(frame.loads ?? []).flatMap((l) => (l.note && !l.curve && !l.held ? [`${l.note.replace(/\.$/, "")}.`] : []))],
  };
}

/**
 * Neigt ein Array an zwei Aufhängungen: Es dreht sich um die vordere, der hintere Kettenzug fährt nach. Seine Aufhängung rutscht dabei
 * um die wenigen Millimeter mit, die der hintere Punkt nach vorn oder hinten wandert, damit die Kette senkrecht bleibt.
 */
export function tiltTwo(a: LineArray, tilt: number, items: Item[], parts: Parts): { poses: Map<string, Pose> } | { why: string } {
  if (a.hooks.length !== 2) return { why: "Dafür braucht das Array zwei Aufhängungen" };
  const set = itemsOf(a), mine = new Set(set.map((i) => i.id)), ahead = new Vector3(0, 0, 1).applyQuaternion(new Quaternion(...a.frame.rot)), up = (m: Mate) => (m.a.item === a.frame.id ? m.b.item : m.a.item);
  const [front, rear] = [...a.hooks].sort((x, y) => y.at.dot(ahead) - x.at.dot(ahead)), turn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0).applyQuaternion(new Quaternion(...a.frame.rot)), (tilt - tiltOf(a.frame)) / DEG);
  const poses = moved(set, turn, front.at, front.at), way = rear.at.clone().sub(front.at).applyQuaternion(turn).add(front.at).sub(rear.at), rest = items.filter((i) => !mine.has(i.id)), joints = mates(rest, parts);
  // Vom hinteren Haken nach oben bis zur Traverse
  const byId = new Map(rest.map((i) => [i.id, i])), fixed = (id: string) => parts[byId.get(id)!.part].docks.some((d) => /^(truss|allround)-/.test(d.system)), strand = [up(rear)]; let motor: Item | null = null;
  for (const x of strand) { const i = byId.get(x)!; if (!motor && parts[i.part].strands?.length) motor = i; for (const m of joints) for (const [p, q] of [[m.a, m.b], [m.b, m.a]]) if (p.item === x && !strand.includes(q.item) && !fixed(q.item)) strand.push(q.item); }
  if (!motor) return { why: "Hinten hängt das Array an keinem Kettenzug. Mit fester Länge lässt sich die Neigung nicht einstellen" };
  if (strand.includes(up(front))) return { why: "Beide Aufhängungen hängen am selben Zug" };
  if ([...set, ...strand.map((x) => byId.get(x)!)].some((i) => i.locked)) return { why: "Daran sitzt ein gesperrtes Teil" };
  const c = controls(parts[motor.part]).find((x) => x.type === "slide"), axis = c && axesOf(motor.id, rest, parts, joints).find((x) => x.key === `${motor!.id}/${c.id}`); if (!axis) return { why: "Der hintere Kettenzug lässt sich nicht verstellen" };
  // Die Kette hält an jeder Stelle, die Rasten des Reglers gelten hier nicht
  const free = { ...axis, step: undefined, control: { ...axis.control!, step: undefined, joints: axis.control!.joints.map((j) => ({ ...j, step: undefined })) } };
  const at = byId.get(up(rear))!.pos[1], lifts = [1, -1].map((s) => { const p = setAxis(free, axis.value + s * way.y, rest, parts, joints), y = p.get(up(rear))?.pos[1] ?? at; return { p, off: Math.abs(y - at - way.y) }; }).sort((x, y) => x.off - y.off)[0];
  if (lifts.off > 1) return { why: "Der hintere Kettenzug ist am Ende seines Wegs" };
  const side = way.clone().setY(0), hold = (l: Item[]) => mates(l, parts).filter((m) => strand.includes(m.a.item) !== strand.includes(m.b.item)).length, was = hold(rest);
  for (const x of strand) { const i = byId.get(x)!, p = lifts.p.get(x) ?? { pos: i.pos, rot: i.rot }; lifts.p.set(x, { ...p, pos: clean(v(p.pos).add(side)) }); }
  if (hold(rest.map((i) => ({ ...i, ...lifts.p.get(i.id) }))) < was) return { why: "Die hintere Aufhängung kann an der Traverse nicht nachrutschen. Sie muss an einer Traverse in Richtung des Arrays sitzen" };
  for (const [id, p] of lifts.p) poses.set(id, p);
  return { poses };
}
const clean = (p: Vector3) => p.toArray().map((x) => Math.round(x * 100) / 100 + 0) as Vec3;

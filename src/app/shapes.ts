// Formen für Teile ohne Modelldatei: Kasten nach Maß und die Beispielteile.
import { AdditiveBlending, BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, PlaneGeometry, Quaternion, type Texture, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Form } from "./forms.ts";
import type { Face } from "../core/panel.ts";
import { isSys } from "../core/sysboxx.ts";
import { holes, made, sysboxx } from "./made.ts";
import { shot } from "../core/effects.ts";
import { direction, GREEN, laser, rays, SHEETS, tone } from "../core/laser.ts";
import { extent, type Item, type Joint, type Part, type Shape, type Vec3 } from "../core/plan.ts";
import { HOOK } from "../core/gear.ts";
import { colour, cut, DOOR, optics, outline, panTilt, settings, SIDES, type Cut, headsOf, type Light } from "../core/light.ts";
import { jointMatrix } from "../core/joints.ts";
import { TRUSS } from "../core/parts.ts";

const mat = (color: number, metalness = 0, roughness = 0.7) => new MeshStandardMaterial({ color, metalness, roughness });
const ALU = mat(0xb9bec6, 0.35, 0.45), BOX = mat(0x5b6474), BLACK = mat(0x20242b), DECK = mat(0x1d1b1a), LENS = new MeshBasicMaterial({ color: 0xfff1cf }), CASE = mat(0x262a31), GRILLE = mat(0x14171c, 0.2, 0.9), SHEET = new MeshStandardMaterial({ color: 0x3a4150, transparent: true, opacity: 0.38, roughness: 0.9, side: DoubleSide, depthWrite: false });
ALU.name = "alu";
/** Lichtkegel: Spitze oben, Höhe und Radius 1, zum Ende hin schwächer */
const BEAM = new MeshBasicMaterial({ color: 0xffe2a6, transparent: true, opacity: 1, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, vertexColors: true });
const BEAM_SHAPE = new ConeGeometry(1, 1, 32, 1, true).translate(0, -0.5, 0);
{ const p = BEAM_SHAPE.getAttribute("position"), c: number[] = []; for (let i = 0; i < p.count; i++) { const k = p.getY(i) > -0.5 ? 1 : 0.06; c.push(k, k, k); } BEAM_SHAPE.setAttribute("color", new Float32BufferAttribute(c, 3)); }

function tube(a: Vec3, b: Vec3, r: number): BufferGeometry {
  const A = new Vector3(...a), d = new Vector3(...b).sub(A), len = d.length();
  return new CylinderGeometry(r, r, len, 12).translate(0, len / 2, 0).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.divideScalar(len))).translate(A.x, A.y, A.z);
}
/** Vier Gurte und Streben entlang x von x0 bis x1 */
function trussRun(x0: number, x1: number): BufferGeometry[] {
  const c = TRUSS.chord, out: BufferGeometry[] = [];
  for (const y of [-c, c]) for (const z of [-c, c]) out.push(tube([x0, y, z], [x1, y, z], TRUSS.tube));
  const len = x1 - x0, n = Math.max(1, Math.round((len - 80) / 480)), s = (len - 80) / n;
  for (const f of [-1, 1]) for (let i = 0; i < n; i++) {
    const a = x0 + 40 + i * s, m = a + s / 2, b = a + s;
    out.push(tube([a, -c, f * c], [m, c, f * c], 10), tube([m, c, f * c], [b, -c, f * c], 10), tube([a, f * c, -c], [m, f * c, c], 10), tube([m, f * c, c], [b, f * c, -c], 10));
  }
  for (const x of [x0 + 40, x1 - 40]) out.push(tube([x, -c, -c], [x, -c, c], 10), tube([x, c, -c], [x, c, c], 10), tube([x, -c, -c], [x, c, -c], 10), tube([x, -c, c], [x, c, c], 10));
  return out;
}

/** Teil mit Richtung: `pan` dreht um die Hochachse, `tilt` kippt. Ohne Ziel zeigt das Licht nach unten. */
function lamp(p: Part, kind: Shape): Group {
  const g = new Group(), pan = new Group(), tilt = new Group(), [w, h, d] = p.size, box = (x: number, y: number, z: number, at: Vec3) => new BoxGeometry(x, y, z).translate(...at);
  pan.name = "pan"; tilt.name = "tilt"; g.add(pan); pan.add(tilt);
  const hook = box(60, 80, 50, [0, -20, 0]); let head: BufferGeometry[], yoke: BufferGeometry[], fixed = [hook], glass: BufferGeometry[], out: number, y: number;
  if (kind === "movinghead") {
    const base = h * 0.22, r = Math.min(w * 0.36, d * 0.62), long = h * 0.62; y = -HOOK - h + r * 1.05 + (long - r) * 0.42; out = long * 0.56;
    fixed.push(box(w, base, d, [0, -HOOK - base / 2, 0]));
    const arm = -y - HOOK - base; yoke = [-1, 1].map((s) => box(w * 0.09, arm + r * 0.7, d * 0.5, [s * w * 0.455, (arm - r * 0.7) / 2, 0])); yoke.push(box(w, 24, d * 0.5, [0, arm - 6, 0]));
    head = [new CylinderGeometry(r, r * 0.94, long * 0.72, 28).translate(0, -long * 0.2, 0), new CylinderGeometry(r * 0.7, r, long * 0.28, 28).translate(0, long * 0.3, 0)];
    glass = [new CylinderGeometry(r * 0.86, r * 0.86, 6, 28).translate(0, -out - 2, 0)];
  } else if (kind === "blinder") {
    y = -HOOK - h / 2; out = d / 2; const r = Math.min(w, h) * 0.2;
    yoke = [-1, 1].map((s) => box(10, h / 2 + 20, 40, [s * (w / 2 + 8), h / 4, 0])); yoke.push(box(w + 26, 10, 40, [0, h / 2 + 20, 0]));
    head = [box(w, d, h, [0, 0, 0])]; glass = [-1, 1].flatMap((a) => [-1, 1].map((b) => new CylinderGeometry(r, r, 8, 24).translate(a * w * 0.24, -out - 2, b * h * 0.24)));
  } else {
    // Stufenlinse: Gehäuse in Lichtrichtung, Größe aus Breite und Höhe
    const long = Math.min(h * 0.7, 330), r = w * 0.38; y = -HOOK - h + long * 0.62; out = long * 0.6;
    const arm = -y - HOOK; yoke = [-1, 1].map((s) => box(12, arm + 10, 42, [s * (w / 2 - 6), arm / 2, 0])); yoke.push(box(w, 12, 42, [0, arm, 0]));
    head = [new CylinderGeometry(r * 0.92, r, long, 28).translate(0, 0, 0), box(w * 0.86, long * 0.5, r * 1.7, [0, long * 0.2, 0])]; glass = [new CylinderGeometry(r * 0.86, r * 0.86, long * 0.2, 28).translate(0, -out + long * 0.02, 0)];
  }
  pan.position.y = y;
  g.add(new Mesh(mergeGeometries(fixed), BLACK)); pan.add(new Mesh(mergeGeometries(yoke), BLACK));
  const lens = new Mesh(mergeGeometries(glass), LENS), beam = new Mesh(BEAM_SHAPE, BEAM); lens.name = "lens"; lens.userData = { r: kind === "blinder" ? Math.min(w, h) * 0.44 : kind === "movinghead" ? Math.min(w * 0.36, d * 0.62) * 0.8 : w * 0.31, out: out + 6 }; beam.name = "beam"; beam.position.y = -out - 4; beam.raycast = () => {};
  tilt.add(new Mesh(mergeGeometries(head), BLACK), lens, beam);
  return g;
}
/** Setzt Linse und Lichtkegel in das Lampenmodell der Library. Die Gruppe `tilt` sitzt im Drehpunkt und leuchtet wie bei den eigenen Formen nach -y */
export function mountLamp(body: Object3D, p: Part) {
  for (const [k, h] of headsOf(p).entries()) mountHead(body, h, k);
}
function mountHead(body: Object3D, p: Part, k: number) {
  const rig = p.rig, node = rig && body.getObjectByName(rig.tilt.id); if (!rig || !node) return;
  const tilt = new Group(), out = rig.lens.origin[2] - rig.tilt.origin[2] + 2, glow = shining(node), lens: Mesh = new Mesh(new CylinderGeometry(rig.lens.r, rig.lens.r, 1, 40).translate(0, -out, 0), LENS), beam = new Mesh(BEAM_SHAPE, BEAM);
  tilt.name = k ? `tilt${k}` : "tilt"; tilt.rotation.x = -Math.PI / 2; tilt.scale.setScalar(0.001); tilt.position.set(...rig.tilt.origin).multiplyScalar(0.001);
  lens.name = "lens"; lens.userData = { r: rig.lens.r, out, k }; beam.name = "beam"; beam.position.y = -out; beam.raycast = () => {}; tilt.add(lens, beam); node.add(tilt);
  // Leuchten sollen die gezeichneten Linsen und Felder, 1 mm davor. Hat das Modell keine, bleibt die runde Scheibe
  if (glow) { body.updateMatrixWorld(true); let g = GLOW.get(glow.geometry); if (!g) GLOW.set(glow.geometry, (g = glow.geometry.clone().applyMatrix4(tilt.matrixWorld.clone().invert().multiply(glow.matrixWorld)).translate(0, -1, 0))); lens.geometry = g; }
}
const GLOW = new WeakMap<BufferGeometry, BufferGeometry>();
/** Leuchtende Fläche im Library-Modell, erkennbar am Material */
function shining(node: Object3D): Mesh | null {
  const all = new Map<string, Mesh>(); node.traverse((x) => { const m = x as Mesh; if (m.isMesh && !Array.isArray(m.material)) all.set(m.material.name, m); });
  return all.get("linse_led") ?? all.get("led") ?? all.get("linse") ?? null;
}
/** Stellt ein Gelenk im Library-Modell ein. Das Modell rechnet in Metern, die Gelenke in mm */
export function setJoint(o: Object3D, j: Joint, value: number) {
  const n = o.getObjectByName(j.id); if (n) { jointMatrix(j, value).decompose(n.position, n.quaternion, n.scale); if (!n.userData.mm) n.position.divideScalar(1000); else for (const m of n.parent!.children) if (m.userData.share) m.position.copy(n.position).multiplyScalar(m.userData.share); }   // Mittelschiene eines Vollauszugs fährt den halben Weg
}
/** Lichtkegel, den Torblenden beschneiden: Spitze oben, Höhe 1 */
function cutBeam(c: Cut): BufferGeometry {
  const poly = outline(c), pos: number[] = [], col: number[] = [];
  poly.forEach((a, k) => { const b = poly[(k + 1) % poly.length]; pos.push(0, 0, 0, -a[0], -1, a[1], -b[0], -1, b[1]); col.push(1, 1, 1, ...Array(6).fill(0.06)); });
  const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("color", new Float32BufferAttribute(col, 3)); return g;
}
/** Effektgerät mit einem schwachen Kegel, der im Plan Richtung und Reichweite zeigt */
function jet(p: Part, kind: Shape): Group {
  const g = new Group(), [w, h, d] = p.size, box = (x: number, y: number, z: number, at: Vec3) => new BoxGeometry(x, y, z).translate(...at), pipe = (r: number, long: number, at: Vec3, R = r) => new CylinderGeometry(R, r, long, 24).translate(...at), body = new Group(), dark: BufferGeometry[] = [], bright: BufferGeometry[] = [], grey: BufferGeometry[] = [];
  if (kind === "flame") {
    const t = h - 60; dark.push(box(w, t - 40, d, [0, t / 2 - 4, 0]), box(w - 24, 16, d - 24, [0, t - 14, 0])); for (const x of [-1, 1]) { dark.push(box(18, 18, d - 40, [x * (w / 2 + 4), t * 0.72, 0])); for (const z of [-1, 1]) dark.push(pipe(16, 18, [x * (w / 2 - 34), 9, z * (d / 2 - 34)])); }
    bright.push(box(w - 60, 5, d - 60, [0, t - 4, 0]), pipe(34, 62, [0, h - 32, 0], 26)); grey.push(box(120, 50, 3, [0, t * 0.55, d / 2 + 1]), tube([44, t, 0], [16, h - 6, 0], 5));
  } else if (kind === "jet") {   // Ventil im Bügel, Anschluss hinten
    for (const x of [-1, 1]) dark.push(box(10, h * 0.62, 46, [x * (w / 2 - 5), h * 0.31, 0])); dark.push(box(w, 10, d, [0, 5, 0]), box(96, 120, 84, [0, h * 0.4, 0])); bright.push(pipe(30, 44, [0, h * 0.4 + 80, 0]), pipe(17, h * 0.6 - 102, [0, h * 0.7 + 51, 0], 27), tube([0, h * 0.3, -40], [0, h * 0.3, -d / 2], 12)); grey.push(tube([-w / 2 - 14, h * 0.45, 0], [w / 2 + 14, h * 0.45, 0], 11));
  } else {
    dark.push(box(w, h - 60, d - 60, [0, h / 2 + 4, -14]), box(w - 40, h - 110, 40, [0, h / 2 + 4, d / 2 - 40])); for (const z of [-1, 1]) dark.push(box(w - 20, 28, 34, [0, 14, z * (d / 2 - 90)]));
    for (let i = 0; i < 7; i++) grey.push(box(3, 70, 14, [w / 2 + 1, h / 2, -d / 2 + 90 + i * 34]), box(3, 70, 14, [-w / 2 - 1, h / 2, -d / 2 + 90 + i * 34])); grey.push(tube([0, h + 4, -120], [0, h + 4, 120], 9), tube([0, h - 30, -120], [0, h + 4, -120], 7), tube([0, h - 30, 120], [0, h + 4, 120], 7));
    bright.push(new CylinderGeometry(24, 30, 46, 24).rotateX(Math.PI / 2 - 0.17).translate(0, 171, d / 2 - 14));
  }
  for (const [list, m] of [[dark, BLACK], [bright, ALU], [grey, CASE]] as const) body.add(new Mesh(mergeGeometries(list as BufferGeometry[]), m));
  if (p.clamp) { body.rotation.x = Math.PI; body.position.y = -HOOK; g.add(new Mesh(mergeGeometries([box(60, HOOK + 20, 50, [0, -HOOK / 2 + 10, 0])]), BLACK)); }
  const beam = new Mesh(BEAM_SHAPE, BEAM); beam.name = "beam"; beam.raycast = () => {}; g.add(body, beam); return g;
}
/** Laser: Gehäuse im Bügel, kippt um `pivot`. Im Plan stehen kurze Linien für das Muster */
function laserBox(p: Part): Group {
  const g = new Group(), [w, h, d] = p.size, [x, y, z] = p.laser!.pivot, hangs = !!p.clamp, far = hangs ? -HOOK : 0, box = (a: number, b: number, c: number, at: Vec3) => new BoxGeometry(a, b, c).translate(...at);
  g.add(new Mesh(mergeGeometries([...[-1, 1].map((s) => box(8, Math.abs(y - far) + 20, 40, [s * (w / 2 - 4), (y + far) / 2, z])), box(w, 8, 60, [0, far + (hangs ? -4 : 4), z]), ...(hangs ? [box(60, HOOK + 20, 50, [0, -HOOK / 2 + 10, 0])] : [])]), BLACK));
  const tilt = new Group(); tilt.name = "tilt"; tilt.position.set(x, y, z); tilt.add(new Mesh(mergeGeometries([box(w - 30, h - 80, d, [0, 0, 0]), box(w - 60, 8, d - 60, [0, h / 2 - 36, 0])]), CASE), new Mesh(mergeGeometries([box(90, 60, 4, [0, 0, d / 2 + 1]), ...[-1, 1].map((s) => new CylinderGeometry(14, 14, 24, 16).rotateZ(Math.PI / 2).translate(s * (w / 2 - 6), 0, 0))]), ALU));
  const beam = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false })); beam.name = "beam"; beam.raycast = () => {}; tilt.add(beam); g.add(tilt); return g;
}
/** Stellt Neigung und Linien eines Lasers ein. Ein Blatt zeigt im Plan nur jeden achten Punkt */
function aimLaser(o: Object3D, p: Part, item: Pick<Item, "color" | "laser">, show: boolean) {
  const tilt = o.getObjectByName("tilt"), beam = tilt?.getObjectByName("beam") as LineSegments | undefined; if (!tilt || !beam) return; const s = laser(item, p), own = new Color(item.color ?? GREEN);
  tilt.rotation.x = (-s.tilt * Math.PI) / 180; beam.visible = show && s.dim > 0; const key = JSON.stringify([s, item.color]); if (beam.userData.key === key) return; beam.userData.key = key;
  const list = rays(s, 0.6).filter((_, i) => !SHEETS.has(s.show) || i % 8 === 0), pos: number[] = [], col: number[] = [];
  for (const r of list) { const d = direction(r), c = tone(s, own.toArray() as Vec3, r.u, 0.6); pos.push(0, 0, p.laser!.out, ...d.map((x, k) => x * 5000 + (k === 2 ? p.laser!.out : 0))); col.push(...c, ...c.map((x) => x * 0.15)); }
  beam.geometry.dispose(); beam.geometry = new BufferGeometry(); beam.geometry.setAttribute("position", new Float32BufferAttribute(pos, 3)); beam.geometry.setAttribute("color", new Float32BufferAttribute(col, 3));
}
const TINT = { flamme: new Color(1, 0.45, 0.1), co2: new Color(0.7, 0.85, 1), nebel: new Color(0.75, 0.78, 0.82) };
/** Lautsprecher: Gehäuse und dunkles Gitter an der Vorderseite */
function speaker(p: Part): Group {
  const g = new Group(), [w, h, d] = p.size, e = extent(p), y = p.model && "shape" in p.model && p.model.shape === "speaker" && p.clamp ? -HOOK - h / 2 : (e.min[1] + e.max[1]) / 2;
  g.add(new Mesh(new BoxGeometry(w, h, d - 14).translate(0, y, -7), CASE), new Mesh(new BoxGeometry(w - 16, h - 16, 14).translate(0, y, d / 2 - 7), GRILLE));
  if (p.clamp) g.add(new Mesh(mergeGeometries([new BoxGeometry(60, HOOK + 20, 50).translate(0, -HOOK / 2 + 10, 0), new BoxGeometry(w * 0.8, 10, 60).translate(0, -HOOK + 5, 0)]), BLACK));
  return g;
}

const paints = new Map<number, MeshStandardMaterial>(), paint = (c: number) => { let m = paints.get(c); if (!m) paints.set(c, m = new MeshStandardMaterial({ color: c, roughness: 0.8 })); return m; };
/** Rackgerät: Frontplatte mit der Ansicht aus der Library, dahinter das schmalere Gehäuse */
export function device(p: Part, front: Texture, rear?: Texture | null, form?: Form | null): Group {
  const g = new Group(), [w, h, d] = p.size, rack = w > 480, plate = rack ? 3 : d, face = new MeshStandardMaterial({ map: front, roughness: 0.7 }), y = h / 2, skin = form?.color === undefined ? CASE : paint(form.color);
  g.add(new Mesh(new BoxGeometry(w, h, plate).translate(0, y, d / 2 - plate / 2), skin), new Mesh(new PlaneGeometry(w, h).translate(0, y, d / 2 + 0.6), face));
  if (rack) g.add(new Mesh(new BoxGeometry(Math.min(w - 32, form?.wide ?? w), h - 1.2, d - plate).translate(0, y, -plate / 2), skin));
  if (rear) g.add(new Mesh(new PlaneGeometry(w, h).rotateY(Math.PI).translate(0, y, -d / 2 - 0.6), new MeshStandardMaterial({ map: rear, roughness: 0.7, transparent: true, alphaTest: 0.5 })));
  if (form?.parts) { form.parts.position.y = y; g.add(form.parts); }
  return g;
}

/** Baut die Form eines Teils um seinen Ursprung, Maße in mm */
export function shape(p: Part, face?: Face): Group {
  if (isSys(p)) return sysboxx(p, face);
  if (p.make?.kind === "blende") return made(p.make);
  if (p.model && "holes" in p.model) { const g = holes(p.model.holes); g.position.z = p.size[2] / 2 - 1; return g; }
  const g = new Group(), [w, h, d] = p.size, m = p.model && "shape" in p.model ? p.model : null, e = extent(p);
  const truss = !m && p.docks.length > 1 && p.docks[0].system.startsWith("truss-") && h === 290 && d === 290;   // Library-Traverse, solange ihr Modell fehlt
  if (m?.shape === "truss" || (truss && w !== 290)) g.add(new Mesh(mergeGeometries(trussRun(-w / 2, w / 2)), ALU));
  else if (truss) g.add(new Mesh(mergeGeometries([new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].flatMap((a) => [-1, 1].flatMap((s) => [-1, 1].map((t) => tube([-145, s * TRUSS.chord, t * TRUSS.chord], [145, s * TRUSS.chord, t * TRUSS.chord], TRUSS.tube).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(1, 0, 0), a)))))), ALU));
  else if (m?.shape === "corner") {
    const x = new Vector3(1, 0, 0), geo = (m.arms ?? []).flatMap((a) => trussRun(-TRUSS.chord, p.docks[0].origin.reduce((s, v) => Math.max(s, Math.abs(v)), 0)).map((t) => t.applyQuaternion(new Quaternion().setFromUnitVectors(x, new Vector3(...a)))));
    g.add(new Mesh(mergeGeometries(geo), ALU));
  } else if (m?.shape === "lamp" || m?.shape === "movinghead" || m?.shape === "blinder") g.add(lamp(p, m.shape));
  else if (p.rig) g.add(lamp(p, p.rig.pan.max > 180 ? "movinghead" : "lamp"));   // bis das Modell geladen ist und ohne Netz
  else if (m?.shape === "flame" || m?.shape === "jet" || m?.shape === "fogger") g.add(jet(p, m.shape));
  else if (m?.shape === "laser") g.add(laserBox(p));
  else if (m?.shape === "speaker" || m?.shape === "sub") g.add(speaker(p));
  else if (m?.shape === "shackle") {   // Bügel oben in der Schlinge, Bolzen unten durch das Loch
    const y = e.min[1] + 12, r = 36, bow: Vec3[] = [[r, y, 0], ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => [r * Math.cos((k / 8) * Math.PI), 7 - r + r * Math.sin((k / 8) * Math.PI), 0] as Vec3), [-r, y, 0]];
    g.add(new Mesh(mergeGeometries([...bow.slice(1).map((b, k) => tube(bow[k], b, 7)), tube([-r - 9, y, 0], [r + 9, y, 0], 8)]), BLACK));
  } else if (m?.shape === "tube") g.add(new Mesh(tube([-w / 2, 0, 0], [w / 2, 0, 0], d / 2), ALU));
  else if (m?.shape === "sheet") g.add(new Mesh(new BoxGeometry(w, h, d), SHEET));
  else {
    const c = [0, 1, 2].map((i) => (e.min[i] + e.max[i]) / 2) as Vec3, s = [0, 1, 2].map((i) => Math.max(2, e.max[i] - e.min[i])) as Vec3;
    g.add(new Mesh(new BoxGeometry(...s).translate(...c), m?.shape === "base" ? ALU : m?.shape === "holder" ? BLACK : p.origin === "top" ? DECK : BOX));
  }
  return g;
}

/** Dreht eine Lampe auf ihr Ziel oder ihre Kopfstellung und stellt Länge, Breite, Farbe und Helligkeit des Kegels ein */
export function aimLamp(o: Object3D, p: Part, item: Pick<Item, "aim" | "color" | "light" | "rot" | "shot" | "laser">, show: boolean) {
  if (p.laser) return aimLaser(o, p, item, show);
  if (p.effect) {
    const cone = o.getObjectByName("beam") as Mesh | undefined, r = shot(item, p).reach * 1000; if (!cone) return;
    cone.position.set(...p.effect.origin); cone.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), new Vector3(...p.effect.axis).normalize()); cone.scale.set(r * 0.13, r, r * 0.13); cone.visible = show; cone.material = light(TINT[p.effect.kind], 0.22); return;
  }
  const all = headsOf(p), pans = new Set<string>(); all.forEach((h, k) => aimHead(o, h, lit(item, k), show, k, pans));
}
/** Was DMX für einen einzelnen Kopf vorgibt */
export type Lit<T> = T & { heads?: { light: Light; color?: string }[] };
export const lit = <T extends Pick<Item, "light" | "color">>(item: Lit<T>, k: number): T => { const h = item.heads?.[k]; return h ? { ...item, light: { ...item.light, ...h.light }, ...(h.color ? { color: h.color } : {}) } : item; };
function aimHead(o: Object3D, p: Part, item: Pick<Item, "aim" | "color" | "light" | "rot">, show: boolean, k: number, pans: Set<string>) {
  const rig = o.getObjectByName(p.rig?.tilt.id ?? "") ? p.rig! : null; if (k && !rig) return;
  const pan = o.getObjectByName(rig?.pan.id ?? "pan"), tilt = o.getObjectByName(k ? `tilt${k}` : "tilt"), beam = tilt?.getObjectByName("beam") as Mesh | undefined, lens = tilt?.getObjectByName("lens") as Mesh | undefined;
  if (!pan || !tilt || !beam || !lens || !optics(p)) return;
  o.updateMatrixWorld(true);
  const from = rig ? new Vector3(...rig.tilt.origin).applyMatrix4(o.matrixWorld) : pan.getWorldPosition(new Vector3()), head = panTilt(item, p, from), s = settings(item, p), wide = s.zoom; if (!k) o.userData.head = head;
  if (rig) {
    if (!pans.has(rig.pan.id)) setJoint(o, rig.pan, head.pan); pans.add(rig.pan.id); setJoint(o, rig.tilt, 90 - head.tilt); if (rig.turn) setJoint(o, rig.turn, s.doorTurn);
    if (rig.doors) for (const k of SIDES) setJoint(o, rig.doors[k], s[DOOR[k]] - (rig.doors[k].zero ?? 0));
  } else { pan.rotation.y = (head.pan * Math.PI) / 180; tilt.rotation.x = (-head.tilt * Math.PI) / 180; }
  pan.updateMatrixWorld(true);
  const down = new Vector3(0, -1, 0).transformDirection(tilt.matrixWorld);
  let len = item.aim ? new Vector3(...item.aim).distanceTo(from) : down.y < -0.05 ? Math.min(from.y / -down.y, 20000) : 8000;
  len = Math.max(300, Math.min(len + beam.position.y, wide >= 50 ? 1600 : Infinity));   // Blinder: nur ein kurzer Schein, sonst verdeckt er die Bühne
  const r = len * Math.tan((wide * Math.PI) / 360), c = new Color().setRGB(...colour(item, p)), on = s.dim / 100;
  const doors = cut(item, p);
  if (doors) { const key = [doors.core, doors.turn, ...doors.at].map((x) => x.toFixed(4)).join(); if (beam.userData.key !== key) { if (beam.userData.key) beam.geometry.dispose(); beam.geometry = cutBeam(doors); beam.userData.key = key; } beam.scale.setScalar(len); }
  else beam.scale.set(r, len, r);
  if (rig) lens.visible = on > 0;   // aus: Die Linse des Modells ist zu sehen
  beam.visible = show && on > 0; beam.material = light(c, Math.min(0.34, 2.4 / wide) * Math.max(on, 0.15)); lens.material = on ? light(c) : OFF;
}
const lights = new Map<string, MeshBasicMaterial>(), OFF = new MeshBasicMaterial({ color: 0x2a2e35 });
/** Mit `strength` der Kegel, ohne die Linse. Enge Kegel sind heller als weite */
function light(color: Color, strength = 0): MeshBasicMaterial {
  const k = color.getHexString() + strength.toFixed(2); let m = lights.get(k);
  if (!m) {
    if (lights.size > 400) lights.clear();   // beim Ziehen am Dimmer entstehen viele Stufen
    m = (strength ? BEAM : LENS).clone(); m.color.copy(color); if (strength) m.opacity = strength; else m.color.lerp(new Color(0xffffff), 0.55); lights.set(k, m);
  }
  return m;
}

/** Schwarze Ausführung: nur Material mit passendem Namen, bei Traversen das Aluminium. Bolzen und Schrauben bleiben, bei Geländern wird alles schwarz */
export const FINISH = { traversen: /^alu/i, buehne: /^(alu|steel|zinc)/i } as const;
const dark = new Map<string, MeshStandardMaterial>();
export function blacken(o: Object3D, only = /^alu/i, color = only.test("black") ? 0x15171b : 0x23262c) {
  o.traverse((x) => {
    const m = x as Mesh; if (!m.isMesh || Array.isArray(m.material) || !only.test(m.material.name)) return;
    const k = m.material.uuid + only + color; let b = dark.get(k);
    if (!b) { b = (m.material as MeshStandardMaterial).clone(); b.name = "schwarz"; b.color.set(color); b.metalness = 0.25; b.roughness = 0.55; dark.set(k, b); }
    m.material = b;
  });
}

/** Füße eines Podests, Lage aus core/feet.ts */
export function legs(p: Part, at: [number, number][], height: number): Mesh | null {
  const len = height - p.size[1];
  return len < 20 || !at.length ? null : new Mesh(mergeGeometries(at.map(([x, z]) => new CylinderGeometry(24, 24, len, 12).translate(x, -p.size[1] - len / 2, z))), ALU);
}
